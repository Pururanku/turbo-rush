import {
  isColor,
  isPlainObject,
  isVehicleId,
  isVinylStyle,
  normalizeNickname,
  normalizeRoomCode,
  type Ack,
  type ErrorCode,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
} from '@turbo-rush/shared';

export function ackErr<T>(code: ErrorCode, message: string): Ack<T> {
  return { ok: false, error: { code, message } };
}

export function ackOk<T>(data: T): Ack<T> {
  return { ok: true, data };
}

export interface ValidProfile {
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
}

export function parseProfile(
  raw: unknown,
): { ok: true; data: ValidProfile } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected an object payload' };
  }
  const nickname = normalizeNickname(raw.nickname);
  if (!nickname) {
    return {
      ok: false,
      code: 'INVALID_NICKNAME',
      message: 'Nickname must be 2-16 characters (letters, numbers, spaces, _.-)',
    };
  }
  if (!isVehicleId(raw.vehicleId)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid vehicle selection' };
  }
  if (!isColor(raw.color)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid vehicle color' };
  }
  const vinyl: VinylStyle = isVinylStyle(raw.vinyl) ? raw.vinyl : 'two-tone';
  return { ok: true, data: { nickname, vehicleId: raw.vehicleId, color: raw.color, vinyl } };
}

export function parseRoomJoin(
  raw: unknown,
):
  | { ok: true; data: ValidProfile & { code: string } }
  | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected an object payload' };
  }
  const profile = parseProfile(raw);
  if (!profile.ok) return profile;
  const code = normalizeRoomCode(raw.code);
  if (!code) {
    return {
      ok: false,
      code: 'INVALID_ROOM_CODE',
      message: 'Room code must be 6 valid characters',
    };
  }
  return { ok: true, data: { ...profile.data, code } };
}

export function parsePlayerUpdate(
  raw: unknown,
):
  | { ok: true; data: { vehicleId: VehicleId; color: VehicleColor; vinyl: VinylStyle } }
  | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected an object payload' };
  }
  if (!isVehicleId(raw.vehicleId) || !isColor(raw.color)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid vehicle or color' };
  }
  const vinyl: VinylStyle = isVinylStyle(raw.vinyl) ? raw.vinyl : 'two-tone';
  return { ok: true, data: { vehicleId: raw.vehicleId, color: raw.color, vinyl } };
}

export function parseReady(
  raw: unknown,
): { ok: true; ready: boolean } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw) || typeof raw.ready !== 'boolean') {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected boolean ready field' };
  }
  return { ok: true, ready: raw.ready };
}
