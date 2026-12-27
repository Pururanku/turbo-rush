import { CAR_RADIUS } from '../constants/game';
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

const BRAKE_DECEL = 44;
const REVERSE_MAX_SPEED = 12;
const ROLLING_DRAG = 0.42;
const AIR_DRAG = 0.08;
const NITRO_ACCEL = 15;
const NITRO_SPEED_MULT = 1.22;
const NITRO_CONSUME_RATE = 34;
const NITRO_REGEN_RATE = 6.5;
const NITRO_DRIFT_REGEN_RATE = 14;
const NITRO_COOLDOWN_S = 0.75;
const BOOST_PAD_DURATION_S = 1.1;
const BOOST_PAD_ACCEL = 18;
const BOOST_PAD_SPEED_MULT = 1.18;
const HARD_CAP_MULT = 1.3;
const BARRIER_RESTITUTION = 0.22;
const BARRIER_SPEED_KEEP = 0.88;

function computeGearAndRpm(vF: number, maxSpeed: number): { gear: number; rpm: number } {
  if (vF < -0.5) {
    const revFrac = clamp(Math.abs(vF) / REVERSE_MAX_SPEED, 0, 1);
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
    trackIndex,
  };
}

export function stepCar(
  car: CarState,
  input: InputFrame | null,
  vehicle: VehicleDefinition,
  track: BuiltTrack,
  dt: number,
  frozen: boolean,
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
      },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: false,
    };
  }

  const throttle = input ? input.throttle : 0;
  const brake = input ? input.brake : 0;
  const steer = input ? clamp(input.steer, -1, 1) : 0;
  const handbrake = input ? input.handbrake : false;
  const wantsNitro = input ? input.nitro : false;

  // Forward (sin yaw, cos yaw) and right (-cos yaw, sin yaw)
  let fx = Math.sin(car.yaw);
  let fz = Math.cos(car.yaw);
  let rx = -fz;
  let rz = fx;

  let vF = car.vx * fx + car.vz * fz;
  let vL = car.vx * rx + car.vz * rz;

  let nitro = car.nitro;
  let nitroCooldown = Math.max(0, car.nitroCooldown - dt);
  let boostTimer = Math.max(0, car.boostTimer - dt);
  let maxEff = vehicle.maxSpeed;
  const hardCap = vehicle.maxSpeed * HARD_CAP_MULT;

  const usingNitro = wantsNitro && nitro > 0 && throttle > 0;
  if (usingNitro) {
    maxEff = Math.max(maxEff, vehicle.maxSpeed * NITRO_SPEED_MULT);
    vF += NITRO_ACCEL * dt;
    nitro = Math.max(0, nitro - NITRO_CONSUME_RATE * dt);
    nitroCooldown = NITRO_COOLDOWN_S;
  }

  if (boostTimer > 0) {
    maxEff = Math.min(hardCap, maxEff * BOOST_PAD_SPEED_MULT);
    vF += BOOST_PAD_ACCEL * dt;
  }
  maxEff = Math.min(hardCap, maxEff);

  let braking = false;
  let reversing = false;

  if (throttle > 0) {
    const ratio = Math.max(vF, 0) / Math.max(maxEff, 1);
    vF += vehicle.accel * Math.max(0, 1 - ratio * 0.92) * dt;
  } else if (brake > 0) {
    if (vF > 0.5) {
      braking = true;
      vF = Math.max(0, vF - BRAKE_DECEL * dt);
    } else {
      reversing = true;
      vF = Math.max(-REVERSE_MAX_SPEED, vF - vehicle.accel * 0.6 * dt);
    }
  } else {
    vF *= Math.exp(-ROLLING_DRAG * dt);
  }

  vF *= Math.exp(-AIR_DRAG * dt);

  if (handbrake) {
    braking = true;
    vF *= Math.exp(-0.55 * dt);
  }

  // Progressive touge steering with controlled oversteer & countersteer recovery
  const absVF = Math.abs(vF);
  const lowSpeedScale = clamp(absVF / 7.5, 0, 1);
  const highSpeedScale = 1 - 0.34 * clamp(absVF / vehicle.maxSpeed, 0, 1);
  const speedFactor = lowSpeedScale * highSpeedScale;
  const dirSign = vF >= -0.05 ? 1 : -1;

  // Induce subtle progressive lateral kick on sharp high-speed cornering or handbrake
  const driftBias = handbrake ? 1.38 : 1.0;
  const yawRate = steer * vehicle.steerRate * speedFactor * dirSign * driftBias;
  const yaw = normalizeAngle(car.yaw + yawRate * dt);

  // When turning hard at speed or holding handbrake, allow expressive tail-out slide
  if (absVF > 18 && Math.abs(steer) > 0.55) {
    const slipKick = (handbrake ? 16 : 6.5) * steer * clamp(absVF / vehicle.maxSpeed, 0, 1);
    vL -= slipKick * dt;
  }

  // Countersteering increases recovery traction cleanly
  const isCountersteering = Math.abs(vL) > 2.5 && steer * vL > 0;
  const gripFactor = handbrake ? 1.7 : isCountersteering ? vehicle.grip * 1.2 : vehicle.grip * 0.85;
  vL *= Math.exp(-gripFactor * dt);
  const drifting = Math.abs(vL) > 3.2 && absVF > 14;

  // Turbo boost pressure regen (faster while drifting corners!)
  if (!usingNitro) {
    let regen = 0;
    if (nitroCooldown <= 0) regen += NITRO_REGEN_RATE;
    if (drifting) regen += NITRO_DRIFT_REGEN_RATE;
    nitro = clamp(nitro + regen * dt, 0, vehicle.nitroCapacity);
  }

  // Rebuild world velocity in new heading frame
  fx = Math.sin(yaw);
  fz = Math.cos(yaw);
  rx = -fz;
  rz = fx;
  let vx = fx * vF + rx * vL;
  let vz = fz * vF + rz * vL;

  const speed = Math.hypot(vx, vz);
  if (speed > maxEff && speed > 1e-6) {
    const scale = maxEff / speed;
    vx *= scale;
    vz *= scale;
  }

  let x = car.x + vx * dt;
  let z = car.z + vz * dt;

  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vz) ||
    !Number.isFinite(yaw)
  ) {
    return {
      state: { ...car, vx: 0, vz: 0, yawRate: 0, drifting: false, braking: false, reversing: false },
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
      vx -= (1 + BARRIER_RESTITUTION) * vn * smp.nx;
      vz -= (1 + BARRIER_RESTITUTION) * vn * smp.nz;
    }
    vx *= BARRIER_SPEED_KEEP;
    vz *= BARRIER_SPEED_KEEP;
  }

  let hitBoostPad = false;
  const pad = findActiveBoostPad(track, nearest.s, nearest.lateral);
  if (pad) {
    if (boostTimer < BOOST_PAD_DURATION_S * 0.5) {
      hitBoostPad = true;
    }
    boostTimer = Math.max(boostTimer, BOOST_PAD_DURATION_S);
  }

  const finalVF = vx * fx + vz * fz;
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
      steerInput: steer,
      gear,
      rpm,
      trackIndex: nearest.index,
    },
    hitBoostPad,
    hitBarrier,
    needsRespawn: false,
  };
}
