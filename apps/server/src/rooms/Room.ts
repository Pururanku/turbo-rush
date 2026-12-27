import {
  DEFAULT_LAPS,
  FINISH_TIMEOUT_DEFAULT_S,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ErrorCode,
  type MatchSettings,
  type PlayerInfo,
  type RoomPhase,
  type RoomState,
  type VehicleColor,
  type VehicleId,
  type VinylStyle,
} from '@turbo-rush/shared';

export interface RoomPlayer {
  id: string;
  socketId: string;
  playerToken: string;
  nickname: string;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  ready: boolean;
  connected: boolean;
  rematch: boolean;
  joinedAtSeq: number;
}

const ALLOWED_TRANSITIONS: Record<RoomPhase, readonly RoomPhase[]> = {
  waiting: ['lobby-ready', 'waiting'],
  'lobby-ready': ['waiting', 'loading', 'lobby-ready'],
  loading: ['countdown', 'returning', 'waiting'],
  countdown: ['racing', 'returning', 'waiting'],
  racing: ['finishing', 'results', 'returning', 'waiting'],
  finishing: ['results', 'returning', 'waiting'],
  results: ['returning', 'waiting'],
  returning: ['waiting', 'lobby-ready'],
};

export class Room {
  readonly code: string;
  phase: RoomPhase = 'waiting';
  hostId: string;
  settings: MatchSettings;
  players = new Map<string, RoomPlayer>();
  private joinSeq = 0;

  constructor(code: string, host: Omit<RoomPlayer, 'joinedAtSeq'>, defaultFinishTimeoutSec = FINISH_TIMEOUT_DEFAULT_S) {
    this.code = code;
    this.hostId = host.id;
    this.settings = {
      trackId: 'kuroyama-pass',
      timeOfDay: 'midnight',
      handlingMode: 'balanced',
      laps: DEFAULT_LAPS,
      maxPlayers: MAX_PLAYERS,
      finishTimeoutSec: defaultFinishTimeoutSec,
    };
    this.players.set(host.id, { ...host, joinedAtSeq: ++this.joinSeq });
  }

  transition(next: RoomPhase): void {
    const allowed = ALLOWED_TRANSITIONS[this.phase];
    if (!allowed.includes(next)) {
      throw new Error(`Illegal room phase transition: ${this.phase} -> ${next}`);
    }
    this.phase = next;
  }

  isLobbyPhase(): boolean {
    return this.phase === 'waiting' || this.phase === 'lobby-ready';
  }

  isRacePhase(): boolean {
    return (
      this.phase === 'loading' ||
      this.phase === 'countdown' ||
      this.phase === 'racing' ||
      this.phase === 'finishing'
    );
  }

  addPlayer(player: Omit<RoomPlayer, 'joinedAtSeq'>): { ok: true } | { ok: false; code: ErrorCode; message: string } {
    if (!this.isLobbyPhase()) {
      return { ok: false, code: 'RACE_IN_PROGRESS', message: 'A race is already in progress in this room' };
    }
    if (this.players.size >= this.settings.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: 'Room is full' };
    }
    this.players.set(player.id, { ...player, joinedAtSeq: ++this.joinSeq });
    this.recomputeLobbyPhase();
    return { ok: true };
  }

  removePlayer(playerId: string): { removed: RoomPlayer | undefined; newHostId: string | null } {
    const removed = this.players.get(playerId);
    if (!removed) return { removed: undefined, newHostId: null };
    this.players.delete(playerId);

    let newHostId: string | null = null;
    if (this.hostId === playerId) {
      const next = this.earliestConnectedPlayer();
      if (next) {
        this.hostId = next.id;
        newHostId = next.id;
      }
    }
    if (this.isLobbyPhase()) {
      this.recomputeLobbyPhase();
    }
    return { removed, newHostId };
  }

  markDisconnected(playerId: string): { newHostId: string | null } {
    const p = this.players.get(playerId);
    if (!p) return { newHostId: null };
    p.connected = false;
    let newHostId: string | null = null;
    if (this.hostId === playerId) {
      const next = this.earliestConnectedPlayer();
      if (next) {
        this.hostId = next.id;
        newHostId = next.id;
      }
    }
    return { newHostId };
  }

  earliestConnectedPlayer(): RoomPlayer | null {
    let best: RoomPlayer | null = null;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      if (!best || p.joinedAtSeq < best.joinedAtSeq) {
        best = p;
      }
    }
    return best;
  }

  connectedPlayers(): RoomPlayer[] {
    return Array.from(this.players.values()).filter((p) => p.connected);
  }

  canStartRace(): { ok: true } | { ok: false; code: ErrorCode; message: string } {
    if (!this.isLobbyPhase()) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Cannot start race right now' };
    }
    const connected = this.connectedPlayers();
    if (connected.length < MIN_PLAYERS) {
      return {
        ok: false,
        code: 'NOT_ENOUGH_READY',
        message: `At least ${MIN_PLAYERS} players are required to start`,
      };
    }
    if (!connected.every((p) => p.ready)) {
      return {
        ok: false,
        code: 'NOT_ENOUGH_READY',
        message: 'All connected players must be ready',
      };
    }
    return { ok: true };
  }

  recomputeLobbyPhase(): void {
    if (!this.isLobbyPhase()) return;
    const connected = this.connectedPlayers();
    const readyToStart =
      connected.length >= MIN_PLAYERS && connected.every((p) => p.ready);
    this.phase = readyToStart ? 'lobby-ready' : 'waiting';
  }

  returnToLobby(): void {
    if (this.phase !== 'returning') {
      this.transition('returning');
    }
    // Remove disconnected players when returning to lobby
    for (const [id, p] of this.players) {
      if (!p.connected) {
        this.players.delete(id);
      }
    }
    // Keep ready=true only for players who requested a rematch
    for (const p of this.players.values()) {
      p.ready = p.rematch;
      p.rematch = false;
    }
    if (!this.players.has(this.hostId)) {
      const next = this.earliestConnectedPlayer();
      if (next) this.hostId = next.id;
    }
    this.transition('waiting');
    this.recomputeLobbyPhase();
  }

  findBySocketId(socketId: string): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.socketId === socketId) return p;
    }
    return undefined;
  }

  findByToken(token: string): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.playerToken === token) return p;
    }
    return undefined;
  }

  toState(): RoomState {
    const players: PlayerInfo[] = Array.from(this.players.values())
      .sort((a, b) => a.joinedAtSeq - b.joinedAtSeq)
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        vehicleId: p.vehicleId,
        color: p.color,
        vinyl: p.vinyl,
        ready: p.ready,
        connected: p.connected,
        isHost: p.id === this.hostId,
        rematch: p.rematch,
      }));
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      settings: { ...this.settings },
      players,
    };
  }
}
