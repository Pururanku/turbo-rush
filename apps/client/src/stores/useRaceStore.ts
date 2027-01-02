import { create } from 'zustand';
import type { GutterContactMode, WheelSurfaceType } from '@turbo-rush/shared';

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
  // Physics diagnostics (dev overlay)
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  worldSpeedMs: number;
  headingDeg: number;
  moveDirDeg: number;
  slipAngleDeg: number;
  yawRateRad: number;
  frontGrip: number;
  rearGrip: number;
  steerInput: number;
  rawSteerInput: number;
  processedSteerInput: number;
  effectiveSteerAngleDeg: number;
  physicsTickMs: number;
  driftFactor: number;
  handbrakeActive: boolean;
  stabilizationApplied: number;
  weightTransfer: number;
  lateralG: number;
  place: number;
  totalRacers: number;
  isSprint: boolean;
  courseLabel: string;
  progressPct: number;
  elevationM: number;
  gradePct: number;
  pitchDeg: number;
  lap: number; // 1-based display lap
  totalLaps: number;
  raceTimeMs: number;
  bestLapMs: number | null;
  nitroRatio: number; // 0..1 turbo reserve
  drifting: boolean;
  braking: boolean;
  boosting: boolean;
  slipstream: number; // 0..1 active slipstream drafting
  inGutter: boolean;
  gutterFactor: number;
  gutterMode: GutterContactMode;
  gutterWheelMask: number;
  wheelSurfaces: readonly [
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
  ];
  barrierContactSide: -1 | 0 | 1;
  barrierNormalVel: number;
  barrierTangentVel: number;
  lastBarrierSpeedLoss: number;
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
  reconcileHz: number;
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
  forwardSpeedMs: 0,
  lateralSpeedMs: 0,
  worldSpeedMs: 0,
  headingDeg: 0,
  moveDirDeg: 0,
  slipAngleDeg: 0,
  yawRateRad: 0,
  frontGrip: 1,
  rearGrip: 1,
  steerInput: 0,
  rawSteerInput: 0,
  processedSteerInput: 0,
  effectiveSteerAngleDeg: 0,
  physicsTickMs: 1000 / 30,
  driftFactor: 0,
  handbrakeActive: false,
  stabilizationApplied: 0,
  weightTransfer: 0,
  lateralG: 0,
  place: 1,
  totalRacers: 1,
  isSprint: false,
  courseLabel: 'KUROYAMA PASS · CIRCUIT',
  progressPct: 0,
  elevationM: 520,
  gradePct: 0,
  pitchDeg: 0,
  lap: 1,
  totalLaps: 3,
  raceTimeMs: 0,
  bestLapMs: null,
  nitroRatio: 1,
  drifting: false,
  braking: false,
  boosting: false,
  slipstream: 0,
  inGutter: false,
  gutterFactor: 0,
  gutterMode: 'none',
  gutterWheelMask: 0,
  wheelSurfaces: ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
  barrierContactSide: 0,
  barrierNormalVel: 0,
  barrierTangentVel: 0,
  lastBarrierSpeedLoss: 0,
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
  reconcileHz: 0,
};

export const useRaceStore = create<RaceStore>((set) => ({
  ...INITIAL_HUD,
  updateHud: (partial) => set(partial),
  setPaused: (paused) => set({ paused }),
  resetHud: () => set({ ...INITIAL_HUD }),
}));
