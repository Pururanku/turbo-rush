import { clamp, nearestSample, normalizeAngle, type BuiltTrack } from '@turbo-rush/shared';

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
  z: number;
  yaw: number;
  vx: number;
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
  anchorZ: number;
  camYaw: number;
  camYawVel: number;
  smoothDist: number;
  smoothHeight: number;
  smoothPull: number;
  smoothLookSide: number;
  smoothWallPushX: number;
  smoothWallPushZ: number;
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
    anchorZ: 0,
    camYaw: 0,
    camYawVel: 0,
    smoothDist: 6.4,
    smoothHeight: 2.5,
    smoothPull: 0,
    smoothLookSide: 0,
    smoothWallPushX: 0,
    smoothWallPushZ: 0,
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
  // Enforce >= critical damping (zeta >= 1.0) to eliminate spring oscillation & overshoot
  const zeta = Math.max(1.0, dampingRatio);
  const diff = normalizeAngle(current - target);
  if (Math.abs(diff) < 1e-5 && Math.abs(velocity) < 1e-5) {
    return { value: target, velocity: 0 };
  }

  // Exact analytical solution for critically damped (zeta == 1) and overdamped (zeta > 1)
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
 * Steps the chase camera cleanly in car-relative coordinates from the interpolated
 * visual vehicle root transform (decoupled from chassis roll, pitch, and road bounce).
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
  const speed = Math.hypot(vx, vz);
  const speedNorm = clamp(speed / 54, 0, 1);

  const distScale = clamp(tuning.chaseDistance, 0.8, 1.35);
  const heightScale = clamp(tuning.chaseHeight, 0.8, 1.35);
  const stiffness = clamp(tuning.chaseStiffness, 0.5, 1.8);
  const damping = clamp(tuning.chaseDamping, 0.6, 1.5);

  // Target chase direction:
  // - Dead-steady aligned with heading on straightaways
  // - Blends smoothly toward velocity direction during a drift so the sideways angle & exit are clear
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

  // Target distance, height, subtle weight-transfer pull, and FOV
  const targetDist = (6.3 + speedNorm * 1.15) * distScale;
  const targetHeight = (2.45 + speedNorm * 0.3) * heightScale;
  const targetPull = tuning.reducedMotion
    ? 0
    : clamp(weightTransfer * 0.32 + (boostTimer > 0 ? 0.25 : 0), -0.35, 0.45);
  const targetLookSide =
    tuning.reducedMotion || straightStable
      ? 0
      : clamp(yawRate * 0.65, -2.1, 2.1);
  const targetFov = tuning.reducedMotion
    ? 68
    : 66 + clamp(speed / 54, 0, 1.18) * 11 + (boostTimer > 0 ? 2.5 : 0);

  // Snap cleanly on initial frame or large teleport (respawn > 6m)
  const teleported =
    !cam.initialized || Math.hypot(x - cam.anchorX, z - cam.anchorZ) > 6.0;

  if (teleported) {
    cam.initialized = true;
    cam.anchorX = x;
    cam.anchorZ = z;
    cam.camYaw = targetYaw;
    cam.camYawVel = 0;
    cam.smoothDist = targetDist;
    cam.smoothHeight = targetHeight;
    cam.smoothPull = targetPull;
    cam.smoothLookSide = targetLookSide;
    cam.smoothWallPushX = 0;
    cam.smoothWallPushZ = 0;
    cam.smoothFov = targetFov;
  } else {
    // Anchor tracks the interpolated visual vehicle position directly (zero high-speed lag/jitter!)
    cam.anchorX = x;
    cam.anchorZ = z;

    // Critically/overdamped angular spring for chase yaw
    const omega = (straightStable ? 9.0 : 6.4) * stiffness;
    const zeta = Math.max(1.0, 1.05 * damping);
    const nextYaw = dampAngleSpring(cam.camYaw, cam.camYawVel, targetYaw, omega, zeta, dt);
    cam.camYaw = nextYaw.value;
    cam.camYawVel = nextYaw.velocity;

    // Frame-rate-independent smooth scalar parameters
    const scalarRate = 5.5 * stiffness;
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

  // Smooth guardrail / cliffside anti-clipping push (damped so brushing barriers never snaps camera)
  const near = nearestSample(track, rawCamX, rawCamZ, trackIndex);
  const safeLat = track.halfWidth + 0.55;
  let targetPushX = 0;
  let targetPushZ = 0;
  if (Math.abs(near.lateral) > safeLat) {
    const smp = track.samples[near.index];
    const sign = near.lateral >= 0 ? 1 : -1;
    const push = Math.abs(near.lateral) - safeLat;
    targetPushX = -smp.nx * sign * push;
    targetPushZ = -smp.nz * sign * push;
  }
  cam.smoothWallPushX = expDamp(cam.smoothWallPushX, targetPushX, 12, dt);
  cam.smoothWallPushZ = expDamp(cam.smoothWallPushZ, targetPushZ, 12, dt);

  // Optional subtle high-speed/boost camera shake (completely zero when disabled or reducedMotion)
  let shakeX = 0;
  let shakeY = 0;
  if (tuning.cameraShakeEnabled && !tuning.reducedMotion && speed > 36) {
    const amp = clamp((speed - 36) / 30, 0, 1) * (boostTimer > 0 ? 0.045 : 0.02);
    shakeX = Math.sin(elapsedTimeS * 31) * amp;
    shakeY = Math.cos(elapsedTimeS * 27) * amp * 0.7;
  }

  cam.posX = rawCamX + cam.smoothWallPushX + chaseRx * shakeX;
  cam.posY = Math.max(1.25, cam.smoothHeight + shakeY);
  cam.posZ = rawCamZ + cam.smoothWallPushZ + chaseRz * shakeX;

  cam.lookX = cam.anchorX + chaseFx * 10.5 + chaseRx * cam.smoothLookSide;
  cam.lookY = 1.05;
  cam.lookZ = cam.anchorZ + chaseFz * 10.5 + chaseRz * cam.smoothLookSide;
}
