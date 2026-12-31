export const TICK_RATE = 30;
export const TICK_DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY_TICKS = 2; // 15 Hz snapshots
export const SNAPSHOT_RATE = TICK_RATE / SNAPSHOT_EVERY_TICKS;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const MAX_SPECTATORS = 6;
export const SPECTATOR_RANGE = [0, MAX_SPECTATORS] as const;
export const COLLISION_GRACE_MS = 10_000;
export const VOTE_DURATION_MS = 20_000;
export const SESSION_TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

export const DEFAULT_LAPS = 3;
export const LAPS_RANGE = [1, 5] as const;

export const COUNTDOWN_MS = 3000;
export const LOADING_TIMEOUT_MS = 10_000;
export const FINISH_TIMEOUT_DEFAULT_S = 30;
export const FINISH_TIMEOUT_RANGE_S = [10, 90] as const;
export const RECONNECT_GRACE_MS = 15_000;
export const RESET_COOLDOWN_MS = 3000;
export const RESULTS_AUTO_RETURN_MS = 60_000;

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const CAR_RADIUS = 1.95;
export const TRACK_HALF_WIDTH = 9.5;
export const CHECKPOINT_COUNT = 8;

export const VEHICLE_COLORS = [
  '#0754A6', // Midnight Sapphire Metallic
  '#382451', // Midnight Purple
  '#F2F1E9', // Pearl White
  '#555B65', // Gunmetal Gray
  '#C51D34', // Championship Red
  '#FFC52B', // Sunburst Yellow
  '#164936', // British Racing Green
  '#141414', // Jet Black
  '#B9BFC6', // Millennium Silver
  '#9D102B', // Candy Apple Red
  '#D75B20', // Burnt Orange
  '#8CC8E8', // Ice Blue
  '#087B60', // Emerald Green
  '#956B43', // Bronze Metallic
  '#9B84BA', // Lavender Pearl
  '#C8AB77', // Champagne Gold
] as const;

/** Supports all 16 preset automotive paints plus validated custom #RRGGBB hex colors */
export type VehicleColor = string;

export const VINYL_STYLES = [
  'two-tone',
  'clean',
  'racing-stripe',
  'touge-club',
  'side-stripe',
  'geometric',
  'carbon-accents',
] as const;

export type VinylStyle = (typeof VINYL_STYLES)[number];

export const WHEEL_STYLES = [
  '5-spoke',
  '6-spoke',
  'multi-spoke',
  'mesh',
  'deep-dish',
  'forged',
  'retro-jdm',
  'rally-gold',
] as const;
export type WheelStyle = (typeof WHEEL_STYLES)[number];

export const SPOILER_STYLES = [
  'none',
  'stock',
  'ducktail',
  'low-wing',
  'gt-wing',
  'carbon-track',
  'high-drift',
] as const;
export type SpoilerStyle = (typeof SPOILER_STYLES)[number];

export const HEADLIGHT_TINTS = ['warm', 'xenon', 'amber-fog'] as const;
export type HeadlightTint = (typeof HEADLIGHT_TINTS)[number];

export const TIME_OF_DAY_OPTIONS = ['midnight', 'twilight', 'overcast', 'daylight'] as const;
export type TimeOfDay = (typeof TIME_OF_DAY_OPTIONS)[number];

export const WEATHER_OPTIONS = ['clear', 'light-rain', 'heavy-rain', 'fog', 'snow'] as const;
export type WeatherType = (typeof WEATHER_OPTIONS)[number];

export interface WeatherPhysicsProfile {
  id: WeatherType;
  label: string;
  gripMult: number;
  brakeMult: number;
  dragMult: number;
  awdBonus: number; // extra grip retention for AWD vehicles on slippery surfaces
}

export const WEATHER_PHYSICS: Record<WeatherType, WeatherPhysicsProfile> = {
  clear: { id: 'clear', label: 'Clear', gripMult: 1.0, brakeMult: 1.0, dragMult: 1.0, awdBonus: 0 },
  'light-rain': {
    id: 'light-rain',
    label: 'Light Rain',
    gripMult: 0.9,
    brakeMult: 0.88,
    dragMult: 1.02,
    awdBonus: 0.04,
  },
  'heavy-rain': {
    id: 'heavy-rain',
    label: 'Heavy Rain',
    gripMult: 0.78,
    brakeMult: 0.76,
    dragMult: 1.06,
    awdBonus: 0.08,
  },
  fog: {
    id: 'fog',
    label: 'Mountain Fog',
    gripMult: 0.96,
    brakeMult: 0.96,
    dragMult: 1.0,
    awdBonus: 0.01,
  },
  snow: {
    id: 'snow',
    label: 'Snow',
    gripMult: 0.68,
    brakeMult: 0.68,
    dragMult: 1.08,
    awdBonus: 0.11,
  },
};

export const COLLISION_MODES = ['full', 'ghost', 'grace'] as const;
export type CollisionMode = (typeof COLLISION_MODES)[number];

export const ROOM_VISIBILITIES = ['private', 'public'] as const;
export type RoomVisibility = (typeof ROOM_VISIBILITIES)[number];

export const QUICK_CHAT_MESSAGES = [
  { id: 'gg', text: 'Good race!' },
  { id: 'nice-drift', text: 'Nice drift!' },
  { id: 'ready', text: 'Ready?' },
  { id: 'lets-race', text: "Let's race!" },
  { id: 'one-more', text: 'One more round?' },
  { id: 'close-race', text: 'Close race!' },
  { id: 'sorry', text: 'Sorry!' },
  { id: 'thanks', text: 'Thanks!' },
] as const;

export type QuickChatId = (typeof QUICK_CHAT_MESSAGES)[number]['id'];

export type RaceFormat = 'circuit' | 'downhill' | 'uphill';

export type TrackId =
  | 'kuroyama-pass'
  | 'kuroyama-peak-downhill'
  | 'kuroyama-peak-uphill';

export interface TrackCatalogEntry {
  id: TrackId;
  name: string;
  subtitle: string;
  format: RaceFormat;
  formatLabel: string;
  difficulty: 'Intermediate' | 'Technical' | 'Challenging';
  enabled: boolean;
}

export const AVAILABLE_TRACKS: readonly TrackCatalogEntry[] = [
  {
    id: 'kuroyama-pass',
    name: 'Kuroyama Mountain Pass',
    subtitle: '黒山峠 · Elevated Touge Circuit',
    format: 'circuit',
    formatLabel: 'Mountain Circuit',
    difficulty: 'Intermediate',
    enabled: true,
  },
  {
    id: 'kuroyama-peak-downhill',
    name: 'Kuroyama Peak Run — Downhill',
    subtitle: '黒山山頂下り · Summit-to-Valley Descent',
    format: 'downhill',
    formatLabel: 'Downhill Sprint',
    difficulty: 'Technical',
    enabled: true,
  },
  {
    id: 'kuroyama-peak-uphill',
    name: 'Kuroyama Peak Run — Uphill',
    subtitle: '黒山山頂登り · Base-to-Summit Climb',
    format: 'uphill',
    formatLabel: 'Uphill Sprint',
    difficulty: 'Challenging',
    enabled: true,
  },
];
