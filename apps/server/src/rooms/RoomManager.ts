import {
  SESSION_TOKEN_TTL_MS,
  generateId,
  generateUniqueRoomCode,
  getTrack,
  type ErrorCode,
  type HeadlightTint,
  type MatchSettings,
  type PublicRoomSummary,
  type RoomVisibility,
  type SpoilerStyle,
  type SteeringSettings,
  type VehicleColor,
  type VehicleCustomization,
  type VehicleId,
  type VinylStyle,
  type WheelStyle,
} from '@turbo-rush/shared';
import { Room, type RoomPlayer } from './Room';

export interface JoinArgs {
  socketId: string;
  playerToken: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl?: VinylStyle;
  wheelStyle?: WheelStyle;
  spoilerStyle?: SpoilerStyle;
  headlightTint?: HeadlightTint;
  customization?: VehicleCustomization;
  steering?: SteeringSettings;
  visibility?: RoomVisibility;
  roomName?: string;
  asSpectator?: boolean;
  nowMs?: number;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, string>();
  private defaultFinishTimeoutSec: number;

  constructor(defaultFinishTimeoutSec = 30) {
    this.defaultFinishTimeoutSec = defaultFinishTimeoutSec;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  /**
   * Authoritative public room registry — strictly excludes private rooms
   * and never exposes session tokens or private credentials.
   */
  listPublicRooms(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.settings.visibility !== 'public') continue;
      if (room.connectedPlayers().length === 0) continue;
      out.push(room.toPublicSummary());
    }
    return out;
  }

  getRoomOfSocket(socketId: string): { room: Room; player: RoomPlayer } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    const player = room.findBySocketId(socketId);
    if (!player) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    return { room, player };
  }

  createRoom(args: JoinArgs): { room: Room; player: RoomPlayer } {
    this.leaveSocket(args.socketId);
    const code = generateUniqueRoomCode(new Set(this.rooms.keys()));
    const playerId = generateId('p');
    const nowMs = args.nowMs ?? Date.now();
    const room = new Room(
      code,
      {
        id: playerId,
        socketId: args.socketId,
        playerToken: args.playerToken,
        tokenIssuedAtMs: nowMs,
        nickname: args.nickname,
        role: 'racer',
        vehicleId: args.vehicleId,
        color: args.color,
        vinyl: args.vinyl ?? 'two-tone',
        wheelStyle: args.wheelStyle ?? '5-spoke',
        spoilerStyle: args.spoilerStyle ?? 'stock',
        headlightTint: args.headlightTint ?? 'warm',
        customization: args.customization,
        steering: args.steering,
        ready: false,
        connected: true,
        rematch: false,
      },
      this.defaultFinishTimeoutSec,
      args.visibility ?? 'private',
      args.roomName,
    );
    this.rooms.set(code, room);
    this.socketToRoom.set(args.socketId, code);
    return { room, player: room.players.get(playerId)! };
  }

  joinRoom(
    code: string,
    args: JoinArgs,
  ):
    | { ok: true; room: Room; player: RoomPlayer; reconnected: boolean }
    | { ok: false; code: ErrorCode; message: string } {
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    const nowMs = args.nowMs ?? Date.now();

    // Check secure expiring token reconnection in active race OR lobby
    const existingByToken = room.findByToken(args.playerToken);
    if (
      existingByToken &&
      !existingByToken.connected &&
      nowMs - existingByToken.tokenIssuedAtMs <= SESSION_TOKEN_TTL_MS
    ) {
      this.leaveSocket(args.socketId);
      this.socketToRoom.delete(existingByToken.socketId);
      existingByToken.socketId = args.socketId;
      existingByToken.connected = true;
      existingByToken.tokenIssuedAtMs = nowMs;
      this.socketToRoom.set(args.socketId, code);
      if (room.isLobbyPhase()) room.recomputeLobbyPhase();
      return { ok: true, room, player: existingByToken, reconnected: true };
    }

    this.leaveSocket(args.socketId);
    const playerId = generateId(args.asSpectator ? 's' : 'p');
    const participant = {
      id: playerId,
      socketId: args.socketId,
      playerToken: args.playerToken,
      tokenIssuedAtMs: nowMs,
      nickname: args.nickname,
      role: (args.asSpectator ? 'spectator' : 'racer') as 'racer' | 'spectator',
      vehicleId: args.vehicleId,
      color: args.color,
      vinyl: args.vinyl ?? 'two-tone',
      wheelStyle: args.wheelStyle ?? '5-spoke',
      spoilerStyle: args.spoilerStyle ?? 'stock',
      headlightTint: args.headlightTint ?? 'warm',
      customization: args.customization,
      steering: args.steering,
      ready: false,
      connected: true,
      rematch: false,
    };

    if (args.asSpectator) {
      const added = room.addSpectator(participant);
      if (!added.ok) return added;
      this.socketToRoom.set(args.socketId, code);
      return { ok: true, room, player: room.spectators.get(playerId)!, reconnected: false };
    }

    const added = room.addPlayer(participant);
    if (!added.ok) return added;
    this.socketToRoom.set(args.socketId, code);
    return { ok: true, room, player: room.players.get(playerId)!, reconnected: false };
  }

  updateSettings(
    socketId: string,
    patch: Partial<MatchSettings>,
  ): { ok: true; room: Room } | { ok: false; code: ErrorCode; message: string } {
    const found = this.getRoomOfSocket(socketId);
    if (!found) return { ok: false, code: 'NOT_IN_ROOM', message: 'Not in a room' };
    if (found.player.role !== 'racer') {
      return { ok: false, code: 'FORBIDDEN_ROLE', message: 'Spectators cannot modify settings' };
    }
    if (found.room.hostId !== found.player.id) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can change match settings' };
    }
    if (!found.room.isLobbyPhase()) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Cannot change settings during a race' };
    }
    if (patch.maxPlayers !== undefined && patch.maxPlayers < found.room.players.size) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'Max players cannot be below current player count',
      };
    }
    if (patch.maxSpectators !== undefined && patch.maxSpectators < found.room.spectators.size) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'Max spectators cannot be below current spectator count',
      };
    }
    found.room.settings = { ...found.room.settings, ...patch };
    if (!getTrack(found.room.settings.trackId).isClosed) {
      found.room.settings.laps = 1;
    }
    return { ok: true, room: found.room };
  }

  leaveSocket(socketId: string): {
    room: Room;
    player: RoomPlayer;
    deleted: boolean;
    wasInRace: boolean;
    newHostId: string | null;
    newHostNickname: string | null;
  } | null {
    const found = this.getRoomOfSocket(socketId);
    if (!found) return null;
    this.socketToRoom.delete(socketId);

    // Spectators always leave cleanly without disrupting active racers
    if (found.player.role === 'spectator') {
      found.room.removePlayer(found.player.id);
      const deleted = found.room.players.size === 0 && found.room.spectators.size === 0;
      if (deleted) this.rooms.delete(found.room.code);
      return {
        room: found.room,
        player: found.player,
        deleted,
        wasInRace: false,
        newHostId: null,
        newHostNickname: null,
      };
    }

    const wasInRace = found.room.isRacePhase();
    if (wasInRace) {
      const { newHostId, newHostNickname } = found.room.markDisconnected(found.player.id);
      const anyConnectedRacers = found.room.connectedPlayers().length > 0;
      if (!anyConnectedRacers) {
        this.rooms.delete(found.room.code);
        return {
          room: found.room,
          player: found.player,
          deleted: true,
          wasInRace: true,
          newHostId: null,
          newHostNickname: null,
        };
      }
      return {
        room: found.room,
        player: found.player,
        deleted: false,
        wasInRace: true,
        newHostId,
        newHostNickname,
      };
    }

    const { newHostId, newHostNickname } = found.room.removePlayer(found.player.id);
    if (found.room.players.size === 0) {
      this.rooms.delete(found.room.code);
      return {
        room: found.room,
        player: found.player,
        deleted: true,
        wasInRace: false,
        newHostId: null,
        newHostNickname: null,
      };
    }
    return {
      room: found.room,
      player: found.player,
      deleted: false,
      wasInRace: false,
      newHostId,
      newHostNickname,
    };
  }

  deleteRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const p of room.players.values()) {
      this.socketToRoom.delete(p.socketId);
    }
    for (const s of room.spectators.values()) {
      this.socketToRoom.delete(s.socketId);
    }
    this.rooms.delete(code);
  }
}
