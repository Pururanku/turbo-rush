import { describe, expect, it } from 'vitest';
import {
  HANDLING_MODES,
  KUROYAMA_PASS,
  TICK_DT,
  createInitialCarState,
  getVehicleDef,
  stepCar,
} from '../src';

const wideOpenTrack = { ...KUROYAMA_PASS, halfWidth: 500 };

function accelerateStraight(vehicleId: 'hachiro' | 'kage' | 'raijin', ticks = 75) {
  const v = getVehicleDef(vehicleId);
  const s0 = KUROYAMA_PASS.spawnSlots[0];
  let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);
  for (let i = 0; i < ticks; i++) {
    c = stepCar(
      c,
      { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
      v,
      wideOpenTrack,
      TICK_DT,
      false,
      'balanced',
    ).state;
  }
  return { c, v };
}

describe('Touge bicycle-model physics & progressive drifting', () => {
  it('retains world-space momentum so velocity does not instantaneously align with heading', () => {
    const { c: start, v } = accelerateStraight('hachiro', 70);
    let c = start;
    // Apply sharp left turn for 0.4s without handbrake
    for (let i = 0; i < 12; i++) {
      c = stepCar(
        c,
        { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const heading = c.yaw;
    const velDir = Math.atan2(c.vx, c.vz);
    const angleDiff = Math.abs(Math.atan2(Math.sin(heading - velDir), Math.cos(heading - velDir)));
    expect(angleDiff).toBeGreaterThan(0.06); // Meaningful physical lag between heading & momentum
    expect(Math.abs(c.slipAngle)).toBeGreaterThan(0.06);
  });

  it('reduces rear traction on handbrake, develops sideways velocity, and recovers progressively (no snap-back)', () => {
    const { c: start, v } = accelerateStraight('hachiro', 75);
    let c = start;
    let minRearGrip = 1;
    let maxLatSpeed = 0;
    let everDrifted = false;

    // Initiate handbrake drift for 0.35s + hold corner for 0.35s
    for (let i = 0; i < 21; i++) {
      c = stepCar(
        c,
        { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: i < 11, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
      const rx = -Math.cos(c.yaw);
      const rz = Math.sin(c.yaw);
      const vL = Math.abs(c.vx * rx + c.vz * rz);
      if (c.rearGrip < minRearGrip) minRearGrip = c.rearGrip;
      if (vL > maxLatSpeed) maxLatSpeed = vL;
      if (c.drifting) everDrifted = true;
    }

    expect(minRearGrip).toBeLessThan(0.55);
    expect(maxLatSpeed).toBeGreaterThan(8.0);
    expect(everDrifted).toBe(true);
    // Speed preserved meaningfully (handbrake does not stop car dead)
    expect(Math.hypot(c.vx, c.vz)).toBeGreaterThan(15);

    // Release handbrake & steer: rear grip must recover PROGRESSIVELY (not snap to 1.0 in 0.25s)
    const gripAtRelease = c.rearGrip;
    for (let i = 0; i < 8; i++) {
      c = stepCar(
        c,
        { seq: 200 + i, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    expect(c.rearGrip).toBeGreaterThan(gripAtRelease);
    expect(c.rearGrip).toBeLessThan(0.95);

    // After 2.5s of coasting straight, traction smoothly recovers near full grip
    for (let i = 0; i < 75; i++) {
      c = stepCar(
        c,
        { seq: 300 + i, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    expect(c.rearGrip).toBeGreaterThan(0.92);
    expect(c.drifting).toBe(false);
  });

  it('allows countersteering to measurably reduce drift slip angle compared to holding turn', () => {
    const { c: start, v } = accelerateStraight('hachiro', 75);
    let driftState = start;
    for (let i = 0; i < 18; i++) {
      driftState = stepCar(
        driftState,
        { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: i < 10, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }

    let held = { ...driftState };
    let counter = { ...driftState };
    for (let i = 0; i < 15; i++) {
      held = stepCar(
        held,
        { seq: 200 + i, throttle: 1, brake: 0, steer: 0.6, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
      counter = stepCar(
        counter,
        { seq: 200 + i, throttle: 1, brake: 0, steer: -0.8, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }

    expect(Math.abs(counter.slipAngle)).toBeLessThan(Math.abs(held.slipAngle) - 0.08);
  });

  it('produces distinct handling personalities (Kage > Hachiro > Raijin in drift slip)', () => {
    const peakSlip: Record<string, number> = {};
    for (const id of ['hachiro', 'kage', 'raijin'] as const) {
      const { c: start, v } = accelerateStraight(id, 75);
      let c = start;
      let maxSlip = 0;
      for (let i = 0; i < 20; i++) {
        c = stepCar(
          c,
          { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: i < 10, nitro: false },
          v,
          wideOpenTrack,
          TICK_DT,
          false,
          'balanced',
        ).state;
        maxSlip = Math.max(maxSlip, Math.abs(c.slipAngle));
      }
      peakSlip[id] = maxSlip;
    }

    expect(peakSlip.kage).toBeGreaterThan(peakSlip.hachiro);
    expect(peakSlip.hachiro).toBeGreaterThan(peakSlip.raijin);
  });

  it('does not drift or move unintentionally when stationary with handbrake/steer held', () => {
    const v = getVehicleDef('kage');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);

    for (let i = 0; i < 30; i++) {
      c = stepCar(
        c,
        { seq: i, throttle: 0, brake: 0, steer: 1, handbrake: true, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'expert',
      ).state;
    }
    expect(Math.hypot(c.vx, c.vz)).toBeLessThan(0.01);
    expect(c.drifting).toBe(false);
    expect(Math.hypot(c.x - s0.x, c.z - s0.z)).toBeLessThan(0.01);
  });

  it('handles reverse driving cleanly without instability or NaN', () => {
    const v = getVehicleDef('hachiro');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);
    for (let i = 0; i < 60; i++) {
      c = stepCar(
        c,
        { seq: i, throttle: 0, brake: 1, steer: 0.4, handbrake: false, nitro: false },
        v,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const fx = Math.sin(c.yaw);
    const fz = Math.cos(c.yaw);
    const vF = c.vx * fx + c.vz * fz;
    expect(vF).toBeLessThan(-4);
    expect(vF).toBeGreaterThan(-13);
    expect(c.reversing).toBe(true);
    expect(c.gear).toBe(0);
    expect(Number.isFinite(c.x)).toBe(true);
  });

  it('remains consistent between 30 Hz and 60 Hz step rates during a drift', () => {
    const v = getVehicleDef('hachiro');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    let c30 = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);
    let c60 = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);

    for (let t = 0; t < 90; t++) {
      const inp = {
        seq: t,
        throttle: 1 as const,
        brake: 0 as const,
        steer: t >= 60 ? 1 : 0,
        handbrake: t >= 60 && t < 70,
        nitro: false,
      };
      c30 = stepCar(c30, inp, v, wideOpenTrack, 1 / 30, false, 'balanced').state;
      c60 = stepCar(c60, inp, v, wideOpenTrack, 1 / 60, false, 'balanced').state;
      c60 = stepCar(c60, inp, v, wideOpenTrack, 1 / 60, false, 'balanced').state;
    }

    expect(Math.hypot(c30.x - c60.x, c30.z - c60.z)).toBeLessThan(3.0);
    expect(Math.abs(c30.slipAngle - c60.slipAngle)).toBeLessThan(0.15);
  });

  it('differentiates assisted, balanced, and expert handling modes stably', () => {
    const slips: Record<string, number> = {};
    for (const mode of HANDLING_MODES) {
      const { c: start, v } = accelerateStraight('kage', 75);
      let c = start;
      let maxSlip = 0;
      for (let i = 0; i < 24; i++) {
        c = stepCar(
          c,
          { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: i < 10, nitro: false },
          v,
          wideOpenTrack,
          TICK_DT,
          false,
          mode,
        ).state;
        maxSlip = Math.max(maxSlip, Math.abs(c.slipAngle));
      }
      slips[mode] = maxSlip;
    }
    expect(slips.expert).toBeGreaterThan(slips.balanced);
    expect(slips.balanced).toBeGreaterThan(slips.assisted);
  });

  it('survives aggressive left-right drift transition fuzzing on Kuroyama Pass', () => {
    const v = getVehicleDef('kage');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity);
    for (let i = 0; i < 6000; i++) {
      const phase = Math.floor(i / 25) % 4;
      const steer = phase === 0 ? 1 : phase === 1 ? -1 : phase === 2 ? 0.8 : -0.8;
      const handbrake = i % 25 < 8;
      c = stepCar(
        c,
        {
          seq: i,
          throttle: i % 40 < 34 ? 1 : 0,
          brake: i % 40 >= 34 ? 1 : 0,
          steer,
          handbrake,
          nitro: i % 50 < 10,
        },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'expert',
      ).state;
      expect(Number.isFinite(c.x)).toBe(true);
      expect(Number.isFinite(c.z)).toBe(true);
      expect(Number.isFinite(c.yawRate)).toBe(true);
      expect(Math.hypot(c.vx, c.vz)).toBeLessThanOrEqual(v.maxSpeed * 1.3 + 0.01);
    }
  });
});
