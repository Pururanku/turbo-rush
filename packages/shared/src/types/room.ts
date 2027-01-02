import type {
  CollisionMode,
  HeadlightTint,
  QuickChatId,
  RaceFormat,
  RoomVisibility,
  SpoilerStyle,
  TimeOfDay,
  TrackId,
  VehicleColor,
  VinylStyle,
  WeatherType,
  WheelStyle,
} from '../constants/game';
import type { HandlingMode } from '../constants/handling';
import type { SteeringSettings } from '../constants/steering';
import type { VehicleCustomization } from '../customization';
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

export type ParticipantRole = 'racer' | 'spectator';

export interface MatchSettings {
  visibility: RoomVisibility;
  roomName: string;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  handlingMode: HandlingMode;
  collisionMode: CollisionMode;
  laps: number;
  maxPlayers: number;
  maxSpectators: number;
  votingEnabled: boolean;
  finishTimeoutSec: number;
}

export interface PlayerInfo {
  id: string;
  nickname: string;
  role: ParticipantRole;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization?: VehicleCustomization;
  steering?: SteeringSettings;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  rematch: boolean;
}

export interface VoteOption {
  id: string;
  label: string;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  laps: number;
}

export interface VoteState {
  active: boolean;
  endsAt: number;
  options: VoteOption[];
  tally: Record<string, number>;
  voterChoices: Record<string, string>;
  winnerId: string | null;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: MatchSettings;
  players: PlayerInfo[]; // Active racers
  spectators: PlayerInfo[]; // Dedicated spectator slots
  vote: VoteState | null;
}

export interface PublicRoomSummary {
  code: string;
  roomName: string;
  hostNickname: string;
  playerCount: number;
  maxPlayers: number;
  spectatorCount: number;
  maxSpectators: number;
  trackId: TrackId;
  format: RaceFormat;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  phase: RoomPhase;
  joinableAsRacer: boolean;
  joinableAsSpectator: boolean;
}

export interface QuickChatBroadcast {
  id: string;
  senderId: string;
  senderNickname: string;
  senderRole: ParticipantRole;
  messageId: QuickChatId;
  text: string;
  timestamp: number;
}
