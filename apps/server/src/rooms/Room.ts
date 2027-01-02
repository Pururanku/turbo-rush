import {
  DEFAULT_LAPS,
  FINISH_TIMEOUT_DEFAULT_S,
  MAX_PLAYERS,
  MIN_PLAYERS,
  VOTE_DURATION_MS,
  getTrack,
  type ErrorCode,
  type HeadlightTint,
  type MatchSettings,
  type ParticipantRole,
  type PlayerInfo,
  type PublicRoomSummary,
  type RoomPhase,
  type RoomState,
  type RoomVisibility,
  type SpoilerStyle,
  type SteeringSettings,
  type VehicleColor,
  type VehicleCustomization,
  type VehicleId,
  type VinylStyle,
  type VoteOption,
  type VoteState,
  type WheelStyle,
} from '@turbo-rush/shared';

export interface RoomPlayer {
  id: string;
  socketId: string;
  playerToken: string;
  tokenIssuedAtMs: number;
  nickname: string;
  role: ParticipantRole;
  vehicleId: VehicleId;
  color: VehicleColor;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization?: VehicleCustomization;
  steering?: SteeringSettings;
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

const VOTE_PRESET_POOL: readonly Omit<VoteOption, 'id'>[] = [
  {
    label: 'Kuroyama Pass · Midnight Clear (2 Laps)',
    trackId: 'kuroyama-pass',
    timeOfDay: 'midnight',
    weather: 'clear',
    laps: 2,
  },
  {
    label: 'Peak Run Downhill · Midnight Rain',
    trackId: 'kuroyama-peak-downhill',
    timeOfDay: 'midnight',
    weather: 'light-rain',
    laps: 1,
  },
  {
    label: 'Peak Run Uphill · Twilight Clear',
    trackId: 'kuroyama-peak-uphill',
    timeOfDay: 'twilight',
    weather: 'clear',
    laps: 1,
  },
  {
    label: 'Kuroyama Pass · Mountain Fog (3 Laps)',
    trackId: 'kuroyama-pass',
    timeOfDay: 'overcast',
    weather: 'fog',
    laps: 3,
  },
  {
    label: 'Peak Run Downhill · Heavy Rain',
    trackId: 'kuroyama-peak-downhill',
    timeOfDay: 'midnight',
    weather: 'heavy-rain',
    laps: 1,
  },
  {
    label: 'Peak Run Uphill · Snow Climb',
    trackId: 'kuroyama-peak-uphill',
    timeOfDay: 'overcast',
    weather: 'snow',
    laps: 1,
  },
];

export class Room {
  readonly code: string;
  phase: RoomPhase = 'waiting';
  hostId: string;
  settings: MatchSettings;
  players = new Map<string, RoomPlayer>(); // Active racers
  spectators = new Map<string, RoomPlayer>(); // Dedicated spectator slots
  vote: VoteState | null = null;
  private joinSeq = 0;
  private voteRound = 0;

  constructor(
    code: string,
    host: Omit<RoomPlayer, 'joinedAtSeq'>,
    defaultFinishTimeoutSec = FINISH_TIMEOUT_DEFAULT_S,
    initialVisibility: RoomVisibility = 'private',
    initialRoomName?: string,
  ) {
    this.code = code;
    this.hostId = host.id;
    this.settings = {
      visibility: initialVisibility,
      roomName: initialRoomName || `${host.nickname}'s Pass`,
      trackId: 'kuroyama-pass',
      timeOfDay: 'midnight',
      weather: 'clear',
      handlingMode: 'balanced',
      collisionMode: 'full',
      laps: DEFAULT_LAPS,
      maxPlayers: MAX_PLAYERS,
      maxSpectators: 4,
      votingEnabled: true,
      finishTimeoutSec: defaultFinishTimeoutSec,
    };
    this.players.set(host.id, { ...host, role: 'racer', joinedAtSeq: ++this.joinSeq });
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

  addPlayer(
    player: Omit<RoomPlayer, 'joinedAtSeq'>,
  ): { ok: true } | { ok: false; code: ErrorCode; message: string } {
    if (!this.isLobbyPhase()) {
      return {
        ok: false,
        code: 'RACE_IN_PROGRESS',
        message: 'A race is already in progress in this room (try joining as a spectator)',
      };
    }
    if (this.players.size >= this.settings.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: 'Room is full' };
    }
    this.players.set(player.id, { ...player, role: 'racer', joinedAtSeq: ++this.joinSeq });
    this.recomputeLobbyPhase();
    return { ok: true };
  }

  addSpectator(
    spec: Omit<RoomPlayer, 'joinedAtSeq'>,
  ): { ok: true } | { ok: false; code: ErrorCode; message: string } {
    if (this.settings.maxSpectators <= 0 || this.spectators.size >= this.settings.maxSpectators) {
      return { ok: false, code: 'SPECTATORS_FULL', message: 'Spectator slots are full' };
    }
    this.spectators.set(spec.id, {
      ...spec,
      role: 'spectator',
      ready: false,
      joinedAtSeq: ++this.joinSeq,
    });
    return { ok: true };
  }

  removePlayer(playerId: string): {
    removed: RoomPlayer | undefined;
    newHostId: string | null;
    newHostNickname: string | null;
  } {
    const removed = this.players.get(playerId) ?? this.spectators.get(playerId);
    if (!removed) return { removed: undefined, newHostId: null, newHostNickname: null };
    this.players.delete(playerId);
    this.spectators.delete(playerId);

    let newHostId: string | null = null;
    let newHostNickname: string | null = null;
    if (this.hostId === playerId) {
      const next = this.earliestConnectedPlayer();
      if (next) {
        this.hostId = next.id;
        newHostId = next.id;
        newHostNickname = next.nickname;
      }
    }
    if (this.isLobbyPhase()) {
      this.recomputeLobbyPhase();
    }
    return { removed, newHostId, newHostNickname };
  }

  markDisconnected(playerId: string): {
    newHostId: string | null;
    newHostNickname: string | null;
  } {
    const p = this.players.get(playerId) ?? this.spectators.get(playerId);
    if (!p) return { newHostId: null, newHostNickname: null };
    p.connected = false;
    let newHostId: string | null = null;
    let newHostNickname: string | null = null;
    if (this.hostId === playerId) {
      const next = this.earliestConnectedPlayer();
      if (next) {
        this.hostId = next.id;
        newHostId = next.id;
        newHostNickname = next.nickname;
      }
    }
    return { newHostId, newHostNickname };
  }

  earliestConnectedPlayer(): RoomPlayer | null {
    // Always prioritize connected active racers for host migration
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

  connectedSpectators(): RoomPlayer[] {
    return Array.from(this.spectators.values()).filter((p) => p.connected);
  }

  totalConnectedParticipants(): number {
    return this.connectedPlayers().length + this.connectedSpectators().length;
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

  startVote(nowMs: number): VoteState {
    const startIdx = (this.voteRound * 2) % VOTE_PRESET_POOL.length;
    this.voteRound += 1;
    const options: VoteOption[] = [];
    for (let i = 0; i < 4; i++) {
      const preset = VOTE_PRESET_POOL[(startIdx + i) % VOTE_PRESET_POOL.length];
      options.push({ id: `opt_${i}`, ...preset });
    }
    const tally: Record<string, number> = {};
    for (const opt of options) tally[opt.id] = 0;

    this.vote = {
      active: true,
      endsAt: nowMs + VOTE_DURATION_MS,
      options,
      tally,
      voterChoices: {},
      winnerId: null,
    };
    return this.vote;
  }

  castVote(
    voterId: string,
    optionId: string,
  ): { ok: true; vote: VoteState; allVoted: boolean } | { ok: false; code: ErrorCode; message: string } {
    if (!this.vote || !this.vote.active) {
      return { ok: false, code: 'INVALID_PHASE', message: 'No active vote right now' };
    }
    if (!(optionId in this.vote.tally)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Unknown vote option' };
    }
    // Replace previous vote cleanly so duplicate voting is impossible
    const prevChoice = this.vote.voterChoices[voterId];
    if (prevChoice && prevChoice in this.vote.tally) {
      this.vote.tally[prevChoice] = Math.max(0, this.vote.tally[prevChoice] - 1);
    }
    this.vote.voterChoices[voterId] = optionId;
    this.vote.tally[optionId] += 1;

    const eligibleCount = this.connectedPlayers().length;
    const castByRacers = this.connectedPlayers().filter((p) => p.id in this.vote!.voterChoices).length;
    return { ok: true, vote: this.vote, allVoted: eligibleCount > 0 && castByRacers >= eligibleCount };
  }

  finalizeVote(): VoteState | null {
    if (!this.vote || !this.vote.active) return this.vote;
    // Deterministic tie-breaker: highest vote count wins; ties resolve to lowest option index
    let winner = this.vote.options[0];
    let bestCount = -1;
    for (const opt of this.vote.options) {
      const c = this.vote.tally[opt.id] ?? 0;
      if (c > bestCount) {
        bestCount = c;
        winner = opt;
      }
    }
    this.vote.active = false;
    this.vote.winnerId = winner.id;

    // Apply winning option to authoritative room settings
    this.settings.trackId = winner.trackId;
    this.settings.timeOfDay = winner.timeOfDay;
    this.settings.weather = winner.weather;
    this.settings.laps = getTrack(winner.trackId).isClosed ? winner.laps : 1;
    return this.vote;
  }

  returnToLobby(): void {
    if (this.phase !== 'returning') {
      this.transition('returning');
    }
    for (const [id, p] of this.players) {
      if (!p.connected) {
        this.players.delete(id);
      }
    }
    for (const [id, s] of this.spectators) {
      if (!s.connected) {
        this.spectators.delete(id);
      }
    }
    for (const p of this.players.values()) {
      p.ready = p.rematch;
      p.rematch = false;
    }
    if (!this.players.has(this.hostId)) {
      const next = this.earliestConnectedPlayer();
      if (next) this.hostId = next.id;
    }
    this.vote = null;
    this.transition('waiting');
    this.recomputeLobbyPhase();
  }

  findBySocketId(socketId: string): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.socketId === socketId) return p;
    }
    for (const s of this.spectators.values()) {
      if (s.socketId === socketId) return s;
    }
    return undefined;
  }

  findByToken(token: string): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.playerToken === token) return p;
    }
    for (const s of this.spectators.values()) {
      if (s.playerToken === token) return s;
    }
    return undefined;
  }

  private mapInfo(p: RoomPlayer): PlayerInfo {
    return {
      id: p.id,
      nickname: p.nickname,
      role: p.role,
      vehicleId: p.vehicleId,
      color: p.color,
      vinyl: p.vinyl,
      wheelStyle: p.wheelStyle,
      spoilerStyle: p.spoilerStyle,
      headlightTint: p.headlightTint,
      ...(p.customization ? { customization: p.customization } : {}),
      ...(p.steering ? { steering: p.steering } : {}),
      ready: p.ready,
      connected: p.connected,
      isHost: p.id === this.hostId,
      rematch: p.rematch,
    };
  }

  toState(): RoomState {
    const players: PlayerInfo[] = Array.from(this.players.values())
      .sort((a, b) => a.joinedAtSeq - b.joinedAtSeq)
      .map((p) => this.mapInfo(p));
    const spectators: PlayerInfo[] = Array.from(this.spectators.values())
      .sort((a, b) => a.joinedAtSeq - b.joinedAtSeq)
      .map((s) => this.mapInfo(s));
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      settings: { ...this.settings },
      players,
      spectators,
      vote: this.vote
        ? {
            ...this.vote,
            options: [...this.vote.options],
            tally: { ...this.vote.tally },
            voterChoices: { ...this.vote.voterChoices },
          }
        : null,
    };
  }

  toPublicSummary(): PublicRoomSummary {
    const host = this.players.get(this.hostId);
    const track = getTrack(this.settings.trackId);
    const playerCount = this.connectedPlayers().length;
    const spectatorCount = this.connectedSpectators().length;
    return {
      code: this.code,
      roomName: this.settings.roomName,
      hostNickname: host?.nickname ?? 'Host',
      playerCount,
      maxPlayers: this.settings.maxPlayers,
      spectatorCount,
      maxSpectators: this.settings.maxSpectators,
      trackId: this.settings.trackId,
      format: track.format,
      timeOfDay: this.settings.timeOfDay,
      weather: this.settings.weather,
      phase: this.phase,
      joinableAsRacer: this.isLobbyPhase() && this.players.size < this.settings.maxPlayers,
      joinableAsSpectator:
        this.settings.maxSpectators > 0 && this.spectators.size < this.settings.maxSpectators,
    };
  }
}
