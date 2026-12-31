import type { VehicleId } from '../types/vehicle';

// ─────────────────────────── 16+ Preset Automotive Paint Library ───────────────────────────

export const PAINT_FINISHES = [
  'gloss',
  'metallic',
  'pearlescent',
  'matte',
  'satin',
  'candy',
  'iridescent',
  'brushed-metal',
] as const;
export type PaintFinish = (typeof PAINT_FINISHES)[number];

export interface AutomotivePaintPreset {
  id: string;
  name: string;
  hex: string;
  defaultFinish: PaintFinish;
  secondaryHex: string;
  metallicIntensity: number; // 0..1
  clearcoatStrength: number; // 0..1
  flakeScale: number; // 0.5..2.0
  featured?: boolean;
}

export const AUTOMOTIVE_PAINT_PRESETS: readonly AutomotivePaintPreset[] = [
  {
    id: 'midnight-sapphire',
    name: 'Midnight Sapphire Metallic',
    hex: '#0754A6',
    defaultFinish: 'metallic',
    secondaryHex: '#2E8CFF',
    metallicIntensity: 0.78,
    clearcoatStrength: 1.0,
    flakeScale: 1.15,
    featured: true,
  },
  {
    id: 'midnight-purple',
    name: 'Midnight Purple',
    hex: '#382451',
    defaultFinish: 'pearlescent',
    secondaryHex: '#1D6FA5',
    metallicIntensity: 0.68,
    clearcoatStrength: 0.96,
    flakeScale: 1.1,
  },
  {
    id: 'pearl-white',
    name: 'Pearl White',
    hex: '#F2F1E9',
    defaultFinish: 'pearlescent',
    secondaryHex: '#DCE8F5',
    metallicIntensity: 0.24,
    clearcoatStrength: 0.95,
    flakeScale: 0.85,
  },
  {
    id: 'gunmetal-gray',
    name: 'Gunmetal Gray',
    hex: '#555B65',
    defaultFinish: 'metallic',
    secondaryHex: '#8E97A6',
    metallicIntensity: 0.72,
    clearcoatStrength: 0.92,
    flakeScale: 1.05,
  },
  {
    id: 'championship-red',
    name: 'Championship Red',
    hex: '#C51D34',
    defaultFinish: 'gloss',
    secondaryHex: '#FF4B5C',
    metallicIntensity: 0.34,
    clearcoatStrength: 0.98,
    flakeScale: 0.9,
  },
  {
    id: 'sunburst-yellow',
    name: 'Sunburst Yellow',
    hex: '#FFC52B',
    defaultFinish: 'gloss',
    secondaryHex: '#FFF0A8',
    metallicIntensity: 0.28,
    clearcoatStrength: 0.95,
    flakeScale: 0.9,
  },
  {
    id: 'british-racing-green',
    name: 'British Racing Green',
    hex: '#164936',
    defaultFinish: 'metallic',
    secondaryHex: '#2F8A66',
    metallicIntensity: 0.62,
    clearcoatStrength: 0.95,
    flakeScale: 1.0,
  },
  {
    id: 'jet-black',
    name: 'Jet Black',
    hex: '#141414',
    defaultFinish: 'gloss',
    secondaryHex: '#353B46',
    metallicIntensity: 0.26,
    clearcoatStrength: 1.0,
    flakeScale: 0.9,
  },
  {
    id: 'millennium-silver',
    name: 'Millennium Silver',
    hex: '#B9BFC6',
    defaultFinish: 'metallic',
    secondaryHex: '#E5ECF4',
    metallicIntensity: 0.82,
    clearcoatStrength: 0.94,
    flakeScale: 1.15,
  },
  {
    id: 'candy-apple-red',
    name: 'Candy Apple Red',
    hex: '#9D102B',
    defaultFinish: 'candy',
    secondaryHex: '#FF2D4A',
    metallicIntensity: 0.66,
    clearcoatStrength: 1.0,
    flakeScale: 1.05,
  },
  {
    id: 'burnt-orange',
    name: 'Burnt Orange',
    hex: '#D75B20',
    defaultFinish: 'metallic',
    secondaryHex: '#FFA14A',
    metallicIntensity: 0.68,
    clearcoatStrength: 0.96,
    flakeScale: 1.05,
  },
  {
    id: 'ice-blue',
    name: 'Ice Blue',
    hex: '#8CC8E8',
    defaultFinish: 'pearlescent',
    secondaryHex: '#DDF4FF',
    metallicIntensity: 0.54,
    clearcoatStrength: 0.94,
    flakeScale: 1.0,
  },
  {
    id: 'emerald-green',
    name: 'Emerald Green',
    hex: '#087B60',
    defaultFinish: 'metallic',
    secondaryHex: '#2ED3A8',
    metallicIntensity: 0.7,
    clearcoatStrength: 0.96,
    flakeScale: 1.1,
  },
  {
    id: 'bronze-metallic',
    name: 'Bronze Metallic',
    hex: '#956B43',
    defaultFinish: 'metallic',
    secondaryHex: '#D8A672',
    metallicIntensity: 0.76,
    clearcoatStrength: 0.92,
    flakeScale: 1.1,
  },
  {
    id: 'lavender-pearl',
    name: 'Lavender Pearl',
    hex: '#9B84BA',
    defaultFinish: 'pearlescent',
    secondaryHex: '#D9C4F5',
    metallicIntensity: 0.52,
    clearcoatStrength: 0.95,
    flakeScale: 0.95,
  },
  {
    id: 'champagne-gold',
    name: 'Champagne Gold',
    hex: '#C8AB77',
    defaultFinish: 'metallic',
    secondaryHex: '#F2DDA8',
    metallicIntensity: 0.74,
    clearcoatStrength: 0.94,
    flakeScale: 1.05,
  },
] as const;

// ─────────────────────────── Part & Style Enumerations ───────────────────────────

export const WHEEL_DESIGNS = [
  '5-spoke',
  '6-spoke',
  'multi-spoke',
  'mesh',
  'deep-dish',
  'forged',
  'retro-jdm',
  'rally-gold',
] as const;
export type WheelDesign = (typeof WHEEL_DESIGNS)[number];

export const WHEEL_FINISHES = [
  'bronze',
  'gunmetal',
  'gloss-black',
  'matte-black',
  'polished-silver',
  'white',
  'gold',
  'chrome',
  'custom',
] as const;
export type WheelFinish = (typeof WHEEL_FINISHES)[number];

export const WHEEL_FINISH_HEX: Record<Exclude<WheelFinish, 'custom'>, string> = {
  bronze: '#8F6B46',
  gunmetal: '#4B525C',
  'gloss-black': '#17191E',
  'matte-black': '#1F2228',
  'polished-silver': '#D8DFE8',
  white: '#F0EFEA',
  gold: '#DFB14B',
  chrome: '#E8EEF5',
};

export const TIRE_LETTERING_STYLES = ['none', 'turbo-rush', 'touge-pro', 'redline'] as const;
export type TireLetteringStyle = (typeof TIRE_LETTERING_STYLES)[number];

export const SPOILER_OPTIONS = [
  'none',
  'stock',
  'ducktail',
  'low-wing',
  'gt-wing',
  'carbon-track',
  'high-drift',
] as const;
export type SpoilerOption = (typeof SPOILER_OPTIONS)[number];

export const BODY_KIT_PRESETS = [
  'factory',
  'street-tuner',
  'touge-spec',
  'drift-spec',
  'time-attack',
  'widebody',
] as const;
export type BodyKitPresetId = (typeof BODY_KIT_PRESETS)[number];

export const FRONT_BUMPER_STYLES = ['stock', 'street', 'aero', 'drift'] as const;
export type FrontBumperStyle = (typeof FRONT_BUMPER_STYLES)[number];

export const FRONT_SPLITTER_STYLES = ['none', 'street', 'track-carbon'] as const;
export type FrontSplitterStyle = (typeof FRONT_SPLITTER_STYLES)[number];

export const REAR_BUMPER_STYLES = ['stock', 'street', 'aero'] as const;
export type RearBumperStyle = (typeof REAR_BUMPER_STYLES)[number];

export const SIDE_SKIRT_STYLES = ['stock', 'street', 'aero-blade'] as const;
export type SideSkirtStyle = (typeof SIDE_SKIRT_STYLES)[number];

export const REAR_DIFFUSER_STYLES = ['stock', 'carbon-fin', 'track-tunnel'] as const;
export type RearDiffuserStyle = (typeof REAR_DIFFUSER_STYLES)[number];

export const MIRROR_STYLES = ['stock', 'aero-bullet', 'gt-carbon'] as const;
export type MirrorStyle = (typeof MIRROR_STYLES)[number];

export const HOOD_STYLES = [
  'stock',
  'carbon',
  'vented',
  'lightweight-race',
  'aftermarket-painted',
] as const;
export type HoodStyle = (typeof HOOD_STYLES)[number];

export const HEADLIGHT_STYLES = [
  'halogen',
  'cool-white',
  'projector',
  'led-drl',
  'amber-fog',
] as const;
export type HeadlightStyle = (typeof HEADLIGHT_STYLES)[number];

export const TAILLIGHT_STYLES = ['stock', 'smoked', 'clear-jdm', 'afterburner-led'] as const;
export type TaillightStyle = (typeof TAILLIGHT_STYLES)[number];

export const POPUP_STATES = ['auto', 'raised', 'sleepy'] as const;
export type PopUpState = (typeof POPUP_STATES)[number];

export const LIVERY_PATTERNS = [
  'clean',
  'two-tone',
  'racing-stripe',
  'touge-club',
  'side-stripe',
  'geometric',
  'carbon-accents',
] as const;
export type LiveryPattern = (typeof LIVERY_PATTERNS)[number];

export const DECAL_TYPES = [
  'racing-number',
  'sponsor-kanji',
  'sponsor-apex',
  'sponsor-kuroyama',
  'sponsor-touge',
  'stripe-band',
  'chevron-geo',
  'carbon-panel',
] as const;
export type DecalType = (typeof DECAL_TYPES)[number];

export const DECAL_ZONES = ['hood', 'sides', 'roof'] as const;
export type DecalZone = (typeof DECAL_ZONES)[number];

export const EXHAUST_STYLES = [
  'stock',
  'single-perf',
  'dual',
  'titanium',
  'large-bore',
  'track-quad',
] as const;
export type ExhaustStyle = (typeof EXHAUST_STYLES)[number];

export const EXHAUST_FINISHES = ['stainless', 'titanium-burnt', 'black-chrome', 'carbon-tip'] as const;
export type ExhaustFinish = (typeof EXHAUST_FINISHES)[number];

export const STEERING_WHEEL_STYLES = ['stock', 'deep-dish', 'gt-flat', 'wood-classic'] as const;
export type SteeringWheelStyle = (typeof STEERING_WHEEL_STYLES)[number];

export const SEAT_STYLES = ['stock', 'bucket-sport', 'carbon-race'] as const;
export type SeatStyle = (typeof SEAT_STYLES)[number];

export const SHIFTER_STYLES = ['stock', 'weighted-ball', 'sequential-tall', 'katana-jdm'] as const;
export type ShifterStyle = (typeof SHIFTER_STYLES)[number];

export const TACH_STYLES = ['classic-amber', 'jdm-crimson', 'cyber-cyan', 'white-face'] as const;
export type TachStyle = (typeof TACH_STYLES)[number];

export const ROLL_CAGE_STYLES = ['none', 'half-cage', 'full-cage'] as const;
export type RollCageStyle = (typeof ROLL_CAGE_STYLES)[number];

export const TEAM_EMBLEMS = [
  'none',
  'kuroyama-crest',
  'midnight-sun',
  'red-torii',
  'touge-wing',
  'apex-star',
] as const;
export type TeamEmblem = (typeof TEAM_EMBLEMS)[number];

/** `'match'` follows primary paint, `'carbon'` renders woven carbon fiber, or custom `#RRGGBB` */
export type ZonePaintValue = 'match' | 'carbon' | string;

export interface PaintZonesConfig {
  roof: ZonePaintValue;
  hood: ZonePaintValue;
  frontBumper: ZonePaintValue;
  rearBumper: ZonePaintValue;
  sideSkirts: ZonePaintValue;
  spoiler: ZonePaintValue;
  mirrors: ZonePaintValue;
}

export interface PaintConfig {
  primaryColor: string;
  secondaryColor: string; // pearlescent/iridescent shift & secondary livery tone
  finish: PaintFinish;
  metallicIntensity: number; // 0..1
  clearcoatStrength: number; // 0..1
  flakeScale: number; // 0.5..2.0
  zones: PaintZonesConfig;
}

export interface WheelConfig {
  design: WheelDesign;
  finish: WheelFinish;
  color: string;
  lipColor: string;
  centerCapColor: string;
  caliperColor: string;
  tireLettering: TireLetteringStyle;
  wheelSize: number; // 0.94..1.08 visual scale (tire bottom stays flush with road!)
}

export interface BodyKitConfig {
  preset: BodyKitPresetId;
  frontBumper: FrontBumperStyle;
  frontSplitter: FrontSplitterStyle;
  rearBumper: RearBumperStyle;
  sideSkirts: SideSkirtStyle;
  rearDiffuser: RearDiffuserStyle;
  widebodyFenders: boolean;
  frontCanards: boolean;
  ventedFenders: boolean;
  mirrorStyle: MirrorStyle;
}

export interface LightingConfig {
  headlightStyle: HeadlightStyle;
  fogLights: boolean;
  taillightStyle: TaillightStyle;
  popUpState: PopUpState;
}

export interface DecalLayer {
  id: string;
  type: DecalType;
  zone: DecalZone;
  x: number; // -1..1
  y: number; // -1..1
  scale: number; // 0.4..2.0
  rotation: number; // -180..180 deg
  color: string; // #RRGGBB
  mirrored: boolean;
}

export interface LiveryConfig {
  pattern: LiveryPattern;
  primaryColor: string;
  secondaryColor: string;
  decals: DecalLayer[]; // capped at MAX_DECAL_LAYERS (6)
}

/** 100% cosmetic stance bounds — never modifies physics, grip, or collision boundaries */
export interface StanceConfig {
  rideHeight: number; // -0.045..0.02 m
  frontOffset: number; // -0.02..0.045 m
  rearOffset: number; // -0.02..0.045 m
  frontCamber: number; // -6..0 deg
  rearCamber: number; // -6..0 deg
}

export interface ExhaustConfig {
  style: ExhaustStyle;
  finish: ExhaustFinish;
}

export interface InteriorConfig {
  steeringWheel: SteeringWheelStyle;
  seats: SeatStyle;
  trimColor: string;
  carbonTrim: boolean;
  shifter: ShifterStyle;
  tachStyle: TachStyle;
  rollCage: RollCageStyle;
  rollCageColor: string;
  seatbeltColor: string;
}

export interface PersonalizationConfig {
  plateText: string; // max 8 safe chars
  racingNumber: string; // 0..999 (max 3 digits)
  vehicleNickname: string; // max 20 safe chars
  teamName: string; // max 18 safe chars
  teamEmblem: TeamEmblem;
}

export interface VehicleCustomization {
  version: 1;
  paint: PaintConfig;
  wheels: WheelConfig;
  spoiler: SpoilerOption;
  bodyKit: BodyKitConfig;
  hood: HoodStyle;
  lighting: LightingConfig;
  livery: LiveryConfig;
  stance: StanceConfig;
  exhaust: ExhaustConfig;
  interior: InteriorConfig;
  personalization: PersonalizationConfig;
}

export interface SavedVehicleBuild {
  id: string;
  name: string;
  vehicleId: VehicleId;
  updatedAt: number;
  customization: VehicleCustomization;
}

export interface CustomizationEditionPreset {
  id: string;
  name: string;
  subtitle: string;
  recommendedVehicleId: VehicleId;
  build: (vehicleId: VehicleId) => VehicleCustomization;
}

export const MAX_DECAL_LAYERS = 6;
export const MAX_SAVED_BUILDS = 24;
export const MAX_CUSTOM_COLORS = 12;

// ─────────────────────────── Body Kit Preset Templates ───────────────────────────

export function getBodyKitPresetConfig(preset: BodyKitPresetId): BodyKitConfig {
  switch (preset) {
    case 'factory':
      return {
        preset: 'factory',
        frontBumper: 'stock',
        frontSplitter: 'none',
        rearBumper: 'stock',
        sideSkirts: 'stock',
        rearDiffuser: 'stock',
        widebodyFenders: false,
        frontCanards: false,
        ventedFenders: false,
        mirrorStyle: 'stock',
      };
    case 'street-tuner':
      return {
        preset: 'street-tuner',
        frontBumper: 'street',
        frontSplitter: 'street',
        rearBumper: 'street',
        sideSkirts: 'street',
        rearDiffuser: 'carbon-fin',
        widebodyFenders: false,
        frontCanards: false,
        ventedFenders: false,
        mirrorStyle: 'aero-bullet',
      };
    case 'touge-spec':
      return {
        preset: 'touge-spec',
        frontBumper: 'aero',
        frontSplitter: 'street',
        rearBumper: 'street',
        sideSkirts: 'aero-blade',
        rearDiffuser: 'carbon-fin',
        widebodyFenders: false,
        frontCanards: true,
        ventedFenders: true,
        mirrorStyle: 'gt-carbon',
      };
    case 'drift-spec':
      return {
        preset: 'drift-spec',
        frontBumper: 'drift',
        frontSplitter: 'street',
        rearBumper: 'aero',
        sideSkirts: 'aero-blade',
        rearDiffuser: 'carbon-fin',
        widebodyFenders: true,
        frontCanards: true,
        ventedFenders: true,
        mirrorStyle: 'aero-bullet',
      };
    case 'time-attack':
      return {
        preset: 'time-attack',
        frontBumper: 'aero',
        frontSplitter: 'track-carbon',
        rearBumper: 'aero',
        sideSkirts: 'aero-blade',
        rearDiffuser: 'track-tunnel',
        widebodyFenders: true,
        frontCanards: true,
        ventedFenders: true,
        mirrorStyle: 'gt-carbon',
      };
    case 'widebody':
      return {
        preset: 'widebody',
        frontBumper: 'aero',
        frontSplitter: 'track-carbon',
        rearBumper: 'aero',
        sideSkirts: 'aero-blade',
        rearDiffuser: 'track-tunnel',
        widebodyFenders: true,
        frontCanards: false,
        ventedFenders: true,
        mirrorStyle: 'aero-bullet',
      };
  }
}

// ─────────────────────────── Factory & Default Vehicle Configurations ───────────────────────────

interface VehicleFactorySpec {
  primaryColor: string;
  secondaryColor: string;
  finish: PaintFinish;
  pattern: LiveryPattern;
  wheelDesign: WheelDesign;
  wheelFinish: WheelFinish;
  spoiler: SpoilerOption;
  headlightStyle: HeadlightStyle;
  exhaustStyle: ExhaustStyle;
  caliperColor: string;
  trimColor: string;
  plateText: string;
  racingNumber: string;
}

const VEHICLE_FACTORY_SPECS: Record<VehicleId, VehicleFactorySpec> = {
  hachiro: {
    primaryColor: '#F2F1E9',
    secondaryColor: '#141414',
    finish: 'gloss',
    pattern: 'two-tone',
    wheelDesign: 'retro-jdm',
    wheelFinish: 'polished-silver',
    spoiler: 'stock',
    headlightStyle: 'halogen',
    exhaustStyle: 'single-perf',
    caliperColor: '#C51D34',
    trimColor: '#C51D34',
    plateText: 'KRY-86',
    racingNumber: '86',
  },
  kage: {
    primaryColor: '#0754A6',
    secondaryColor: '#2E8CFF',
    finish: 'metallic',
    pattern: 'clean',
    wheelDesign: '6-spoke',
    wheelFinish: 'bronze',
    spoiler: 'gt-wing',
    headlightStyle: 'projector',
    exhaustStyle: 'single-perf',
    caliperColor: '#E9AA54',
    trimColor: '#2E8CFF',
    plateText: 'KGE-15',
    racingNumber: '15',
  },
  raijin: {
    primaryColor: '#0754A6',
    secondaryColor: '#2E8CFF',
    finish: 'metallic',
    pattern: 'clean',
    wheelDesign: '6-spoke',
    wheelFinish: 'bronze',
    spoiler: 'stock',
    headlightStyle: 'cool-white',
    exhaustStyle: 'dual',
    caliperColor: '#E9AA54',
    trimColor: '#C51D34',
    plateText: 'RJN-34',
    racingNumber: '34',
  },
  kitsune: {
    primaryColor: '#FFC52B',
    secondaryColor: '#FFF0A8',
    finish: 'gloss',
    pattern: 'clean',
    wheelDesign: 'deep-dish',
    wheelFinish: 'gunmetal',
    spoiler: 'low-wing',
    headlightStyle: 'halogen',
    exhaustStyle: 'dual',
    caliperColor: '#C51D34',
    trimColor: '#FFC52B',
    plateText: 'KTN-07',
    racingNumber: '07',
  },
  hayate: {
    primaryColor: '#0754A6',
    secondaryColor: '#3B9CFF',
    finish: 'metallic',
    pattern: 'touge-club',
    wheelDesign: 'rally-gold',
    wheelFinish: 'gold',
    spoiler: 'stock',
    headlightStyle: 'amber-fog',
    exhaustStyle: 'single-perf',
    caliperColor: '#FFC52B',
    trimColor: '#3B9CFF',
    plateText: 'HYT-22',
    racingNumber: '22',
  },
  shiden: {
    primaryColor: '#B9BFC6',
    secondaryColor: '#E5ECF4',
    finish: 'metallic',
    pattern: 'clean',
    wheelDesign: 'forged',
    wheelFinish: 'gunmetal',
    spoiler: 'gt-wing',
    headlightStyle: 'led-drl',
    exhaustStyle: 'track-quad',
    caliperColor: '#D75B20',
    trimColor: '#D92C32',
    plateText: 'SHD-80',
    racingNumber: '80',
  },
  enso: {
    primaryColor: '#164936',
    secondaryColor: '#2F8A66',
    finish: 'metallic',
    pattern: 'racing-stripe',
    wheelDesign: '5-spoke',
    wheelFinish: 'polished-silver',
    spoiler: 'ducktail',
    headlightStyle: 'halogen',
    exhaustStyle: 'single-perf',
    caliperColor: '#C51D34',
    trimColor: '#C8AB77',
    plateText: 'ENS-99',
    racingNumber: '99',
  },
};

export function createFactoryCustomization(vehicleId: VehicleId): VehicleCustomization {
  const f = VEHICLE_FACTORY_SPECS[vehicleId] ?? VEHICLE_FACTORY_SPECS.hachiro;
  const presetMatch = AUTOMOTIVE_PAINT_PRESETS.find(
    (p) => p.hex.toUpperCase() === f.primaryColor.toUpperCase(),
  );
  const wheelHex =
    f.wheelFinish === 'custom' ? '#D8DFE8' : WHEEL_FINISH_HEX[f.wheelFinish];

  return {
    version: 1,
    paint: {
      primaryColor: f.primaryColor,
      secondaryColor: presetMatch?.secondaryHex ?? f.secondaryColor,
      finish: f.finish,
      metallicIntensity: presetMatch?.metallicIntensity ?? 0.55,
      clearcoatStrength: presetMatch?.clearcoatStrength ?? 0.95,
      flakeScale: presetMatch?.flakeScale ?? 1.0,
      zones: {
        roof: 'match',
        hood: 'match',
        frontBumper: 'match',
        rearBumper: 'match',
        sideSkirts: 'match',
        spoiler: 'match',
        mirrors: 'match',
      },
    },
    wheels: {
      design: f.wheelDesign,
      finish: f.wheelFinish,
      color: wheelHex,
      lipColor: '#D8DFE8',
      centerCapColor: '#181B22',
      caliperColor: f.caliperColor,
      tireLettering: 'none',
      wheelSize: 1.0,
    },
    spoiler: f.spoiler,
    bodyKit: getBodyKitPresetConfig('factory'),
    hood: 'stock',
    lighting: {
      headlightStyle: f.headlightStyle,
      fogLights: vehicleId === 'hayate',
      taillightStyle: 'stock',
      popUpState: 'auto',
    },
    livery: {
      pattern: f.pattern,
      primaryColor: '#C51D34',
      secondaryColor: '#E9AA54',
      decals: [],
    },
    stance: {
      rideHeight: 0,
      frontOffset: 0,
      rearOffset: 0,
      frontCamber: 0,
      rearCamber: 0,
    },
    exhaust: {
      style: f.exhaustStyle,
      finish: 'stainless',
    },
    interior: {
      steeringWheel: 'stock',
      seats: 'stock',
      trimColor: f.trimColor,
      carbonTrim: vehicleId === 'shiden' || vehicleId === 'kage',
      shifter: 'stock',
      tachStyle: vehicleId === 'hayate' ? 'cyber-cyan' : 'classic-amber',
      rollCage: 'none',
      rollCageColor: '#C51D34',
      seatbeltColor: '#C51D34',
    },
    personalization: {
      plateText: f.plateText,
      racingNumber: f.racingNumber,
      vehicleNickname: '',
      teamName: 'MIDNIGHT PASS',
      teamEmblem: 'kuroyama-crest',
    },
  };
}

export function createDefaultCustomization(vehicleId: VehicleId): VehicleCustomization {
  return createFactoryCustomization(vehicleId);
}

// ─────────────────────────── 5 Editable Showcase Editions ───────────────────────────

export const CUSTOMIZATION_PRESETS: readonly CustomizationEditionPreset[] = [
  {
    id: 'midnight-sapphire-edition',
    name: 'Midnight Sapphire Edition',
    subtitle: 'Deep cobalt metallic, bronze 6-spoke, carbon aero & GT wing',
    recommendedVehicleId: 'raijin',
    build: (vehicleId) => {
      const base = createFactoryCustomization(vehicleId);
      return {
        ...base,
        paint: {
          primaryColor: '#0754A6',
          secondaryColor: '#2E8CFF',
          finish: 'metallic',
          metallicIntensity: 0.78,
          clearcoatStrength: 1.0,
          flakeScale: 1.15,
          zones: {
            roof: 'match',
            hood: 'carbon',
            frontBumper: 'match',
            rearBumper: 'match',
            sideSkirts: 'carbon',
            spoiler: 'carbon',
            mirrors: 'carbon',
          },
        },
        wheels: {
          design: '6-spoke',
          finish: 'bronze',
          color: WHEEL_FINISH_HEX.bronze,
          lipColor: '#C8A575',
          centerCapColor: '#15171B',
          caliperColor: '#E9AA54',
          tireLettering: 'turbo-rush',
          wheelSize: 1.03,
        },
        spoiler: 'gt-wing',
        bodyKit: getBodyKitPresetConfig('touge-spec'),
        hood: 'carbon',
        lighting: {
          headlightStyle: 'projector',
          fogLights: true,
          taillightStyle: 'afterburner-led',
          popUpState: 'auto',
        },
        livery: {
          pattern: 'clean',
          primaryColor: '#E9AA54',
          secondaryColor: '#F2F1E9',
          decals: [
            {
              id: 'ms-1',
              type: 'sponsor-kuroyama',
              zone: 'sides',
              x: 0.0,
              y: -0.15,
              scale: 0.9,
              rotation: 0,
              color: '#E9AA54',
              mirrored: true,
            },
          ],
        },
        stance: {
          rideHeight: -0.025,
          frontOffset: 0.018,
          rearOffset: 0.024,
          frontCamber: -2.0,
          rearCamber: -1.8,
        },
        exhaust: {
          style: 'titanium',
          finish: 'titanium-burnt',
        },
        interior: {
          ...base.interior,
          steeringWheel: 'deep-dish',
          seats: 'bucket-sport',
          trimColor: '#2E8CFF',
          carbonTrim: true,
          shifter: 'weighted-ball',
          tachStyle: 'cyber-cyan',
          rollCage: 'half-cage',
          rollCageColor: '#0754A6',
          seatbeltColor: '#E9AA54',
        },
        personalization: {
          ...base.personalization,
          plateText: 'SAP-34',
          teamName: 'MIDNIGHT BAY',
          teamEmblem: 'midnight-sun',
        },
      };
    },
  },
  {
    id: 'midnight-purple-edition',
    name: 'Midnight Purple Edition',
    subtitle: 'Pearlescent purple shift, gunmetal deep-dish & dark street aero',
    recommendedVehicleId: 'kage',
    build: (vehicleId) => {
      const base = createFactoryCustomization(vehicleId);
      return {
        ...base,
        paint: {
          primaryColor: '#382451',
          secondaryColor: '#1C82C4',
          finish: 'pearlescent',
          metallicIntensity: 0.72,
          clearcoatStrength: 0.98,
          flakeScale: 1.15,
          zones: {
            roof: 'match',
            hood: 'match',
            frontBumper: 'match',
            rearBumper: 'match',
            sideSkirts: '#141414',
            spoiler: 'carbon',
            mirrors: '#141414',
          },
        },
        wheels: {
          design: 'deep-dish',
          finish: 'gunmetal',
          color: WHEEL_FINISH_HEX.gunmetal,
          lipColor: '#D8DFE8',
          centerCapColor: '#382451',
          caliperColor: '#9B84BA',
          tireLettering: 'touge-pro',
          wheelSize: 1.04,
        },
        spoiler: 'low-wing',
        bodyKit: getBodyKitPresetConfig('street-tuner'),
        hood: 'vented',
        lighting: {
          headlightStyle: 'cool-white',
          fogLights: false,
          taillightStyle: 'smoked',
          popUpState: 'sleepy',
        },
        livery: {
          pattern: 'clean',
          primaryColor: '#9B84BA',
          secondaryColor: '#E9AA54',
          decals: [],
        },
        stance: {
          rideHeight: -0.032,
          frontOffset: 0.022,
          rearOffset: 0.028,
          frontCamber: -3.2,
          rearCamber: -2.8,
        },
        exhaust: {
          style: 'dual',
          finish: 'titanium-burnt',
        },
        interior: {
          ...base.interior,
          steeringWheel: 'gt-flat',
          seats: 'bucket-sport',
          trimColor: '#9B84BA',
          carbonTrim: true,
          shifter: 'weighted-ball',
          tachStyle: 'cyber-cyan',
          rollCage: 'none',
          rollCageColor: '#9B84BA',
          seatbeltColor: '#9B84BA',
        },
        personalization: {
          ...base.personalization,
          plateText: 'MNP-99',
          teamName: 'NIGHT SHADE',
          teamEmblem: 'apex-star',
        },
      };
    },
  },
  {
    id: 'championship-edition',
    name: 'Championship Edition',
    subtitle: 'Pearl white, forged white/silver wheels & crimson motorsport stripes',
    recommendedVehicleId: 'shiden',
    build: (vehicleId) => {
      const base = createFactoryCustomization(vehicleId);
      return {
        ...base,
        paint: {
          primaryColor: '#F2F1E9',
          secondaryColor: '#DCE8F5',
          finish: 'pearlescent',
          metallicIntensity: 0.25,
          clearcoatStrength: 0.98,
          flakeScale: 0.85,
          zones: {
            roof: 'match',
            hood: 'match',
            frontBumper: 'match',
            rearBumper: 'match',
            sideSkirts: 'match',
            spoiler: '#C51D34',
            mirrors: '#C51D34',
          },
        },
        wheels: {
          design: 'forged',
          finish: 'white',
          color: WHEEL_FINISH_HEX.white,
          lipColor: '#C51D34',
          centerCapColor: '#C51D34',
          caliperColor: '#C51D34',
          tireLettering: 'redline',
          wheelSize: 1.02,
        },
        spoiler: 'carbon-track',
        bodyKit: getBodyKitPresetConfig('time-attack'),
        hood: 'lightweight-race',
        lighting: {
          headlightStyle: 'led-drl',
          fogLights: true,
          taillightStyle: 'clear-jdm',
          popUpState: 'auto',
        },
        livery: {
          pattern: 'racing-stripe',
          primaryColor: '#C51D34',
          secondaryColor: '#141414',
          decals: [
            {
              id: 'ch-1',
              type: 'racing-number',
              zone: 'sides',
              x: 0.0,
              y: 0.0,
              scale: 1.05,
              rotation: 0,
              color: '#141414',
              mirrored: true,
            },
            {
              id: 'ch-2',
              type: 'sponsor-apex',
              zone: 'hood',
              x: 0.0,
              y: 0.35,
              scale: 0.85,
              rotation: 0,
              color: '#C51D34',
              mirrored: false,
            },
          ],
        },
        stance: {
          rideHeight: -0.022,
          frontOffset: 0.015,
          rearOffset: 0.02,
          frontCamber: -2.2,
          rearCamber: -1.8,
        },
        exhaust: {
          style: 'track-quad',
          finish: 'stainless',
        },
        interior: {
          ...base.interior,
          steeringWheel: 'gt-flat',
          seats: 'carbon-race',
          trimColor: '#C51D34',
          carbonTrim: true,
          shifter: 'sequential-tall',
          tachStyle: 'white-face',
          rollCage: 'full-cage',
          rollCageColor: '#C51D34',
          seatbeltColor: '#C51D34',
        },
        personalization: {
          ...base.personalization,
          plateText: 'CHP-01',
          racingNumber: '01',
          teamName: 'APEX WORKS',
          teamEmblem: 'red-torii',
        },
      };
    },
  },
  {
    id: 'shadow-edition',
    name: 'Shadow Edition',
    subtitle: 'Satin jet black, matte black mesh wheels & widebody stealth trim',
    recommendedVehicleId: 'kitsune',
    build: (vehicleId) => {
      const base = createFactoryCustomization(vehicleId);
      return {
        ...base,
        paint: {
          primaryColor: '#141414',
          secondaryColor: '#2B303A',
          finish: 'satin',
          metallicIntensity: 0.32,
          clearcoatStrength: 0.35,
          flakeScale: 0.9,
          zones: {
            roof: 'carbon',
            hood: 'carbon',
            frontBumper: 'match',
            rearBumper: 'match',
            sideSkirts: 'carbon',
            spoiler: 'carbon',
            mirrors: 'carbon',
          },
        },
        wheels: {
          design: 'mesh',
          finish: 'matte-black',
          color: WHEEL_FINISH_HEX['matte-black'],
          lipColor: '#3A404B',
          centerCapColor: '#C51D34',
          caliperColor: '#C51D34',
          tireLettering: 'redline',
          wheelSize: 1.05,
        },
        spoiler: 'high-drift',
        bodyKit: getBodyKitPresetConfig('widebody'),
        hood: 'vented',
        lighting: {
          headlightStyle: 'led-drl',
          fogLights: false,
          taillightStyle: 'smoked',
          popUpState: 'sleepy',
        },
        livery: {
          pattern: 'carbon-accents',
          primaryColor: '#2A2E37',
          secondaryColor: '#C51D34',
          decals: [
            {
              id: 'sh-1',
              type: 'sponsor-kanji',
              zone: 'sides',
              x: -0.1,
              y: 0.0,
              scale: 0.95,
              rotation: 0,
              color: '#C51D34',
              mirrored: true,
            },
          ],
        },
        stance: {
          rideHeight: -0.036,
          frontOffset: 0.032,
          rearOffset: 0.038,
          frontCamber: -4.0,
          rearCamber: -3.2,
        },
        exhaust: {
          style: 'large-bore',
          finish: 'black-chrome',
        },
        interior: {
          ...base.interior,
          steeringWheel: 'deep-dish',
          seats: 'carbon-race',
          trimColor: '#C51D34',
          carbonTrim: true,
          shifter: 'katana-jdm',
          tachStyle: 'jdm-crimson',
          rollCage: 'full-cage',
          rollCageColor: '#1E222A',
          seatbeltColor: '#C51D34',
        },
        personalization: {
          ...base.personalization,
          plateText: 'SHD-00',
          racingNumber: '00',
          teamName: 'KURO SHADOW',
          teamEmblem: 'touge-wing',
        },
      };
    },
  },
  {
    id: 'retro-touge-edition',
    name: 'Retro Touge Edition',
    subtitle: 'Classic two-tone panda trim, retro JDM wheels & ducktail spoiler',
    recommendedVehicleId: 'hachiro',
    build: (vehicleId) => {
      const base = createFactoryCustomization(vehicleId);
      return {
        ...base,
        paint: {
          primaryColor: '#F2F1E9',
          secondaryColor: '#141414',
          finish: 'gloss',
          metallicIntensity: 0.16,
          clearcoatStrength: 0.92,
          flakeScale: 0.8,
          zones: {
            roof: 'match',
            hood: '#141414',
            frontBumper: '#141414',
            rearBumper: '#141414',
            sideSkirts: '#141414',
            spoiler: '#141414',
            mirrors: '#141414',
          },
        },
        wheels: {
          design: 'retro-jdm',
          finish: 'gunmetal',
          color: '#3F444E',
          lipColor: '#E2E8F0',
          centerCapColor: '#141414',
          caliperColor: '#C51D34',
          tireLettering: 'touge-pro',
          wheelSize: 0.98,
        },
        spoiler: 'ducktail',
        bodyKit: getBodyKitPresetConfig('factory'),
        hood: 'aftermarket-painted',
        lighting: {
          headlightStyle: 'amber-fog',
          fogLights: true,
          taillightStyle: 'stock',
          popUpState: 'raised',
        },
        livery: {
          pattern: 'two-tone',
          primaryColor: '#141414',
          secondaryColor: '#D92C32',
          decals: [
            {
              id: 'rt-1',
              type: 'sponsor-kanji',
              zone: 'sides',
              x: 0.1,
              y: 0.05,
              scale: 0.85,
              rotation: 0,
              color: '#141414',
              mirrored: true,
            },
          ],
        },
        stance: {
          rideHeight: -0.018,
          frontOffset: 0.01,
          rearOffset: 0.014,
          frontCamber: -1.5,
          rearCamber: -1.0,
        },
        exhaust: {
          style: 'single-perf',
          finish: 'stainless',
        },
        interior: {
          ...base.interior,
          steeringWheel: 'wood-classic',
          seats: 'bucket-sport',
          trimColor: '#C51D34',
          carbonTrim: false,
          shifter: 'weighted-ball',
          tachStyle: 'classic-amber',
          rollCage: 'half-cage',
          rollCageColor: '#F2F1E9',
          seatbeltColor: '#C51D34',
        },
        personalization: {
          ...base.personalization,
          plateText: 'TR-1986',
          racingNumber: '86',
          teamName: 'KUROYAMA 86',
          teamEmblem: 'kuroyama-crest',
        },
      };
    },
  },
];

// ─────────────────────────── Authoritative Validation & Sanitization ───────────────────────────

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SAFE_PLATE_RE = /[^A-Za-z0-9 -]/g;
const SAFE_TEXT_RE = /[^A-Za-z0-9 _.'-]/g;
const SAFE_DIGITS_RE = /[^0-9]/g;

const SET_PAINT_FINISH = new Set<string>(PAINT_FINISHES);
const SET_WHEEL_DESIGN = new Set<string>(WHEEL_DESIGNS);
const SET_WHEEL_FINISH = new Set<string>(WHEEL_FINISHES);
const SET_TIRE_LETTER = new Set<string>(TIRE_LETTERING_STYLES);
const SET_SPOILER = new Set<string>(SPOILER_OPTIONS);
const SET_BODY_PRESET = new Set<string>(BODY_KIT_PRESETS);
const SET_FRONT_BUMPER = new Set<string>(FRONT_BUMPER_STYLES);
const SET_FRONT_SPLITTER = new Set<string>(FRONT_SPLITTER_STYLES);
const SET_REAR_BUMPER = new Set<string>(REAR_BUMPER_STYLES);
const SET_SIDE_SKIRT = new Set<string>(SIDE_SKIRT_STYLES);
const SET_REAR_DIFFUSER = new Set<string>(REAR_DIFFUSER_STYLES);
const SET_MIRROR = new Set<string>(MIRROR_STYLES);
const SET_HOOD = new Set<string>(HOOD_STYLES);
const SET_HEADLIGHT = new Set<string>(HEADLIGHT_STYLES);
const SET_TAILLIGHT = new Set<string>(TAILLIGHT_STYLES);
const SET_POPUP = new Set<string>(POPUP_STATES);
const SET_LIVERY_PATTERN = new Set<string>(LIVERY_PATTERNS);
const SET_DECAL_TYPE = new Set<string>(DECAL_TYPES);
const SET_DECAL_ZONE = new Set<string>(DECAL_ZONES);
const SET_EXHAUST_STYLE = new Set<string>(EXHAUST_STYLES);
const SET_EXHAUST_FINISH = new Set<string>(EXHAUST_FINISHES);
const SET_STEERING = new Set<string>(STEERING_WHEEL_STYLES);
const SET_SEATS = new Set<string>(SEAT_STYLES);
const SET_SHIFTER = new Set<string>(SHIFTER_STYLES);
const SET_TACH = new Set<string>(TACH_STYLES);
const SET_ROLL_CAGE = new Set<string>(ROLL_CAGE_STYLES);
const SET_TEAM_EMBLEM = new Set<string>(TEAM_EMBLEMS);

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return v < lo ? lo : v > hi ? hi : v;
}

function pickEnum<T extends string>(v: unknown, valid: Set<string>, fallback: T): T {
  return typeof v === 'string' && valid.has(v) ? (v as T) : fallback;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toUpperCase();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeZonePaint(value: unknown, fallback: ZonePaintValue): ZonePaintValue {
  if (value === 'match' || value === 'carbon') return value;
  return normalizeHexColor(value, fallback);
}

export function sanitizePlateText(raw: unknown, fallback = 'TR-86'): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(SAFE_PLATE_RE, '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 8);
  return clean.length > 0 ? clean : fallback;
}

export function sanitizeRacingNumber(raw: unknown, fallback = '86'): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return fallback;
  const digits = String(raw).replace(SAFE_DIGITS_RE, '').slice(0, 3);
  return digits.length > 0 ? digits : fallback;
}

export function sanitizeSafeLabel(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(SAFE_TEXT_RE, '').trim().replace(/\s+/g, ' ').slice(0, maxLen);
  return clean;
}

/**
 * Authoritative, server-safe VehicleCustomization sanitizer.
 * Validates every enum, clamps all numeric ranges, strips unsafe characters from text,
 * enforces decal limits, and fills missing/invalid fields with safe factory defaults.
 */
export function sanitizeCustomization(
  raw: unknown,
  vehicleId: VehicleId,
  legacyOverrides?: {
    color?: string;
    vinyl?: string;
    wheelStyle?: string;
    spoilerStyle?: string;
    headlightTint?: string;
  },
): VehicleCustomization {
  const def = createFactoryCustomization(vehicleId);
  const src = isObj(raw) ? raw : {};

  // Paint
  const rawPaint = isObj(src.paint) ? src.paint : {};
  const rawZones = isObj(rawPaint.zones) ? rawPaint.zones : {};
  const primaryColor = normalizeHexColor(
    rawPaint.primaryColor ?? legacyOverrides?.color,
    def.paint.primaryColor,
  );
  const paint: PaintConfig = {
    primaryColor,
    secondaryColor: normalizeHexColor(rawPaint.secondaryColor, def.paint.secondaryColor),
    finish: pickEnum(rawPaint.finish, SET_PAINT_FINISH, def.paint.finish),
    metallicIntensity: clampNum(rawPaint.metallicIntensity, 0, 1, def.paint.metallicIntensity),
    clearcoatStrength: clampNum(rawPaint.clearcoatStrength, 0, 1, def.paint.clearcoatStrength),
    flakeScale: clampNum(rawPaint.flakeScale, 0.5, 2.0, def.paint.flakeScale),
    zones: {
      roof: sanitizeZonePaint(rawZones.roof, def.paint.zones.roof),
      hood: sanitizeZonePaint(rawZones.hood, def.paint.zones.hood),
      frontBumper: sanitizeZonePaint(rawZones.frontBumper, def.paint.zones.frontBumper),
      rearBumper: sanitizeZonePaint(rawZones.rearBumper, def.paint.zones.rearBumper),
      sideSkirts: sanitizeZonePaint(rawZones.sideSkirts, def.paint.zones.sideSkirts),
      spoiler: sanitizeZonePaint(rawZones.spoiler, def.paint.zones.spoiler),
      mirrors: sanitizeZonePaint(rawZones.mirrors, def.paint.zones.mirrors),
    },
  };

  // Wheels
  const rawWheels = isObj(src.wheels) ? src.wheels : {};
  const wheelFinish = pickEnum(rawWheels.finish, SET_WHEEL_FINISH, def.wheels.finish);
  const wheelDefaultColor =
    wheelFinish === 'custom' ? def.wheels.color : WHEEL_FINISH_HEX[wheelFinish];
  const wheels: WheelConfig = {
    design: pickEnum(rawWheels.design ?? legacyOverrides?.wheelStyle, SET_WHEEL_DESIGN, def.wheels.design),
    finish: wheelFinish,
    color: normalizeHexColor(rawWheels.color, wheelDefaultColor),
    lipColor: normalizeHexColor(rawWheels.lipColor, def.wheels.lipColor),
    centerCapColor: normalizeHexColor(rawWheels.centerCapColor, def.wheels.centerCapColor),
    caliperColor: normalizeHexColor(rawWheels.caliperColor, def.wheels.caliperColor),
    tireLettering: pickEnum(rawWheels.tireLettering, SET_TIRE_LETTER, def.wheels.tireLettering),
    wheelSize: clampNum(rawWheels.wheelSize, 0.94, 1.08, def.wheels.wheelSize),
  };

  // Spoiler
  const spoiler = pickEnum(src.spoiler ?? legacyOverrides?.spoilerStyle, SET_SPOILER, def.spoiler);

  // Body kit
  const rawKit = isObj(src.bodyKit) ? src.bodyKit : {};
  const presetId = pickEnum(rawKit.preset, SET_BODY_PRESET, def.bodyKit.preset);
  const kitDef = getBodyKitPresetConfig(presetId);
  const bodyKit: BodyKitConfig = {
    preset: presetId,
    frontBumper: pickEnum(rawKit.frontBumper, SET_FRONT_BUMPER, kitDef.frontBumper),
    frontSplitter: pickEnum(rawKit.frontSplitter, SET_FRONT_SPLITTER, kitDef.frontSplitter),
    rearBumper: pickEnum(rawKit.rearBumper, SET_REAR_BUMPER, kitDef.rearBumper),
    sideSkirts: pickEnum(rawKit.sideSkirts, SET_SIDE_SKIRT, kitDef.sideSkirts),
    rearDiffuser: pickEnum(rawKit.rearDiffuser, SET_REAR_DIFFUSER, kitDef.rearDiffuser),
    widebodyFenders:
      typeof rawKit.widebodyFenders === 'boolean' ? rawKit.widebodyFenders : kitDef.widebodyFenders,
    frontCanards:
      typeof rawKit.frontCanards === 'boolean' ? rawKit.frontCanards : kitDef.frontCanards,
    ventedFenders:
      typeof rawKit.ventedFenders === 'boolean' ? rawKit.ventedFenders : kitDef.ventedFenders,
    mirrorStyle: pickEnum(rawKit.mirrorStyle, SET_MIRROR, kitDef.mirrorStyle),
  };

  // Hood
  const hood = pickEnum(src.hood, SET_HOOD, def.hood);

  // Lighting (map legacy headlightTint gracefully)
  const rawLight = isObj(src.lighting) ? src.lighting : {};
  const legacyHeadlightMapped =
    legacyOverrides?.headlightTint === 'xenon'
      ? 'cool-white'
      : legacyOverrides?.headlightTint === 'amber-fog'
        ? 'amber-fog'
        : legacyOverrides?.headlightTint === 'warm'
          ? 'halogen'
          : undefined;
  const lighting: LightingConfig = {
    headlightStyle: pickEnum(
      rawLight.headlightStyle ?? legacyHeadlightMapped,
      SET_HEADLIGHT,
      def.lighting.headlightStyle,
    ),
    fogLights: typeof rawLight.fogLights === 'boolean' ? rawLight.fogLights : def.lighting.fogLights,
    taillightStyle: pickEnum(rawLight.taillightStyle, SET_TAILLIGHT, def.lighting.taillightStyle),
    popUpState: pickEnum(rawLight.popUpState, SET_POPUP, def.lighting.popUpState),
  };

  // Livery & decals
  const rawLiv = isObj(src.livery) ? src.livery : {};
  const rawDecals = Array.isArray(rawLiv.decals) ? rawLiv.decals.slice(0, MAX_DECAL_LAYERS) : [];
  const decals: DecalLayer[] = [];
  for (let i = 0; i < rawDecals.length; i++) {
    const d = rawDecals[i];
    if (!isObj(d)) continue;
    decals.push({
      id: sanitizeSafeLabel(d.id, 16, `d_${i}`) || `d_${i}`,
      type: pickEnum(d.type, SET_DECAL_TYPE, 'racing-number'),
      zone: pickEnum(d.zone, SET_DECAL_ZONE, 'sides'),
      x: clampNum(d.x, -1, 1, 0),
      y: clampNum(d.y, -1, 1, 0),
      scale: clampNum(d.scale, 0.4, 2.0, 1.0),
      rotation: clampNum(d.rotation, -180, 180, 0),
      color: normalizeHexColor(d.color, '#F2F1E9'),
      mirrored: typeof d.mirrored === 'boolean' ? d.mirrored : true,
    });
  }
  const livery: LiveryConfig = {
    pattern: pickEnum(
      rawLiv.pattern ?? legacyOverrides?.vinyl,
      SET_LIVERY_PATTERN,
      def.livery.pattern,
    ),
    primaryColor: normalizeHexColor(rawLiv.primaryColor, def.livery.primaryColor),
    secondaryColor: normalizeHexColor(rawLiv.secondaryColor, def.livery.secondaryColor),
    decals,
  };

  // Stance (strictly bounded cosmetic offsets)
  const rawStance = isObj(src.stance) ? src.stance : {};
  const stance: StanceConfig = {
    rideHeight: clampNum(rawStance.rideHeight, -0.045, 0.02, def.stance.rideHeight),
    frontOffset: clampNum(rawStance.frontOffset, -0.02, 0.045, def.stance.frontOffset),
    rearOffset: clampNum(rawStance.rearOffset, -0.02, 0.045, def.stance.rearOffset),
    frontCamber: clampNum(rawStance.frontCamber, -6, 0, def.stance.frontCamber),
    rearCamber: clampNum(rawStance.rearCamber, -6, 0, def.stance.rearCamber),
  };

  // Exhaust
  const rawEx = isObj(src.exhaust) ? src.exhaust : {};
  const exhaust: ExhaustConfig = {
    style: pickEnum(rawEx.style, SET_EXHAUST_STYLE, def.exhaust.style),
    finish: pickEnum(rawEx.finish, SET_EXHAUST_FINISH, def.exhaust.finish),
  };

  // Interior
  const rawInt = isObj(src.interior) ? src.interior : {};
  const interior: InteriorConfig = {
    steeringWheel: pickEnum(rawInt.steeringWheel, SET_STEERING, def.interior.steeringWheel),
    seats: pickEnum(rawInt.seats, SET_SEATS, def.interior.seats),
    trimColor: normalizeHexColor(rawInt.trimColor, def.interior.trimColor),
    carbonTrim: typeof rawInt.carbonTrim === 'boolean' ? rawInt.carbonTrim : def.interior.carbonTrim,
    shifter: pickEnum(rawInt.shifter, SET_SHIFTER, def.interior.shifter),
    tachStyle: pickEnum(rawInt.tachStyle, SET_TACH, def.interior.tachStyle),
    rollCage: pickEnum(rawInt.rollCage, SET_ROLL_CAGE, def.interior.rollCage),
    rollCageColor: normalizeHexColor(rawInt.rollCageColor, def.interior.rollCageColor),
    seatbeltColor: normalizeHexColor(rawInt.seatbeltColor, def.interior.seatbeltColor),
  };

  // Personalization (strictly sanitized multiplayer-visible text)
  const rawPers = isObj(src.personalization) ? src.personalization : {};
  const personalization: PersonalizationConfig = {
    plateText: sanitizePlateText(rawPers.plateText, def.personalization.plateText),
    racingNumber: sanitizeRacingNumber(rawPers.racingNumber, def.personalization.racingNumber),
    vehicleNickname: sanitizeSafeLabel(rawPers.vehicleNickname, 20, ''),
    teamName: sanitizeSafeLabel(rawPers.teamName, 18, def.personalization.teamName),
    teamEmblem: pickEnum(rawPers.teamEmblem, SET_TEAM_EMBLEM, def.personalization.teamEmblem),
  };

  return {
    version: 1,
    paint,
    wheels,
    spoiler,
    bodyKit,
    hood,
    lighting,
    livery,
    stance,
    exhaust,
    interior,
    personalization,
  };
}

/** Derive compact legacy fields cleanly from a full VehicleCustomization for backward compatibility */
export function deriveLegacyFields(custom: VehicleCustomization): {
  color: string;
  vinyl: LiveryPattern;
  wheelStyle: WheelDesign;
  spoilerStyle: SpoilerOption;
  headlightTint: 'warm' | 'xenon' | 'amber-fog';
} {
  const headlightTint =
    custom.lighting.headlightStyle === 'amber-fog'
      ? 'amber-fog'
      : custom.lighting.headlightStyle === 'cool-white' ||
          custom.lighting.headlightStyle === 'led-drl' ||
          custom.lighting.headlightStyle === 'projector'
        ? 'xenon'
        : 'warm';
  return {
    color: custom.paint.primaryColor,
    vinyl: custom.livery.pattern,
    wheelStyle: custom.wheels.design,
    spoilerStyle: custom.spoiler,
    headlightTint,
  };
}
