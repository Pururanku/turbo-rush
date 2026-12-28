import { TRACK_HALF_WIDTH, type TrackId } from '../constants/game';
import { buildTrack, type BuiltTrack, type TrackDefinition } from './buildTrack';
import type { Point3D } from './spline';

/**
 * Kuroyama Mountain Pass (黒山峠) — Mountain Circuit
 * Closed-loop 3D mountain circuit with 62 m vertical elevation relief:
 * Valley start straight -> sustained uphill cedar climb -> Summit Overlook crest
 * -> sweeping downhill twin hairpins -> forested valley floor return.
 */
export const KUROYAMA_PASS_DEF: TrackDefinition = {
  id: 'kuroyama-pass',
  name: 'Kuroyama Mountain Pass',
  subtitle: '黒山峠 · Elevated Touge Circuit',
  format: 'circuit',
  difficulty: 'Intermediate',
  isClosed: true,
  halfWidth: TRACK_HALF_WIDTH,
  sampleSpacing: 2,
  altitudeBaseM: 520,
  startHint: { x: 0, z: 0 },
  controlPoints: [
    { x: -180, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 180, y: 9, z: 0 },
    { x: 295, y: 21, z: -30 },
    { x: 345, y: 33, z: -120 },
    { x: 290, y: 43, z: -210 },
    { x: 175, y: 46, z: -205 },
    { x: 120, y: 43, z: -265 },
    { x: 25, y: 36, z: -325 },
    { x: -95, y: 26, z: -310 },
    { x: -165, y: 18, z: -235 },
    { x: -265, y: 13, z: -265 },
    { x: -335, y: 8, z: -185 },
    { x: -315, y: 3, z: -75 },
    { x: -255, y: 1, z: -15 },
  ],
  boostFractions: [
    { fraction: 0.08, lateral: 0 },
    { fraction: 0.54, lateral: -2.0 },
    { fraction: 0.87, lateral: 2.0 },
  ],
};

/**
 * Kuroyama Peak Run (黒山山頂ルート) — Point-to-Point Mountain Touge
 * ~4.0 km continuous serpentine pass descending 350 m (850 m -> 500 m ASL, ~8.75% average grade)
 * across 7 terraced switchbacks, high-speed forest chutes, and technical twin hairpins.
 * Staging & runoff aprons are included seamlessly at the summit and valley base.
 */
const PEAK_RUN_DOWNHILL_POINTS: readonly Point3D[] = [
  // Summit staging shelf (flat apron -> start gate -> summit launch chute)
  { x: -225, y: 350, z: -960 },
  { x: -155, y: 350, z: -960 },
  { x: -75, y: 348, z: -958 },
  { x: 80, y: 336, z: -950 },
  // Hairpin 1: East Summit Overlook Sweeper
  { x: 225, y: 324, z: -910 },
  { x: 270, y: 312, z: -815 },
  { x: 190, y: 300, z: -735 },
  // Sector 2: West Cedar Traverse & Hairpin 2
  { x: 10, y: 286, z: -715 },
  { x: -170, y: 270, z: -685 },
  { x: -245, y: 256, z: -590 },
  { x: -175, y: 244, z: -510 },
  // Sector 3: Fast Mid-Ridge Chute & Hairpin 3
  { x: 25, y: 228, z: -490 },
  { x: 195, y: 212, z: -455 },
  { x: 290, y: 196, z: -365 },
  { x: 210, y: 184, z: -280 },
  // Sector 4: Steep Double-Apex Switchback & Hairpin 4
  { x: 40, y: 168, z: -265 },
  { x: -145, y: 152, z: -235 },
  { x: -255, y: 136, z: -145 },
  { x: -185, y: 122, z: -55 },
  // Sector 5: Valley Overlook S-Sweep & Hairpin 5
  { x: 20, y: 106, z: -35 },
  { x: 205, y: 90, z: 15 },
  { x: 280, y: 76, z: 115 },
  { x: 190, y: 64, z: 205 },
  // Sector 6: Lower Forest Hairpin 6
  { x: -20, y: 48, z: 225 },
  { x: -205, y: 32, z: 265 },
  { x: -265, y: 20, z: 365 },
  { x: -165, y: 12, z: 445 },
  // Sector 7: Final Valley Sprint & Flat Finish Runoff
  { x: 35, y: 4, z: 465 },
  { x: 185, y: 0, z: 480 },
  { x: 290, y: 0, z: 485 },
];

export const KUROYAMA_PEAK_DOWNHILL_DEF: TrackDefinition = {
  id: 'kuroyama-peak-downhill',
  name: 'Kuroyama Peak Run — Downhill',
  subtitle: '黒山山頂下り · Summit-to-Valley Descent',
  format: 'downhill',
  difficulty: 'Technical',
  isClosed: false,
  halfWidth: TRACK_HALF_WIDTH,
  sampleSpacing: 2.5,
  altitudeBaseM: 500,
  checkpointCount: 10,
  controlPoints: PEAK_RUN_DOWNHILL_POINTS,
  boostFractions: [
    { fraction: 0.06, lateral: 0 },
    { fraction: 0.34, lateral: -1.8 },
    { fraction: 0.64, lateral: 1.8 },
    { fraction: 0.91, lateral: 0 },
  ],
};

/**
 * Reversed control points for Uphill Sprint (500 m -> 850 m ASL).
 * Explicitly regenerated through buildTrack() so checkpoints, start/finish gates,
 * spawn slots, tangents, normals, and signage are 100% native uphill.
 */
const PEAK_RUN_UPHILL_POINTS: readonly Point3D[] = [...PEAK_RUN_DOWNHILL_POINTS].reverse();

export const KUROYAMA_PEAK_UPHILL_DEF: TrackDefinition = {
  id: 'kuroyama-peak-uphill',
  name: 'Kuroyama Peak Run — Uphill',
  subtitle: '黒山山頂登り · Base-to-Summit Climb',
  format: 'uphill',
  difficulty: 'Challenging',
  isClosed: false,
  halfWidth: TRACK_HALF_WIDTH,
  sampleSpacing: 2.5,
  altitudeBaseM: 500,
  checkpointCount: 10,
  controlPoints: PEAK_RUN_UPHILL_POINTS,
  boostFractions: [
    { fraction: 0.07, lateral: 0 },
    { fraction: 0.36, lateral: 1.8 },
    { fraction: 0.66, lateral: -1.8 },
    { fraction: 0.91, lateral: 0 },
  ],
};

export const KUROYAMA_PASS: BuiltTrack = buildTrack(KUROYAMA_PASS_DEF);
export const KUROYAMA_PEAK_DOWNHILL: BuiltTrack = buildTrack(KUROYAMA_PEAK_DOWNHILL_DEF);
export const KUROYAMA_PEAK_UPHILL: BuiltTrack = buildTrack(KUROYAMA_PEAK_UPHILL_DEF);

export const ALL_BUILT_TRACKS: Record<TrackId, BuiltTrack> = {
  'kuroyama-pass': KUROYAMA_PASS,
  'kuroyama-peak-downhill': KUROYAMA_PEAK_DOWNHILL,
  'kuroyama-peak-uphill': KUROYAMA_PEAK_UPHILL,
};

export function getTrack(id: TrackId = 'kuroyama-pass'): BuiltTrack {
  return ALL_BUILT_TRACKS[id] ?? KUROYAMA_PASS;
}
