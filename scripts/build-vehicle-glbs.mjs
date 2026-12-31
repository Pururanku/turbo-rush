/**
 * High-Resolution Parametric Sculpted Automotive GLB Compiler for Turbo Rush: Midnight Pass.
 *
 * Generates 14 genuine glTF 2.0 binary (.glb) vehicle assets (7 hero Near-LOD + 7 Distant-LOD):
 *   - hachiro (1980s angular wedge fastback touge coupe, pop-up headlights)
 *   - kage    (1990s low-slung sleek turbocharged drift coupe, sleek projectors)
 *   - raijin  (Muscular wide-body GT coupe, iconic quad circular LED taillights)
 *   - kitsune (Curvaceous organic rotary teardrop fastback coupe, pop-up lights, aero vents)
 *   - hayate  (4-door AWD rally turbo sedan, hood intercooler scoop, fog lamps, rally wing)
 *   - shiden  (Long-nose wide-hipped twin-turbo GT coupe, quad tails, quad exhaust)
 *   - enso    (Compact curvy open-top roadster, visible sculpted cockpit & chrome roll hoops)
 *
 * Uses double-curved automotive surface lofting with plan-view bumper curvature, coke-bottle
 * waist shaping, semicircular wheel-arch cutouts with flared fender lips & dark inner liners,
 * tapered tumblehome pillars with transparent tinted glass over a sculpted 3D interior,
 * multi-element headlights & taillights, carbon splitters/diffusers, teardrop mirrors,
 * airfoil spoilers, lathed rounded tires, ventilated brake discs & calipers, and 4 sculpted
 * concave alloy wheel styles per car.
 *
 * 100% original geometry compiled cleanly in-repo (MIT License, zero third-party IP).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(__dirname, '../apps/client/public/assets/models/vehicles');
const TEXTURES_DIR = path.resolve(__dirname, '../apps/client/public/assets/textures');
const MANIFEST_PATH = path.resolve(__dirname, '../apps/client/public/assets/manifest.json');
fs.mkdirSync(MODELS_DIR, { recursive: true });

// ─────────────────────────── Math Helpers ───────────────────────────
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Evaluate piecewise linear/smooth-hermite curve from sorted [zNorm (-1..1), val] control points */
function evalProfile(pts, t) {
  if (t <= pts[0][0]) return pts[0][1];
  const last = pts.length - 1;
  if (t >= pts[last][0]) return pts[last][1];
  for (let i = 0; i < last; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t >= t0 && t <= t1) {
      const u = (t - t0) / Math.max(1e-6, t1 - t0);
      // Smooth Catmull-Rom tangent interpolation
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(last, i + 2)];
      const m0 = ((v1 - pPrev[1]) / Math.max(1e-4, t1 - pPrev[0])) * (t1 - t0);
      const m1 = ((pNext[1] - v0) / Math.max(1e-4, pNext[0] - t0)) * (t1 - t0);
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      return h00 * v0 + h10 * m0 + h01 * v1 + h11 * m1;
    }
  }
  return pts[last][1];
}

// ─────────────────────────── Geometry Merging & Primitives ───────────────────────────
function createEmptyMeshData() {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function appendGeometry(target, geo, matrix = null) {
  const g = geo.index ? geo : geo;
  const posAttr = g.getAttribute('position');
  let normAttr = g.getAttribute('normal');
  if (!normAttr) {
    g.computeVertexNormals();
    normAttr = g.getAttribute('normal');
  }
  const uvAttr = g.getAttribute('uv');
  const vOffset = target.positions.length / 3;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normalMat = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    if (matrix) v.applyMatrix4(matrix);
    target.positions.push(v.x, v.y, v.z);

    n.fromBufferAttribute(normAttr, i);
    if (normalMat) n.applyMatrix3(normalMat).normalize();
    target.normals.push(n.x, n.y, n.z);

    if (uvAttr) {
      target.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    } else {
      target.uvs.push(0, 0);
    }
  }

  const idx = g.index;
  if (idx) {
    for (let i = 0; i < idx.count; i++) {
      target.indices.push(vOffset + idx.getX(i));
    }
  } else {
    for (let i = 0; i < posAttr.count; i++) {
      target.indices.push(vOffset + i);
    }
  }
}

function addTransformed(target, geo, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  appendGeometry(target, geo, m);
}

/** Build a smooth lofted mesh from a 2D grid of points [ringIdx][pointIdx] -> [x, y, z] */
function buildLoftGeo(rings, closedU = false, flipWinding = false) {
  const nR = rings.length;
  const nP = rings[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < nR; r++) {
    const vCoord = r / Math.max(1, nR - 1);
    for (let p = 0; p < nP; p++) {
      const uCoord = p / Math.max(1, nP - 1);
      const pt = rings[r][p];
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(uCoord, vCoord);
    }
  }

  const pSegs = closedU ? nP : nP - 1;
  for (let r = 0; r < nR - 1; r++) {
    for (let p = 0; p < pSegs; p++) {
      const pNext = (p + 1) % nP;
      const a = r * nP + p;
      const b = r * nP + pNext;
      const c = (r + 1) * nP + p;
      const d = (r + 1) * nP + pNext;
      if (!flipWinding) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Mirror a single-side loft across X=0 smoothly with matching outward winding */
function appendMirroredLoft(target, rightRings, flipRight = false) {
  const geoR = buildLoftGeo(rightRings, false, flipRight);
  appendGeometry(target, geoR);
  const leftRings = rightRings.map((ring) => ring.map(([x, y, z]) => [-x, y, z]));
  const geoL = buildLoftGeo(leftRings, false, !flipRight);
  appendGeometry(target, geoL);
}

/** Build a smooth curved 3D airfoil wing blade */
function buildAirfoilWingGeo(span, chord, thickness, sweepBack = 0.08, camber = 0.025, archY = 0.03) {
  const nSpan = 16;
  const nProf = 14;
  const rings = [];
  for (let i = 0; i <= nSpan; i++) {
    const s = (i / nSpan) * 2 - 1; // -1..+1 across span
    const x = s * (span / 2);
    const zShift = Math.abs(s) * sweepBack;
    const yShift = (1 - s * s) * archY;
    const ring = [];
    for (let j = 0; j <= nProf; j++) {
      const ang = (j / nProf) * Math.PI * 2;
      const cFrac = (1 - Math.cos(ang)) * 0.5; // 0 leading -> 1 trailing
      const yt =
        thickness *
        0.5 *
        Math.sin(ang) *
        (1 - 0.35 * cFrac);
      const yc = Math.sin(cFrac * Math.PI) * camber;
      const z = (0.5 - cFrac) * chord - zShift;
      const y = yt + yc + yShift;
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }
  return buildLoftGeo(rings, false, false);
}

// ─────────────────────────── 7 Distinct Sculpted JDM Vehicle Blueprints ───────────────────────────
// Exact physics-matched widths, lengths, wheelbases, and radii from SCULPTED_CAR_SPECS!
const VEHICLE_BLUEPRINTS = [
  {
    id: 'hachiro',
    width: 1.78,
    length: 4.32,
    wheelRadius: 0.34,
    wheelWidth: 0.25,
    frontAxleZ: 1.28,
    rearAxleZ: -1.24,
    trackHalfX: 0.87,
    hoodY: 0.78,
    roofY: 1.29,
    trunkY: 0.88,
    hasPopUpLights: true,
    hasWideFenders: false,
    hasQuadTaillights: false,
    hasGtWing: false,
    hasDualExhaust: false,
    hasQuadExhaust: false,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: false,
    isOpenTop: false,
    isFourDoor: false,
    noseRoundness: 0.14, // crisp 1980s angular wedge corners
    tailRoundness: 0.11,
    waistTuck: 0.025,
    fenderFlare: 0.032,
    tumblehome: 0.76,
    caliperColor: [0.82, 0.16, 0.18],
    beltProfile: [
      [-1.0, 0.74], [-0.88, 0.86], [-0.55, 0.88], [0.0, 0.82], [0.45, 0.80], [0.82, 0.72], [0.95, 0.62], [1.0, 0.42],
    ],
    deckProfile: [
      [-1.0, 0.74], [-0.90, 0.89], [-0.65, 0.90], [0.34, 0.84], [0.76, 0.76], [0.93, 0.66], [1.0, 0.44],
    ],
    // [z, y, halfWidthRatio] for greenhouse: rearGlassBottom, rearRoof, frontRoof, windshieldBottom
    cabin: {
      rearBaseZ: -1.78,
      rearRoofZ: -0.92,
      frontRoofZ: 0.08,
      frontBaseZ: 0.72,
      roofWidthRatio: 0.73,
      roofCrown: 0.055,
      fastbackGlass: true,
    },
    spoilerY: 0.96,
    spoilerZ: -1.96,
    spoilerWidth: 1.66,
    taillightStyle: 'retro-bar',
  },
  {
    id: 'kage',
    width: 1.88,
    length: 4.56,
    wheelRadius: 0.35,
    wheelWidth: 0.28,
    frontAxleZ: 1.38,
    rearAxleZ: -1.32,
    trackHalfX: 0.92,
    hoodY: 0.73,
    roofY: 1.21,
    trunkY: 0.83,
    hasPopUpLights: false,
    hasWideFenders: false,
    hasQuadTaillights: false,
    hasGtWing: true,
    hasDualExhaust: false,
    hasQuadExhaust: false,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: false,
    isOpenTop: false,
    isFourDoor: false,
    noseRoundness: 0.22,
    tailRoundness: 0.18,
    waistTuck: 0.048,
    fenderFlare: 0.048,
    tumblehome: 0.74,
    caliperColor: [0.92, 0.64, 0.18],
    beltProfile: [
      [-1.0, 0.70], [-0.88, 0.83], [-0.52, 0.86], [0.0, 0.79], [0.46, 0.77], [0.80, 0.70], [0.94, 0.58], [1.0, 0.38],
    ],
    deckProfile: [
      [-1.0, 0.71], [-0.90, 0.85], [-0.62, 0.86], [0.34, 0.80], [0.76, 0.73], [0.94, 0.61], [1.0, 0.40],
    ],
    cabin: {
      rearBaseZ: -1.62,
      rearRoofZ: -0.80,
      frontRoofZ: 0.08,
      frontBaseZ: 0.74,
      roofWidthRatio: 0.71,
      roofCrown: 0.06,
      fastbackGlass: false,
    },
    spoilerY: 1.12,
    spoilerZ: -2.02,
    spoilerWidth: 1.86,
    taillightStyle: 'swept-twin',
  },
  {
    id: 'raijin',
    width: 2.02,
    length: 4.64,
    wheelRadius: 0.37,
    wheelWidth: 0.32,
    frontAxleZ: 1.38,
    rearAxleZ: -1.36,
    trackHalfX: 0.99,
    hoodY: 0.81,
    roofY: 1.28,
    trunkY: 0.91,
    hasPopUpLights: false,
    hasWideFenders: true,
    hasQuadTaillights: true,
    hasGtWing: false,
    hasDualExhaust: true,
    hasQuadExhaust: false,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: false,
    isOpenTop: false,
    isFourDoor: false,
    noseRoundness: 0.17,
    tailRoundness: 0.14,
    waistTuck: 0.055,
    fenderFlare: 0.075, // muscular sculpted wide-body GT fenders!
    tumblehome: 0.74,
    caliperColor: [0.91, 0.66, 0.22],
    beltProfile: [
      [-1.0, 0.78], [-0.88, 0.91], [-0.52, 0.93], [0.0, 0.86], [0.46, 0.84], [0.80, 0.79], [0.95, 0.68], [1.0, 0.44],
    ],
    deckProfile: [
      [-1.0, 0.80], [-0.90, 0.93], [-0.62, 0.93], [0.36, 0.87], [0.78, 0.82], [0.94, 0.72], [1.0, 0.46],
    ],
    cabin: {
      rearBaseZ: -1.48,
      rearRoofZ: -0.90,
      frontRoofZ: 0.08,
      frontBaseZ: 0.74,
      roofWidthRatio: 0.72,
      roofCrown: 0.055,
      fastbackGlass: false,
    },
    spoilerY: 1.07,
    spoilerZ: -2.06,
    spoilerWidth: 1.88,
    taillightStyle: 'quad-ring',
  },
  {
    id: 'kitsune',
    width: 1.86,
    length: 4.38,
    wheelRadius: 0.34,
    wheelWidth: 0.28,
    frontAxleZ: 1.34,
    rearAxleZ: -1.26,
    trackHalfX: 0.91,
    hoodY: 0.69,
    roofY: 1.18,
    trunkY: 0.82,
    hasPopUpLights: true,
    hasWideFenders: false,
    hasQuadTaillights: false,
    hasGtWing: false,
    hasDualExhaust: true,
    hasQuadExhaust: false,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: true,
    isOpenTop: false,
    isFourDoor: false,
    noseRoundness: 0.28, // ultra-curvaceous organic rotary silhouette!
    tailRoundness: 0.26,
    waistTuck: 0.068,
    fenderFlare: 0.058,
    tumblehome: 0.70,
    caliperColor: [0.88, 0.18, 0.2],
    beltProfile: [
      [-1.0, 0.66], [-0.88, 0.80], [-0.50, 0.86], [0.0, 0.75], [0.46, 0.74], [0.80, 0.68], [0.95, 0.56], [1.0, 0.36],
    ],
    deckProfile: [
      [-1.0, 0.67], [-0.90, 0.82], [-0.60, 0.84], [0.30, 0.75], [0.76, 0.69], [0.94, 0.57], [1.0, 0.38],
    ],
    cabin: {
      rearBaseZ: -1.68,
      rearRoofZ: -0.78,
      frontRoofZ: 0.04,
      frontBaseZ: 0.64,
      roofWidthRatio: 0.68,
      roofCrown: 0.072, // bubble double-dome rotary roof
      fastbackGlass: true,
    },
    spoilerY: 0.98,
    spoilerZ: -1.98,
    spoilerWidth: 1.76,
    taillightStyle: 'smoked-strip',
  },
  {
    id: 'hayate',
    width: 1.9,
    length: 4.5,
    wheelRadius: 0.36,
    wheelWidth: 0.29,
    frontAxleZ: 1.34,
    rearAxleZ: -1.3,
    trackHalfX: 0.93,
    hoodY: 0.84,
    roofY: 1.36,
    trunkY: 0.92,
    hasPopUpLights: false,
    hasWideFenders: true,
    hasQuadTaillights: false,
    hasGtWing: false,
    hasDualExhaust: false,
    hasQuadExhaust: false,
    hasHoodScoop: true,
    hasRallyWing: true,
    hasSideVents: false,
    isOpenTop: false,
    isFourDoor: true,
    noseRoundness: 0.16,
    tailRoundness: 0.14,
    waistTuck: 0.032,
    fenderFlare: 0.068, // boxed rally blister arches
    tumblehome: 0.80,
    caliperColor: [0.92, 0.72, 0.18],
    beltProfile: [
      [-1.0, 0.78], [-0.88, 0.91], [-0.52, 0.92], [0.0, 0.88], [0.48, 0.86], [0.82, 0.82], [0.95, 0.72], [1.0, 0.48],
    ],
    deckProfile: [
      [-1.0, 0.80], [-0.90, 0.93], [-0.66, 0.94], [0.42, 0.89], [0.80, 0.84], [0.95, 0.75], [1.0, 0.50],
    ],
    cabin: {
      rearBaseZ: -1.42,
      rearRoofZ: -0.98,
      frontRoofZ: 0.24,
      frontBaseZ: 0.82,
      roofWidthRatio: 0.79,
      roofCrown: 0.055,
      fastbackGlass: false,
    },
    spoilerY: 1.24,
    spoilerZ: -2.02,
    spoilerWidth: 1.78,
    taillightStyle: 'rally-lamp',
  },
  {
    id: 'shiden',
    width: 2.06,
    length: 4.72,
    wheelRadius: 0.37,
    wheelWidth: 0.33,
    frontAxleZ: 1.44,
    rearAxleZ: -1.36,
    trackHalfX: 1.01,
    hoodY: 0.72,
    roofY: 1.2,
    trunkY: 0.86,
    hasPopUpLights: false,
    hasWideFenders: true,
    hasQuadTaillights: true,
    hasGtWing: true,
    hasDualExhaust: true,
    hasQuadExhaust: true,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: true,
    isOpenTop: false,
    isFourDoor: false,
    noseRoundness: 0.26,
    tailRoundness: 0.22,
    waistTuck: 0.072,
    fenderFlare: 0.088, // aggressive wide-hipped twin-turbo GT
    tumblehome: 0.70,
    caliperColor: [0.88, 0.16, 0.18],
    beltProfile: [
      [-1.0, 0.72], [-0.88, 0.86], [-0.50, 0.90], [0.0, 0.78], [0.44, 0.76], [0.80, 0.69], [0.95, 0.58], [1.0, 0.36],
    ],
    deckProfile: [
      [-1.0, 0.74], [-0.90, 0.88], [-0.60, 0.89], [0.28, 0.79], [0.75, 0.72], [0.94, 0.60], [1.0, 0.38],
    ],
    cabin: {
      rearBaseZ: -1.78,
      rearRoofZ: -0.94,
      frontRoofZ: -0.02,
      frontBaseZ: 0.58,
      roofWidthRatio: 0.69,
      roofCrown: 0.062,
      fastbackGlass: true,
    },
    spoilerY: 1.16,
    spoilerZ: -2.14,
    spoilerWidth: 1.98,
    taillightStyle: 'quad-ring',
  },
  {
    id: 'enso',
    width: 1.74,
    length: 4.02,
    wheelRadius: 0.32,
    wheelWidth: 0.24,
    frontAxleZ: 1.18,
    rearAxleZ: -1.16,
    trackHalfX: 0.85,
    hoodY: 0.68,
    roofY: 1.12,
    trunkY: 0.76,
    hasPopUpLights: true,
    hasWideFenders: false,
    hasQuadTaillights: false,
    hasGtWing: false,
    hasDualExhaust: false,
    hasQuadExhaust: false,
    hasHoodScoop: false,
    hasRallyWing: false,
    hasSideVents: false,
    isOpenTop: true,
    isFourDoor: false,
    noseRoundness: 0.28, // smiling rounded roadster nose
    tailRoundness: 0.26,
    waistTuck: 0.048,
    fenderFlare: 0.045,
    tumblehome: 0.74,
    caliperColor: [0.85, 0.16, 0.18],
    beltProfile: [
      [-1.0, 0.62], [-0.88, 0.74], [-0.52, 0.77], [0.0, 0.70], [0.46, 0.70], [0.80, 0.65], [0.95, 0.54], [1.0, 0.36],
    ],
    deckProfile: [
      [-1.0, 0.64], [-0.90, 0.76], [-0.62, 0.77], [0.36, 0.71], [0.76, 0.66], [0.94, 0.56], [1.0, 0.38],
    ],
    cabin: {
      rearBaseZ: -0.95,
      rearRoofZ: -0.1,
      frontRoofZ: 0.14,
      frontBaseZ: 0.58,
      roofWidthRatio: 0.73,
      roofCrown: 0.045,
      fastbackGlass: false,
    },
    spoilerY: 0.92,
    spoilerZ: -1.84,
    spoilerWidth: 1.56,
    taillightStyle: 'roadster-oval',
  },
];

// ─────────────────────────── Sculpted Body Surface Evaluator ───────────────────────────
function evalBodyMetrics(bp, z) {
  const halfL = bp.length / 2;
  const zn = clamp(z / halfL, -1, 1);

  // Plan-view taper at nose & tail (organic rounded corners, NOT square box ends!)
  let planScale = 1.0;
  if (zn > 1 - bp.noseRoundness * 1.4) {
    const t = clamp((zn - (1 - bp.noseRoundness * 1.4)) / (bp.noseRoundness * 1.4), 0, 1);
    planScale *= 1 - (1 - Math.sqrt(Math.max(0.08, 1 - t * t * 0.88))) * 0.42;
  } else if (zn < -(1 - bp.tailRoundness * 1.4)) {
    const t = clamp((-(1 - bp.tailRoundness * 1.4) - zn) / (bp.tailRoundness * 1.4), 0, 1);
    planScale *= 1 - (1 - Math.sqrt(Math.max(0.12, 1 - t * t * 0.82))) * 0.36;
  }

  // Sculpted fender haunches around front & rear axles + coke-bottle waist between doors
  const frontBump = Math.exp(-Math.pow((z - bp.frontAxleZ) / 0.58, 2));
  const rearBump = Math.exp(-Math.pow((z - bp.rearAxleZ) / 0.64, 2));
  const doorMid = Math.exp(-Math.pow((z - (bp.frontAxleZ + bp.rearAxleZ) * 0.42) / 0.72, 2));

  const halfW =
    (bp.width * 0.5) * planScale +
    bp.fenderFlare * (frontBump * 0.85 + rearBump * 1.1) -
    bp.waistTuck * doorMid;

  const beltY = evalProfile(bp.beltProfile, zn);
  const deckY = evalProfile(bp.deckProfile, zn);
  const floorY =
    0.18 +
    smoothstep(0.74, 1.0, zn) * 0.08 +
    smoothstep(-0.74, -1.0, zn) * 0.09;

  // Semicircular wheel-arch clearance height at this Z
  const rArchF = bp.wheelRadius + 0.075;
  const rArchR = bp.wheelRadius + 0.08;
  const dzF = Math.abs(z - bp.frontAxleZ);
  const dzR = Math.abs(z - bp.rearAxleZ);
  let archCutY = 0;
  let archLipFlare = 0;
  if (dzF < rArchF) {
    archCutY = Math.max(archCutY, bp.wheelRadius + Math.sqrt(Math.max(0, rArchF * rArchF - dzF * dzF)));
    archLipFlare = Math.max(archLipFlare, Math.sin(Math.acos(clamp(dzF / rArchF, 0, 1))) * (bp.hasWideFenders ? 0.048 : 0.028));
  }
  if (dzR < rArchR) {
    archCutY = Math.max(archCutY, bp.wheelRadius + Math.sqrt(Math.max(0, rArchR * rArchR - dzR * dzR)));
    archLipFlare = Math.max(archLipFlare, Math.sin(Math.acos(clamp(dzR / rArchR, 0, 1))) * (bp.hasWideFenders ? 0.056 : 0.032));
  }

  return { halfW, beltY, deckY, floorY, archCutY, archLipFlare, zn };
}

/** Generate dense station Z coordinates concentrated around bumpers & wheel arches */
function buildStationZs(bp, highDetail) {
  const halfL = bp.length / 2;
  const set = new Set();
  const nUniform = highDetail ? 46 : 20;
  for (let i = 0; i <= nUniform; i++) {
    set.add(lerp(-halfL, halfL, i / nUniform));
  }
  // Extra dense samples around front/rear bumpers for smooth rounded bumper curves
  const bumperSteps = highDetail ? 8 : 4;
  for (let i = 1; i < bumperSteps; i++) {
    const t = Math.pow(i / bumperSteps, 1.8);
    set.add(halfL - t * 0.42);
    set.add(-halfL + t * 0.42);
  }
  // Extra dense semicircular samples around both wheel arches for crisp circular arches!
  const archSteps = highDetail ? 14 : 6;
  for (const [axleZ, rArch] of [
    [bp.frontAxleZ, bp.wheelRadius + 0.075],
    [bp.rearAxleZ, bp.wheelRadius + 0.08],
  ]) {
    set.add(axleZ - rArch - 0.04);
    set.add(axleZ + rArch + 0.04);
    for (let i = 0; i <= archSteps; i++) {
      const ang = (i / archSteps) * Math.PI;
      set.add(axleZ + Math.cos(ang) * rArch);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** Compute one right-side sculpted body cross-section ring at station z (bottom-center -> side -> top-center) */
function evalBodyCrossSection(bp, z, offsetOut = 0) {
  const { halfW, beltY, deckY, floorY, archCutY, archLipFlare, zn } = evalBodyMetrics(bp, z);
  const w = halfW + offsetOut;
  const inArch = archCutY > floorY + 0.02;
  const sideBottomY = inArch ? Math.min(archCutY, beltY - 0.09) : floorY;
  const sillInset = inArch ? 0.0 : 0.055;

  // Power-bulge hood crease on forward hood section
  const onHood = smoothstep(0.28, 0.48, zn) * (1 - smoothstep(0.84, 0.96, zn));
  const hoodBulge = onHood * (bp.hasHoodScoop ? 0.032 : 0.022);
  // Open-top roadster cockpit cutout depresses deck inside cabin z-range
  const inRoadsterCockpit =
    bp.isOpenTop && z < bp.cabin.frontBaseZ - 0.06 && z > bp.cabin.rearBaseZ + 0.04;
  const centerTopY = inRoadsterCockpit ? beltY - 0.24 : deckY + 0.038 + hoodBulge;

  // 13 cross-section vertices from bottom floor -> rocker -> door belly -> belt crease -> curved hood/deck -> centerline
  const hSpan = Math.max(0.12, beltY - sideBottomY);
  const lipOut = inArch ? archLipFlare : 0;

  return [
    [0.0, inArch ? floorY : floorY - offsetOut * 0.2, z], // 0: underbody center
    [w * (inArch ? 0.62 : 0.80), floorY, z], // 1: floor edge / wheel well inner base
    [w * (inArch ? 0.96 : 0.93) + lipOut * 0.6, sideBottomY, z], // 2: rocker / wheel arch inner lip
    [w * (1.0 - sillInset * 0.4) + lipOut, sideBottomY + hSpan * 0.14, z], // 3: lower skirt / outer arch flare
    [w * 1.018 + lipOut * 0.85, sideBottomY + hSpan * 0.44, z], // 4: sculpted lower door belly
    [w * 1.022 + lipOut * 0.45, sideBottomY + hSpan * 0.74, z], // 5: upper door convex swell
    [w * 0.995 + lipOut * 0.15, beltY, z], // 6: crisp beltline character shoulder!
    [w * 0.945, beltY + (deckY - beltY) * 0.45 + 0.018, z], // 7: fender top roll-over
    [w * 0.84, deckY + 0.015, z], // 8: hood/trunk edge seam
    [w * 0.62, inRoadsterCockpit ? beltY - 0.16 : deckY + 0.028 + hoodBulge * 0.45, z], // 9: mid hood/deck
    [w * 0.34, inRoadsterCockpit ? beltY - 0.24 : deckY + 0.036 + hoodBulge * 0.95, z], // 10: power-bulge crease
    [0.0, centerTopY + offsetOut * 0.3, z], // 11: center crown
  ];
}

// ─────────────────────────── Complete Vehicle Builder ───────────────────────────
function buildVehicleScene(bp, highDetail = true) {
  const halfL = bp.length / 2;

  // Material bucket mesh accumulators on Chassis
  const buckets = {
    paint: createEmptyMeshData(),
    zoneRoof: createEmptyMeshData(),
    zoneHood: createEmptyMeshData(),
    zoneFrontBumper: createEmptyMeshData(),
    zoneRearBumper: createEmptyMeshData(),
    zoneSideSkirts: createEmptyMeshData(),
    zoneMirrors: createEmptyMeshData(),
    zoneMirrorsTrim: createEmptyMeshData(),
    carbon: createEmptyMeshData(),
    darkTrim: createEmptyMeshData(),
    chrome: createEmptyMeshData(),
    glass: createEmptyMeshData(),
    headlightEmissive: createEmptyMeshData(),
    headlightAmber: createEmptyMeshData(),
    headlightGlass: createEmptyMeshData(),
    brakeLight: createEmptyMeshData(),
    reverseLight: createEmptyMeshData(),
    interior: createEmptyMeshData(),
    interiorAccent: createEmptyMeshData(),
    plateFront: createEmptyMeshData(),
    plateRear: createEmptyMeshData(),
    splitterStock: createEmptyMeshData(),
    diffuserStock: createEmptyMeshData(),
    exhaustStockChrome: createEmptyMeshData(),
    exhaustStockDark: createEmptyMeshData(),
    // Customizer toggles
    vinylTwoToneDark: createEmptyMeshData(),
    vinylTwoToneAccent: createEmptyMeshData(),
    vinylRacingStripe: createEmptyMeshData(),
    vinylTougeDark: createEmptyMeshData(),
    vinylTougeAmber: createEmptyMeshData(),
    spoilerStockPaint: createEmptyMeshData(),
    spoilerStockDark: createEmptyMeshData(),
    spoilerGtCarbon: createEmptyMeshData(),
    spoilerGtAccent: createEmptyMeshData(),
    spoilerDucktailPaint: createEmptyMeshData(),
    popUpLeftPaint: createEmptyMeshData(),
    popUpLeftLens: createEmptyMeshData(),
    popUpRightPaint: createEmptyMeshData(),
    popUpRightLens: createEmptyMeshData(),
    steeringWheel: createEmptyMeshData(),
  };

  // ══════════════════ 1. MAIN SCULPTED MULTI-ZONE BODY SHELL ══════════════════
  // Compute continuous smooth vertex normals ONCE across the entire unified lofted body
  // (and weld centerline X=0 normals horizontally to nx=0) BEFORE partitioning triangles into
  // paintable zones (Hood, Front/Rear Bumpers, Side Skirts, Chassis_Paint). This eliminates
  // per-slice faceting and guarantees liquid-smooth automotive reflections across every panel!
  const zs = buildStationZs(bp, highDetail);
  const bodyRings = zs.map((z) => evalBodyCrossSection(bp, z, 0));
  const leftBodyRings = bodyRings.map((ring) => ring.map(([x, y, z]) => [-x, y, z]));
  const frontBumperZ = bp.frontAxleZ + bp.wheelRadius + 0.08;
  const rearBumperZ = bp.rearAxleZ - bp.wheelRadius - 0.08;
  const hoodStartZ = bp.cabin.frontBaseZ - 0.04;
  const skirtStartZ = bp.rearAxleZ + bp.wheelRadius + 0.07;
  const skirtEndZ = bp.frontAxleZ - bp.wheelRadius - 0.07;

  const fullGeoR = buildLoftGeo(bodyRings, false, true);
  const fullGeoL = buildLoftGeo(leftBodyRings, false, false);

  // Enforce symmetric horizontal tangent across the X=0 spine (p=0 bottom & p=nP-1 top center)
  const nR = bodyRings.length;
  const nP = bodyRings[0].length;
  for (const geo of [fullGeoR, fullGeoL]) {
    const nAttr = geo.getAttribute('normal');
    const pAttr = geo.getAttribute('position');
    for (let i = 0; i < pAttr.count; i++) {
      if (Math.abs(pAttr.getX(i)) < 1e-4) {
        const ny = nAttr.getY(i);
        const nz = nAttr.getZ(i);
        const len = Math.hypot(ny, nz) || 1;
        nAttr.setXYZ(i, 0, ny / len, nz / len);
      }
    }
    nAttr.needsUpdate = true;
  }

  // Copy pre-smoothed indexed vertices & quads from fullGeoR/fullGeoL into each zone bucket
  const zoneVertMapsR = new Map();
  const zoneVertMapsL = new Map();
  const copySmoothQuad = (bucket, geo, vMap, a, b, c, d, flipWinding) => {
    const posAttr = geo.getAttribute('position');
    const normAttr = geo.getAttribute('normal');
    const uvAttr = geo.getAttribute('uv');
    const getVert = (origIdx) => {
      let mapped = vMap.get(origIdx);
      if (mapped === undefined) {
        mapped = bucket.positions.length / 3;
        bucket.positions.push(posAttr.getX(origIdx), posAttr.getY(origIdx), posAttr.getZ(origIdx));
        bucket.normals.push(normAttr.getX(origIdx), normAttr.getY(origIdx), normAttr.getZ(origIdx));
        bucket.uvs.push(uvAttr.getX(origIdx), uvAttr.getY(origIdx));
        vMap.set(origIdx, mapped);
      }
      return mapped;
    };
    const ia = getVert(a);
    const ib = getVert(b);
    const ic = getVert(c);
    const id = getVert(d);
    if (!flipWinding) {
      bucket.indices.push(ia, ic, ib, ib, ic, id);
    } else {
      bucket.indices.push(ia, ib, ic, ib, id, ic);
    }
  };
  const emitCellToBucket = (bucket, r, p) => {
    let mapR = zoneVertMapsR.get(bucket);
    if (!mapR) {
      mapR = new Map();
      zoneVertMapsR.set(bucket, mapR);
    }
    let mapL = zoneVertMapsL.get(bucket);
    if (!mapL) {
      mapL = new Map();
      zoneVertMapsL.set(bucket, mapL);
    }
    const a = r * nP + p;
    const b = r * nP + (p + 1);
    const c = (r + 1) * nP + p;
    const d = (r + 1) * nP + (p + 1);
    copySmoothQuad(bucket, fullGeoR, mapR, a, b, c, d, true);
    copySmoothQuad(bucket, fullGeoL, mapL, a, b, c, d, false);
  };

  for (let r = 0; r < nR - 1; r++) {
    const zMid = (zs[r] + zs[r + 1]) * 0.5;
    const isSkirt = zMid > skirtStartZ && zMid < skirtEndZ;
    const isHood = zMid >= hoodStartZ && zMid < frontBumperZ;
    for (let p = 0; p < nP - 1; p++) {
      let target;
      if (zMid >= frontBumperZ) {
        target = buckets.zoneFrontBumper;
      } else if (zMid <= rearBumperZ) {
        target = buckets.zoneRearBumper;
      } else if (p < 3) {
        target = isSkirt ? buckets.zoneSideSkirts : buckets.paint;
      } else if (p < 8) {
        target = buckets.paint;
      } else {
        target = isHood ? buckets.zoneHood : buckets.paint;
      }
      emitCellToBucket(target, r, p);
    }
  }

  // Close front & rear bumper caps smoothly (assigned to Zone_FrontBumper / Zone_RearBumper!)
  for (const isFront of [true, false]) {
    const endIdx = isFront ? bodyRings.length - 1 : 0;
    const endRing = bodyRings[endIdx];
    const zTip = isFront ? halfL + 0.045 : -halfL - 0.04;
    const capCenterY = (endRing[2][1] + endRing[8][1]) * 0.5;
    const capRings = [
      endRing.map((pt) => [pt[0], pt[1], pt[2]]),
      endRing.map((pt) => [pt[0] * 0.55, lerp(pt[1], capCenterY, 0.35), lerp(pt[2], zTip, 0.72)]),
      endRing.map(() => [0, capCenterY, zTip]),
    ];
    appendMirroredLoft(isFront ? buckets.zoneFrontBumper : buckets.zoneRearBumper, capRings, isFront);
  }

  // Dark recessed wheel-well inner tubs safely tucked inside each wheel arch (never poke through hood!)
  const tubSegs = highDetail ? 16 : 8;
  for (const axleZ of [bp.frontAxleZ, bp.rearAxleZ]) {
    const mAxle = evalBodyMetrics(bp, axleZ);
    const maxSafeR = Math.max(bp.wheelRadius + 0.025, mAxle.beltY - bp.wheelRadius - 0.06);
    const rTub = Math.min(bp.wheelRadius + 0.055, maxSafeR);
    const tubW = bp.wheelWidth + 0.08;
    const wellGeo = new THREE.CylinderGeometry(rTub, rTub, tubW, tubSegs, 1, false, 0, Math.PI);
    wellGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const xCenter = side * (bp.width * 0.5 - tubW * 0.58);
      addTransformed(buckets.darkTrim, wellGeo, [xCenter, bp.wheelRadius, axleZ]);
    }
  }

  // ══════════════════ 2. CONFORMAL 3D VINYL LIVERIES (WRAP SMOOTHLY!) ══════════════════
  // Two-tone lower body rocker panel & crimson pinstripe (classic 80s/90s panda touge trim!)
  {
    const lowerRings = zs.map((z) => {
      const ring = evalBodyCrossSection(bp, z, 0.007);
      return ring.slice(2, 6);
    });
    appendMirroredLoft(buckets.vinylTwoToneDark, lowerRings, true);

    const stripeRings = zs.map((z) => {
      const ring = evalBodyCrossSection(bp, z, 0.009);
      const pLo = ring[5];
      const pHi = [
        lerp(ring[5][0], ring[6][0], 0.34),
        lerp(ring[5][1], ring[6][1], 0.34),
        z,
      ];
      return [pLo, pHi];
    });
    appendMirroredLoft(buckets.vinylTwoToneAccent, stripeRings, true);
  }

  // Racing twin hood/trunk center stripe (conformal to curved hood surface!)
  {
    const hoodZs = zs.filter((z) => z > 0.38 && z < halfL - 0.08);
    if (hoodZs.length >= 2) {
      const stripeRings = hoodZs.map((z) => {
        const { deckY, zn } = evalBodyMetrics(bp, z);
        const bulge = smoothstep(0.28, 0.48, zn) * (1 - smoothstep(0.84, 0.96, zn)) * 0.025;
        const y = deckY + 0.046 + bulge;
        return [
          [0.025, y, z],
          [0.185, y - 0.004, z],
        ];
      });
      appendMirroredLoft(buckets.vinylRacingStripe, stripeRings, false);
    }
  }

  // Touge Club side stripe (conformal door graphics!)
  {
    const doorZs = zs.filter((z) => z > bp.rearAxleZ + 0.36 && z < bp.frontAxleZ - 0.36);
    if (doorZs.length >= 2) {
      const bandRings = doorZs.map((z) => {
        const r = evalBodyCrossSection(bp, z, 0.008);
        return [r[4], r[5]];
      });
      const pinRings = doorZs.map((z) => {
        const r = evalBodyCrossSection(bp, z, 0.01);
        return [
          r[5],
          [lerp(r[5][0], r[6][0], 0.36), lerp(r[5][1], r[6][1], 0.36), z],
        ];
      });
      appendMirroredLoft(buckets.vinylTougeDark, bandRings, true);
      appendMirroredLoft(buckets.vinylTougeAmber, pinRings, true);
    }
  }

  // ══════════════════ 3. SCULPTED GREENHOUSE, PILLARS & TRANSPARENT GLASS ══════════════════
  const cab = bp.cabin;
  const roofHalfW = bp.width * 0.5 * cab.roofWidthRatio;

  if (!bp.isOpenTop) {
    // 3a. Curved arched body-colored roof panel (outward +Y dome curvature!)
    const nRoofZ = highDetail ? 12 : 6;
    const roofRings = [];
    for (let i = 0; i <= nRoofZ; i++) {
      const t = i / nRoofZ;
      const z = lerp(cab.rearRoofZ, cab.frontRoofZ, t);
      const archLong = Math.sin(t * Math.PI) * 0.028;
      const rw = roofHalfW * (1 - Math.pow((t - 0.45) * 0.65, 2) * 0.12);
      const yEdge = bp.roofY - 0.018 + archLong;
      roofRings.push([
        [rw, yEdge - 0.028, z],
        [rw * 0.94, yEdge, z],
        [rw * 0.62, yEdge + cab.roofCrown * 0.72, z],
        [rw * 0.30, yEdge + cab.roofCrown * 0.95, z],
        [0, yEdge + cab.roofCrown, z],
      ]);
    }
    appendMirroredLoft(buckets.zoneRoof, roofRings, true);

    // 3b. Curved transparent front windshield
    const nWs = highDetail ? 8 : 4;
    const baseMFront = evalBodyMetrics(bp, cab.frontBaseZ);
    const wsGlassRings = [];
    for (let i = 0; i <= nWs; i++) {
      const t = i / nWs;
      const z = lerp(cab.frontBaseZ, cab.frontRoofZ, t);
      const wHalf = lerp(baseMFront.halfW * 0.88, roofHalfW * 0.93, t);
      const yBase = lerp(baseMFront.deckY + 0.025, bp.roofY - 0.016, t);
      const bowZ = Math.sin(t * Math.PI) * 0.025 + 0.055;
      wsGlassRings.push([
        [wHalf * 0.95, yBase, z - 0.01],
        [wHalf * 0.62, yBase + 0.018, z + bowZ * 0.68],
        [wHalf * 0.30, yBase + 0.028, z + bowZ * 0.94],
        [0, yBase + 0.032, z + bowZ],
      ]);
    }
    appendMirroredLoft(buckets.glass, wsGlassRings, false);

    // Flush lofted automotive pillars (smooth tapered rectangular/curved strips — ZERO thick pipes!)
    const addFlushPillar = (
      zBotBack,
      zBotFront,
      zTopBack,
      zTopFront,
      inset = 0.0,
      target = buckets.paint,
    ) => {
      const mBack = evalBodyMetrics(bp, zBotBack);
      const mFront = evalBodyMetrics(bp, zBotFront);
      const xB0 = mBack.halfW * 0.91 - inset;
      const yB0 = mBack.beltY + 0.005;
      const xB1 = mFront.halfW * 0.91 - inset;
      const yB1 = mFront.beltY + 0.005;
      const xT0 = roofHalfW * 0.95 - inset;
      const yT0 = bp.roofY - 0.015;
      const xT1 = roofHalfW * 0.95 - inset;
      const yT1 = bp.roofY - 0.015;

      const rings = [];
      for (let s = 0; s <= 4; s++) {
        const t = s / 4;
        const archOut = Math.sin(t * Math.PI) * 0.024;
        const zBack = lerp(zBotBack, zTopBack, t);
        const zFront = lerp(zBotFront, zTopFront, t);
        const xBack = lerp(xB0, xT0, t) + archOut;
        const yBack = lerp(yB0, yT0, t);
        const xFront = lerp(xB1, xT1, t) + archOut;
        const yFront = lerp(yB1, yT1, t);
        // 4-point solid thin shell ribbon around pillar cross-section
        rings.push([
          [xBack - 0.045, yBack, zBack],
          [xBack, yBack, zBack],
          [xFront, yFront, zFront],
          [xFront - 0.045, yFront, zFront],
          [xBack - 0.045, yBack, zBack],
        ]);
      }
      appendMirroredLoft(target, rings, false);
    };

    // Sleek raked A-pillar framing windshield
    addFlushPillar(cab.frontBaseZ - 0.11, cab.frontBaseZ + 0.02, cab.frontRoofZ - 0.08, cab.frontRoofZ + 0.04, 0, buckets.paint);

    // B-pillar (structural painted on 4-door Hayate, sleek dark pillar on 2-door coupes)
    const midCabZ = lerp(cab.rearRoofZ, cab.frontRoofZ, 0.44);
    const bHalf = bp.isFourDoor ? 0.055 : 0.038;
    addFlushPillar(
      midCabZ - bHalf,
      midCabZ + bHalf,
      midCabZ - bHalf * 0.9,
      midCabZ + bHalf * 0.9,
      0.008,
      bp.isFourDoor ? buckets.paint : buckets.darkTrim,
    );

    // Sleek sculpted C-pillar / fastback sail panel flowing smoothly into rear quarter haunch!
    const cSpan = bp.cabin.fastbackGlass ? 0.18 : 0.24;
    addFlushPillar(
      cab.rearBaseZ - 0.02,
      cab.rearBaseZ + cSpan,
      cab.rearRoofZ - 0.02,
      cab.rearRoofZ + cSpan * 0.85,
      0,
      buckets.paint,
    );

    // Curved rear fastback / notchback glass
    const rearM = evalBodyMetrics(bp, cab.rearBaseZ);
    const rearGlassRings = [];
    for (let i = 0; i <= nWs; i++) {
      const t = i / nWs;
      const z = lerp(cab.rearBaseZ, cab.rearRoofZ, t);
      const wHalf = lerp(rearM.halfW * 0.86, roofHalfW * 0.91, t);
      const yBase = lerp(rearM.deckY + 0.025, bp.roofY - 0.016, t);
      const bowZ = -(Math.sin(t * Math.PI) * 0.028 + 0.038);
      rearGlassRings.push([
        [wHalf * 0.93, yBase, z + 0.01],
        [wHalf * 0.60, yBase + 0.018, z + bowZ * 0.65],
        [wHalf * 0.28, yBase + 0.028, z + bowZ * 0.92],
        [0, yBase + 0.032, z + bowZ],
      ]);
    }
    appendMirroredLoft(buckets.glass, rearGlassRings, true);

    // Curved side greenhouse glass (tumblehome curved windows recessed neatly inside A/B/C pillars!)
    const nSide = highDetail ? 10 : 5;
    const sideGlassRings = [];
    for (let i = 0; i <= nSide; i++) {
      const t = i / nSide;
      const zBot = lerp(cab.rearBaseZ + 0.06, cab.frontBaseZ - 0.04, t);
      const zTop = lerp(cab.rearRoofZ, cab.frontRoofZ, t);
      const mBot = evalBodyMetrics(bp, zBot);
      const xBot = mBot.halfW * 0.895;
      const yBot = mBot.beltY + 0.015;
      const xTop = roofHalfW * 0.925;
      const yTop = bp.roofY - 0.024;
      sideGlassRings.push([
        [xBot, yBot, zBot],
        [lerp(xBot, xTop, 0.5) + 0.022, lerp(yBot, yTop, 0.5), lerp(zBot, zTop, 0.5)],
        [xTop, yTop, zTop],
      ]);
    }
    appendMirroredLoft(buckets.glass, sideGlassRings, true);
  } else {
    // Open-top Roadster (Enso): sleek curved raked windshield frame + transparent glass + chrome roll hoops!
    const baseMFront = evalBodyMetrics(bp, cab.frontBaseZ);
    const nWs = highDetail ? 8 : 4;
    const wsRings = [];
    for (let i = 0; i <= nWs; i++) {
      const t = i / nWs;
      const z = lerp(cab.frontBaseZ, cab.frontRoofZ, t);
      const wHalf = lerp(baseMFront.halfW * 0.88, roofHalfW * 0.94, t);
      const y = lerp(baseMFront.deckY + 0.02, bp.roofY, t);
      const bowZ = 0.055;
      wsRings.push([
        [wHalf * 0.95, y, z],
        [wHalf * 0.55, y + 0.018, z + bowZ * 0.72],
        [0, y + 0.026, z + bowZ],
      ]);
    }
    appendMirroredLoft(buckets.glass, wsRings, false);

    // Painted curved windshield surround frame (A-pillars + top header bar)
    const pA0 = new THREE.Vector3(baseMFront.halfW * 0.89, baseMFront.beltY + 0.01, cab.frontBaseZ);
    const pA1 = new THREE.Vector3(roofHalfW * 0.94, bp.roofY, cab.frontRoofZ);
    const dir = new THREE.Vector3().subVectors(pA1, pA0);
    const pillarGeo = new THREE.CylinderGeometry(0.032, 0.038, dir.length(), 8);
    for (const side of [-1, 1]) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3((pA0.x + pA1.x) * 0.5 * side, (pA0.y + pA1.y) * 0.5, (pA0.z + pA1.z) * 0.5),
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dir.x * side, dir.y, dir.z).normalize(),
        ),
        new THREE.Vector3(1, 1, 1),
      );
      appendGeometry(buckets.paint, pillarGeo, m);
    }
    const headerGeo = new THREE.CylinderGeometry(0.032, 0.032, roofHalfW * 1.9, 10);
    headerGeo.rotateZ(Math.PI / 2);
    addTransformed(buckets.paint, headerGeo, [0, bp.roofY + 0.01, cab.frontRoofZ + 0.03]);

    // Polished tubular chrome twin safety roll hoops behind each bucket seat!
    const hoopGeo = new THREE.TorusGeometry(0.175, 0.028, 10, 20, Math.PI);
    for (const sx of [-0.36, 0.36]) {
      addTransformed(buckets.chrome, hoopGeo, [sx, bp.hoodY + 0.16, -0.72]);
      const braceGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8);
      addTransformed(buckets.chrome, braceGeo, [sx, bp.hoodY + 0.05, -0.72]);
    }
  }

  // ══════════════════ 4. DETAILED 3D INTERIOR CABIN (VISIBLE THROUGH GLASS!) ══════════════════
  if (highDetail || bp.isOpenTop) {
    const dashZ = cab.frontBaseZ - 0.16;
    const cabinFloorY = 0.34;
    // Sculpted interior tub floor & center transmission tunnel
    const tubGeo = new THREE.BoxGeometry(bp.width * 0.72, 0.12, 1.38);
    addTransformed(buckets.interior, tubGeo, [0, cabinFloorY, -0.25]);
    const tunnelGeo = new THREE.BoxGeometry(0.24, 0.28, 1.28);
    addTransformed(buckets.interior, tunnelGeo, [0, cabinFloorY + 0.14, -0.2]);
    // Contoured dashboard & instrument binnacle
    const dashGeo = new THREE.BoxGeometry(bp.width * 0.74, 0.22, 0.36);
    addTransformed(buckets.interior, dashGeo, [0, bp.hoodY + 0.02, dashZ]);
    const binnacleGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.38, 12, 1, false, 0, Math.PI);
    binnacleGeo.rotateZ(Math.PI / 2);
    addTransformed(buckets.interior, binnacleGeo, [-0.32, bp.hoodY + 0.12, dashZ]);
    // Gear shifter stalk + metallic shift knob
    addTransformed(buckets.chrome, new THREE.CylinderGeometry(0.012, 0.015, 0.18, 8), [0, cabinFloorY + 0.36, 0.14], [0.15, 0, 0]);
    addTransformed(buckets.chrome, new THREE.SphereGeometry(0.028, 10, 10), [0, cabinFloorY + 0.45, 0.16]);

    // Twin sculpted high-bolster racing bucket seats (left & right!)
    for (const sx of [-0.35, 0.35]) {
      // Seat cushion
      addTransformed(buckets.interior, new THREE.BoxGeometry(0.42, 0.11, 0.44), [sx, cabinFloorY + 0.12, -0.34]);
      // Angled racing seatback
      addTransformed(buckets.interior, new THREE.BoxGeometry(0.40, 0.56, 0.10), [sx, cabinFloorY + 0.42, -0.56], [-0.22, 0, 0]);
      // Side bolsters (thigh & shoulder support!)
      for (const bs of [-1, 1]) {
        addTransformed(buckets.interiorAccent, new THREE.BoxGeometry(0.075, 0.46, 0.14), [sx + bs * 0.20, cabinFloorY + 0.40, -0.51], [-0.22, 0, 0]);
      }
      // Sculpted headrest
      addTransformed(buckets.interior, new THREE.CylinderGeometry(0.095, 0.11, 0.18, 10), [sx, cabinFloorY + 0.74, -0.62], [-0.15, 0, 0]);
    }

    // 3-Spoke Sport Steering Wheel in dedicated SteeringWheel node (RHD side x = -0.32)
    addTransformed(buckets.steeringWheel, new THREE.TorusGeometry(0.155, 0.02, 10, 22), [0, 0, 0]);
    addTransformed(buckets.steeringWheel, new THREE.CylinderGeometry(0.04, 0.04, 0.035, 12), [0, 0, 0], [Math.PI / 2, 0, 0]);
    addTransformed(buckets.steeringWheel, new THREE.BoxGeometry(0.28, 0.022, 0.018), [0, 0, 0]);
    addTransformed(buckets.steeringWheel, new THREE.BoxGeometry(0.024, 0.14, 0.018), [0, -0.07, 0]);
  }

  // ══════════════════ 5. FRONT FASCIA, GRILLE, INTERCOOLER, SPLITTER & HEADLIGHTS ══════════════════
  {
    const fm = evalBodyMetrics(bp, halfL - 0.18);
    // Curved carbon-fiber front chin splitter following nose planform!
    const splitPts = [];
    for (let i = 0; i <= 10; i++) {
      const s = i / 10; // 0 center -> 1 outer corner
      const x = s * (fm.halfW + 0.03);
      const zCurve = halfL + 0.09 - Math.pow(s, 2.2) * (0.28 * (bp.noseRoundness / 0.2));
      splitPts.push([x, zCurve]);
    }
    const splitRings = splitPts.map(([x, zc]) => [
      [x, 0.18, zc - 0.24],
      [x, 0.18, zc],
      [x, 0.225, zc],
      [x, 0.225, zc - 0.24],
    ]);
    appendMirroredLoft(buckets.splitterStock, splitRings, false);

    // Recessed front lower bumper air intake cavity + metallic finned front-mount intercooler!
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(fm.halfW * 1.18, 0.21, 0.12), [0, 0.34, halfL - 0.02]);
    // Brushed aluminum intercooler core + horizontal louvers + end tanks
    addTransformed(buckets.chrome, new THREE.BoxGeometry(fm.halfW * 0.84, 0.15, 0.06), [0, 0.33, halfL + 0.01]);
    for (let fin = -2; fin <= 2; fin++) {
      addTransformed(buckets.darkTrim, new THREE.BoxGeometry(fm.halfW * 0.82, 0.012, 0.07), [0, 0.33 + fin * 0.026, halfL + 0.018]);
    }
    // Side brake-cooling intake ducts in front bumper corners
    for (const side of [-1, 1]) {
      addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.24, 0.13, 0.08), [side * fm.halfW * 0.72, 0.34, halfL - 0.06], [0, side * -0.26, 0]);
    }
    // Front Japanese vanity license plate (outward UV-mapped plane for custom plateText!)
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.35, 0.16, 0.018), [fm.halfW * 0.22, 0.36, halfL + 0.052], [0, 0.08, 0]);
    addTransformed(buckets.plateFront, new THREE.PlaneGeometry(0.34, 0.15), [fm.halfW * 0.22, 0.36, halfL + 0.065], [0, 0.08, 0]);

    // Multi-Element Headlight Assemblies
    if (bp.hasPopUpLights) {
      // Articulated pop-up headlight pods (left & right nodes rotated by CarModel!)
      const buildPod = (paintTarget, lensTarget) => {
        // Sculpted wedge pod shell
        addTransformed(paintTarget, new THREE.BoxGeometry(0.36, 0.14, 0.34), [0, 0.06, 0]);
        addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.32, 0.11, 0.04), [0, 0.06, 0.16]);
        // Glowing glass halogen lens
        addTransformed(lensTarget, new THREE.BoxGeometry(0.29, 0.095, 0.025), [0, 0.06, 0.18]);
      };
      buildPod(buckets.popUpLeftPaint, buckets.popUpLeftLens);
      buildPod(buckets.popUpRightPaint, buckets.popUpRightLens);

      // Flush bumper turn-signal / parking light bars (amber!)
      for (const side of [-1, 1]) {
        const ang = side * -0.22;
        addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.27, 0.075, 0.05), [side * fm.halfW * 0.66, 0.46, halfL - 0.04], [0, ang, 0]);
        addTransformed(buckets.headlightAmber, new THREE.BoxGeometry(0.23, 0.055, 0.03), [side * fm.halfW * 0.66, 0.46, halfL - 0.02], [0, ang, 0]);
      }
    } else {
      // Flush-fitted multi-projector fixed headlight housings seated cleanly across the front fascia!
      const hz = halfL - 0.04;
      const hm = evalBodyMetrics(bp, hz - 0.06);
      for (const side of [-1, 1]) {
        const hx = side * hm.halfW * 0.54;
        const hy = Math.max(0.49, Math.min(hm.beltY - 0.02, bp.hoodY - 0.14));
        const yaw = side * -0.18;
        // Dark smoked reflector housing bucket sitting cleanly proud of bumper slope
        addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.44, 0.135, 0.12), [hx, hy, hz - 0.01], [0, yaw, 0]);
        // Twin chrome projector shroud rings + glowing high/low projector bulbs
        for (const pOff of [-0.095, 0.085]) {
          const px = hx + Math.cos(yaw) * pOff;
          const pz = hz + 0.05 - Math.sin(yaw) * pOff;
          addTransformed(buckets.chrome, new THREE.TorusGeometry(0.042, 0.011, 8, 16), [px, hy, pz], [0, yaw, 0]);
          addTransformed(buckets.headlightEmissive, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 14), [px, hy, pz + 0.006], [Math.PI / 2, 0, -yaw]);
        }
        // Amber corner turn indicator lens
        addTransformed(buckets.headlightAmber, new THREE.BoxGeometry(0.075, 0.105, 0.045), [hx + side * 0.2, hy, hz - 0.02], [0, side * -0.36, 0]);
        // Flush clear polycarbonate outer headlight lens cover
        addTransformed(buckets.headlightGlass, new THREE.BoxGeometry(0.46, 0.142, 0.024), [hx, hy, hz + 0.065], [0, yaw, 0]);
      }

      // Rally AWD round yellow fog lights recessed into bumper corners (Hayate)
      if (bp.hasHoodScoop) {
        for (const side of [-1, 1]) {
          const fx = side * fm.halfW * 0.56;
          addTransformed(buckets.darkTrim, new THREE.CylinderGeometry(0.10, 0.10, 0.07, 16), [fx, 0.34, halfL - 0.01], [Math.PI / 2, 0, 0]);
          addTransformed(buckets.headlightAmber, new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), [fx, 0.34, halfL + 0.02], [Math.PI / 2, 0, 0]);
        }
      }
    }

    // Sculpted Hood Intercooler Scoop (Hayate AWD Rally Sedan)
    if (bp.hasHoodScoop) {
      const scoopRings = [
        [[0.0, bp.hoodY + 0.03, halfL * 0.18], [0.34, bp.hoodY + 0.02, halfL * 0.18]],
        [[0.0, bp.hoodY + 0.14, halfL * 0.44], [0.32, bp.hoodY + 0.12, halfL * 0.44]],
        [[0.0, bp.hoodY + 0.13, halfL * 0.62], [0.30, bp.hoodY + 0.11, halfL * 0.62]],
        [[0.0, bp.hoodY + 0.03, halfL * 0.64], [0.30, bp.hoodY + 0.02, halfL * 0.64]],
      ];
      appendMirroredLoft(buckets.zoneHood, scoopRings, false);
      addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.56, 0.08, 0.05), [0, bp.hoodY + 0.085, halfL * 0.63]);
    }
  }

  // ══════════════════ 6. SCULPTED REAR END, TAILLIGHTS, DIFFUSER & EXHAUSTS ══════════════════
  {
    const rm = evalBodyMetrics(bp, -halfL + 0.16);
    const tailZ = -halfL - 0.025;
    const tailY = bp.trunkY - 0.18;

    // Smoked dark rear taillight garnish panel across trunk
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(rm.halfW * 1.66, 0.19, 0.06), [0, tailY, tailZ + 0.02]);

    // Recessed rear license plate well + UV-mapped rear vanity plate (facing -Z!)
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.48, 0.21, 0.05), [0, 0.46, tailZ + 0.015]);
    addTransformed(buckets.plateRear, new THREE.PlaneGeometry(0.40, 0.17), [0, 0.46, tailZ - 0.022], [0, Math.PI, 0]);

    // Vehicle-specific Multi-Element Taillights (iconic rear recognition in chase camera!)
    if (bp.taillightStyle === 'quad-ring') {
      // Iconic Raijin / Shiden recessed quad circular LED afterburner rings!
      const xs = [-0.66, -0.36, 0.36, 0.66];
      for (const tx of xs) {
        addTransformed(buckets.chrome, new THREE.TorusGeometry(0.095, 0.012, 8, 20), [tx, tailY, tailZ - 0.018]);
        addTransformed(buckets.brakeLight, new THREE.TorusGeometry(0.074, 0.022, 8, 20), [tx, tailY, tailZ - 0.022]);
        addTransformed(buckets.brakeLight, new THREE.CylinderGeometry(0.036, 0.036, 0.02, 14), [tx, tailY, tailZ - 0.016], [Math.PI / 2, 0, 0]);
      }
      addTransformed(buckets.reverseLight, new THREE.BoxGeometry(0.26, 0.055, 0.025), [0, tailY - 0.02, tailZ - 0.018]);
    } else if (bp.taillightStyle === 'retro-bar') {
      // Hachiro 1980s multi-chamber rectangular coupe taillight strip with dark louver ribs
      for (const side of [-1, 1]) {
        addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.48, 0.075, 0.03), [side * rm.halfW * 0.56, tailY + 0.03, tailZ - 0.02]);
        addTransformed(buckets.headlightAmber, new THREE.BoxGeometry(0.18, 0.055, 0.03), [side * rm.halfW * 0.72, tailY - 0.04, tailZ - 0.02]);
        addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.26, 0.055, 0.03), [side * rm.halfW * 0.44, tailY - 0.04, tailZ - 0.02]);
      }
      addTransformed(buckets.reverseLight, new THREE.BoxGeometry(0.32, 0.065, 0.028), [0, tailY, tailZ - 0.018]);
    } else if (bp.taillightStyle === 'smoked-strip') {
      // Kitsune sweeping rotary full-width smoked light-guide bar
      addTransformed(buckets.brakeLight, new THREE.BoxGeometry(rm.halfW * 1.56, 0.042, 0.03), [0, tailY + 0.025, tailZ - 0.022]);
      for (const side of [-1, 1]) {
        addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.38, 0.055, 0.032), [side * rm.halfW * 0.58, tailY - 0.03, tailZ - 0.02]);
      }
      addTransformed(buckets.reverseLight, new THREE.BoxGeometry(0.28, 0.045, 0.025), [0, tailY - 0.04, tailZ - 0.018]);
    } else {
      // Swept twin-bar / rally / roadster multi-element taillights wrapping rear corners
      for (const side of [-1, 1]) {
        const yaw = side * 0.18;
        addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.46, 0.055, 0.035), [side * rm.halfW * 0.58, tailY + 0.035, tailZ - 0.015], [0, yaw, 0]);
        addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.42, 0.048, 0.035), [side * rm.halfW * 0.56, tailY - 0.035, tailZ - 0.015], [0, yaw, 0]);
        addTransformed(buckets.headlightAmber, new THREE.BoxGeometry(0.11, 0.08, 0.035), [side * rm.halfW * 0.80, tailY, tailZ + 0.01], [0, side * 0.38, 0]);
      }
      addTransformed(buckets.reverseLight, new THREE.BoxGeometry(0.28, 0.055, 0.025), [0, tailY, tailZ - 0.018]);
    }

    // Center high-mount LED 3rd brake light strip
    addTransformed(buckets.brakeLight, new THREE.BoxGeometry(0.28, 0.024, 0.025), [0, bp.trunkY + 0.025, -halfL + 0.14]);

    // Multi-fin carbon-fiber aerodynamic rear diffuser (toggled when aftermarket diffuser equipped!)
    addTransformed(buckets.diffuserStock, new THREE.BoxGeometry(rm.halfW * 1.62, 0.16, 0.22), [0, 0.24, tailZ + 0.08]);
    for (const fx of [-0.46, -0.16, 0.16, 0.46]) {
      addTransformed(buckets.diffuserStock, new THREE.BoxGeometry(0.032, 0.15, 0.24), [fx, 0.22, tailZ + 0.05], [0.16, 0, 0]);
    }

    // Angled polished stainless/titanium muffler canisters with dark hollow inner bores (toggleable for aftermarket exhausts!)
    const exhaustXs = bp.hasQuadExhaust
      ? [-0.62, -0.44, 0.44, 0.62]
      : bp.hasDualExhaust
        ? [-0.52, 0.52]
        : [0.54];
    for (const ex of exhaustXs) {
      addTransformed(
        buckets.exhaustStockChrome,
        new THREE.CylinderGeometry(0.058, 0.068, 0.24, 14),
        [ex, 0.23, tailZ - 0.04],
        [Math.PI / 2, 0, ex > 0 ? 0.06 : -0.06],
      );
      addTransformed(
        buckets.exhaustStockDark,
        new THREE.CylinderGeometry(0.044, 0.044, 0.04, 12),
        [ex, 0.23, tailZ - 0.145],
        [Math.PI / 2, 0, ex > 0 ? 0.06 : -0.06],
      );
    }
  }

  // ══════════════════ 7. AERODYNAMIC MIRRORS, HANDLES, SIDE VENTS & WIPERS ══════════════════
  {
    const mirZ = cab.frontBaseZ - 0.22;
    const mirM = evalBodyMetrics(bp, mirZ);
    for (const side of [-1, 1]) {
      // Angled mirror stalk
      addTransformed(
        buckets.zoneMirrorsTrim,
        new THREE.CylinderGeometry(0.016, 0.022, 0.12, 8),
        [side * (mirM.halfW * 0.94), mirM.beltY + 0.04, mirZ],
        [0, 0, side * -0.82],
      );
      // Aerodynamic teardrop mirror housing (elongated sculpted ellipsoid -> Zone_Mirrors!)
      const podGeo = new THREE.SphereGeometry(0.068, 12, 10);
      podGeo.scale(1.45, 0.78, 1.15);
      addTransformed(
        buckets.zoneMirrors,
        podGeo,
        [side * (mirM.halfW * 1.03), mirM.beltY + 0.085, mirZ - 0.01],
        [0, side * -0.15, 0],
      );
      // Reflective rear-facing mirror glass
      addTransformed(
        buckets.zoneMirrorsTrim,
        new THREE.BoxGeometry(0.14, 0.075, 0.012),
        [side * (mirM.halfW * 1.03), mirM.beltY + 0.085, mirZ - 0.082],
        [0, side * -0.15, 0],
      );
      // Flush sculpted door handle
      const hM = evalBodyMetrics(bp, -0.35);
      addTransformed(
        buckets.darkTrim,
        new THREE.BoxGeometry(0.025, 0.036, 0.16),
        [side * (hM.halfW + 0.008), hM.beltY - 0.06, -0.35],
      );
      // Side fender aero vent louver (Kitsune & Shiden)
      if (bp.hasSideVents) {
        const vZ = bp.frontAxleZ - 0.56;
        const vM = evalBodyMetrics(bp, vZ);
        addTransformed(
          buckets.darkTrim,
          new THREE.BoxGeometry(0.03, 0.18, 0.24),
          [side * (vM.halfW + 0.004), 0.50, vZ],
          [0, 0, side * 0.08],
        );
      }
    }

    // Subtle front windshield wiper blades resting at cowl
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.54, 0.018, 0.022), [-0.26, bp.hoodY + 0.055, cab.frontBaseZ + 0.04], [0, 0.12, 0.04]);
    addTransformed(buckets.darkTrim, new THREE.BoxGeometry(0.50, 0.018, 0.022), [0.24, bp.hoodY + 0.055, cab.frontBaseZ + 0.04], [0, 0.12, 0.04]);
  }

  // ══════════════════ 8. SCULPTED AIRFOIL SPOILERS (3 CUSTOMIZER OPTIONS) ══════════════════
  {
    // 8a. Stock / Factory Wing (or WRC tall rally wing for Hayate)
    const stockBlade = buildAirfoilWingGeo(
      bp.spoilerWidth,
      bp.hasRallyWing ? 0.32 : 0.24,
      0.045,
      0.06,
      0.02,
      0.025,
    );
    addTransformed(buckets.spoilerStockPaint, stockBlade, [0, bp.spoilerY, bp.spoilerZ]);
    for (const side of [-1, 1]) {
      const sx = side * bp.spoilerWidth * (bp.hasRallyWing ? 0.46 : 0.38);
      const strutH = bp.hasRallyWing ? 0.34 : 0.18;
      addTransformed(
        bp.hasRallyWing ? buckets.spoilerStockPaint : buckets.spoilerStockDark,
        new THREE.BoxGeometry(0.055, strutH, 0.20),
        [sx, bp.spoilerY - strutH * 0.5, bp.spoilerZ + 0.02],
        [0.14, 0, 0],
      );
      if (bp.hasRallyWing) {
        addTransformed(
          buckets.spoilerStockPaint,
          new THREE.BoxGeometry(0.045, 0.28, 0.38),
          [side * (bp.spoilerWidth * 0.5), bp.spoilerY - 0.05, bp.spoilerZ],
        );
      }
    }

    // 8b. Carbon-Fiber Motorsport GT Wing with Swan-Neck Uprights & Endplates
    const gtBlade = buildAirfoilWingGeo(bp.spoilerWidth + 0.16, 0.34, 0.048, 0.09, 0.032, 0.03);
    addTransformed(buckets.spoilerGtCarbon, gtBlade, [0, bp.spoilerY + 0.15, bp.spoilerZ - 0.03], [-0.08, 0, 0]);
    for (const side of [-1, 1]) {
      addTransformed(
        buckets.spoilerGtCarbon,
        new THREE.BoxGeometry(0.035, 0.34, 0.16),
        [side * bp.spoilerWidth * 0.28, bp.spoilerY - 0.03, bp.spoilerZ],
        [0.18, 0, 0],
      );
      // Aerodynamic curved endplate with crimson accent edge
      addTransformed(
        buckets.spoilerGtAccent,
        new THREE.BoxGeometry(0.024, 0.24, 0.42),
        [side * (bp.spoilerWidth * 0.5 + 0.08), bp.spoilerY + 0.15, bp.spoilerZ - 0.05],
      );
    }

    // 8c. Curved Integrated Trunk Ducktail Spoiler
    const duckBlade = buildAirfoilWingGeo(bp.width * 0.84, 0.22, 0.075, 0.08, 0.03, 0.02);
    addTransformed(buckets.spoilerDucktailPaint, duckBlade, [0, bp.trunkY + 0.05, -halfL + 0.09], [0.42, 0, 0]);
  }

  // ══════════════════ 9. SCULPTED WHEELS, ROUNDED TIRES, BRAKE ROTORS & CALIPERS ══════════════════
  const buildWheelMeshes = (sideSign) => {
    const radSegs = highDetail ? 26 : 12;
    const R = bp.wheelRadius;
    const W = bp.wheelWidth;
    const rimR = R * 0.67;

    // 9a. Lathed realistic rounded-shoulder sport tire (NOT a flat sharp cylinder!)
    const hw = W * 0.5;
    const tireProfile = highDetail
      ? [
          new THREE.Vector2(rimR * 0.96, -hw * 0.88),
          new THREE.Vector2(R * 0.82, -hw * 1.03),
          new THREE.Vector2(R * 0.95, -hw * 0.98),
          new THREE.Vector2(R, -hw * 0.82),
          new THREE.Vector2(R, 0),
          new THREE.Vector2(R, hw * 0.82),
          new THREE.Vector2(R * 0.95, hw * 0.98),
          new THREE.Vector2(R * 0.82, hw * 1.03),
          new THREE.Vector2(rimR * 0.96, hw * 0.88),
        ]
      : [
          new THREE.Vector2(rimR * 0.96, -hw * 0.92),
          new THREE.Vector2(R, -hw * 0.88),
          new THREE.Vector2(R, hw * 0.88),
          new THREE.Vector2(rimR * 0.96, hw * 0.92),
        ];
    const tireGeo = new THREE.LatheGeometry(tireProfile, radSegs);
    tireGeo.rotateZ(Math.PI / 2); // align axle along X!
    const tireData = createEmptyMeshData();
    appendGeometry(tireData, tireGeo);

    // 9b. Deep stepped CNC machined alloy rim barrel + hub + 5 metallic lug nuts
    const barrelProfile = highDetail
      ? [
          new THREE.Vector2(rimR * 0.84, -hw * 0.86),
          new THREE.Vector2(rimR * 1.02, -hw * 0.92),
          new THREE.Vector2(rimR * 0.96, -hw * 0.92),
          new THREE.Vector2(rimR * 0.88, -hw * 0.45),
          new THREE.Vector2(rimR * 0.88, hw * 0.45),
          new THREE.Vector2(rimR * 0.96, hw * 0.92),
          new THREE.Vector2(rimR * 1.02, hw * 0.92),
          new THREE.Vector2(rimR * 0.84, hw * 0.86),
        ]
      : [
          new THREE.Vector2(rimR * 0.88, -hw * 0.88),
          new THREE.Vector2(rimR * 0.98, -hw * 0.88),
          new THREE.Vector2(rimR * 0.98, hw * 0.88),
          new THREE.Vector2(rimR * 0.88, hw * 0.88),
        ];
    const barrelGeo = new THREE.LatheGeometry(barrelProfile, radSegs);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelData = createEmptyMeshData();
    appendGeometry(barrelData, barrelGeo);

    // Center hub + lug nuts (Mat_RimCap center cap + Mat_RimSpoke hub face)
    const hubData = createEmptyMeshData();
    const capData = createEmptyMeshData();
    addTransformed(hubData, new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.30, W * 0.32, highDetail ? 14 : 8), [sideSign * hw * 0.32, 0, 0], [0, 0, Math.PI / 2]);
    addTransformed(capData, new THREE.CylinderGeometry(rimR * 0.14, rimR * 0.15, 0.035, highDetail ? 14 : 8), [sideSign * (hw * 0.52), 0, 0], [0, 0, Math.PI / 2]);
    if (highDetail) {
      for (let l = 0; l < 5; l++) {
        const a = (l / 5) * Math.PI * 2;
        addTransformed(
          hubData,
          new THREE.CylinderGeometry(0.013, 0.013, 0.035, 6),
          [sideSign * (hw * 0.56), Math.cos(a) * rimR * 0.20, Math.sin(a) * rimR * 0.20],
          [0, 0, Math.PI / 2],
        );
      }
    }

    // 8 Distinct Sculpted Concave JDM Alloy Wheel Spoke Designs (all share Mat_RimSpoke for live finish/color!)
    const buildSpokeSet = (count, spokeWidth, dishDepth, opts = {}) => {
      const { ySplit = false, splitAngle = 0.14, innerRing = false, twinParallel = false } = opts;
      const d = createEmptyMeshData();
      const xOuter = sideSign * (hw * (0.80 - dishDepth));
      const xInner = sideSign * (hw * (0.48 - dishDepth * 0.62));
      for (let i = 0; i < count; i++) {
        const baseA = (i / count) * Math.PI * 2;
        const subAngles = ySplit
          ? [baseA - splitAngle, baseA + splitAngle]
          : twinParallel
            ? [baseA - 0.1, baseA + 0.1]
            : [baseA];
        for (const a of subAngles) {
          const aStart = twinParallel ? a : baseA;
          const p0 = new THREE.Vector3(xInner, Math.cos(aStart) * rimR * 0.22, Math.sin(aStart) * rimR * 0.22);
          const p1 = new THREE.Vector3(xOuter, Math.cos(a) * rimR * 0.92, Math.sin(a) * rimR * 0.92);
          const dir = new THREE.Vector3().subVectors(p1, p0);
          const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
          const spGeo = new THREE.BoxGeometry(0.026, dir.length(), spokeWidth);
          const mat = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
          appendGeometry(d, spGeo, mat);
        }
      }
      if (innerRing) {
        addTransformed(
          d,
          new THREE.TorusGeometry(rimR * 0.56, 0.016, 8, 22),
          [sideSign * (hw * (0.64 - dishDepth * 0.7)), 0, 0],
          [0, Math.PI / 2, 0],
        );
      }
      return d;
    };

    const rim5Spoke = buildSpokeSet(5, 0.056, 0.05);
    const rim6Spoke = highDetail ? buildSpokeSet(6, 0.058, 0.11) : rim5Spoke;
    const rimMultiSpoke = highDetail ? buildSpokeSet(10, 0.028, 0.06) : rim5Spoke;
    const rimMesh = highDetail ? buildSpokeSet(7, 0.025, 0.09, { ySplit: true, splitAngle: 0.15 }) : rim5Spoke;
    const rimDeepDish = highDetail ? buildSpokeSet(5, 0.036, 0.36, { twinParallel: true }) : rim5Spoke;
    const rimForged = highDetail ? buildSpokeSet(5, 0.026, 0.08, { ySplit: true, splitAngle: 0.18 }) : rim5Spoke;
    const rimRetroJdm = highDetail ? buildSpokeSet(8, 0.046, 0.18, { innerRing: true }) : rim5Spoke;
    const rimRallyGold = highDetail ? buildSpokeSet(6, 0.062, 0.04, { innerRing: true }) : rim5Spoke;

    // 9c. Stationary Ventilated Brake Rotor Disc + Painted 4-Piston Brake Caliper
    const rotorData = createEmptyMeshData();
    const caliperData = createEmptyMeshData();
    if (highDetail) {
      const rotorR = rimR * 0.78;
      addTransformed(rotorData, new THREE.CylinderGeometry(rotorR, rotorR, 0.026, 20), [sideSign * (-hw * 0.12), 0, 0], [0, 0, Math.PI / 2]);
      addTransformed(
        caliperData,
        new THREE.BoxGeometry(0.075, rotorR * 0.64, rotorR * 0.38),
        [sideSign * (-hw * 0.08), rotorR * 0.22, -rotorR * 0.68],
        [0.32, 0, 0],
      );
    }

    return {
      tireData,
      barrelData,
      hubData,
      capData,
      rim5Spoke,
      rim6Spoke,
      rimMultiSpoke,
      rimMesh,
      rimDeepDish,
      rimForged,
      rimRetroJdm,
      rimRallyGold,
      rotorData,
      caliperData,
    };
  };

  const wheelLeft = buildWheelMeshes(1);
  const wheelRight = buildWheelMeshes(-1);

  // Automated outward-normal mathematical sanity verification on Chassis_Paint!
  let outwardDotSum = 0;
  const pArr = buckets.paint.positions;
  const nArr = buckets.paint.normals;
  for (let i = 0; i < pArr.length; i += 3) {
    outwardDotSum += pArr[i] * nArr[i] + (pArr[i + 1] - 0.55) * nArr[i + 1] + pArr[i + 2] * nArr[i + 2];
  }
  if (outwardDotSum <= 0) {
    throw new Error(`Vehicle ${bp.id} has inverted Chassis_Paint normals (dotSum=${outwardDotSum})`);
  }

  return { bp, buckets, wheelLeft, wheelRight };
}

// ─────────────────────────── Binary glTF 2.0 (.glb) Compiler ───────────────────────────
function exportVehicleToGlb(vehicleScene, outPath) {
  const { bp, buckets, wheelLeft, wheelRight } = vehicleScene;
  const halfL = bp.length / 2;

  // Define PBR materials table (indices referenced by mesh primitives)
  const materials = [
    { name: 'Mat_Paint', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 0
    { name: 'Mat_Carbon', pbrMetallicRoughness: { baseColorFactor: [0.11, 0.12, 0.14, 1], metallicFactor: 0.25, roughnessFactor: 0.38 } }, // 1
    { name: 'Mat_DarkTrim', pbrMetallicRoughness: { baseColorFactor: [0.09, 0.10, 0.12, 1], metallicFactor: 0.15, roughnessFactor: 0.68 } }, // 2
    { name: 'Mat_Chrome', pbrMetallicRoughness: { baseColorFactor: [0.85, 0.88, 0.92, 1], metallicFactor: 0.92, roughnessFactor: 0.16 } }, // 3
    { name: 'Mat_Glass', pbrMetallicRoughness: { baseColorFactor: [0.09, 0.13, 0.18, 0.64], metallicFactor: 0.12, roughnessFactor: 0.06 }, alphaMode: 'BLEND', doubleSided: true }, // 4
    { name: 'Mat_HeadlightEmissive', pbrMetallicRoughness: { baseColorFactor: [1.0, 0.96, 0.85, 1], metallicFactor: 0.1, roughnessFactor: 0.15 }, emissiveFactor: [1.0, 0.95, 0.82] }, // 5
    { name: 'Mat_HeadlightAmber', pbrMetallicRoughness: { baseColorFactor: [0.96, 0.66, 0.18, 1], metallicFactor: 0.1, roughnessFactor: 0.2 }, emissiveFactor: [0.85, 0.52, 0.1] }, // 6
    { name: 'Mat_HeadlightGlass', pbrMetallicRoughness: { baseColorFactor: [0.88, 0.94, 1.0, 0.34], metallicFactor: 0.05, roughnessFactor: 0.04 }, alphaMode: 'BLEND' }, // 7
    { name: 'Mat_BrakeLight', pbrMetallicRoughness: { baseColorFactor: [0.85, 0.12, 0.14, 1], metallicFactor: 0.15, roughnessFactor: 0.2 }, emissiveFactor: [0.75, 0.08, 0.1] }, // 8
    { name: 'Mat_ReverseLight', pbrMetallicRoughness: { baseColorFactor: [0.35, 0.35, 0.38, 1], metallicFactor: 0.1, roughnessFactor: 0.25 } }, // 9
    { name: 'Mat_Interior', pbrMetallicRoughness: { baseColorFactor: [0.11, 0.12, 0.14, 1], metallicFactor: 0.05, roughnessFactor: 0.82 } }, // 10
    { name: 'Mat_InteriorAccent', pbrMetallicRoughness: { baseColorFactor: [0.68, 0.16, 0.18, 1], metallicFactor: 0.08, roughnessFactor: 0.72 } }, // 11
    { name: 'Mat_Plate', pbrMetallicRoughness: { baseColorFactor: [0.94, 0.92, 0.86, 1], metallicFactor: 0.1, roughnessFactor: 0.45 } }, // 12
    { name: 'Mat_AccentRed', pbrMetallicRoughness: { baseColorFactor: [0.85, 0.17, 0.20, 1], metallicFactor: 0.35, roughnessFactor: 0.26 } }, // 13
    { name: 'Mat_AccentAmber', pbrMetallicRoughness: { baseColorFactor: [0.91, 0.67, 0.33, 1], metallicFactor: 0.35, roughnessFactor: 0.26 } }, // 14
    { name: 'Mat_Tire', pbrMetallicRoughness: { baseColorFactor: [0.13, 0.14, 0.16, 1], metallicFactor: 0.02, roughnessFactor: 0.84 } }, // 15
    { name: 'Mat_RimAlloy', pbrMetallicRoughness: { baseColorFactor: [0.82, 0.84, 0.87, 1], metallicFactor: 0.88, roughnessFactor: 0.20 } }, // 16
    { name: 'Mat_RimGold', pbrMetallicRoughness: { baseColorFactor: [0.89, 0.68, 0.26, 1], metallicFactor: 0.86, roughnessFactor: 0.22 } }, // 17
    { name: 'Mat_BrakeRotor', pbrMetallicRoughness: { baseColorFactor: [0.62, 0.64, 0.68, 1], metallicFactor: 0.82, roughnessFactor: 0.34 } }, // 18
    { name: 'Mat_Caliper', pbrMetallicRoughness: { baseColorFactor: [...bp.caliperColor, 1], metallicFactor: 0.52, roughnessFactor: 0.28 } }, // 19
    { name: 'Mat_RimLip', pbrMetallicRoughness: { baseColorFactor: [0.85, 0.88, 0.92, 1], metallicFactor: 0.92, roughnessFactor: 0.16 } }, // 20
    { name: 'Mat_RimCap', pbrMetallicRoughness: { baseColorFactor: [0.10, 0.11, 0.14, 1], metallicFactor: 0.45, roughnessFactor: 0.35 } }, // 21
    { name: 'Mat_ZoneRoof', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 22
    { name: 'Mat_ZoneHood', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 23
    { name: 'Mat_ZoneFrontBumper', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 24
    { name: 'Mat_ZoneRearBumper', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 25
    { name: 'Mat_ZoneSideSkirts', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 26
    { name: 'Mat_ZoneMirrors', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 27
    { name: 'Mat_ZoneSpoiler', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.94, 0.92, 1], metallicFactor: 0.42, roughnessFactor: 0.22 } }, // 28
  ];

  const bufferChunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];
  let totalTriangles = 0;

  function appendBufferView(typedArray, target) {
    // 4-byte alignment per glTF 2.0 spec
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad > 0) {
      bufferChunks.push(Buffer.alloc(pad));
      byteOffset += pad;
    }
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const bvIdx = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.byteLength,
      ...(target ? { target } : {}),
    });
    bufferChunks.push(raw);
    byteOffset += raw.byteLength;
    return bvIdx;
  }

  function addPrimitive(meshData, materialIdx) {
    if (!meshData || meshData.indices.length === 0) return null;
    totalTriangles += meshData.indices.length / 3;

    const posArr = new Float32Array(meshData.positions);
    const normArr = new Float32Array(meshData.normals);
    const uvArr = new Float32Array(meshData.uvs);
    const idxArr = new Uint32Array(meshData.indices);

    // Compute exact POSITION min/max bounds (strictly required by glTF 2.0!)
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArr.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (posArr[i + k] < min[k]) min[k] = posArr[i + k];
        if (posArr[i + k] > max[k]) max[k] = posArr[i + k];
      }
    }

    const posBv = appendBufferView(posArr, 34962);
    const normBv = appendBufferView(normArr, 34962);
    const uvBv = appendBufferView(uvArr, 34962);
    const idxBv = appendBufferView(idxArr, 34963);

    const posAcc = accessors.length;
    accessors.push({ bufferView: posBv, componentType: 5126, count: posArr.length / 3, type: 'VEC3', min, max });
    const normAcc = accessors.length;
    accessors.push({ bufferView: normBv, componentType: 5126, count: normArr.length / 3, type: 'VEC3' });
    const uvAcc = accessors.length;
    accessors.push({ bufferView: uvBv, componentType: 5126, count: uvArr.length / 2, type: 'VEC2' });
    const idxAcc = accessors.length;
    accessors.push({ bufferView: idxBv, componentType: 5125, count: idxArr.length, type: 'SCALAR' });

    return {
      attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc },
      indices: idxAcc,
      material: materialIdx,
    };
  }

  function addMeshNode(name, primList, translation = null) {
    const validPrims = primList.filter(Boolean);
    if (validPrims.length === 0) {
      const idx = nodes.length;
      nodes.push({ name, ...(translation ? { translation } : {}) });
      return idx;
    }
    const meshIdx = meshes.length;
    meshes.push({ name, primitives: validPrims });
    const nodeIdx = nodes.length;
    nodes.push({ name, mesh: meshIdx, ...(translation ? { translation } : {}) });
    return nodeIdx;
  }

  // Chassis sub-nodes (all named clearly for multi-zone painting, customization & animation!)
  const chassisChildren = [];
  chassisChildren.push(addMeshNode('Chassis_Paint', [addPrimitive(buckets.paint, 0)]));
  chassisChildren.push(addMeshNode('Zone_Roof', [addPrimitive(buckets.zoneRoof, 22)]));
  chassisChildren.push(addMeshNode('Zone_Hood', [addPrimitive(buckets.zoneHood, 23)]));
  chassisChildren.push(addMeshNode('Zone_FrontBumper', [addPrimitive(buckets.zoneFrontBumper, 24)]));
  chassisChildren.push(addMeshNode('Zone_RearBumper', [addPrimitive(buckets.zoneRearBumper, 25)]));
  chassisChildren.push(addMeshNode('Zone_SideSkirts', [addPrimitive(buckets.zoneSideSkirts, 26)]));
  chassisChildren.push(
    addMeshNode('Mirrors_Stock', [
      addPrimitive(buckets.zoneMirrors, 27),
      addPrimitive(buckets.zoneMirrorsTrim, 2),
    ]),
  );
  chassisChildren.push(
    addMeshNode('Chassis_Trim', [
      addPrimitive(buckets.carbon, 1),
      addPrimitive(buckets.darkTrim, 2),
      addPrimitive(buckets.chrome, 3),
    ]),
  );
  chassisChildren.push(addMeshNode('Plate_Front', [addPrimitive(buckets.plateFront, 12)]));
  chassisChildren.push(addMeshNode('Plate_Rear', [addPrimitive(buckets.plateRear, 12)]));
  chassisChildren.push(addMeshNode('Splitter_Stock', [addPrimitive(buckets.splitterStock, 1)]));
  chassisChildren.push(addMeshNode('Diffuser_Stock', [addPrimitive(buckets.diffuserStock, 1)]));
  chassisChildren.push(
    addMeshNode('Exhaust_Stock', [
      addPrimitive(buckets.exhaustStockChrome, 3),
      addPrimitive(buckets.exhaustStockDark, 2),
    ]),
  );
  chassisChildren.push(addMeshNode('Glass_Tinted', [addPrimitive(buckets.glass, 4)]));
  chassisChildren.push(
    addMeshNode('Headlights', [
      addPrimitive(buckets.headlightEmissive, 5),
      addPrimitive(buckets.headlightAmber, 6),
      addPrimitive(buckets.headlightGlass, 7),
    ]),
  );
  chassisChildren.push(addMeshNode('BrakeLights', [addPrimitive(buckets.brakeLight, 8)]));
  chassisChildren.push(addMeshNode('ReverseLights', [addPrimitive(buckets.reverseLight, 9)]));
  chassisChildren.push(
    addMeshNode('Interior', [
      addPrimitive(buckets.interior, 10),
      addPrimitive(buckets.interiorAccent, 11),
    ]),
  );
  chassisChildren.push(
    addMeshNode(
      'SteeringWheel',
      [addPrimitive(buckets.steeringWheel, 10)],
      [-0.32, bp.hoodY + 0.08, bp.cabin.frontBaseZ - 0.34],
    ),
  );

  // Vinyl Livery Toggle Nodes
  chassisChildren.push(
    addMeshNode('Vinyl_TwoTone', [
      addPrimitive(buckets.vinylTwoToneDark, 2),
      addPrimitive(buckets.vinylTwoToneAccent, 13),
    ]),
  );
  chassisChildren.push(addMeshNode('Vinyl_RacingStripe', [addPrimitive(buckets.vinylRacingStripe, 13)]));
  chassisChildren.push(
    addMeshNode('Vinyl_TougeSide', [
      addPrimitive(buckets.vinylTougeDark, 2),
      addPrimitive(buckets.vinylTougeAmber, 14),
    ]),
  );

  // Spoiler Toggle Nodes (paintable via Mat_ZoneSpoiler or carbon!)
  chassisChildren.push(
    addMeshNode('Spoiler_Stock', [
      addPrimitive(buckets.spoilerStockPaint, 28),
      addPrimitive(buckets.spoilerStockDark, 2),
    ]),
  );
  chassisChildren.push(
    addMeshNode('Spoiler_GT', [
      addPrimitive(buckets.spoilerGtCarbon, 28),
      addPrimitive(buckets.spoilerGtAccent, 13),
    ]),
  );
  chassisChildren.push(
    addMeshNode('Spoiler_Ducktail', [addPrimitive(buckets.spoilerDucktailPaint, 28)]),
  );

  // Articulated Pop-Up Headlights
  if (bp.hasPopUpLights) {
    chassisChildren.push(
      addMeshNode(
        'PopUp_L',
        [addPrimitive(buckets.popUpLeftPaint, 0), addPrimitive(buckets.popUpLeftLens, 5)],
        [bp.width * 0.31, bp.hoodY - 0.05, halfL - 0.34],
      ),
    );
    chassisChildren.push(
      addMeshNode(
        'PopUp_R',
        [addPrimitive(buckets.popUpRightPaint, 0), addPrimitive(buckets.popUpRightLens, 5)],
        [-bp.width * 0.31, bp.hoodY - 0.05, halfL - 0.34],
      ),
    );
  }

  const chassisIdx = nodes.length;
  nodes.push({ name: 'Chassis', children: chassisChildren });

  // 4 Wheel + Brake Assembly Nodes (exact physics trackHalfX, wheelRadius, frontAxleZ/rearAxleZ!)
  const rootChildren = [chassisIdx];
  const wheelConfigs = [
    { suffix: 'FL', pos: [bp.trackHalfX, bp.wheelRadius, bp.frontAxleZ], isFront: true, wData: wheelLeft },
    { suffix: 'FR', pos: [-bp.trackHalfX, bp.wheelRadius, bp.frontAxleZ], isFront: true, wData: wheelRight },
    { suffix: 'RL', pos: [bp.trackHalfX, bp.wheelRadius, bp.rearAxleZ], isFront: false, wData: wheelLeft },
    { suffix: 'RR', pos: [-bp.trackHalfX, bp.wheelRadius, bp.rearAxleZ], isFront: false, wData: wheelRight },
  ];

  for (const wc of wheelConfigs) {
    const brakeIdx = addMeshNode(`Brake_${wc.suffix}`, [
      addPrimitive(wc.wData.rotorData, 18),
      addPrimitive(wc.wData.caliperData, 19),
    ]);
    const tireNode = addMeshNode(`Tire_${wc.suffix}`, [
      addPrimitive(wc.wData.tireData, 15),
      addPrimitive(wc.wData.barrelData, 20), // Mat_RimLip
      addPrimitive(wc.wData.hubData, 16), // Mat_RimAlloy (spokes & hub)
      addPrimitive(wc.wData.capData, 21), // Mat_RimCap
    ]);
    const r5 = addMeshNode(`Rim_5Spoke_${wc.suffix}`, [addPrimitive(wc.wData.rim5Spoke, 16)]);
    const r6 = addMeshNode(`Rim_6Spoke_${wc.suffix}`, [addPrimitive(wc.wData.rim6Spoke, 16)]);
    const rMu = addMeshNode(`Rim_MultiSpoke_${wc.suffix}`, [addPrimitive(wc.wData.rimMultiSpoke, 16)]);
    const rM = addMeshNode(`Rim_Mesh_${wc.suffix}`, [addPrimitive(wc.wData.rimMesh, 16)]);
    const rD = addMeshNode(`Rim_DeepDish_${wc.suffix}`, [addPrimitive(wc.wData.rimDeepDish, 16)]);
    const rF = addMeshNode(`Rim_Forged_${wc.suffix}`, [addPrimitive(wc.wData.rimForged, 16)]);
    const rR = addMeshNode(`Rim_RetroJdm_${wc.suffix}`, [addPrimitive(wc.wData.rimRetroJdm, 16)]);
    const rG = addMeshNode(`Rim_RallyGold_${wc.suffix}`, [addPrimitive(wc.wData.rimRallyGold, 16)]);

    const wheelSpinIdx = nodes.length;
    nodes.push({ name: `Wheel_${wc.suffix}`, children: [tireNode, r5, r6, rMu, rM, rD, rF, rR, rG] });

    const hubPivotIdx = nodes.length;
    nodes.push({
      name: wc.isFront ? `Steer_${wc.suffix}` : `Axle_${wc.suffix}`,
      translation: wc.pos,
      children: [brakeIdx, wheelSpinIdx],
    });
    rootChildren.push(hubPivotIdx);
  }

  const rootIdx = nodes.length;
  nodes.push({ name: `Vehicle_${bp.id}`, children: rootChildren });

  // Pad binary buffer to 4-byte boundary
  const endPad = (4 - (byteOffset % 4)) % 4;
  if (endPad > 0) {
    bufferChunks.push(Buffer.alloc(endPad));
    byteOffset += endPad;
  }
  const binBuffer = Buffer.concat(bufferChunks);

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'Turbo Rush Parametric Automotive GLB Compiler v2.0',
      copyright: 'Original Project Asset - MIT License (Turbo Rush: Midnight Pass)',
    },
    scene: 0,
    scenes: [{ name: bp.id, nodes: [rootIdx] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.byteLength }],
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPad = (4 - (jsonBuf.byteLength % 4)) % 4;
  if (jsonPad > 0) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]); // space-padded per glTF 2.0
  }

  const totalLen = 12 + 8 + jsonBuf.byteLength + 8 + binBuffer.byteLength;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLen, 8);

  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBuf.byteLength, 0);
  jsonChunkHdr.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(binBuffer.byteLength, 0);
  binChunkHdr.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  const glb = Buffer.concat([header, jsonChunkHdr, jsonBuf, binChunkHdr, binBuffer]);
  fs.writeFileSync(outPath, glb);

  return { bytes: glb.byteLength, triangles: Math.round(totalTriangles), nodes: nodes.length };
}

// ─────────────────────────── Run Compilation & Write Asset Manifest ───────────────────────────
const vehicleEntries = [];
for (const bp of VEHICLE_BLUEPRINTS) {
  const heroPath = path.join(MODELS_DIR, `${bp.id}.glb`);
  const lodPath = path.join(MODELS_DIR, `${bp.id}_lod.glb`);
  const heroInfo = exportVehicleToGlb(buildVehicleScene(bp, true), heroPath);
  const lodInfo = exportVehicleToGlb(buildVehicleScene(bp, false), lodPath);
  vehicleEntries.push({
    id: bp.id,
    heroUrl: `/assets/models/vehicles/${bp.id}.glb`,
    lodUrl: `/assets/models/vehicles/${bp.id}_lod.glb`,
    heroBytes: heroInfo.bytes,
    heroTriangles: heroInfo.triangles,
    lodBytes: lodInfo.bytes,
    lodTriangles: lodInfo.triangles,
    license: 'MIT (Original project-authored parametric GLB)',
  });
  console.log(
    `Compiled ${bp.id.padEnd(8)} | Hero: ${String(heroInfo.triangles).padStart(6)} tris (${(heroInfo.bytes / 1024).toFixed(1)} KB) | LOD: ${String(lodInfo.triangles).padStart(5)} tris (${(lodInfo.bytes / 1024).toFixed(1)} KB)`,
  );
}

const textureEntries = fs
  .readdirSync(TEXTURES_DIR)
  .filter((f) => f.endsWith('.png'))
  .sort()
  .map((f) => ({
    file: f,
    url: `/assets/textures/${f}`,
    bytes: fs.statSync(path.join(TEXTURES_DIR, f)).size,
    license: 'MIT (Original project-synthesized PBR texture)',
  }));

const manifestDoc = {
  version: '2.0.0',
  generatedAt: new Date().toISOString(),
  license: 'MIT',
  vehicles: vehicleEntries,
  textures: textureEntries,
};
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifestDoc, null, 2));
console.log(`\nWrote asset manifest to ${MANIFEST_PATH}`);
