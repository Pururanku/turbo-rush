import type { TimeOfDay, TrackId, VehicleColor, VinylStyle } from '../constants/game';
import type { HandlingMode } from '../constants/handling';
import type { InputFrame } from '../types/input';
import type { RaceEvent, RaceResults, Snapshot } from '../types/race';
import type { MatchSettings, RoomState } from '../types/room';
import type { VehicleId } from '../types/vehicle';

export type ErrorCode =
  | 'INVALID_PAYLOAD'
  | 'INVALID_NICKNAME'
  | 'INVALID_ROOM_CODE'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'RACE_IN_PROGRESS'
  | 'NOT_HOST'
  | 'NOT_IN_ROOM'
  | 'NOT_ENOUGH_READY'
  | 'INVALID_PHASE'
  | 'RATE_LIMITED'
  | 'COOLDOWN';

export interface AckError {
  code: ErrorCode;
  message: string;
}

export type Ack<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: AckError };

export interface RoomCreatePayload {
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl?: VinylStyle;
}

export interface RoomJoinPayload {
  code: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl?: VinylStyle;
}

export interface RoomJoinedData {
  room: RoomState;
  playerId: string;
}

export interface PlayerUpdatePayload {
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl?: VinylStyle;
}

export interface PlayerReadyPayload {
  ready: boolean;
}

export interface NetPingPayload {
  clientTime: number;
}

export interface NetPongData {
  clientTime: number;
  serverTime: number;
}

export interface RaceLoadPayload {
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  handlingMode: HandlingMode;
  laps: number;
  grid: { playerId: string; slot: number }[];
}

export interface RaceCountdownPayload {
  startAt: number;
  durationMs: number;
}

export interface RaceStartPayload {
  startAt: number;
}

export interface RaceFinishPayload {
  playerId: string;
  place: number;
  timeMs: number;
}

export interface PlayerDisconnectPayload {
  playerId: string;
  nickname: string;
  inRace: boolean;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: RoomCreatePayload,
    ack: (res: Ack<RoomJoinedData>) => void,
  ) => void;
  'room:join': (
    payload: RoomJoinPayload,
    ack: (res: Ack<RoomJoinedData>) => void,
  ) => void;
  'room:leave': (ack: (res: Ack<{ left: true }>) => void) => void;
  'room:settings': (
    payload: Partial<MatchSettings>,
    ack: (res: Ack<RoomState>) => void,
  ) => void;
  'player:update': (
    payload: PlayerUpdatePayload,
    ack: (res: Ack<RoomState>) => void,
  ) => void;
  'player:ready': (
    payload: PlayerReadyPayload,
    ack: (res: Ack<RoomState>) => void,
  ) => void;
  'race:start': (ack: (res: Ack<{ started: true }>) => void) => void;
  'race:loaded': () => void;
  'player:input': (frame: InputFrame) => void;
  'vehicle:reset': (ack: (res: Ack<{ reset: true }>) => void) => void;
  'race:rematch': (ack: (res: Ack<RoomState>) => void) => void;
  'room:return': (ack: (res: Ack<RoomState>) => void) => void;
  'net:ping': (
    payload: NetPingPayload,
    ack: (res: Ack<NetPongData>) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'room:update': (room: RoomState) => void;
  'race:load': (payload: RaceLoadPayload) => void;
  'race:countdown': (payload: RaceCountdownPayload) => void;
  'race:start': (payload: RaceStartPayload) => void;
  'race:snapshot': (snapshot: Snapshot) => void;
  'race:event': (event: RaceEvent) => void;
  'race:finish': (payload: RaceFinishPayload) => void;
  'race:results': (results: RaceResults) => void;
  'player:disconnect': (payload: PlayerDisconnectPayload) => void;
  'error:notice': (error: AckError) => void;
}

export interface SocketAuth {
  playerToken?: string;
}
