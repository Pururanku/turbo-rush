import {
  CHECKPOINT_COUNT,
  MAX_PLAYERS,
  type RaceFormat,
  type TrackId,
} from '../constants/game';
import { clamp, wrapIndex } from '../utilities/math';
import {
  resampleClosedByArcLength,
  resampleOpenByArcLength,
  sampleClosedSpline,
  sampleOpenSpline,
  type Point2D,
  type Point3D,
} from './spline';

export interface TrackSample {
  x: number;
  y: number; // world elevation in meters
  z: number;
  tx: number; // 3D unit forward tangent x
  ty: number; // 3D unit forward tangent y (= sin(pitch))
  tz: number; // 3D unit forward tangent z
  htx: number; // horizontal unit forward tangent x
  htz: number; // horizontal unit forward tangent z
  nx: number; // horizontal unit left normal x (= htz)
  nz: number; // horizontal unit left normal z (= -htx)
  upX: number; // 3D road surface normal x
  upY: number; // 3D road surface normal y
  upZ: number; // 3D road surface normal z
  pitch: number; // road slope angle in radians (+ uphill, - downhill)
  gradient: number; // dy / ds_horiz (e.g., -0.0875 = -8.75%)
  curvature: number; // signed horizontal curvature (rad/m, + left, - right)
  banking: number; // cross-slope banking angle (rad)
  halfWidth: number;
  s: number; // cumulative 3D arc length from sample 0
}

export interface CheckpointGate {
  index: number;
  sampleIndex: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  htx: number;
  htz: number;
  nx: number;
  nz: number;
  pitch: number;
  s: number;
  halfWidth: number;
  isFinish: boolean;
}

export interface SpawnSlot {
  slot: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  trackIndex: number;
}

export interface BoostPad {
  id: number;
  sStart: number;
  sEnd: number;
  lateralCenter: number;
  lateralHalfWidth: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  length: number;
}

/**
 * Designated roadside drainage channel on selected mountain hairpins.
 * Shared authoritatively between physics, rendering, and multiplayer server.
 */
export interface GutterZone {
  id: number;
  startSampleIndex: number;
  endSampleIndex: number;
  side: 1 | -1; // +1 = left inner edge, -1 = right inner edge
  cornerDirection: 'left' | 'right';
  innerEdge: number; // unsigned road-center distance to asphalt/gutter inner lip (m)
  outerEdge: number; // unsigned road-center distance to outer trough wall (m)
  width: number; // usable gutter trough width (m)
  depth: number; // recessed trough depth (m)
  surface: 'concrete-gutter';
  entryTransitionSamples: number; // smooth ramp-in length at gutter entry
  exitTransitionSamples: number; // smooth ramp-out length at gutter exit
  lateralMin: number; // signed lower lateral bound
  lateralMax: number; // signed upper lateral bound
  entrySpeedMin: number;
  entrySpeedMax: number;
  gripBonus: number;
  outwardResist: number;
  dragPenalty: number;
}

/**
 * Mountain concrete bore tunnel segment shared between 3D visual tunnel arches
 * and smooth client Web Audio ConvolverNode tunnel acoustics.
 */
export interface TunnelZone {
  id: number;
  name: string;
  startSampleIndex: number;
  endSampleIndex: number;
}

export interface ElevationProfilePoint {
  frac: number; // 0..1 along timed route
  distM: number;
  elevM: number; // ASL altitude in meters
  gradePct: number;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  subtitle: string;
  format: RaceFormat;
  difficulty: 'Intermediate' | 'Technical' | 'Challenging';
  isClosed: boolean;
  halfWidth: number;
  barrierOffset?: number; // authoritative physical & visual guardrail face distance from road center (m)
  sampleSpacing: number;
  altitudeBaseM: number; // real-world ASL offset for y = 0
  checkpointCount?: number;
  startHint?: Point2D;
  controlPoints: readonly Point3D[];
  boostFractions: readonly { fraction: number; lateral: number }[];
}

export interface BuiltTrack {
  id: TrackId;
  name: string;
  subtitle: string;
  format: RaceFormat;
  difficulty: 'Intermediate' | 'Technical' | 'Challenging';
  isClosed: boolean;
  halfWidth: number;
  barrierOffset: number; // authoritative physical & visual guardrail face distance from road center (m)
  sampleSpacing: number;
  length: number; // timed course length (lap length for circuits; start->finish for sprints)
  totalSplineLength: number; // full spline length including sprint staging/runoff aprons
  startSampleIndex: number;
  finishSampleIndex: number;
  altitudeBaseM: number;
  startElevationM: number;
  finishElevationM: number;
  elevationChangeM: number; // finish - start (negative downhill, positive uphill)
  elevationReliefM: number; // max - min elevation along course
  minElevationM: number;
  maxElevationM: number;
  averageGradientPct: number;
  elevationProfile: readonly ElevationProfilePoint[];
  samples: readonly TrackSample[];
  checkpoints: readonly CheckpointGate[];
  spawnSlots: readonly SpawnSlot[];
  boostPads: readonly BoostPad[];
  gutterZones: readonly GutterZone[];
  tunnelZones: readonly TunnelZone[];
}

function smoothElevations(points: Point3D[], isClosed: boolean, passes = 4): void {
  const n = points.length;
  if (n < 5) return;
  const buf = new Float64Array(n);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < n; i++) {
      if (!isClosed && (i === 0 || i === n - 1)) {
        buf[i] = points[i].y;
        continue;
      }
      const prev = points[isClosed ? (i - 1 + n) % n : i - 1].y;
      const curr = points[i].y;
      const next = points[isClosed ? (i + 1) % n : i + 1].y;
      buf[i] = 0.25 * prev + 0.5 * curr + 0.25 * next;
    }
    for (let i = 0; i < n; i++) {
      points[i].y = buf[i];
    }
  }
}

export function buildTrack(def: TrackDefinition): BuiltTrack {
  const dense = def.isClosed
    ? sampleClosedSpline(def.controlPoints, 48)
    : sampleOpenSpline(def.controlPoints, 48);
  const { points: rawPoints } = def.isClosed
    ? resampleClosedByArcLength(dense, def.sampleSpacing)
    : resampleOpenByArcLength(dense, def.sampleSpacing);
  const count = rawPoints.length;

  let ordered: Point3D[];
  if (def.isClosed && def.startHint) {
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
    ordered = new Array(count);
    for (let i = 0; i < count; i++) {
      const pt = rawPoints[(startIdx + i) % count];
      ordered[i] = { x: pt.x, y: pt.y, z: pt.z };
    }
  } else {
    ordered = rawPoints.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }));
  }

  // Smooth vertical profile slightly to eliminate any spline crest kinks
  smoothElevations(ordered, def.isClosed, 4);

  // First pass: 3D arc length, tangents, normals, pitch, gradient
  const samples: TrackSample[] = new Array(count);
  let s = 0;
  for (let i = 0; i < count; i++) {
    const prevIdx = def.isClosed ? (i - 1 + count) % count : Math.max(0, i - 1);
    const nextIdx = def.isClosed ? (i + 1) % count : Math.min(count - 1, i + 1);
    const prev = ordered[prevIdx];
    const curr = ordered[i];
    const next = ordered[nextIdx];

    if (i > 0) {
      const p = ordered[i - 1];
      s += Math.hypot(curr.x - p.x, curr.y - p.y, curr.z - p.z);
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len3 = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len3;
    const ty = dy / len3;
    const tz = dz / len3;
    const horizLen = Math.hypot(tx, tz) || 1;
    const htx = tx / horizLen;
    const htz = tz / horizLen;
    const nx = htz;
    const nz = -htx;
    const pitch = Math.asin(clamp(ty, -0.35, 0.35));
    const gradient = ty / Math.max(0.5, horizLen);

    // Unbanked 3D surface normal T x L (points upward, orthogonal to road)
    const upX = -ty * htx;
    const upY = horizLen;
    const upZ = -ty * htz;

    samples[i] = {
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      htx,
      htz,
      nx,
      nz,
      upX,
      upY,
      upZ,
      pitch,
      gradient,
      curvature: 0,
      banking: 0,
      halfWidth: def.halfWidth,
      s,
    };
  }

  const totalSplineLength = def.isClosed
    ? s +
      Math.hypot(
        ordered[0].x - ordered[count - 1].x,
        ordered[0].y - ordered[count - 1].y,
        ordered[0].z - ordered[count - 1].z,
      )
    : s;
  const actualSpacing = totalSplineLength / Math.max(1, def.isClosed ? count : count - 1);

  // Second pass: horizontal curvature & gentle corner super-elevation banking
  const rawBank = new Float64Array(count);
  const curvSpan = 3;
  for (let i = 0; i < count; i++) {
    const pIdx = def.isClosed ? wrapIndex(i - curvSpan, count) : Math.max(0, i - curvSpan);
    const nIdx = def.isClosed ? wrapIndex(i + curvSpan, count) : Math.min(count - 1, i + curvSpan);
    const a = samples[pIdx];
    const b = samples[nIdx];
    // Signed cross product of horizontal tangents (+ = left curve, - = right curve)
    const cross = a.htx * b.htz - a.htz * b.htx;
    const spanDist = Math.max(actualSpacing, (nIdx - pIdx + (nIdx < pIdx ? count : 0)) * actualSpacing);
    const curvature = cross / spanDist;
    samples[i].curvature = curvature;
    // Keep staging/start/finish aprons level; bank subtly inside corners (max ~2.8 deg)
    const isApron = !def.isClosed && (i < 24 || i > count - 26);
    rawBank[i] = isApron ? 0 : clamp(curvature * 1.15, -0.048, 0.048);
  }
  // Smooth banking so lateral tilt never snaps
  for (let pass = 0; pass < 4; pass++) {
    const tmp = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      if (!def.isClosed && (i === 0 || i === count - 1)) {
        tmp[i] = 0;
        continue;
      }
      const p = rawBank[def.isClosed ? (i - 1 + count) % count : i - 1];
      const n = rawBank[def.isClosed ? (i + 1) % count : i + 1];
      tmp[i] = 0.25 * p + 0.5 * rawBank[i] + 0.25 * n;
    }
    rawBank.set(tmp);
  }
  for (let i = 0; i < count; i++) {
    const smp = samples[i];
    const bank = rawBank[i];
    smp.banking = bank;
    // Rotate surface normal gently toward inside of curve
    const cb = Math.cos(bank);
    const sb = Math.sin(bank);
    const ux = smp.upX * cb + smp.nx * sb;
    const uy = smp.upY * cb;
    const uz = smp.upZ * cb + smp.nz * sb;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    smp.upX = ux / uLen;
    smp.upY = uy / uLen;
    smp.upZ = uz / uLen;
  }

  // Determine start & finish sample indices
  const startSampleIndex = def.isClosed
    ? 0
    : Math.min(count - 10, Math.max(16, Math.round(34 / actualSpacing)));
  const finishSampleIndex = def.isClosed
    ? 0
    : Math.max(startSampleIndex + 20, count - 1 - Math.round(36 / actualSpacing));

  const timedLength = def.isClosed
    ? totalSplineLength
    : samples[finishSampleIndex].s - samples[startSampleIndex].s;

  // Ordered checkpoint gates
  const cpCount = def.checkpointCount ?? CHECKPOINT_COUNT;
  const checkpoints: CheckpointGate[] = [];
  if (def.isClosed) {
    for (let k = 0; k < cpCount; k++) {
      const sampleIndex = Math.floor((k * count) / cpCount) % count;
      const smp = samples[sampleIndex];
      checkpoints.push({
        index: k,
        sampleIndex,
        x: smp.x,
        y: smp.y,
        z: smp.z,
        tx: smp.tx,
        ty: smp.ty,
        tz: smp.tz,
        htx: smp.htx,
        htz: smp.htz,
        nx: smp.nx,
        nz: smp.nz,
        pitch: smp.pitch,
        s: smp.s,
        halfWidth: smp.halfWidth,
        isFinish: k === 0,
      });
    }
  } else {
    // Open point-to-point: gate 0 = Start Line, gates 1..cpCount-2 = sectors, gate cpCount-1 = Finish Line
    const span = finishSampleIndex - startSampleIndex;
    for (let k = 0; k < cpCount; k++) {
      const frac = k / (cpCount - 1);
      const sampleIndex = Math.round(startSampleIndex + frac * span);
      const smp = samples[sampleIndex];
      checkpoints.push({
        index: k,
        sampleIndex,
        x: smp.x,
        y: smp.y,
        z: smp.z,
        tx: smp.tx,
        ty: smp.ty,
        tz: smp.tz,
        htx: smp.htx,
        htz: smp.htz,
        nx: smp.nx,
        nz: smp.nz,
        pitch: smp.pitch,
        s: smp.s,
        halfWidth: smp.halfWidth,
        isFinish: k === cpCount - 1,
      });
    }
  }

  // 6 spawn slots: 2 columns (±4.2m lateral), 3 rows behind Start Gate (8, 16, 24m)
  const spawnSlots: SpawnSlot[] = [];
  const rowOffsetsM = [8, 16, 24];
  const colOffsetsM = [-4.2, 4.2];
  for (let slot = 0; slot < MAX_PLAYERS; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const backSamples = Math.round(rowOffsetsM[row] / actualSpacing);
    const trackIndex = def.isClosed
      ? wrapIndex(startSampleIndex - backSamples, count)
      : Math.max(2, startSampleIndex - backSamples);
    const smp = samples[trackIndex];
    const lat = colOffsetsM[col];
    spawnSlots.push({
      slot,
      x: smp.x + smp.nx * lat,
      y: smp.y - Math.sin(smp.banking) * lat,
      z: smp.z + smp.nz * lat,
      yaw: Math.atan2(smp.htx, smp.htz),
      pitch: smp.pitch,
      trackIndex,
    });
  }

  // Boost pads placed along timed portion of route
  const padLength = 12;
  const padHalfWidth = 4;
  const boostPads: BoostPad[] = def.boostFractions.map((bp, id) => {
    const startS = samples[startSampleIndex].s;
    const sCenter = def.isClosed
      ? bp.fraction * totalSplineLength
      : startS + bp.fraction * timedLength;
    const idx = def.isClosed
      ? Math.floor((sCenter / totalSplineLength) * count) % count
      : clamp(Math.round(sCenter / actualSpacing), startSampleIndex + 4, finishSampleIndex - 4);
    const smp = samples[idx];
    const sStartPad = def.isClosed
      ? (sCenter - padLength / 2 + totalSplineLength) % totalSplineLength
      : Math.max(0, sCenter - padLength / 2);
    const sEndPad = def.isClosed
      ? (sCenter + padLength / 2) % totalSplineLength
      : Math.min(totalSplineLength, sCenter + padLength / 2);
    return {
      id,
      sStart: sStartPad,
      sEnd: sEndPad,
      lateralCenter: bp.lateral,
      lateralHalfWidth: padHalfWidth,
      x: smp.x + smp.nx * bp.lateral,
      y: smp.y - Math.sin(smp.banking) * bp.lateral,
      z: smp.z + smp.nz * bp.lateral,
      yaw: Math.atan2(smp.htx, smp.htz),
      pitch: smp.pitch,
      length: padLength,
    };
  });

  // Elevation statistics & profile curve (40 points for HUD & Lobby preview)
  let minY = Infinity;
  let maxY = -Infinity;
  let absGradeSum = 0;
  let gradeCount = 0;
  const profStartIdx = startSampleIndex;
  const profEndIdx = def.isClosed ? count - 1 : finishSampleIndex;
  for (let i = profStartIdx; i <= profEndIdx; i++) {
    const smp = samples[i];
    if (smp.y < minY) minY = smp.y;
    if (smp.y > maxY) maxY = smp.y;
    absGradeSum += Math.abs(smp.gradient);
    gradeCount += 1;
  }

  const startElevM = Math.round(def.altitudeBaseM + samples[startSampleIndex].y);
  const finishElevM = Math.round(
    def.altitudeBaseM + samples[def.isClosed ? startSampleIndex : finishSampleIndex].y,
  );
  const elevationChangeM = finishElevM - startElevM;
  const elevationReliefM = Math.round(maxY - minY);
  const averageGradientPct = def.isClosed
    ? Number(((absGradeSum / Math.max(1, gradeCount)) * 100).toFixed(2))
    : Number(((Math.abs(elevationChangeM) / Math.max(1, timedLength)) * 100).toFixed(2));

  const profileSamples = 40;
  const elevationProfile: ElevationProfilePoint[] = [];
  for (let k = 0; k < profileSamples; k++) {
    const frac = k / (profileSamples - 1);
    const idx = def.isClosed
      ? Math.min(count - 1, Math.round(frac * (count - 1)))
      : Math.round(startSampleIndex + frac * (finishSampleIndex - startSampleIndex));
    const smp = samples[idx];
    elevationProfile.push({
      frac,
      distM: Math.round(frac * timedLength),
      elevM: Math.round(def.altitudeBaseM + smp.y),
      gradePct: Number((smp.gradient * 100).toFixed(1)),
    });
  }

  // Designated roadside drainage gutter zones on selected technical mountain hairpins
  // Strictly limited to inner apexes of sharp bends; arbitrary road edges never activate gutter physics.
  const gutterZones: GutterZone[] = [];
  const gStartScan = def.isClosed ? 18 : startSampleIndex + 16;
  const gEndScan = def.isClosed ? count - 18 : finishSampleIndex - 16;
  const minHairpinCurv = 0.0145;
  let zoneStart = -1;
  let zoneSide: 1 | -1 = 1;

  for (let i = gStartScan; i <= gEndScan; i++) {
    const curv = samples[i].curvature;
    const isSharp = Math.abs(curv) >= minHairpinCurv;
    // cross = a.htx * b.htz - a.htz * b.htx is negative on left turns (+N) and positive on right turns (-N)
    const curSide: 1 | -1 = curv >= 0 ? -1 : 1;

    if (isSharp && zoneStart === -1) {
      zoneStart = i;
      zoneSide = curSide;
    } else if (zoneStart !== -1 && (!isSharp || curSide !== zoneSide || i === gEndScan)) {
      const zoneEnd = isSharp && curSide === zoneSide ? i : i - 1;
      const lenSamples = zoneEnd - zoneStart + 1;
      if (lenSamples >= 6) {
        // Authoritative recessed concrete gutter channel positioned cleanly INSIDE the road edge
        // with >= 0.80 m outer shoulder clearance before the physical/visual guardrail (halfWidth + 0.65 m).
        const outerEdge = def.halfWidth - 0.15; // 9.35 m from center
        const innerEdge = def.halfWidth - 1.55; // 7.95 m from center (1.40 m wide trough)
        gutterZones.push({
          id: gutterZones.length,
          startSampleIndex: zoneStart,
          endSampleIndex: zoneEnd,
          side: zoneSide,
          cornerDirection: zoneSide > 0 ? 'left' : 'right',
          innerEdge,
          outerEdge,
          width: Number((outerEdge - innerEdge).toFixed(3)),
          depth: 0.16,
          surface: 'concrete-gutter',
          entryTransitionSamples: Math.min(5, Math.max(2, Math.floor(lenSamples * 0.25))),
          exitTransitionSamples: Math.min(5, Math.max(2, Math.floor(lenSamples * 0.25))),
          lateralMin: zoneSide > 0 ? innerEdge : -outerEdge,
          lateralMax: zoneSide > 0 ? outerEdge : -innerEdge,
          entrySpeedMin: 10,
          entrySpeedMax: 48,
          gripBonus: 0.24,
          outwardResist: 9.0,
          dragPenalty: 2.2,
        });
      }
      zoneStart = isSharp ? i : -1;
      zoneSide = curSide;
    }
  }

  // Authentic Japanese mountain bore tunnel zones (shared for visual tunnel arches & ConvolverNode acoustics)
  const tunnelZones: TunnelZone[] = [];
  const tunnelSpecs: { name: string; startFrac: number; endFrac: number }[] = def.isClosed
    ? [{ name: 'Kuroyama Ridge Tunnel', startFrac: 0.43, endFrac: 0.49 }]
    : [
        { name: 'Upper Cedar Tunnel', startFrac: 0.25, endFrac: 0.285 },
        { name: 'Lower Gorge Tunnel', startFrac: 0.675, endFrac: 0.71 },
      ];
  const tRangeStart = def.isClosed ? 0 : startSampleIndex;
  const tRangeSpan = def.isClosed ? count - 1 : finishSampleIndex - startSampleIndex;
  for (const spec of tunnelSpecs) {
    const sIdx = clamp(Math.round(tRangeStart + spec.startFrac * tRangeSpan), 4, count - 8);
    const eIdx = clamp(Math.round(tRangeStart + spec.endFrac * tRangeSpan), sIdx + 6, count - 4);
    tunnelZones.push({
      id: tunnelZones.length,
      name: spec.name,
      startSampleIndex: sIdx,
      endSampleIndex: eIdx,
    });
  }

  return {
    id: def.id,
    name: def.name,
    subtitle: def.subtitle,
    format: def.format,
    difficulty: def.difficulty,
    isClosed: def.isClosed,
    halfWidth: def.halfWidth,
    barrierOffset: def.barrierOffset ?? def.halfWidth + 0.65,
    sampleSpacing: actualSpacing,
    length: timedLength,
    totalSplineLength,
    startSampleIndex,
    finishSampleIndex,
    altitudeBaseM: def.altitudeBaseM,
    startElevationM: startElevM,
    finishElevationM: finishElevM,
    elevationChangeM,
    elevationReliefM,
    minElevationM: Math.round(def.altitudeBaseM + minY),
    maxElevationM: Math.round(def.altitudeBaseM + maxY),
    averageGradientPct,
    elevationProfile,
    samples,
    checkpoints,
    spawnSlots,
    boostPads,
    gutterZones,
    tunnelZones,
  };
}
