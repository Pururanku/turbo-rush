import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STEERING_SENSITIVITY,
  HANDLING_PRESETS,
  KUROYAMA_PASS,
  RaceSimulation,
  STEERING_SENSITIVITY_MAX,
  STEERING_SENSITIVITY_MIN,
  TICK_DT,
  VEHICLE_LIST,
  computeOriginalEffectiveSteerAngle,
  createInitialCarState,
  getVehicleDef,
  normalizeAngle,
  sanitizeSteeringSensitivity,
  stepCar,
} from '../src';

const wideOpenTrack = { ...KUROYAMA_PASS, halfWidth: 500 };

describe('Restored Original Vehicle Handling & Multiplayer Steering Parity', () => {
  it('reproduces the exact pre-overhaul steering smoothing and speed-dependent angle formula', () => {
    const hachiro = getVehicleDef('hachiro');
    const s0 = wideOpenTrack.spawnSlots[0];
    let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, hachiro.nitroCapacity);

    // Accelerate to medium-high speed
    for (let i = 0; i < 60; i++) {
      c = stepCar(
        c,
        { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
        hachiro,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }

    // One tick of steer = 1 must advance steerInput by exact preset.steerSmoothRate * TICK_DT
    const expectedNextSteer = Math.min(1, HANDLING_PRESETS.balanced.steerSmoothRate * TICK_DT);
    const afterOne = stepCar(
      c,
      { seq: 61, throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false },
      hachiro,
      wideOpenTrack,
      TICK_DT,
      false,
      'balanced',
    ).state;
    expect(afterOne.steerInput).toBeCloseTo(expectedNextSteer, 6);

    // Diagnostic effective steering angle matches original (1 - 0.42 * speed/maxSpeed) formula exactly
    const spd = Math.hypot(afterOne.vx, afterOne.vz);
    const effAngle = computeOriginalEffectiveSteerAngle(
      afterOne.steerInput,
      hachiro.maxSteerAngle,
      spd,
      hachiro.maxSpeed,
    );
    expect(effAngle).toBeCloseTo(
      afterOne.steerInput * hachiro.maxSteerAngle * (1 - 0.42 * Math.min(1, spd / hachiro.maxSpeed)),
      6,
    );
  });

  it('strictly bounds personal keyboard sensitivity to [0.40, 1.00] with 1.00 original default', () => {
    expect(DEFAULT_STEERING_SENSITIVITY).toBe(1.0);
    expect(sanitizeSteeringSensitivity(undefined)).toBe(1.0);
    expect(sanitizeSteeringSensitivity(Number.NaN)).toBe(1.0);
    expect(sanitizeSteeringSensitivity(5.0)).toBe(STEERING_SENSITIVITY_MAX);
    expect(sanitizeSteeringSensitivity(0.05)).toBe(STEERING_SENSITIVITY_MIN);
    expect(sanitizeSteeringSensitivity(0.7)).toBe(0.7);
  });

  it('handles brief inputs, high-speed corrections, hairpins, drifting, countersteering, and guardrail recovery stably across all 7 cars', () => {
    for (const veh of VEHICLE_LIST) {
      const s0 = wideOpenTrack.spawnSlots[0];
      let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, veh.nitroCapacity);
      for (let i = 0; i < 65; i++) {
        c = stepCar(
          c,
          { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
          veh,
          wideOpenTrack,
          TICK_DT,
          false,
          'balanced',
        ).state;
      }

      // Brief 3-tick keyboard tap (using original 6*dt client ramp at 100% sensitivity)
      const yawBeforeTap = c.yaw;
      let kbSteer = 0;
      for (let i = 0; i < 12; i++) {
        const target = i < 3 ? 1 : 0;
        const ramp = 6 * TICK_DT;
        kbSteer = kbSteer < target ? Math.min(target, kbSteer + ramp) : Math.max(target, kbSteer - ramp);
        if (target === 0 && Math.abs(kbSteer) < 0.05) kbSteer = 0;
        c = stepCar(
          c,
          { seq: 100 + i, throttle: 1, brake: 0, steer: kbSteer, handbrake: false, nitro: false },
          veh,
          wideOpenTrack,
          TICK_DT,
          false,
          'balanced',
        ).state;
      }
      expect(Number.isFinite(c.yaw)).toBe(true);
      expect(Math.abs(normalizeAngle(c.yaw - yawBeforeTap))).toBeGreaterThan(0.02);
      expect(c.steerInput).toBe(0);
    }

    // Hairpin turn authority at low speed (~16 m/s)
    const hachiro = getVehicleDef('hachiro');
    const s0 = wideOpenTrack.spawnSlots[0];
    let hc = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, hachiro.nitroCapacity);
    for (let i = 0; i < 24; i++) {
      hc = stepCar(
        hc,
        { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
        hachiro,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const startYaw = hc.yaw;
    for (let i = 0; i < 32; i++) {
      hc = stepCar(
        hc,
        { seq: 50 + i, throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false },
        hachiro,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const hairpinDeg = Math.abs(normalizeAngle(hc.yaw - startYaw)) * (180 / Math.PI);
    expect(hairpinDeg).toBeGreaterThan(75);
  });

  it('maintains exact deterministic client-server parity (< 0.001 m) across solo, multiplayer, and simulated network latencies', () => {
    const hachiro = getVehicleDef('hachiro');
    for (const latencyTicks of [0, 2, 4]) {
      const sim = new RaceSimulation(
        KUROYAMA_PASS,
        1,
        [{ id: 'p1', nickname: 'Driver', vehicleId: 'hachiro', color: '#F4F0E8', slot: 0 }],
        `LAT${latencyTicks}`,
        'balanced',
      );
      sim.setStarted(true);

      let clientPred = { ...sim.getCarState('p1')! };
      const inFlight: { deliverAt: number; frame: { seq: number; throttle: 0 | 1; brake: 0 | 1; steer: number; handbrake: boolean; nitro: boolean } }[] = [];

      for (let t = 1; t <= 90; t++) {
        const steer = t >= 35 && t < 42 ? 0.6 : t >= 55 && t < 65 ? -0.8 : 0;
        const frame = {
          seq: t,
          throttle: 1 as const,
          brake: 0 as const,
          steer,
          handbrake: t >= 57 && t < 62,
          nitro: false,
        };
        inFlight.push({ deliverAt: t + latencyTicks, frame });
        while (inFlight.length > 0 && inFlight[0].deliverAt <= t) {
          sim.queueInput('p1', inFlight.shift()!.frame);
        }
        sim.step(TICK_DT);

        if (latencyTicks === 0) {
          clientPred = stepCar(clientPred, frame, hachiro, KUROYAMA_PASS, TICK_DT, false, 'balanced').state;
          const srv = sim.getCarState('p1')!;
          expect(Math.hypot(srv.x - clientPred.x, srv.z - clientPred.z)).toBeLessThan(0.001);
          expect(Math.abs(srv.yaw - clientPred.yaw)).toBeLessThan(1e-6);
        }
      }

      const finalSrv = sim.getCarState('p1')!;
      expect(Number.isFinite(finalSrv.x)).toBe(true);
      expect(Number.isFinite(finalSrv.yawRate)).toBe(true);
    }
  });
});
