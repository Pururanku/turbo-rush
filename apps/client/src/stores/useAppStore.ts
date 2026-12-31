import { create } from 'zustand';
import {
  HEADLIGHT_TINTS,
  MAX_CUSTOM_COLORS,
  MAX_SAVED_BUILDS,
  SPOILER_STYLES,
  VEHICLE_COLORS,
  VINYL_STYLES,
  WHEEL_STYLES,
  createFactoryCustomization,
  deriveLegacyFields,
  isColor,
  isHexColor,
  isVehicleId,
  normalizeHexColor,
  sanitizeCustomization,
  sanitizeSafeLabel,
  type CollisionMode,
  type HandlingMode,
  type HeadlightTint,
  type ParticipantRole,
  type QuickChatBroadcast,
  type RaceResults,
  type RoomState,
  type SavedVehicleBuild,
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
  customization: VehicleCustomization;
  vehicleCustomizations: Partial<Record<VehicleId, VehicleCustomization>>;
  savedBuilds: SavedVehicleBuild[];
  customColors: string[];
}

const PROFILE_KEY = 'turbo-rush-touge-profile-v2';
const LEGACY_PROFILE_KEY = 'turbo-rush-touge-profile';

function loadProfile(): PersistedProfile {
  try {
    const raw =
      window.localStorage.getItem(PROFILE_KEY) ??
      window.localStorage.getItem(LEGACY_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
      const vehicleId: VehicleId = isVehicleId(parsed.vehicleId) ? parsed.vehicleId : 'hachiro';
      const legacyColor = isColor(parsed.color) ? parsed.color : VEHICLE_COLORS[0];
      const legacyVinyl = (VINYL_STYLES as readonly string[]).includes(parsed.vinyl ?? '')
        ? (parsed.vinyl as VinylStyle)
        : 'two-tone';
      const legacyWheel = (WHEEL_STYLES as readonly string[]).includes(parsed.wheelStyle ?? '')
        ? (parsed.wheelStyle as WheelStyle)
        : '5-spoke';
      const legacySpoiler = (SPOILER_STYLES as readonly string[]).includes(parsed.spoilerStyle ?? '')
        ? (parsed.spoilerStyle as SpoilerStyle)
        : 'stock';
      const legacyTint = (HEADLIGHT_TINTS as readonly string[]).includes(parsed.headlightTint ?? '')
        ? (parsed.headlightTint as HeadlightTint)
        : 'warm';

      const customization = parsed.customization
        ? sanitizeCustomization(parsed.customization, vehicleId)
        : sanitizeCustomization(undefined, vehicleId, {
            color: legacyColor,
            vinyl: legacyVinyl,
            wheelStyle: legacyWheel,
            spoilerStyle: legacySpoiler,
            headlightTint: legacyTint,
          });
      const synced = deriveLegacyFields(customization);

      const vehicleCustomizations: Partial<Record<VehicleId, VehicleCustomization>> = {};
      if (parsed.vehicleCustomizations && typeof parsed.vehicleCustomizations === 'object') {
        for (const [k, v] of Object.entries(parsed.vehicleCustomizations)) {
          if (isVehicleId(k)) {
            vehicleCustomizations[k] = sanitizeCustomization(v, k);
          }
        }
      }
      vehicleCustomizations[vehicleId] = customization;

      const savedBuilds: SavedVehicleBuild[] = [];
      if (Array.isArray(parsed.savedBuilds)) {
        for (const b of parsed.savedBuilds.slice(0, MAX_SAVED_BUILDS)) {
          if (!b || typeof b !== 'object' || !isVehicleId(b.vehicleId)) continue;
          const cleanName = sanitizeSafeLabel(b.name, 24, 'Custom Build') || 'Custom Build';
          savedBuilds.push({
            id: typeof b.id === 'string' && b.id.length <= 32 ? b.id : `bld_${savedBuilds.length}`,
            name: cleanName,
            vehicleId: b.vehicleId,
            updatedAt: typeof b.updatedAt === 'number' ? b.updatedAt : Date.now(),
            customization: sanitizeCustomization(b.customization, b.vehicleId),
          });
        }
      }

      const customColors = Array.isArray(parsed.customColors)
        ? parsed.customColors
            .filter((c): c is string => isHexColor(c))
            .map((c) => normalizeHexColor(c, '#0754A6'))
            .slice(0, MAX_CUSTOM_COLORS)
        : [];

      const nickname = typeof parsed.nickname === 'string' ? parsed.nickname : '';
      return {
        nickname,
        vehicleId,
        color: synced.color,
        vinyl: synced.vinyl,
        wheelStyle: synced.wheelStyle,
        spoilerStyle: synced.spoilerStyle,
        headlightTint: synced.headlightTint,
        customization,
        vehicleCustomizations,
        savedBuilds,
        customColors,
      };
    }
  } catch {
    // ignore storage errors
  }

  const defVeh: VehicleId = 'hachiro';
  const customization = createFactoryCustomization(defVeh);
  const synced = deriveLegacyFields(customization);
  return {
    nickname: '',
    vehicleId: defVeh,
    color: synced.color,
    vinyl: synced.vinyl,
    wheelStyle: synced.wheelStyle,
    spoilerStyle: synced.spoilerStyle,
    headlightTint: synced.headlightTint,
    customization,
    vehicleCustomizations: { [defVeh]: customization },
    savedBuilds: [],
    customColors: [],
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
  garageReturnScreen: 'menu' | 'lobby';
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization: VehicleCustomization;
  vehicleCustomizations: Partial<Record<VehicleId, VehicleCustomization>>;
  savedBuilds: SavedVehicleBuild[];
  customColors: string[];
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
  openGarageFrom: (origin: 'menu' | 'lobby') => void;
  setNickname: (nickname: string) => void;
  setVehicleId: (vehicleId: VehicleId) => void;
  setColor: (color: VehicleColor) => void;
  setVinyl: (vinyl: VinylStyle) => void;
  setWheelStyle: (wheelStyle: WheelStyle) => void;
  setSpoilerStyle: (spoilerStyle: SpoilerStyle) => void;
  setHeadlightTint: (headlightTint: HeadlightTint) => void;
  setCustomization: (next: VehicleCustomization) => void;
  resetCustomizationToFactory: () => void;
  addCustomColor: (hex: string) => void;
  removeCustomColor: (hex: string) => void;
  saveBuild: (name: string) => SavedVehicleBuild;
  loadBuild: (buildId: string) => boolean;
  renameBuild: (buildId: string, name: string) => void;
  duplicateBuild: (buildId: string) => SavedVehicleBuild | null;
  deleteBuild: (buildId: string) => void;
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
    customization: s.customization,
    vehicleCustomizations: s.vehicleCustomizations,
    savedBuilds: s.savedBuilds,
    customColors: s.customColors,
  });
}

export const useAppStore = create<AppStore>((set, get) => ({
  screen: 'menu',
  garageReturnScreen: 'menu',
  nickname: initial.nickname,
  vehicleId: initial.vehicleId,
  color: initial.color,
  vinyl: initial.vinyl,
  wheelStyle: initial.wheelStyle,
  spoilerStyle: initial.spoilerStyle,
  headlightTint: initial.headlightTint,
  customization: initial.customization,
  vehicleCustomizations: initial.vehicleCustomizations,
  savedBuilds: initial.savedBuilds,
  customColors: initial.customColors,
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
  openGarageFrom: (origin) => set({ garageReturnScreen: origin, screen: 'garage', lastError: null }),
  setNickname: (nickname) => {
    set({ nickname });
    persistCurrent(get());
  },
  setVehicleId: (vehicleId) => {
    const s = get();
    const nextCustom =
      s.vehicleCustomizations[vehicleId] ?? createFactoryCustomization(vehicleId);
    const synced = deriveLegacyFields(nextCustom);
    set({
      vehicleId,
      customization: nextCustom,
      vehicleCustomizations: { ...s.vehicleCustomizations, [vehicleId]: nextCustom },
      ...synced,
    });
    persistCurrent(get());
  },
  setCustomization: (nextRaw) => {
    const s = get();
    const clean = sanitizeCustomization(nextRaw, s.vehicleId);
    const synced = deriveLegacyFields(clean);
    set({
      customization: clean,
      vehicleCustomizations: { ...s.vehicleCustomizations, [s.vehicleId]: clean },
      ...synced,
    });
    persistCurrent(get());
  },
  resetCustomizationToFactory: () => {
    const s = get();
    const factory = createFactoryCustomization(s.vehicleId);
    const synced = deriveLegacyFields(factory);
    set({
      customization: factory,
      vehicleCustomizations: { ...s.vehicleCustomizations, [s.vehicleId]: factory },
      ...synced,
    });
    persistCurrent(get());
  },
  setColor: (color) => {
    const s = get();
    const cleanHex = normalizeHexColor(color, s.color);
    s.setCustomization({
      ...s.customization,
      paint: { ...s.customization.paint, primaryColor: cleanHex },
    });
  },
  setVinyl: (vinyl) => {
    const s = get();
    s.setCustomization({
      ...s.customization,
      livery: { ...s.customization.livery, pattern: vinyl },
    });
  },
  setWheelStyle: (wheelStyle) => {
    const s = get();
    s.setCustomization({
      ...s.customization,
      wheels: { ...s.customization.wheels, design: wheelStyle },
    });
  },
  setSpoilerStyle: (spoilerStyle) => {
    const s = get();
    s.setCustomization({
      ...s.customization,
      spoiler: spoilerStyle,
    });
  },
  setHeadlightTint: (headlightTint) => {
    const s = get();
    const style =
      headlightTint === 'xenon'
        ? 'cool-white'
        : headlightTint === 'amber-fog'
          ? 'amber-fog'
          : 'halogen';
    s.setCustomization({
      ...s.customization,
      lighting: { ...s.customization.lighting, headlightStyle: style },
    });
  },
  addCustomColor: (hex) => {
    if (!isHexColor(hex)) return;
    const norm = normalizeHexColor(hex, '#0754A6');
    const s = get();
    const next = [norm, ...s.customColors.filter((c) => c !== norm)].slice(0, MAX_CUSTOM_COLORS);
    set({ customColors: next });
    persistCurrent(get());
  },
  removeCustomColor: (hex) => {
    const norm = normalizeHexColor(hex, '');
    set((s) => ({ customColors: s.customColors.filter((c) => c !== norm) }));
    persistCurrent(get());
  },
  saveBuild: (name) => {
    const s = get();
    const cleanName = sanitizeSafeLabel(name, 24, '') || `${s.vehicleId.toUpperCase()} Spec`;
    const entry: SavedVehicleBuild = {
      id: `bld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      vehicleId: s.vehicleId,
      updatedAt: Date.now(),
      customization: sanitizeCustomization(s.customization, s.vehicleId),
    };
    const next = [entry, ...s.savedBuilds].slice(0, MAX_SAVED_BUILDS);
    set({ savedBuilds: next });
    persistCurrent(get());
    return entry;
  },
  loadBuild: (buildId) => {
    const s = get();
    const found = s.savedBuilds.find((b) => b.id === buildId);
    if (!found) return false;
    const clean = sanitizeCustomization(found.customization, found.vehicleId);
    const synced = deriveLegacyFields(clean);
    set({
      vehicleId: found.vehicleId,
      customization: clean,
      vehicleCustomizations: { ...s.vehicleCustomizations, [found.vehicleId]: clean },
      ...synced,
    });
    persistCurrent(get());
    return true;
  },
  renameBuild: (buildId, name) => {
    const cleanName = sanitizeSafeLabel(name, 24, '');
    if (!cleanName) return;
    set((s) => ({
      savedBuilds: s.savedBuilds.map((b) =>
        b.id === buildId ? { ...b, name: cleanName, updatedAt: Date.now() } : b,
      ),
    }));
    persistCurrent(get());
  },
  duplicateBuild: (buildId) => {
    const s = get();
    const found = s.savedBuilds.find((b) => b.id === buildId);
    if (!found) return null;
    const copy: SavedVehicleBuild = {
      id: `bld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: sanitizeSafeLabel(`${found.name} Copy`, 24, 'Build Copy') || 'Build Copy',
      vehicleId: found.vehicleId,
      updatedAt: Date.now(),
      customization: sanitizeCustomization(found.customization, found.vehicleId),
    };
    set({ savedBuilds: [copy, ...s.savedBuilds].slice(0, MAX_SAVED_BUILDS) });
    persistCurrent(get());
    return copy;
  },
  deleteBuild: (buildId) => {
    set((s) => ({ savedBuilds: s.savedBuilds.filter((b) => b.id !== buildId) }));
    persistCurrent(get());
  },
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setReconnecting: (reconnecting) => set({ reconnecting }),
  setNetMetrics: (rttMs, clockOffsetMs) => set({ rttMs, clockOffsetMs }),
  setRoom: (room) =>
    set((s) => ({
      room,
      lastRoomCode: room ? room.code : s.lastRoomCode,
    })),
  setPlayerId: (playerId) => set({ playerId }),
  setPlayerRole: (playerRole) => set({ playerRole }),
  setPendingInviteCode: (pendingInviteCode) => set({ pendingInviteCode }),
  pushChatMessage: (msg) =>
    set((s) => ({
      chatMessages: [...s.chatMessages.slice(-24), msg],
    })),
  clearChat: () => set({ chatMessages: [] }),
  toggleMutePlayer: (id) =>
    set((s) => ({
      mutedPlayerIds: s.mutedPlayerIds.includes(id)
        ? s.mutedPlayerIds.filter((x) => x !== id)
        : [...s.mutedPlayerIds, id],
    })),
  setSystemNotice: (systemNotice) => set({ systemNotice }),
  setRaceMode: (raceMode) => set({ raceMode }),
  setSoloTrackId: (soloTrackId) => set({ soloTrackId }),
  setSoloConfig: (soloLaps, soloBotCount) => set({ soloLaps, soloBotCount }),
  setActiveRaceConfig: (
    activeTrackId,
    activeLaps,
    activeTimeOfDay = 'midnight',
    activeHandlingMode = 'balanced',
    activeWeather = 'clear',
    activeCollisionMode = 'full',
  ) =>
    set({
      activeTrackId,
      activeLaps,
      activeTimeOfDay,
      activeHandlingMode,
      activeWeather,
      activeCollisionMode,
    }),
  setRaceResults: (raceResults) => set({ raceResults }),
  setLastReplay: (lastReplay) => set({ lastReplay }),
  setLastError: (lastError) => set({ lastError }),
}));
