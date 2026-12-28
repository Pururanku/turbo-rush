import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type { CarState } from '../types/race';
import { clamp, normalizeAngle, wrapIndex } from '../utilities/math';

function advanceIndex(track: BuiltTrack, idx: number, offset: number): number {
  const count = track.samples.length;
  if (track.isClosed) {
    return wrapIndex(idx + offset, count);
  }
  return clamp(idx + offset, 0, count - 1);
}

/**
 * Deterministic elevation-aware look-ahead touge autopilot.
 * Accounts for upcoming road curvature, downhill acceleration, uphill speed loss,
 * braking requirements before downhill hairpins, and drift countersteering.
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
  const targetIdx = advanceIndex(track, car.trackIndex, lookAheadSamples);
  const target = track.samples[targetIdx];

  const tx = target.x + target.nx * lateralOffset;
  const tz = target.z + target.nz * lateralOffset;

  const desiredYaw = Math.atan2(tx - car.x, tz - car.z);
  const angleError = normalizeAngle(desiredYaw - car.yaw);

  // Peek further ahead for curvature & slope transitions (downhill requires earlier braking)
  const midIdx = advanceIndex(track, car.trackIndex, Math.round(lookAheadSamples * 1.4));
  const farIdx = advanceIndex(track, car.trackIndex, Math.round(lookAheadSamples * 2.1));
  const cur = track.samples[clamp(car.trackIndex, 0, track.samples.length - 1)];
  const mid = track.samples[midIdx];
  const far = track.samples[farIdx];

  const cornerDot = Math.min(
    cur.htx * mid.htx + cur.htz * mid.htz,
    cur.htx * far.htx + cur.htz * far.htz,
  );
  const sharpCorner = cornerDot < 0.68;
  const verySharpCorner = cornerDot < 0.38;

  // Upcoming grade: negative = steep downhill (needs lower corner entry speed), positive = uphill
  const upcomingGrade = (cur.gradient + mid.gradient + far.gradient) / 3;
  const downhillPenaltyMs = upcomingGrade < -0.04 ? 5.0 : upcomingGrade < -0.02 ? 2.5 : 0;
  const uphillAllowanceMs = upcomingGrade > 0.04 ? 3.5 : 0;

  // Blend target steering with gentle countersteer damping if slip angle grows large
  const counterDamp = -car.slipAngle * 0.65;
  const steer = clamp(angleError * 2.15 + counterDamp, -1, 1);

  const cornerSpeedLimit = Math.max(18, 35 - downhillPenaltyMs + uphillAllowanceMs);
  const hairpinSpeedLimit = Math.max(16, 26 - downhillPenaltyMs + uphillAllowanceMs);

  const shouldBrake =
    (Math.abs(angleError) > 0.6 && speed > hairpinSpeedLimit) ||
    (verySharpCorner && speed > hairpinSpeedLimit) ||
    (sharpCorner && speed > cornerSpeedLimit) ||
    (Math.abs(car.slipAngle) > 0.65 && speed > 24);

  const throttle: 0 | 1 = shouldBrake ? 0 : 1;
  const brake: 0 | 1 = shouldBrake ? 1 : 0;
  const handbrake =
    Math.abs(angleError) > 0.85 &&
    speed > 24 &&
    Math.abs(car.slipAngle) < 0.35 &&
    upcomingGrade > -0.11;
  const nitroThreshold = upcomingGrade > 0.04 ? 32 : 46;
  const nitro =
    Math.abs(angleError) < 0.14 &&
    !sharpCorner &&
    Math.abs(car.slipAngle) < 0.12 &&
    car.nitro > nitroThreshold;

  return {
    seq,
    throttle,
    brake,
    steer,
    handbrake,
    nitro,
  };
}
