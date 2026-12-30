import type { VehicleId, WeatherType } from '@turbo-rush/shared';
import type { CameraMode } from '../../stores/useSettingsStore';
import type { ReplayCameraMode } from '../replay/replayTypes';

export type AudioBusName =
  | 'master'
  | 'music'
  | 'localEngine'
  | 'opponentEngines'
  | 'tires'
  | 'collisions'
  | 'environment'
  | 'interface';

export type DynamicAudioRange = 'full' | 'standard' | 'night';
export type SpatialAudioMode = 'spatial' | 'stereo';

export type MusicCategory =
  | 'menu'
  | 'garage'
  | 'lobby'
  | 'race-circuit'
  | 'race-downhill'
  | 'results-victory'
  | 'results-finish';

export type PlaylistSelection =
  | 'auto'
  | 'midnight-rush'
  | 'downhill-battle'
  | 'midnight-overlook'
  | 'tuner-workshop'
  | 'lobby-staging';

export interface AudioSettingsSnapshot {
  muteAll: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  engineEnabled: boolean;
  engineVolume: number;
  opponentVolume: number;
  environmentVolume: number;
  ambientEnabled: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  interfaceVolume: number;
  dynamicRange: DynamicAudioRange;
  spatialAudioMode: SpatialAudioMode;
  musicTrack: PlaylistSelection;
}

export interface VehicleAudioProfile {
  id: VehicleId;
  label: string;
  isRotary: boolean;
  hasTurbo: boolean;
  isRallyTurbo: boolean;
  isTwinTurbo: boolean;
  redlineRpm: number;
  idleRpm: number;
  anchors: {
    idle: number;
    low: number;
    mid: number;
    high: number;
    decel: number;
  };
  exhaustPopChance: number;
  gearWhineGain: number;
  turboIntensity: number;
}

export const VEHICLE_AUDIO_PROFILES: Record<VehicleId, VehicleAudioProfile> = {
  hachiro: {
    id: 'hachiro',
    label: 'Hachiro NA 1.6L 16V ITB I4',
    isRotary: false,
    hasTurbo: false,
    isRallyTurbo: false,
    isTwinTurbo: false,
    redlineRpm: 8200,
    idleRpm: 1050,
    anchors: { idle: 1050, low: 2450, mid: 4700, high: 7350, decel: 4600 },
    exhaustPopChance: 0.25,
    gearWhineGain: 0.16,
    turboIntensity: 0,
  },
  kage: {
    id: 'kage',
    label: 'Kage Turbo 2.0L I4 Drift',
    isRotary: false,
    hasTurbo: true,
    isRallyTurbo: false,
    isTwinTurbo: false,
    redlineRpm: 8000,
    idleRpm: 1000,
    anchors: { idle: 1000, low: 2350, mid: 4550, high: 7150, decel: 4400 },
    exhaustPopChance: 0.58,
    gearWhineGain: 0.2,
    turboIntensity: 0.85,
  },
  raijin: {
    id: 'raijin',
    label: 'Raijin Turbo 2.8L Inline-6 GT',
    isRotary: false,
    hasTurbo: true,
    isRallyTurbo: false,
    isTwinTurbo: false,
    redlineRpm: 8500,
    idleRpm: 950,
    anchors: { idle: 950, low: 2400, mid: 4800, high: 7600, decel: 4700 },
    exhaustPopChance: 0.42,
    gearWhineGain: 0.22,
    turboIntensity: 0.72,
  },
  kitsune: {
    id: 'kitsune',
    label: 'Kitsune Twin-Rotor Rotary',
    isRotary: true,
    hasTurbo: true,
    isRallyTurbo: false,
    isTwinTurbo: true,
    redlineRpm: 9000,
    idleRpm: 1150,
    anchors: { idle: 1150, low: 2650, mid: 5200, high: 8100, decel: 5100 },
    exhaustPopChance: 0.65,
    gearWhineGain: 0.24,
    turboIntensity: 0.68,
  },
  hayate: {
    id: 'hayate',
    label: 'Hayate AWD Boxer-4 Rally Turbo',
    isRotary: false,
    hasTurbo: true,
    isRallyTurbo: true,
    isTwinTurbo: false,
    redlineRpm: 7800,
    idleRpm: 960,
    anchors: { idle: 960, low: 2250, mid: 4400, high: 6900, decel: 4300 },
    exhaustPopChance: 0.72,
    gearWhineGain: 0.34,
    turboIntensity: 0.94,
  },
  shiden: {
    id: 'shiden',
    label: 'Shiden Twin-Turbo 3.2L GT',
    isRotary: false,
    hasTurbo: true,
    isRallyTurbo: false,
    isTwinTurbo: true,
    redlineRpm: 8400,
    idleRpm: 940,
    anchors: { idle: 940, low: 2350, mid: 4750, high: 7500, decel: 4650 },
    exhaustPopChance: 0.55,
    gearWhineGain: 0.26,
    turboIntensity: 1.0,
  },
  enso: {
    id: 'enso',
    label: 'Enso Lightweight NA 1.8L Roadster',
    isRotary: false,
    hasTurbo: false,
    isRallyTurbo: false,
    isTwinTurbo: false,
    redlineRpm: 8100,
    idleRpm: 1080,
    anchors: { idle: 1080, low: 2500, mid: 4800, high: 7400, decel: 4700 },
    exhaustPopChance: 0.2,
    gearWhineGain: 0.14,
    turboIntensity: 0,
  },
};

export interface LocalAudioTelemetry {
  vehicleId: VehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speedMs: number;
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  rpm: number;
  gear: number;
  throttle: number; // 0..1 estimated or live throttle load
  braking: boolean;
  reversing: boolean;
  handbrake: boolean;
  boosting: boolean;
  slipAngle: number; // radians
  drifting: boolean;
  driftFactor: number;
  rearGrip: number;
  inGutter: boolean;
  gutterFactor: number;
  edgeRatio: number; // 0..1+ lateral ratio to road half-width (for gravel/grass shoulder!)
  tunnelFactor: number; // 0..1 smooth transition inside mountain tunnels
  weather: WeatherType;
  frozen: boolean;
}

export interface OpponentAudioTelemetry {
  id: string;
  vehicleId: VehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rpm: number;
  speedMs: number;
  drifting: boolean;
  disconnected: boolean;
}

export interface CameraAudioState {
  mode: CameraMode | 'spectator' | 'replay';
  cinematicSubMode?: ReplayCameraMode | null;
  posX: number;
  posY: number;
  posZ: number;
  fwdX: number;
  fwdY: number;
  fwdZ: number;
  upX: number;
  upY: number;
  upZ: number;
  velX: number;
  velY: number;
  velZ: number;
  distToHeroM: number;
}

export type CollisionSurface = 'car' | 'guardrail' | 'concrete' | 'debris';

export interface CollisionAudioEvent {
  surface: CollisionSurface;
  severity: number; // 0..1 normalized impact intensity
  scraping?: boolean;
  scrapeSpeedMs?: number;
}

export type UiSfxName =
  | 'select'
  | 'confirm'
  | 'vehicleSelect'
  | 'roomJoin'
  | 'ready'
  | 'countdownTick'
  | 'raceGo'
  | 'checkpoint'
  | 'lap'
  | 'turboBoost'
  | 'raceFinish'
  | 'connectionAlert';

export const AUDIO_URLS = {
  music: {
    menu: '/assets/audio/music/menu_midnight_overlook.ogg',
    garage: '/assets/audio/music/garage_tuner_workshop.ogg',
    lobby: '/assets/audio/music/lobby_staging.ogg',
    'race-circuit': '/assets/audio/music/race_midnight_rush.ogg',
    'race-downhill': '/assets/audio/music/race_downhill_battle.ogg',
    'results-victory': '/assets/audio/music/results_victory.ogg',
    'results-finish': '/assets/audio/music/results_finish.ogg',
  } as Record<MusicCategory, string>,
  starters: {
    piston: '/assets/audio/engines/starter_crank.ogg',
    rotary: '/assets/audio/engines/starter_rotary.ogg',
  },
  turbo: {
    spool: '/assets/audio/turbochargers/turbo_spool_loop.ogg',
    bov: '/assets/audio/turbochargers/bov_whoosh.ogg',
    bovRally: '/assets/audio/turbochargers/bov_flutter_rally.ogg',
    pops: [
      '/assets/audio/turbochargers/exhaust_pop_1.ogg',
      '/assets/audio/turbochargers/exhaust_pop_2.ogg',
      '/assets/audio/turbochargers/exhaust_pop_3.ogg',
    ],
  },
  transmissions: {
    upshift: '/assets/audio/transmissions/upshift_mech.ogg',
    downshift: '/assets/audio/transmissions/downshift_blip.ogg',
    gearWhine: '/assets/audio/transmissions/gear_whine_loop.ogg',
  },
  tires: {
    asphalt: '/assets/audio/tires/asphalt_roll_loop.ogg',
    squealLight: '/assets/audio/tires/tire_squeal_light_loop.ogg',
    driftHeavy: '/assets/audio/tires/tire_drift_heavy_loop.ogg',
    gravel: '/assets/audio/tires/gravel_roll_loop.ogg',
    grass: '/assets/audio/tires/grass_roll_loop.ogg',
    wetSpray: '/assets/audio/tires/wet_spray_loop.ogg',
    gutter: '/assets/audio/tires/gutter_concrete_loop.ogg',
  },
  collisions: {
    carLight: '/assets/audio/collisions/car_impact_light.ogg',
    carHeavy: '/assets/audio/collisions/car_impact_heavy.ogg',
    guardrail: [
      '/assets/audio/collisions/guardrail_hit_1.ogg',
      '/assets/audio/collisions/guardrail_hit_2.ogg',
    ],
    guardrailScrape: '/assets/audio/collisions/guardrail_scrape_loop.ogg',
    concrete: [
      '/assets/audio/collisions/concrete_thud_1.ogg',
      '/assets/audio/collisions/concrete_thud_2.ogg',
    ],
    debris: '/assets/audio/collisions/debris_gravel.ogg',
  },
  environment: {
    forestNight: '/assets/audio/environment/forest_night_loop.ogg',
    rainLight: '/assets/audio/environment/rain_light_loop.ogg',
    rainHeavy: '/assets/audio/environment/rain_heavy_loop.ogg',
    windRush: '/assets/audio/environment/wind_rush_loop.ogg',
    tunnelAmbience: '/assets/audio/environment/tunnel_ambience_loop.ogg',
    tunnelIr: '/assets/audio/environment/tunnel_ir.ogg',
  },
  interface: {
    select: '/assets/audio/interface/ui_select.ogg',
    confirm: '/assets/audio/interface/ui_confirm.ogg',
    vehicleSelect: '/assets/audio/interface/ui_vehicle_select.ogg',
    roomJoin: '/assets/audio/interface/ui_room_join.ogg',
    ready: '/assets/audio/interface/ui_ready.ogg',
    countdownTick: '/assets/audio/interface/ui_countdown_tick.ogg',
    raceGo: '/assets/audio/interface/ui_race_go.ogg',
    checkpoint: '/assets/audio/interface/ui_checkpoint.ogg',
    lap: '/assets/audio/interface/ui_lap.ogg',
    turboBoost: '/assets/audio/interface/ui_turbo_boost.ogg',
    raceFinish: '/assets/audio/interface/ui_race_finish.ogg',
    connectionAlert: '/assets/audio/interface/ui_connection_alert.ogg',
  } as Record<UiSfxName, string>,
} as const;

export function getVehicleEngineBandUrl(
  vehicleId: VehicleId,
  band: 'idle' | 'low' | 'mid' | 'high' | 'decel',
): string {
  return `/assets/audio/engines/${vehicleId}/${band}.ogg`;
}

export const PLAYLIST_LABELS: Record<PlaylistSelection, string> = {
  auto: 'Dynamic (Auto by Screen)',
  'midnight-rush': 'Midnight Rush (154 BPM Eurobeat)',
  'downhill-battle': 'Downhill Battle (160 BPM Trance)',
  'midnight-overlook': 'Midnight Overlook (Synthwave)',
  'tuner-workshop': 'Tuner Workshop (City-Pop)',
  'lobby-staging': 'Grid Staging (Electronic)',
};
