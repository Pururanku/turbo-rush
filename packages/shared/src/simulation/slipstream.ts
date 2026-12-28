import type { CollisionMode } from '../constants/game';
import type { CarState } from '../types/race';
import { clamp } from '../utilities/math';

export interface SlipstreamCandidate {
  id: string;
  state: CarState;
  eligibleLeader: boolean;
}

export const SLIPSTREAM_TUNING = {
  minSpeedMs: 20.0, // drafting only meaningful at higher speeds (~72+ km/h)
  minDistanceM: 4.5, // minimum bumper clearance behind leader
  maxDistanceM: 36.0, // max trailing distance for aerodynamic wake
  maxLateralOffsetM: 3.1, // must align cleanly in leader's wake
  maxVerticalSepM: 3.2, // never draft through vertically stacked switchbacks
  minForwardDot: 0.93, // leader must be in front cone (~21 deg)
  minHeadingAlignDot: 0.84, // both vehicles must be traveling in same direction
  maxAirDragReduction: 0.45, // up to 45% drag reduction
  draftAccelMax: 2.35, // bounded aero pull (m/s^2) at full speed
  draftSpeedBonusMult: 1.045, // +4.5% drafting terminal speed (strictly < hardCap)
  steerDropoutThreshold: 0.52, // fades out smoothly on heavy cornering
} as const;

/**
 * Deterministic server-authoritative aerodynamic slipstream calculation.
 * Evaluates all eligible leading vehicles and returns the SINGLE strongest
 * bounded drafting factor in [0, 1] (never stacks infinitely across multiple cars).
 */
export function computeSlipstreamTarget(
  carId: string,
  car: CarState,
  others: readonly SlipstreamCandidate[],
  collisionMode: CollisionMode = 'full',
): number {
  if (collisionMode === 'ghost') return 0;

  const speed = Math.hypot(car.vx, car.vz);
  if (speed < SLIPSTREAM_TUNING.minSpeedMs) return 0;

  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const speedNorm = clamp(
    (speed - SLIPSTREAM_TUNING.minSpeedMs) / 22,
    0,
    1,
  );
  // Taper drafting out smoothly during aggressive steering/corners
  const steerFade = clamp(
    1 - Math.max(0, Math.abs(car.steerInput) - 0.18) / (SLIPSTREAM_TUNING.steerDropoutThreshold - 0.18),
    0,
    1,
  );
  if (steerFade <= 0.01) return 0;

  let best = 0;
  for (const leader of others) {
    if (leader.id === carId || !leader.eligibleLeader) continue;
    const ls = leader.state;

    // Never draft across vertically separated switchback tiers
    if (Math.abs(ls.y - car.y) > SLIPSTREAM_TUNING.maxVerticalSepM) continue;

    const leaderSpeed = Math.hypot(ls.vx, ls.vz);
    if (leaderSpeed < 14) continue;

    const dx = ls.x - car.x;
    const dz = ls.z - car.z;
    const dist = Math.hypot(dx, dz);
    if (dist < SLIPSTREAM_TUNING.minDistanceM || dist > SLIPSTREAM_TUNING.maxDistanceM) {
      continue;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;

    // Leader must be ahead in our forward cone
    const fwdDot = dirX * fx + dirZ * fz;
    if (fwdDot < SLIPSTREAM_TUNING.minForwardDot) continue;

    // Both cars must travel in approximately the same direction (reject opposite-way cars!)
    const lfx = Math.sin(ls.yaw);
    const lfz = Math.cos(ls.yaw);
    const headingAlign = fx * lfx + fz * lfz;
    if (headingAlign < SLIPSTREAM_TUNING.minHeadingAlignDot) continue;

    // Check lateral offset relative to leader's wake line
    const lrx = -lfz;
    const lrz = lfx;
    const lateralErr = Math.abs(dx * lrx + dz * lrz);
    if (lateralErr > SLIPSTREAM_TUNING.maxLateralOffsetM) continue;

    // Smooth proximity & wake-centering score
    const distScore = clamp(
      1 - Math.abs(dist - 14) / (SLIPSTREAM_TUNING.maxDistanceM - 10),
      0.15,
      1,
    );
    const latScore = clamp(1 - lateralErr / SLIPSTREAM_TUNING.maxLateralOffsetM, 0, 1);
    const alignScore = clamp(
      (fwdDot - SLIPSTREAM_TUNING.minForwardDot) / (1 - SLIPSTREAM_TUNING.minForwardDot),
      0,
      1,
    );

    const strength = distScore * (0.45 + 0.55 * latScore) * (0.5 + 0.5 * alignScore);
    if (strength > best) best = strength;
  }

  return clamp(best * speedNorm * steerFade, 0, 1);
}
