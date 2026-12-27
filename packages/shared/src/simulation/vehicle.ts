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

const BRAKE_DECEL = 40;
const REVERSE_MAX_SPEED = 12;
const ROLLING_DRAG = 0.4;
const AIR_DRAG = 0.08;
const NITRO_ACCEL = 16;
const NITRO_SPEED_MULT = 1.25;
const NITRO_CONSUME_RATE = 35;
const NITRO_REGEN_RATE = 6;
const NITRO_DRIFT_REGEN_RATE = 12;
const NITRO_COOLDOWN_S = 0.8;
const BOOST_PAD_DURATION_S = 1.2;
const BOOST_PAD_ACCEL = 20;
const BOOST_PAD_SPEED_MULT = 1.2;
const HARD_CAP_MULT = 1.3;
const BARRIER_RESTITUTION = 0.2;
const BARRIER_SPEED_KEEP = 0.9;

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

  if (throttle > 0) {
    const ratio = Math.max(vF, 0) / Math.max(maxEff, 1);
    vF += vehicle.accel * Math.max(0, 1 - ratio * 0.92) * dt;
  } else if (brake > 0) {
    if (vF > 0.5) {
      vF = Math.max(0, vF - BRAKE_DECEL * dt);
    } else {
      vF = Math.max(-REVERSE_MAX_SPEED, vF - vehicle.accel * 0.6 * dt);
    }
  } else {
    vF *= Math.exp(-ROLLING_DRAG * dt);
  }

  // Slight aerodynamic drag
  vF *= Math.exp(-AIR_DRAG * dt);

  if (handbrake) {
    vF *= Math.exp(-0.6 * dt);
  }

  // Steering: steer > 0 turns LEFT (+yaw), steer < 0 turns RIGHT (-yaw)
  const absVF = Math.abs(vF);
  const lowSpeedScale = clamp(absVF / 8, 0, 1);
  const highSpeedScale = 1 - 0.35 * clamp(absVF / vehicle.maxSpeed, 0, 1);
  const speedFactor = lowSpeedScale * highSpeedScale;
  const dirSign = vF >= -0.05 ? 1 : -1;
  const yawRate =
    steer * vehicle.steerRate * speedFactor * dirSign * (handbrake ? 1.4 : 1.0);
  const yaw = normalizeAngle(car.yaw + yawRate * dt);

  // Lateral grip & drift detection
  const damping = handbrake ? 1.5 : vehicle.grip;
  vL *= Math.exp(-damping * dt);
  const drifting = Math.abs(vL) > 4 && absVF > 15;

  // Nitro regen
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

  // Clamp total speed to maxEff (never exceeding hardCap)
  const speed = Math.hypot(vx, vz);
  if (speed > maxEff && speed > 1e-6) {
    const scale = maxEff / speed;
    vx *= scale;
    vz *= scale;
  }

  let x = car.x + vx * dt;
  let z = car.z + vz * dt;

  // NaN / Infinity safety guard
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vz) ||
    !Number.isFinite(yaw)
  ) {
    return {
      state: { ...car, vx: 0, vz: 0, yawRate: 0, drifting: false },
      hitBoostPad: false,
      hitBarrier: false,
      needsRespawn: true,
    };
  }

  // Track barrier collision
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

    // Remove outward normal velocity component with restitution
    const vn = vx * smp.nx + vz * smp.nz;
    if (vn * sign > 0) {
      vx -= (1 + BARRIER_RESTITUTION) * vn * smp.nx;
      vz -= (1 + BARRIER_RESTITUTION) * vn * smp.nz;
    }
    vx *= BARRIER_SPEED_KEEP;
    vz *= BARRIER_SPEED_KEEP;
  }

  // Check boost pad
  let hitBoostPad = false;
  const pad = findActiveBoostPad(track, nearest.s, nearest.lateral);
  if (pad) {
    if (boostTimer < BOOST_PAD_DURATION_S * 0.5) {
      hitBoostPad = true;
    }
    boostTimer = Math.max(boostTimer, BOOST_PAD_DURATION_S);
  }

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
      trackIndex: nearest.index,
    },
    hitBoostPad,
    hitBarrier,
    needsRespawn: false,
  };
}
