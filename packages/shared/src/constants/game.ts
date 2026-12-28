export const TICK_RATE = 30;
export const TICK_DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY_TICKS = 2; // 15 Hz snapshots
export const SNAPSHOT_RATE = TICK_RATE / SNAPSHOT_EVERY_TICKS;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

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
  '#F4F0E8', // Racing Ivory
  '#D92C32', // Crimson Red
  '#17243B', // Midnight Blue
  '#263E34', // Forest Green
  '#E9AA54', // Warm Amber
  '#3A404B', // Gunmetal Slate
] as const;

export type VehicleColor = (typeof VEHICLE_COLORS)[number];

export const VINYL_STYLES = [
  'two-tone',
  'clean',
  'racing-stripe',
  'touge-club',
] as const;

export type VinylStyle = (typeof VINYL_STYLES)[number];

export const TIME_OF_DAY_OPTIONS = ['midnight', 'twilight', 'overcast'] as const;
export type TimeOfDay = (typeof TIME_OF_DAY_OPTIONS)[number];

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
