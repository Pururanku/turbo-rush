import { wrapIndex } from '../utilities/math';
import type { BoostPad, BuiltTrack } from './buildTrack';

export interface NearestSampleResult {
  index: number;
  lateral: number; // signed distance along left normal (+ = left, - = right)
  s: number;
  distSq: number;
}

export function nearestSample(
  track: BuiltTrack,
  x: number,
  z: number,
  hintIndex?: number,
): NearestSampleResult {
  const samples = track.samples;
  const count = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined && Number.isInteger(hintIndex)) {
    const window = 25;
    for (let offset = -window; offset <= window; offset++) {
      const idx = wrapIndex(hintIndex + offset, count);
      const smp = samples[idx];
      const dx = x - smp.x;
      const dz = z - smp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  const fallbackThreshold = (track.halfWidth * 3) ** 2;
  if (bestDistSq > fallbackThreshold) {
    bestDistSq = Infinity;
    for (let i = 0; i < count; i++) {
      const smp = samples[i];
      const dx = x - smp.x;
      const dz = z - smp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const best = samples[bestIdx];
  const dx = x - best.x;
  const dz = z - best.z;
  const lateral = dx * best.nx + dz * best.nz;

  return {
    index: bestIdx,
    lateral,
    s: best.s,
    distSq: bestDistSq,
  };
}

export function findActiveBoostPad(
  track: BuiltTrack,
  s: number,
  lateral: number,
): BoostPad | null {
  for (const pad of track.boostPads) {
    const inS =
      pad.sStart <= pad.sEnd
        ? s >= pad.sStart && s <= pad.sEnd
        : s >= pad.sStart || s <= pad.sEnd;
    if (!inS) continue;
    if (Math.abs(lateral - pad.lateralCenter) <= pad.lateralHalfWidth) {
      return pad;
    }
  }
  return null;
}

export function distanceToNextGate(
  track: BuiltTrack,
  currentS: number,
  gateIndex: number,
): number {
  const gate = track.checkpoints[gateIndex];
  const diff = gate.s - currentS;
  return diff >= 0 ? diff : diff + track.length;
}
