import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type { CarState } from '../types/race';
import { clamp, normalizeAngle, wrapIndex } from '../utilities/math';

/**
 * Deterministic look-ahead autopilot used for solo bots and automated tests.
 * Only produces InputFrame values so server authority is always respected.
 */
export function computeAutopilotInput(
  car: CarState,
  track: BuiltTrack,
  seq: number,
  lateralOffset = 0,
): InputFrame {
  const speed = Math.hypot(car.vx, car.vz);
  const lookAheadDist = 14 + speed * 0.52;
  const lookAheadSamples = Math.max(4, Math.round(lookAheadDist / track.sampleSpacing));
  const count = track.samples.length;
  const targetIdx = wrapIndex(car.trackIndex + lookAheadSamples, count);
  const target = track.samples[targetIdx];

  const tx = target.x + target.nx * lateralOffset;
  const tz = target.z + target.nz * lateralOffset;

  const desiredYaw = Math.atan2(tx - car.x, tz - car.z);
  const angleError = normalizeAngle(desiredYaw - car.yaw);

  // Also peek further ahead to brake slightly before sharp corners
  const farIdx = wrapIndex(car.trackIndex + lookAheadSamples * 2, count);
  const far = track.samples[farIdx];
  const cur = track.samples[car.trackIndex];
  const cornerDot = cur.tx * far.tx + cur.tz * far.tz;
  const sharpCorner = cornerDot < 0.72;

  // steer > 0 turns LEFT (+yaw), steer < 0 turns RIGHT (-yaw)
  const steer = clamp(angleError * 2.4, -1, 1);
  const shouldBrake = (Math.abs(angleError) > 0.75 && speed > 28) || (sharpCorner && speed > 44);
  const throttle: 0 | 1 = shouldBrake ? 0 : 1;
  const brake: 0 | 1 = shouldBrake ? 1 : 0;
  const handbrake = Math.abs(angleError) > 0.95 && speed > 22;
  const nitro = Math.abs(angleError) < 0.14 && !sharpCorner && car.nitro > 45;

  return {
    seq,
    throttle,
    brake,
    steer,
    handbrake,
    nitro,
  };
}
