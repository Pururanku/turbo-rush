import {
  clamp,
  normalizeAngle,
  sampleTrackSurface,
  wrapIndex,
  type BuiltTrack,
} from '@turbo-rush/shared';

export interface CameraTuning {
  chaseDistance: number; // 0.8..1.35
  chaseHeight: number; // 0.8..1.35
  chaseStiffness: number; // 0.5..1.8
  chaseDamping: number; // 0.6..1.5
  cameraShakeEnabled: boolean;
  reducedMotion: boolean;
}

export interface VisualVehicleTransform {
  x: number;
  y?: number;
  z: number;
  yaw: number;
  pitch?: number;
  roll?: number;
  vx: number;
  vy?: number;
  vz: number;
  yawRate: number;
  slipAngle: number;
  weightTransfer: number;
  boostTimer: number;
  trackIndex: number;
}

export interface ChaseCameraState {
  initialized: boolean;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  camYaw: number;
  camYawVel: number;
  smoothPitch: number;
  smoothDist: number;
  smoothHeight: number;
  smoothPull: number;
  smoothLookSide: number;
  smoothWallPushX: number;
  smoothWallPushZ: number;
  smoothGroundLift: number;
  smoothFov: number;
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export function createInitialChaseCameraState(): ChaseCameraState {
  return {
    initialized: false,
    anchorX: 0,
    anchorY: 0,
    anchorZ: 0,
    camYaw: 0,
    camYawVel: 0,
    smoothPitch: 0,
    smoothDist: 6.4,
    smoothHeight: 2.5,
    smoothPull: 0,
    smoothLookSide: 0,
    smoothWallPushX: 0,
    smoothWallPushZ: 0,
    smoothGroundLift: 0,
    smoothFov: 66,
    posX: 0,
    posY: 2.5,
    posZ: -6.4,
    lookX: 0,
    lookY: 1.05,
    lookZ: 10,
  };
}

/**
 * Exact frame-rate-independent critically/overdamped angular spring update.
 * Guarantees zero overshoot and identical convergence across 30, 60, 120, and 240 FPS.
 */
function dampAngleSpring(
  current: number,
  velocity: number,
  target: number,
  omega: number,
  dampingRatio: number,
  dt: number,
): { value: number; velocity: number } {
  const zeta = Math.max(1.0, dampingRatio);
  const diff = normalizeAngle(current - target);
  if (Math.abs(diff) < 1e-5 && Math.abs(velocity) < 1e-5) {
    return { value: target, velocity: 0 };
  }

  if (zeta <= 1.001) {
    const exp = Math.exp(-omega * dt);
    const c1 = diff;
    const c2 = velocity + omega * diff;
    const nextDiff = (c1 + c2 * dt) * exp;
    const nextVel = (c2 - omega * (c1 + c2 * dt)) * exp;
    return {
      value: normalizeAngle(target + nextDiff),
      velocity: nextVel,
    };
  }

  const root = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega * (zeta - root);
  const r2 = -omega * (zeta + root);
  const c2 = (velocity - r1 * diff) / (r2 - r1);
  const c1 = diff - c2;
  const e1 = Math.exp(r1 * dt);
  const e2 = Math.exp(r2 * dt);
  const nextDiff = c1 * e1 + c2 * e2;
  const nextVel = c1 * r1 * e1 + c2 * r2 * e2;
  return {
    value: normalizeAngle(target + nextDiff),
    velocity: nextVel,
  };
}

function expDamp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * Steps the 3D elevation-aware chase camera cleanly in car-relative coordinates from the
 * interpolated visual vehicle root transform (decoupled from chassis roll, pitch, and road bounce).
 * Provides smooth crest anticipation, slope-relative framing, and terrain/guardrail anti-clipping
 * without introducing high-speed jitter or camera roll.
 */
export function stepChaseCamera(
  cam: ChaseCameraState,
  vehicle: VisualVehicleTransform,
  track: BuiltTrack,
  tuning: CameraTuning,
  rawDt: number,
  elapsedTimeS: number,
): void {
  const dt = clamp(rawDt, 1 / 500, 0.1);
  const { x, z, yaw, vx, vz, yawRate, slipAngle, weightTransfer, boostTimer, trackIndex } = vehicle;
  const y = vehicle.y ?? 0;
  const roadPitch = vehicle.pitch ?? 0;
  const speed = Math.hypot(vx, vz);
  const speedNorm = clamp(speed / 54, 0, 1);

  const distScale = clamp(tuning.chaseDistance, 0.8, 1.35);
  const heightScale = clamp(tuning.chaseHeight, 0.8, 1.35);
  const stiffness = clamp(tuning.chaseStiffness, 0.5, 1.8);
  const damping = clamp(tuning.chaseDamping, 0.6, 1.5);

  // Target chase yaw: dead-steady on straights, velocity-blended in drifts
  const straightStable = Math.abs(yawRate) < 0.06 && Math.abs(slipAngle) < 0.035;
  let targetYaw = yaw;
  if (!tuning.reducedMotion && !straightStable && speed > 8) {
    const velBlend = clamp((Math.abs(slipAngle) - 0.03) * 0.9, 0, 0.56);
    if (velBlend > 0.001) {
      const velYaw = Math.atan2(vx, vz);
      const diffToVel = normalizeAngle(velYaw - yaw);
      targetYaw = normalizeAngle(yaw + diffToVel * velBlend);
    }
  }

  // Peek ahead along the road for smooth crest anticipation & downhill horizon visibility
  const count = track.samples.length;
  const aheadStep = Math.max(4, Math.round(28 / track.sampleSpacing));
  const clampedIdx = clamp(trackIndex, 0, count - 1);
  const aheadIdx = track.isClosed
    ? wrapIndex(clampedIdx + aheadStep, count)
    : Math.min(count - 1, clampedIdx + aheadStep);
  const aheadPitch = track.samples[aheadIdx].pitch;
  const crestDrop = Math.max(0, roadPitch - aheadPitch - 0.015);
  const crestLift = clamp(crestDrop * 4.0, 0, 0.75);
  const downhillLift = roadPitch < -0.02 ? clamp(-roadPitch * 3.6, 0, 0.5) : 0;

  // Target distance, road-relative height, subtle weight-transfer pull, and FOV
  const targetDist = (6.3 + speedNorm * 1.15) * distScale;
  const targetHeight = (2.45 + speedNorm * 0.3 + crestLift + downhillLift) * heightScale;
  const targetPull = tuning.reducedMotion
    ? 0
    : clamp(weightTransfer * 0.32 + (boostTimer > 0 ? 0.25 : 0), -0.35, 0.45);
  const targetLookSide =
    tuning.reducedMotion || straightStable ? 0 : clamp(yawRate * 0.65, -2.1, 2.1);
  const targetFov = tuning.reducedMotion
    ? 68
    : 66 + clamp(speed / 54, 0, 1.18) * 11 + (boostTimer > 0 ? 2.5 : 0);
  const targetPitch = clamp(roadPitch * 0.8 + aheadPitch * 0.2, -0.25, 0.25);

  // Snap cleanly on initial frame or large teleport (respawn > 6m in 3D)
  const teleported =
    !cam.initialized ||
    Math.hypot(x - cam.anchorX, y - cam.anchorY, z - cam.anchorZ) > 6.0;

  if (teleported) {
    cam.initialized = true;
    cam.anchorX = x;
    cam.anchorY = y;
    cam.anchorZ = z;
    cam.camYaw = targetYaw;
    cam.camYawVel = 0;
    cam.smoothPitch = targetPitch;
    cam.smoothDist = targetDist;
    cam.smoothHeight = targetHeight;
    cam.smoothPull = targetPull;
    cam.smoothLookSide = targetLookSide;
    cam.smoothWallPushX = 0;
    cam.smoothWallPushZ = 0;
    cam.smoothGroundLift = 0;
    cam.smoothFov = targetFov;
  } else {
    // Anchor tracks interpolated visual vehicle root directly (zero high-speed lag/jitter!)
    cam.anchorX = x;
    cam.anchorY = y;
    cam.anchorZ = z;

    const omega = (straightStable ? 9.0 : 6.4) * stiffness;
    const zeta = Math.max(1.0, 1.05 * damping);
    const nextYaw = dampAngleSpring(cam.camYaw, cam.camYawVel, targetYaw, omega, zeta, dt);
    cam.camYaw = nextYaw.value;
    cam.camYawVel = nextYaw.velocity;

    const scalarRate = 5.5 * stiffness;
    cam.smoothPitch = expDamp(cam.smoothPitch, targetPitch, 4.4 * stiffness, dt);
    cam.smoothDist = expDamp(cam.smoothDist, targetDist, scalarRate, dt);
    cam.smoothHeight = expDamp(cam.smoothHeight, targetHeight, scalarRate, dt);
    cam.smoothPull = expDamp(cam.smoothPull, targetPull, 4.8 * stiffness, dt);
    cam.smoothLookSide = expDamp(cam.smoothLookSide, targetLookSide, 5.2 * stiffness, dt);
    cam.smoothFov = expDamp(cam.smoothFov, targetFov, 4.5, dt);
  }

  const chaseFx = Math.sin(cam.camYaw);
  const chaseFz = Math.cos(cam.camYaw);
  const chaseRx = -chaseFz;
  const chaseRz = chaseFx;

  const totalDist = cam.smoothDist + cam.smoothPull;
  const rawCamX = cam.anchorX - chaseFx * totalDist;
  const rawCamZ = cam.anchorZ - chaseFz * totalDist;
  const rawCamY = cam.anchorY - Math.sin(cam.smoothPitch) * totalDist * 0.65 + cam.smoothHeight;

  // Smooth guardrail / cliffside & road-crest anti-clipping (elevation-aware lookup)
  const near = sampleTrackSurface(track, rawCamX, rawCamZ, trackIndex, cam.anchorY);
  const safeLat = near.halfWidth + 0.55;
  let targetPushX = 0;
  let targetPushZ = 0;
  if (Math.abs(near.lateral) > safeLat) {
    const sign = near.lateral >= 0 ? 1 : -1;
    const push = Math.abs(near.lateral) - safeLat;
    targetPushX = -near.nx * sign * push;
    targetPushZ = -near.nz * sign * push;
  }
  cam.smoothWallPushX = expDamp(cam.smoothWallPushX, targetPushX, 12, dt);
  cam.smoothWallPushZ = expDamp(cam.smoothWallPushZ, targetPushZ, 12, dt);

  // Prevent camera from ever dipping into sloped road crests or embankments
  const minSafeCamY = near.y + 1.25;
  const neededLift = Math.max(0, minSafeCamY - rawCamY);
  const liftRate = neededLift > cam.smoothGroundLift ? 16 : 6;
  cam.smoothGroundLift = expDamp(cam.smoothGroundLift, neededLift, liftRate, dt);

  // Optional subtle high-speed/boost camera shake (completely zero when disabled or reducedMotion)
  let shakeX = 0;
  let shakeY = 0;
  if (tuning.cameraShakeEnabled && !tuning.reducedMotion && speed > 36) {
    const amp = clamp((speed - 36) / 30, 0, 1) * (boostTimer > 0 ? 0.045 : 0.02);
    shakeX = Math.sin(elapsedTimeS * 31) * amp;
    shakeY = Math.cos(elapsedTimeS * 27) * amp * 0.7;
  }

  cam.posX = rawCamX + cam.smoothWallPushX + chaseRx * shakeX;
  cam.posY = Math.max(near.y + 1.15, rawCamY + cam.smoothGroundLift + shakeY);
  cam.posZ = rawCamZ + cam.smoothWallPushZ + chaseRz * shakeX;

  // Slope-aware look target ahead of car (looks smoothly uphill on climbs & downhill on descents)
  const lookAheadDist = 10.5;
  cam.lookX = cam.anchorX + chaseFx * lookAheadDist + chaseRx * cam.smoothLookSide;
  cam.lookY = cam.anchorY + 1.05 + Math.sin(cam.smoothPitch) * lookAheadDist * 0.82;
  cam.lookZ = cam.anchorZ + chaseFz * lookAheadDist + chaseRz * cam.smoothLookSide;
}
