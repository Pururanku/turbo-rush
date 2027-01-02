import { clamp } from '../utilities/math';

export const STEERING_PRESET_IDS = ['smooth', 'balanced', 'responsive'] as const;
export type SteeringPresetId = (typeof STEERING_PRESET_IDS)[number];

/**
 * Player-configurable steering preferences.
 * Every numeric field is strictly clamped by server-authoritative STEERING_LIMITS
 * so personal keyboard feel preferences can NEVER grant unfair maximum steering angle,
 * extra tire grip, or instantaneous direction teleportation in competitive multiplayer.
 */
export interface SteeringSettings {
  preset: SteeringPresetId | 'custom';
  /** Fine-control sensitivity & non-linear center curve shaping (0.60..1.30, default 1.00) */
  sensitivity: number;
  /** Steering engagement & reversal ramp speed multiplier (0.60..1.40, default 1.00) */
  responseSpeed: number;
  /** Steering return-to-neutral speed multiplier on key release (0.65..1.45, default 1.05) */
  returnSpeed: number;
  /** High-speed steering stabilization strength (0.35..1.00, default 0.78) */
  highSpeedAssist: number;
}

export interface SteeringPresetDef extends SteeringSettings {
  preset: SteeringPresetId;
  label: string;
  description: string;
}

export const STEERING_LIMITS = {
  sensitivity: { min: 0.6, max: 1.3 },
  responseSpeed: { min: 0.6, max: 1.4 },
  returnSpeed: { min: 0.65, max: 1.45 },
  highSpeedAssist: { min: 0.35, max: 1.0 },
} as const;

export const STEERING_PRESETS: Record<SteeringPresetId, SteeringPresetDef> = {
  smooth: {
    preset: 'smooth',
    label: 'Smooth',
    description: 'Forgiving, gradual steering for keyboard users and beginners',
    sensitivity: 0.78,
    responseSpeed: 0.75,
    returnSpeed: 0.92,
    highSpeedAssist: 0.92,
  },
  balanced: {
    preset: 'balanced',
    label: 'Balanced',
    description: 'Recommended default with progressive precision and crisp countersteering',
    sensitivity: 1.0,
    responseSpeed: 1.0,
    returnSpeed: 1.05,
    highSpeedAssist: 0.78,
  },
  responsive: {
    preset: 'responsive',
    label: 'Responsive',
    description: 'Faster turn-in and sharper response for experienced touge drivers',
    sensitivity: 1.2,
    responseSpeed: 1.28,
    returnSpeed: 1.25,
    highSpeedAssist: 0.58,
  },
};

export const DEFAULT_STEERING_SETTINGS: SteeringSettings = {
  preset: STEERING_PRESETS.balanced.preset,
  sensitivity: STEERING_PRESETS.balanced.sensitivity,
  responseSpeed: STEERING_PRESETS.balanced.responseSpeed,
  returnSpeed: STEERING_PRESETS.balanced.returnSpeed,
  highSpeedAssist: STEERING_PRESETS.balanced.highSpeedAssist,
};

/**
 * Core deterministic keyboard/analog progressive steering tuning constants
 * shared identically by client prediction and authoritative server simulation.
 */
export const STEERING_TUNING = {
  /** Engagement speed (units/sec) at low speed when holding A/D from neutral */
  engageRateLowSpeed: 3.85,
  /** Engagement speed (units/sec) at top speed for calm high-speed lane corrections */
  engageRateHighSpeed: 2.75,
  /** Return-to-neutral speed (units/sec) at low speed on key release */
  returnRateLowSpeed: 5.0,
  /** Return-to-neutral speed (units/sec) at high speed on key release */
  returnRateHighSpeed: 6.2,
  /** Direction-change speed (units/sec) when reversing from left<->right */
  directionChangeRate: 7.6,
  /** Extra countersteer response speed (units/sec) when catching an active drift */
  countersteerResponseRate: 9.2,
  /** Speed fraction where high-speed steering taper begins */
  speedTaperStartFrac: 0.14,
  /** Speed fraction where high-speed steering taper reaches full strength */
  speedTaperEndFrac: 1.0,
  /** Minimum high-speed steering reduction (even at lowest highSpeedAssist = 0.35) */
  minHighSpeedReduction: 0.45,
  /** Maximum high-speed steering reduction (at highest highSpeedAssist = 1.00) */
  maxHighSpeedReduction: 0.62,
  /** Expanded authority cap during active drifting / countersteering so drifts stay controllable */
  driftAuthorityCeiling: 0.9,
} as const;

export function isSteeringPresetId(value: unknown): value is SteeringPresetId {
  return (
    typeof value === 'string' &&
    (STEERING_PRESET_IDS as readonly string[]).includes(value)
  );
}

export function getSteeringPreset(id: SteeringPresetId): SteeringSettings {
  const p = STEERING_PRESETS[id] ?? STEERING_PRESETS.balanced;
  return {
    preset: p.preset,
    sensitivity: p.sensitivity,
    responseSpeed: p.responseSpeed,
    returnSpeed: p.returnSpeed,
    highSpeedAssist: p.highSpeedAssist,
  };
}

export function detectSteeringPreset(
  s: Pick<SteeringSettings, 'sensitivity' | 'responseSpeed' | 'returnSpeed' | 'highSpeedAssist'>,
): SteeringPresetId | 'custom' {
  for (const id of STEERING_PRESET_IDS) {
    const p = STEERING_PRESETS[id];
    if (
      Math.abs(s.sensitivity - p.sensitivity) < 0.015 &&
      Math.abs(s.responseSpeed - p.responseSpeed) < 0.015 &&
      Math.abs(s.returnSpeed - p.returnSpeed) < 0.015 &&
      Math.abs(s.highSpeedAssist - p.highSpeedAssist) < 0.015
    ) {
      return id;
    }
  }
  return 'custom';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Strictly validates and clamps any untrusted client/storage steering payload
 * into server-authorized competitive bounds.
 */
export function sanitizeSteeringSettings(raw: unknown): SteeringSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_STEERING_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const base = isSteeringPresetId(obj.preset)
    ? getSteeringPreset(obj.preset)
    : DEFAULT_STEERING_SETTINGS;

  const numOr = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val) ? round2(clamp(val, min, max)) : fallback;

  const sensitivity = numOr(
    obj.sensitivity,
    base.sensitivity,
    STEERING_LIMITS.sensitivity.min,
    STEERING_LIMITS.sensitivity.max,
  );
  const responseSpeed = numOr(
    obj.responseSpeed,
    base.responseSpeed,
    STEERING_LIMITS.responseSpeed.min,
    STEERING_LIMITS.responseSpeed.max,
  );
  const returnSpeed = numOr(
    obj.returnSpeed,
    base.returnSpeed,
    STEERING_LIMITS.returnSpeed.min,
    STEERING_LIMITS.returnSpeed.max,
  );
  const highSpeedAssist = numOr(
    obj.highSpeedAssist,
    base.highSpeedAssist,
    STEERING_LIMITS.highSpeedAssist.min,
    STEERING_LIMITS.highSpeedAssist.max,
  );

  return {
    preset: detectSteeringPreset({ sensitivity, responseSpeed, returnSpeed, highSpeedAssist }),
    sensitivity,
    responseSpeed,
    returnSpeed,
    highSpeedAssist,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministically advances the vehicle's smoothed steering state toward targetSteer (-1..1),
 * applying separate engagement, return-to-center, direction-change, and drift-countersteer rates.
 */
export function stepProgressiveSteering(
  currentSteer: number,
  targetSteer: number,
  speedNorm: number,
  absSlipRad: number,
  vLat: number,
  dt: number,
  settings: SteeringSettings,
  handlingRateScale = 1.0,
): number {
  const target = clamp(targetSteer, -1, 1);
  const diff = target - currentSteer;
  if (Math.abs(diff) < 1e-6) return target;

  const sBlend = smoothstep(0.15, 0.95, clamp(speedNorm, 0, 1));
  const isReversingDirection = target * currentSteer < -1e-4;
  const isReturningToNeutral =
    Math.abs(target) < Math.abs(currentSteer) && !isReversingDirection;
  const isCountersteeringDrift =
    absSlipRad > 0.12 && Math.abs(vLat) > 1.8 && target * vLat < 0;

  let rate: number;
  if (isCountersteeringDrift) {
    // Immediate, confident countersteer authority during active slides
    rate = STEERING_TUNING.countersteerResponseRate * settings.responseSpeed;
  } else if (isReversingDirection) {
    // Crisp left<->right transitions without sluggish cross-zero lag
    rate = STEERING_TUNING.directionChangeRate * settings.responseSpeed;
  } else if (isReturningToNeutral) {
    // Clean, predictable recentering on key release
    const baseReturn =
      STEERING_TUNING.returnRateLowSpeed +
      (STEERING_TUNING.returnRateHighSpeed - STEERING_TUNING.returnRateLowSpeed) * sBlend;
    rate = baseReturn * settings.returnSpeed;
  } else {
    // Gradual, speed-tapered engagement so brief A/D taps give fine corrections
    const baseEngage =
      STEERING_TUNING.engageRateLowSpeed +
      (STEERING_TUNING.engageRateHighSpeed - STEERING_TUNING.engageRateLowSpeed) * sBlend;
    rate = baseEngage * settings.responseSpeed;
  }

  const maxDelta = rate * handlingRateScale * dt;
  const next =
    Math.abs(diff) <= maxDelta ? target : currentSteer + Math.sign(diff) * maxDelta;
  if (Math.abs(target) < 1e-4 && Math.abs(next) < 0.008) {
    return 0;
  }
  return clamp(next, -1, 1);
}

/**
 * Computes the effective front-wheel steering angle (radians) from smoothed steerInput,
 * combining:
 * 1. Non-linear progressive center precision curve (fine taps, full sustained lock).
 * 2. Smooth continuous speed-dependent steering reduction (high-speed stability).
 * 3. Drift-aware authority expansion (full countersteering & drift modulation).
 */
export function computeEffectiveSteerAngle(
  steerInput: number,
  maxSteerAngle: number,
  speedNorm: number,
  absSlipRad: number,
  rearGripState: number,
  handbrake: boolean,
  isCountersteering: boolean,
  settings: SteeringSettings,
): {
  baseSteerAngle: number;
  progressiveInput: number;
  speedSteerScale: number;
} {
  // 1. Progressive center-precision curve (sensitivity shapes exponent, NEVER exceeds ±1 at full lock)
  const baseGamma = clamp(2.08 - (settings.sensitivity - 0.6) * 1.15, 1.2, 2.15);
  // While actively countersteering a drift, flatten the curve for direct linear catch control
  const counterBlend = isCountersteering ? clamp((absSlipRad - 0.1) / 0.24, 0, 1) : 0;
  const gamma = baseGamma + (1.05 - baseGamma) * counterBlend;
  const absInput = Math.abs(steerInput);
  const progressiveInput = Math.sign(steerInput) * Math.pow(absInput, gamma);

  // 2. Smooth continuous speed-dependent steering curve (no step-jumps between speed bands)
  const sCurve = smoothstep(
    STEERING_TUNING.speedTaperStartFrac,
    STEERING_TUNING.speedTaperEndFrac,
    clamp(speedNorm, 0, 1.15),
  );
  const assistT =
    (settings.highSpeedAssist - STEERING_LIMITS.highSpeedAssist.min) /
    (STEERING_LIMITS.highSpeedAssist.max - STEERING_LIMITS.highSpeedAssist.min);
  const maxReduction =
    STEERING_TUNING.minHighSpeedReduction +
    (STEERING_TUNING.maxHighSpeedReduction - STEERING_TUNING.minHighSpeedReduction) * assistT;
  const cleanSpeedScale = 1 - maxReduction * sCurve;

  // 3. Drift-aware authority expansion: preserve full countersteering & hairpin drift control
  const slipAuthority = clamp((absSlipRad - 0.12) / 0.3, 0, 1);
  const gripAuthority = clamp((0.86 - rearGripState) / 0.36, 0, 1);
  const handbrakeAuthority = handbrake ? 0.58 : 0;
  const counterAuthority = isCountersteering && absSlipRad > 0.12 ? 0.85 : 0;
  const driftBlend = clamp(
    Math.max(slipAuthority, gripAuthority, handbrakeAuthority, counterAuthority),
    0,
    1,
  );
  const targetDriftScale = Math.max(cleanSpeedScale, STEERING_TUNING.driftAuthorityCeiling);
  const speedSteerScale = cleanSpeedScale + (targetDriftScale - cleanSpeedScale) * driftBlend;

  const baseSteerAngle = clamp(
    progressiveInput * maxSteerAngle * speedSteerScale,
    -maxSteerAngle,
    maxSteerAngle,
  );

  return { baseSteerAngle, progressiveInput, speedSteerScale };
}
