import {
  COUNTDOWN_MS,
  TICK_DT,
  computeAutopilotInput,
  computeOriginalEffectiveSteerAngle,
  computeSlipstreamTarget,
  createInitialCarState,
  createInitialProgress,
  getTrack,
  getVehicleDef,
  lerp,
  lerpAngle,
  normalizeAngle,
  stepCar,
  type BuiltTrack,
  type CarState,
  type CollisionMode,
  type HandlingMode,
  type InputFrame,
  type RaceCountdownPayload,
  type RaceEvent,
  type RaceResults,
  type RaceStartPayload,
  type RacerProgress,
  type RoomState,
  type Snapshot,
  type TimeOfDay,
  type TrackId,
  type WeatherType,
} from '@turbo-rush/shared';
import type { MinimapDot, NearbyRacer, RaceHudState } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  ReplayRecorder,
  type RecordedReplay,
  type ReplayCarFrame,
} from '../replay/replayTypes';
import type { GameController, RenderCarState } from '../systems/GameController';
import { KeyboardInput, isAutopilotRequested } from '../systems/input';
import type { ClockSync } from './clockSync';
import { SnapshotBuffer } from './interpolation';
import type { TurboSocket } from './socket';

export interface NetControllerOptions {
  socket: TurboSocket;
  clockSync: ClockSync;
  room: RoomState;
  localPlayerId: string;
  isSpectating?: boolean;
  trackId: TrackId;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  collisionMode?: CollisionMode;
  handlingMode: HandlingMode;
  laps: number;
  initialStartAt?: number | null;
  initialStarted?: boolean;
  input: KeyboardInput;
  onEvent?: (event: RaceEvent) => void;
  onCountdownBeep?: (label: string) => void;
  onResults?: (results: RaceResults) => void;
}

export class NetGameController implements GameController {
  readonly track: BuiltTrack;
  readonly localPlayerId: string;
  readonly laps: number;
  readonly handlingMode: HandlingMode;
  readonly weather: WeatherType;
  readonly collisionMode: CollisionMode;
  readonly isSpectating: boolean;

  private socket: TurboSocket;
  private clockSync: ClockSync;
  private room: RoomState;
  private input: KeyboardInput;
  private opts: NetControllerOptions;
  private buffer = new SnapshotBuffer();

  private predictedLocal: CarState;
  private prevPredictedLocal: CarState;
  private accumulatorS = 0;
  private lastStepPerfMs = 0;
  private localProgress: RacerProgress = createInitialProgress(0);
  private localPlace = 1;
  private visualErrorX = 0;
  private visualErrorY = 0;
  private visualErrorZ = 0;
  private visualErrorYaw = 0;
  private lastReconcileErrM = 0;
  private reconcileTimestampsMs: number[] = [];
  private lastRespawnCount = 0;

  private pendingInputs: InputFrame[] = [];
  private seq = 0;
  private intervalId: number | null = null;
  private startAtServerMs: number | null = null;
  private raceStarted = false;
  private lastCountdownLabel: string | null = null;
  private results: RaceResults | null = null;
  private renderCars: RenderCarState[] = [];
  private wheelSpins = new Map<string, number>();
  private steerAngles = new Map<string, number>();
  private autopilot: boolean;
  private recorder: ReplayRecorder;

  // Measured network metrics
  private lastSnapTimeMs = 0;
  private lastSnapTick = 0;
  private measuredSnapHz = 0;
  private measuredServerTickHz = 0;
  private raceTimeMs = 0;

  constructor(opts: NetControllerOptions) {
    this.opts = opts;
    this.socket = opts.socket;
    this.clockSync = opts.clockSync;
    this.room = opts.room;
    this.localPlayerId = opts.localPlayerId;
    this.isSpectating = Boolean(opts.isSpectating);
    this.track = getTrack(opts.trackId);
    this.handlingMode = opts.handlingMode;
    this.weather = opts.weather ?? opts.room.settings.weather ?? 'clear';
    this.collisionMode = opts.collisionMode ?? opts.room.settings.collisionMode ?? 'full';
    this.laps = opts.laps;
    this.input = opts.input;
    this.autopilot = !this.isSpectating && isAutopilotRequested();
    this.startAtServerMs = opts.initialStartAt ?? null;
    this.raceStarted = Boolean(opts.initialStarted);

    const mySlot = Math.max(
      0,
      this.room.players.findIndex((p) => p.id === this.localPlayerId),
    );
    const me = this.room.players[mySlot] ?? this.room.players[0];
    const slot = this.track.spawnSlots[mySlot % this.track.spawnSlots.length];
    const veh = getVehicleDef(me?.vehicleId ?? 'hachiro');
    this.predictedLocal = createInitialCarState(
      slot.x,
      slot.z,
      slot.yaw,
      slot.trackIndex,
      veh.nitroCapacity,
      slot.y,
      slot.pitch,
    );
    this.prevPredictedLocal = { ...this.predictedLocal };

    this.recorder = new ReplayRecorder({
      trackId: opts.trackId,
      timeOfDay: opts.timeOfDay ?? opts.room.settings.timeOfDay ?? 'midnight',
      weather: this.weather,
      laps: this.laps,
      cars: this.room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        vehicleId: p.vehicleId,
        color: p.color,
        vinyl: p.vinyl ?? 'two-tone',
        wheelStyle: p.wheelStyle ?? '5-spoke',
        spoilerStyle: p.spoilerStyle ?? 'stock',
        headlightTint: p.headlightTint ?? 'warm',
        customization: p.customization,
        isLocal: !this.isSpectating && p.id === this.localPlayerId,
      })),
    });

    this.lastStepPerfMs = performance.now();
    this.syncRenderCars(1);
  }

  start(): void {
    this.socket.on('race:countdown', this.onCountdown);
    this.socket.on('race:start', this.onStart);
    this.socket.on('race:snapshot', this.onSnapshot);
    this.socket.on('race:event', this.onEvent);
    this.socket.on('race:results', this.onResults);
    this.socket.on('room:update', this.onRoomUpdate);

    // Only active racers signal race:loaded; spectators passively observe
    if (!this.isSpectating) {
      this.socket.emit('race:loaded');
    }

    this.lastStepPerfMs = performance.now();
    this.accumulatorS = 0;
    this.intervalId = window.setInterval(() => {
      // Only step from fallback interval when RAF is genuinely suspended/hidden (>180ms),
      // never racing active low-FPS (15-25 FPS) integrated-GPU render frames.
      if (performance.now() - this.lastStepPerfMs > 180) {
        this.advanceSimulation(performance.now());
        this.syncRenderCars(1);
      }
    }, 50);
  }

  dispose(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.socket.off('race:countdown', this.onCountdown);
    this.socket.off('race:start', this.onStart);
    this.socket.off('race:snapshot', this.onSnapshot);
    this.socket.off('race:event', this.onEvent);
    this.socket.off('race:results', this.onResults);
    this.socket.off('room:update', this.onRoomUpdate);
  }

  getCountdownProgress(): number | null {
    if (this.startAtServerMs === null) return null;
    const serverNow = this.clockSync.serverNow();
    if (serverNow >= this.startAtServerMs) return null;
    const rem = this.startAtServerMs - serverNow;
    return Math.max(0, Math.min(1, 1 - rem / COUNTDOWN_MS));
  }

  getReplay(): RecordedReplay {
    return this.recorder.finalize(this.results);
  }

  private onRoomUpdate = (room: RoomState): void => {
    this.room = room;
  };

  private onCountdown = (payload: RaceCountdownPayload): void => {
    this.startAtServerMs = payload.startAt;
  };

  private onStart = (payload: RaceStartPayload): void => {
    this.startAtServerMs = payload.startAt;
    this.raceStarted = true;
    this.lastCountdownLabel = 'GO!';
    this.opts.onCountdownBeep?.('GO!');
  };

  private onEvent = (ev: RaceEvent): void => {
    this.recorder.recordEvent(this.raceTimeMs, ev);
    this.opts.onEvent?.(ev);
  };

  private onResults = (results: RaceResults): void => {
    this.results = results;
    this.opts.onResults?.(results);
  };

  private estimateClientSlipstream(state: CarState): number {
    const others = this.renderCars
      .filter((c) => c.id !== this.localPlayerId)
      .map((c) => ({
        id: c.id,
        state: c.state,
        eligibleLeader: !c.disconnected && !c.progress.dnf,
      }));
    return computeSlipstreamTarget(this.localPlayerId, state, others, this.collisionMode);
  }

  private onSnapshot = (snap: Snapshot): void => {
    const now = performance.now();
    if (this.lastSnapTimeMs > 0) {
      const dtS = (now - this.lastSnapTimeMs) / 1000;
      if (dtS > 0.01) {
        const instSnapHz = 1 / dtS;
        const instTickHz = (snap.tick - this.lastSnapTick) / dtS;
        this.measuredSnapHz = this.measuredSnapHz * 0.75 + instSnapHz * 0.25;
        if (instTickHz > 0) {
          this.measuredServerTickHz = this.measuredServerTickHz * 0.75 + instTickHz * 0.25;
        }
      }
    }
    this.lastSnapTimeMs = now;
    this.lastSnapTick = snap.tick;
    this.raceTimeMs = snap.raceTimeMs;
    this.buffer.push(snap);

    // Record authoritative snapshot into local replay buffer
    const replayCars: ReplayCarFrame[] = snap.players.map((p) => ({
      id: p.id,
      x: p.state.x,
      y: p.state.y,
      z: p.state.z,
      yaw: p.state.yaw,
      pitch: p.state.pitch,
      roll: p.state.roll,
      vx: p.state.vx,
      vy: p.state.vy,
      vz: p.state.vz,
      yawRate: p.state.yawRate,
      slipAngle: p.state.slipAngle,
      weightTransfer: p.state.weightTransfer,
      lateralG: p.state.lateralG,
      steerInput: p.state.steerInput,
      drifting: p.state.drifting,
      driftFactor: p.state.driftFactor,
      braking: p.state.braking,
      reversing: p.state.reversing,
      boostTimer: p.state.boostTimer,
      slipstream: p.state.slipstream,
      inGutter: p.state.inGutter,
      gear: p.state.gear,
      rpm: p.state.rpm,
      trackIndex: p.state.trackIndex,
      place: p.place,
    }));
    this.recorder.recordFrame(snap.raceTimeMs, replayCars);

    if (this.isSpectating) {
      if (snap.raceTimeMs > 0) this.raceStarted = true;
      return;
    }

    // Server reconciliation for local racer
    const me = snap.players.find((p) => p.id === this.localPlayerId);
    if (!me) return;

    this.localProgress = me.progress;
    this.localPlace = me.place;

    const oldX = this.predictedLocal.x + this.visualErrorX;
    const oldY = this.predictedLocal.y + this.visualErrorY;
    const oldZ = this.predictedLocal.z + this.visualErrorZ;
    const oldYaw = normalizeAngle(this.predictedLocal.yaw + this.visualErrorYaw);
    const respawned = me.progress.respawnCount !== this.lastRespawnCount;
    this.lastRespawnCount = me.progress.respawnCount;

    this.pendingInputs = this.pendingInputs.filter((f) => f.seq > me.lastSeq);

    const myMeta = this.room.players.find((p) => p.id === this.localPlayerId);
    const vehicle = getVehicleDef(myMeta?.vehicleId ?? 'hachiro');
    let reconciled: CarState = { ...me.state };
    const frozen = me.progress.disconnected || me.progress.dnf;
    const slipTarget = this.estimateClientSlipstream(reconciled);
    for (const f of this.pendingInputs) {
      reconciled = stepCar(reconciled, f, vehicle, this.track, TICK_DT, frozen, this.handlingMode, {
        weather: this.weather,
        slipstreamTarget: slipTarget,
      }).state;
    }

    const errX = oldX - reconciled.x;
    const errY = oldY - reconciled.y;
    const errZ = oldZ - reconciled.z;
    const errYaw = normalizeAngle(oldYaw - reconciled.yaw);
    const errDist = Math.hypot(errX, errY, errZ);
    this.lastReconcileErrM = errDist;
    if (errDist > 0.02 || Math.abs(errYaw) > 0.005) {
      this.reconcileTimestampsMs.push(now);
      const cutoff = now - 1000;
      while (this.reconcileTimestampsMs.length > 0 && this.reconcileTimestampsMs[0] < cutoff) {
        this.reconcileTimestampsMs.shift();
      }
    }

    if (respawned || errDist > 6.0) {
      this.visualErrorX = 0;
      this.visualErrorY = 0;
      this.visualErrorZ = 0;
      this.visualErrorYaw = 0;
      this.prevPredictedLocal = { ...reconciled };
    } else {
      this.visualErrorX = errX;
      this.visualErrorY = errY;
      this.visualErrorZ = errZ;
      this.visualErrorYaw = errYaw;
      const shiftX = reconciled.x - this.predictedLocal.x;
      const shiftY = reconciled.y - this.predictedLocal.y;
      const shiftZ = reconciled.z - this.predictedLocal.z;
      const shiftYaw = normalizeAngle(reconciled.yaw - this.predictedLocal.yaw);
      this.prevPredictedLocal = {
        ...this.prevPredictedLocal,
        x: this.prevPredictedLocal.x + shiftX,
        y: this.prevPredictedLocal.y + shiftY,
        z: this.prevPredictedLocal.z + shiftZ,
        yaw: normalizeAngle(this.prevPredictedLocal.yaw + shiftYaw),
      };
    }

    this.predictedLocal = reconciled;
  };

  private advanceSimulation(nowMs: number): void {
    const elapsedS = Math.min(0.1, Math.max(0, (nowMs - this.lastStepPerfMs) / 1000));
    this.lastStepPerfMs = nowMs;
    this.accumulatorS += elapsedS;

    let steps = 0;
    while (this.accumulatorS >= TICK_DT && steps < 4) {
      this.fixedTick();
      this.accumulatorS -= TICK_DT;
      steps += 1;
    }
    if (this.accumulatorS >= TICK_DT) {
      this.accumulatorS = this.accumulatorS % TICK_DT;
    }
  }

  private fixedTick = (): void => {
    const serverNow = this.clockSync.serverNow();

    if (this.startAtServerMs !== null && serverNow < this.startAtServerMs) {
      const rem = this.startAtServerMs - serverNow;
      const label = rem > 2000 ? '3' : rem > 1000 ? '2' : '1';
      if (label !== this.lastCountdownLabel) {
        this.lastCountdownLabel = label;
        this.opts.onCountdownBeep?.(label);
      }
      return;
    }

    if (this.isSpectating) return;

    if (this.raceStarted && !this.localProgress.finished && !this.localProgress.dnf) {
      this.prevPredictedLocal = { ...this.predictedLocal };

      this.seq += 1;
      const personalSensitivity = useSettingsStore.getState().steeringSensitivity;
      const frame = this.autopilot
        ? computeAutopilotInput(this.predictedLocal, this.track, this.seq, 0)
        : this.input.sample(this.seq, TICK_DT, personalSensitivity);

      this.socket.emit('player:input', frame);
      this.pendingInputs.push(frame);
      if (this.pendingInputs.length > 60) {
        this.pendingInputs.shift();
      }

      const myMeta = this.room.players.find((p) => p.id === this.localPlayerId);
      const vehicle = getVehicleDef(myMeta?.vehicleId ?? 'hachiro');
      const slipTarget = this.estimateClientSlipstream(this.predictedLocal);
      this.predictedLocal = stepCar(
        this.predictedLocal,
        frame,
        vehicle,
        this.track,
        TICK_DT,
        false,
        this.handlingMode,
        {
          weather: this.weather,
          slipstreamTarget: slipTarget,
        },
      ).state;
      this.steerAngles.set(this.localPlayerId, frame.steer * 0.45);
    } else if (this.raceStarted) {
      this.prevPredictedLocal = { ...this.predictedLocal };
    }
  };

  updateRender(dt: number): void {
    this.advanceSimulation(performance.now());

    const decay = Math.exp(-dt * 9);
    this.visualErrorX *= decay;
    this.visualErrorY *= decay;
    this.visualErrorZ *= decay;
    this.visualErrorYaw *= decay;
    if (Math.abs(this.visualErrorX) < 0.005) this.visualErrorX = 0;
    if (Math.abs(this.visualErrorY) < 0.005) this.visualErrorY = 0;
    if (Math.abs(this.visualErrorZ) < 0.005) this.visualErrorZ = 0;
    if (Math.abs(this.visualErrorYaw) < 0.002) this.visualErrorYaw = 0;

    const alpha =
      !this.isSpectating && this.raceStarted && !this.localProgress.finished && !this.localProgress.dnf
        ? Math.max(0, Math.min(1, this.accumulatorS / TICK_DT))
        : 1;
    this.syncRenderCars(alpha);
  }

  private syncRenderCars(alpha: number): void {
    const t = Math.max(0, Math.min(1, alpha));
    const serverNow = this.clockSync.serverNow();
    const out: RenderCarState[] = [];

    this.room.players.forEach((p, idx) => {
      const isLocal = !this.isSpectating && p.id === this.localPlayerId;
      if (isLocal) {
        const interpX = lerp(this.prevPredictedLocal.x, this.predictedLocal.x, t);
        const interpY = lerp(this.prevPredictedLocal.y, this.predictedLocal.y, t);
        const interpZ = lerp(this.prevPredictedLocal.z, this.predictedLocal.z, t);
        const interpYaw = lerpAngle(this.prevPredictedLocal.yaw, this.predictedLocal.yaw, t);
        const displayState: CarState = {
          ...this.predictedLocal,
          x: interpX + this.visualErrorX,
          y: interpY + this.visualErrorY,
          z: interpZ + this.visualErrorZ,
          yaw: normalizeAngle(interpYaw + this.visualErrorYaw),
          pitch: lerp(this.prevPredictedLocal.pitch, this.predictedLocal.pitch, t),
          roll: lerp(this.prevPredictedLocal.roll, this.predictedLocal.roll, t),
          vx: lerp(this.prevPredictedLocal.vx, this.predictedLocal.vx, t),
          vy: lerp(this.prevPredictedLocal.vy, this.predictedLocal.vy, t),
          vz: lerp(this.prevPredictedLocal.vz, this.predictedLocal.vz, t),
          yawRate: lerp(this.prevPredictedLocal.yawRate, this.predictedLocal.yawRate, t),
          slopeGradient: lerp(
            this.prevPredictedLocal.slopeGradient,
            this.predictedLocal.slopeGradient,
            t,
          ),
          slipAngle: lerp(this.prevPredictedLocal.slipAngle, this.predictedLocal.slipAngle, t),
          lateralG: lerp(this.prevPredictedLocal.lateralG, this.predictedLocal.lateralG, t),
          weightTransfer: lerp(
            this.prevPredictedLocal.weightTransfer,
            this.predictedLocal.weightTransfer,
            t,
          ),
          slipstream: lerp(this.prevPredictedLocal.slipstream, this.predictedLocal.slipstream, t),
          gutterFactor: lerp(
            this.prevPredictedLocal.gutterFactor,
            this.predictedLocal.gutterFactor,
            t,
          ),
        };
        out.push({
          id: p.id,
          nickname: p.nickname,
          vehicleId: p.vehicleId,
          color: p.color,
          vinyl: p.vinyl ?? 'two-tone',
          wheelStyle: p.wheelStyle ?? '5-spoke',
          spoilerStyle: p.spoilerStyle ?? 'stock',
          headlightTint: p.headlightTint ?? 'warm',
          customization: p.customization,
          isLocal: true,
          state: displayState,
          progress: this.localProgress,
          place: this.localPlace,
          steerAngle: this.steerAngles.get(p.id) ?? 0,
          wheelSpin: this.wheelSpins.get(p.id) ?? 0,
          disconnected: !p.connected,
        });
      } else {
        const sampled = this.buffer.samplePlayer(p.id, serverNow);
        if (sampled) {
          out.push({
            id: p.id,
            nickname: p.nickname,
            vehicleId: p.vehicleId,
            color: p.color,
            vinyl: p.vinyl ?? 'two-tone',
            wheelStyle: p.wheelStyle ?? '5-spoke',
            spoilerStyle: p.spoilerStyle ?? 'stock',
            headlightTint: p.headlightTint ?? 'warm',
            customization: p.customization,
            isLocal: false,
            state: sampled.state,
            progress: sampled.progress,
            place: sampled.place,
            steerAngle: sampled.state.steerInput * 0.42,
            wheelSpin: 0,
            disconnected: !p.connected || sampled.progress.disconnected,
          });
        } else {
          const slot = this.track.spawnSlots[idx % this.track.spawnSlots.length];
          const veh = getVehicleDef(p.vehicleId);
          out.push({
            id: p.id,
            nickname: p.nickname,
            vehicleId: p.vehicleId,
            color: p.color,
            vinyl: p.vinyl ?? 'two-tone',
            wheelStyle: p.wheelStyle ?? '5-spoke',
            spoilerStyle: p.spoilerStyle ?? 'stock',
            headlightTint: p.headlightTint ?? 'warm',
            customization: p.customization,
            isLocal: false,
            state: createInitialCarState(
              slot.x,
              slot.z,
              slot.yaw,
              slot.trackIndex,
              veh.nitroCapacity,
              slot.y,
              slot.pitch,
            ),
            progress: createInitialProgress(0),
            place: idx + 1,
            steerAngle: 0,
            wheelSpin: 0,
            disconnected: !p.connected,
          });
        }
      }
    });

    this.renderCars = out;
  }

  getRenderCars(): readonly RenderCarState[] {
    return this.renderCars;
  }

  getLocalRenderCar(): RenderCarState | undefined {
    if (this.isSpectating) return this.renderCars[0];
    return this.renderCars.find((c) => c.isLocal);
  }

  requestReset(): void {
    if (this.isSpectating) return;
    this.socket.emit('vehicle:reset', () => undefined);
  }

  getResults(): RaceResults | null {
    return this.results;
  }

  getHudState(targetCarId?: string): Partial<RaceHudState> {
    const local = targetCarId
      ? this.renderCars.find((c) => c.id === targetCarId) ?? this.getLocalRenderCar()
      : this.getLocalRenderCar();
    if (!local) return {};
    const vehicle = getVehicleDef(local.vehicleId);
    const speedMs = Math.hypot(local.state.vx, local.state.vz);
    const gate = this.track.checkpoints[local.progress.nextCheckpoint];
    const desiredYaw = Math.atan2(gate.x - local.state.x, gate.z - local.state.z);
    const checkpointAngleRad = normalizeAngle(desiredYaw - local.state.yaw);

    const serverNow = this.clockSync.serverNow();
    let countdownLabel: string | null = null;
    if (this.startAtServerMs !== null) {
      if (serverNow < this.startAtServerMs) {
        const rem = this.startAtServerMs - serverNow;
        countdownLabel = rem > 2000 ? '3' : rem > 1000 ? '2' : '1';
      } else if (serverNow < this.startAtServerMs + 900) {
        countdownLabel = 'GO!';
      }
    }

    const minimapDots: MinimapDot[] = this.renderCars.map((c) => ({
      id: c.id,
      x: c.state.x,
      z: c.state.z,
      color: c.color,
      isLocal: c.id === local.id,
    }));

    const nearby: NearbyRacer[] = this.renderCars
      .filter((c) => c.id !== local.id)
      .map((c) => ({
        id: c.id,
        nickname: c.nickname,
        color: c.color,
        gapM: Math.round(c.progress.distance - local.progress.distance),
        place: c.place,
      }))
      .sort((a, b) => Math.abs(a.gapM) - Math.abs(b.gapM))
      .slice(0, 3);

    const boosting = local.state.boostTimer > 0 || local.state.nitroCooldown > 0.6;
    const turboBar = boosting
      ? 1.45
      : Math.min(1.05, (speedMs / vehicle.maxSpeed) * 0.95);

    const fx = Math.sin(local.state.yaw);
    const fz = Math.cos(local.state.yaw);
    const rx = -fz;
    const rz = fx;
    const forwardSpeedMs = local.state.vx * fx + local.state.vz * fz;
    const lateralSpeedMs = local.state.vx * rx + local.state.vz * rz;
    const moveDirDeg =
      speedMs > 0.5 ? (Math.atan2(local.state.vx, local.state.vz) * 180) / Math.PI : (local.state.yaw * 180) / Math.PI;

    return {
      speedKmh: Math.round(speedMs * 3.6),
      gear: local.state.gear,
      rpm: local.state.rpm,
      turboBar,
      forwardSpeedMs,
      lateralSpeedMs,
      worldSpeedMs: speedMs,
      headingDeg: (local.state.yaw * 180) / Math.PI,
      moveDirDeg,
      slipAngleDeg: (local.state.slipAngle * 180) / Math.PI,
      yawRateRad: local.state.yawRate,
      frontGrip: local.state.frontGrip,
      rearGrip: local.state.rearGrip,
      steerInput: local.state.steerInput,
      rawSteerInput: this.input.getLastRawSteer(),
      processedSteerInput: this.input.getLastProcessedSteer(),
      effectiveSteerAngleDeg:
        (computeOriginalEffectiveSteerAngle(
          local.state.steerInput,
          vehicle.maxSteerAngle,
          speedMs,
          vehicle.maxSpeed,
        ) *
          180) /
        Math.PI,
      physicsTickMs: TICK_DT * 1000,
      driftFactor: local.state.driftFactor,
      handbrakeActive: local.state.handbrakeActive,
      stabilizationApplied: local.state.stabilizationApplied,
      weightTransfer: local.state.weightTransfer,
      lateralG: local.state.lateralG,
      place: local.place,
      totalRacers: this.renderCars.length,
      isSprint: !this.track.isClosed,
      courseLabel:
        this.track.format === 'downhill'
          ? 'KUROYAMA PEAK · DOWNHILL'
          : this.track.format === 'uphill'
            ? 'KUROYAMA PEAK · UPHILL'
            : 'KUROYAMA PASS · CIRCUIT',
      progressPct: local.progress.progressPct,
      elevationM: Math.round(this.track.altitudeBaseM + local.state.y),
      gradePct: Number((local.state.slopeGradient * 100).toFixed(1)),
      pitchDeg: Number(((local.state.pitch * 180) / Math.PI).toFixed(1)),
      lap: Math.min(this.laps, local.progress.lap + 1),
      totalLaps: this.laps,
      raceTimeMs: this.raceTimeMs,
      bestLapMs: local.progress.bestLapMs,
      nitroRatio: local.state.nitro / vehicle.nitroCapacity,
      drifting: local.state.drifting,
      braking: local.state.braking,
      boosting,
      slipstream: local.state.slipstream,
      inGutter: local.state.inGutter,
      gutterFactor: local.state.gutterFactor,
      gutterMode: local.state.gutterMode ?? 'none',
      gutterWheelMask: local.state.gutterWheelMask ?? 0,
      wheelSurfaces: local.state.wheelSurfaces ?? ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
      barrierContactSide: local.state.barrierContactSide ?? 0,
      barrierNormalVel: local.state.barrierNormalVel ?? 0,
      barrierTangentVel: local.state.barrierTangentVel ?? 0,
      lastBarrierSpeedLoss: local.state.lastBarrierSpeedLoss ?? 0,
      wrongWay: local.progress.wrongWay,
      finished: local.progress.finished,
      countdownLabel,
      checkpointAngleRad,
      minimapDots,
      nearby,
      phaseLabel: this.room.phase,
      serverTickRate: this.measuredServerTickHz,
      snapshotRateHz: this.measuredSnapHz,
      pendingInputs: this.pendingInputs.length,
      lastReconcileErrM: this.lastReconcileErrM,
      reconcileHz: (() => {
        const cutoff = performance.now() - 1000;
        while (this.reconcileTimestampsMs.length > 0 && this.reconcileTimestampsMs[0] < cutoff) {
          this.reconcileTimestampsMs.shift();
        }
        return this.reconcileTimestampsMs.length;
      })(),
    };
  }
}
