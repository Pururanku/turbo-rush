import {
  COUNTDOWN_MS,
  RaceSimulation,
  TICK_DT,
  VEHICLE_COLORS,
  VEHICLE_LIST,
  computeAutopilotInput,
  computeOriginalEffectiveSteerAngle,
  getTrack,
  getVehicleDef,
  lerp,
  lerpAngle,
  normalizeAngle,
  type BuiltTrack,
  type CarState,
  type CollisionMode,
  type HandlingMode,
  type HeadlightTint,
  type RaceEvent,
  type RaceResults,
  type SpoilerStyle,
  type TimeOfDay,
  type TrackId,
  type VehicleColor,
  type VehicleCustomization,
  type VehicleId,
  type VinylStyle,
  type WeatherType,
  type WheelStyle,
} from '@turbo-rush/shared';
import type { MinimapDot, NearbyRacer, RaceHudState } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  ReplayRecorder,
  type RecordedReplay,
  type ReplayCarFrame,
} from '../replay/replayTypes';
import type { GameController, RenderCarState } from './GameController';
import { KeyboardInput, isAutopilotRequested } from './input';

export interface LocalRaceOptions {
  trackId: TrackId;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  collisionMode?: CollisionMode;
  handlingMode: HandlingMode;
  laps: number;
  playerNickname: string;
  playerVehicleId: VehicleId;
  playerColor: VehicleColor;
  playerVinyl: VinylStyle;
  playerWheelStyle?: WheelStyle;
  playerSpoilerStyle?: SpoilerStyle;
  playerHeadlightTint?: HeadlightTint;
  playerCustomization?: VehicleCustomization;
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
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization?: VehicleCustomization;
  isBot: boolean;
  laneOffset: number;
  wheelSpin: number;
  steerAngle: number;
}

export class LocalGameController implements GameController {
  readonly track: BuiltTrack;
  readonly localPlayerId = 'local';
  readonly laps: number;
  readonly weather: WeatherType;
  readonly isSpectating = false;

  private sim: RaceSimulation;
  private metas: EntrantMeta[] = [];
  private input: KeyboardInput;
  private opts: LocalRaceOptions;
  private intervalId: number | null = null;
  private startTimeMs = 0;
  private firstFrameRendered = false;
  private paused = false;
  private pausedAtMs: number | null = null;
  private seq = 0;
  private autopilot: boolean;
  private gutterAutopilot: boolean;
  private draftAutopilot: boolean;
  private lastCountdownLabel: string | null = null;
  private results: RaceResults | null = null;
  private finishedEmitted = false;
  private renderCars: RenderCarState[] = [];
  private prevStates = new Map<string, CarState>();
  private currStates = new Map<string, CarState>();
  private accumulatorS = 0;
  private lastStepPerfMs = 0;
  private recorder: ReplayRecorder;

  constructor(opts: LocalRaceOptions) {
    this.opts = opts;
    this.track = getTrack(opts.trackId);
    this.laps = opts.laps;
    this.weather = opts.weather ?? 'clear';
    this.input = opts.input;
    this.autopilot = isAutopilotRequested();
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    this.gutterAutopilot = this.autopilot && params?.get('gutter') === '1';
    this.draftAutopilot = this.autopilot && params?.get('draft') === '1';

    this.metas.push({
      id: this.localPlayerId,
      nickname: opts.playerNickname.trim() || 'Driver',
      vehicleId: opts.playerVehicleId,
      color: opts.playerColor,
      vinyl: opts.playerVinyl,
      wheelStyle: opts.playerWheelStyle ?? '5-spoke',
      spoilerStyle: opts.playerSpoilerStyle ?? 'stock',
      headlightTint: opts.playerHeadlightTint ?? 'warm',
      customization: opts.playerCustomization,
      isBot: false,
      laneOffset: 0,
      wheelSpin: 0,
      steerAngle: 0,
    });

    const botNames = ['KENJI', 'REN', 'HARUTO'];
    const botVinyls: VinylStyle[] = ['touge-club', 'racing-stripe', 'clean'];
    const botWheels: WheelStyle[] = ['rally-gold', 'mesh', 'deep-dish'];
    const botSpoilers: SpoilerStyle[] = ['stock', 'gt-wing', 'ducktail'];
    const botTints: HeadlightTint[] = ['amber-fog', 'xenon', 'warm'];
    const botLanes = this.draftAutopilot ? [0, 3.2, -1.6] : [-3.2, 3.2, -1.6];
    const rivalPool = VEHICLE_LIST.filter((v) => v.id !== opts.playerVehicleId);

    for (let i = 0; i < Math.min(3, Math.max(0, opts.botCount)); i++) {
      const vehicle = rivalPool[(i + 2) % rivalPool.length] ?? VEHICLE_LIST[(i + 1) % VEHICLE_LIST.length];
      const color =
        VEHICLE_COLORS.find((c) => c !== opts.playerColor && !this.metas.some((m) => m.color === c)) ??
        VEHICLE_COLORS[(i + 1) % VEHICLE_COLORS.length];
      this.metas.push({
        id: `bot_${i}`,
        nickname: botNames[i] ?? `TOUGE ${i + 1}`,
        vehicleId: vehicle.id,
        color,
        vinyl: botVinyls[i % botVinyls.length],
        wheelStyle: botWheels[i % botWheels.length],
        spoilerStyle: botSpoilers[i % botSpoilers.length],
        headlightTint: botTints[i % botTints.length],
        isBot: true,
        laneOffset: botLanes[i % botLanes.length],
        wheelSpin: 0,
        steerAngle: 0,
      });
    }

    this.sim = new RaceSimulation(
      this.track,
      this.laps,
      this.metas.map((m, idx) => ({
        id: m.id,
        nickname: m.nickname,
        vehicleId: m.vehicleId,
        color: m.color,
        slot: this.draftAutopilot ? (idx === 0 ? 2 : idx === 1 ? 0 : idx) : idx,
      })),
      'SOLO',
      opts.handlingMode,
      this.weather,
      opts.collisionMode ?? 'full',
    );

    this.recorder = new ReplayRecorder({
      trackId: opts.trackId,
      timeOfDay: opts.timeOfDay ?? 'midnight',
      weather: this.weather,
      laps: this.laps,
      cars: this.metas.map((m) => ({
        id: m.id,
        nickname: m.nickname,
        vehicleId: m.vehicleId,
        color: m.color,
        vinyl: m.vinyl,
        wheelStyle: m.wheelStyle,
        spoilerStyle: m.spoilerStyle,
        headlightTint: m.headlightTint,
        customization: m.customization,
        isLocal: !m.isBot,
      })),
    });

    this.startTimeMs = performance.now();
    this.lastStepPerfMs = this.startTimeMs;
    this.captureTickStates(true);
    this.syncRenderCars(1);
    this.recordReplaySnapshot();
  }

  start(): void {
    const now = performance.now();
    this.firstFrameRendered = false;
    if (!this.paused) {
      this.startTimeMs = now;
      this.lastStepPerfMs = now;
    } else {
      this.startTimeMs = now;
      this.pausedAtMs = now;
      this.lastStepPerfMs = now;
    }
    this.accumulatorS = 0;
    this.intervalId = window.setInterval(() => {
      if (this.paused) return;
      const nowMs = performance.now();
      if (!this.firstFrameRendered) {
        // Only engage headless/no-RAF fallback after generous shader-compile grace, resetting startTimeMs
        if (nowMs - this.startTimeMs > 4500) {
          this.firstFrameRendered = true;
          this.startTimeMs = nowMs;
          this.lastStepPerfMs = nowMs;
        }
        return;
      }
      if (nowMs - this.lastStepPerfMs > 80) {
        this.advanceSimulation(nowMs);
      }
    }, 50);
  }

  dispose(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    const now = performance.now();
    if (paused) {
      this.pausedAtMs = now;
    } else if (this.pausedAtMs !== null) {
      const pauseDelta = now - this.pausedAtMs;
      this.startTimeMs += pauseDelta;
      this.lastStepPerfMs = now;
      this.pausedAtMs = null;
    }
  }

  getCountdownProgress(): number | null {
    const now = this.paused && this.pausedAtMs !== null ? this.pausedAtMs : performance.now();
    const elapsed = now - this.startTimeMs;
    if (elapsed >= COUNTDOWN_MS) return null;
    return Math.max(0, Math.min(1, elapsed / COUNTDOWN_MS));
  }

  getReplay(): RecordedReplay {
    return this.recorder.finalize(this.results);
  }

  private recordReplaySnapshot(): void {
    const snap = this.sim.getSnapshot(Date.now());
    const cars: ReplayCarFrame[] = snap.players.map((p) => ({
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
    this.recorder.recordFrame(this.sim.raceTimeMs, cars);
  }

  private advanceSimulation(nowMs: number): void {
    if (this.paused) return;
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
    let autopilotLane = 0;
    if (this.gutterAutopilot) {
      const idx = localCar.trackIndex;
      const upcoming = this.track.gutterZones.find(
        (gz) => idx >= gz.startSampleIndex - 28 && idx <= gz.endSampleIndex + 4,
      );
      if (upcoming) {
        const localVeh = getVehicleDef(this.opts.playerVehicleId);
        // Position the car center so its inside wheels ride squarely through the concrete gutter trough
        const gutterCenter = upcoming.innerEdge + upcoming.width * 0.5;
        autopilotLane = upcoming.side * (gutterCenter - localVeh.dimensions.trackHalfX);
      }
    }
    const personalSensitivity = useSettingsStore.getState().steeringSensitivity;
    const localFrame = this.autopilot
      ? computeAutopilotInput(localCar, this.track, this.seq, autopilotLane)
      : this.input.sample(this.seq, TICK_DT, personalSensitivity);
    this.sim.queueInput(this.localPlayerId, localFrame);

    for (const m of this.metas) {
      if (!m.isBot) continue;
      const car = this.sim.getCarState(m.id)!;
      this.sim.queueInput(m.id, computeAutopilotInput(car, this.track, this.seq, m.laneOffset));
    }

    const events = this.sim.step(TICK_DT);
    for (const ev of events) {
      this.recorder.recordEvent(this.sim.raceTimeMs, ev);
      this.opts.onEvent?.(ev);
    }

    for (const m of this.metas) {
      const car = this.sim.getCarState(m.id)!;
      const speed = Math.hypot(car.vx, car.vz);
      m.wheelSpin += speed * TICK_DT * 2.4;
      m.steerAngle = car.steerInput * 0.42;
    }

    this.captureTickStates(false);
    this.recordReplaySnapshot();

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
        slipstream: lerp(prev.slipstream, curr.slipstream, t),
        gutterFactor: lerp(prev.gutterFactor, curr.gutterFactor, t),
        gutterSuspensionDrop: lerp(prev.gutterSuspensionDrop, curr.gutterSuspensionDrop, t),
      };
      return {
        id: p.id,
        nickname: meta.nickname,
        vehicleId: meta.vehicleId,
        color: meta.color,
        vinyl: meta.vinyl,
        wheelStyle: meta.wheelStyle,
        spoilerStyle: meta.spoilerStyle,
        headlightTint: meta.headlightTint,
        customization: meta.customization,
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
    if (!this.firstFrameRendered) {
      // Begin the 3-2-1 countdown strictly once the first 3D frame has finished compiling & rendering
      this.firstFrameRendered = true;
      const now = performance.now();
      this.startTimeMs = now;
      this.lastStepPerfMs = now;
      if (this.paused) this.pausedAtMs = now;
    }
    if (this.paused) return;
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
    if (this.paused) return;
    this.sim.requestReset(this.localPlayerId, performance.now());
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

    const now = this.paused && this.pausedAtMs !== null ? this.pausedAtMs : performance.now();
    const elapsed = now - this.startTimeMs;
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
      reconcileHz: 0,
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
      phaseLabel: this.sim.started ? (local.progress.finished ? 'finished' : 'racing') : 'countdown',
    };
  }
}
