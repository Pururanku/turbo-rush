import {
  COUNTDOWN_MS,
  RaceSimulation,
  TICK_DT,
  TICK_RATE,
  VEHICLE_COLORS,
  VEHICLE_LIST,
  computeAutopilotInput,
  getTrack,
  getVehicleDef,
  normalizeAngle,
  type BuiltTrack,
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
        laneOffset: (i - 1) * 2.2,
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
    this.syncRenderCars();
  }

  start(): void {
    this.startTimeMs = performance.now();
    this.intervalId = window.setInterval(this.fixedTick, Math.round(1000 / TICK_RATE));
  }

  dispose(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private fixedTick = (): void => {
    const elapsed = performance.now() - this.startTimeMs;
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

    this.syncRenderCars();

    if (!this.finishedEmitted && this.sim.getProgress(this.localPlayerId)?.finished) {
      this.finishedEmitted = true;
      this.results = this.sim.getResults();
      window.setTimeout(() => {
        this.opts.onFinished?.(this.results!);
      }, 1500);
    }
  };

  private syncRenderCars(): void {
    const snap = this.sim.getSnapshot(Date.now());
    this.renderCars = snap.players.map((p) => {
      const meta = this.metas.find((m) => m.id === p.id)!;
      return {
        id: p.id,
        nickname: meta.nickname,
        vehicleId: meta.vehicleId,
        color: meta.color,
        vinyl: meta.vinyl,
        isLocal: p.id === this.localPlayerId,
        state: p.state,
        progress: p.progress,
        place: p.place,
        steerAngle: meta.steerAngle,
        wheelSpin: meta.wheelSpin,
        disconnected: false,
      };
    });
  }

  updateRender(_dt: number): void {
    // Fixed interval drives sim steadily regardless of render FPS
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
