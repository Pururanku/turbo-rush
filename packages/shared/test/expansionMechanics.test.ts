import { describe, expect, it } from 'vitest';
import {
  ALL_BUILT_TRACKS,
  KUROYAMA_PASS,
  KUROYAMA_PEAK_DOWNHILL,
  KUROYAMA_PEAK_UPHILL,
  RaceSimulation,
  TICK_DT,
  VEHICLE_LIST,
  computeAutopilotInput,
  computeSlipstreamTarget,
  createInitialCarState,
  findActiveGutterZone,
  getVehicleDef,
  stepCar,
} from '../src';

describe('Expansion Mechanics: 7-Car Roster, Slipstream, Gutter Cornering, Weather & Collision Modes', () => {
  it('registers all 7 balanced vehicles and benchmarks them across circuit & wet/uphill conditions', () => {
    expect(VEHICLE_LIST.map((v) => v.id)).toEqual([
      'hachiro',
      'kage',
      'raijin',
      'kitsune',
      'hayate',
      'shiden',
      'enso',
    ]);

    const circuitTimes: Record<string, number> = {};
    for (const v of VEHICLE_LIST) {
      const sim = new RaceSimulation(
        KUROYAMA_PASS,
        1,
        [{ id: v.id, nickname: v.name, vehicleId: v.id, color: '#F4F0E8', slot: 0 }],
        'BENCH',
        'balanced',
      );
      sim.setStarted(true);
      for (let t = 1; t <= 30 * 90; t++) {
        const car = sim.getCarState(v.id)!;
        sim.queueInput(v.id, computeAutopilotInput(car, KUROYAMA_PASS, t, 0));
        sim.step(TICK_DT);
        if (sim.getProgress(v.id)?.finished) break;
      }
      const prog = sim.getProgress(v.id)!;
      expect(prog.finished).toBe(true);
      circuitTimes[v.id] = prog.finishTimeMs!;
    }

    const vals = Object.values(circuitTimes);
    const minT = Math.min(...vals);
    const maxT = Math.max(...vals);
    const spreadPct = ((maxT - minT) / minT) * 100;
    console.log('[7-car-benchmark:kuroyama-pass-1lap]', circuitTimes, `spread=${spreadPct.toFixed(2)}%`);
    expect(spreadPct).toBeLessThan(8.5);
  });

  it('activates aerodynamic slipstream only for aligned same-direction leaders at matching elevation (never stacks or ghosts)', () => {
    const v = getVehicleDef('hachiro');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    const fx = Math.sin(s0.yaw);
    const fz = Math.cos(s0.yaw);

    const trailer = {
      ...createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity, s0.y, 0),
      vx: fx * 38,
      vz: fz * 38,
    };
    const leader = {
      ...createInitialCarState(
        s0.x + fx * 15,
        s0.z + fz * 15,
        s0.yaw,
        s0.trackIndex,
        v.nitroCapacity,
        s0.y,
        0,
      ),
      vx: fx * 38,
      vz: fz * 38,
    };

    // Valid drafting behind single leader
    const draft1 = computeSlipstreamTarget(
      't',
      trailer,
      [{ id: 'l1', state: leader, eligibleLeader: true }],
      'full',
    );
    expect(draft1).toBeGreaterThan(0.5);

    // Does NOT stack infinitely with multiple leaders ahead
    const leader2 = {
      ...leader,
      x: s0.x + fx * 22,
      z: s0.z + fz * 22,
    };
    const draft2 = computeSlipstreamTarget(
      't',
      trailer,
      [
        { id: 'l1', state: leader, eligibleLeader: true },
        { id: 'l2', state: leader2, eligibleLeader: true },
      ],
      'full',
    );
    expect(draft2).toBeLessThanOrEqual(1.0);
    expect(draft2).toBeCloseTo(draft1, 3);

    // Rejects ghost mode, opposite direction, vertical switchback separation, lateral offset, disconnected leader
    expect(
      computeSlipstreamTarget('t', trailer, [{ id: 'l1', state: leader, eligibleLeader: true }], 'ghost'),
    ).toBe(0);
    expect(
      computeSlipstreamTarget(
        't',
        trailer,
        [{ id: 'l1', state: { ...leader, yaw: s0.yaw + Math.PI }, eligibleLeader: true }],
        'full',
      ),
    ).toBe(0);
    expect(
      computeSlipstreamTarget(
        't',
        trailer,
        [{ id: 'l1', state: { ...leader, y: s0.y + 12 }, eligibleLeader: true }],
        'full',
      ),
    ).toBe(0);
    expect(
      computeSlipstreamTarget(
        't',
        trailer,
        [{ id: 'l1', state: leader, eligibleLeader: false }],
        'full',
      ),
    ).toBe(0);

    // Verify slipstream produces genuine aerodynamic acceleration advantage on straight
    const wide = { ...KUROYAMA_PASS, halfWidth: 200 };
    let soloCar = { ...trailer };
    let draftCar = { ...trailer };
    for (let t = 0; t < 60; t++) {
      const inp = { seq: t, throttle: 1 as const, brake: 0 as const, steer: 0, handbrake: false, nitro: false };
      soloCar = stepCar(soloCar, inp, v, wide, TICK_DT, false, 'balanced', { slipstreamTarget: 0 }).state;
      draftCar = stepCar(draftCar, inp, v, wide, TICK_DT, false, 'balanced', { slipstreamTarget: 0.9 }).state;
    }
    expect(Math.hypot(draftCar.vx, draftCar.vz)).toBeGreaterThan(Math.hypot(soloCar.vx, soloCar.vz) + 1.0);
    expect(draftCar.slipstream).toBeGreaterThan(0.75);
  });

  it('activates gutter cornering ONLY inside designated hairpin gutter zones with bounded stability and drag', () => {
    for (const track of Object.values(ALL_BUILT_TRACKS)) {
      expect(track.gutterZones.length).toBeGreaterThan(0);
    }

    const gz = KUROYAMA_PASS.gutterZones[0];
    const midIdx = Math.floor((gz.startSampleIndex + gz.endSampleIndex) / 2);
    const smp = KUROYAMA_PASS.samples[midIdx];
    const gutterWheelLat = (gz.lateralMin + gz.lateralMax) / 2;

    // Straightaway edge outside gutter zones NEVER activates
    expect(findActiveGutterZone(KUROYAMA_PASS, 2, gutterWheelLat)).toBeNull();
    // Inside designated hairpin gutter activates cleanly for wheel contact patch
    expect(findActiveGutterZone(KUROYAMA_PASS, midIdx, gutterWheelLat)?.id).toBe(gz.id);

    const v = getVehicleDef('hachiro');
    // Position car center inward by trackHalfX so the INSIDE wheels drop cleanly into the gutter trough
    const carCenterLat = gz.side * ((gz.innerEdge + gz.outerEdge) / 2 - v.dimensions.trackHalfX);
    const yaw = Math.atan2(smp.htx, smp.htz);
    let c = {
      ...createInitialCarState(
        smp.x + smp.nx * carCenterLat,
        smp.z + smp.nz * carCenterLat,
        yaw,
        midIdx,
        v.nitroCapacity,
        smp.y,
        smp.pitch,
      ),
      vx: smp.htx * 26,
      vz: smp.htz * 26,
    };

    let everHooked = false;
    let maxGutterFactor = 0;
    for (let t = 0; t < 18; t++) {
      c = stepCar(
        c,
        { seq: t, throttle: 1, brake: 0, steer: gz.side * 0.55, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
      if (c.inGutter) everHooked = true;
      maxGutterFactor = Math.max(maxGutterFactor, c.gutterFactor);
      expect(Number.isFinite(c.x)).toBe(true);
      expect(Math.hypot(c.vx, c.vz)).toBeLessThanOrEqual(v.maxSpeed * 1.3);
    }
    expect(everHooked).toBe(true);
    expect(maxGutterFactor).toBeGreaterThan(0.4);
  });

  it('applies authoritative weather traction & braking physics with AWD wet advantage', () => {
    const fr = getVehicleDef('kage');
    const awd = getVehicleDef('hayate');
    const s0 = KUROYAMA_PASS.spawnSlots[0];
    const wide = { ...KUROYAMA_PASS, halfWidth: 200 };

    const brakeDist = (veh: typeof fr, weather: 'clear' | 'heavy-rain' | 'snow') => {
      let c = {
        ...createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, veh.nitroCapacity, s0.y, 0),
        vx: Math.sin(s0.yaw) * 38,
        vz: Math.cos(s0.yaw) * 38,
      };
      for (let t = 0; t < 45; t++) {
        c = stepCar(
          c,
          { seq: t, throttle: 0, brake: 1, steer: 0, handbrake: false, nitro: false },
          veh,
          wide,
          TICK_DT,
          false,
          'balanced',
          { weather },
        ).state;
      }
      return Math.hypot(c.x - s0.x, c.z - s0.z);
    };

    const clearDist = brakeDist(fr, 'clear');
    const rainDist = brakeDist(fr, 'heavy-rain');
    const snowDist = brakeDist(fr, 'snow');
    expect(rainDist).toBeGreaterThan(clearDist + 2.0);
    expect(snowDist).toBeGreaterThan(rainDist + 1.5);

    // Hayate AWD launches faster on snow uphill than FR
    const upIdx = KUROYAMA_PEAK_UPHILL.startSampleIndex + 40;
    const us = KUROYAMA_PEAK_UPHILL.samples[upIdx];
    const uYaw = Math.atan2(us.htx, us.htz);
    const wideUp = { ...KUROYAMA_PEAK_UPHILL, halfWidth: 200 };
    const climbSpeed = (veh: typeof fr) => {
      let c = createInitialCarState(us.x, us.z, uYaw, upIdx, veh.nitroCapacity, us.y, us.pitch);
      for (let t = 0; t < 50; t++) {
        c = stepCar(
          c,
          { seq: t, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
          veh,
          wideUp,
          TICK_DT,
          false,
          'balanced',
          { weather: 'snow' },
        ).state;
      }
      return Math.hypot(c.vx, c.vz);
    };
    expect(climbSpeed(awd)).toBeGreaterThan(climbSpeed(fr) + 1.0);
  });

  it('enforces full, ghost, and starting-grace collision modes authoritatively', () => {
    const makePair = (mode: 'full' | 'ghost' | 'grace') => {
      const sim = new RaceSimulation(
        KUROYAMA_PASS,
        1,
        [
          { id: 'a', nickname: 'A', vehicleId: 'hachiro', color: '#F4F0E8', slot: 0 },
          { id: 'b', nickname: 'B', vehicleId: 'hachiro', color: '#D92C32', slot: 1 },
        ],
        'COL',
        'balanced',
        'clear',
        mode,
      );
      sim.setStarted(true);
      // Steer both cars INWARD toward centerline (slot 0 is right -4.2 -> steer left +0.35; slot 1 is left +4.2 -> steer right -0.35)
      let minSep = Infinity;
      for (let t = 1; t <= 45; t++) {
        sim.queueInput('a', { seq: t, throttle: 1, brake: 0, steer: 0.32, handbrake: false, nitro: false });
        sim.queueInput('b', { seq: t, throttle: 1, brake: 0, steer: -0.32, handbrake: false, nitro: false });
        sim.step(TICK_DT);
        const ca = sim.getCarState('a')!;
        const cb = sim.getCarState('b')!;
        minSep = Math.min(minSep, Math.hypot(ca.x - cb.x, ca.z - cb.z));
      }
      return minSep;
    };

    const fullSep = makePair('full');
    const ghostSep = makePair('ghost');
    const graceSep = makePair('grace');
    // Under full contact cars never overlap below CAR_RADIUS*2 (3.9m); under ghost & <10s grace they pass through cleanly
    expect(fullSep).toBeGreaterThanOrEqual(3.85);
    expect(ghostSep).toBeLessThan(2.0);
    expect(graceSep).toBeCloseTo(ghostSep, 4);
  });

  it('survives 4,000 aggressive fuzz steps combining snow, slipstream, downhill slopes, and gutters', () => {
    const v = getVehicleDef('kitsune');
    const s0 = KUROYAMA_PEAK_DOWNHILL.spawnSlots[0];
    let c = createInitialCarState(s0.x, s0.z, s0.yaw, s0.trackIndex, v.nitroCapacity, s0.y, s0.pitch);
    for (let i = 0; i < 4000; i++) {
      c = stepCar(
        c,
        {
          seq: i,
          throttle: i % 5 < 4 ? 1 : 0,
          brake: i % 5 === 4 ? 1 : 0,
          steer: Math.sin(i * 0.17),
          handbrake: i % 19 < 5,
          nitro: i % 29 < 6,
        },
        v,
        KUROYAMA_PEAK_DOWNHILL,
        TICK_DT,
        false,
        'expert',
        { weather: i % 2 === 0 ? 'heavy-rain' : 'snow', slipstreamTarget: (i % 10) / 10 },
      ).state;
      expect(Number.isFinite(c.x)).toBe(true);
      expect(Number.isFinite(c.y)).toBe(true);
      expect(Number.isFinite(c.z)).toBe(true);
      expect(Math.hypot(c.vx, c.vz)).toBeLessThanOrEqual(v.maxSpeed * 1.3 + 0.02);
    }
  });
});
