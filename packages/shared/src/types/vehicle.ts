export type VehicleId = 'hachiro' | 'kage' | 'raijin';

export interface VehicleStats {
  topSpeed: number; // 1..10 normalized display rating
  acceleration: number;
  handling: number;
  boost: number;
}

export interface VehicleDefinition {
  id: VehicleId;
  name: string;
  jpLabel: string;
  category: string;
  tagline: string;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  steerRate: number; // rad/s
  grip: number; // lateral damping coefficient
  nitroCapacity: number;
  mass: number;
  hasPopUpLights: boolean;
  stats: VehicleStats;
}
