import {
  deriveLegacyFields,
  isColor,
  isHeadlightTint,
  isPlainObject,
  isQuickChatId,
  isRoomVisibility,
  isSpoilerStyle,
  isVehicleId,
  isVinylStyle,
  isWheelStyle,
  normalizeNickname,
  normalizeRoomCode,
  normalizeRoomName,
  sanitizeCustomization,
  sanitizeSteeringSettings,
  type Ack,
  type ErrorCode,
  type HeadlightTint,
  type QuickChatId,
  type RoomVisibility,
  type SpoilerStyle,
  type SteeringSettings,
  type VehicleColor,
  type VehicleCustomization,
  type VehicleId,
  type VinylStyle,
  type WheelStyle,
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
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization: VehicleCustomization;
  steering: SteeringSettings;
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
  const wheelStyle: WheelStyle = isWheelStyle(raw.wheelStyle) ? raw.wheelStyle : '5-spoke';
  const spoilerStyle: SpoilerStyle = isSpoilerStyle(raw.spoilerStyle) ? raw.spoilerStyle : 'stock';
  const headlightTint: HeadlightTint = isHeadlightTint(raw.headlightTint)
    ? raw.headlightTint
    : 'warm';
  const customization = sanitizeCustomization(raw.customization, raw.vehicleId, {
    color: raw.color,
    vinyl,
    wheelStyle,
    spoilerStyle,
    headlightTint,
  });
  const steering = sanitizeSteeringSettings(raw.steering);
  const synced = raw.customization ? deriveLegacyFields(customization) : null;
  return {
    ok: true,
    data: {
      nickname,
      vehicleId: raw.vehicleId,
      color: synced ? synced.color : raw.color,
      vinyl: synced ? synced.vinyl : vinyl,
      wheelStyle: synced ? synced.wheelStyle : wheelStyle,
      spoilerStyle: synced ? synced.spoilerStyle : spoilerStyle,
      headlightTint: synced ? synced.headlightTint : headlightTint,
      customization,
      steering,
    },
  };
}

export function parseRoomCreate(
  raw: unknown,
):
  | { ok: true; data: ValidProfile & { visibility: RoomVisibility; roomName?: string } }
  | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected an object payload' };
  }
  const profile = parseProfile(raw);
  if (!profile.ok) return profile;
  const visibility: RoomVisibility = isRoomVisibility(raw.visibility) ? raw.visibility : 'private';
  const roomName =
    raw.roomName !== undefined ? (normalizeRoomName(raw.roomName) ?? undefined) : undefined;
  return { ok: true, data: { ...profile.data, visibility, roomName } };
}

export function parseRoomJoin(
  raw: unknown,
):
  | { ok: true; data: ValidProfile & { code: string; asSpectator: boolean } }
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
  const asSpectator = raw.asSpectator === true;
  return { ok: true, data: { ...profile.data, code, asSpectator } };
}

export function parsePlayerUpdate(
  raw: unknown,
):
  | {
      ok: true;
      data: {
        vehicleId: VehicleId;
        color: VehicleColor;
        vinyl: VinylStyle;
        wheelStyle: WheelStyle;
        spoilerStyle: SpoilerStyle;
        headlightTint: HeadlightTint;
        customization: VehicleCustomization;
      };
    }
  | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected an object payload' };
  }
  if (!isVehicleId(raw.vehicleId) || !isColor(raw.color)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid vehicle or color' };
  }
  const vinyl: VinylStyle = isVinylStyle(raw.vinyl) ? raw.vinyl : 'two-tone';
  const wheelStyle: WheelStyle = isWheelStyle(raw.wheelStyle) ? raw.wheelStyle : '5-spoke';
  const spoilerStyle: SpoilerStyle = isSpoilerStyle(raw.spoilerStyle) ? raw.spoilerStyle : 'stock';
  const headlightTint: HeadlightTint = isHeadlightTint(raw.headlightTint)
    ? raw.headlightTint
    : 'warm';
  const customization = sanitizeCustomization(raw.customization, raw.vehicleId, {
    color: raw.color,
    vinyl,
    wheelStyle,
    spoilerStyle,
    headlightTint,
  });
  const synced = raw.customization ? deriveLegacyFields(customization) : null;
  return {
    ok: true,
    data: {
      vehicleId: raw.vehicleId,
      color: synced ? synced.color : raw.color,
      vinyl: synced ? synced.vinyl : vinyl,
      wheelStyle: synced ? synced.wheelStyle : wheelStyle,
      spoilerStyle: synced ? synced.spoilerStyle : spoilerStyle,
      headlightTint: synced ? synced.headlightTint : headlightTint,
      customization,
    },
  };
}

export function parseReady(
  raw: unknown,
): { ok: true; ready: boolean } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw) || typeof raw.ready !== 'boolean') {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected boolean ready field' };
  }
  return { ok: true, ready: raw.ready };
}

export function parsePlayerSteering(
  raw: unknown,
): { ok: true; steering: SteeringSettings } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw) || !isPlainObject(raw.steering)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Expected steering settings object' };
  }
  return { ok: true, steering: sanitizeSteeringSettings(raw.steering) };
}

export function parseChatSend(
  raw: unknown,
): { ok: true; messageId: QuickChatId } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw) || !isQuickChatId(raw.messageId)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid quick chat message id' };
  }
  return { ok: true, messageId: raw.messageId };
}

export function parseVoteCast(
  raw: unknown,
): { ok: true; optionId: string } | { ok: false; code: ErrorCode; message: string } {
  if (!isPlainObject(raw) || typeof raw.optionId !== 'string' || raw.optionId.length > 32) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'Invalid vote option id' };
  }
  return { ok: true, optionId: raw.optionId };
}
