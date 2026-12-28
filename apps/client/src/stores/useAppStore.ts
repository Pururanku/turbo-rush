import { create } from 'zustand';
import {
  VEHICLE_COLORS,
  VINYL_STYLES,
  type HandlingMode,
  type RaceResults,
  type RoomState,
  type TimeOfDay,
  type TrackId,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
} from '@turbo-rush/shared';

export type ScreenName =
  | 'menu'
  | 'multiplayer'
  | 'lobby'
  | 'garage'
  | 'how-to-play'
  | 'settings'
  | 'credits'
  | 'race'
  | 'results';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type RaceMode = 'solo' | 'multiplayer';

interface PersistedProfile {
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
}

const PROFILE_KEY = 'turbo-rush-touge-profile';

function loadProfile(): PersistedProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
      const vehicleId: VehicleId =
        parsed.vehicleId === 'hachiro' ||
        parsed.vehicleId === 'kage' ||
        parsed.vehicleId === 'raijin'
          ? parsed.vehicleId
          : 'hachiro';
      const color = (VEHICLE_COLORS as readonly string[]).includes(parsed.color ?? '')
        ? (parsed.color as VehicleColor)
        : VEHICLE_COLORS[0];
      const vinyl = (VINYL_STYLES as readonly string[]).includes(parsed.vinyl ?? '')
        ? (parsed.vinyl as VinylStyle)
        : 'two-tone';
      const nickname = typeof parsed.nickname === 'string' ? parsed.nickname : '';
      return { nickname, vehicleId, color, vinyl };
    }
  } catch {
    // ignore storage errors
  }
  return { nickname: '', vehicleId: 'hachiro', color: VEHICLE_COLORS[0], vinyl: 'two-tone' };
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
  connectionStatus: ConnectionStatus;
  rttMs: number | null;
  clockOffsetMs: number;
  room: RoomState | null;
  playerId: string | null;
  raceMode: RaceMode;
  soloTrackId: TrackId;
  soloLaps: number;
  soloBotCount: number;
  activeTrackId: TrackId;
  activeTimeOfDay: TimeOfDay;
  activeHandlingMode: HandlingMode;
  activeLaps: number;
  raceResults: RaceResults | null;
  lastError: string | null;

  setScreen: (screen: ScreenName) => void;
  setNickname: (nickname: string) => void;
  setVehicleId: (vehicleId: VehicleId) => void;
  setColor: (color: VehicleColor) => void;
  setVinyl: (vinyl: VinylStyle) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setNetMetrics: (rttMs: number, clockOffsetMs: number) => void;
  setRoom: (room: RoomState | null) => void;
  setPlayerId: (id: string | null) => void;
  setRaceMode: (mode: RaceMode) => void;
  setSoloTrackId: (trackId: TrackId) => void;
  setSoloConfig: (laps: number, botCount: number) => void;
  setActiveRaceConfig: (
    trackId: TrackId,
    laps: number,
    timeOfDay?: TimeOfDay,
    handlingMode?: HandlingMode,
  ) => void;
  setRaceResults: (results: RaceResults | null) => void;
  setLastError: (error: string | null) => void;
}

export const useAppStore = create<AppStore>((set, get) => ({
  screen: 'menu',
  nickname: initial.nickname,
  vehicleId: initial.vehicleId,
  color: initial.color,
  vinyl: initial.vinyl,
  connectionStatus: 'disconnected',
  rttMs: null,
  clockOffsetMs: 0,
  room: null,
  playerId: null,
  raceMode: 'solo',
  soloTrackId: 'kuroyama-pass',
  soloLaps: 3,
  soloBotCount: 2,
  activeTrackId: 'kuroyama-pass',
  activeTimeOfDay: 'midnight',
  activeHandlingMode: 'balanced',
  activeLaps: 3,
  raceResults: null,
  lastError: null,

  setScreen: (screen) => set({ screen, lastError: null }),
  setNickname: (nickname) => {
    set({ nickname });
    const s = get();
    saveProfile({ nickname, vehicleId: s.vehicleId, color: s.color, vinyl: s.vinyl });
  },
  setVehicleId: (vehicleId) => {
    set({ vehicleId });
    const s = get();
    saveProfile({ nickname: s.nickname, vehicleId, color: s.color, vinyl: s.vinyl });
  },
  setColor: (color) => {
    set({ color });
    const s = get();
    saveProfile({ nickname: s.nickname, vehicleId: s.vehicleId, color, vinyl: s.vinyl });
  },
  setVinyl: (vinyl) => {
    set({ vinyl });
    const s = get();
    saveProfile({ nickname: s.nickname, vehicleId: s.vehicleId, color: s.color, vinyl });
  },
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setNetMetrics: (rttMs, clockOffsetMs) => set({ rttMs, clockOffsetMs }),
  setRoom: (room) => set({ room }),
  setPlayerId: (playerId) => set({ playerId }),
  setRaceMode: (raceMode) => set({ raceMode }),
  setSoloTrackId: (soloTrackId) => set({ soloTrackId }),
  setSoloConfig: (soloLaps, soloBotCount) => set({ soloLaps, soloBotCount }),
  setActiveRaceConfig: (activeTrackId, activeLaps, timeOfDay, handlingMode) =>
    set((prev) => ({
      activeTrackId,
      activeLaps,
      activeTimeOfDay: timeOfDay ?? prev.activeTimeOfDay,
      activeHandlingMode: handlingMode ?? prev.activeHandlingMode,
    })),
  setRaceResults: (raceResults) => set({ raceResults }),
  setLastError: (lastError) => set({ lastError }),
}));
