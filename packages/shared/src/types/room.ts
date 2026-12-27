import type { TimeOfDay, TrackId, VehicleColor, VinylStyle } from '../constants/game';
import type { HandlingMode } from '../constants/handling';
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
  timeOfDay: TimeOfDay;
  handlingMode: HandlingMode;
  laps: number;
  maxPlayers: number;
  finishTimeoutSec: number;
}

export interface PlayerInfo {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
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
