import { create } from 'zustand';

export type GraphicsPreset = 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'hood' | 'cinematic';

interface PersistedSettings {
  graphicsPreset: GraphicsPreset;
  reducedMotion: boolean;
  musicEnabled: boolean;
  engineEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  engineVolume: number;
  sfxVolume: number;
  showDevOverlay: boolean;
}

const SETTINGS_KEY = 'turbo-rush-settings';

const DEFAULT_SETTINGS: PersistedSettings = {
  graphicsPreset: 'medium',
  reducedMotion: false,
  musicEnabled: true,
  engineEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.25,
  engineVolume: 0.35,
  sfxVolume: 0.5,
  showDevOverlay: false,
};

function loadSettings(): PersistedSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
      return { ...DEFAULT_SETTINGS, ...parsed };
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
  updateSettings: (partial: Partial<PersistedSettings>) => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleCameraMode: () => void;
  toggleDevOverlay: () => void;
}

const initial = loadSettings();
const CAMERA_ORDER: CameraMode[] = ['chase', 'hood', 'cinematic'];

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  ...initial,
  cameraMode: 'chase',

  updateSettings: (partial) => {
    set(partial);
    const s = get();
    saveSettings({
      graphicsPreset: s.graphicsPreset,
      reducedMotion: s.reducedMotion,
      musicEnabled: s.musicEnabled,
      engineEnabled: s.engineEnabled,
      sfxEnabled: s.sfxEnabled,
      musicVolume: s.musicVolume,
      engineVolume: s.engineVolume,
      sfxVolume: s.sfxVolume,
      showDevOverlay: s.showDevOverlay,
    });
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
}));
