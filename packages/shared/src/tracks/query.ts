import { clamp, lerp, wrapIndex } from '../utilities/math';
import type { BoostPad, BuiltTrack, GutterZone, TrackSample, TunnelZone } from './buildTrack';

export interface NearestSampleResult {
  index: number;
  lateral: number; // signed distance along left normal (+ = left, - = right)
  s: number;
  y: number; // road surface elevation at (x, z) including banking
  distSq: number;
}

export interface SurfaceSample {
  index: number;
  s: number;
  lateral: number;
  y: number; // continuous interpolated road elevation at car position
  pitch: number; // interpolated road longitudinal slope (rad, + uphill, - downhill)
  gradient: number; // dy / ds_horiz
  banking: number; // cross-slope banking angle (rad)
  tx: number;
  ty: number;
  tz: number;
  htx: number;
  htz: number;
  nx: number;
  nz: number;
  upX: number;
  upY: number;
  upZ: number;
  halfWidth: number;
}

/**
 * Finds the nearest track centerline sample using local segment continuity first,
 * and vertical elevation weighting on global fallback so switchbacks at different
 * altitudes never snap to the wrong road level.
 */
export function nearestSample(
  track: BuiltTrack,
  x: number,
  z: number,
  hintIndex?: number,
  currentY?: number,
): NearestSampleResult {
  const samples = track.samples;
  const count = samples.length;
  let bestIdx = 0;
  let bestScore = Infinity;
  let bestHorizDistSq = Infinity;

  if (hintIndex !== undefined && Number.isInteger(hintIndex)) {
    const window = 32;
    const minOffset = track.isClosed ? -window : -Math.min(window, hintIndex);
    const maxOffset = track.isClosed ? window : Math.min(window, count - 1 - hintIndex);
    for (let offset = minOffset; offset <= maxOffset; offset++) {
      const idx = track.isClosed ? wrapIndex(hintIndex + offset, count) : hintIndex + offset;
      const smp = samples[idx];
      const dx = x - smp.x;
      const dz = z - smp.z;
      const d2 = dx * dx + dz * dz;
      const yPenalty = currentY !== undefined ? (currentY - smp.y) ** 2 * 4.0 : 0;
      const score = d2 + yPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestHorizDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  const fallbackThreshold = (track.halfWidth * 3.2) ** 2;
  if (bestHorizDistSq > fallbackThreshold) {
    bestScore = Infinity;
    bestHorizDistSq = Infinity;
    for (let i = 0; i < count; i++) {
      const smp = samples[i];
      const dx = x - smp.x;
      const dz = z - smp.z;
      const d2 = dx * dx + dz * dz;
      const yPenalty = currentY !== undefined ? (currentY - smp.y) ** 2 * 9.0 : 0;
      const score = d2 + yPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestHorizDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const best = samples[bestIdx];
  const dx = x - best.x;
  const dz = z - best.z;
  const lateral = dx * best.nx + dz * best.nz;
  const y = best.y - Math.sin(best.banking) * lateral;

  return {
    index: bestIdx,
    lateral,
    s: best.s,
    y,
    distSq: bestHorizDistSq,
  };
}

/**
 * Continuously interpolates road elevation, pitch, gradient, banking, and 3D
 * surface frame between adjacent track samples for smooth zero-step vehicle & camera physics.
 */
export function sampleTrackSurface(
  track: BuiltTrack,
  x: number,
  z: number,
  hintIndex?: number,
  currentY?: number,
): SurfaceSample {
  const near = nearestSample(track, x, z, hintIndex, currentY);
  const samples = track.samples;
  const count = samples.length;
  const i0 = near.index;
  const s0: TrackSample = samples[i0];

  // Signed longitudinal projection along sample i0's horizontal tangent
  const dx = x - s0.x;
  const dz = z - s0.z;
  const along = dx * s0.htx + dz * s0.htz;

  let iA = i0;
  let iB = i0;
  let t = 0;

  if (along >= 0) {
    if (track.isClosed || i0 < count - 1) {
      iB = track.isClosed ? wrapIndex(i0 + 1, count) : i0 + 1;
      const sB = samples[iB];
      const segHoriz = Math.hypot(sB.x - s0.x, sB.z - s0.z);
      t = segHoriz > 1e-4 ? clamp(along / segHoriz, 0, 1) : 0;
    }
  } else if (track.isClosed || i0 > 0) {
    iA = track.isClosed ? wrapIndex(i0 - 1, count) : i0 - 1;
    iB = i0;
    const sA = samples[iA];
    const segHoriz = Math.hypot(s0.x - sA.x, s0.z - sA.z);
    t = segHoriz > 1e-4 ? clamp(1 + along / segHoriz, 0, 1) : 1;
  }

  const a = samples[iA];
  const b = samples[iB];

  const cx = lerp(a.x, b.x, t);
  const cy = lerp(a.y, b.y, t);
  const cz = lerp(a.z, b.z, t);

  const tx = lerp(a.tx, b.tx, t);
  const ty = lerp(a.ty, b.ty, t);
  const tz = lerp(a.tz, b.tz, t);
  const tLen = Math.hypot(tx, ty, tz) || 1;
  const utx = tx / tLen;
  const uty = ty / tLen;
  const utz = tz / tLen;

  const hLen = Math.hypot(utx, utz) || 1;
  const htx = utx / hLen;
  const htz = utz / hLen;
  const nx = htz;
  const nz = -htx;

  const upXRaw = lerp(a.upX, b.upX, t);
  const upYRaw = lerp(a.upY, b.upY, t);
  const upZRaw = lerp(a.upZ, b.upZ, t);
  const upLen = Math.hypot(upXRaw, upYRaw, upZRaw) || 1;

  const lateral = (x - cx) * nx + (z - cz) * nz;
  const banking = lerp(a.banking, b.banking, t);
  const pitch = lerp(a.pitch, b.pitch, t);
  const gradient = lerp(a.gradient, b.gradient, t);
  const halfWidth = lerp(a.halfWidth, b.halfWidth, t);

  // Arc length handles wrap cleanly on closed loops
  let segS = b.s - a.s;
  if (track.isClosed && segS < -track.length * 0.5) {
    segS += track.totalSplineLength;
  }
  let interpS = a.s + segS * t;
  if (track.isClosed && interpS >= track.totalSplineLength) {
    interpS -= track.totalSplineLength;
  }

  return {
    index: i0,
    s: interpS,
    lateral,
    y: cy - Math.sin(banking) * lateral,
    pitch,
    gradient,
    banking,
    tx: utx,
    ty: uty,
    tz: utz,
    htx,
    htz,
    nx,
    nz,
    upX: upXRaw / upLen,
    upY: upYRaw / upLen,
    upZ: upZRaw / upLen,
    halfWidth,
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

export function evaluateGutterTransition(
  gz: GutterZone,
  sampleIndex: number,
): number {
  const entry = Math.max(1, gz.entryTransitionSamples);
  const exit = Math.max(1, gz.exitTransitionSamples);
  const leadStart = gz.startSampleIndex - entry;
  const leadEnd = gz.endSampleIndex + exit;
  if (sampleIndex < leadStart || sampleIndex > leadEnd) return 0;

  let t = 1;
  if (sampleIndex < gz.startSampleIndex) {
    t = (sampleIndex - leadStart) / entry;
  } else if (sampleIndex > gz.endSampleIndex) {
    t = (leadEnd - sampleIndex) / exit;
  }
  const s = clamp(t, 0, 1);
  return s * s * (3 - 2 * s);
}

export function findActiveGutterZone(
  track: BuiltTrack,
  sampleIndex: number,
  lateral: number,
): GutterZone | null {
  for (const gz of track.gutterZones) {
    const entryPad = gz.entryTransitionSamples ?? 0;
    const exitPad = gz.exitTransitionSamples ?? 0;
    if (
      sampleIndex < gz.startSampleIndex - entryPad ||
      sampleIndex > gz.endSampleIndex + exitPad
    ) {
      continue;
    }
    if (lateral >= gz.lateralMin && lateral <= gz.lateralMax) {
      return gz;
    }
  }
  return null;
}

/**
 * Returns a smooth 0..1 acoustic & visual tunnel enclosure factor at `sampleIndex`,
 * ramping smoothly across ~6 track samples (~14 m) at entry & exit portals.
 */
export function computeTunnelFactor(track: BuiltTrack, sampleIndex: number): number {
  const zones: readonly TunnelZone[] = track.tunnelZones ?? [];
  const blendSamples = 6;
  let best = 0;
  for (const tz of zones) {
    if (
      sampleIndex >= tz.startSampleIndex - blendSamples &&
      sampleIndex <= tz.endSampleIndex + blendSamples
    ) {
      let factor = 1;
      if (sampleIndex < tz.startSampleIndex) {
        factor = 1 - (tz.startSampleIndex - sampleIndex) / blendSamples;
      } else if (sampleIndex > tz.endSampleIndex) {
        factor = 1 - (sampleIndex - tz.endSampleIndex) / blendSamples;
      }
      // Smoothstep easing for zero abrupt reverb jumps
      const s = clamp(factor, 0, 1);
      const eased = s * s * (3 - 2 * s);
      if (eased > best) best = eased;
    }
  }
  return best;
}

export function distanceToNextGate(
  track: BuiltTrack,
  currentS: number,
  gateIndex: number,
): number {
  const gate = track.checkpoints[gateIndex];
  if (!track.isClosed) {
    return Math.max(0, gate.s - currentS);
  }
  const diff = gate.s - currentS;
  return diff >= 0 ? diff : diff + track.length;
}
