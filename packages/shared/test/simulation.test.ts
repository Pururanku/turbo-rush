import { describe, expect, it } from 'vitest';
import {
  CAR_RADIUS,
  CHECKPOINT_COUNT,
  KUROYAMA_PASS,
  RaceSimulation,
  TICK_DT,
  VEHICLE_LIST,
  computeAutopilotInput,
  computeVehicleBarrierHalfExtent,
  createInitialCarState,
  createInitialProgress,
  getVehicleDef,
  nearestSample,
  stepCar,
  updateProgress,
  computePlaces,
  normalizeNickname,
  normalizeRoomCode,
  isInputFrame,
} from '../src';

describe('Kuroyama Mountain Pass track geometry', () => {
  it('is closed with 8 ordered checkpoints and valid spawn slots', () => {
    const { samples, checkpoints, spawnSlots, length, halfWidth } = KUROYAMA_PASS;
    expect(samples.length).toBeGreaterThan(400);
    expect(length).toBeGreaterThan(1000);
    expect(checkpoints).toHaveLength(CHECKPOINT_COUNT);
    expect(spawnSlots).toHaveLength(6);

    const first = samples[0];
    const last = samples[samples.length - 1];
    expect(Math.hypot(first.x - last.x, first.z - last.z)).toBeLessThan(halfWidth);

    for (let i = 1; i < checkpoints.length; i++) {
      expect(checkpoints[i].s).toBeGreaterThan(checkpoints[i - 1].s);
    }
  });

  it('does not self-intersect', () => {
    const { samples, halfWidth } = KUROYAMA_PASS;
    const minDist = halfWidth * 2;
    const neighborWindow = 30;
    const n = samples.length;

    for (let i = 0; i < n; i += 2) {
      for (let j = i + neighborWindow; j < n; j += 2) {
        if (n - (j - i) < neighborWindow) continue;
        const d = Math.hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z);
        expect(d, `samples ${i} and ${j} too close: ${d.toFixed(2)}m`).toBeGreaterThan(minDist);
      }
    }
  });
});

describe('Vehicle physics (stepCar)', () => {
  const velocity = getVehicleDef('hachiro');

  it('does not move when frozen', () => {
    const slot = KUROYAMA_PASS.spawnSlots[0];
    const car = createInitialCarState(slot.x, slot.z, slot.yaw, slot.trackIndex, velocity.nitroCapacity);
    const res = stepCar(
      car,
      { seq: 1, throttle: 1, brake: 0, steer: 0.5, handbrake: false, nitro: true },
      velocity,
      KUROYAMA_PASS,
      TICK_DT,
      true,
    );
    expect(res.state.x).toBe(car.x);
    expect(res.state.z).toBe(car.z);
    expect(res.state.vx).toBe(0);
    expect(res.state.vz).toBe(0);
  });

  it('accelerates forward and respects hard speed cap', () => {
    const slot = KUROYAMA_PASS.spawnSlots[0];
    let car = createInitialCarState(slot.x, slot.z, slot.yaw, slot.trackIndex, velocity.nitroCapacity);
    let maxSpeedSeen = 0;
    for (let i = 0; i < 300; i++) {
      car = stepCar(
        car,
        { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true },
        velocity,
        KUROYAMA_PASS,
        TICK_DT,
        false,
      ).state;
      const spd = Math.hypot(car.vx, car.vz);
      if (spd > maxSpeedSeen) maxSpeedSeen = spd;
      expect(spd).toBeLessThanOrEqual(velocity.maxSpeed * 1.3 + 0.001);
    }
    expect(maxSpeedSeen).toBeGreaterThan(velocity.maxSpeed * 0.95);
  });

  it('stays within barriers and never produces NaN over 20,000 random-input steps', () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const slot = KUROYAMA_PASS.spawnSlots[0];
    let car = createInitialCarState(slot.x, slot.z, slot.yaw, slot.trackIndex, velocity.nitroCapacity);
    expect(CAR_RADIUS).toBeGreaterThan(0);

    for (let i = 0; i < 20_000; i++) {
      const res = stepCar(
        car,
        {
          seq: i,
          throttle: rng() > 0.2 ? 1 : 0,
          brake: rng() > 0.8 ? 1 : 0,
          steer: rng() * 2 - 1,
          handbrake: rng() > 0.85,
          nitro: rng() > 0.7,
        },
        velocity,
        KUROYAMA_PASS,
        TICK_DT,
        false,
      );
      car = res.state;
      expect(Number.isFinite(car.x)).toBe(true);
      expect(Number.isFinite(car.z)).toBe(true);
      expect(Number.isFinite(car.yaw)).toBe(true);
      expect(Number.isFinite(car.vx)).toBe(true);
      expect(Number.isFinite(car.vz)).toBe(true);
      const nearest = nearestSample(KUROYAMA_PASS, car.x, car.z, car.trackIndex);
      const smp = KUROYAMA_PASS.samples[nearest.index];
      const bodyExtent = computeVehicleBarrierHalfExtent(
        car.yaw,
        smp.htx,
        smp.htz,
        smp.nx,
        smp.nz,
        velocity,
      );
      expect(Math.abs(nearest.lateral) + bodyExtent).toBeLessThanOrEqual(
        KUROYAMA_PASS.barrierOffset + 0.05,
      );
    }
  });
});

describe('Progress, checkpoints, and standings', () => {
  it('ignores skipped checkpoints and wrong-way start crossings', () => {
    let p = createInitialProgress(0);
    const g0 = KUROYAMA_PASS.checkpoints[0];
    const g3 = KUROYAMA_PASS.checkpoints[3];

    // Wrong-way crossing across gate 0
    const rev = updateProgress(
      p,
      g0.x + g0.tx * 2,
      g0.z + g0.tz * 2,
      g0.x - g0.tx * 2,
      g0.z - g0.tz * 2,
      -g0.tx * 10,
      -g0.tz * 10,
      g0.sampleIndex,
      KUROYAMA_PASS,
      3,
      1000,
      0,
      TICK_DT,
    );
    expect(rev.passedCheckpoint).toBeNull();
    expect(rev.progress.lapStarted).toBe(false);

    // Forward crossing of gate 0 starts lap 1 without counting a lap
    const startCross = updateProgress(
      rev.progress,
      g0.x - g0.tx * 2,
      g0.z - g0.tz * 2,
      g0.x + g0.tx * 2,
      g0.z + g0.tz * 2,
      g0.tx * 20,
      g0.tz * 20,
      g0.sampleIndex,
      KUROYAMA_PASS,
      3,
      2000,
      0,
      TICK_DT,
    );
    expect(startCross.progress.lapStarted).toBe(true);
    expect(startCross.progress.lap).toBe(0);
    expect(startCross.progress.nextCheckpoint).toBe(1);
    p = startCross.progress;

    // Crossing gate 3 out of order is ignored
    const skip = updateProgress(
      p,
      g3.x - g3.tx * 2,
      g3.z - g3.tz * 2,
      g3.x + g3.tx * 2,
      g3.z + g3.tz * 2,
      g3.tx * 20,
      g3.tz * 20,
      g3.sampleIndex,
      KUROYAMA_PASS,
      3,
      5000,
      0,
      TICK_DT,
    );
    expect(skip.passedCheckpoint).toBeNull();
    expect(skip.progress.nextCheckpoint).toBe(1);
  });

  it('orders standings correctly (finished > active by lap/cp/dist > dnf)', () => {
    const a = { ...createInitialProgress(), finished: true, finishTimeMs: 50000 };
    const b = { ...createInitialProgress(), finished: true, finishTimeMs: 55000 };
    const c = { ...createInitialProgress(), lap: 2, lapStarted: true, nextCheckpoint: 4, distance: 3500 };
    const d = { ...createInitialProgress(), lap: 1, lapStarted: true, nextCheckpoint: 7, distance: 2900 };
    const e = { ...createInitialProgress(), lap: 2, lapStarted: true, nextCheckpoint: 2, dnf: true };

    const places = computePlaces([
      { id: 'e', progress: e },
      { id: 'd', progress: d },
      { id: 'b', progress: b },
      { id: 'c', progress: c },
      { id: 'a', progress: a },
    ]);
    expect(places.get('a')).toBe(1);
    expect(places.get('b')).toBe(2);
    expect(places.get('c')).toBe(3);
    expect(places.get('d')).toBe(4);
    expect(places.get('e')).toBe(5);
  });
});

describe('Autopilot balance & 3-lap completion', () => {
  it('completes 3 laps for every vehicle within 4 simulated minutes and within 6% of each other', () => {
    const times: Record<string, number> = {};
    const maxTicks = 30 * 240; // 4 minutes

    for (const v of VEHICLE_LIST) {
      const sim = new RaceSimulation(
        KUROYAMA_PASS,
        3,
        [{ id: 'bot', nickname: v.name, vehicleId: v.id, color: '#F4F0E8', slot: 0 }],
        'TEST',
      );
      sim.setStarted(true);

      let finished = false;
      for (let t = 0; t < maxTicks; t++) {
        const car = sim.getCarState('bot')!;
        sim.queueInput('bot', computeAutopilotInput(car, KUROYAMA_PASS, t + 1));
        sim.step(TICK_DT);
        if (sim.getProgress('bot')!.finished) {
          times[v.id] = sim.getProgress('bot')!.finishTimeMs!;
          finished = true;
          break;
        }
      }
      expect(finished, `${v.name} did not finish 3 laps`).toBe(true);
    }

    const values = Object.values(times);
    const fastest = Math.min(...values);
    const slowest = Math.max(...values);
    const spread = (slowest - fastest) / fastest;
    console.log('[balance]', times, `spread=${(spread * 100).toFixed(2)}%`);
    expect(spread).toBeLessThanOrEqual(0.06);
  });
});

describe('Validation guards', () => {
  it('validates nicknames, room codes, and input frames', () => {
    expect(normalizeNickname('  Alpha   One ')).toBe('Alpha One');
    expect(normalizeNickname('a')).toBeNull();
    expect(normalizeNickname('x'.repeat(20))).toBeNull();
    expect(normalizeNickname('<script>')).toBeNull();

    expect(normalizeRoomCode('ab23cd')).toBe('AB23CD');
    expect(normalizeRoomCode('IO01AB')).toBeNull(); // ambiguous chars excluded
    expect(normalizeRoomCode('ABC')).toBeNull();

    expect(
      isInputFrame({ seq: 1, throttle: 1, brake: 0, steer: -0.5, handbrake: false, nitro: true }),
    ).toBe(true);
    expect(
      isInputFrame({ seq: -1, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }),
    ).toBe(false);
    expect(
      isInputFrame({ seq: 1, throttle: 2, brake: 0, steer: 0, handbrake: false, nitro: false }),
    ).toBe(false);
    expect(
      isInputFrame({ seq: 1, throttle: 1, brake: 0, steer: Number.NaN, handbrake: false, nitro: false }),
    ).toBe(false);
  });
});
