import type { TrackId, VehicleColor } from '../constants/game';
import type { VehicleId } from './vehicle';

export type RoomPhase =
  | 'waiting'
  | 'lobby-ready'
  | 'loading'
  | 'countdown'
  | 'racing'
  | 'finishing'
  | 'results'
  | 'returning';

export interface MatchSettings {
  trackId: TrackId;
  laps: number;
  maxPlayers: number;
  finishTimeoutSec: number;
}

export interface PlayerInfo {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  rematch: boolean;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: MatchSettings;
  players: PlayerInfo[];
}
