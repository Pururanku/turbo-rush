import type { VehicleDefinition, VehicleId } from '../types/vehicle';

export const VEHICLES: Record<VehicleId, VehicleDefinition> = {
  velocity: {
    id: 'velocity',
    name: 'Velocity',
    tagline: 'Balanced arcade precision',
    maxSpeed: 52,
    accel: 22,
    steerRate: 2.2,
    grip: 8.0,
    nitroCapacity: 100,
    mass: 1.0,
    stats: {
      topSpeed: 7,
      acceleration: 7,
      handling: 7,
      nitro: 7,
    },
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    tagline: 'Razor-sharp straight-line speed',
    maxSpeed: 55,
    accel: 18,
    steerRate: 1.9,
    grip: 6.2,
    nitroCapacity: 85,
    mass: 0.9,
    stats: {
      topSpeed: 10,
      acceleration: 5,
      handling: 5,
      nitro: 5,
    },
  },
  titan: {
    id: 'titan',
    name: 'Titan',
    tagline: 'Heavy grip and massive boost tank',
    maxSpeed: 50.5,
    accel: 25,
    steerRate: 2.45,
    grip: 10.5,
    nitroCapacity: 120,
    mass: 1.4,
    stats: {
      topSpeed: 5,
      acceleration: 9,
      handling: 10,
      nitro: 10,
    },
  },
};

export const VEHICLE_LIST: readonly VehicleDefinition[] = [
  VEHICLES.velocity,
  VEHICLES.phantom,
  VEHICLES.titan,
];

export function getVehicleDef(id: VehicleId): VehicleDefinition {
  return VEHICLES[id];
}
