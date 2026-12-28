import { create } from 'zustand';
import {
  HEADLIGHT_TINTS,
  SPOILER_STYLES,
  VEHICLE_COLORS,
  VINYL_STYLES,
  WHEEL_STYLES,
  isVehicleId,
  type CollisionMode,
  type HandlingMode,
  type HeadlightTint,
  type ParticipantRole,
  type QuickChatBroadcast,
  type RaceResults,
  type RoomState,
  type SpoilerStyle,
  type TimeOfDay,
  type TrackId,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
  type WeatherType,
  type WheelStyle,
} from '@turbo-rush/shared';
import type { RecordedReplay } from '../game/replay/replayTypes';

export type ScreenName =
  | 'menu'
  | 'multiplayer'
  | 'lobby'
  | 'garage'
  | 'how-to-play'
  | 'settings'
  | 'credits'
  | 'race'
  | 'results'
  | 'replay';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type RaceMode = 'solo' | 'multiplayer';

interface PersistedProfile {
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
}

const PROFILE_KEY = 'turbo-rush-touge-profile';

function loadProfile(): PersistedProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
      const vehicleId: VehicleId = isVehicleId(parsed.vehicleId) ? parsed.vehicleId : 'hachiro';
      const color = (VEHICLE_COLORS as readonly string[]).includes(parsed.color ?? '')
        ? (parsed.color as VehicleColor)
        : VEHICLE_COLORS[0];
      const vinyl = (VINYL_STYLES as readonly string[]).includes(parsed.vinyl ?? '')
        ? (parsed.vinyl as VinylStyle)
        : 'two-tone';
      const wheelStyle = (WHEEL_STYLES as readonly string[]).includes(parsed.wheelStyle ?? '')
        ? (parsed.wheelStyle as WheelStyle)
        : '5-spoke';
      const spoilerStyle = (SPOILER_STYLES as readonly string[]).includes(parsed.spoilerStyle ?? '')
        ? (parsed.spoilerStyle as SpoilerStyle)
        : 'stock';
      const headlightTint = (HEADLIGHT_TINTS as readonly string[]).includes(
        parsed.headlightTint ?? '',
      )
        ? (parsed.headlightTint as HeadlightTint)
        : 'warm';
      const nickname = typeof parsed.nickname === 'string' ? parsed.nickname : '';
      return { nickname, vehicleId, color, vinyl, wheelStyle, spoilerStyle, headlightTint };
    }
  } catch {
    // ignore storage errors
  }
  return {
    nickname: '',
    vehicleId: 'hachiro',
    color: VEHICLE_COLORS[0],
    vinyl: 'two-tone',
    wheelStyle: '5-spoke',
    spoilerStyle: 'stock',
    headlightTint: 'warm',
  };
}

function saveProfile(profile: PersistedProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

const initial = loadProfile();

interface AppStore {
  screen: ScreenName;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  connectionStatus: ConnectionStatus;
  reconnecting: boolean;
  rttMs: number | null;
  clockOffsetMs: number;
  room: RoomState | null;
  lastRoomCode: string | null;
  playerId: string | null;
  playerRole: ParticipantRole;
  pendingInviteCode: string | null;
  chatMessages: QuickChatBroadcast[];
  mutedPlayerIds: string[];
  systemNotice: string | null;
  raceMode: RaceMode;
  soloTrackId: TrackId;
  soloLaps: number;
  soloBotCount: number;
  activeTrackId: TrackId;
  activeTimeOfDay: TimeOfDay;
  activeWeather: WeatherType;
  activeHandlingMode: HandlingMode;
  activeCollisionMode: CollisionMode;
  activeLaps: number;
  raceResults: RaceResults | null;
  lastReplay: RecordedReplay | null;
  lastError: string | null;

  setScreen: (screen: ScreenName) => void;
  setNickname: (nickname: string) => void;
  setVehicleId: (vehicleId: VehicleId) => void;
  setColor: (color: VehicleColor) => void;
  setVinyl: (vinyl: VinylStyle) => void;
  setWheelStyle: (wheelStyle: WheelStyle) => void;
  setSpoilerStyle: (spoilerStyle: SpoilerStyle) => void;
  setHeadlightTint: (headlightTint: HeadlightTint) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setReconnecting: (reconnecting: boolean) => void;
  setNetMetrics: (rttMs: number, clockOffsetMs: number) => void;
  setRoom: (room: RoomState | null) => void;
  setPlayerId: (id: string | null) => void;
  setPlayerRole: (role: ParticipantRole) => void;
  setPendingInviteCode: (code: string | null) => void;
  pushChatMessage: (msg: QuickChatBroadcast) => void;
  clearChat: () => void;
  toggleMutePlayer: (playerId: string) => void;
  setSystemNotice: (notice: string | null) => void;
  setRaceMode: (mode: RaceMode) => void;
  setSoloTrackId: (trackId: TrackId) => void;
  setSoloConfig: (laps: number, botCount: number) => void;
  setActiveRaceConfig: (
    trackId: TrackId,
    laps: number,
    timeOfDay?: TimeOfDay,
    handlingMode?: HandlingMode,
    weather?: WeatherType,
    collisionMode?: CollisionMode,
  ) => void;
  setRaceResults: (results: RaceResults | null) => void;
  setLastReplay: (replay: RecordedReplay | null) => void;
  setLastError: (error: string | null) => void;
}

function persistCurrent(s: AppStore): void {
  saveProfile({
    nickname: s.nickname,
    vehicleId: s.vehicleId,
    color: s.color,
    vinyl: s.vinyl,
    wheelStyle: s.wheelStyle,
    spoilerStyle: s.spoilerStyle,
    headlightTint: s.headlightTint,
  });
}

export const useAppStore = create<AppStore>((set, get) => ({
  screen: 'menu',
  nickname: initial.nickname,
  vehicleId: initial.vehicleId,
  color: initial.color,
  vinyl: initial.vinyl,
  wheelStyle: initial.wheelStyle,
  spoilerStyle: initial.spoilerStyle,
  headlightTint: initial.headlightTint,
  connectionStatus: 'disconnected',
  reconnecting: false,
  rttMs: null,
  clockOffsetMs: 0,
  room: null,
  lastRoomCode: null,
  playerId: null,
  playerRole: 'racer',
  pendingInviteCode: null,
  chatMessages: [],
  mutedPlayerIds: [],
  systemNotice: null,
  raceMode: 'solo',
  soloTrackId: 'kuroyama-pass',
  soloLaps: 3,
  soloBotCount: 2,
  activeTrackId: 'kuroyama-pass',
  activeTimeOfDay: 'midnight',
  activeWeather: 'clear',
  activeHandlingMode: 'balanced',
  activeCollisionMode: 'full',
  activeLaps: 3,
  raceResults: null,
  lastReplay: null,
  lastError: null,

  setScreen: (screen) => set({ screen, lastError: null }),
  setNickname: (nickname) => {
    set({ nickname });
    persistCurrent(get());
  },
  setVehicleId: (vehicleId) => {
    set({ vehicleId });
    persistCurrent(get());
  },
  setColor: (color) => {
    set({ color });
    persistCurrent(get());
  },
  setVinyl: (vinyl) => {
    set({ vinyl });
    persistCurrent(get());
  },
  setWheelStyle: (wheelStyle) => {
    set({ wheelStyle });
    persistCurrent(get());
  },
  setSpoilerStyle: (spoilerStyle) => {
    set({ spoilerStyle });
    persistCurrent(get());
  },
  setHeadlightTint: (headlightTint) => {
    set({ headlightTint });
    persistCurrent(get());
  },
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setReconnecting: (reconnecting) => set({ reconnecting }),
  setNetMetrics: (rttMs, clockOffsetMs) => set({ rttMs, clockOffsetMs }),
  setRoom: (room) =>
    set((prev) => ({
      room,
      lastRoomCode: room ? room.code : prev.lastRoomCode,
      chatMessages: room ? prev.chatMessages : [],
    })),
  setPlayerId: (playerId) => set({ playerId }),
  setPlayerRole: (playerRole) => set({ playerRole }),
  setPendingInviteCode: (pendingInviteCode) => set({ pendingInviteCode }),
  pushChatMessage: (msg) =>
    set((prev) => ({
      chatMessages: [...prev.chatMessages.slice(-24), msg],
    })),
  clearChat: () => set({ chatMessages: [] }),
  toggleMutePlayer: (id) =>
    set((prev) => ({
      mutedPlayerIds: prev.mutedPlayerIds.includes(id)
        ? prev.mutedPlayerIds.filter((x) => x !== id)
        : [...prev.mutedPlayerIds, id],
    })),
  setSystemNotice: (systemNotice) => set({ systemNotice }),
  setRaceMode: (raceMode) => set({ raceMode }),
  setSoloTrackId: (soloTrackId) => set({ soloTrackId }),
  setSoloConfig: (soloLaps, soloBotCount) => set({ soloLaps, soloBotCount }),
  setActiveRaceConfig: (
    activeTrackId,
    activeLaps,
    timeOfDay,
    handlingMode,
    weather,
    collisionMode,
  ) =>
    set((prev) => ({
      activeTrackId,
      activeLaps,
      activeTimeOfDay: timeOfDay ?? prev.activeTimeOfDay,
      activeHandlingMode: handlingMode ?? prev.activeHandlingMode,
      activeWeather: weather ?? prev.activeWeather,
      activeCollisionMode: collisionMode ?? prev.activeCollisionMode,
    })),
  setRaceResults: (raceResults) => set({ raceResults }),
  setLastReplay: (lastReplay) => set({ lastReplay }),
  setLastError: (lastError) => set({ lastError }),
}));
