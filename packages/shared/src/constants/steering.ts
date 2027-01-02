import { clamp } from '../utilities/math';

/**
 * Personal keyboard steering input sensitivity bounds.
 * - Default is 1.00 (100%), which reproduces the exact original pre-overhaul keyboard ramp (6 * dt)
 *   and vehicle handling with zero additional smoothing, damping, or curves.
 * - Players who want gentler keyboard taps may reduce sensitivity down to 0.40 (40%).
 * - Sensitivity is strictly capped at 1.00 and only scales the local keyboard ramp speed before
 *   producing standard InputFrame.steer (-1..1), so it NEVER alters vehicle grip, acceleration,
 *   drift physics, maximum steering angle, or competitive balance.
 */
export const STEERING_SENSITIVITY_MIN = 0.4;
export const STEERING_SENSITIVITY_MAX = 1.0;
export const DEFAULT_STEERING_SENSITIVITY = 1.0;

export function sanitizeSteeringSensitivity(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_STEERING_SENSITIVITY;
  }
  return Math.round(clamp(raw, STEERING_SENSITIVITY_MIN, STEERING_SENSITIVITY_MAX) * 100) / 100;
}

/**
 * Read-only diagnostic helper mirroring the exact original speed-dependent steering angle
 * formula in packages/shared/src/simulation/vehicle.ts for the dev-only diagnostics overlay.
 */
export function computeOriginalEffectiveSteerAngle(
  steerInput: number,
  maxSteerAngle: number,
  speedMs: number,
  maxSpeedMs: number,
): number {
  const highSpeedSteerScale = 1 - 0.42 * clamp(speedMs / Math.max(1e-3, maxSpeedMs), 0, 1);
  return steerInput * maxSteerAngle * highSpeedSteerScale;
}
