import { create } from 'zustand';
import {
  VEHICLE_COLORS,
  type RaceResults,
  type RoomState,
  type TrackId,
  type VehicleColor,
  type VehicleId,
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
}

const PROFILE_KEY = 'turbo-rush-profile';

function loadProfile(): PersistedProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
      const vehicleId: VehicleId =
        parsed.vehicleId === 'velocity' ||
        parsed.vehicleId === 'phantom' ||
        parsed.vehicleId === 'titan'
          ? parsed.vehicleId
          : 'velocity';
      const color = (VEHICLE_COLORS as readonly string[]).includes(parsed.color ?? '')
        ? (parsed.color as VehicleColor)
        : VEHICLE_COLORS[0];
      const nickname = typeof parsed.nickname === 'string' ? parsed.nickname : '';
      return { nickname, vehicleId, color };
    }
  } catch {
    // ignore storage errors
  }
  return { nickname: '', vehicleId: 'velocity', color: VEHICLE_COLORS[0] };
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
  connectionStatus: ConnectionStatus;
  rttMs: number | null;
  clockOffsetMs: number;
  room: RoomState | null;
  playerId: string | null;
  raceMode: RaceMode;
  soloLaps: number;
  soloBotCount: number;
  activeTrackId: TrackId;
  activeLaps: number;
  raceResults: RaceResults | null;
  lastError: string | null;

  setScreen: (screen: ScreenName) => void;
  setNickname: (nickname: string) => void;
  setVehicleId: (vehicleId: VehicleId) => void;
  setColor: (color: VehicleColor) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setNetMetrics: (rttMs: number, clockOffsetMs: number) => void;
  setRoom: (room: RoomState | null) => void;
  setPlayerId: (id: string | null) => void;
  setRaceMode: (mode: RaceMode) => void;
  setSoloConfig: (laps: number, botCount: number) => void;
  setActiveRaceConfig: (trackId: TrackId, laps: number) => void;
  setRaceResults: (results: RaceResults | null) => void;
  setLastError: (error: string | null) => void;
}

export const useAppStore = create<AppStore>((set, get) => ({
  screen: 'menu',
  nickname: initial.nickname,
  vehicleId: initial.vehicleId,
  color: initial.color,
  connectionStatus: 'disconnected',
  rttMs: null,
  clockOffsetMs: 0,
  room: null,
  playerId: null,
  raceMode: 'solo',
  soloLaps: 3,
  soloBotCount: 2,
  activeTrackId: 'neon-circuit',
  activeLaps: 3,
  raceResults: null,
  lastError: null,

  setScreen: (screen) => set({ screen, lastError: null }),
  setNickname: (nickname) => {
    set({ nickname });
    const s = get();
    saveProfile({ nickname, vehicleId: s.vehicleId, color: s.color });
  },
  setVehicleId: (vehicleId) => {
    set({ vehicleId });
    const s = get();
    saveProfile({ nickname: s.nickname, vehicleId, color: s.color });
  },
  setColor: (color) => {
    set({ color });
    const s = get();
    saveProfile({ nickname: s.nickname, vehicleId: s.vehicleId, color });
  },
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setNetMetrics: (rttMs, clockOffsetMs) => set({ rttMs, clockOffsetMs }),
  setRoom: (room) => set({ room }),
  setPlayerId: (playerId) => set({ playerId }),
  setRaceMode: (raceMode) => set({ raceMode }),
  setSoloConfig: (soloLaps, soloBotCount) => set({ soloLaps, soloBotCount }),
  setActiveRaceConfig: (activeTrackId, activeLaps) => set({ activeTrackId, activeLaps }),
  setRaceResults: (raceResults) => set({ raceResults }),
  setLastError: (lastError) => set({ lastError }),
}));
