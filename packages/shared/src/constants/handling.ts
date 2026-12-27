export const HANDLING_MODES = ['assisted', 'balanced', 'expert'] as const;
export type HandlingMode = (typeof HANDLING_MODES)[number];

export interface HandlingPresetConfig {
  id: HandlingMode;
  label: string;
  description: string;
  /** Automatic angular stabilization strength opposing excessive slip (0..1) */
  stabilizationStrength: number;
  /** Gentle front-wheel self-aligning countersteer assist during drifts (0..1) */
  countersteerAssist: number;
  /** Base rate (per second) at which degraded rear grip recovers toward 1.0 */
  rearGripRecoveryRate: number;
  /** Maximum soft-clamped drift slip angle in radians before extra spin-out protection kicks in */
  maxSafeSlipRad: number;
  /** Angular velocity damping multiplier */
  yawDamping: number;
  /** Steering input smoothing speed (units/sec) */
  steerSmoothRate: number;
}

export const HANDLING_PRESETS: Record<HandlingMode, HandlingPresetConfig> = {
  assisted: {
    id: 'assisted',
    label: 'Assisted',
    description: 'Forgiving steering, easier drift recovery, moderate stabilization',
    stabilizationStrength: 0.62,
    countersteerAssist: 0.38,
    rearGripRecoveryRate: 1.9,
    maxSafeSlipRad: 0.72, // ~41 deg
    yawDamping: 3.1,
    steerSmoothRate: 7.5,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    description: 'Recommended touge default: natural momentum, controlled oversteer',
    stabilizationStrength: 0.34,
    countersteerAssist: 0.18,
    rearGripRecoveryRate: 1.3,
    maxSafeSlipRad: 0.92, // ~53 deg
    yawDamping: 2.35,
    steerSmoothRate: 6.5,
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    description: 'Minimal stabilization, full throttle & countersteer drift authority',
    stabilizationStrength: 0.12,
    countersteerAssist: 0.05,
    rearGripRecoveryRate: 0.95,
    maxSafeSlipRad: 1.12, // ~64 deg
    yawDamping: 1.75,
    steerSmoothRate: 5.8,
  },
};

export function getHandlingPreset(mode: HandlingMode = 'balanced'): HandlingPresetConfig {
  return HANDLING_PRESETS[mode] ?? HANDLING_PRESETS.balanced;
}
