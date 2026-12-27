import type { TrackId } from '../constants/game';
import type { VehicleId } from './vehicle';

export interface CarState {
  x: number;
  z: number;
  yaw: number; // radians, forward = (sin yaw, cos yaw)
  vx: number;
  vz: number;
  yawRate: number;
  nitro: number; // Turbo Boost pressure reserve
  nitroCooldown: number;
  boostTimer: number;
  drifting: boolean;
  braking: boolean;
  reversing: boolean;
  steerInput: number; // -1..1 for wheel animation & body roll
  gear: number; // 1..5 (0 = R)
  rpm: number; // 1000..8500
  trackIndex: number;
}

export interface RacerProgress {
  lap: number;
  lapStarted: boolean;
  nextCheckpoint: number;
  lastCheckpointIndex: number;
  distance: number; // monotonic total progress in meters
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
