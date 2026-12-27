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
};

const bodyGeoCache = new Map<VehicleId, ExtrudeGeometry>();
const cabinGeoCache = new Map<VehicleId, ExtrudeGeometry>();

/**
 * Builds a genuine sculpted side-silhouette automotive lower body mesh
 * (x = z along car length in 2D shape, rotated so car faces +Z, centered on X).
 */
export function getCarBodyGeometry(id: VehicleId): ExtrudeGeometry {
  const cached = bodyGeoCache.get(id);
  if (cached) return cached;

  const s = SCULPTED_CAR_SPECS[id];
  const halfL = s.length / 2;
  const shape = new Shape();

  if (id === 'hachiro') {
    // Crisp 1980s angular wedge coupe lower body
    shape.moveTo(-halfL, 0.24);
    shape.lineTo(halfL - 0.14, 0.22); // bottom skirt
    shape.lineTo(halfL, 0.36); // front lip
    shape.lineTo(halfL - 0.06, 0.64); // sloped nose
    shape.lineTo(halfL - 0.52, s.hoodY); // wedge hood
    shape.lineTo(0.45, s.hoodY + 0.05); // cowl
    shape.lineTo(-halfL + 0.12, s.trunkY); // beltline to hatch tail
    shape.lineTo(-halfL, 0.68); // rear panel
    shape.lineTo(-halfL, 0.24);
  } else if (id === 'kage') {
    // Sleek low-profile 1990s aerodynamic turbo coupe
    shape.moveTo(-halfL, 0.22);
    shape.lineTo(halfL - 0.12, 0.2);
    shape.lineTo(halfL, 0.34);
    shape.quadraticCurveTo(halfL - 0.08, 0.68, halfL - 0.65, s.hoodY);
    shape.lineTo(0.35, s.hoodY + 0.07);
    shape.lineTo(-halfL + 0.2, s.trunkY);
    shape.quadraticCurveTo(-halfL - 0.02, 0.75, -halfL, 0.56);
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

  // ExtrudeGeometry builds in XY plane extruded along +Z.
  // Rotate +90deg around Y so shape +X -> -Z? Wait: rotating -PI/2 around Y maps:
  // x' = -z, z' = x! So shape +X maps to world +Z (forward!) and shape +Y stays +Y!
  geo.translate(0, 0, -extrudeDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  bodyGeoCache.set(id, geo);
  return geo;
}

/**
 * Builds the sculpted tapered greenhouse / cabin (raked windshield, roofline, C-pillar).
 */
export function getCarCabinGeometry(id: VehicleId): ExtrudeGeometry {
  const cached = cabinGeoCache.get(id);
  if (cached) return cached;

  const s = SCULPTED_CAR_SPECS[id];
  const shape = new Shape();

  if (id === 'hachiro') {
    // Classic 3-door fastback hatchback roofline
    shape.moveTo(-1.72, s.trunkY - 0.04);
    shape.lineTo(0.68, s.hoodY - 0.02);
    shape.lineTo(0.08, s.roofY);
    shape.lineTo(-0.88, s.roofY - 0.02);
    shape.lineTo(-1.72, s.trunkY - 0.04);
  } else if (id === 'kage') {
    // Low sleek teardrop coupe canopy
    shape.moveTo(-1.62, s.trunkY - 0.04);
    shape.lineTo(0.65, s.hoodY - 0.02);
    shape.quadraticCurveTo(0.18, s.roofY, -0.15, s.roofY);
    shape.lineTo(-0.82, s.roofY - 0.03);
    shape.quadraticCurveTo(-1.28, s.roofY - 0.14, -1.62, s.trunkY - 0.04);
  } else {
    // Muscular GT notchback greenhouse
    shape.moveTo(-1.46, s.trunkY - 0.04);
    shape.lineTo(0.66, s.hoodY);
    shape.lineTo(0.06, s.roofY);
    shape.lineTo(-0.92, s.roofY);
    shape.lineTo(-1.46, s.trunkY - 0.04);
  }

  const cabinWidth = s.width * 0.76;
  const geo = new ExtrudeGeometry(shape, {
    depth: cabinWidth,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
  });

  geo.translate(0, 0, -cabinWidth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  cabinGeoCache.set(id, geo);
  return geo;
}
