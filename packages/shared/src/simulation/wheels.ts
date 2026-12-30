import type { BuiltTrack, GutterZone } from '../tracks/buildTrack';
import {
  evaluateGutterTransition,
  findActiveGutterZone,
  sampleTrackSurface,
  type SurfaceSample,
} from '../tracks/query';
import type { GutterContactMode, WheelSurfaceType } from '../types/race';
import type { VehicleDefinition } from '../types/vehicle';
import { clamp } from '../utilities/math';

export type WheelCornerId = 'FL' | 'FR' | 'RL' | 'RR';

export interface WheelContactSample {
  id: WheelCornerId;
  index: 0 | 1 | 2 | 3;
  isFront: boolean;
  isLeft: boolean;
  x: number;
  y: number;
  z: number;
  lateral: number;
  sampleIndex: number;
  surface: WheelSurfaceType;
  gutterZone: GutterZone | null;
  gutterTransition: number; // 0..1 smooth entry/exit ramp
  gutterDepthRatio: number; // 0..1 position across gutter width (0.5 = trough center)
}

export interface WheelGutterEvaluation {
  contacts: readonly [
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
  ];
  surfaces: readonly [
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
  ];
  mode: GutterContactMode;
  activeZone: GutterZone | null;
  activeSide: -1 | 0 | 1;
  wheelMask: number; // bitmask: 1=FL, 2=FR, 4=RL, 8=RR
  targetStrength: number; // 0..1 progressive desired hook strength
  frontHookWeight: number; // 0..1 front axle gutter engagement
  rearHookWeight: number; // 0..1 rear axle gutter engagement
  suspensionTargetM: number; // 0..0.14 m inside-wheel trough drop
  invalidChannelDrag: number; // gentle surface drag on invalid deep/wrong-way entry
}

export interface GuardrailResolution {
  hit: boolean;
  side: -1 | 0 | 1;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yawRate: number;
  normalVel: number;
  tangentVel: number;
  speedLoss: number;
  impactSeverity: number; // 0..1 (new/re-impact intensity)
  outNormalX: number;
  outNormalZ: number;
  contactTime: number;
}

/**
 * Computes exact authoritative guardrail distance from road center, respecting wide test-track overrides.
 */
export function getEffectiveBarrierOffset(track: BuiltTrack, surfHalfWidth: number): number {
  const baseHalf = Math.max(track.halfWidth, surfHalfWidth);
  return Math.max(track.barrierOffset ?? baseHalf + 0.65, baseHalf + 0.65);
}

/**
 * Computes the oriented vehicle body half-extent projected along the road lateral normal (nx, nz).
 * Uses true per-vehicle body dimensions so parallel gutter riding has realistic clearance while
 * spinning perpendicular protects the nose and tail from clipping through the guardrail.
 */
export function computeVehicleBarrierHalfExtent(
  yaw: number,
  htx: number,
  htz: number,
  nx: number,
  nz: number,
  vehicle: VehicleDefinition,
): number {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cosRel = Math.abs(fx * htx + fz * htz);
  const sinRel = Math.abs(fx * nx + fz * nz);
  const halfW = vehicle.dimensions.bodyWidth * 0.5;
  const halfL = vehicle.dimensions.bodyLength * 0.5;
  return cosRel * halfW + sinRel * halfL;
}

/**
 * Deterministically calculates world-space contact patch positions and underlying surface types
 * for all four individual wheels (FL, FR, RL, RR).
 * Coordinate convention: +forward = (sin yaw, cos yaw), +left = (cos yaw, -sin yaw).
 */
export function computeVehicleWheelContacts(
  x: number,
  y: number,
  z: number,
  yaw: number,
  trackIndex: number,
  vehicle: VehicleDefinition,
  track: BuiltTrack,
): readonly [
  WheelContactSample,
  WheelContactSample,
  WheelContactSample,
  WheelContactSample,
] {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const lx = fz; // car-local left unit vector X (+nx aligned at yaw = roadYaw)
  const lz = -fx; // car-local left unit vector Z

  const { frontAxleZ, rearAxleZ, trackHalfX } = vehicle.dimensions;

  const specs: readonly {
    id: WheelCornerId;
    index: 0 | 1 | 2 | 3;
    isFront: boolean;
    isLeft: boolean;
    zOff: number;
    lOff: number;
  }[] = [
    { id: 'FL', index: 0, isFront: true, isLeft: true, zOff: frontAxleZ, lOff: trackHalfX },
    { id: 'FR', index: 1, isFront: true, isLeft: false, zOff: frontAxleZ, lOff: -trackHalfX },
    { id: 'RL', index: 2, isFront: false, isLeft: true, zOff: rearAxleZ, lOff: trackHalfX },
    { id: 'RR', index: 3, isFront: false, isLeft: false, zOff: rearAxleZ, lOff: -trackHalfX },
  ];

  const out: WheelContactSample[] = [];
  for (const sp of specs) {
    const wx = x + fx * sp.zOff + lx * sp.lOff;
    const wz = z + fz * sp.zOff + lz * sp.lOff;
    const ws = sampleTrackSurface(track, wx, wz, trackIndex, y);

    const gz = findActiveGutterZone(track, ws.index, ws.lateral);
    const trans = gz ? evaluateGutterTransition(gz, ws.index) : 0;
    const absLat = Math.abs(ws.lateral);

    let surface: WheelSurfaceType = 'asphalt';
    let gutterDepthRatio = 0;

    if (gz && trans >= 0.05) {
      surface = 'gutter';
      gutterDepthRatio = clamp(
        (absLat - gz.innerEdge) / Math.max(0.25, gz.outerEdge - gz.innerEdge),
        0,
        1,
      );
    } else if (absLat <= ws.halfWidth - 0.15) {
      surface = 'asphalt';
    } else if (absLat <= ws.halfWidth + 0.18) {
      surface = 'kerb';
    } else if (absLat <= ws.halfWidth + 0.55) {
      surface = 'gravel';
    } else {
      surface = 'grass';
    }

    out.push({
      id: sp.id,
      index: sp.index,
      isFront: sp.isFront,
      isLeft: sp.isLeft,
      x: wx,
      y: ws.y - (surface === 'gutter' ? (gz?.depth ?? 0.16) * trans * 0.7 : 0),
      z: wz,
      lateral: ws.lateral,
      sampleIndex: ws.index,
      surface,
      gutterZone: surface === 'gutter' ? gz : null,
      gutterTransition: trans,
      gutterDepthRatio,
    });
  }

  return out as unknown as readonly [
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
  ];
}

/**
 * Evaluates wheel-based gutter cornering eligibility, progressive strength, and axle weights.
 * Distinguishes: none, front-only, rear-only, both-inside, and invalid/excessive contact.
 */
export function evaluateWheelGutterState(
  contacts: readonly [
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
  ],
  vehicle: VehicleDefinition,
  vx: number,
  vz: number,
  fx: number,
  fz: number,
  steerInput: number,
  centerSurf: SurfaceSample,
  controlledBrake: boolean,
): WheelGutterEvaluation {
  const [fl, fr, rl, rr] = contacts;
  const surfaces: readonly [
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
    WheelSurfaceType,
  ] = [fl.surface, fr.surface, rl.surface, rr.surface];

  const wheelMask =
    (fl.surface === 'gutter' ? 1 : 0) |
    (fr.surface === 'gutter' ? 2 : 0) |
    (rl.surface === 'gutter' ? 4 : 0) |
    (rr.surface === 'gutter' ? 8 : 0);

  // Find dominant active gutter zone among contacting wheels
  let activeZone: GutterZone | null = null;
  for (const w of contacts) {
    if (w.gutterZone) {
      activeZone = w.gutterZone;
      break;
    }
  }

  if (!activeZone || wheelMask === 0) {
    return {
      contacts,
      surfaces,
      mode: 'none',
      activeZone: null,
      activeSide: 0,
      wheelMask: 0,
      targetStrength: 0,
      frontHookWeight: 0,
      rearHookWeight: 0,
      suspensionTargetM: 0,
      invalidChannelDrag: 0,
    };
  }

  const side = activeZone.side; // +1 = left inside, -1 = right inside
  const insideFront = side > 0 ? fl : fr;
  const insideRear = side > 0 ? rl : rr;
  const outsideFront = side > 0 ? fr : fl;
  const outsideRear = side > 0 ? rr : rl;

  const frontIn = insideFront.surface === 'gutter' && insideFront.gutterZone?.id === activeZone.id;
  const rearIn = insideRear.surface === 'gutter' && insideRear.gutterZone?.id === activeZone.id;
  const outsideIn = outsideFront.surface === 'gutter' || outsideRear.surface === 'gutter';

  // Excessive deep entry: car center itself pushed past gutter centerline toward wall
  const centerPastTroughMid =
    centerSurf.lateral * side > activeZone.innerEdge + activeZone.width * 0.55;

  const speed = Math.hypot(vx, vz);
  const vF = vx * fx + vz * fz;
  const headingAlignRoad = fx * centerSurf.htx + fz * centerSurf.htz;
  const velAlignRoad =
    speed > 1.5 ? (vx * centerSurf.htx + vz * centerSurf.htz) / speed : headingAlignRoad;

  const invalidReason =
    controlledBrake ||
    outsideIn ||
    centerPastTroughMid ||
    (!frontIn && !rearIn) ||
    headingAlignRoad < 0.5 ||
    velAlignRoad < 0.45 ||
    vF < activeZone.entrySpeedMin * 0.85 ||
    speed < activeZone.entrySpeedMin ||
    speed > activeZone.entrySpeedMax;

  if (invalidReason) {
    const roughDrag = speed > 4 ? 1.5 : 0;
    return {
      contacts,
      surfaces,
      mode: 'invalid',
      activeZone,
      activeSide: side,
      wheelMask,
      targetStrength: 0,
      frontHookWeight: 0,
      rearHookWeight: 0,
      suspensionTargetM: activeZone.depth * 0.45 * vehicle.dimensions.suspensionCompliance,
      invalidChannelDrag: roughDrag,
    };
  }

  // Smooth bell curve across gutter width (centered wheel hooks best; rim grazing hooks progressively softer)
  const troughScore = (w: WheelContactSample): number => {
    const distFromCenter = Math.abs(w.gutterDepthRatio - 0.5) * 2; // 0 at trough center, 1 at edge
    return clamp(1.0 - distFromCenter * 0.35, 0.55, 1.0);
  };

  // Steering exit grace: steering strongly AWAY from the gutter smoothly releases hook instead of fighting player
  const steerInto = steerInput * side;
  const steerReleaseScale =
    steerInto < -0.35 ? clamp(1 - (-steerInto - 0.35) / 0.55, 0.15, 1) : 1.0;

  // Vehicle track-width fairness compensation (wide GT cars retain equal predictable feel)
  const widthFairness = clamp(0.95 + (vehicle.dimensions.trackHalfX - 0.9) * 0.2, 0.9, 1.05);

  let mode: GutterContactMode = 'none';
  let frontHook = 0;
  let rearHook = 0;
  let targetStrength = 0;

  if (frontIn && rearIn) {
    mode = 'both-inside';
    frontHook = insideFront.gutterTransition * troughScore(insideFront);
    rearHook = insideRear.gutterTransition * troughScore(insideRear);
    targetStrength = clamp(
      (frontHook * 0.55 + rearHook * 0.45) * steerReleaseScale * widthFairness,
      0,
      1,
    );
  } else if (frontIn) {
    mode = 'front-only';
    frontHook = insideFront.gutterTransition * troughScore(insideFront) * 0.62;
    rearHook = 0;
    targetStrength = clamp(frontHook * steerReleaseScale * widthFairness, 0, 0.65);
  } else {
    mode = 'rear-only';
    frontHook = 0;
    rearHook = insideRear.gutterTransition * troughScore(insideRear) * 0.38;
    targetStrength = clamp(rearHook * steerReleaseScale * widthFairness, 0, 0.42);
  }

  const suspensionTargetM = clamp(
    activeZone.depth *
      0.68 *
      Math.max(0.35, targetStrength) *
      vehicle.dimensions.suspensionCompliance,
    0,
    0.14,
  );

  return {
    contacts,
    surfaces,
    mode,
    activeZone,
    activeSide: side,
    wheelMask,
    targetStrength,
    frontHookWeight: frontHook * steerReleaseScale,
    rearHookWeight: rearHook * steerReleaseScale,
    suspensionTargetM,
    invalidChannelDrag: 0,
  };
}

/**
 * Physically motivated guardrail collision resolver:
 * - Separates velocity into perpendicular (normal) and parallel (tangential) components
 * - Resolves penetration cleanly using true oriented vehicle body extent against track.barrierOffset
 * - Applies proportionate impact energy loss ONLY on a new impact or meaningful normal re-impact
 * - Uses bounded, timestep-independent tangential friction during persistent scraping (ZERO exponential decay!)
 * - Preserves full steering authority when steering AWAY from the guardrail (ZERO wall sticking!)
 */
export function resolveGuardrailCollision(params: {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  yawRate: number;
  steerInput: number;
  surf: SurfaceSample;
  vehicle: VehicleDefinition;
  track: BuiltTrack;
  dt: number;
  prevContactSide: -1 | 0 | 1;
  prevContactTime: number;
}): GuardrailResolution {
  const {
    x: inX,
    z: inZ,
    vx: inVx,
    vz: inVz,
    yaw,
    yawRate: inYawRate,
    steerInput,
    surf,
    vehicle,
    track,
    dt,
    prevContactSide,
    prevContactTime,
  } = params;

  const barrierOffset = getEffectiveBarrierOffset(track, surf.halfWidth);
  const halfExtent = computeVehicleBarrierHalfExtent(
    yaw,
    surf.htx,
    surf.htz,
    surf.nx,
    surf.nz,
    vehicle,
  );
  const maxLat = Math.max(0.5, barrierOffset - halfExtent);
  const rawPenetration = Math.abs(surf.lateral) - maxLat;
  const sign: 1 | -1 = surf.lateral >= 0 ? 1 : -1;
  const vNormalInto = sign * (inVx * surf.nx + inVz * surf.nz); // > 0 means moving INTO guardrail

  // Continuous-contact hysteresis prevents 1-substep micro-bounce chatter during steady scraping
  // while detaching instantaneously the moment the car rebounds or steers away from the guardrail.
  const continuingContact =
    prevContactSide === sign &&
    rawPenetration >= -0.015 &&
    vNormalInto > -0.05 &&
    steerInput * sign >= -0.05;

  if (rawPenetration <= 0 && !continuingContact) {
    return {
      hit: false,
      side: 0,
      x: inX,
      z: inZ,
      vx: inVx,
      vz: inVz,
      yawRate: inYawRate,
      normalVel: 0,
      tangentVel: 0,
      speedLoss: 0,
      impactSeverity: 0,
      outNormalX: 0,
      outNormalZ: 0,
      contactTime: 0,
    };
  }

  const outNx = -surf.nx * sign; // unit normal pointing back INTO the road
  const outNz = -surf.nz * sign;
  const tx = surf.htx;
  const tz = surf.htz;

  // 1. Controlled positional correction (flush slide on scrape, 4 mm clearance on hard rebound)
  const penetration = Math.max(0, rawPenetration);
  const separationMargin = vNormalInto >= 1.8 ? 0.004 : 0.0005;
  const corrDist = penetration > 0 ? penetration + separationMargin : 0;
  const x = inX + outNx * corrDist;
  const z = inZ + outNz * corrDist;

  // 2. Decompose velocity into perpendicular (into-barrier) and parallel (along-barrier) components
  const preSpeed = Math.hypot(inVx, inVz);
  const vTangent = inVx * tx + inVz * tz;
  const absVT = Math.abs(vTangent);
  const signVT = vTangent >= 0 ? 1 : -1;

  // 3. Resolve perpendicular velocity: flush slide at shallow scrape (< 1.8 m/s), bounded restitution on impact
  let vNormalNew = vNormalInto;
  if (vNormalInto > 0) {
    if (vNormalInto < 1.8) {
      vNormalNew = 0;
    } else {
      const restitution = clamp(0.08 + 0.14 * clamp((vNormalInto - 1.8) / 18, 0, 1), 0.08, 0.22);
      vNormalNew = -restitution * vNormalInto;
    }
  }

  // 4. Differentiate NEW / SIGNIFICANT IMPACT from PERSISTENT SCRAPING (eliminates exponential decay!)
  const isNewContact = prevContactSide !== sign;
  const isSignificantReImpact = vNormalInto > 2.4;
  let nextAbsVT = absVT;
  let impactSeverity = 0;

  if (vNormalInto > 0.35 && (isNewContact || isSignificantReImpact)) {
    const impactAngle = Math.atan2(vNormalInto, Math.max(absVT, 1.0));
    impactSeverity = clamp((vNormalInto - 0.8) / 20, 0.04, 1);

    let impactLossFrac = 0;
    if (vNormalInto < 4.5 && impactAngle < 0.25) {
      // Light shallow grazing brush: preserve almost all tangential momentum (0..3% scrub)
      impactLossFrac = clamp(vNormalInto * 0.006, 0, 0.03);
    } else if (vNormalInto < 12.0) {
      // Moderate side collision: proportionate speed loss (4..20%)
      impactLossFrac = 0.03 + clamp((vNormalInto - 4.0) / 8.0, 0, 1) * 0.17;
    } else {
      // Direct high-energy barrier impact: substantial proportionate speed loss (20..48%)
      impactLossFrac = 0.2 + clamp((vNormalInto - 12.0) / 18.0, 0, 1) * 0.28;
    }

    nextAbsVT = Math.max(0, nextAbsVT * (1 - impactLossFrac));
  }

  // 5. Timestep-aware bounded Coulomb scraping deceleration during persistent barrier contact
  //    At 35 m/s scraping continuously for 1.0s: loses only ~2.5-3.5 m/s (NOT 98.9%!)
  const scrapeDecel = clamp(2.2 + Math.max(0, vNormalInto) * 0.32, 2.2, 7.2);
  nextAbsVT = Math.max(0, nextAbsVT - scrapeDecel * dt);

  const vx = tx * (signVT * nextAbsVT) + surf.nx * (sign * vNormalNew);
  const vz = tz * (signVT * nextAbsVT) + surf.nz * (sign * vNormalNew);
  const postSpeed = Math.hypot(vx, vz);
  const speedLoss = Math.max(0, preSpeed - postSpeed);

  // 6. Preserve player steering recovery away from the guardrail (NEVER trap/stick the car!)
  //    Apply physical front-fender rail-plane deflection when the nose points into the W-beam
  //    so grazing cars glide smoothly parallel along the barrier instead of plowing sideways.
  let yawRate = inYawRate;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const noseIntoWall = sign * (fx * surf.nx + fz * surf.nz); // > 0 means nose angled INTO guardrail
  const steeringAway = steerInput * sign < -0.05;
  const rotatingIntoWall = yawRate * sign > 0;

  if (steeringAway) {
    // Cancel inward rotation only; preserve full steering torque pulling away from the barrier
    if (rotatingIntoWall) {
      yawRate *= Math.exp(-dt * 14);
    }
  } else {
    if (rotatingIntoWall) {
      // Smoothly prevent nose from digging deeper into the guardrail during oblique slide
      yawRate *= Math.exp(-dt * 9.5);
    }
    if (noseIntoWall > 0.015 && vTangent > 2.0) {
      // Bounded fender-contact aligning deflection nudges nose back parallel to steel guardrail
      const alignAccel = clamp(noseIntoWall * 11.0, 0, 5.5);
      yawRate -= sign * alignAccel * dt;
    }
  }

  return {
    hit: true,
    side: sign,
    x,
    z,
    vx,
    vz,
    yawRate,
    normalVel: Math.max(0, vNormalInto),
    tangentVel: nextAbsVT,
    speedLoss,
    impactSeverity,
    outNormalX: outNx,
    outNormalZ: outNz,
    contactTime: isNewContact ? dt : prevContactTime + dt,
  };
}
