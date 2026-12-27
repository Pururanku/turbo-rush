export interface Point2D {
  x: number;
  z: number;
}

function knotInterval(a: Point2D, b: Point2D, alpha: number): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  return Math.max(Math.pow(d, alpha), 1e-4);
}

function catmullRomPoint(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  u: number, // 0..1 between p1 and p2
  alpha = 0.5,
): Point2D {
  const t0 = 0;
  const t1 = t0 + knotInterval(p0, p1, alpha);
  const t2 = t1 + knotInterval(p1, p2, alpha);
  const t3 = t2 + knotInterval(p2, p3, alpha);
  const t = t1 + u * (t2 - t1);

  const a1x = ((t1 - t) / (t1 - t0)) * p0.x + ((t - t0) / (t1 - t0)) * p1.x;
  const a1z = ((t1 - t) / (t1 - t0)) * p0.z + ((t - t0) / (t1 - t0)) * p1.z;
  const a2x = ((t2 - t) / (t2 - t1)) * p1.x + ((t - t1) / (t2 - t1)) * p2.x;
  const a2z = ((t2 - t) / (t2 - t1)) * p1.z + ((t - t1) / (t2 - t1)) * p2.z;
  const a3x = ((t3 - t) / (t3 - t2)) * p2.x + ((t - t2) / (t3 - t2)) * p3.x;
  const a3z = ((t3 - t) / (t3 - t2)) * p2.z + ((t - t2) / (t3 - t2)) * p3.z;

  const b1x = ((t2 - t) / (t2 - t0)) * a1x + ((t - t0) / (t2 - t0)) * a2x;
  const b1z = ((t2 - t) / (t2 - t0)) * a1z + ((t - t0) / (t2 - t0)) * a2z;
  const b2x = ((t3 - t) / (t3 - t1)) * a2x + ((t - t1) / (t3 - t1)) * a3x;
  const b2z = ((t3 - t) / (t3 - t1)) * a2z + ((t - t1) / (t3 - t1)) * a3z;

  return {
    x: ((t2 - t) / (t2 - t1)) * b1x + ((t - t1) / (t2 - t1)) * b2x,
    z: ((t2 - t) / (t2 - t1)) * b1z + ((t - t1) / (t2 - t1)) * b2z,
  };
}

export function sampleClosedSpline(
  controlPoints: readonly Point2D[],
  subdivisionsPerSegment = 48,
): Point2D[] {
  const n = controlPoints.length;
  const dense: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < subdivisionsPerSegment; s++) {
      dense.push(catmullRomPoint(p0, p1, p2, p3, s / subdivisionsPerSegment));
    }
  }
  return dense;
}

export function resampleClosedByArcLength(
  dense: readonly Point2D[],
  spacing: number,
): { points: Point2D[]; length: number } {
  const n = dense.length;
  const cumLen: number[] = new Array(n + 1);
  cumLen[0] = 0;
  for (let i = 1; i <= n; i++) {
    const a = dense[i - 1];
    const b = dense[i % n];
    cumLen[i] = cumLen[i - 1] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const totalLen = cumLen[n];
  const count = Math.max(16, Math.round(totalLen / spacing));
  const step = totalLen / count;
  const points: Point2D[] = [];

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
      z: a.z + (b.z - a.z) * t,
    });
  }

  return { points, length: totalLen };
}
