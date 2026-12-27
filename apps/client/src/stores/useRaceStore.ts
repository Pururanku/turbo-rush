import { create } from 'zustand';

export interface MinimapDot {
  id: string;
  x: number;
  z: number;
  color: string;
  isLocal: boolean;
}

export interface NearbyRacer {
  id: string;
  nickname: string;
  color: string;
  gapM: number; // positive = ahead, negative = behind
  place: number;
}

export interface RaceHudState {
  speedKmh: number;
  gear: number; // 0 = R, 1..5
  rpm: number; // 1000..8500
  turboBar: number; // 0..1.6 BAR boost gauge
  place: number;
  totalRacers: number;
  lap: number; // 1-based display lap
  totalLaps: number;
  raceTimeMs: number;
  bestLapMs: number | null;
  nitroRatio: number; // 0..1 turbo reserve
  drifting: boolean;
  braking: boolean;
  boosting: boolean;
  wrongWay: boolean;
  finished: boolean;
  countdownLabel: string | null;
  checkpointAngleRad: number;
  minimapDots: MinimapDot[];
  nearby: NearbyRacer[];
  phaseLabel: string;
  paused: boolean;
  // Dev metrics
  serverTickRate: number;
  snapshotRateHz: number;
  pendingInputs: number;
  lastReconcileErrM: number;
}

interface RaceStore extends RaceHudState {
  updateHud: (partial: Partial<RaceHudState>) => void;
  setPaused: (paused: boolean) => void;
  resetHud: () => void;
}

const INITIAL_HUD: RaceHudState = {
  speedKmh: 0,
  gear: 1,
  rpm: 1100,
  turboBar: 0,
  place: 1,
  totalRacers: 1,
  lap: 1,
  totalLaps: 3,
  raceTimeMs: 0,
  bestLapMs: null,
  nitroRatio: 1,
  drifting: false,
  braking: false,
  boosting: false,
  wrongWay: false,
  finished: false,
  countdownLabel: null,
  checkpointAngleRad: 0,
  minimapDots: [],
  nearby: [],
  phaseLabel: 'loading',
  paused: false,
  serverTickRate: 0,
  snapshotRateHz: 0,
  pendingInputs: 0,
  lastReconcileErrM: 0,
};

export const useRaceStore = create<RaceStore>((set) => ({
  ...INITIAL_HUD,
  updateHud: (partial) => set(partial),
  setPaused: (paused) => set({ paused }),
  resetHud: () => set({ ...INITIAL_HUD }),
}));
