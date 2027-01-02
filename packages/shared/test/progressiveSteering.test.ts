import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STEERING_SETTINGS,
  KUROYAMA_PASS,
  KUROYAMA_PEAK_DOWNHILL,
  KUROYAMA_PEAK_UPHILL,
  RaceSimulation,
  STEERING_LIMITS,
  STEERING_PRESETS,
  TICK_DT,
  VEHICLE_LIST,
  computeEffectiveSteerAngle,
  createInitialCarState,
  getSteeringPreset,
  getVehicleDef,
  normalizeAngle,
  sanitizeSteeringSettings,
  stepCar,
  stepProgressiveSteering,
  type CarState,
  type SteeringSettings,
} from '../src';

const wideOpenTrack = { ...KUROYAMA_PASS, halfWidth: 500 };

function accelerateToSpeed(
  vehicleId: 'hachiro' | 'kage' | 'raijin' | 'kitsune' | 'hayate' | 'shiden' | 'enso',
  ticks: number,
  track = wideOpenTrack,
): { car: CarState; vehicle: ReturnType<typeof getVehicleDef> } {
  const vehicle = getVehicleDef(vehicleId);
  const s0 = track.spawnSlots[0];
  let car = createInitialCarState(
    s0.x,
    s0.z,
    s0.yaw,
    s0.trackIndex,
    vehicle.nitroCapacity,
    s0.y,
    s0.pitch,
  );
  for (let i = 0; i < ticks; i++) {
    car = stepCar(
      car,
      { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
      vehicle,
      track,
      TICK_DT,
      false,
      'balanced',
    ).state;
  }
  return { car, vehicle };
}

/** Simulates the legacy instantaneous-ramp linear high-speed steering behavior for before/after telemetry */
function measureLegacyBriefTap(startCar: CarState, vehicle: ReturnType<typeof getVehicleDef>, tapTicks: number) {
  let steer = 0;
  let yaw = startCar.yaw;
  let yawRate = startCar.yawRate;
  let vx = startCar.vx;
  let vz = startCar.vz;
  let peakYawRate = 0;
  let peakDeltaRad = 0;

  for (let t = 0; t < tapTicks + 12; t++) {
    const target = t < tapTicks ? 1 : 0;
    const step = 6.5 * TICK_DT;
    steer = steer < target ? Math.min(target, steer + step) : Math.max(target, steer - step);
    const speed = Math.hypot(vx, vz);
    const legacyScale = 1 - 0.42 * Math.min(1, speed / vehicle.maxSpeed);
    const delta = steer * vehicle.maxSteerAngle * legacyScale;
    peakDeltaRad = Math.max(peakDeltaRad, Math.abs(delta));
    // Approximate bicycle yaw torque for apples-to-apples comparison
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const vF = Math.max(2.5, vx * fx + vz * fz);
    const vL = vx * rx + vz * rz;
    const alphaF = Math.atan2(vL - yawRate * 1.32, vF) + delta;
    const alphaR = Math.atan2(vL + yawRate * 1.32, vF);
    const FyF = -(2 / Math.PI) * 26 * vehicle.frontGrip * Math.atan(6.4 * alphaF);
    const FyR = -(2 / Math.PI) * 26 * vehicle.rearGrip * Math.atan(5.8 * alphaR);
    const yawTorque = (-FyF * 1.32 + FyR * 1.32) * 0.38 - yawRate * 2.35;
    yawRate += (yawTorque / vehicle.angularInertia) * TICK_DT;
    yaw = normalizeAngle(yaw + yawRate * TICK_DT);
    const latA = (FyF + FyR) / (0.72 + 0.28 * vehicle.mass);
    vx += rx * latA * TICK_DT;
    vz += rz * latA * TICK_DT;
    peakYawRate = Math.max(peakYawRate, Math.abs(yawRate));
  }

  const headingDeltaDeg = Math.abs(normalizeAngle(yaw - startCar.yaw)) * (180 / Math.PI);
  return {
    peakDeltaDeg: Number(((peakDeltaRad * 180) / Math.PI).toFixed(2)),
    peakYawRateRadS: Number(peakYawRate.toFixed(3)),
    headingDeltaDeg: Number(headingDeltaDeg.toFixed(2)),
  };
}

function measureNewTap(
  startCar: CarState,
  vehicle: ReturnType<typeof getVehicleDef>,
  tapTicks: number,
  steering: SteeringSettings,
  dir: 1 | -1 = 1,
) {
  let c = { ...startCar };
  let peakYawRate = 0;
  let peakDeltaRad = 0;
  let peakSteerInput = 0;

  for (let t = 0; t < tapTicks + 12; t++) {
    c = stepCar(
      c,
      { seq: 200 + t, throttle: 1, brake: 0, steer: t < tapTicks ? dir : 0, handbrake: false, nitro: false },
      vehicle,
      wideOpenTrack,
      TICK_DT,
      false,
      'balanced',
      { steering },
    ).state;
    const speed = Math.hypot(c.vx, c.vz);
    const eff = computeEffectiveSteerAngle(
      c.steerInput,
      vehicle.maxSteerAngle,
      speed / vehicle.maxSpeed,
      Math.abs(c.slipAngle),
      c.rearGrip,
      false,
      false,
      steering,
    );
    peakDeltaRad = Math.max(peakDeltaRad, Math.abs(eff.baseSteerAngle));
    peakYawRate = Math.max(peakYawRate, Math.abs(c.yawRate));
    peakSteerInput = Math.max(peakSteerInput, Math.abs(c.steerInput));
  }

  const headingDeltaDeg = Math.abs(normalizeAngle(c.yaw - startCar.yaw)) * (180 / Math.PI);
  const lateralShiftM = Math.abs(
    (c.x - startCar.x) * -Math.cos(startCar.yaw) + (c.z - startCar.z) * Math.sin(startCar.yaw),
  );
  return {
    peakSteerInput: Number(peakSteerInput.toFixed(3)),
    peakDeltaDeg: Number(((peakDeltaRad * 180) / Math.PI).toFixed(2)),
    peakYawRateRadS: Number(peakYawRate.toFixed(3)),
    headingDeltaDeg: Number(headingDeltaDeg.toFixed(2)),
    lateralShiftM: Number(lateralShiftM.toFixed(2)),
    endSteerInput: Number(c.steerInput.toFixed(3)),
  };
}

describe('Progressive Keyboard Steering & Speed/Drift-Aware Handling', () => {
  it('makes brief high-speed A/D taps small, symmetric, and far calmer than legacy steering (logs before/after telemetry)', () => {
    const { car: start, vehicle } = accelerateToSpeed('hachiro', 120); // ~48 m/s (173 km/h)
    const speedKmh = Math.round(Math.hypot(start.vx, start.vz) * 3.6);

    const legacy100ms = measureLegacyBriefTap(start, vehicle, 3);
    const smooth100ms = measureNewTap(start, vehicle, 3, getSteeringPreset('smooth'), 1);
    const balancedLeft100ms = measureNewTap(start, vehicle, 3, getSteeringPreset('balanced'), 1);
    const balancedRight100ms = measureNewTap(start, vehicle, 3, getSteeringPreset('balanced'), -1);
    const responsive100ms = measureNewTap(start, vehicle, 3, getSteeringPreset('responsive'), 1);

    console.log('[telemetry:steering-brief-tap-100ms]', {
      speedKmh,
      legacy100ms,
      smooth100ms,
      balancedLeft100ms,
      responsive100ms,
    });

    // Dramatic reduction in peak wheel angle, yaw jerk, and unintentional heading snap vs legacy
    expect(balancedLeft100ms.peakDeltaDeg).toBeLessThan(legacy100ms.peakDeltaDeg * 0.45);
    expect(balancedLeft100ms.headingDeltaDeg).toBeLessThan(legacy100ms.headingDeltaDeg * 0.55);
    expect(balancedLeft100ms.headingDeltaDeg).toBeLessThan(6.5);
    expect(balancedLeft100ms.headingDeltaDeg).toBeGreaterThan(0.5);

    // Preset ordering: Smooth < Balanced < Responsive
    expect(smooth100ms.headingDeltaDeg).toBeLessThan(balancedLeft100ms.headingDeltaDeg);
    expect(balancedLeft100ms.headingDeltaDeg).toBeLessThan(responsive100ms.headingDeltaDeg);

    // Exact left/right symmetry & clean return to neutral after key release
    expect(Math.abs(balancedLeft100ms.headingDeltaDeg - balancedRight100ms.headingDeltaDeg)).toBeLessThan(0.05);
    expect(balancedLeft100ms.endSteerInput).toBe(0);
  });

  it('progressively ramps sustained steering input while smoothly returning to neutral on release', () => {
    const s = getSteeringPreset('balanced');
    let cur = 0;
    const samples: number[] = [];
    for (let i = 0; i < 18; i++) {
      cur = stepProgressiveSteering(cur, 1, 0.4, 0, 0, TICK_DT, s);
      samples.push(cur);
    }
    // Strictly increasing progressive ramp toward 1.0 (not instantaneous jump to 1.0 on tick 1)
    expect(samples[0]).toBeLessThan(0.2);
    expect(samples[2]).toBeLessThan(0.45);
    expect(samples[samples.length - 1]).toBe(1);
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
    }

    // Releasing returns smoothly back to neutral faster than slow engagement
    let ret = cur;
    let ticksToZero = 0;
    while (ret > 0 && ticksToZero < 20) {
      ret = stepProgressiveSteering(ret, 0, 0.4, 0, 0, TICK_DT, s);
      ticksToZero += 1;
    }
    expect(ret).toBe(0);
    expect(ticksToZero).toBeGreaterThanOrEqual(4);
    expect(ticksToZero).toBeLessThanOrEqual(10);

    // Direction-change reversal (left -> right) crosses neutral crisply
    const revStep = stepProgressiveSteering(0.6, -1, 0.5, 0, 0, TICK_DT, s);
    const engStep = stepProgressiveSteering(0.0, 1, 0.5, 0, 0, TICK_DT, s);
    expect(0.6 - revStep).toBeGreaterThan(engStep * 1.5);
  });

  it('applies a smooth continuous speed-dependent steering curve without abrupt transitions', () => {
    const s = getSteeringPreset('balanced');
    const maxAngle = 0.52;
    const scales: number[] = [];
    for (let speedFrac = 0; speedFrac <= 1.001; speedFrac += 0.05) {
      const { speedSteerScale } = computeEffectiveSteerAngle(
        1.0,
        maxAngle,
        speedFrac,
        0,
        1.0,
        false,
        false,
        s,
      );
      scales.push(speedSteerScale);
    }

    // Monotonically non-increasing with speed & smooth step-to-step changes (no sudden cliff!)
    for (let i = 1; i < scales.length; i++) {
      expect(scales[i]).toBeLessThanOrEqual(scales[i - 1] + 1e-6);
      expect(Math.abs(scales[i] - scales[i - 1])).toBeLessThan(0.08);
    }

    // Low speed keeps full hairpin maneuverability; top speed strongly stabilizes straight driving
    expect(scales[0]).toBeGreaterThan(0.98);
    expect(scales[scales.length - 1]).toBeLessThan(0.5);
    expect(scales[scales.length - 1]).toBeGreaterThan(0.32);
  });

  it('preserves drift initiation, responsive countersteering, and low-speed hairpin turn authority', () => {
    // 1. Low-speed hairpin turn (~16 m/s): sustained left turn rotates car decisively through a hairpin
    const { car: hairpinStart, vehicle } = accelerateToSpeed('hachiro', 24);
    let hc = { ...hairpinStart };
    for (let i = 0; i < 36; i++) {
      hc = stepCar(
        hc,
        { seq: 50 + i, throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false },
        vehicle,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const hairpinTurnDeg = Math.abs(normalizeAngle(hc.yaw - hairpinStart.yaw)) * (180 / Math.PI);
    expect(hairpinTurnDeg).toBeGreaterThan(70);

    // 2. High-speed drift + countersteer: countersteering expands authority & cuts slip sharply
    const { car: driftBase } = accelerateToSpeed('kage', 85);
    const kage = getVehicleDef('kage');
    let dc = { ...driftBase };
    for (let i = 0; i < 18; i++) {
      dc = stepCar(
        dc,
        { seq: 100 + i, throttle: 1, brake: 0, steer: 1, handbrake: i < 10, nitro: false },
        kage,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    expect(dc.drifting).toBe(true);
    expect(Math.abs(dc.slipAngle)).toBeGreaterThan(0.22);

    // Verify countersteer expands effective steering authority even at high speed
    const counterEff = computeEffectiveSteerAngle(
      -0.8,
      kage.maxSteerAngle,
      0.85,
      Math.abs(dc.slipAngle),
      dc.rearGrip,
      false,
      true,
      getSteeringPreset('smooth'),
    );
    const cleanStraightEff = computeEffectiveSteerAngle(
      -0.8,
      kage.maxSteerAngle,
      0.85,
      0,
      1.0,
      false,
      false,
      getSteeringPreset('smooth'),
    );
    expect(Math.abs(counterEff.baseSteerAngle)).toBeGreaterThan(
      Math.abs(cleanStraightEff.baseSteerAngle) * 1.45,
    );

    // Countersteer vs holding turn reduces slip decisively even on Smooth preset
    let held = { ...dc };
    let caught = { ...dc };
    const smoothCfg = getSteeringPreset('smooth');
    for (let i = 0; i < 14; i++) {
      held = stepCar(
        held,
        { seq: 200 + i, throttle: 1, brake: 0, steer: 0.7, handbrake: false, nitro: false },
        kage,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
        { steering: smoothCfg },
      ).state;
      caught = stepCar(
        caught,
        { seq: 200 + i, throttle: 1, brake: 0, steer: -1, handbrake: false, nitro: false },
        kage,
        wideOpenTrack,
        TICK_DT,
        false,
        'balanced',
        { steering: smoothCfg },
      ).state;
    }
    expect(Math.abs(caught.slipAngle)).toBeLessThan(Math.abs(held.slipAngle) - 0.1);
  });

  it('handles repeated left-right slalom, uphill/downhill slopes, and guardrail recovery cleanly across all 7 vehicles', () => {
    for (const veh of VEHICLE_LIST) {
      // Slalom & downhill stability
      const { car: downStart } = accelerateToSpeed(veh.id, 60, KUROYAMA_PEAK_DOWNHILL);
      let c = { ...downStart };
      for (let i = 0; i < 60; i++) {
        // Rapid repeated corrections: L, neutral, R, neutral
        const phase = i % 12;
        const steer = phase < 3 ? 1 : phase >= 6 && phase < 9 ? -1 : 0;
        c = stepCar(
          c,
          { seq: 100 + i, throttle: 1, brake: 0, steer, handbrake: false, nitro: false },
          veh,
          KUROYAMA_PEAK_DOWNHILL,
          TICK_DT,
          false,
          'balanced',
        ).state;
        expect(Number.isFinite(c.x)).toBe(true);
        expect(Number.isFinite(c.yawRate)).toBe(true);
        expect(Math.abs(c.yawRate)).toBeLessThanOrEqual(3.41);
      }

      // Uphill brief tap stays controlled
      const { car: upStart } = accelerateToSpeed(veh.id, 60, KUROYAMA_PEAK_UPHILL);
      const upAfter = stepCar(
        upStart,
        { seq: 300, throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false },
        veh,
        KUROYAMA_PEAK_UPHILL,
        TICK_DT,
        false,
        'balanced',
      ).state;
      expect(Math.abs(upAfter.steerInput)).toBeLessThan(0.2);
    }

    // Guardrail contact recovery: steering away detaches smoothly without oversteer snap
    const veh = getVehicleDef('raijin');
    const smp = KUROYAMA_PASS.samples[18];
    const yaw = Math.atan2(smp.htx, smp.htz);
    let c = createInitialCarState(
      smp.x + smp.nx * (KUROYAMA_PASS.barrierOffset - 1.15),
      smp.z + smp.nz * (KUROYAMA_PASS.barrierOffset - 1.15),
      yaw - 0.12,
      18,
      veh.nitroCapacity,
      smp.y,
      smp.pitch,
    );
    c.vx = Math.sin(c.yaw) * 32;
    c.vz = Math.cos(c.yaw) * 32;
    // Brush guardrail for 3 ticks, then steer left away from right barrier
    for (let i = 0; i < 15; i++) {
      c = stepCar(
        c,
        { seq: i, throttle: 1, brake: 0, steer: i < 3 ? -0.4 : 0.8, handbrake: false, nitro: false },
        veh,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    expect(c.barrierContactSide).toBe(0);
    expect(Math.hypot(c.vx, c.vz)).toBeGreaterThan(22);
    expect(Math.abs(c.slipAngle)).toBeLessThan(0.35);
  });

  it('strictly clamps tampered steering payloads within competitive bounds and preserves client-server prediction parity under latency', () => {
    const tampered = sanitizeSteeringSettings({
      preset: 'responsive',
      sensitivity: 999,
      responseSpeed: 500,
      returnSpeed: -10,
      highSpeedAssist: -50,
    });
    expect(tampered.sensitivity).toBe(STEERING_LIMITS.sensitivity.max);
    expect(tampered.responseSpeed).toBe(STEERING_LIMITS.responseSpeed.max);
    expect(tampered.returnSpeed).toBe(STEERING_LIMITS.returnSpeed.min);
    expect(tampered.highSpeedAssist).toBe(STEERING_LIMITS.highSpeedAssist.min);
    expect(tampered.preset).toBe('custom');

    // Even at extreme tampered settings, full-lock angle NEVER exceeds vehicle.maxSteerAngle
    const veh = getVehicleDef('hachiro');
    const maxEff = computeEffectiveSteerAngle(
      1,
      veh.maxSteerAngle,
      0,
      0,
      1,
      false,
      false,
      tampered,
    );
    expect(Math.abs(maxEff.baseSteerAngle)).toBeLessThanOrEqual(veh.maxSteerAngle + 1e-9);

    // Exact deterministic parity (< 0.001 m) between RaceSimulation and client stepCar for every preset
    for (const presetId of ['smooth', 'balanced', 'responsive'] as const) {
      const cfg = getSteeringPreset(presetId);
      const sim = new RaceSimulation(
        KUROYAMA_PASS,
        1,
        [{ id: 'p1', nickname: 'Driver', vehicleId: 'kage', color: '#0754A6', slot: 0, steering: cfg }],
        'PARITY',
        'balanced',
      );
      sim.setStarted(true);
      let clientState = { ...sim.getCarState('p1')! };
      const kage = getVehicleDef('kage');

      for (let t = 1; t <= 90; t++) {
        const steer = t >= 40 && t < 44 ? 1 : t >= 55 && t < 68 ? -1 : 0;
        const frame = {
          seq: t,
          throttle: 1 as const,
          brake: 0 as const,
          steer,
          handbrake: t >= 58 && t < 64,
          nitro: false,
        };
        sim.queueInput('p1', frame);
        sim.step(TICK_DT);
        clientState = stepCar(
          clientState,
          frame,
          kage,
          KUROYAMA_PASS,
          TICK_DT,
          false,
          'balanced',
          { steering: cfg },
        ).state;
      }

      const srv = sim.getCarState('p1')!;
      expect(Math.hypot(srv.x - clientState.x, srv.z - clientState.z)).toBeLessThan(0.001);
      expect(Math.abs(srv.steerInput - clientState.steerInput)).toBeLessThan(1e-6);
    }

    // Multiplayer latency jitter test: 150ms packet stall right after a brief tap must NOT lock steer at 1.0
    const simLat = new RaceSimulation(
      KUROYAMA_PASS,
      1,
      [
        {
          id: 'p1',
          nickname: 'LagTest',
          vehicleId: 'hachiro',
          color: '#0754A6',
          slot: 0,
          steering: DEFAULT_STEERING_SETTINGS,
        },
      ],
      'LAT',
      'balanced',
    );
    simLat.setStarted(true);
    for (let t = 1; t <= 75; t++) {
      simLat.queueInput('p1', {
        seq: t,
        throttle: 1,
        brake: 0,
        steer: 0,
        handbrake: false,
        nitro: false,
      });
      simLat.step(TICK_DT);
    }
    // Tap left for 2 ticks, then simulate 6 ticks (200 ms) of network packet stall
    for (let t = 76; t <= 77; t++) {
      simLat.queueInput('p1', {
        seq: t,
        throttle: 1,
        brake: 0,
        steer: 1,
        handbrake: false,
        nitro: false,
      });
      simLat.step(TICK_DT);
    }
    for (let s = 0; s < 6; s++) {
      simLat.step(TICK_DT);
    }
    const postStall = simLat.getCarState('p1')!;
    // Because stale steering tapers after 66 ms, steerInput stays bounded well below full lock
    expect(Math.abs(postStall.steerInput)).toBeLessThan(0.55);
    expect(STEERING_PRESETS.balanced.preset).toBe('balanced');
  });
});
