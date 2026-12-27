import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type { CarState } from '../types/race';
import { clamp, normalizeAngle, wrapIndex } from '../utilities/math';

/**
 * Deterministic look-ahead touge autopilot with drift countersteer awareness.
 * Only produces InputFrame values so server authority is always respected.
 */
export function computeAutopilotInput(
  car: CarState,
  track: BuiltTrack,
  seq: number,
  lateralOffset = 0,
): InputFrame {
  const speed = Math.hypot(car.vx, car.vz);
  const lookAheadDist = 15 + speed * 0.56;
  const lookAheadSamples = Math.max(5, Math.round(lookAheadDist / track.sampleSpacing));
  const count = track.samples.length;
  const targetIdx = wrapIndex(car.trackIndex + lookAheadSamples, count);
  const target = track.samples[targetIdx];

  const tx = target.x + target.nx * lateralOffset;
  const tz = target.z + target.nz * lateralOffset;

  const desiredYaw = Math.atan2(tx - car.x, tz - car.z);
  const angleError = normalizeAngle(desiredYaw - car.yaw);

  // Peek further ahead to modulate speed before sharp hairpins
  const farIdx = wrapIndex(car.trackIndex + Math.round(lookAheadSamples * 1.9), count);
  const far = track.samples[farIdx];
  const cur = track.samples[car.trackIndex];
  const cornerDot = cur.tx * far.tx + cur.tz * far.tz;
  const sharpCorner = cornerDot < 0.68;

  // Blend target steering with gentle countersteer damping if slip angle grows large
  const counterDamp = -car.slipAngle * 0.65;
  const steer = clamp(angleError * 2.1 + counterDamp, -1, 1);
  const shouldBrake =
    (Math.abs(angleError) > 0.62 && speed > 26) ||
    (sharpCorner && speed > 36) ||
    (Math.abs(car.slipAngle) > 0.65 && speed > 25);
  const throttle: 0 | 1 = shouldBrake ? 0 : 1;
  const brake: 0 | 1 = shouldBrake ? 1 : 0;
  const handbrake = Math.abs(angleError) > 0.85 && speed > 26 && Math.abs(car.slipAngle) < 0.35;
  const nitro = Math.abs(angleError) < 0.14 && !sharpCorner && Math.abs(car.slipAngle) < 0.12 && car.nitro > 45;

  return {
    seq,
    throttle,
    brake,
    steer,
    handbrake,
    nitro,
  };
}
