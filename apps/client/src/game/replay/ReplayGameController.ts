import {
  createInitialProgress,
  getTrack,
  getVehicleDef,
  type BuiltTrack,
  type CarState,
  type RaceResults,
  type WeatherType,
} from '@turbo-rush/shared';
import type { RaceHudState } from '../../stores/useRaceStore';
import type { GameController, RenderCarState } from '../systems/GameController';
import { sampleReplayAtTime, type RecordedReplay } from './replayTypes';

export class ReplayGameController implements GameController {
  readonly track: BuiltTrack;
  readonly localPlayerId: string;
  readonly laps: number;
  readonly weather: WeatherType;
  readonly isSpectating = true;
  readonly replay: RecordedReplay;

  playing = true;
  playbackSpeed = 1;
  currentTimeMs = 0;
  focusedCarId: string;

  private renderCars: RenderCarState[] = [];

  constructor(replay: RecordedReplay) {
    this.replay = replay;
    this.track = getTrack(replay.trackId);
    this.laps = replay.laps;
    this.weather = replay.weather;
    const localCar = replay.cars.find((c) => c.isLocal) ?? replay.cars[0];
    this.localPlayerId = localCar?.id ?? 'replay';
    this.focusedCarId = this.localPlayerId;
    this.syncAt(0);
  }

  start(): void {
    this.playing = true;
  }

  dispose(): void {
    this.playing = false;
  }

  setPaused(paused: boolean): void {
    this.playing = !paused;
  }

  seek(timeMs: number): void {
    this.currentTimeMs = Math.max(0, Math.min(this.replay.durationMs, timeMs));
    this.syncAt(this.currentTimeMs);
  }

  restart(): void {
    this.currentTimeMs = 0;
    this.playing = true;
    this.syncAt(0);
  }

  setFocusedCarId(id: string): void {
    if (this.replay.cars.some((c) => c.id === id)) {
      this.focusedCarId = id;
    }
  }

  updateRender(dt: number): void {
    if (this.playing && this.replay.durationMs > 0) {
      this.currentTimeMs += dt * 1000 * this.playbackSpeed;
      if (this.currentTimeMs >= this.replay.durationMs) {
        this.currentTimeMs = this.replay.durationMs;
        this.playing = false;
      }
    }
    this.syncAt(this.currentTimeMs);
  }

  private syncAt(timeMs: number): void {
    const frames = sampleReplayAtTime(this.replay, timeMs);
    this.renderCars = this.replay.cars.map((meta, idx) => {
      const f = frames.find((c) => c.id === meta.id) ?? frames[idx];
      const veh = getVehicleDef(meta.vehicleId);
      const state: CarState = f
        ? {
            x: f.x,
            y: f.y,
            z: f.z,
            yaw: f.yaw,
            pitch: f.pitch,
            roll: f.roll,
            vx: f.vx,
            vy: f.vy,
            vz: f.vz,
            yawRate: f.yawRate,
            slopeGradient: Math.tan(f.pitch),
            nitro: veh.nitroCapacity * 0.75,
            nitroCooldown: 0,
            boostTimer: f.boostTimer,
            drifting: f.drifting,
            braking: f.braking,
            reversing: f.reversing,
            steerInput: f.steerInput,
            gear: f.gear,
            rpm: f.rpm,
            frontGrip: 1,
            rearGrip: f.drifting ? 0.65 : 1,
            weightTransfer: f.weightTransfer,
            lateralG: f.lateralG,
            slipAngle: f.slipAngle,
            driftFactor: f.driftFactor,
            handbrakeActive: false,
            stabilizationApplied: 0,
            slipstream: f.slipstream,
            inGutter: f.inGutter,
            gutterFactor: f.inGutter ? 0.85 : 0,
            gutterMode: f.inGutter ? 'both-inside' : 'none',
            gutterSide: 0,
            gutterWheelMask: 0,
            gutterSuspensionDrop: f.inGutter ? 0.08 : 0,
            wheelSurfaces: ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
            barrierContactSide: 0,
            barrierContactTime: 0,
            barrierNormalVel: 0,
            barrierTangentVel: 0,
            lastBarrierSpeedLoss: 0,
            lastBarrierImpactSeverity: 0,
            lastBarrierNormalX: 0,
            lastBarrierNormalZ: 0,
            trackIndex: f.trackIndex,
          }
        : {
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            pitch: 0,
            roll: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            yawRate: 0,
            slopeGradient: 0,
            nitro: veh.nitroCapacity,
            nitroCooldown: 0,
            boostTimer: 0,
            drifting: false,
            braking: false,
            reversing: false,
            steerInput: 0,
            gear: 1,
            rpm: 1100,
            frontGrip: 1,
            rearGrip: 1,
            weightTransfer: 0,
            lateralG: 0,
            slipAngle: 0,
            driftFactor: 0,
            handbrakeActive: false,
            stabilizationApplied: 0,
            slipstream: 0,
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
            trackIndex: 0,
          };

      return {
        id: meta.id,
        nickname: meta.nickname,
        vehicleId: meta.vehicleId,
        color: meta.color,
        vinyl: meta.vinyl,
        wheelStyle: meta.wheelStyle,
        spoilerStyle: meta.spoilerStyle,
        headlightTint: meta.headlightTint,
        customization: meta.customization,
        isLocal: meta.id === this.focusedCarId,
        state,
        progress: createInitialProgress(f?.trackIndex ?? 0),
        place: f?.place ?? idx + 1,
        steerAngle: (f?.steerInput ?? 0) * 0.42,
        wheelSpin: 0,
        disconnected: false,
      };
    });
  }

  getRenderCars(): readonly RenderCarState[] {
    return this.renderCars;
  }

  getLocalRenderCar(): RenderCarState | undefined {
    return this.renderCars.find((c) => c.id === this.focusedCarId) ?? this.renderCars[0];
  }

  requestReset(): void {
    // No-op in replay playback
  }

  getResults(): RaceResults | null {
    return this.replay.results;
  }

  getReplay(): RecordedReplay {
    return this.replay;
  }

  getHudState(targetCarId?: string): Partial<RaceHudState> {
    const car = targetCarId
      ? this.renderCars.find((c) => c.id === targetCarId) ?? this.getLocalRenderCar()
      : this.getLocalRenderCar();
    if (!car) return {};
    const speedMs = Math.hypot(car.state.vx, car.state.vz);
    return {
      speedKmh: Math.round(speedMs * 3.6),
      gear: car.state.gear,
      rpm: car.state.rpm,
      place: car.place,
      totalRacers: this.renderCars.length,
      raceTimeMs: this.currentTimeMs,
      drifting: car.state.drifting,
      braking: car.state.braking,
      boosting: car.state.boostTimer > 0,
      slipstream: car.state.slipstream,
      inGutter: car.state.inGutter,
      gutterFactor: car.state.gutterFactor,
      elevationM: Math.round(this.track.altitudeBaseM + car.state.y),
      gradePct: Number((car.state.slopeGradient * 100).toFixed(1)),
      phaseLabel: 'replay',
    };
  }
}
