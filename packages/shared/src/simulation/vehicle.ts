import { CAR_RADIUS } from '../constants/game';
import { getHandlingPreset, type HandlingMode } from '../constants/handling';
import { findActiveBoostPad, nearestSample } from '../tracks/query';
import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type { CarState } from '../types/race';
import type { VehicleDefinition } from '../types/vehicle';
import { clamp, normalizeAngle } from '../utilities/math';

export interface StepCarResult {
  state: CarState;
  hitBoostPad: boolean;
  hitBarrier: boolean;
  needsRespawn: boolean;
}

/**
 * Arcade-Simulation Dual-Axle Bicycle Touge Physics Constants
 * Documented & centralized here for easy gameplay tuning.
 */
export const PHYSICS_TUNING = {
  substeps: 2, // 60 Hz internal tire integration per 30 Hz server tick
  wheelbaseHalfF: 1.32, // m from CG to front axle
  wheelbaseHalfR: 1.32, // m from CG to rear axle
  cornerStiffnessF: 6.4, // Pacejka-like initial slope on front tires
  cornerStiffnessR: 5.8, // Pacejka-like initial slope on rear tires
  baseLateralAccel: 26.0, // peak lateral tire force / unit mass (m/s^2)
  brakeDecel: 40.0,
  handbrakeBrakeDecel: 11.5, // realistic rear lockup resistance without stopping car dead
  reverseMaxSpeed: 12.0,
  rollingDrag: 0.35,
  airDrag: 0.065,
  nitroAccel: 15.0,
  nitroSpeedMult: 1.22,
  nitroConsumeRate: 34.0,
  nitroRegenRate: 6.5,
  nitroDriftRegenRate: 15.0,
  nitroCooldownS: 0.75,
  boostPadDurationS: 1.1,
  boostPadAccel: 18.0,
  boostPadSpeedMult: 1.18,
  hardCapMult: 1.3,
  maxYawRate: 3.4, // rad/s hard angular velocity bound
  barrierRestitution: 0.22,
  barrierSpeedKeep: 0.86,
  driftEnterSlipRad: 0.19, // ~11 deg
  driftExitSlipRad: 0.095, // ~5.5 deg (hysteresis prevents flicker)
  driftEnterLatSpeed: 3.1, // m/s
  driftExitLatSpeed: 1.5, // m/s
} as const;

function computeGearAndRpm(vF: number, maxSpeed: number): { gear: number; rpm: number } {
  if (vF < -0.5) {
    const revFrac = clamp(Math.abs(vF) / PHYSICS_TUNING.reverseMaxSpeed, 0, 1);
    return { gear: 0, rpm: Math.round(1400 + revFrac * 4200) };
  }
  const speedRatio = clamp(vF / maxSpeed, 0, 1.25);
  const thresholds = [0, 0.22, 0.42, 0.64, 0.85, 1.3];
  let gear = 1;
  for (let g = 1; g <= 5; g++) {
    if (speedRatio >= thresholds[g - 1]) gear = g;
  }
  const low = thresholds[gear - 1];
  const high = thresholds[gear];
  const inGear = clamp((speedRatio - low) / Math.max(0.05, high - low), 0, 1);
  const baseRpm = gear === 1 ? 1100 : 3400;
  const rpm = Math.round(baseRpm + inGear * (8200 - baseRpm));
  return { gear, rpm };
}

export function createInitialCarState(
  x: number,
  z: number,
  yaw: number,
  trackIndex: number,
  nitroCapacity: number,
): CarState {
  return {
    x,
    z,
    yaw,
    vx: 0,
    vz: 0,
    yawRate: 0,
    nitro: nitroCapacity,
    nitroCooldown: 0,
    boostTimer: 0,
    drifting: false,
    braking: false,
    reversing: false,
    steerInput: 0,
    gear: 1,
    rpm: 1100,
    frontGrip: 1.0,
    rearGrip: 1.0,
    weightTransfer: 0,
    lateralG: 0,
    slipAngle: 0,
    driftFactor: 0,
    handbrakeActive: false,
    stabilizationApplied: 0,
    trackIndex,
  };
}

/**
 * Deterministic arcade-simulation dual-axle vehicle step.
 * World-space velocity (vx, vz) persists independently of vehicle heading (yaw).
 * Turning creates real front/rear tire slip angles, progressive rear traction loss,
 * angular momentum, weight transfer, and natural countersteer stabilization.
 */
export function stepCar(
  car: CarState,
  input: InputFrame | null,
  vehicle: VehicleDefinition,
  track: BuiltTrack,
  dt: number,
  frozen: boolean,
  handlingMode: HandlingMode = 'balanced',
): StepCarResult {
  if (frozen) {
    return {
      state: {
        ...car,
        vx: 0,
        vz: 0,
        yawRate: 0,
        drifting: false,
        braking: false,
        reversing: false,
        steerInput: 0,
        gear: 1,
        rpm: 1200,
        frontGrip: vehicle.frontGrip,
        rearGrip: vehicle.rearGrip,
        weightTransfer: 0,
        lateralG: 0,
        slipAngle: 0,
        driftFactor: 0,
        handbrakeActive: false,
        stabilizationApplied: 0,
      },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: false,
    };
  }

  const preset = getHandlingPreset(handlingMode);
  const throttle = input ? input.throttle : 0;
  const brake = input ? input.brake : 0;
  const targetSteer = input ? clamp(input.steer, -1, 1) : 0;
  const handbrake = input ? input.handbrake : false;
  const wantsNitro = input ? input.nitro : false;

  // Smooth steering input slightly inside physics so both keyboard & network inputs transition cleanly
  let steerInput = car.steerInput;
  const steerStep = preset.steerSmoothRate * dt;
  if (steerInput < targetSteer) {
    steerInput = Math.min(targetSteer, steerInput + steerStep);
  } else if (steerInput > targetSteer) {
    steerInput = Math.max(targetSteer, steerInput - steerStep);
  }

  let x = car.x;
  let z = car.z;
  let yaw = car.yaw;
  let vx = car.vx;
  let vz = car.vz;
  let yawRate = car.yawRate;
  let nitro = car.nitro;
  let nitroCooldown = Math.max(0, car.nitroCooldown - dt);
  let boostTimer = Math.max(0, car.boostTimer - dt);
  let rearGripState = clamp(car.rearGrip || 1.0, 0.2, 1.2);
  let frontGripOut = vehicle.frontGrip;
  let weightTransfer = car.weightTransfer;
  let lateralG = car.lateralG;
  let drifting = car.drifting;
  let driftFactor = car.driftFactor;
  let braking = false;
  let reversing = false;
  let slipAngle = 0;
  let stabilizationApplied = 0;

  let maxEff = vehicle.maxSpeed;
  const hardCap = vehicle.maxSpeed * PHYSICS_TUNING.hardCapMult;
  const usingNitro = wantsNitro && nitro > 0 && throttle > 0;
  if (usingNitro) {
    maxEff = Math.max(maxEff, vehicle.maxSpeed * PHYSICS_TUNING.nitroSpeedMult);
    nitro = Math.max(0, nitro - PHYSICS_TUNING.nitroConsumeRate * dt);
    nitroCooldown = PHYSICS_TUNING.nitroCooldownS;
  }
  if (boostTimer > 0) {
    maxEff = Math.min(hardCap, maxEff * PHYSICS_TUNING.boostPadSpeedMult);
  }
  maxEff = Math.min(hardCap, maxEff);

  // Sub-stepped integration (60 Hz internal step) for unconditional bicycle-model stability
  const substeps = PHYSICS_TUNING.substeps;
  const subDt = dt / substeps;

  for (let step = 0; step < substeps; step++) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz; // right unit vector
    const rz = fx;

    // Decompose persistent WORLD velocity into car local frame
    const vF = vx * fx + vz * fz;
    const vL = vx * rx + vz * rz;
    const speed = Math.hypot(vx, vz);

    // Slip angle with low-speed safeguard and clean reverse handling
    if (speed > 2.2) {
      slipAngle =
        vF >= -0.3
          ? Math.atan2(vL, Math.max(vF, 0.5))
          : Math.atan2(vL, Math.max(-vF, 0.5));
    } else {
      slipAngle = 0;
    }

    // 1. Longitudinal acceleration / braking / reverse (along heading)
    let longAccel = 0;
    braking = false;
    reversing = false;

    if (throttle > 0) {
      const ratio = Math.max(vF, 0) / Math.max(maxEff, 1);
      // Rear traction slightly reduces forward drive when severely sideways
      const tractionDrive = 0.65 + 0.35 * clamp(rearGripState, 0.25, 1.0);
      longAccel += vehicle.accel * Math.max(0, 1 - ratio * 0.92) * tractionDrive;
      if (usingNitro) longAccel += PHYSICS_TUNING.nitroAccel;
      if (boostTimer > 0) longAccel += PHYSICS_TUNING.boostPadAccel;
    } else if (brake > 0) {
      if (vF > 0.6) {
        braking = true;
        longAccel -= PHYSICS_TUNING.brakeDecel;
      } else {
        reversing = true;
        if (vF > -PHYSICS_TUNING.reverseMaxSpeed) {
          longAccel -= vehicle.accel * 0.58;
        }
      }
    } else {
      longAccel -= vF * PHYSICS_TUNING.rollingDrag;
    }

    // Air drag along velocity
    longAccel -= vF * PHYSICS_TUNING.airDrag;

    // Handbrake applies moderate rear braking resistance without freezing the car
    if (handbrake && speed > 1.5) {
      braking = true;
      longAccel -= Math.sign(vF || 1) * PHYSICS_TUNING.handbrakeBrakeDecel * (0.4 + 0.6 * clamp(speed / 25, 0, 1));
    }

    // Natural tire-slip speed bleed during sustained sideways slides (drifting isn't magically faster everywhere)
    if (speed > 6 && Math.abs(slipAngle) > 0.12) {
      const slipSin = Math.sin(Math.min(Math.abs(slipAngle), 1.2));
      longAccel -= slipSin * speed * vehicle.driftDragFactor * 0.45;
    }

    // 2. Simplified Longitudinal Weight Transfer (-1 nose dive on brake, +1 squat on accel)
    const targetWT = clamp(longAccel / 28, -1, 1);
    weightTransfer += (targetWT - weightTransfer) * (1 - Math.exp(-subDt * 7.5));

    // Weight transfer shifts grip balance:
    // Braking loads front axle (+front bite, lighter rear -> trail-braking oversteer!)
    // Hard acceleration loads rear initially, then induces throttle oversteer if already cornering!
    const frontLoadMult = clamp(1 - weightTransfer * 0.18, 0.82, 1.24);
    const rearLoadMult = clamp(1 + weightTransfer * 0.12, 0.8, 1.15);

    // 3. Progressive Rear Traction State (Handbrake, Aggressive Cornering, Throttle Oversteer)
    const speedNorm = clamp(speed / vehicle.maxSpeed, 0, 1.15);
    const absSlip = Math.abs(slipAngle);
    const isCountersteering = Math.abs(vL) > 1.8 && steerInput * vL < 0;

    let targetRearGrip = 1.0;
    if (handbrake && speed > 7.5) {
      // Handbrake drops rear traction progressively toward vehicle's handbrake floor
      targetRearGrip = vehicle.handbrakeRearGrip;
      const dropRate = 9.5;
      rearGripState += (targetRearGrip - rearGripState) * (1 - Math.exp(-subDt * dropRate));
    } else {
      // Aggressive high-speed cornering or throttle-induced oversteer keeps rear grip degraded
      const cornerSlipDemand =
        absSlip * 0.95 +
        (throttle > 0 && speed > 14 ? Math.abs(steerInput) * vehicle.throttleOversteer * speedNorm : 0) +
        (braking && Math.abs(steerInput) > 0.45 && speed > 18 ? 0.22 : 0);

      if (cornerSlipDemand > 0.28 && speed > 11) {
        const oversteerDrop = clamp((cornerSlipDemand - 0.28) * 0.72, 0, 0.62);
        targetRearGrip = Math.max(vehicle.handbrakeRearGrip + 0.08, 1.0 - oversteerDrop);
      }

      // If countersteering cleanly, aid progressive recovery without snapping
      const recoveryBoost = isCountersteering ? 1.35 : 1.0;
      const rate =
        targetRearGrip < rearGripState
          ? 4.2 // breaking traction feels responsive & progressive
          : preset.rearGripRecoveryRate * vehicle.rearRecoveryMult * recoveryBoost;
      rearGripState += (targetRearGrip - rearGripState) * (1 - Math.exp(-subDt * rate));
    }

    rearGripState = clamp(rearGripState, vehicle.handbrakeRearGrip, 1.05);

    // Lateral G slightly saturates total grip at peak cornering load
    const latSat = 1 - 0.08 * clamp(Math.abs(lateralG) / 1.8, 0, 1);
    const effFrontGrip = vehicle.frontGrip * frontLoadMult * latSat;
    const effRearGrip = vehicle.rearGrip * rearGripState * rearLoadMult * latSat;
    frontGripOut = effFrontGrip;

    // 4. Dual-Axle Bicycle Model Tire Forces & Angular Momentum
    let latAccel = 0;
    let yawAccel = 0;
    stabilizationApplied = 0;

    if (speed < 2.2) {
      // Low-speed kinematic safeguard: zero sliding, zero oscillation when stationary/creeping
      const lowScale = clamp(Math.abs(vF) / 2.2, 0, 1);
      const dirSign = vF >= -0.05 ? 1 : -1;
      const targetLowYaw = steerInput * vehicle.steerRate * 0.75 * lowScale * dirSign;
      yawRate += (targetLowYaw - yawRate) * (1 - Math.exp(-subDt * 12));
      // Kill tiny residual lateral crawl cleanly at near-zero speed
      latAccel = -vL * 10;
      if (throttle === 0 && brake === 0 && speed < 0.15) {
        vx = 0;
        vz = 0;
        yawRate = 0;
      }
    } else if (vF < -0.3) {
      // Stable reverse driving: reversed steering, well-damped lateral traction
      const revScale = clamp(Math.abs(vF) / 7, 0.2, 1);
      const targetRevYaw = -steerInput * vehicle.steerRate * 0.85 * revScale;
      yawRate += (targetRevYaw - yawRate) * (1 - Math.exp(-subDt * 8));
      latAccel = -vL * 6.5;
    } else {
      // Speed-dependent front wheel steering angle (responsive low-speed, steady high-speed)
      const highSpeedSteerScale = 1 - 0.42 * clamp(speed / vehicle.maxSpeed, 0, 1);
      const baseSteerAngle = steerInput * vehicle.maxSteerAngle * highSpeedSteerScale;

      // Subtle preset-controlled countersteer self-alignment (stronger in Assisted, minimal in Expert)
      const selfAlign = clamp(-slipAngle * preset.countersteerAssist, -0.22, 0.22);
      const delta = clamp(baseSteerAngle + selfAlign, -vehicle.maxSteerAngle, vehicle.maxSteerAngle);

      const vLongSafe = Math.max(vF, 2.5);
      const Lf = PHYSICS_TUNING.wheelbaseHalfF;
      const Lr = PHYSICS_TUNING.wheelbaseHalfR;

      // Front & rear axle lateral velocities in car frame (right = +r)
      // Positive yawRate turns LEFT (-r at front, +r at rear)
      const vLatFront = vL - yawRate * Lf;
      const vLatRear = vL + yawRate * Lr;

      // Front & rear slip angles
      const alphaF = Math.atan2(vLatFront, vLongSafe) + delta;
      const alphaR = Math.atan2(vLatRear, vLongSafe);

      // Smooth Pacejka-like lateral tire forces (bounded by atan saturation, opposing slip!)
      const peakForce = PHYSICS_TUNING.baseLateralAccel;
      const FyFront =
        -(2 / Math.PI) *
        peakForce *
        effFrontGrip *
        Math.atan(PHYSICS_TUNING.cornerStiffnessF * alphaF);
      const FyRear =
        -(2 / Math.PI) *
        peakForce *
        effRearGrip *
        Math.atan(PHYSICS_TUNING.cornerStiffnessR * alphaR);

      // Total lateral acceleration in car frame (divided by mass scaling near 1.0)
      const massNorm = 0.72 + 0.28 * vehicle.mass;
      latAccel = (FyFront + FyRear) / massNorm;

      // Yaw torque: front +r force rotates nose RIGHT (-yaw), rear +r force rotates tail RIGHT (+yaw)
      let yawTorque = (-FyFront * Lf + FyRear * Lr) * 0.38;

      // Handbrake initiation yaw assist: kicks the tail out cleanly up to ~32 deg without over-spinning
      if (handbrake && Math.abs(steerInput) > 0.15 && speed > 9) {
        const taper = clamp(1 - absSlip / 0.62, 0, 1);
        yawTorque += steerInput * 1.85 * taper * clamp(speed / 28, 0.3, 1.1);
      }

      // Throttle-induced oversteer sustains a sweet-spot touge drift angle (~25-42 deg)
      if (throttle > 0 && absSlip > 0.08 && speed > 12 && rearGripState < 0.94) {
        const slipSign = Math.sign(vL); // +1 during left drift
        const sustainTaper = clamp(1 - Math.max(0, absSlip - 0.52) / 0.4, 0, 1);
        yawTorque += slipSign * vehicle.throttleOversteer * (1 - rearGripState) * 2.3 * sustainTaper;
      }

      // Active countersteering authority: steering opposite to slide gives crisp stabilizing control
      if (isCountersteering) {
        yawTorque += steerInput * 4.4 * clamp(absSlip / 0.45, 0.35, 1.3);
      }

      // Preset-configurable automatic drift stabilization (prevents uncontrollable spinouts)
      const excessSlip = Math.max(0, absSlip - preset.maxSafeSlipRad * 0.45);
      const stabTorque =
        (-Math.sign(vL || 0) * excessSlip * 11.5 - yawRate * preset.yawDamping * 0.55) *
        preset.stabilizationStrength;
      stabilizationApplied = Math.abs(stabTorque);
      yawTorque += stabTorque;

      // Natural angular damping
      yawTorque -= yawRate * preset.yawDamping;

      yawAccel = yawTorque / vehicle.angularInertia;
    }

    // Smooth lateral G estimate for body roll & telemetry
    const instLatG = clamp(latAccel / 9.81, -2.2, 2.2);
    lateralG += (instLatG - lateralG) * (1 - Math.exp(-subDt * 10));

    // 5. Integrate WORLD-SPACE velocity directly (NO re-alignment to yaw!)
    const axWorld = fx * longAccel + rx * latAccel;
    const azWorld = fz * longAccel + rz * latAccel;
    vx += axWorld * subDt;
    vz += azWorld * subDt;

    // Enforce bounded total speed
    const nextSpeed = Math.hypot(vx, vz);
    if (nextSpeed > maxEff && nextSpeed > 1e-6) {
      const scale = maxEff / nextSpeed;
      vx *= scale;
      vz *= scale;
    }

    // Integrate angular velocity & heading
    yawRate = clamp(yawRate + yawAccel * subDt, -PHYSICS_TUNING.maxYawRate, PHYSICS_TUNING.maxYawRate);
    yaw = normalizeAngle(yaw + yawRate * subDt);

    // Integrate world position
    x += vx * subDt;
    z += vz * subDt;

    // 6. Genuine Physical Drift Detection with Hysteresis
    const postFx = Math.sin(yaw);
    const postFz = Math.cos(yaw);
    const postRx = -postFz;
    const postRz = postFx;
    const postVF = vx * postFx + vz * postFz;
    const postVL = vx * postRx + vz * postRz;
    const postSpeed = Math.hypot(vx, vz);
    const postSlip =
      postSpeed > 2.2 ? Math.abs(Math.atan2(postVL, Math.max(Math.abs(postVF), 0.5))) : 0;

    if (!drifting) {
      if (
        postSpeed > 10 &&
        postVF > 4 &&
        (postSlip > PHYSICS_TUNING.driftEnterSlipRad || Math.abs(postVL) > PHYSICS_TUNING.driftEnterLatSpeed)
      ) {
        drifting = true;
      }
    } else if (
      postSpeed < 6 ||
      postVF < 1 ||
      (postSlip < PHYSICS_TUNING.driftExitSlipRad && Math.abs(postVL) < PHYSICS_TUNING.driftExitLatSpeed)
    ) {
      drifting = false;
    }

    const targetDriftFactor = drifting
      ? clamp((postSlip - 0.08) / 0.5 + (1 - rearGripState) * 0.45, 0.15, 1)
      : 0;
    driftFactor += (targetDriftFactor - driftFactor) * (1 - Math.exp(-subDt * 9));
  }

  // Turbo boost reserve regeneration (drifting charges significantly faster)
  if (!usingNitro) {
    let regen = 0;
    if (nitroCooldown <= 0) regen += PHYSICS_TUNING.nitroRegenRate;
    if (drifting) regen += PHYSICS_TUNING.nitroDriftRegenRate * Math.max(0.4, driftFactor);
    nitro = clamp(nitro + regen * dt, 0, vehicle.nitroCapacity);
  }

  // NaN / Infinity safety guard
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vz) ||
    !Number.isFinite(yaw) ||
    !Number.isFinite(yawRate)
  ) {
    return {
      state: {
        ...car,
        vx: 0,
        vz: 0,
        yawRate: 0,
        drifting: false,
        braking: false,
        reversing: false,
        driftFactor: 0,
        slipAngle: 0,
      },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: true,
    };
  }

  // Guardrail / retaining wall collision
  const nearest = nearestSample(track, x, z, car.trackIndex);
  const maxLat = track.halfWidth - CAR_RADIUS;
  let hitBarrier = false;

  if (Math.abs(nearest.lateral) > maxLat) {
    hitBarrier = true;
    const smp = track.samples[nearest.index];
    const sign = nearest.lateral >= 0 ? 1 : -1;
    const penetration = Math.abs(nearest.lateral) - maxLat;
    x -= smp.nx * sign * penetration;
    z -= smp.nz * sign * penetration;

    const vn = vx * smp.nx + vz * smp.nz;
    if (vn * sign > 0) {
      vx -= (1 + PHYSICS_TUNING.barrierRestitution) * vn * smp.nx;
      vz -= (1 + PHYSICS_TUNING.barrierRestitution) * vn * smp.nz;
    }
    vx *= PHYSICS_TUNING.barrierSpeedKeep;
    vz *= PHYSICS_TUNING.barrierSpeedKeep;
    yawRate *= 0.5;
  }

  // Check boost pad
  let hitBoostPad = false;
  const pad = findActiveBoostPad(track, nearest.s, nearest.lateral);
  if (pad) {
    if (boostTimer < PHYSICS_TUNING.boostPadDurationS * 0.5) {
      hitBoostPad = true;
    }
    boostTimer = Math.max(boostTimer, PHYSICS_TUNING.boostPadDurationS);
  }

  const finalFx = Math.sin(yaw);
  const finalFz = Math.cos(yaw);
  const finalRx = -finalFz;
  const finalRz = finalFx;
  const finalVF = vx * finalFx + vz * finalFz;
  const finalVL = vx * finalRx + vz * finalRz;
  const finalSpeed = Math.hypot(vx, vz);
  const finalSlip =
    finalSpeed > 2.2
      ? Math.atan2(finalVL, Math.max(Math.abs(finalVF), 0.5))
      : 0;
  const { gear, rpm } = computeGearAndRpm(finalVF, vehicle.maxSpeed);

  return {
    state: {
      x,
      z,
      yaw,
      vx,
      vz,
      yawRate,
      nitro,
      nitroCooldown,
      boostTimer,
      drifting,
      braking,
      reversing,
      steerInput,
      gear,
      rpm,
      frontGrip: frontGripOut,
      rearGrip: rearGripState,
      weightTransfer,
      lateralG,
      slipAngle: finalSlip,
      driftFactor,
      handbrakeActive: handbrake,
      stabilizationApplied,
      trackIndex: nearest.index,
    },
    hitBoostPad,
    hitBarrier,
    needsRespawn: false,
  };
}
