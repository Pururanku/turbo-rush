import { ExtrudeGeometry, Shape } from 'three';
import type { VehicleId } from '@turbo-rush/shared';

export interface SculptedCarSpec {
  id: VehicleId;
  width: number;
  length: number;
  wheelRadius: number;
  wheelWidth: number;
  frontAxleZ: number;
  rearAxleZ: number;
  trackHalfX: number;
  hoodY: number;
  roofY: number;
  trunkY: number;
  hasPopUpLights: boolean;
  hasWideFenders: boolean;
  hasQuadTaillights: boolean;
  hasGtWing: boolean;
  hasDualExhaust: boolean;
  hasHoodScoop?: boolean;
  hasRallyWing?: boolean;
  isOpenTop?: boolean;
  spoilerY: number;
  spoilerZ: number;
  spoilerWidth: number;
}

export const SCULPTED_CAR_SPECS: Record<VehicleId, SculptedCarSpec> = {
  hachiro: {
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
    spoilerY: 0.96,
    spoilerZ: -1.96,
    spoilerWidth: 1.66,
  },
  kage: {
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
    spoilerY: 1.12,
    spoilerZ: -2.02,
    spoilerWidth: 1.86,
  },
  raijin: {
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
    spoilerY: 1.07,
    spoilerZ: -2.06,
    spoilerWidth: 1.88,
  },
  kitsune: {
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
    spoilerY: 0.98,
    spoilerZ: -1.98,
    spoilerWidth: 1.76,
  },
  hayate: {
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
    hasHoodScoop: true,
    hasRallyWing: true,
    spoilerY: 1.24,
    spoilerZ: -2.02,
    spoilerWidth: 1.78,
  },
  shiden: {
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
    spoilerY: 1.16,
    spoilerZ: -2.14,
    spoilerWidth: 1.98,
  },
  enso: {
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
    isOpenTop: true,
    spoilerY: 0.92,
    spoilerZ: -1.84,
    spoilerWidth: 1.56,
  },
};

const bodyGeoCache = new Map<VehicleId, ExtrudeGeometry>();
const cabinGeoCache = new Map<VehicleId, ExtrudeGeometry>();

/**
 * Builds a genuine sculpted side-silhouette automotive lower body mesh
 * (rotated so car faces +Z, centered on X).
 */
export function getCarBodyGeometry(id: VehicleId): ExtrudeGeometry {
  const cached = bodyGeoCache.get(id);
  if (cached) return cached;

  const s = SCULPTED_CAR_SPECS[id];
  const halfL = s.length / 2;
  const shape = new Shape();

  if (id === 'hachiro') {
    shape.moveTo(-halfL, 0.24);
    shape.lineTo(halfL - 0.14, 0.22);
    shape.lineTo(halfL, 0.36);
    shape.lineTo(halfL - 0.06, 0.64);
    shape.lineTo(halfL - 0.52, s.hoodY);
    shape.lineTo(0.45, s.hoodY + 0.05);
    shape.lineTo(-halfL + 0.12, s.trunkY);
    shape.lineTo(-halfL, 0.68);
    shape.lineTo(-halfL, 0.24);
  } else if (id === 'kage') {
    shape.moveTo(-halfL, 0.22);
    shape.lineTo(halfL - 0.12, 0.2);
    shape.lineTo(halfL, 0.34);
    shape.quadraticCurveTo(halfL - 0.08, 0.68, halfL - 0.65, s.hoodY);
    shape.lineTo(0.35, s.hoodY + 0.07);
    shape.lineTo(-halfL + 0.2, s.trunkY);
    shape.quadraticCurveTo(-halfL - 0.02, 0.75, -halfL, 0.56);
    shape.lineTo(-halfL, 0.22);
  } else if (id === 'kitsune') {
    // Organic curved rotary sports coupe silhouette
    shape.moveTo(-halfL, 0.21);
    shape.lineTo(halfL - 0.15, 0.2);
    shape.quadraticCurveTo(halfL + 0.04, 0.38, halfL - 0.12, 0.62);
    shape.quadraticCurveTo(halfL - 0.55, s.hoodY + 0.04, 0.32, s.hoodY + 0.07);
    shape.quadraticCurveTo(-0.7, s.trunkY + 0.06, -halfL + 0.18, s.trunkY);
    shape.quadraticCurveTo(-halfL - 0.04, 0.68, -halfL, 0.48);
    shape.lineTo(-halfL, 0.21);
  } else if (id === 'hayate') {
    // Muscular 4-door AWD rally sedan body with upright front nose and boxy trunk
    shape.moveTo(-halfL, 0.26);
    shape.lineTo(halfL - 0.08, 0.24);
    shape.lineTo(halfL, 0.42);
    shape.lineTo(halfL - 0.04, 0.74);
    shape.lineTo(halfL - 0.32, s.hoodY);
    shape.lineTo(0.48, s.hoodY + 0.05);
    shape.lineTo(-halfL + 0.08, s.trunkY);
    shape.lineTo(-halfL, 0.78);
    shape.lineTo(-halfL, 0.26);
  } else if (id === 'shiden') {
    // Low aggressive long-nose Twin-Turbo GT coupe
    shape.moveTo(-halfL, 0.2);
    shape.lineTo(halfL - 0.12, 0.19);
    shape.lineTo(halfL + 0.04, 0.34);
    shape.quadraticCurveTo(halfL - 0.1, 0.64, halfL - 0.85, s.hoodY + 0.03);
    shape.lineTo(0.25, s.hoodY + 0.08);
    shape.lineTo(-halfL + 0.16, s.trunkY + 0.02);
    shape.lineTo(-halfL - 0.02, 0.62);
    shape.lineTo(-halfL, 0.2);
  } else if (id === 'enso') {
    // Compact rounded open-top roadster tub
    shape.moveTo(-halfL, 0.22);
    shape.lineTo(halfL - 0.16, 0.2);
    shape.quadraticCurveTo(halfL + 0.02, 0.38, halfL - 0.14, 0.58);
    shape.quadraticCurveTo(halfL - 0.55, s.hoodY + 0.03, 0.36, s.hoodY + 0.04);
    shape.lineTo(-0.85, s.hoodY + 0.02);
    shape.quadraticCurveTo(-halfL + 0.2, s.trunkY + 0.03, -halfL + 0.06, s.trunkY - 0.02);
    shape.quadraticCurveTo(-halfL - 0.03, 0.58, -halfL, 0.42);
    shape.lineTo(-halfL, 0.22);
  } else {
    // Muscular wide-body GT silhouette (Raijin)
    shape.moveTo(-halfL, 0.24);
    shape.lineTo(halfL - 0.1, 0.22);
    shape.lineTo(halfL, 0.38);
    shape.lineTo(halfL - 0.04, 0.72);
    shape.quadraticCurveTo(halfL - 0.45, s.hoodY + 0.04, 0.42, s.hoodY + 0.07);
    shape.lineTo(-halfL + 0.14, s.trunkY);
    shape.lineTo(-halfL, 0.74);
    shape.lineTo(-halfL, 0.24);
  }

  const extrudeDepth = s.width - 0.16;
  const geo = new ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });

  geo.translate(0, 0, -extrudeDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  bodyGeoCache.set(id, geo);
  return geo;
}

/**
 * Builds the sculpted tapered greenhouse / cabin (or raked roadster windshield for Enso).
 */
export function getCarCabinGeometry(id: VehicleId): ExtrudeGeometry {
  const cached = cabinGeoCache.get(id);
  if (cached) return cached;

  const s = SCULPTED_CAR_SPECS[id];
  const shape = new Shape();

  if (id === 'hachiro') {
    shape.moveTo(-1.72, s.trunkY - 0.04);
    shape.lineTo(0.68, s.hoodY - 0.02);
    shape.lineTo(0.08, s.roofY);
    shape.lineTo(-0.88, s.roofY - 0.02);
    shape.lineTo(-1.72, s.trunkY - 0.04);
  } else if (id === 'kage') {
    shape.moveTo(-1.62, s.trunkY - 0.04);
    shape.lineTo(0.65, s.hoodY - 0.02);
    shape.quadraticCurveTo(0.18, s.roofY, -0.15, s.roofY);
    shape.lineTo(-0.82, s.roofY - 0.03);
    shape.quadraticCurveTo(-1.28, s.roofY - 0.14, -1.62, s.trunkY - 0.04);
  } else if (id === 'kitsune') {
    // Curved teardrop fastback rotary canopy
    shape.moveTo(-1.65, s.trunkY - 0.04);
    shape.lineTo(0.55, s.hoodY - 0.02);
    shape.quadraticCurveTo(0.06, s.roofY + 0.02, -0.35, s.roofY);
    shape.quadraticCurveTo(-1.12, s.roofY - 0.06, -1.65, s.trunkY - 0.04);
  } else if (id === 'hayate') {
    // Full upright 4-door rally sedan greenhouse
    shape.moveTo(-1.42, s.trunkY - 0.04);
    shape.lineTo(0.76, s.hoodY - 0.02);
    shape.lineTo(0.24, s.roofY);
    shape.lineTo(-1.02, s.roofY);
    shape.lineTo(-1.42, s.trunkY - 0.04);
  } else if (id === 'shiden') {
    // Low swept grand tourer fastback canopy
    shape.moveTo(-1.75, s.trunkY - 0.04);
    shape.lineTo(0.45, s.hoodY - 0.01);
    shape.quadraticCurveTo(-0.08, s.roofY, -0.52, s.roofY);
    shape.lineTo(-1.12, s.roofY - 0.04);
    shape.lineTo(-1.75, s.trunkY - 0.04);
  } else if (id === 'enso') {
    // Standalone raked open-top roadster windshield (no roof!)
    shape.moveTo(0.42, s.hoodY - 0.02);
    shape.lineTo(0.54, s.hoodY - 0.02);
    shape.lineTo(0.12, s.roofY);
    shape.lineTo(0.0, s.roofY);
    shape.lineTo(0.42, s.hoodY - 0.02);
  } else {
    // Muscular GT notchback greenhouse (Raijin)
    shape.moveTo(-1.46, s.trunkY - 0.04);
    shape.lineTo(0.66, s.hoodY);
    shape.lineTo(0.06, s.roofY);
    shape.lineTo(-0.92, s.roofY);
    shape.lineTo(-1.46, s.trunkY - 0.04);
  }

  const cabinWidth = s.width * (id === 'hayate' ? 0.8 : 0.76);
  const geo = new ExtrudeGeometry(shape, {
    depth: cabinWidth,
    bevelEnabled: true,
    bevelThickness: id === 'enso' ? 0.03 : 0.07,
    bevelSize: id === 'enso' ? 0.02 : 0.05,
    bevelSegments: 2,
  });

  geo.translate(0, 0, -cabinWidth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  cabinGeoCache.set(id, geo);
  return geo;
}
