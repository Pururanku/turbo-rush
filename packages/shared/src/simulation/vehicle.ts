import { WEATHER_PHYSICS, type WeatherType } from '../constants/game';
import { getHandlingPreset, type HandlingMode } from '../constants/handling';
import {
  DEFAULT_STEERING_SETTINGS,
  computeEffectiveSteerAngle,
  sanitizeSteeringSettings,
  stepProgressiveSteering,
  type SteeringSettings,
} from '../constants/steering';
import { findActiveBoostPad, sampleTrackSurface } from '../tracks/query';
import type { BuiltTrack } from '../tracks/buildTrack';
import type { InputFrame } from '../types/input';
import type { CarState, GutterContactMode, WheelSurfaceType } from '../types/race';
import type { VehicleDefinition } from '../types/vehicle';
import { clamp, normalizeAngle } from '../utilities/math';
import { SLIPSTREAM_TUNING } from './slipstream';
import {
  computeVehicleWheelContacts,
  evaluateWheelGutterState,
  resolveGuardrailCollision,
} from './wheels';

export interface StepCarEnv {
  weather?: WeatherType;
  slipstreamTarget?: number; // 0..1 precomputed from eligible leading cars
  controlledBrake?: boolean; // fair server braking fallback when disconnected
  steering?: SteeringSettings; // server-validated progressive steering preferences
}

export interface StepCarResult {
  state: CarState;
  hitBoostPad: boolean;
  hitBarrier: boolean;
  needsRespawn: boolean;
}

/**
 * Arcade-Simulation Dual-Axle Bicycle Touge Physics Constants (Elevation-Aware)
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
  downhillCoastDragMult: 0.22, // allows realistic gravity coasting momentum on steep descents
  airDrag: 0.065,
  gravityAccel: 18.0, // effective road-slope gravity (m/s^2) tuned for readable 5-11% touge grades
  lateralSlopeGravityScale: 0.45, // cross-slope pull when sideways on steep switchbacks
  slopeWeightTransferGain: 1.75, // slope contribution to front/rear grip load shift
  downhillOverspeedMult: 1.12, // downhill gravity allows bounded overspeed (+12% max)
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
  y = 0,
  pitch = 0,
): CarState {
  return {
    x,
    y,
    z,
    yaw,
    pitch,
    roll: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yawRate: 0,
    slopeGradient: Math.tan(pitch),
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
    slipstream: 0,
    inGutter: false,
    gutterFactor: 0,
    gutterMode: 'none',
    gutterSide: 0,
    gutterWheelMask: 0,
    gutterSuspensionDrop: 0,
    wheelSurfaces: ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
    barrierContactSide: 0,
    barrierContactTime: 0,
    barrierNormalVel: 0,
    barrierTangentVel: 0,
    lastBarrierSpeedLoss: 0,
    lastBarrierImpactSeverity: 0,
    lastBarrierNormalX: 0,
    lastBarrierNormalZ: 0,
    trackIndex,
  };
}

function computeRoadAlignedAngles(
  fx: number,
  fz: number,
  rx: number,
  rz: number,
  htx: number,
  htz: number,
  ty: number,
  nx: number,
  nz: number,
  banking: number,
): { pitch: number; roll: number; sinHeadingSlope: number; sinLatSlope: number } {
  const sinBank = Math.sin(banking);
  // Road height change along forward heading & right axis
  const sinHeadingSlope = clamp(
    (fx * htx + fz * htz) * ty - (fx * nx + fz * nz) * sinBank,
    -0.42,
    0.42,
  );
  const sinLatSlope = clamp(
    (rx * htx + rz * htz) * ty - (rx * nx + rz * nz) * sinBank,
    -0.42,
    0.42,
  );
  return {
    pitch: Math.asin(sinHeadingSlope),
    roll: Math.asin(sinLatSlope),
    sinHeadingSlope,
    sinLatSlope,
  };
}

/**
 * Deterministic elevation-aware road-constrained arcade-simulation vehicle step.
 * World-space velocity persists independently of heading while road gradient
 * projects gravity onto longitudinal & lateral axes, shifts weight transfer,
 * and keeps vehicle elevation continuously aligned to the authoritative 3D road profile.
 */
export function stepCar(
  car: CarState,
  input: InputFrame | null,
  vehicle: VehicleDefinition,
  track: BuiltTrack,
  dt: number,
  frozen: boolean,
  handlingMode: HandlingMode = 'balanced',
  env?: StepCarEnv,
): StepCarResult {
  if (frozen) {
    return {
      state: {
        ...car,
        vx: 0,
        vy: 0,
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
        slipstream: 0,
        inGutter: false,
        gutterFactor: 0,
        gutterMode: 'none',
        gutterSide: 0,
        gutterWheelMask: 0,
        gutterSuspensionDrop: 0,
        wheelSurfaces: ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
        barrierContactSide: 0,
        barrierContactTime: 0,
        barrierNormalVel: 0,
        barrierTangentVel: 0,
        lastBarrierSpeedLoss: 0,
        lastBarrierImpactSeverity: 0,
        lastBarrierNormalX: 0,
        lastBarrierNormalZ: 0,
      },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: false,
    };
  }

  const preset = getHandlingPreset(handlingMode);
  const steerSettings = env?.steering
    ? sanitizeSteeringSettings(env.steering)
    : DEFAULT_STEERING_SETTINGS;
  const handlingSteerRateScale =
    handlingMode === 'assisted' ? 0.94 : handlingMode === 'expert' ? 1.06 : 1.0;
  const weather = env?.weather ?? 'clear';
  const wp = WEATHER_PHYSICS[weather] ?? WEATHER_PHYSICS.clear;
  const surfaceGripMult = clamp(
    wp.gripMult + (vehicle.drivetrain === 'AWD' ? wp.awdBonus : 0),
    0.55,
    1.0,
  );
  const controlledBrake = Boolean(env?.controlledBrake);
  const throttle = controlledBrake ? 0 : input ? input.throttle : 0;
  const brake = controlledBrake ? 1 : input ? input.brake : 0;
  const targetSteer = controlledBrake ? 0 : input ? clamp(input.steer, -1, 1) : 0;
  const handbrake = controlledBrake ? false : input ? input.handbrake : false;
  const wantsNitro = controlledBrake ? false : input ? input.nitro : false;

  // Smooth aerodynamic slipstream activation & deactivation
  const slipstreamTarget = controlledBrake ? 0 : clamp(env?.slipstreamTarget ?? 0, 0, 1);
  const slipRate = slipstreamTarget > car.slipstream ? 2.6 : 3.8;
  const slipstream =
    (car.slipstream ?? 0) +
    (slipstreamTarget - (car.slipstream ?? 0)) * (1 - Math.exp(-dt * slipRate));

  // Progressive steering state advances per substep inside the deterministic integration loop
  let steerInput = clamp(car.steerInput, -1, 1);

  let x = car.x;
  let y = car.y;
  let z = car.z;
  let yaw = car.yaw;
  let vx = car.vx;
  let vz = car.vz;
  let yawRate = car.yawRate;
  let trackIndex = car.trackIndex;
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
  let gutterFactor = clamp(car.gutterFactor ?? 0, 0, 1);
  let gutterSuspensionDrop = clamp(car.gutterSuspensionDrop ?? 0, 0, 0.14);
  let inGutter = false;
  let gutterMode: GutterContactMode = 'none';
  let gutterSide: -1 | 0 | 1 = car.gutterSide ?? 0;
  let gutterWheelMask = 0;
  let wheelSurfaces: readonly [
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
  ] = car.wheelSurfaces ?? ['asphalt', 'asphalt', 'asphalt', 'asphalt'];

  let hitBarrier = false;
  let barrierContactSide: -1 | 0 | 1 = car.barrierContactSide ?? 0;
  let barrierContactTime = car.barrierContactTime ?? 0;
  let barrierNormalVel = 0;
  let barrierTangentVel = 0;
  let stepBarrierSpeedLoss = 0;
  let stepBarrierImpactSeverity = 0;
  let lastBarrierNormalX = 0;
  let lastBarrierNormalZ = 0;

  const hardCap = vehicle.maxSpeed * PHYSICS_TUNING.hardCapMult;
  const usingNitro = wantsNitro && nitro > 0 && throttle > 0;
  if (usingNitro) {
    nitro = Math.max(0, nitro - PHYSICS_TUNING.nitroConsumeRate * dt);
    nitroCooldown = PHYSICS_TUNING.nitroCooldownS;
  }

  // Sub-stepped integration (60 Hz internal step) for unconditional bicycle-model stability
  const substeps = PHYSICS_TUNING.substeps;
  const subDt = dt / substeps;

  for (let step = 0; step < substeps; step++) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz; // right unit vector
    const rz = fx;

    // Sample continuous 3D road surface at current position
    const surf = sampleTrackSurface(track, x, z, trackIndex, y);
    trackIndex = surf.index;
    y = surf.y;

    const { pitch: roadPitch, sinHeadingSlope, sinLatSlope } = computeRoadAlignedAngles(
      fx,
      fz,
      rx,
      rz,
      surf.htx,
      surf.htz,
      surf.ty,
      surf.nx,
      surf.nz,
      surf.banking,
    );

    // Gravitational acceleration components along car heading & lateral right axis
    // Uphill (sinHeadingSlope > 0) resists forward motion; downhill (< 0) accelerates forward!
    const gLong = -PHYSICS_TUNING.gravityAccel * sinHeadingSlope;
    const gLat =
      -PHYSICS_TUNING.gravityAccel * PHYSICS_TUNING.lateralSlopeGravityScale * sinLatSlope;

    // Slope-aware effective speed ceiling (downhill + bounded aerodynamic slipstream)
    const downhillBonus =
      sinHeadingSlope < -0.015
        ? clamp(-sinHeadingSlope / 0.11, 0, 1) * (PHYSICS_TUNING.downhillOverspeedMult - 1)
        : 0;
    const draftBonus = slipstream * (SLIPSTREAM_TUNING.draftSpeedBonusMult - 1);
    let maxEff = vehicle.maxSpeed * (1 + downhillBonus + draftBonus);
    if (usingNitro) {
      maxEff = Math.max(maxEff, vehicle.maxSpeed * PHYSICS_TUNING.nitroSpeedMult);
    }
    if (boostTimer > 0) {
      maxEff = Math.min(hardCap, maxEff * PHYSICS_TUNING.boostPadSpeedMult);
    }
    maxEff = Math.min(hardCap, maxEff);

    // Decompose persistent WORLD velocity into car local frame
    const vF = vx * fx + vz * fz;
    const vL = vx * rx + vz * rz;
    const speed = Math.hypot(vx, vz);

    // Individual 4-wheel world-space surface sampling & progressive gutter evaluation
    const wheelContacts = computeVehicleWheelContacts(
      x,
      y,
      z,
      yaw,
      trackIndex,
      vehicle,
      track,
    );
    const gutterEval = evaluateWheelGutterState(
      wheelContacts,
      vehicle,
      vx,
      vz,
      fx,
      fz,
      steerInput,
      surf,
      controlledBrake,
    );
    const activeGutter = gutterEval.activeZone;
    wheelSurfaces = gutterEval.surfaces;
    gutterMode = gutterEval.mode;
    gutterWheelMask = gutterEval.wheelMask;

    // Smooth entry & exit ramping (gradual hook engagement and progressive asphalt recovery)
    const gutterRate = gutterEval.targetStrength > gutterFactor ? 6.4 : 4.6;
    gutterFactor +=
      (gutterEval.targetStrength - gutterFactor) * (1 - Math.exp(-subDt * gutterRate));
    if (gutterFactor < 0.015) gutterFactor = 0;

    const suspRate = gutterEval.suspensionTargetM > gutterSuspensionDrop ? 10.5 : 7.5;
    gutterSuspensionDrop +=
      (gutterEval.suspensionTargetM - gutterSuspensionDrop) * (1 - Math.exp(-subDt * suspRate));
    if (gutterSuspensionDrop < 0.002) gutterSuspensionDrop = 0;

    if (gutterEval.activeSide !== 0) {
      gutterSide = gutterEval.activeSide;
    } else if (gutterFactor < 0.02 && gutterSuspensionDrop < 0.004) {
      gutterSide = 0;
    }
    inGutter =
      gutterFactor > 0.16 &&
      gutterEval.mode !== 'none' &&
      gutterEval.mode !== 'invalid';

    // Slip angle with low-speed safeguard and clean reverse handling
    if (speed > 2.2) {
      slipAngle =
        vF >= -0.3
          ? Math.atan2(vL, Math.max(vF, 0.5))
          : Math.atan2(vL, Math.max(-vF, 0.5));
    } else {
      slipAngle = 0;
    }

    // Advance progressive steering state deterministically inside substep
    // (separate engagement, release, direction-change, and drift-countersteer rates)
    steerInput = stepProgressiveSteering(
      steerInput,
      targetSteer,
      clamp(speed / vehicle.maxSpeed, 0, 1.15),
      Math.abs(slipAngle),
      vL,
      subDt,
      steerSettings,
      handlingSteerRateScale,
    );

    // 1. Longitudinal acceleration / braking / reverse + road slope gravity + weather/drivetrain
    let longAccel = gLong;
    braking = false;
    reversing = false;

    if (throttle > 0) {
      const ratio = Math.max(vF, 0) / Math.max(maxEff, 1);
      // AWD retains stronger forward drive under slip & uphill climbs
      const isAwd = vehicle.drivetrain === 'AWD';
      const tractionDrive = isAwd
        ? 0.84 + 0.16 * clamp(rearGripState, 0.25, 1.0)
        : 0.65 + 0.35 * clamp(rearGripState, 0.25, 1.0);
      const awdUphillBoost = isAwd && sinHeadingSlope > 0.03 ? 1.1 : 1.0;
      const weatherDrive = isAwd
        ? 0.9 + 0.1 * surfaceGripMult
        : 0.7 + 0.3 * surfaceGripMult;
      longAccel +=
        vehicle.accel * Math.max(0, 1 - ratio * 0.92) * tractionDrive * awdUphillBoost * weatherDrive;
      if (usingNitro) longAccel += PHYSICS_TUNING.nitroAccel;
      if (boostTimer > 0) longAccel += PHYSICS_TUNING.boostPadAccel;
    } else if (brake > 0) {
      if (vF > 0.6) {
        braking = true;
        longAccel -= PHYSICS_TUNING.brakeDecel * wp.brakeMult;
      } else if (controlledBrake) {
        // Controlled disconnect braking stops safely at 0 without reversing
        braking = true;
        longAccel = -vF * 18;
      } else if (vF < -0.6 && gLong < -0.35) {
        reversing = true;
        if (vF > -PHYSICS_TUNING.reverseMaxSpeed) {
          longAccel -= vehicle.accel * 0.58 * surfaceGripMult;
        }
      } else {
        reversing = true;
        if (vF > -PHYSICS_TUNING.reverseMaxSpeed) {
          longAccel -= vehicle.accel * 0.58 * surfaceGripMult;
        }
      }
    } else {
      const downhillCoasting = gLong > 0.25 && vF >= -0.2;
      const effRollDrag = downhillCoasting
        ? PHYSICS_TUNING.rollingDrag * PHYSICS_TUNING.downhillCoastDragMult
        : PHYSICS_TUNING.rollingDrag;
      longAccel -= vF * effRollDrag;
    }

    // Air drag (reduced smoothly when drafting in an eligible slipstream wake)
    const effAirDrag =
      PHYSICS_TUNING.airDrag *
      wp.dragMult *
      (1 - SLIPSTREAM_TUNING.maxAirDragReduction * slipstream);
    longAccel -= vF * effAirDrag;

    // Subtle bounded aerodynamic slipstream pull at high speed
    if (slipstream > 0.02 && vF > SLIPSTREAM_TUNING.minSpeedMs && throttle > 0) {
      const draftScale = clamp(vF / vehicle.maxSpeed, 0, 1);
      longAccel += SLIPSTREAM_TUNING.draftAccelMax * slipstream * draftScale * draftScale;
    }

    // Moderate channel surface rolling resistance while hooking a designated gutter zone
    // (or gentle rough-surface resistance on invalid deep/wrong-way entry — never grants free speed!)
    if (gutterFactor > 0.04 && activeGutter) {
      longAccel -= activeGutter.dragPenalty * gutterFactor;
    } else if (gutterEval.invalidChannelDrag > 0 && speed > 4) {
      longAccel -= Math.sign(vF || 1) * gutterEval.invalidChannelDrag;
    }

    // Handbrake applies moderate rear braking resistance (and acts as hill-hold when near standstill)
    if (handbrake) {
      if (speed > 1.5) {
        braking = true;
        longAccel -=
          Math.sign(vF || 1) *
          PHYSICS_TUNING.handbrakeBrakeDecel *
          (0.4 + 0.6 * clamp(speed / 25, 0, 1));
      } else if (throttle === 0) {
        braking = true;
        longAccel = -vF * 18;
      }
    }

    // Natural tire-slip speed bleed during sustained sideways slides
    if (speed > 6 && Math.abs(slipAngle) > 0.12) {
      const slipSin = Math.sin(Math.min(Math.abs(slipAngle), 1.2));
      longAccel -= slipSin * speed * vehicle.driftDragFactor * 0.45;
    }

    // 2. Slope-Aware Longitudinal Weight Transfer (-1 nose dive / downhill, +1 squat / uphill)
    const slopeWT = sinHeadingSlope * PHYSICS_TUNING.slopeWeightTransferGain;
    const targetWT = clamp((longAccel - gLong) / 28 + slopeWT, -1, 1);
    weightTransfer += (targetWT - weightTransfer) * (1 - Math.exp(-subDt * 7.5));

    // Downhill shifts load onto front tires (crisp turn-in, livelier rear!); uphill loads rear drive axle
    const frontLoadMult = clamp(1 - weightTransfer * 0.18, 0.82, 1.24);
    const rearLoadMult = clamp(1 + weightTransfer * 0.12, 0.8, 1.15);

    // 3. Progressive Rear Traction State (Handbrake, Aggressive Cornering, Throttle Oversteer)
    const speedNorm = clamp(speed / vehicle.maxSpeed, 0, 1.15);
    const absSlip = Math.abs(slipAngle);
    const isCountersteering = Math.abs(vL) > 1.8 && steerInput * vL < 0;

    let targetRearGrip = 1.0;
    if (handbrake && speed > 7.5) {
      targetRearGrip = vehicle.handbrakeRearGrip;
      const dropRate = 9.5;
      rearGripState += (targetRearGrip - rearGripState) * (1 - Math.exp(-subDt * dropRate));
    } else {
      const cornerSlipDemand =
        absSlip * 0.95 +
        (throttle > 0 && speed > 14 ? Math.abs(steerInput) * vehicle.throttleOversteer * speedNorm : 0) +
        (braking && Math.abs(steerInput) > 0.45 && speed > 18 ? 0.22 : 0) +
        (sinHeadingSlope < -0.05 && Math.abs(steerInput) > 0.55 && speed > 22 ? 0.08 : 0);

      if (cornerSlipDemand > 0.28 && speed > 11) {
        const oversteerDrop = clamp((cornerSlipDemand - 0.28) * 0.72, 0, 0.62);
        targetRearGrip = Math.max(vehicle.handbrakeRearGrip + 0.08, 1.0 - oversteerDrop);
      }

      const recoveryBoost = isCountersteering ? 1.35 : 1.0;
      const rate =
        targetRearGrip < rearGripState
          ? 4.2
          : preset.rearGripRecoveryRate * vehicle.rearRecoveryMult * recoveryBoost;
      rearGripState += (targetRearGrip - rearGripState) * (1 - Math.exp(-subDt * rate));
    }

    rearGripState = clamp(rearGripState, vehicle.handbrakeRearGrip, 1.05);

    const latSat = 1 - 0.08 * clamp(Math.abs(lateralG) / 1.8, 0, 1);
    const frontHookBlend = Math.min(gutterFactor, Math.max(gutterFactor * 0.5, gutterEval.frontHookWeight));
    const rearHookBlend = Math.min(gutterFactor, Math.max(gutterFactor * 0.5, gutterEval.rearHookWeight));
    const gutterGripF = activeGutter ? 1 + activeGutter.gripBonus * frontHookBlend : 1;
    const gutterGripR = activeGutter ? 1 + activeGutter.gripBonus * 0.85 * rearHookBlend : 1;
    const effFrontGrip = vehicle.frontGrip * frontLoadMult * latSat * surfaceGripMult * gutterGripF;
    const effRearGrip =
      vehicle.rearGrip * rearGripState * rearLoadMult * latSat * surfaceGripMult * gutterGripR;
    frontGripOut = effFrontGrip;

    // 4. Dual-Axle Bicycle Model Tire Forces & Angular Momentum
    let latAccel = 0;
    let yawAccel = 0;
    stabilizationApplied = 0;

    if (speed < 2.2) {
      const lowScale = clamp(Math.abs(vF) / 2.2, 0, 1);
      const dirSign = vF >= -0.05 ? 1 : -1;
      const targetLowYaw = steerInput * vehicle.steerRate * 0.75 * lowScale * dirSign;
      yawRate += (targetLowYaw - yawRate) * (1 - Math.exp(-subDt * 12));
      latAccel = -vL * 10;
      // Hold completely still on flat road (or when braking/handbraking on a slope); roll gently if coasting on steep grade
      const onFlatOrHolding = Math.abs(gLong) < 0.3 || handbrake || (brake > 0 && vF >= -0.2);
      if (throttle === 0 && speed < 0.15 && onFlatOrHolding && !reversing) {
        vx = 0;
        vz = 0;
        yawRate = 0;
        longAccel = 0;
      }
    } else if (vF < -0.3) {
      // Stable reverse driving on flat & sloped roads
      const revScale = clamp(Math.abs(vF) / 7, 0.2, 1);
      const targetRevYaw = -steerInput * vehicle.steerRate * 0.85 * revScale;
      yawRate += (targetRevYaw - yawRate) * (1 - Math.exp(-subDt * 8));
      latAccel = -vL * 6.5 + gLat * 0.35;
    } else {
      const { baseSteerAngle } = computeEffectiveSteerAngle(
        steerInput,
        vehicle.maxSteerAngle,
        speedNorm,
        absSlip,
        rearGripState,
        handbrake,
        isCountersteering,
        steerSettings,
      );

      const selfAlign = clamp(-slipAngle * preset.countersteerAssist, -0.22, 0.22);
      const delta = clamp(baseSteerAngle + selfAlign, -vehicle.maxSteerAngle, vehicle.maxSteerAngle);

      const vLongSafe = Math.max(vF, 2.5);
      const Lf = PHYSICS_TUNING.wheelbaseHalfF;
      const Lr = PHYSICS_TUNING.wheelbaseHalfR;

      const vLatFront = vL - yawRate * Lf;
      const vLatRear = vL + yawRate * Lr;

      const alphaF = Math.atan2(vLatFront, vLongSafe) + delta;
      const alphaR = Math.atan2(vLatRear, vLongSafe);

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

      const massNorm = 0.72 + 0.28 * vehicle.mass;
      latAccel = (FyFront + FyRear) / massNorm + gLat;

      // Designated gutter zone outward-sliding resistance (bounded, never snaps path or locks steering)
      if (gutterFactor > 0.05 && activeGutter) {
        const outwardVel = -(vx * surf.nx + vz * surf.nz) * activeGutter.side;
        if (outwardVel > 0.2) {
          const resistMag = Math.min(
            activeGutter.outwardResist * gutterFactor,
            outwardVel * 4.5 * gutterFactor,
          );
          const inwardLocalR = (surf.nx * rx + surf.nz * rz) * activeGutter.side;
          latAccel += inwardLocalR * resistMag;
        }
      }

      let yawTorque = (-FyFront * Lf + FyRear * Lr) * 0.38;

      if (handbrake && Math.abs(steerInput) > 0.15 && speed > 9) {
        const taper = clamp(1 - absSlip / 0.62, 0, 1);
        yawTorque += steerInput * 1.85 * taper * clamp(speed / 28, 0.3, 1.1);
      }

      if (throttle > 0 && absSlip > 0.08 && speed > 12 && rearGripState < 0.94) {
        const slipSign = Math.sign(vL);
        const sustainTaper = clamp(1 - Math.max(0, absSlip - 0.52) / 0.4, 0, 1);
        yawTorque += slipSign * vehicle.throttleOversteer * (1 - rearGripState) * 2.3 * sustainTaper;
      }

      if (isCountersteering) {
        yawTorque += steerInput * 4.4 * clamp(absSlip / 0.45, 0.35, 1.3);
      }

      const excessSlip = Math.max(0, absSlip - preset.maxSafeSlipRad * 0.45);
      const stabTorque =
        (-Math.sign(vL || 0) * excessSlip * 11.5 - yawRate * preset.yawDamping * 0.55) *
        preset.stabilizationStrength;
      stabilizationApplied = Math.abs(stabTorque);
      yawTorque += stabTorque;

      yawTorque -= yawRate * preset.yawDamping;

      yawAccel = yawTorque / vehicle.angularInertia;
    }

    const instLatG = clamp(latAccel / 9.81, -2.2, 2.2);
    lateralG += (instLatG - lateralG) * (1 - Math.exp(-subDt * 10));

    // 5. Integrate WORLD-SPACE road-tangent velocity directly (NO re-alignment to yaw!)
    const axWorld = fx * longAccel + rx * latAccel;
    const azWorld = fz * longAccel + rz * latAccel;
    vx += axWorld * subDt;
    vz += azWorld * subDt;

    // Enforce bounded total speed (forward & reverse)
    const nextVF = vx * fx + vz * fz;
    if (nextVF < -PHYSICS_TUNING.reverseMaxSpeed && throttle === 0) {
      const excessRev = -PHYSICS_TUNING.reverseMaxSpeed - nextVF;
      vx += fx * excessRev;
      vz += fz * excessRev;
    }
    const nextSpeed = Math.hypot(vx, vz);
    if (nextSpeed > maxEff && nextSpeed > 1e-6) {
      const scale = maxEff / nextSpeed;
      vx *= scale;
      vz *= scale;
    }

    // Integrate angular velocity & heading
    yawRate = clamp(yawRate + yawAccel * subDt, -PHYSICS_TUNING.maxYawRate, PHYSICS_TUNING.maxYawRate);
    yaw = normalizeAngle(yaw + yawRate * subDt);

    // Advance horizontal position scaled by cos(roadPitch) so 3D road-arc speed equals hypot(vx, vz)
    const horizScale = Math.cos(roadPitch);
    x += vx * horizScale * subDt;
    z += vz * horizScale * subDt;

    // 5b. Continuous Substep Guardrail Collision Resolution (Normal/Tangential decomposition,
    //     timestep-invariant Coulomb scrape friction, zero exponential speed decay, zero wall sticking!)
    const surfPost = sampleTrackSurface(track, x, z, trackIndex, y);
    trackIndex = surfPost.index;
    y = surfPost.y;
    const railRes = resolveGuardrailCollision({
      x,
      z,
      vx,
      vz,
      yaw,
      yawRate,
      steerInput,
      surf: surfPost,
      vehicle,
      track,
      dt: subDt,
      prevContactSide: barrierContactSide,
      prevContactTime: barrierContactTime,
    });
    if (railRes.hit) {
      hitBarrier = true;
      x = railRes.x;
      z = railRes.z;
      vx = railRes.vx;
      vz = railRes.vz;
      yawRate = railRes.yawRate;
      barrierContactSide = railRes.side;
      barrierContactTime = railRes.contactTime;
      barrierNormalVel = Math.max(barrierNormalVel, railRes.normalVel);
      barrierTangentVel = railRes.tangentVel;
      stepBarrierSpeedLoss += railRes.speedLoss;
      stepBarrierImpactSeverity = Math.max(stepBarrierImpactSeverity, railRes.impactSeverity);
      lastBarrierNormalX = railRes.outNormalX;
      lastBarrierNormalZ = railRes.outNormalZ;
    } else {
      barrierContactSide = 0;
      barrierContactTime = 0;
    }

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
    !Number.isFinite(y) ||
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
        vy: 0,
        vz: 0,
        yawRate: 0,
        drifting: false,
        braking: false,
        reversing: false,
        driftFactor: 0,
        slipAngle: 0,
        inGutter: false,
        gutterFactor: 0,
        gutterMode: 'none',
        gutterSide: 0,
        gutterWheelMask: 0,
        gutterSuspensionDrop: 0,
        barrierContactSide: 0,
        barrierContactTime: 0,
        barrierNormalVel: 0,
        barrierTangentVel: 0,
        lastBarrierSpeedLoss: 0,
        lastBarrierImpactSeverity: 0,
        lastBarrierNormalX: 0,
        lastBarrierNormalZ: 0,
      },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: true,
    };
  }

  // Final continuous 3D road surface lookup + open point-to-point route end-cap barriers
  let surfFinal = sampleTrackSurface(track, x, z, trackIndex, y);

  // Open point-to-point route end-cap barriers (staging start wall & finish runoff stop)
  if (!track.isClosed) {
    const startCap = track.samples[1];
    const endCap = track.samples[track.samples.length - 2];
    if (surfFinal.index <= 1) {
      const behind = (x - startCap.x) * startCap.htx + (z - startCap.z) * startCap.htz;
      if (behind < 0) {
        hitBarrier = true;
        x -= startCap.htx * behind;
        z -= startCap.htz * behind;
        const vt = vx * startCap.htx + vz * startCap.htz;
        if (vt < 0) {
          vx -= vt * startCap.htx;
          vz -= vt * startCap.htz;
        }
        surfFinal = sampleTrackSurface(track, x, z, 1, y);
      }
    } else if (surfFinal.index >= track.samples.length - 2) {
      const past = (x - endCap.x) * endCap.htx + (z - endCap.z) * endCap.htz;
      if (past > 0) {
        hitBarrier = true;
        x -= endCap.htx * past;
        z -= endCap.htz * past;
        const vt = vx * endCap.htx + vz * endCap.htz;
        if (vt > 0) {
          vx -= vt * endCap.htx;
          vz -= vt * endCap.htz;
        }
        surfFinal = sampleTrackSurface(track, x, z, track.samples.length - 2, y);
      }
    }
  }

  // Re-constrain elevation smoothly onto authoritative 3D surface
  const finalY = surfFinal.y;
  const vy = dt > 1e-5 ? (finalY - car.y) / dt : 0;

  // Check boost pad
  let hitBoostPad = false;
  const pad = findActiveBoostPad(track, surfFinal.s, surfFinal.lateral);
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

  const finalAngles = computeRoadAlignedAngles(
    finalFx,
    finalFz,
    finalRx,
    finalRz,
    surfFinal.htx,
    surfFinal.htz,
    surfFinal.ty,
    surfFinal.nx,
    surfFinal.nz,
    surfFinal.banking,
  );

  return {
    state: {
      x,
      y: finalY,
      z,
      yaw,
      pitch: finalAngles.pitch,
      roll: finalAngles.roll,
      vx,
      vy,
      vz,
      yawRate,
      slopeGradient: Math.tan(finalAngles.pitch),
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
      slipstream,
      inGutter,
      gutterFactor,
      gutterMode,
      gutterSide,
      gutterWheelMask,
      gutterSuspensionDrop,
      wheelSurfaces,
      barrierContactSide,
      barrierContactTime,
      barrierNormalVel,
      barrierTangentVel,
      lastBarrierSpeedLoss: stepBarrierSpeedLoss,
      lastBarrierImpactSeverity: stepBarrierImpactSeverity,
      lastBarrierNormalX,
      lastBarrierNormalZ,
      trackIndex: surfFinal.index,
    },
    hitBoostPad,
    hitBarrier,
    needsRespawn: false,
  };
}
