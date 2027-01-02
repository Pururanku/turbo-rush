import {
  COLLISION_GRACE_MS,
  RESET_COOLDOWN_MS,
  TICK_DT,
  type CollisionMode,
  type WeatherType,
} from '../constants/game';
import type { HandlingMode } from '../constants/handling';
import {
  DEFAULT_STEERING_SETTINGS,
  sanitizeSteeringSettings,
  type SteeringSettings,
} from '../constants/steering';
import { INPUT_QUEUE_MAX } from '../constants/network';
import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type {
  CarState,
  RaceEvent,
  RaceResultEntry,
  RaceResults,
  RaceResultStatus,
  RacerProgress,
  Snapshot,
} from '../types/race';
import type { VehicleId } from '../types/vehicle';
import { getVehicleDef } from '../vehicles/definitions';
import { resolveCarCollisions, type CollidableCar } from './collisions';
import { createInitialProgress, updateProgress } from './progress';
import { computeSlipstreamTarget, type SlipstreamCandidate } from './slipstream';
import { computePlaces, compareStandings } from './standings';
import { createInitialCarState, stepCar } from './vehicle';

export interface RaceEntrant {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: string;
  slot: number;
  steering?: SteeringSettings;
}

interface InternalRacer {
  entrant: RaceEntrant;
  state: CarState;
  progress: RacerProgress;
  steering: SteeringSettings;
  inputQueue: InputFrame[];
  lastInput: InputFrame | null;
  staleInputTicks: number;
  lastSeq: number;
  lastResetMs: number;
  stuckTimer: number;
  wrongWayTimer: number;
  place: number;
}

export class RaceSimulation {
  readonly track: BuiltTrack;
  readonly laps: number;
  readonly roomCode: string;
  readonly handlingMode: HandlingMode;
  readonly weather: WeatherType;
  readonly collisionMode: CollisionMode;
  tick = 0;
  raceTimeMs = 0;
  started = false;
  private racers = new Map<string, InternalRacer>();
  private orderedIds: string[] = [];

  constructor(
    track: BuiltTrack,
    laps: number,
    entrants: readonly RaceEntrant[],
    roomCode = 'SOLO',
    handlingMode: HandlingMode = 'balanced',
    weather: WeatherType = 'clear',
    collisionMode: CollisionMode = 'full',
  ) {
    this.track = track;
    this.laps = track.isClosed ? laps : 1;
    this.roomCode = roomCode;
    this.handlingMode = handlingMode;
    this.weather = weather;
    this.collisionMode = collisionMode;

    entrants.forEach((entrant, idx) => {
      const slotDef = track.spawnSlots[entrant.slot % track.spawnSlots.length];
      const vehicle = getVehicleDef(entrant.vehicleId);
      const state = createInitialCarState(
        slotDef.x,
        slotDef.z,
        slotDef.yaw,
        slotDef.trackIndex,
        vehicle.nitroCapacity,
        slotDef.y,
        slotDef.pitch,
      );
      this.racers.set(entrant.id, {
        entrant,
        state,
        progress: createInitialProgress(0),
        steering: entrant.steering
          ? sanitizeSteeringSettings(entrant.steering)
          : { ...DEFAULT_STEERING_SETTINGS },
        inputQueue: [],
        lastInput: null,
        staleInputTicks: 0,
        lastSeq: 0,
        lastResetMs: -RESET_COOLDOWN_MS,
        stuckTimer: 0,
        wrongWayTimer: 0,
        place: idx + 1,
      });
      this.orderedIds.push(entrant.id);
    });
  }

  setStarted(started: boolean): void {
    this.started = started;
  }

  /** Updates a racer's server-validated progressive steering preferences deterministically. */
  setPlayerSteering(playerId: string, steering: SteeringSettings): boolean {
    const racer = this.racers.get(playerId);
    if (!racer) return false;
    racer.steering = sanitizeSteeringSettings(steering);
    return true;
  }

  getPlayerSteering(playerId: string): SteeringSettings | undefined {
    return this.racers.get(playerId)?.steering;
  }

  queueInput(playerId: string, frame: InputFrame): boolean {
    const racer = this.racers.get(playerId);
    if (!racer || !this.started) return false;
    if (racer.progress.disconnected || racer.progress.finished || racer.progress.dnf) {
      return false;
    }
    if (frame.seq <= racer.lastSeq && racer.lastSeq > 0) {
      return false;
    }
    racer.inputQueue.push(frame);
    if (racer.inputQueue.length > INPUT_QUEUE_MAX) {
      // Drop oldest frames to keep queue bounded and responsive
      racer.inputQueue.splice(0, racer.inputQueue.length - INPUT_QUEUE_MAX);
    }
    return true;
  }

  requestReset(playerId: string, nowMs: number): boolean {
    const racer = this.racers.get(playerId);
    if (!racer || !this.started || racer.progress.finished || racer.progress.dnf) {
      return false;
    }
    if (nowMs - racer.lastResetMs < RESET_COOLDOWN_MS) {
      return false;
    }
    racer.lastResetMs = nowMs;
    this.respawnRacer(racer);
    return true;
  }

  private respawnRacer(racer: InternalRacer): void {
    const gate = this.track.checkpoints[racer.progress.lastCheckpointIndex];
    const lateralSlot = ((racer.entrant.slot % 3) - 1) * 3.5;
    racer.state = {
      ...racer.state,
      x: gate.x + gate.nx * lateralSlot,
      y: gate.y,
      z: gate.z + gate.nz * lateralSlot,
      yaw: Math.atan2(gate.htx, gate.htz),
      pitch: gate.pitch,
      roll: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yawRate: 0,
      slopeGradient: Math.tan(gate.pitch),
      drifting: false,
      inGutter: false,
      gutterFactor: 0,
      gutterMode: 'none',
      gutterSide: 0,
      gutterWheelMask: 0,
      gutterSuspensionDrop: 0,
      wheelSurfaces: ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
      barrierContactSide: 0,
      barrierContactTime: 0,
      barrierNormalVel: 0,
      barrierTangentVel: 0,
      lastBarrierSpeedLoss: 0,
      lastBarrierImpactSeverity: 0,
      lastBarrierNormalX: 0,
      lastBarrierNormalZ: 0,
      trackIndex: gate.sampleIndex,
    };
    racer.progress = {
      ...racer.progress,
      respawnCount: racer.progress.respawnCount + 1,
      wrongWay: false,
    };
    racer.stuckTimer = 0;
    racer.wrongWayTimer = 0;
  }

  markDisconnected(playerId: string): void {
    const racer = this.racers.get(playerId);
    if (!racer) return;
    racer.progress = { ...racer.progress, disconnected: true };
    racer.state = { ...racer.state, vx: 0, vz: 0, yawRate: 0, drifting: false };
    racer.inputQueue = [];
    racer.lastInput = null;
  }

  markReconnected(playerId: string): void {
    const racer = this.racers.get(playerId);
    if (!racer) return;
    racer.progress = { ...racer.progress, disconnected: false };
  }

  markDnf(playerId: string): void {
    const racer = this.racers.get(playerId);
    if (!racer || racer.progress.finished) return;
    racer.progress = { ...racer.progress, dnf: true };
  }

  markAllUnfinishedDnf(): void {
    for (const racer of this.racers.values()) {
      if (!racer.progress.finished && !racer.progress.disconnected) {
        racer.progress = { ...racer.progress, dnf: true };
      }
    }
  }

  getCarState(playerId: string): CarState | undefined {
    return this.racers.get(playerId)?.state;
  }

  getProgress(playerId: string): RacerProgress | undefined {
    return this.racers.get(playerId)?.progress;
  }

  step(dt: number = TICK_DT): RaceEvent[] {
    const events: RaceEvent[] = [];
    this.tick += 1;

    if (!this.started) {
      return events;
    }

    this.raceTimeMs += dt * 1000;

    // 1. Precompute server-authoritative aerodynamic slipstream targets for each active racer
    const slipCandidates: SlipstreamCandidate[] = this.orderedIds.map((id) => {
      const r = this.racers.get(id)!;
      return {
        id,
        state: r.state,
        eligibleLeader: !r.progress.disconnected && !r.progress.dnf && !r.progress.finished,
      };
    });

    // 2. Step each vehicle using queued input (or controlled braking on disconnect)
    const prevPositions = new Map<string, { x: number; z: number }>();
    const collidables: CollidableCar[] = [];

    for (const id of this.orderedIds) {
      const racer = this.racers.get(id)!;
      prevPositions.set(id, { x: racer.state.x, z: racer.state.z });

      const vehicle = getVehicleDef(racer.entrant.vehicleId);
      const isDisconnected = racer.progress.disconnected;
      const isFrozen = racer.progress.dnf;
      const isFinished = racer.progress.finished;

      let input: InputFrame | null = null;
      if (!isDisconnected && !isFrozen && !isFinished) {
        if (racer.inputQueue.length > 0) {
          input = racer.inputQueue.shift()!;
          racer.lastInput = input;
          racer.staleInputTicks = 0;
          racer.lastSeq = input.seq;
        } else if (racer.lastInput) {
          racer.staleInputTicks += 1;
          // Under brief network jitter (>66ms packet starvation), taper stale repeated steering
          // toward neutral so latency spikes never amplify a short A/D tap into a hard swerve.
          if (racer.staleInputTicks > 2 && Math.abs(racer.lastInput.steer) > 0) {
            const decayedSteer =
              Math.abs(racer.lastInput.steer) < 0.04 ? 0 : racer.lastInput.steer * 0.72;
            racer.lastInput = { ...racer.lastInput, steer: decayedSteer };
          }
          input = racer.lastInput;
        }
      }

      const slipstreamTarget =
        !isDisconnected && !isFrozen && !isFinished
          ? computeSlipstreamTarget(id, racer.state, slipCandidates, this.collisionMode)
          : 0;

      const res = stepCar(
        racer.state,
        input,
        vehicle,
        this.track,
        dt,
        isFrozen,
        this.handlingMode,
        {
          weather: this.weather,
          slipstreamTarget,
          controlledBrake: isDisconnected,
          steering: racer.steering,
        },
      );
      racer.state = res.state;

      if (res.hitBoostPad) {
        events.push({ type: 'boost', playerId: id });
      }
      if (res.needsRespawn) {
        this.respawnRacer(racer);
        events.push({ type: 'respawn', playerId: id });
      }

      // Stuck detection (throttle held, speed < 1 m/s for > 4 s)
      if (!isFrozen && !isFinished && input && input.throttle === 1) {
        const speed = Math.hypot(racer.state.vx, racer.state.vz);
        racer.stuckTimer = speed < 1 ? racer.stuckTimer + dt : 0;
        if (racer.stuckTimer > 4) {
          this.respawnRacer(racer);
          events.push({ type: 'respawn', playerId: id, data: { reason: 'stuck' } });
        }
      } else {
        racer.stuckTimer = 0;
      }

      collidables.push({
        id,
        state: racer.state,
        mass: vehicle.mass,
        active: !isFrozen && !isDisconnected,
      });
    }

    // 3. Pairwise car collisions (honoring full / ghost / starting-grace collision rules)
    const collisionsActive =
      this.collisionMode === 'full' ||
      (this.collisionMode === 'grace' && this.raceTimeMs >= COLLISION_GRACE_MS);
    if (collisionsActive) {
      resolveCarCollisions(collidables);
    }

    // 3. Update progress & auto-respawn if wrong way > 6 s
    for (const id of this.orderedIds) {
      const racer = this.racers.get(id)!;
      const prevPos = prevPositions.get(id)!;
      const wasWrongWay = racer.progress.wrongWay;

      const upd = updateProgress(
        racer.progress,
        prevPos.x,
        prevPos.z,
        racer.state.x,
        racer.state.z,
        racer.state.vx,
        racer.state.vz,
        racer.state.trackIndex,
        this.track,
        this.laps,
        this.raceTimeMs,
        racer.wrongWayTimer,
        dt,
        racer.state.y,
      );
      racer.progress = upd.progress;
      racer.wrongWayTimer = upd.wrongWayTimer;

      if (upd.passedCheckpoint !== null) {
        events.push({
          type: 'checkpoint',
          playerId: id,
          data: { checkpoint: upd.passedCheckpoint },
        });
      }
      if (upd.completedLap !== null) {
        events.push({
          type: 'lap',
          playerId: id,
          data: { lap: upd.completedLap },
        });
      }
      if (upd.finished) {
        events.push({
          type: 'finish',
          playerId: id,
          data: { timeMs: racer.progress.finishTimeMs ?? this.raceTimeMs },
        });
      }
      if (racer.progress.wrongWay !== wasWrongWay) {
        events.push({
          type: 'wrong-way',
          playerId: id,
          data: { wrongWay: racer.progress.wrongWay },
        });
      }
      if (racer.wrongWayTimer > 6) {
        this.respawnRacer(racer);
        events.push({ type: 'respawn', playerId: id, data: { reason: 'wrong-way' } });
      }
    }

    // 4. Compute live standings
    const places = computePlaces(
      this.orderedIds.map((id) => ({ id, progress: this.racers.get(id)!.progress })),
    );
    for (const [id, place] of places) {
      this.racers.get(id)!.place = place;
    }

    return events;
  }

  hasAnyFinisher(): boolean {
    for (const racer of this.racers.values()) {
      if (racer.progress.finished) return true;
    }
    return false;
  }

  isComplete(): boolean {
    for (const racer of this.racers.values()) {
      if (!racer.progress.finished && !racer.progress.dnf && !racer.progress.disconnected) {
        return false;
      }
    }
    return true;
  }

  getSnapshot(serverTime: number = Date.now()): Snapshot {
    return {
      tick: this.tick,
      serverTime,
      raceTimeMs: this.raceTimeMs,
      players: this.orderedIds.map((id) => {
        const racer = this.racers.get(id)!;
        return {
          id,
          state: { ...racer.state },
          lastSeq: racer.lastSeq,
          progress: { ...racer.progress },
          place: racer.place,
        };
      }),
    };
  }

  getResults(): RaceResults {
    const sorted = this.orderedIds
      .map((id) => this.racers.get(id)!)
      .sort((a, b) =>
        compareStandings(
          { id: a.entrant.id, progress: a.progress },
          { id: b.entrant.id, progress: b.progress },
        ),
      );

    const entries: RaceResultEntry[] = sorted.map((racer, idx) => {
      let status: RaceResultStatus = 'finished';
      if (racer.progress.disconnected) status = 'disconnected';
      else if (!racer.progress.finished) status = 'dnf';
      return {
        place: idx + 1,
        playerId: racer.entrant.id,
        nickname: racer.entrant.nickname,
        vehicleId: racer.entrant.vehicleId,
        color: racer.entrant.color,
        totalTimeMs: racer.progress.finishTimeMs,
        bestLapMs: racer.progress.bestLapMs,
        status,
      };
    });

    return {
      roomCode: this.roomCode,
      trackId: this.track.id,
      laps: this.laps,
      entries,
    };
  }
}
