import {
  COUNTDOWN_MS,
  RaceSimulation,
  TICK_DT,
  VEHICLE_COLORS,
  VEHICLE_LIST,
  computeAutopilotInput,
  getTrack,
  getVehicleDef,
  lerp,
  lerpAngle,
  normalizeAngle,
  type BuiltTrack,
  type CarState,
  type HandlingMode,
  type RaceEvent,
  type RaceResults,
  type TrackId,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
} from '@turbo-rush/shared';
import type { MinimapDot, NearbyRacer, RaceHudState } from '../../stores/useRaceStore';
import type { GameController, RenderCarState } from './GameController';
import { KeyboardInput, isAutopilotRequested } from './input';

export interface LocalRaceOptions {
  trackId: TrackId;
  handlingMode: HandlingMode;
  laps: number;
  playerNickname: string;
  playerVehicleId: VehicleId;
  playerColor: VehicleColor;
  playerVinyl: VinylStyle;
  botCount: number;
  input: KeyboardInput;
  onEvent?: (event: RaceEvent) => void;
  onCountdownBeep?: (label: string) => void;
  onFinished?: (results: RaceResults) => void;
}

interface EntrantMeta {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: string;
  vinyl: VinylStyle;
  isBot: boolean;
  laneOffset: number;
  wheelSpin: number;
  steerAngle: number;
}

export class LocalGameController implements GameController {
  readonly track: BuiltTrack;
  readonly localPlayerId = 'local';
  readonly laps: number;

  private sim: RaceSimulation;
  private metas: EntrantMeta[] = [];
  private input: KeyboardInput;
  private opts: LocalRaceOptions;
  private intervalId: number | null = null;
  private startTimeMs = 0;
  private seq = 0;
  private autopilot: boolean;
  private lastCountdownLabel: string | null = null;
  private results: RaceResults | null = null;
  private finishedEmitted = false;
  private renderCars: RenderCarState[] = [];
  private prevStates = new Map<string, CarState>();
  private currStates = new Map<string, CarState>();
  private accumulatorS = 0;
  private lastStepPerfMs = 0;

  constructor(opts: LocalRaceOptions) {
    this.opts = opts;
    this.track = getTrack(opts.trackId);
    this.laps = opts.laps;
    this.input = opts.input;
    this.autopilot = isAutopilotRequested();

    this.metas.push({
      id: this.localPlayerId,
      nickname: opts.playerNickname.trim() || 'Driver',
      vehicleId: opts.playerVehicleId,
      color: opts.playerColor,
      vinyl: opts.playerVinyl,
      isBot: false,
      laneOffset: 0,
      wheelSpin: 0,
      steerAngle: 0,
    });

    const botNames = ['KENJI', 'REN', 'HARUTO'];
    const botVinyls: VinylStyle[] = ['touge-club', 'racing-stripe', 'clean'];
    const botLanes = [-3.2, 3.2, -1.6];
    for (let i = 0; i < Math.min(3, Math.max(0, opts.botCount)); i++) {
      const vehicle = VEHICLE_LIST[(i + 1) % VEHICLE_LIST.length];
      const color =
        VEHICLE_COLORS.find((c) => c !== opts.playerColor && !this.metas.some((m) => m.color === c)) ??
        VEHICLE_COLORS[(i + 1) % VEHICLE_COLORS.length];
      this.metas.push({
        id: `bot_${i}`,
        nickname: botNames[i] ?? `TOUGE ${i + 1}`,
        vehicleId: vehicle.id,
        color,
        vinyl: botVinyls[i % botVinyls.length],
        isBot: true,
        laneOffset: botLanes[i % botLanes.length],
        wheelSpin: 0,
        steerAngle: 0,
      });
    }

    this.sim = new RaceSimulation(
      this.track,
      this.laps,
      this.metas.map((m, slot) => ({
        id: m.id,
        nickname: m.nickname,
        vehicleId: m.vehicleId,
        color: m.color,
        slot,
      })),
      'SOLO',
      opts.handlingMode,
    );
    this.lastStepPerfMs = performance.now();
    this.captureTickStates(true);
    this.syncRenderCars(1);
  }

  start(): void {
    this.startTimeMs = performance.now();
    this.lastStepPerfMs = this.startTimeMs;
    this.accumulatorS = 0;
    // Background-tab fallback only; foreground rendering drives exact accumulator in updateRender()
    this.intervalId = window.setInterval(() => {
      if (performance.now() - this.lastStepPerfMs > 80) {
        this.advanceSimulation(performance.now());
      }
    }, 50);
  }

  dispose(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private advanceSimulation(nowMs: number): void {
    const elapsedS = Math.min(0.1, Math.max(0, (nowMs - this.lastStepPerfMs) / 1000));
    this.lastStepPerfMs = nowMs;
    this.accumulatorS += elapsedS;

    let steps = 0;
    while (this.accumulatorS >= TICK_DT && steps < 4) {
      this.fixedTick(nowMs);
      this.accumulatorS -= TICK_DT;
      steps += 1;
    }
    if (this.accumulatorS >= TICK_DT) {
      this.accumulatorS = this.accumulatorS % TICK_DT;
    }
  }

  private fixedTick = (nowMs: number): void => {
    const elapsed = nowMs - this.startTimeMs;
    if (elapsed < COUNTDOWN_MS) {
      const remaining = COUNTDOWN_MS - elapsed;
      const label = remaining > 2000 ? '3' : remaining > 1000 ? '2' : '1';
      if (label !== this.lastCountdownLabel) {
        this.lastCountdownLabel = label;
        this.opts.onCountdownBeep?.(label);
      }
      return;
    }

    if (!this.sim.started) {
      this.sim.setStarted(true);
      this.lastCountdownLabel = 'GO!';
      this.opts.onCountdownBeep?.('GO!');
    }

    this.seq += 1;
    const localCar = this.sim.getCarState(this.localPlayerId)!;
    const localFrame = this.autopilot
      ? computeAutopilotInput(localCar, this.track, this.seq, 0)
      : this.input.sample(this.seq, TICK_DT);
    this.sim.queueInput(this.localPlayerId, localFrame);

    for (const m of this.metas) {
      if (!m.isBot) continue;
      const car = this.sim.getCarState(m.id)!;
      this.sim.queueInput(m.id, computeAutopilotInput(car, this.track, this.seq, m.laneOffset));
    }

    const events = this.sim.step(TICK_DT);
    for (const ev of events) {
      this.opts.onEvent?.(ev);
    }

    for (const m of this.metas) {
      const car = this.sim.getCarState(m.id)!;
      const speed = Math.hypot(car.vx, car.vz);
      m.wheelSpin += speed * TICK_DT * 2.4;
      m.steerAngle = car.steerInput * 0.42;
    }

    this.captureTickStates(false);

    if (!this.finishedEmitted && this.sim.getProgress(this.localPlayerId)?.finished) {
      this.finishedEmitted = true;
      this.results = this.sim.getResults();
      window.setTimeout(() => {
        this.opts.onFinished?.(this.results!);
      }, 1500);
    }
  };

  private captureTickStates(resetPrev: boolean): void {
    for (const m of this.metas) {
      const next = this.sim.getCarState(m.id);
      if (!next) continue;
      const prev = this.currStates.get(m.id);
      if (resetPrev || !prev) {
        this.prevStates.set(m.id, { ...next });
      } else {
        // Snap prev on respawn teleport (> 6m jump in 3D)
        const jumpSq =
          (next.x - prev.x) ** 2 + (next.y - prev.y) ** 2 + (next.z - prev.z) ** 2;
        this.prevStates.set(m.id, jumpSq > 36 ? { ...next } : { ...prev });
      }
      this.currStates.set(m.id, { ...next });
    }
  }

  private syncRenderCars(alpha: number): void {
    const t = Math.max(0, Math.min(1, alpha));
    const snap = this.sim.getSnapshot(Date.now());
    this.renderCars = snap.players.map((p) => {
      const meta = this.metas.find((m) => m.id === p.id)!;
      const prev = this.prevStates.get(p.id) ?? p.state;
      const curr = this.currStates.get(p.id) ?? p.state;
      const interpState: CarState = {
        ...curr,
        x: lerp(prev.x, curr.x, t),
        y: lerp(prev.y, curr.y, t),
        z: lerp(prev.z, curr.z, t),
        yaw: lerpAngle(prev.yaw, curr.yaw, t),
        pitch: lerp(prev.pitch, curr.pitch, t),
        roll: lerp(prev.roll, curr.roll, t),
        vx: lerp(prev.vx, curr.vx, t),
        vy: lerp(prev.vy, curr.vy, t),
        vz: lerp(prev.vz, curr.vz, t),
        yawRate: lerp(prev.yawRate, curr.yawRate, t),
        slopeGradient: lerp(prev.slopeGradient, curr.slopeGradient, t),
        slipAngle: lerp(prev.slipAngle, curr.slipAngle, t),
        lateralG: lerp(prev.lateralG, curr.lateralG, t),
        weightTransfer: lerp(prev.weightTransfer, curr.weightTransfer, t),
      };
      return {
        id: p.id,
        nickname: meta.nickname,
        vehicleId: meta.vehicleId,
        color: meta.color,
        vinyl: meta.vinyl,
        isLocal: p.id === this.localPlayerId,
        state: interpState,
        progress: p.progress,
        place: p.place,
        steerAngle: meta.steerAngle,
        wheelSpin: meta.wheelSpin,
        disconnected: false,
      };
    });
  }

  updateRender(_dt: number): void {
    this.advanceSimulation(performance.now());
    const alpha = this.sim.started ? Math.max(0, Math.min(1, this.accumulatorS / TICK_DT)) : 1;
    this.syncRenderCars(alpha);
  }

  getRenderCars(): readonly RenderCarState[] {
    return this.renderCars;
  }

  getLocalRenderCar(): RenderCarState | undefined {
    return this.renderCars.find((c) => c.isLocal);
  }

  requestReset(): void {
    this.sim.requestReset(this.localPlayerId, performance.now());
  }

  getResults(): RaceResults | null {
    return this.results;
  }

  getHudState(): Partial<RaceHudState> {
    const local = this.getLocalRenderCar();
    if (!local) return {};
    const vehicle = getVehicleDef(local.vehicleId);
    const speedMs = Math.hypot(local.state.vx, local.state.vz);
    const gate = this.track.checkpoints[local.progress.nextCheckpoint];
    const desiredYaw = Math.atan2(gate.x - local.state.x, gate.z - local.state.z);
    const checkpointAngleRad = normalizeAngle(desiredYaw - local.state.yaw);

    const elapsed = performance.now() - this.startTimeMs;
    let countdownLabel: string | null = null;
    if (elapsed < COUNTDOWN_MS) {
      const rem = COUNTDOWN_MS - elapsed;
      countdownLabel = rem > 2000 ? '3' : rem > 1000 ? '2' : '1';
    } else if (elapsed < COUNTDOWN_MS + 900) {
      countdownLabel = 'GO!';
    }

    const minimapDots: MinimapDot[] = this.renderCars.map((c) => ({
      id: c.id,
      x: c.state.x,
      z: c.state.z,
      color: c.color,
      isLocal: c.isLocal,
    }));

    const nearby: NearbyRacer[] = this.renderCars
      .filter((c) => !c.isLocal)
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
      raceTimeMs: this.sim.raceTimeMs,
      bestLapMs: local.progress.bestLapMs,
      nitroRatio: local.state.nitro / vehicle.nitroCapacity,
      drifting: local.state.drifting,
      braking: local.state.braking,
      boosting,
      wrongWay: local.progress.wrongWay,
      finished: local.progress.finished,
      countdownLabel,
      checkpointAngleRad,
      minimapDots,
      nearby,
      phaseLabel: this.sim.started ? (local.progress.finished ? 'finished' : 'racing') : 'countdown',
    };
  }
}
