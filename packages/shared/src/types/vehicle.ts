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
  steerRate: number; // base steering authority scalar
  grip: number; // legacy/display reference cornering stiffness
  nitroCapacity: number;
  mass: number;
  /** Rotational inertia factor (higher = heavier yaw resistance, steadier high-speed cornering) */
  angularInertia: number;
  /** Base front-axle cornering grip multiplier */
  frontGrip: number;
  /** Base rear-axle cornering grip multiplier */
  rearGrip: number;
  /** Maximum front wheel steering lock in radians */
  maxSteerAngle: number;
  /** Rear traction reduction factor under throttle while turning */
  throttleOversteer: number;
  /** Rear grip floor while handbrake is engaged */
  handbrakeRearGrip: number;
  /** Multiplier on rear traction recovery speed */
  rearRecoveryMult: number;
  /** Forward speed bleed multiplier while sliding sideways */
  driftDragFactor: number;
  hasPopUpLights: boolean;
  stats: VehicleStats;
}
