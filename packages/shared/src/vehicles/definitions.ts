import type { VehicleDefinition, VehicleId } from '../types/vehicle';

export const VEHICLES: Record<VehicleId, VehicleDefinition> = {
  hachiro: {
    id: 'hachiro',
    name: 'Hachiro',
    jpLabel: '八郎 GT-S',
    category: 'Lightweight Touge Coupe',
    tagline: 'Featherweight 1980s rear-drive balance built for mountain hairpins',
    maxSpeed: 50.5,
    accel: 23.0,
    steerRate: 2.5,
    grip: 9.2,
    nitroCapacity: 105,
    mass: 0.92,
    hasPopUpLights: true,
    stats: {
      topSpeed: 6,
      acceleration: 8,
      handling: 10,
      boost: 7,
    },
  },
  kage: {
    id: 'kage',
    name: 'Kage',
    jpLabel: '影 TURBO-R',
    category: 'Turbocharged Drift Coupe',
    tagline: 'Low-slung turbocharged coupe tuned for explosive corner-exit drifts',
    maxSpeed: 52.5,
    accel: 24.0,
    steerRate: 2.3,
    grip: 7.4,
    nitroCapacity: 115,
    mass: 1.05,
    hasPopUpLights: false,
    stats: {
      topSpeed: 8,
      acceleration: 9,
      handling: 8,
      boost: 9,
    },
  },
  raijin: {
    id: 'raijin',
    name: 'Raijin',
    jpLabel: '雷神 GT-W',
    category: 'Wide-Body Grand Tourer',
    tagline: 'High-output wide-body mountain express with relentless straight-line grip',
    maxSpeed: 54.5,
    accel: 20.0,
    steerRate: 2.05,
    grip: 8.6,
    nitroCapacity: 90,
    mass: 1.28,
    hasPopUpLights: false,
    stats: {
      topSpeed: 10,
      acceleration: 7,
      handling: 7,
      boost: 6,
    },
  },
};

export const VEHICLE_LIST: readonly VehicleDefinition[] = [
  VEHICLES.hachiro,
  VEHICLES.kage,
  VEHICLES.raijin,
];

export function getVehicleDef(id: VehicleId): VehicleDefinition {
  return VEHICLES[id] ?? VEHICLES.hachiro;
}
