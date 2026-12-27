import { CHECKPOINT_COUNT, MAX_PLAYERS, type TrackId } from '../constants/game';
import { wrapIndex } from '../utilities/math';
import { resampleClosedByArcLength, sampleClosedSpline, type Point2D } from './spline';

export interface TrackSample {
  x: number;
  z: number;
  tx: number; // unit forward tangent x
  tz: number; // unit forward tangent z
  nx: number; // unit left normal x (= tz)
  nz: number; // unit left normal z (= -tx)
  s: number; // cumulative arc length from start/finish line
}

export interface CheckpointGate {
  index: number;
  sampleIndex: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  s: number;
  halfWidth: number;
}

export interface SpawnSlot {
  slot: number;
  x: number;
  z: number;
  yaw: number;
  trackIndex: number;
}

export interface BoostPad {
  id: number;
  sStart: number;
  sEnd: number;
  lateralCenter: number;
  lateralHalfWidth: number;
  x: number;
  z: number;
  yaw: number;
  length: number;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  halfWidth: number;
  sampleSpacing: number;
  startHint: Point2D;
  controlPoints: readonly Point2D[];
  boostFractions: readonly { fraction: number; lateral: number }[];
}

export interface BuiltTrack {
  id: TrackId;
  name: string;
  halfWidth: number;
  sampleSpacing: number;
  length: number;
  samples: readonly TrackSample[];
  checkpoints: readonly CheckpointGate[];
  spawnSlots: readonly SpawnSlot[];
  boostPads: readonly BoostPad[];
}

export function buildTrack(def: TrackDefinition): BuiltTrack {
  const dense = sampleClosedSpline(def.controlPoints, 48);
  const { points: rawPoints } = resampleClosedByArcLength(dense, def.sampleSpacing);
  const count = rawPoints.length;

  // Re-index so the sample nearest startHint is index 0
  let startIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < count; i++) {
    const dx = rawPoints[i].x - def.startHint.x;
    const dz = rawPoints[i].z - def.startHint.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      startIdx = i;
    }
  }

  const ordered: Point2D[] = new Array(count);
  for (let i = 0; i < count; i++) {
    ordered[i] = rawPoints[(startIdx + i) % count];
  }

  // Compute exact closed arc length and tangents/normals
  const samples: TrackSample[] = new Array(count);
  let s = 0;
  for (let i = 0; i < count; i++) {
    const prev = ordered[(i - 1 + count) % count];
    const curr = ordered[i];
    const next = ordered[(i + 1) % count];
    if (i > 0) {
      s += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    samples[i] = {
      x: curr.x,
      z: curr.z,
      tx,
      tz,
      nx: tz,
      nz: -tx,
      s,
    };
  }
  const last = ordered[count - 1];
  const first = ordered[0];
  const totalLength = s + Math.hypot(first.x - last.x, first.z - last.z);
  const actualSpacing = totalLength / count;

  // Ordered checkpoint gates (gate 0 is start/finish line)
  const checkpoints: CheckpointGate[] = [];
  for (let k = 0; k < CHECKPOINT_COUNT; k++) {
    const sampleIndex = Math.floor((k * count) / CHECKPOINT_COUNT) % count;
    const smp = samples[sampleIndex];
    checkpoints.push({
      index: k,
      sampleIndex,
      x: smp.x,
      z: smp.z,
      tx: smp.tx,
      tz: smp.tz,
      nx: smp.nx,
      nz: smp.nz,
      s: smp.s,
      halfWidth: def.halfWidth,
    });
  }

  // 6 spawn slots: 2 columns (±4.5m lateral), 3 rows behind start line (8, 16, 24m)
  const spawnSlots: SpawnSlot[] = [];
  const rowOffsetsM = [8, 16, 24];
  const colOffsetsM = [-4.5, 4.5];
  for (let slot = 0; slot < MAX_PLAYERS; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const backSamples = Math.round(rowOffsetsM[row] / actualSpacing);
    const trackIndex = wrapIndex(-backSamples, count);
    const smp = samples[trackIndex];
    const lat = colOffsetsM[col];
    spawnSlots.push({
      slot,
      x: smp.x + smp.nx * lat,
      z: smp.z + smp.nz * lat,
      yaw: Math.atan2(smp.tx, smp.tz),
      trackIndex,
    });
  }

  // Boost pads on straights
  const padLength = 12;
  const padHalfWidth = 4;
  const boostPads: BoostPad[] = def.boostFractions.map((bp, id) => {
    const sCenter = bp.fraction * totalLength;
    const idx = Math.floor((sCenter / totalLength) * count) % count;
    const smp = samples[idx];
    return {
      id,
      sStart: (sCenter - padLength / 2 + totalLength) % totalLength,
      sEnd: (sCenter + padLength / 2) % totalLength,
      lateralCenter: bp.lateral,
      lateralHalfWidth: padHalfWidth,
      x: smp.x + smp.nx * bp.lateral,
      z: smp.z + smp.nz * bp.lateral,
      yaw: Math.atan2(smp.tx, smp.tz),
      length: padLength,
    };
  });

  return {
    id: def.id,
    name: def.name,
    halfWidth: def.halfWidth,
    sampleSpacing: actualSpacing,
    length: totalLength,
    samples,
    checkpoints,
    spawnSlots,
    boostPads,
  };
}
