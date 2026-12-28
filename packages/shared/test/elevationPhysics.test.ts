import { describe, expect, it } from 'vitest';
import {
  ALL_BUILT_TRACKS,
  KUROYAMA_PASS,
  KUROYAMA_PEAK_DOWNHILL,
  KUROYAMA_PEAK_UPHILL,
  RaceSimulation,
  TICK_DT,
  computeAutopilotInput,
  createInitialCarState,
  getVehicleDef,
  resolveCarCollisions,
  stepCar,
  type BuiltTrack,
} from '../src';

function findSegmentByGradient(track: BuiltTrack, targetMin: number, targetMax: number): number {
  const start = Math.max(20, track.startSampleIndex + 10);
  const end = track.isClosed ? track.samples.length - 20 : track.finishSampleIndex - 20;
  for (let i = start; i < end; i++) {
    const s = track.samples[i];
    if (s.gradient >= targetMin && s.gradient <= targetMax && Math.abs(s.curvature) < 0.006) {
      return i;
    }
  }
  return start;
}

describe('3D Elevation-Aware Tracks & Slope Physics', () => {
  it('builds continuous, smooth, non-self-intersecting 3D courses with realistic elevation metadata', () => {
    for (const track of Object.values(ALL_BUILT_TRACKS)) {
      console.log(`[track:${track.id}]`, {
        lengthM: Math.round(track.length),
        startM: track.startElevationM,
        finishM: track.finishElevationM,
        changeM: track.elevationChangeM,
        reliefM: track.elevationReliefM,
        avgGradePct: track.averageGradientPct,
        samples: track.samples.length,
        checkpoints: track.checkpoints.length,
      });

      expect(track.elevationProfile.length).toBeGreaterThanOrEqual(30);
      expect(track.elevationReliefM).toBeGreaterThanOrEqual(42);

      // Verify smooth elevation & slope continuity between adjacent samples
      let maxDy = 0;
      let maxPitchDelta = 0;
      const n = track.samples.length;
      const limit = track.isClosed ? n : n - 1;
      for (let i = 0; i < limit; i++) {
        const a = track.samples[i];
        const b = track.samples[(i + 1) % n];
        maxDy = Math.max(maxDy, Math.abs(b.y - a.y));
        maxPitchDelta = Math.max(maxPitchDelta, Math.abs(b.pitch - a.pitch));
        expect(Number.isFinite(a.y)).toBe(true);
        expect(Number.isFinite(a.pitch)).toBe(true);
        expect(Number.isFinite(a.upY)).toBe(true);
        expect(a.upY).toBeGreaterThan(0.85);
      }
      expect(maxDy).toBeLessThan(0.6);
      expect(maxPitchDelta).toBeLessThan(0.035);

      // Verify 3D non-self-intersection across non-adjacent segments
      const minGap = 24;
      for (let i = 0; i < n; i += 4) {
        const a = track.samples[i];
        for (let j = i + minGap; j < n; j += 4) {
          if (track.isClosed && n - (j - i) < minGap) continue;
          const b = track.samples[j];
          const dist3D = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
          expect(dist3D).toBeGreaterThan(track.halfWidth * 2.1);
        }
      }
    }

    // Verify Downhill and Uphill Peak Run metadata & mirrored elevation
    expect(KUROYAMA_PEAK_DOWNHILL.isClosed).toBe(false);
    expect(KUROYAMA_PEAK_UPHILL.isClosed).toBe(false);
    expect(KUROYAMA_PEAK_DOWNHILL.length).toBeGreaterThan(3400);
    expect(KUROYAMA_PEAK_DOWNHILL.length).toBeLessThan(4600);
    expect(KUROYAMA_PEAK_DOWNHILL.elevationChangeM).toBeLessThan(-320);
    expect(KUROYAMA_PEAK_UPHILL.elevationChangeM).toBeGreaterThan(320);
    expect(
      Math.abs(KUROYAMA_PEAK_DOWNHILL.elevationChangeM + KUROYAMA_PEAK_UPHILL.elevationChangeM),
    ).toBeLessThanOrEqual(4);
    expect(KUROYAMA_PEAK_DOWNHILL.averageGradientPct).toBeGreaterThan(6.5);
    expect(KUROYAMA_PEAK_DOWNHILL.averageGradientPct).toBeLessThan(11.5);
  });

  it('applies gravity along road gradient: downhill accelerates faster than flat, uphill slower than flat', () => {
    const v = getVehicleDef('hachiro');
    const flatIdx = findSegmentByGradient(KUROYAMA_PASS, -0.01, 0.01);
    const upIdx = findSegmentByGradient(KUROYAMA_PEAK_UPHILL, 0.06, 0.14);
    const downIdx = findSegmentByGradient(KUROYAMA_PEAK_DOWNHILL, -0.14, -0.06);

    const runAccel = (track: BuiltTrack, idx: number) => {
      const smp = track.samples[idx];
      const yaw = Math.atan2(smp.htx, smp.htz);
      let c = createInitialCarState(smp.x, smp.z, yaw, idx, v.nitroCapacity, smp.y, smp.pitch);
      const wide = { ...track, halfWidth: 200 };
      for (let t = 0; t < 105; t++) {
        c = stepCar(
          c,
          { seq: t, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false },
          v,
          wide,
          TICK_DT,
          false,
          'balanced',
        ).state;
      }
      return Math.hypot(c.vx, c.vz);
    };

    const flatSpeed = runAccel(KUROYAMA_PASS, flatIdx);
    const upSpeed = runAccel(KUROYAMA_PEAK_UPHILL, upIdx);
    const downSpeed = runAccel(KUROYAMA_PEAK_DOWNHILL, downIdx);

    expect(downSpeed).toBeGreaterThan(flatSpeed + 1.2);
    expect(flatSpeed).toBeGreaterThan(upSpeed + 1.2);
    expect(downSpeed).toBeLessThanOrEqual(v.maxSpeed * 1.3 + 0.05);
  });

  it('lets vehicles coast downhill under gravity while slowing naturally when coasting uphill', () => {
    const v = getVehicleDef('kage');
    const downIdx = findSegmentByGradient(KUROYAMA_PEAK_DOWNHILL, -0.14, -0.06);
    const upIdx = findSegmentByGradient(KUROYAMA_PEAK_UPHILL, 0.06, 0.14);

    // 1. Coast downhill from rest -> picks up meaningful downhill speed
    const ds = KUROYAMA_PEAK_DOWNHILL.samples[downIdx];
    const downYaw = Math.atan2(ds.htx, ds.htz);
    let cDown = createInitialCarState(ds.x, ds.z, downYaw, downIdx, v.nitroCapacity, ds.y, ds.pitch);
    const wideDown = { ...KUROYAMA_PEAK_DOWNHILL, halfWidth: 200 };
    for (let t = 0; t < 120; t++) {
      cDown = stepCar(
        cDown,
        { seq: t, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false },
        v,
        wideDown,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const coastDownSpeed = Math.hypot(cDown.vx, cDown.vz);
    expect(coastDownSpeed).toBeGreaterThan(2.5);
    expect(cDown.y).toBeLessThan(ds.y - 0.3);

    // 2. Coast uphill from 20 m/s -> loses speed far faster than coasting downhill from 20 m/s
    const us = KUROYAMA_PEAK_UPHILL.samples[upIdx];
    const upYaw = Math.atan2(us.htx, us.htz);
    let cUp20 = {
      ...createInitialCarState(us.x, us.z, upYaw, upIdx, v.nitroCapacity, us.y, us.pitch),
      vx: Math.sin(upYaw) * 20,
      vz: Math.cos(upYaw) * 20,
    };
    let cDown20 = {
      ...createInitialCarState(ds.x, ds.z, downYaw, downIdx, v.nitroCapacity, ds.y, ds.pitch),
      vx: Math.sin(downYaw) * 20,
      vz: Math.cos(downYaw) * 20,
    };
    const wideUp = { ...KUROYAMA_PEAK_UPHILL, halfWidth: 200 };
    for (let t = 0; t < 60; t++) {
      const neutral = { seq: t, throttle: 0 as const, brake: 0 as const, steer: 0, handbrake: false, nitro: false };
      cUp20 = stepCar(cUp20, neutral, v, wideUp, TICK_DT, false, 'balanced').state;
      cDown20 = stepCar(cDown20, neutral, v, wideDown, TICK_DT, false, 'balanced').state;
    }
    expect(Math.hypot(cDown20.vx, cDown20.vz)).toBeGreaterThan(Math.hypot(cUp20.vx, cUp20.vz) + 5);
  });

  it('keeps speed strictly bounded on steep downhill with Nitro + Boost, and reverses cleanly on slopes', () => {
    const v = getVehicleDef('raijin');
    const downIdx = findSegmentByGradient(KUROYAMA_PEAK_DOWNHILL, -0.14, -0.06);
    const ds = KUROYAMA_PEAK_DOWNHILL.samples[downIdx];
    const yaw = Math.atan2(ds.htx, ds.htz);
    let c = {
      ...createInitialCarState(ds.x, ds.z, yaw, downIdx, v.nitroCapacity, ds.y, ds.pitch),
      boostTimer: 2.0,
    };
    const wideDown = { ...KUROYAMA_PEAK_DOWNHILL, halfWidth: 200 };

    for (let t = 0; t < 150; t++) {
      c = stepCar(
        c,
        { seq: t, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true },
        v,
        wideDown,
        TICK_DT,
        false,
        'balanced',
      ).state;
      expect(Math.hypot(c.vx, c.vz)).toBeLessThanOrEqual(v.maxSpeed * 1.3 + 0.02);
      expect(Number.isFinite(c.y)).toBe(true);
    }

    // Reverse cleanly uphill on a steep slope without NaN or runaway velocity
    let rev = createInitialCarState(ds.x, ds.z, yaw, downIdx, v.nitroCapacity, ds.y, ds.pitch);
    for (let t = 0; t < 70; t++) {
      rev = stepCar(
        rev,
        { seq: t, throttle: 0, brake: 1, steer: 0.25, handbrake: false, nitro: false },
        v,
        wideDown,
        TICK_DT,
        false,
        'balanced',
      ).state;
      expect(Number.isFinite(rev.x)).toBe(true);
      expect(Number.isFinite(rev.y)).toBe(true);
      expect(Math.hypot(rev.vx, rev.vz)).toBeLessThanOrEqual(13.5);
    }
    const vF = rev.vx * Math.sin(rev.yaw) + rev.vz * Math.cos(rev.yaw);
    expect(vF).toBeLessThan(-3);
  });

  it('respects vertical separation in car-to-car collisions on multi-level switchbacks', () => {
    const a = createInitialCarState(10, 10, 0, 10, 100, 120, 0);
    const bFarAbove = createInitialCarState(10.5, 10.5, 0, 200, 100, 165, 0);
    const noHit = resolveCarCollisions([
      { id: 'a', state: a, mass: 1, active: true },
      { id: 'b', state: bFarAbove, mass: 1, active: true },
    ]);
    expect(noHit).toEqual([]);

    const bSameLevel = createInitialCarState(10.5, 10.5, 0, 10, 100, 120.4, 0);
    const hit = resolveCarCollisions([
      { id: 'a', state: a, mass: 1, active: true },
      { id: 'b', state: bSameLevel, mass: 1, active: true },
    ]);
    expect(hit.sort()).toEqual(['a', 'b']);
  });

  it('completes both Downhill Sprint and Uphill Sprint point-to-point with strict checkpoint order', () => {
    for (const track of [KUROYAMA_PEAK_DOWNHILL, KUROYAMA_PEAK_UPHILL]) {
      const sim = new RaceSimulation(
        track,
        3, // sprint must coerce to single run (1)
        [{ id: 'p1', nickname: 'TougeAI', vehicleId: 'hachiro', color: '#F4F0E8', slot: 0 }],
        'SPRINT',
        'balanced',
      );
      expect(sim.laps).toBe(1);
      sim.setStarted(true);

      const passed: number[] = [];
      let finished = false;
      const maxTicks = 5400; // 180 simulated seconds max
      for (let tick = 1; tick <= maxTicks; tick++) {
        const car = sim.getCarState('p1')!;
        const frame = computeAutopilotInput(car, track, tick, 0);
        sim.queueInput('p1', frame);
        const events = sim.step(TICK_DT);
        for (const ev of events) {
          if (ev.type === 'checkpoint' && typeof ev.data?.checkpoint === 'number') {
            passed.push(ev.data.checkpoint);
          }
          if (ev.type === 'finish') {
            finished = true;
          }
        }
        if (finished) break;
      }

      const expectedGates = Array.from({ length: track.checkpoints.length }, (_, i) => i);
      const prog = sim.getProgress('p1')!;
      console.log(`[sprint-run:${track.id}]`, {
        finished,
        timeS: prog.finishTimeMs ? Number((prog.finishTimeMs / 1000).toFixed(2)) : null,
        progressPct: Number(prog.progressPct.toFixed(1)),
        passedGates: passed.length,
      });

      expect(finished).toBe(true);
      expect(passed).toEqual(expectedGates);
      expect(prog.progressPct).toBe(100);
      expect(prog.finishTimeMs).toBeGreaterThan(60_000);
      expect(prog.finishTimeMs).toBeLessThan(155_000);
    }
  });

  it('maintains controllable drift physics on steep uphill and downhill slopes without snapping or NaN', () => {
    const v = getVehicleDef('kage');
    for (const [track, minG, maxG] of [
      [KUROYAMA_PEAK_DOWNHILL, -0.14, -0.06],
      [KUROYAMA_PEAK_UPHILL, 0.06, 0.14],
    ] as const) {
      const idx = findSegmentByGradient(track, minG, maxG);
      const smp = track.samples[idx];
      const yaw = Math.atan2(smp.htx, smp.htz);
      let c = {
        ...createInitialCarState(smp.x, smp.z, yaw, idx, v.nitroCapacity, smp.y, smp.pitch),
        vx: Math.sin(yaw) * 32,
        vz: Math.cos(yaw) * 32,
      };
      const wide = { ...track, halfWidth: 200 };
      let drifted = false;
      for (let t = 0; t < 45; t++) {
        c = stepCar(
          c,
          {
            seq: t,
            throttle: 1,
            brake: 0,
            steer: t < 20 ? 1 : -0.6,
            handbrake: t < 8,
            nitro: false,
          },
          v,
          wide,
          TICK_DT,
          false,
          'balanced',
        ).state;
        if (c.drifting) drifted = true;
        expect(Number.isFinite(c.x)).toBe(true);
        expect(Number.isFinite(c.y)).toBe(true);
        expect(Number.isFinite(c.pitch)).toBe(true);
        expect(Number.isFinite(c.roll)).toBe(true);
      }
      expect(drifted).toBe(true);
    }
  });

  it('prevents checkpoint skipping and false switchback triggers on point-to-point sprints', () => {
    const track = KUROYAMA_PEAK_DOWNHILL;
    const sim = new RaceSimulation(
      track,
      1,
      [{ id: 'p1', nickname: 'Skipper', vehicleId: 'hachiro', color: '#F4F0E8', slot: 0 }],
      'SKIP',
      'balanced',
    );
    sim.setStarted(true);
    // Start crossing gate 0 cleanly
    for (let t = 1; t <= 45; t++) {
      sim.queueInput('p1', { seq: t, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false });
      sim.step(TICK_DT);
    }
    const prog = sim.getProgress('p1')!;
    expect(prog.lapStarted).toBe(true);
    expect(prog.nextCheckpoint).toBe(1);
    expect(prog.finished).toBe(false);
    // Even driving straight without crossing remaining gates cannot finish the race
    expect(prog.progressPct).toBeGreaterThan(0);
    expect(prog.progressPct).toBeLessThan(20);
  });
});
