import {
  generateId,
  generateUniqueRoomCode,
  getTrack,
  type ErrorCode,
  type MatchSettings,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
} from '@turbo-rush/shared';
import { Room, type RoomPlayer } from './Room';

export interface JoinArgs {
  socketId: string;
  playerToken: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl?: VinylStyle;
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
    const room = new Room(
      code,
      {
        id: playerId,
        socketId: args.socketId,
        playerToken: args.playerToken,
        nickname: args.nickname,
        vehicleId: args.vehicleId,
        color: args.color,
        vinyl: args.vinyl ?? 'two-tone',
        ready: false,
        connected: true,
        rematch: false,
      },
      this.defaultFinishTimeoutSec,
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

    // Check reconnection by playerToken in an active race
    const existingByToken = room.findByToken(args.playerToken);
    if (existingByToken && !existingByToken.connected && room.isRacePhase()) {
      this.leaveSocket(args.socketId);
      this.socketToRoom.delete(existingByToken.socketId);
      existingByToken.socketId = args.socketId;
      existingByToken.connected = true;
      this.socketToRoom.set(args.socketId, code);
      return { ok: true, room, player: existingByToken, reconnected: true };
    }

    this.leaveSocket(args.socketId);
    const playerId = generateId('p');
    const added = room.addPlayer({
      id: playerId,
      socketId: args.socketId,
      playerToken: args.playerToken,
      nickname: args.nickname,
      vehicleId: args.vehicleId,
      color: args.color,
      vinyl: args.vinyl ?? 'two-tone',
      ready: false,
      connected: true,
      rematch: false,
    });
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
  } | null {
    const found = this.getRoomOfSocket(socketId);
    if (!found) return null;
    this.socketToRoom.delete(socketId);

    const wasInRace = found.room.isRacePhase();
    if (wasInRace) {
      found.room.markDisconnected(found.player.id);
      const anyConnected = found.room.connectedPlayers().length > 0;
      if (!anyConnected) {
        this.rooms.delete(found.room.code);
        return { room: found.room, player: found.player, deleted: true, wasInRace: true };
      }
      return { room: found.room, player: found.player, deleted: false, wasInRace: true };
    }

    found.room.removePlayer(found.player.id);
    if (found.room.players.size === 0) {
      this.rooms.delete(found.room.code);
      return { room: found.room, player: found.player, deleted: true, wasInRace: false };
    }
    return { room: found.room, player: found.player, deleted: false, wasInRace: false };
  }

  deleteRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const p of room.players.values()) {
      this.socketToRoom.delete(p.socketId);
    }
    this.rooms.delete(code);
  }
}
