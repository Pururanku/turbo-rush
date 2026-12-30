import type { TrackId } from '../constants/game';
import type { VehicleId } from './vehicle';

export type WheelSurfaceType = 'asphalt' | 'gutter' | 'kerb' | 'gravel' | 'grass';

export type GutterContactMode =
  | 'none'
  | 'front-only'
  | 'rear-only'
  | 'both-inside'
  | 'invalid';

export interface CarState {
  x: number;
  y: number; // world road surface elevation in meters
  z: number;
  yaw: number; // radians, forward = (sin yaw, cos yaw)
  pitch: number; // road-aligned pitch in radians (+ uphill, - downhill)
  roll: number; // road-aligned cross-slope roll in radians
  vx: number;
  vy: number; // vertical velocity along road surface (m/s)
  vz: number;
  yawRate: number;
  slopeGradient: number; // signed road gradient along heading (dy / ds_horiz)
  nitro: number; // Turbo Boost pressure reserve
  nitroCooldown: number;
  boostTimer: number;
  drifting: boolean;
  braking: boolean;
  reversing: boolean;
  steerInput: number; // -1..1 smoothed steering input
  gear: number; // 1..5 (0 = R)
  rpm: number; // 1000..8500
  /** Dynamic physical axle & drift state (synced deterministically) */
  frontGrip: number;
  rearGrip: number;
  weightTransfer: number; // -1 (braking/nose down) .. +1 (accel/squat)
  lateralG: number; // signed lateral acceleration in Gs
  slipAngle: number; // radians between heading and world velocity
  driftFactor: number; // 0..1 continuous drift intensity
  handbrakeActive: boolean;
  stabilizationApplied: number; // diagnostic stabilization torque/factor
  slipstream: number; // 0..1 smooth aerodynamic drafting intensity
  inGutter: boolean; // true while valid inside-wheel gutter hook is active
  gutterFactor: number; // 0..1 smooth progressive gutter engagement strength
  gutterMode: GutterContactMode; // individual wheel contact classification
  gutterSide: -1 | 0 | 1; // +1 = left gutter, -1 = right gutter, 0 = none
  gutterWheelMask: number; // bitmask: 1=FL, 2=FR, 4=RL, 8=RR inside gutter
  gutterSuspensionDrop: number; // 0..0.14 m visual inside-wheel compression into trough
  wheelSurfaces: readonly [
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
  ]; // [FL, FR, RL, RR]
  barrierContactSide: -1 | 0 | 1; // +1 = left barrier, -1 = right barrier, 0 = clear
  barrierContactTime: number; // seconds of persistent barrier contact
  barrierNormalVel: number; // perpendicular velocity component into barrier (m/s)
  barrierTangentVel: number; // parallel sliding velocity along barrier (m/s)
  lastBarrierSpeedLoss: number; // speed reduction applied on latest barrier step (m/s)
  lastBarrierImpactSeverity: number; // 0..1 normalized impact energy (audio/sparks)
  lastBarrierNormalX: number; // outward barrier contact normal X (back toward road)
  lastBarrierNormalZ: number; // outward barrier contact normal Z (back toward road)
  trackIndex: number;
}

export interface RacerProgress {
  lap: number;
  lapStarted: boolean;
  nextCheckpoint: number;
  lastCheckpointIndex: number;
  distance: number; // monotonic total progress in meters
  progressPct: number; // 0..100 course completion percentage
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  lapStartMs: number;
  dnf: boolean;
  disconnected: boolean;
  respawnCount: number;
  wrongWay: boolean;
}

export interface SnapshotPlayer {
  id: string;
  state: CarState;
  lastSeq: number;
  progress: RacerProgress;
  place: number;
}

export interface Snapshot {
  tick: number;
  serverTime: number;
  raceTimeMs: number;
  players: SnapshotPlayer[];
}

export type RaceResultStatus = 'finished' | 'dnf' | 'disconnected';

export interface RaceResultEntry {
  place: number;
  playerId: string;
  nickname: string;
  vehicleId: VehicleId;
  color: string;
  totalTimeMs: number | null;
  bestLapMs: number | null;
  status: RaceResultStatus;
}

export interface RaceResults {
  roomCode: string;
  trackId: TrackId;
  laps: number;
  entries: RaceResultEntry[];
}

export type RaceEventType =
  | 'checkpoint'
  | 'lap'
  | 'finish'
  | 'respawn'
  | 'boost'
  | 'wrong-way';

export interface RaceEvent {
  type: RaceEventType;
  playerId: string;
  data?: Record<string, number | boolean | string>;
}
