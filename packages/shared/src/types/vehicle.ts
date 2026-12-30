export type VehicleId =
  | 'hachiro'
  | 'kage'
  | 'raijin'
  | 'kitsune'
  | 'hayate'
  | 'shiden'
  | 'enso';

export type DrivetrainType = 'FR' | 'AWD';

export interface VehicleStats {
  topSpeed: number; // 1..10 normalized display rating
  acceleration: number;
  handling: number;
  boost: number;
}

export interface VehicleSoundProfile {
  baseFreq: number; // Hz at idle
  harmonicMult: number; // secondary harmonic ratio (rotary=2.5, boxer=1.5, inline=2.0)
  oscType: 'sawtooth' | 'triangle' | 'square';
  turboWhine: number; // 0..1 turbo spool presence
  redlineRpm: number;
}

export interface VehicleInteriorStyle {
  dashColor: string;
  accentColor: string;
  clusterStyle: 'analog-80s' | 'turbo-90s' | 'rally-digital' | 'gt-sport';
  openTop?: boolean;
}

export interface VehicleDimensions {
  bodyWidth: number; // full visual/physical body width (m)
  bodyLength: number; // full visual/physical body length (m)
  frontAxleZ: number; // +forward distance from CG to front axle (m)
  rearAxleZ: number; // -rearward distance from CG to rear axle (m)
  trackHalfX: number; // half wheel track width from CG to wheel contact patch (m)
  wheelRadius: number; // tire outer radius (m)
  suspensionCompliance: number; // 0.8..1.2 relative gutter compression feel
}

export interface VehicleDefinition {
  id: VehicleId;
  name: string;
  jpLabel: string;
  category: string;
  tagline: string;
  drivetrain: DrivetrainType;
  dimensions: VehicleDimensions;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  steerRate: number; // base steering authority scalar
  grip: number; // display reference cornering stiffness
  nitroCapacity: number;
  mass: number;
  angularInertia: number;
  frontGrip: number;
  rearGrip: number;
  maxSteerAngle: number;
  throttleOversteer: number;
  handbrakeRearGrip: number;
  rearRecoveryMult: number;
  driftDragFactor: number;
  hasPopUpLights: boolean;
  soundProfile: VehicleSoundProfile;
  interiorStyle: VehicleInteriorStyle;
  stats: VehicleStats;
}
