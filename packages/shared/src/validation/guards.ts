import {
  FINISH_TIMEOUT_RANGE_S,
  LAPS_RANGE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NICKNAME_MAX,
  NICKNAME_MIN,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  VEHICLE_COLORS,
  type TrackId,
  type VehicleColor,
} from '../constants/game';
import { MAX_INPUT_SEQ } from '../constants/network';
import type { InputFrame } from '../types/input';
import type { MatchSettings } from '../types/room';
import type { VehicleId } from '../types/vehicle';

const VALID_VEHICLE_IDS = new Set<string>(['velocity', 'phantom', 'titan']);
const VALID_COLORS = new Set<string>(VEHICLE_COLORS);
const VALID_TRACK_IDS = new Set<string>(['neon-circuit']);
const ROOM_CODE_REGEX = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);
const NICKNAME_ALLOWED = /^[A-Za-z0-9 _.-]+$/;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeNickname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Strip ASCII control characters using character code filtering
  let cleaned = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      cleaned += raw[i];
    }
  }
  cleaned = cleaned.trim().replace(/\s+/g, ' ');
  if (cleaned.length < NICKNAME_MIN || cleaned.length > NICKNAME_MAX) return null;
  if (!NICKNAME_ALLOWED.test(cleaned)) return null;
  return cleaned;
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (!ROOM_CODE_REGEX.test(code)) return null;
  return code;
}

export function isVehicleId(value: unknown): value is VehicleId {
  return typeof value === 'string' && VALID_VEHICLE_IDS.has(value);
}

export function isColor(value: unknown): value is VehicleColor {
  return typeof value === 'string' && VALID_COLORS.has(value);
}

export function isTrackId(value: unknown): value is TrackId {
  return typeof value === 'string' && VALID_TRACK_IDS.has(value);
}

export function isInputFrame(value: unknown): value is InputFrame {
  if (!isPlainObject(value)) return false;
  const { seq, throttle, brake, steer, handbrake, nitro } = value;
  if (
    typeof seq !== 'number' ||
    !Number.isInteger(seq) ||
    seq < 0 ||
    seq > MAX_INPUT_SEQ
  ) {
    return false;
  }
  if (throttle !== 0 && throttle !== 1) return false;
  if (brake !== 0 && brake !== 1) return false;
  if (typeof steer !== 'number' || !Number.isFinite(steer) || steer < -1 || steer > 1) {
    return false;
  }
  if (typeof handbrake !== 'boolean') return false;
  if (typeof nitro !== 'boolean') return false;
  return true;
}

export function sanitizePartialSettings(
  raw: unknown,
): Partial<MatchSettings> | null {
  if (!isPlainObject(raw)) return null;
  const out: Partial<MatchSettings> = {};

  if ('trackId' in raw && raw.trackId !== undefined) {
    if (!isTrackId(raw.trackId)) return null;
    out.trackId = raw.trackId;
  }
  if ('laps' in raw && raw.laps !== undefined) {
    if (
      typeof raw.laps !== 'number' ||
      !Number.isInteger(raw.laps) ||
      raw.laps < LAPS_RANGE[0] ||
      raw.laps > LAPS_RANGE[1]
    ) {
      return null;
    }
    out.laps = raw.laps;
  }
  if ('maxPlayers' in raw && raw.maxPlayers !== undefined) {
    if (
      typeof raw.maxPlayers !== 'number' ||
      !Number.isInteger(raw.maxPlayers) ||
      raw.maxPlayers < MIN_PLAYERS ||
      raw.maxPlayers > MAX_PLAYERS
    ) {
      return null;
    }
    out.maxPlayers = raw.maxPlayers;
  }
  if ('finishTimeoutSec' in raw && raw.finishTimeoutSec !== undefined) {
    if (
      typeof raw.finishTimeoutSec !== 'number' ||
      !Number.isInteger(raw.finishTimeoutSec) ||
      raw.finishTimeoutSec < FINISH_TIMEOUT_RANGE_S[0] ||
      raw.finishTimeoutSec > FINISH_TIMEOUT_RANGE_S[1]
    ) {
      return null;
    }
    out.finishTimeoutSec = raw.finishTimeoutSec;
  }
  return out;
}

export function isPlayerToken(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
}
