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

export const CAR_RADIUS = 2.0;
export const TRACK_HALF_WIDTH = 11.0;
export const CHECKPOINT_COUNT = 8;

export const VEHICLE_COLORS = [
  '#00E5FF', // Electric Cyan
  '#8B5CF6', // Neon Purple
  '#FF6B35', // Racing Orange
  '#F5F7FA', // Frost White
  '#FF2E88', // Cyber Magenta
  '#39FF14', // Neon Lime
] as const;

export type VehicleColor = (typeof VEHICLE_COLORS)[number];
export type TrackId = 'neon-circuit';

export const AVAILABLE_TRACKS: readonly { id: TrackId; name: string; enabled: boolean }[] = [
  { id: 'neon-circuit', name: 'Neon Circuit', enabled: true },
];
