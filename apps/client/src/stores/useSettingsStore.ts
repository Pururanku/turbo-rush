import { create } from 'zustand';
import {
  DEFAULT_STEERING_SETTINGS,
  getSteeringPreset,
  sanitizeSteeringSettings,
  type HandlingMode,
  type SteeringPresetId,
  type SteeringSettings,
  type TimeOfDay,
  type WeatherType,
} from '@turbo-rush/shared';
import type {
  DynamicAudioRange,
  PlaylistSelection,
  SpatialAudioMode,
} from '../game/audio/audioTypes';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type RenderStyle = 'semi-realistic' | 'classic-anime';
export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'cinematic';

export interface GraphicsOptions {
  graphicsPreset: GraphicsPreset;
  renderStyle: RenderStyle;
  toonOutlines: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  reflectionQuality: 'low' | 'medium' | 'high';
  aoEnabled: boolean;
  dofEnabled: boolean;
  motionBlurEnabled: boolean;
  fogEnabled: boolean;
  headlightQuality: 'low' | 'high';
  particlesEnabled: boolean;
  postProcessingEnabled: boolean;
  speedLinesEnabled: boolean;
  mirrorsEnabled: boolean;
  vegetationDensity: number; // 0.5..1.25
  chaseDistance: number; // 0.8..1.35
  chaseHeight: number; // 0.8..1.35
  chaseStiffness: number; // 0.5..1.8
  chaseDamping: number; // 0.6..1.5
  cameraShakeEnabled: boolean;
}

interface PersistedSettings extends GraphicsOptions {
  reducedMotion: boolean;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  handlingMode: HandlingMode;
  steering: SteeringSettings;
  skipRaceIntro: boolean;
  muteAll: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  engineEnabled: boolean;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  musicVolume: number;
  engineVolume: number;
  opponentVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  environmentVolume: number;
  interfaceVolume: number;
  dynamicRange: DynamicAudioRange;
  spatialAudioMode: SpatialAudioMode;
  musicTrack: PlaylistSelection;
  showDevOverlay: boolean;
  showPhysicsDebug: boolean;
}

const SETTINGS_KEY = 'turbo-rush-touge-settings-v3';

export const PRESET_CONFIGS: Record<
  GraphicsPreset,
  Omit<
    GraphicsOptions,
    | 'graphicsPreset'
    | 'renderStyle'
    | 'chaseDistance'
    | 'chaseHeight'
    | 'chaseStiffness'
    | 'chaseDamping'
    | 'cameraShakeEnabled'
  >
> = {
  low: {
    toonOutlines: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    reflectionQuality: 'low',
    aoEnabled: false,
    dofEnabled: false,
    motionBlurEnabled: false,
    fogEnabled: true,
    headlightQuality: 'low',
    particlesEnabled: false,
    postProcessingEnabled: false,
    speedLinesEnabled: false,
    mirrorsEnabled: false,
    vegetationDensity: 0.5,
  },
  medium: {
    toonOutlines: false,
    shadowsEnabled: true,
    shadowMapSize: 512,
    reflectionQuality: 'medium',
    aoEnabled: false,
    dofEnabled: false,
    motionBlurEnabled: false,
    fogEnabled: true,
    headlightQuality: 'high',
    particlesEnabled: true,
    postProcessingEnabled: true,
    speedLinesEnabled: false,
    mirrorsEnabled: true,
    vegetationDensity: 0.85,
  },
  high: {
    toonOutlines: false,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    reflectionQuality: 'medium',
    aoEnabled: true,
    dofEnabled: true,
    motionBlurEnabled: false,
    fogEnabled: true,
    headlightQuality: 'high',
    particlesEnabled: true,
    postProcessingEnabled: true,
    speedLinesEnabled: false,
    mirrorsEnabled: true,
    vegetationDensity: 1.0,
  },
  ultra: {
    toonOutlines: false,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    reflectionQuality: 'high',
    aoEnabled: true,
    dofEnabled: true,
    motionBlurEnabled: true,
    fogEnabled: true,
    headlightQuality: 'high',
    particlesEnabled: true,
    postProcessingEnabled: true,
    speedLinesEnabled: false,
    mirrorsEnabled: true,
    vegetationDensity: 1.25,
  },
};

const DEFAULT_SETTINGS: PersistedSettings = {
  graphicsPreset: 'high',
  renderStyle: 'semi-realistic',
  ...PRESET_CONFIGS.high,
  chaseDistance: 1.0,
  chaseHeight: 1.0,
  chaseStiffness: 1.0,
  chaseDamping: 1.0,
  cameraShakeEnabled: false,
  reducedMotion: false,
  timeOfDay: 'midnight',
  weather: 'clear',
  handlingMode: 'balanced',
  steering: { ...DEFAULT_STEERING_SETTINGS },
  skipRaceIntro: false,
  muteAll: false,
  masterVolume: 0.85,
  musicEnabled: true,
  engineEnabled: true,
  sfxEnabled: true,
  ambientEnabled: true,
  musicVolume: 0.45,
  engineVolume: 0.7,
  opponentVolume: 0.65,
  sfxVolume: 0.65,
  ambientVolume: 0.48,
  environmentVolume: 0.48,
  interfaceVolume: 0.65,
  dynamicRange: 'standard',
  spatialAudioMode: 'spatial',
  musicTrack: 'auto',
  showDevOverlay: false,
  showPhysicsDebug: false,
};

function loadSettings(): PersistedSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        steering: sanitizeSteeringSettings(parsed.steering),
      };
    }
  } catch {
    // ignore storage errors
  }
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return { ...DEFAULT_SETTINGS, reducedMotion: Boolean(prefersReduced) };
}

function saveSettings(s: PersistedSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

interface SettingsStore extends PersistedSettings {
  cameraMode: CameraMode;
  applyPreset: (preset: GraphicsPreset) => void;
  setRenderStyle: (style: RenderStyle) => void;
  updateSettings: (partial: Partial<PersistedSettings>) => void;
  applySteeringPreset: (preset: SteeringPresetId) => void;
  updateSteering: (partial: Partial<SteeringSettings>) => void;
  resetSteering: () => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleCameraMode: () => void;
  toggleDevOverlay: () => void;
  togglePhysicsDebug: () => void;
}

const initial = loadSettings();
const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'hood', 'cinematic'];

function extractPersisted(s: SettingsStore): PersistedSettings {
  return {
    graphicsPreset: s.graphicsPreset,
    renderStyle: s.renderStyle,
    toonOutlines: s.toonOutlines,
    shadowsEnabled: s.shadowsEnabled,
    shadowMapSize: s.shadowMapSize,
    reflectionQuality: s.reflectionQuality,
    aoEnabled: s.aoEnabled,
    dofEnabled: s.dofEnabled,
    motionBlurEnabled: s.motionBlurEnabled,
    fogEnabled: s.fogEnabled,
    headlightQuality: s.headlightQuality,
    particlesEnabled: s.particlesEnabled,
    postProcessingEnabled: s.postProcessingEnabled,
    speedLinesEnabled: s.speedLinesEnabled,
    mirrorsEnabled: s.mirrorsEnabled,
    vegetationDensity: s.vegetationDensity,
    chaseDistance: s.chaseDistance,
    chaseHeight: s.chaseHeight,
    chaseStiffness: s.chaseStiffness,
    chaseDamping: s.chaseDamping,
    cameraShakeEnabled: s.cameraShakeEnabled,
    reducedMotion: s.reducedMotion,
    timeOfDay: s.timeOfDay,
    weather: s.weather,
    handlingMode: s.handlingMode,
    steering: s.steering,
    skipRaceIntro: s.skipRaceIntro,
    muteAll: s.muteAll,
    masterVolume: s.masterVolume,
    musicEnabled: s.musicEnabled,
    engineEnabled: s.engineEnabled,
    sfxEnabled: s.sfxEnabled,
    ambientEnabled: s.ambientEnabled,
    musicVolume: s.musicVolume,
    engineVolume: s.engineVolume,
    opponentVolume: s.opponentVolume,
    sfxVolume: s.sfxVolume,
    ambientVolume: s.ambientVolume,
    environmentVolume: s.environmentVolume,
    interfaceVolume: s.interfaceVolume,
    dynamicRange: s.dynamicRange,
    spatialAudioMode: s.spatialAudioMode,
    musicTrack: s.musicTrack,
    showDevOverlay: s.showDevOverlay,
    showPhysicsDebug: s.showPhysicsDebug,
  };
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  ...initial,
  cameraMode: 'chase',

  applyPreset: (preset) => {
    const isAnime = get().renderStyle === 'classic-anime';
    set({
      graphicsPreset: preset,
      ...PRESET_CONFIGS[preset],
      toonOutlines: isAnime && preset !== 'low',
      speedLinesEnabled: isAnime && preset !== 'low',
    });
    saveSettings(extractPersisted(get()));
  },
  setRenderStyle: (renderStyle) => {
    const preset = get().graphicsPreset;
    set({
      renderStyle,
      toonOutlines: renderStyle === 'classic-anime' && preset !== 'low',
      speedLinesEnabled: renderStyle === 'classic-anime' && preset !== 'low',
    });
    saveSettings(extractPersisted(get()));
  },
  updateSettings: (partial) => {
    const synced = { ...partial };
    if (typeof partial.environmentVolume === 'number' && partial.ambientVolume === undefined) {
      synced.ambientVolume = partial.environmentVolume;
    } else if (typeof partial.ambientVolume === 'number' && partial.environmentVolume === undefined) {
      synced.environmentVolume = partial.ambientVolume;
    }
    if (partial.steering) {
      synced.steering = sanitizeSteeringSettings(partial.steering);
    }
    set(synced);
    saveSettings(extractPersisted(get()));
  },
  applySteeringPreset: (preset) => {
    set({ steering: getSteeringPreset(preset) });
    saveSettings(extractPersisted(get()));
  },
  updateSteering: (partial) => {
    const merged = sanitizeSteeringSettings({
      ...get().steering,
      ...partial,
      preset: 'custom',
    });
    set({ steering: merged });
    saveSettings(extractPersisted(get()));
  },
  resetSteering: () => {
    set({ steering: { ...DEFAULT_STEERING_SETTINGS } });
    saveSettings(extractPersisted(get()));
  },
  setCameraMode: (cameraMode) => set({ cameraMode }),
  cycleCameraMode: () => {
    const cur = get().cameraMode;
    const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(cur) + 1) % CAMERA_ORDER.length];
    set({ cameraMode: next });
  },
  toggleDevOverlay: () => {
    const next = !get().showDevOverlay;
    get().updateSettings({ showDevOverlay: next });
  },
  togglePhysicsDebug: () => {
    const next = !get().showPhysicsDebug;
    get().updateSettings({ showPhysicsDebug: next });
  },
}));
