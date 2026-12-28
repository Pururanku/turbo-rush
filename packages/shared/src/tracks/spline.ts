export interface Point2D {
  x: number;
  z: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

function knotInterval3D(a: Point3D, b: Point3D, alpha: number): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dy, dz);
  return Math.max(Math.pow(d, alpha), 1e-4);
}

function catmullRomPoint3D(
  p0: Point3D,
  p1: Point3D,
  p2: Point3D,
  p3: Point3D,
  u: number, // 0..1 between p1 and p2
  alpha = 0.5,
): Point3D {
  const t0 = 0;
  const t1 = t0 + knotInterval3D(p0, p1, alpha);
  const t2 = t1 + knotInterval3D(p1, p2, alpha);
  const t3 = t2 + knotInterval3D(p2, p3, alpha);
  const t = t1 + u * (t2 - t1);

  const f10 = (t1 - t) / (t1 - t0);
  const f01 = (t - t0) / (t1 - t0);
  const a1x = f10 * p0.x + f01 * p1.x;
  const a1y = f10 * p0.y + f01 * p1.y;
  const a1z = f10 * p0.z + f01 * p1.z;

  const f21 = (t2 - t) / (t2 - t1);
  const f12 = (t - t1) / (t2 - t1);
  const a2x = f21 * p1.x + f12 * p2.x;
  const a2y = f21 * p1.y + f12 * p2.y;
  const a2z = f21 * p1.z + f12 * p2.z;

  const f32 = (t3 - t) / (t3 - t2);
  const f23 = (t - t2) / (t3 - t2);
  const a3x = f32 * p2.x + f23 * p3.x;
  const a3y = f32 * p2.y + f23 * p3.y;
  const a3z = f32 * p2.z + f23 * p3.z;

  const g20 = (t2 - t) / (t2 - t0);
  const g02 = (t - t0) / (t2 - t0);
  const b1x = g20 * a1x + g02 * a2x;
  const b1y = g20 * a1y + g02 * a2y;
  const b1z = g20 * a1z + g02 * a2z;

  const g31 = (t3 - t) / (t3 - t1);
  const g13 = (t - t1) / (t3 - t1);
  const b2x = g31 * a2x + g13 * a3x;
  const b2y = g31 * a2y + g13 * a3y;
  const b2z = g31 * a2z + g13 * a3z;

  return {
    x: f21 * b1x + f12 * b2x,
    y: f21 * b1y + f12 * b2y,
    z: f21 * b1z + f12 * b2z,
  };
}

export function sampleClosedSpline(
  controlPoints: readonly Point3D[],
  subdivisionsPerSegment = 48,
): Point3D[] {
  const n = controlPoints.length;
  const dense: Point3D[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < subdivisionsPerSegment; s++) {
      dense.push(catmullRomPoint3D(p0, p1, p2, p3, s / subdivisionsPerSegment));
    }
  }
  return dense;
}

export function sampleOpenSpline(
  controlPoints: readonly Point3D[],
  subdivisionsPerSegment = 48,
): Point3D[] {
  const n = controlPoints.length;
  if (n < 2) return [...controlPoints];

  // Phantom endpoints for smooth natural C1 entry and exit tangents
  const phantomStart: Point3D = {
    x: 2 * controlPoints[0].x - controlPoints[1].x,
    y: 2 * controlPoints[0].y - controlPoints[1].y,
    z: 2 * controlPoints[0].z - controlPoints[1].z,
  };
  const phantomEnd: Point3D = {
    x: 2 * controlPoints[n - 1].x - controlPoints[n - 2].x,
    y: 2 * controlPoints[n - 1].y - controlPoints[n - 2].y,
    z: 2 * controlPoints[n - 1].z - controlPoints[n - 2].z,
  };

  const dense: Point3D[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = i === 0 ? phantomStart : controlPoints[i - 1];
    const p1 = controlPoints[i];
    const p2 = controlPoints[i + 1];
    const p3 = i + 2 >= n ? phantomEnd : controlPoints[i + 2];
    const steps = i === n - 2 ? subdivisionsPerSegment + 1 : subdivisionsPerSegment;
    for (let s = 0; s < steps; s++) {
      dense.push(catmullRomPoint3D(p0, p1, p2, p3, s / subdivisionsPerSegment));
    }
  }
  return dense;
}

export function resampleClosedByArcLength(
  dense: readonly Point3D[],
  spacing: number,
): { points: Point3D[]; length: number } {
  const n = dense.length;
  const cumLen: number[] = new Array(n + 1);
  cumLen[0] = 0;
  for (let i = 1; i <= n; i++) {
    const a = dense[i - 1];
    const b = dense[i % n];
    cumLen[i] = cumLen[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const totalLen = cumLen[n];
  const count = Math.max(16, Math.round(totalLen / spacing));
  const step = totalLen / count;
  const points: Point3D[] = [];

  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = i * step;
    while (seg < n - 1 && cumLen[seg + 1] < target) {
      seg++;
    }
    const segLen = cumLen[seg + 1] - cumLen[seg];
    const t = segLen > 1e-6 ? (target - cumLen[seg]) / segLen : 0;
    const a = dense[seg];
    const b = dense[(seg + 1) % n];
    points.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    });
  }

  return { points, length: totalLen };
}

export function resampleOpenByArcLength(
  dense: readonly Point3D[],
  spacing: number,
): { points: Point3D[]; length: number } {
  const n = dense.length;
  if (n < 2) return { points: [...dense], length: 0 };

  const cumLen: number[] = new Array(n);
  cumLen[0] = 0;
  for (let i = 1; i < n; i++) {
    const a = dense[i - 1];
    const b = dense[i];
    cumLen[i] = cumLen[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const totalLen = cumLen[n - 1];
  const intervals = Math.max(16, Math.round(totalLen / spacing));
  const step = totalLen / intervals;
  const points: Point3D[] = [];

  let seg = 0;
  for (let i = 0; i <= intervals; i++) {
    const target = Math.min(totalLen, i * step);
    while (seg < n - 2 && cumLen[seg + 1] < target) {
      seg++;
    }
    const segLen = cumLen[seg + 1] - cumLen[seg];
    const t = segLen > 1e-6 ? (target - cumLen[seg]) / segLen : 0;
    const a = dense[seg];
    const b = dense[seg + 1];
    points.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    });
  }

  return { points, length: totalLen };
}
