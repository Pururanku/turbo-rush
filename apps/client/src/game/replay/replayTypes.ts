import {
  lerp,
  lerpAngle,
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

export type ReplayCameraMode =
  | 'chase'
  | 'low-rear'
  | 'side-track'
  | 'roadside'
  | 'overhead'
  | 'orbit'
  | 'broadcast';

export interface ReplayCarMeta {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor | string;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization?: VehicleCustomization;
  isLocal: boolean;
}

export interface ReplayCarFrame {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  vx: number;
  vy: number;
  vz: number;
  yawRate: number;
  slipAngle: number;
  weightTransfer: number;
  lateralG: number;
  steerInput: number;
  drifting: boolean;
  driftFactor: number;
  braking: boolean;
  reversing: boolean;
  boostTimer: number;
  slipstream: number;
  inGutter: boolean;
  gear: number;
  rpm: number;
  trackIndex: number;
  place: number;
}

export interface ReplayFrame {
  timeMs: number;
  cars: ReplayCarFrame[];
}

export interface RecordedReplay {
  id: string;
  createdAt: number;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  laps: number;
  durationMs: number;
  cars: ReplayCarMeta[];
  frames: ReplayFrame[];
  events: { timeMs: number; event: RaceEvent }[];
  results: RaceResults | null;
}

export const MAX_REPLAY_FRAMES = 6000; // ~6.6 minutes at 15 Hz, strictly bounded memory
export const REPLAY_SAMPLE_INTERVAL_MS = 66; // ~15 Hz

export class ReplayRecorder {
  private trackId: TrackId;
  private timeOfDay: TimeOfDay;
  private weather: WeatherType;
  private laps: number;
  private cars: ReplayCarMeta[];
  private frames: ReplayFrame[] = [];
  private events: { timeMs: number; event: RaceEvent }[] = [];
  private lastSampleMs = -REPLAY_SAMPLE_INTERVAL_MS;

  constructor(opts: {
    trackId: TrackId;
    timeOfDay: TimeOfDay;
    weather: WeatherType;
    laps: number;
    cars: ReplayCarMeta[];
  }) {
    this.trackId = opts.trackId;
    this.timeOfDay = opts.timeOfDay;
    this.weather = opts.weather;
    this.laps = opts.laps;
    this.cars = [...opts.cars];
  }

  recordFrame(timeMs: number, cars: ReplayCarFrame[]): void {
    if (timeMs - this.lastSampleMs < REPLAY_SAMPLE_INTERVAL_MS && this.frames.length > 0) {
      return;
    }
    this.lastSampleMs = timeMs;
    this.frames.push({
      timeMs,
      cars: cars.map((c) => ({ ...c })),
    });
    if (this.frames.length > MAX_REPLAY_FRAMES) {
      this.frames.shift();
    }
  }

  recordEvent(timeMs: number, event: RaceEvent): void {
    this.events.push({ timeMs, event });
    if (this.events.length > 500) {
      this.events.shift();
    }
  }

  get frameCount(): number {
    return this.frames.length;
  }

  finalize(results: RaceResults | null): RecordedReplay {
    const durationMs =
      this.frames.length > 0 ? this.frames[this.frames.length - 1].timeMs : 0;
    return {
      id: `rep_${Date.now().toString(36)}`,
      createdAt: Date.now(),
      trackId: this.trackId,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      laps: this.laps,
      durationMs,
      cars: [...this.cars],
      frames: this.frames,
      events: this.events,
      results,
    };
  }
}

/**
 * Pure frame-interpolated replay lookup at any playback timestamp timeMs.
 * Supports smooth scrubbing and arbitrary slow-mo / fast-forward (0.25x..2x)
 * without rerunning live physics.
 */
export function sampleReplayAtTime(
  replay: RecordedReplay,
  timeMs: number,
): ReplayCarFrame[] {
  const frames = replay.frames;
  if (frames.length === 0) return [];
  if (frames.length === 1 || timeMs <= frames[0].timeMs) {
    return frames[0].cars;
  }
  const last = frames[frames.length - 1];
  if (timeMs >= last.timeMs) {
    return last.cars;
  }

  // Binary search bracketing frames [lo, lo + 1]
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].timeMs <= timeMs) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1, b.timeMs - a.timeMs);
  const t = Math.max(0, Math.min(1, (timeMs - a.timeMs) / span));

  return a.cars.map((ca) => {
    const cb = b.cars.find((c) => c.id === ca.id) ?? ca;
    return {
      ...cb,
      x: lerp(ca.x, cb.x, t),
      y: lerp(ca.y, cb.y, t),
      z: lerp(ca.z, cb.z, t),
      yaw: lerpAngle(ca.yaw, cb.yaw, t),
      pitch: lerp(ca.pitch, cb.pitch, t),
      roll: lerp(ca.roll, cb.roll, t),
      vx: lerp(ca.vx, cb.vx, t),
      vy: lerp(ca.vy, cb.vy, t),
      vz: lerp(ca.vz, cb.vz, t),
      yawRate: lerp(ca.yawRate, cb.yawRate, t),
      slipAngle: lerp(ca.slipAngle, cb.slipAngle, t),
      weightTransfer: lerp(ca.weightTransfer, cb.weightTransfer, t),
      lateralG: lerp(ca.lateralG, cb.lateralG, t),
      steerInput: lerp(ca.steerInput, cb.steerInput, t),
      driftFactor: lerp(ca.driftFactor, cb.driftFactor, t),
      slipstream: lerp(ca.slipstream, cb.slipstream, t),
      rpm: Math.round(lerp(ca.rpm, cb.rpm, t)),
    };
  });
}
