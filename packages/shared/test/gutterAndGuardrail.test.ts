import { describe, expect, it } from 'vitest';
import {
  ALL_BUILT_TRACKS,
  KUROYAMA_PASS,
  RaceSimulation,
  TICK_DT,
  VEHICLE_LIST,
  computeVehicleBarrierHalfExtent,
  computeVehicleWheelContacts,
  createInitialCarState,
  evaluateWheelGutterState,
  getVehicleDef,
  sampleTrackSurface,
  stepCar,
} from '../src';

/** Find a clean straightaway sample on Kuroyama Pass (low curvature, outside any gutter zone) */
function findStraightSampleIndex(): number {
  const samples = KUROYAMA_PASS.samples;
  for (let i = 15; i < samples.length - 40; i++) {
    let straight = true;
    for (let k = i - 4; k <= i + 30; k++) {
      if (Math.abs(samples[k].curvature) > 0.0025) {
        straight = false;
        break;
      }
    }
    if (straight) return i;
  }
  return 10;
}

describe('Wheel-Based Gutter Physics & Guardrail Collision Overhaul', () => {
  it('computes individual FL/FR/RL/RR world wheel positions and classifies asphalt, gutter, kerb, gravel, and grass surfaces', () => {
    const v = getVehicleDef('hachiro');
    const gz = KUROYAMA_PASS.gutterZones[0];
    const midIdx = Math.floor((gz.startSampleIndex + gz.endSampleIndex) / 2);
    const smp = KUROYAMA_PASS.samples[midIdx];
    const yaw = Math.atan2(smp.htx, smp.htz);

    // 1. Road center: all 4 wheels on asphalt
    const centerContacts = computeVehicleWheelContacts(
      smp.x,
      smp.y,
      smp.z,
      yaw,
      midIdx,
      v,
      KUROYAMA_PASS,
    );
    expect(centerContacts.map((w) => w.id)).toEqual(['FL', 'FR', 'RL', 'RR']);
    expect(centerContacts.every((w) => w.surface === 'asphalt')).toBe(true);

    // 2. Inside wheels centered in the concrete gutter trough; outside wheels remain on asphalt
    const troughCenter = (gz.innerEdge + gz.outerEdge) / 2;
    const carLat = gz.side * (troughCenter - v.dimensions.trackHalfX);
    const gutterContacts = computeVehicleWheelContacts(
      smp.x + smp.nx * carLat,
      smp.y,
      smp.z + smp.nz * carLat,
      yaw,
      midIdx,
      v,
      KUROYAMA_PASS,
    );
    const [fl, fr, rl, rr] = gutterContacts;
    if (gz.side > 0) {
      expect(fl.surface).toBe('gutter');
      expect(rl.surface).toBe('gutter');
      expect(fr.surface).toBe('asphalt');
      expect(rr.surface).toBe('asphalt');
    } else {
      expect(fr.surface).toBe('gutter');
      expect(rr.surface).toBe('gutter');
      expect(fl.surface).toBe('asphalt');
      expect(rl.surface).toBe('asphalt');
    }

    // 3. Straightaway shoulder: verify kerb, gravel, and grass surface transitions by individual wheel offset
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const sYaw = Math.atan2(ss.htx, ss.htz);

    const kerbWheelLat = ss.halfWidth + 0.02;
    const kerbCarLat = kerbWheelLat - v.dimensions.trackHalfX;
    const kerbContacts = computeVehicleWheelContacts(
      ss.x + ss.nx * kerbCarLat,
      ss.y,
      ss.z + ss.nz * kerbCarLat,
      sYaw,
      straightIdx,
      v,
      KUROYAMA_PASS,
    );
    expect(kerbContacts[0].surface).toBe('kerb');
    expect(kerbContacts[1].surface).toBe('asphalt');

    const gravelCarLat = ss.halfWidth + 0.35 - v.dimensions.trackHalfX;
    const gravelContacts = computeVehicleWheelContacts(
      ss.x + ss.nx * gravelCarLat,
      ss.y,
      ss.z + ss.nz * gravelCarLat,
      sYaw,
      straightIdx,
      v,
      KUROYAMA_PASS,
    );
    expect(gravelContacts[0].surface).toBe('gravel');

    const grassCarLat = ss.halfWidth + 0.85 - v.dimensions.trackHalfX;
    const grassContacts = computeVehicleWheelContacts(
      ss.x + ss.nx * grassCarLat,
      ss.y,
      ss.z + ss.nz * grassCarLat,
      sYaw,
      straightIdx,
      v,
      KUROYAMA_PASS,
    );
    expect(grassContacts[0].surface).toBe('grass');
  });

  it('guarantees gutter-to-guardrail clearance and zero unintended guardrail collisions during valid gutter riding for ALL 7 vehicles on ALL 3 tracks', () => {
    for (const track of Object.values(ALL_BUILT_TRACKS)) {
      expect(track.barrierOffset).toBeGreaterThanOrEqual(track.halfWidth + 0.65);
      for (const gz of track.gutterZones) {
        expect(gz.surface).toBe('concrete-gutter');
        expect(gz.width).toBeCloseTo(gz.outerEdge - gz.innerEdge, 2);
        expect(gz.width).toBeGreaterThanOrEqual(1.2);
        expect(gz.depth).toBeGreaterThanOrEqual(0.12);
        expect(gz.entryTransitionSamples).toBeGreaterThanOrEqual(2);
        expect(gz.exitTransitionSamples).toBeGreaterThanOrEqual(2);
        // At least 0.80 m outer shoulder clearance from gutter outer lip to physical guardrail face
        expect(track.barrierOffset - gz.outerEdge).toBeGreaterThanOrEqual(0.8);
      }
    }

    const gz = KUROYAMA_PASS.gutterZones[0];
    const startIdx = gz.startSampleIndex + gz.entryTransitionSamples;
    const smp = KUROYAMA_PASS.samples[startIdx];
    const yaw = Math.atan2(smp.htx, smp.htz);
    const troughCenter = (gz.innerEdge + gz.outerEdge) / 2;

    for (const v of VEHICLE_LIST) {
      // Static geometry check: centered inside wheels leave >= 1.2 m body clearance to guardrail
      const carCenterLat = gz.side * (troughCenter - v.dimensions.trackHalfX);
      const outerBodyEdge = Math.abs(carCenterLat) + v.dimensions.bodyWidth * 0.5;
      const clearance = KUROYAMA_PASS.barrierOffset - outerBodyEdge;
      expect(clearance, `${v.id} gutter-to-guardrail clearance`).toBeGreaterThanOrEqual(1.2);

      // Dynamic simulation check: car rides trough without EVER triggering guardrail collision
      let c = {
        ...createInitialCarState(
          smp.x + smp.nx * carCenterLat,
          smp.z + smp.nz * carCenterLat,
          yaw,
          startIdx,
          v.nitroCapacity,
          smp.y,
          smp.pitch,
        ),
        vx: smp.htx * 24,
        vz: smp.htz * 24,
      };

      let sawBothInside = false;
      let everHitBarrier = false;
      for (let t = 0; t < 12; t++) {
        const res = stepCar(
          c,
          { seq: t, throttle: 1, brake: 0, steer: gz.side * 0.35, handbrake: false, nitro: false },
          v,
          KUROYAMA_PASS,
          TICK_DT,
          false,
          'balanced',
        );
        c = res.state;
        if (c.gutterMode === 'both-inside' && c.inGutter) sawBothInside = true;
        if (res.hitBarrier || c.barrierContactSide !== 0) everHitBarrier = true;
      }

      expect(sawBothInside, `${v.id} hooks both inside wheels`).toBe(true);
      expect(everHitBarrier, `${v.id} hits zero guardrails during valid gutter ride`).toBe(false);
    }
  });

  it('distinguishes none, front-only, rear-only, both-inside, and invalid gutter contact with progressive activation', () => {
    const v = getVehicleDef('hachiro');
    const gz = KUROYAMA_PASS.gutterZones[0];
    const midIdx = Math.floor((gz.startSampleIndex + gz.endSampleIndex) / 2);
    const smp = KUROYAMA_PASS.samples[midIdx];
    const roadYaw = Math.atan2(smp.htx, smp.htz);
    const troughCenter = (gz.innerEdge + gz.outerEdge) / 2;

    const evalAt = (lat: number, yawOffset: number, speed: number, wrongWay = false) => {
      const yaw = roadYaw + yawOffset + (wrongWay ? Math.PI : 0);
      const x = smp.x + smp.nx * lat;
      const z = smp.z + smp.nz * lat;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const vx = fx * speed;
      const vz = fz * speed;
      const surf = sampleTrackSurface(KUROYAMA_PASS, x, z, midIdx, smp.y);
      const contacts = computeVehicleWheelContacts(x, smp.y, z, yaw, midIdx, v, KUROYAMA_PASS);
      return evaluateWheelGutterState(contacts, v, vx, vz, fx, fz, gz.side * 0.3, surf, false);
    };

    // 1. None (road center)
    const noneEval = evalAt(0, 0, 26);
    expect(noneEval.mode).toBe('none');
    expect(noneEval.targetStrength).toBe(0);

    // 2. Both inside wheels centered in gutter trough
    const bothLat = gz.side * (troughCenter - v.dimensions.trackHalfX);
    const bothEval = evalAt(bothLat, 0, 26);
    expect(bothEval.mode).toBe('both-inside');
    expect(bothEval.targetStrength).toBeGreaterThan(0.8);
    expect(bothEval.frontHookWeight).toBeGreaterThan(0.75);
    expect(bothEval.rearHookWeight).toBeGreaterThan(0.75);

    // 3. Front-only: nose angled slightly INTO the gutter so front inside wheel dips in while rear stays on asphalt
    const edgeCarLat = gz.side * (gz.innerEdge - v.dimensions.trackHalfX - 0.06);
    const frontOnlyEval = evalAt(edgeCarLat, gz.side * 0.14, 26);
    expect(frontOnlyEval.mode).toBe('front-only');
    expect(frontOnlyEval.frontHookWeight).toBeGreaterThan(0.3);
    expect(frontOnlyEval.rearHookWeight).toBe(0);
    expect(frontOnlyEval.targetStrength).toBeLessThan(bothEval.targetStrength);

    // 4. Rear-only: tail angled slightly INTO the gutter so rear inside wheel dips in while front stays on asphalt
    const rearOnlyEval = evalAt(edgeCarLat, -gz.side * 0.14, 26);
    expect(rearOnlyEval.mode).toBe('rear-only');
    expect(rearOnlyEval.rearHookWeight).toBeGreaterThan(0.2);
    expect(rearOnlyEval.frontHookWeight).toBe(0);
    expect(rearOnlyEval.targetStrength).toBeLessThan(frontOnlyEval.targetStrength);
    expect(rearOnlyEval.targetStrength).toBeGreaterThan(0);

    // 5. Invalid: too slow, too fast, wrong-way, or overly deep/outside-wheel entry grant ZERO hook advantage
    const tooSlowEval = evalAt(bothLat, 0, 4);
    expect(tooSlowEval.mode).toBe('invalid');
    expect(tooSlowEval.targetStrength).toBe(0);

    const wrongWayEval = evalAt(bothLat, 0, 24, true);
    expect(wrongWayEval.mode).toBe('invalid');
    expect(wrongWayEval.targetStrength).toBe(0);

    const tooDeepLat = gz.side * (gz.innerEdge + gz.width * 0.65);
    const deepEval = evalAt(tooDeepLat, 0, 26);
    expect(['invalid', 'none']).toContain(deepEval.mode);
    expect(deepEval.targetStrength).toBe(0);
  });

  it('transitions smoothly through gutter entry, sustained hook, and exit without artificial speed boost or yaw snapping', () => {
    const v = getVehicleDef('hachiro');
    const gz = KUROYAMA_PASS.gutterZones[0];
    // Start 4 samples BEFORE the gutter zone so we drive across entry -> middle -> exit naturally
    const startIdx = Math.max(0, gz.startSampleIndex - 4);
    const smp = KUROYAMA_PASS.samples[startIdx];
    const yaw = Math.atan2(smp.htx, smp.htz);
    const troughCenter = (gz.innerEdge + gz.outerEdge) / 2;
    const targetCarLat = gz.side * (troughCenter - v.dimensions.trackHalfX);

    let c = {
      ...createInitialCarState(
        smp.x + smp.nx * targetCarLat,
        smp.z + smp.nz * targetCarLat,
        yaw,
        startIdx,
        v.nitroCapacity,
        smp.y,
        smp.pitch,
      ),
      vx: smp.htx * 23,
      vz: smp.htz * 23,
    };

    const factors: number[] = [];
    const suspDrops: number[] = [];
    let maxFactorJump = 0;
    let maxYawRateJump = 0;
    let peakFactor = 0;
    let peakSpeed = 0;

    for (let t = 0; t < 70; t++) {
      // Gently steer along the road tangent around the hairpin so wheels enter, ride, and exit the gutter
      const curSurf = sampleTrackSurface(KUROYAMA_PASS, c.x, c.z, c.trackIndex, c.y);
      const aheadIdx = (curSurf.index + 5) % KUROYAMA_PASS.samples.length;
      const ahead = KUROYAMA_PASS.samples[aheadIdx];
      const aimX = ahead.x + ahead.nx * targetCarLat;
      const aimZ = ahead.z + ahead.nz * targetCarLat;
      const desiredYaw = Math.atan2(aimX - c.x, aimZ - c.z);
      const err = Math.atan2(Math.sin(desiredYaw - c.yaw), Math.cos(desiredYaw - c.yaw));
      const steer = Math.max(-1, Math.min(1, err * 1.9));

      const prevFactor = c.gutterFactor;
      const prevYawRate = c.yawRate;
      c = stepCar(
        c,
        { seq: t, throttle: 1, brake: 0, steer, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;

      factors.push(c.gutterFactor);
      suspDrops.push(c.gutterSuspensionDrop);
      maxFactorJump = Math.max(maxFactorJump, Math.abs(c.gutterFactor - prevFactor));
      maxYawRateJump = Math.max(maxYawRateJump, Math.abs(c.yawRate - prevYawRate));
      peakFactor = Math.max(peakFactor, c.gutterFactor);
      peakSpeed = Math.max(peakSpeed, Math.hypot(c.vx, c.vz));
    }

    // Entered smoothly from 0 -> reached solid hook -> decayed back down smoothly upon exit
    expect(factors[0]).toBeLessThan(0.25);
    expect(peakFactor).toBeGreaterThan(0.55);
    expect(Math.max(...suspDrops)).toBeGreaterThan(0.04);
    expect(Math.max(...suspDrops)).toBeLessThanOrEqual(0.14);
    // Smooth transitions (no instantaneous 0->1 snap or yaw jerk)
    expect(maxFactorJump).toBeLessThan(0.28);
    expect(maxYawRateJump).toBeLessThan(1.8);
    // Never grants an artificial speed boost past top speed
    expect(peakSpeed).toBeLessThanOrEqual(v.maxSpeed * 1.05);
  });

  it('differentiates light grazing, moderate side collision, and direct high-energy guardrail impacts (and logs before/after telemetry)', () => {
    const v = getVehicleDef('hachiro');
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const roadYaw = Math.atan2(ss.htx, ss.htz);
    const initialSpeed = 35; // 126 km/h

    const runImpactScenario = (
      angleDeg: number,
      durationTicks: number,
      throttle: 0 | 1,
      steerBias = 0,
    ) => {
      const angleRad = (angleDeg * Math.PI) / 180;
      const yaw = roadYaw + angleRad; // +angle angles toward LEFT (+nx) guardrail
      const halfExtent = computeVehicleBarrierHalfExtent(yaw, ss.htx, ss.htz, ss.nx, ss.nz, v);
      const startLat = KUROYAMA_PASS.barrierOffset - halfExtent - 0.15;
      let c = {
        ...createInitialCarState(
          ss.x + ss.nx * startLat,
          ss.z + ss.nz * startLat,
          yaw,
          straightIdx,
          v.nitroCapacity,
          ss.y,
          ss.pitch,
        ),
        vx: Math.sin(yaw) * initialSpeed,
        vz: Math.cos(yaw) * initialSpeed,
      };

      let firstContactSpeed = initialSpeed;
      let maxSeverity = 0;
      let firstImpactTick = -1;
      for (let t = 0; t < durationTicks; t++) {
        const res = stepCar(
          c,
          { seq: t, throttle, brake: 0, steer: steerBias, handbrake: false, nitro: false },
          v,
          KUROYAMA_PASS,
          TICK_DT,
          false,
          'balanced',
        );
        c = res.state;
        if (res.hitBarrier && firstImpactTick === -1) {
          firstImpactTick = t;
          firstContactSpeed = Math.hypot(c.vx, c.vz);
        }
        maxSeverity = Math.max(maxSeverity, c.lastBarrierImpactSeverity);
      }
      return {
        firstImpactTick,
        firstContactSpeed,
        finalSpeed: Math.hypot(c.vx, c.vz),
        maxSeverity,
        finalContactSide: c.barrierContactSide,
      };
    };

    // 1. Light shallow grazing brush (~5 deg, full-throttle race scrape along rail for 1.0 s = 30 ticks)
    const grazingThrottle = runImpactScenario(5, 30, 1, 0.1);
    // 1b. Coasting light scrape compared against identical open-asphalt coasting baseline
    const grazingCoast = runImpactScenario(5, 30, 0, 0.1);
    let openCoast = {
      ...createInitialCarState(ss.x, ss.z, roadYaw, straightIdx, v.nitroCapacity, ss.y, ss.pitch),
      vx: ss.htx * initialSpeed,
      vz: ss.htz * initialSpeed,
    };
    for (let t = 0; t < 30; t++) {
      openCoast = stepCar(
        openCoast,
        { seq: t, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    const openCoast1sSpeed = Math.hypot(openCoast.vx, openCoast.vz);
    const pureBarrierCoastDelta = openCoast1sSpeed - grazingCoast.finalSpeed;

    // 2. Moderate side impact (~25 deg)
    const moderate = runImpactScenario(25, 6, 0, 0);
    // 3. Direct high-energy impact (~60 deg)
    const direct = runImpactScenario(60, 6, 0, 0);

    // Legacy baseline reference: old code ran `vx *= 0.86; vz *= 0.86` per 30 Hz tick
    const legacy1sRemainingSpeed = initialSpeed * Math.pow(0.86, 30);

    console.log('[telemetry:guardrail-comparison]', {
      initialSpeedMs: initialSpeed,
      legacy1sScrapeRemainingMs: Number(legacy1sRemainingSpeed.toFixed(2)),
      legacy1sScrapeLossPct: Number(((1 - legacy1sRemainingSpeed / initialSpeed) * 100).toFixed(1)),
      new1sThrottleGrazingRemainingMs: Number(grazingThrottle.finalSpeed.toFixed(2)),
      new1sThrottleGrazingLossPct: Number(
        ((1 - grazingThrottle.finalSpeed / initialSpeed) * 100).toFixed(1),
      ),
      openAsphalt1sCoastMs: Number(openCoast1sSpeed.toFixed(2)),
      new1sCoastGrazingMs: Number(grazingCoast.finalSpeed.toFixed(2)),
      pureGuardrail1sScrapeDeltaMs: Number(pureBarrierCoastDelta.toFixed(2)),
      newLightFirstHitMs: Number(grazingCoast.firstContactSpeed.toFixed(2)),
      newModerateImpactMs: Number(moderate.firstContactSpeed.toFixed(2)),
      newDirectImpactMs: Number(direct.firstContactSpeed.toFixed(2)),
      severities: {
        grazing: Number(grazingCoast.maxSeverity.toFixed(3)),
        moderate: Number(moderate.maxSeverity.toFixed(3)),
        direct: Number(direct.maxSeverity.toFixed(3)),
      },
    });

    expect(grazingThrottle.firstImpactTick).toBeGreaterThanOrEqual(0);
    expect(moderate.firstImpactTick).toBeGreaterThanOrEqual(0);
    expect(direct.firstImpactTick).toBeGreaterThanOrEqual(0);

    // Full-throttle light grazing preserves > 85% speed over a full 1.0 s scrape (vs legacy 1.1%!)
    expect(grazingThrottle.finalSpeed).toBeGreaterThan(initialSpeed * 0.85);
    expect(grazingCoast.firstContactSpeed).toBeGreaterThan(initialSpeed * 0.94);
    // Pure guardrail scraping drag over 1.0 s (excluding normal coasting engine braking) is bounded (< 5.5 m/s)
    expect(pureBarrierCoastDelta).toBeGreaterThan(1.0);
    expect(pureBarrierCoastDelta).toBeLessThan(5.5);

    // Strict progressive energy loss ordering: Direct > Moderate > Light grazing
    expect(moderate.firstContactSpeed).toBeLessThan(grazingCoast.firstContactSpeed - 2.0);
    expect(direct.firstContactSpeed).toBeLessThan(moderate.firstContactSpeed - 5.0);
    expect(direct.maxSeverity).toBeGreaterThan(moderate.maxSeverity);
    expect(moderate.maxSeverity).toBeGreaterThan(grazingCoast.maxSeverity);
  });

  it('eliminates exponential speed loss during 1.5 s sustained continuous guardrail scraping and prevents duplicate segment penalties', () => {
    const v = getVehicleDef('kage');
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const roadYaw = Math.atan2(ss.htx, ss.htz);
    const halfExtent = computeVehicleBarrierHalfExtent(roadYaw, ss.htx, ss.htz, ss.nx, ss.nz, v);
    const initialSpeed = 36;

    // Place car flush at the left guardrail moving parallel with gentle inward steer across ~45 m (20+ segments)
    // Compare against an identical open-asphalt coasting car to isolate pure guardrail scraping loss cleanly.
    let c = {
      ...createInitialCarState(
        ss.x + ss.nx * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.01),
        ss.z + ss.nz * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.01),
        roadYaw + 0.04,
        straightIdx,
        v.nitroCapacity,
        ss.y,
        ss.pitch,
      ),
      vx: ss.htx * initialSpeed + ss.nx * 1.1,
      vz: ss.htz * initialSpeed + ss.nz * 1.1,
    };
    let open = {
      ...createInitialCarState(ss.x, ss.z, roadYaw, straightIdx, v.nitroCapacity, ss.y, ss.pitch),
      vx: ss.htx * initialSpeed,
      vz: ss.htz * initialSpeed,
    };

    const extraRailLosses: number[] = [0];
    const visitedSamples = new Set<number>();
    let maxMidScrapeTickLoss = 0;
    let reImpactSpikesAfterTouch = 0;

    for (let t = 0; t < 45; t++) {
      c = stepCar(
        c,
        { seq: t, throttle: 0, brake: 0, steer: 0.08, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
      open = stepCar(
        open,
        { seq: t, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;

      extraRailLosses.push(Math.max(0, Math.hypot(open.vx, open.vz) - Math.hypot(c.vx, c.vz)));
      visitedSamples.add(c.trackIndex);

      if (t >= 3) {
        maxMidScrapeTickLoss = Math.max(maxMidScrapeTickLoss, c.lastBarrierSpeedLoss);
        if (c.lastBarrierImpactSeverity > 0.15) reImpactSpikesAfterTouch++;
      }
    }

    const railLoss05s = extraRailLosses[15];
    const railLoss10s = extraRailLosses[30];
    const railLoss15s = extraRailLosses[45];

    // Crossed many spline segments with ZERO duplicate re-impact penalties
    expect(visitedSamples.size).toBeGreaterThanOrEqual(15);
    expect(reImpactSpikesAfterTouch).toBe(0);
    expect(maxMidScrapeTickLoss).toBeLessThan(0.5);

    // Pure guardrail scraping loss is bounded & roughly linear (~1.5..2.5 m/s per 0.5 s), NOT exponential collapse!
    expect(railLoss10s).toBeLessThan(5.5);
    expect(railLoss15s).toBeLessThan(7.5);
    expect(railLoss10s - railLoss05s).toBeLessThan(3.0);
    expect(railLoss15s - railLoss10s).toBeLessThan(3.0);
  });

  it('prevents guardrail sticking and separates cleanly when the player steers away from the barrier', () => {
    const v = getVehicleDef('raijin');
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const roadYaw = Math.atan2(ss.htx, ss.htz);
    const halfExtent = computeVehicleBarrierHalfExtent(roadYaw, ss.htx, ss.htz, ss.nx, ss.nz, v);

    let c = {
      ...createInitialCarState(
        ss.x + ss.nx * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.02),
        ss.z + ss.nz * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.02),
        roadYaw + 0.06,
        straightIdx,
        v.nitroCapacity,
        ss.y,
        ss.pitch,
      ),
      vx: ss.htx * 28 + ss.nx * 1.4,
      vz: ss.htz * 28 + ss.nz * 1.4,
    };

    // Establish continuous contact against left guardrail (+1) for 0.3 s
    for (let t = 0; t < 9; t++) {
      c = stepCar(
        c,
        { seq: t, throttle: 1, brake: 0, steer: 0.2, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
    }
    expect(c.barrierContactSide).toBe(1);
    const contactLat = sampleTrackSurface(KUROYAMA_PASS, c.x, c.z, c.trackIndex, c.y).lateral;

    // Now steer RIGHT (-0.85, away from left guardrail): must detach cleanly & move back into road
    let detachTick = -1;
    for (let t = 0; t < 18; t++) {
      c = stepCar(
        c,
        { seq: 100 + t, throttle: 1, brake: 0, steer: -0.85, handbrake: false, nitro: false },
        v,
        KUROYAMA_PASS,
        TICK_DT,
        false,
        'balanced',
      ).state;
      if (detachTick === -1 && c.barrierContactSide === 0) {
        detachTick = t;
      }
    }

    const postLat = sampleTrackSurface(KUROYAMA_PASS, c.x, c.z, c.trackIndex, c.y).lateral;
    expect(detachTick).toBeGreaterThanOrEqual(0);
    expect(detachTick).toBeLessThanOrEqual(6); // Detaches cleanly within <= 0.20 s!
    expect(c.barrierContactSide).toBe(0);
    expect(postLat).toBeLessThan(contactLat - 1.2); // Clearly back inside the racing lane
    expect(Math.hypot(c.vx, c.vz)).toBeGreaterThan(22); // Forward momentum preserved
  });

  it('produces frame-rate / timestep-consistent guardrail scraping and gutter behavior across 30 Hz, 60 Hz, and 120 Hz', () => {
    const v = getVehicleDef('hachiro');
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const roadYaw = Math.atan2(ss.htx, ss.htz);
    const halfExtent = computeVehicleBarrierHalfExtent(roadYaw, ss.htx, ss.htz, ss.nx, ss.nz, v);

    const runScrapeAtHz = (hz: number) => {
      const dt = 1 / hz;
      let c = {
        ...createInitialCarState(
          ss.x + ss.nx * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.01),
          ss.z + ss.nz * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.01),
          roadYaw + 0.04,
          straightIdx,
          v.nitroCapacity,
          ss.y,
          ss.pitch,
        ),
        vx: ss.htx * 34 + ss.nx * 1.2,
        vz: ss.htz * 34 + ss.nz * 1.2,
      };
      for (let i = 0; i < hz; i++) {
        c = stepCar(
          c,
          { seq: i, throttle: 0, brake: 0, steer: 0.08, handbrake: false, nitro: false },
          v,
          KUROYAMA_PASS,
          dt,
          false,
          'balanced',
        ).state;
      }
      return Math.hypot(c.vx, c.vz);
    };

    const s30 = runScrapeAtHz(30);
    const s60 = runScrapeAtHz(60);
    const s120 = runScrapeAtHz(120);

    expect(Math.abs(s30 - s60) / s60).toBeLessThan(0.05);
    expect(Math.abs(s60 - s120) / s120).toBeLessThan(0.05);
    expect(Math.abs(s30 - s120) / s120).toBeLessThan(0.06);

    // Also verify gutter engagement parity across 30 Hz vs 60 Hz vs 120 Hz
    const gz = KUROYAMA_PASS.gutterZones[0];
    const startIdx = gz.startSampleIndex + gz.entryTransitionSamples;
    const gs = KUROYAMA_PASS.samples[startIdx];
    const gYaw = Math.atan2(gs.htx, gs.htz);
    const carLat = gz.side * ((gz.innerEdge + gz.outerEdge) / 2 - v.dimensions.trackHalfX);

    const runGutterAtHz = (hz: number) => {
      const dt = 1 / hz;
      const steps = Math.round(0.4 * hz);
      let c = {
        ...createInitialCarState(
          gs.x + gs.nx * carLat,
          gs.z + gs.nz * carLat,
          gYaw,
          startIdx,
          v.nitroCapacity,
          gs.y,
          gs.pitch,
        ),
        vx: gs.htx * 24,
        vz: gs.htz * 24,
      };
      for (let i = 0; i < steps; i++) {
        c = stepCar(
          c,
          { seq: i, throttle: 1, brake: 0, steer: gz.side * 0.35, handbrake: false, nitro: false },
          v,
          KUROYAMA_PASS,
          dt,
          false,
          'balanced',
        ).state;
      }
      return { speed: Math.hypot(c.vx, c.vz), factor: c.gutterFactor };
    };

    const g30 = runGutterAtHz(30);
    const g60 = runGutterAtHz(60);
    const g120 = runGutterAtHz(120);
    expect(Math.abs(g30.speed - g60.speed) / g60.speed).toBeLessThan(0.05);
    expect(Math.abs(g60.speed - g120.speed) / g120.speed).toBeLessThan(0.05);
    expect(Math.abs(g30.factor - g120.factor)).toBeLessThan(0.12);
  });

  it('maintains < 0.001 m client prediction vs authoritative server parity through gutter & guardrail contacts and preserves checkpoint integrity', () => {
    const sim = new RaceSimulation(
      KUROYAMA_PASS,
      1,
      [
        { id: 'p1', nickname: 'GutterDriver', vehicleId: 'hachiro', color: '#F4F0E8', slot: 0 },
        { id: 'p2', nickname: 'RailScraper', vehicleId: 'shiden', color: '#17243B', slot: 1 },
      ],
      'PARITY',
      'balanced',
      'clear',
      'ghost', // isolate individual gutter/guardrail parity without car-to-car contact
    );
    sim.setStarted(true);

    const v1 = getVehicleDef('hachiro');
    const v2 = getVehicleDef('shiden');
    const snap0 = sim.getSnapshot(0);
    let pred1 = { ...snap0.players.find((p) => p.id === 'p1')!.state };
    let pred2 = { ...snap0.players.find((p) => p.id === 'p2')!.state };

    // Drive p1 cleanly down track and p2 deliberately into the left guardrail then steer off
    let p2HitRail = false;
    for (let t = 1; t <= 90; t++) {
      const inp1 = {
        seq: t,
        throttle: 1 as const,
        brake: 0 as const,
        steer: t > 30 && t < 55 ? 0.25 : 0,
        handbrake: false,
        nitro: false,
      };
      const inp2 = {
        seq: t,
        throttle: 1 as const,
        brake: 0 as const,
        steer: t < 55 ? 0.45 : -0.75,
        handbrake: false,
        nitro: false,
      };

      sim.queueInput('p1', inp1);
      sim.queueInput('p2', inp2);
      sim.step(TICK_DT);

      pred1 = stepCar(pred1, inp1, v1, KUROYAMA_PASS, TICK_DT, false, 'balanced', {
        weather: 'clear',
      }).state;
      pred2 = stepCar(pred2, inp2, v2, KUROYAMA_PASS, TICK_DT, false, 'balanced', {
        weather: 'clear',
      }).state;

      const snap = sim.getSnapshot(t * 33);
      const auth1 = snap.players.find((p) => p.id === 'p1')!.state;
      const auth2 = snap.players.find((p) => p.id === 'p2')!.state;

      if (auth2.barrierContactSide !== 0) p2HitRail = true;

      expect(Math.hypot(pred1.x - auth1.x, pred1.z - auth1.z)).toBeLessThan(0.001);
      expect(Math.hypot(pred2.x - auth2.x, pred2.z - auth2.z)).toBeLessThan(0.001);
      expect(pred2.barrierContactSide).toBe(auth2.barrierContactSide);
      expect(pred1.gutterMode).toBe(auth1.gutterMode);
      expect(pred1.gutterWheelMask).toBe(auth1.gutterWheelMask);
    }

    expect(p2HitRail).toBe(true);
    // Neither racer skipped checkpoints illegally
    const finalSnap = sim.getSnapshot(3000);
    expect(finalSnap.players.find((p) => p.id === 'p1')!.progress.lap).toBe(0);
    expect(finalSnap.players.find((p) => p.id === 'p2')!.progress.lap).toBe(0);
  });

  it('validates dimensions and scrape-separation compatibility for all 7 roster vehicles', () => {
    const straightIdx = findStraightSampleIndex();
    const ss = KUROYAMA_PASS.samples[straightIdx];
    const roadYaw = Math.atan2(ss.htx, ss.htz);

    for (const v of VEHICLE_LIST) {
      expect(v.dimensions.bodyWidth).toBeGreaterThan(1.55);
      expect(v.dimensions.bodyWidth).toBeLessThan(2.2);
      expect(v.dimensions.bodyLength).toBeGreaterThan(3.8);
      expect(v.dimensions.bodyLength).toBeLessThan(5.0);
      expect(v.dimensions.trackHalfX).toBeGreaterThan(0.75);
      expect(v.dimensions.trackHalfX).toBeLessThan(v.dimensions.bodyWidth * 0.55);
      expect(v.dimensions.frontAxleZ).toBeGreaterThan(1.0);
      expect(v.dimensions.rearAxleZ).toBeLessThan(-1.0);

      // Brief right-rail scrape (-1) then steer left (+0.85) separates cleanly for every vehicle
      const halfExtent = computeVehicleBarrierHalfExtent(roadYaw, ss.htx, ss.htz, ss.nx, ss.nz, v);
      let c = {
        ...createInitialCarState(
          ss.x - ss.nx * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.02),
          ss.z - ss.nz * (KUROYAMA_PASS.barrierOffset - halfExtent - 0.02),
          roadYaw - 0.05,
          straightIdx,
          v.nitroCapacity,
          ss.y,
          ss.pitch,
        ),
        vx: ss.htx * 30 - ss.nx * 1.2,
        vz: ss.htz * 30 - ss.nz * 1.2,
      };
      for (let t = 0; t < 15; t++) {
        c = stepCar(
          c,
          { seq: t, throttle: 1, brake: 0, steer: t < 5 ? -0.15 : 0.85, handbrake: false, nitro: false },
          v,
          KUROYAMA_PASS,
          TICK_DT,
          false,
          'balanced',
        ).state;
        expect(Number.isFinite(c.x)).toBe(true);
        expect(Number.isFinite(c.vx)).toBe(true);
      }
      expect(c.barrierContactSide, `${v.id} detaches cleanly from right rail`).toBe(0);
      expect(Math.hypot(c.vx, c.vz), `${v.id} retains momentum after grazing right rail`).toBeGreaterThan(22);
    }
  });
});
