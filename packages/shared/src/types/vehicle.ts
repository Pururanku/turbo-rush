export type VehicleId = 'velocity' | 'phantom' | 'titan';

export interface VehicleStats {
  topSpeed: number; // 1..10 normalized display rating
  acceleration: number;
  handling: number;
  nitro: number;
}

export interface VehicleDefinition {
  id: VehicleId;
  name: string;
  tagline: string;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  steerRate: number; // rad/s
  grip: number; // lateral damping coefficient
  nitroCapacity: number;
  mass: number;
  stats: VehicleStats;
}
