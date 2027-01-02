import type { Server, Socket } from 'socket.io';
import {
  QUICK_CHAT_MESSAGES,
  VOTE_DURATION_MS,
  generateId,
  generatePlayerToken,
  isInputFrame,
  isPlainObject,
  isPlayerToken,
  sanitizePartialSettings,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAuth,
} from '@turbo-rush/shared';
import { RaceSession, type RaceSessionHooks } from '../game/RaceSession';
import type { RoomManager } from '../rooms/RoomManager';
import type { Clock, ClockTimer } from '../services/clock';
import { logger } from '../services/logger';
import { SocketRateLimiter } from '../services/rateLimiter';
import {
  ackErr,
  ackOk,
  parseChatSend,
  parsePlayerSteering,
  parsePlayerUpdate,
  parseReady,
  parseRoomCreate,
  parseRoomJoin,
  parseVoteCast,
} from '../validation/payloads';

type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuth>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuth>;

export interface HandlerContext {
  io: IO;
  roomManager: RoomManager;
  sessions: Map<string, RaceSession>;
  clock: Clock;
  voteTimers?: Map<string, ClockTimer>;
}

const CHAT_TEXT_MAP = new Map<string, string>(QUICK_CHAT_MESSAGES.map((m) => [m.id, m.text]));

export function createSessionHooks(ctx: HandlerContext): RaceSessionHooks {
  return {
    onRoomUpdate(room) {
      ctx.io.to(room.code).emit('room:update', room.toState());
    },
    onLoad(roomCode, payload) {
      ctx.io.to(roomCode).emit('race:load', payload);
    },
    onCountdown(roomCode, startAt, durationMs) {
      ctx.io.to(roomCode).emit('race:countdown', { startAt, durationMs });
    },
    onStart(roomCode, startAt) {
      ctx.io.to(roomCode).emit('race:start', { startAt });
    },
    onSnapshot(roomCode, snapshot) {
      ctx.io.to(roomCode).emit('race:snapshot', snapshot);
    },
    onEvent(roomCode, event) {
      ctx.io.to(roomCode).emit('race:event', event);
    },
    onFinish(roomCode, playerId, place, timeMs) {
      ctx.io.to(roomCode).emit('race:finish', { playerId, place, timeMs });
    },
    onResults(roomCode, results) {
      ctx.io.to(roomCode).emit('race:results', results);
    },
    onReturnedToLobby(room) {
      const s = ctx.sessions.get(room.code);
      if (s) {
        s.dispose();
        ctx.sessions.delete(room.code);
      }
      ctx.io.to(room.code).emit('room:update', room.toState());
    },
  };
}

export function registerSocketHandlers(ctx: HandlerContext, socket: IOSocket): void {
  const voteTimers = (ctx.voteTimers ??= new Map<string, ClockTimer>());
  const limiter = new SocketRateLimiter(ctx.clock.now());
  const rawAuthToken = socket.handshake.auth?.playerToken;
  const playerToken = isPlayerToken(rawAuthToken) ? rawAuthToken : generatePlayerToken();
  const hooks = createSessionHooks(ctx);

  const safeAck = <T>(
    ack: unknown,
  ): ((res: ReturnType<typeof ackErr<T>> | ReturnType<typeof ackOk<T>>) => void) | null => {
    if (typeof ack === 'function') {
      return ack as (res: ReturnType<typeof ackErr<T>> | ReturnType<typeof ackOk<T>>) => void;
    }
    return null;
  };

  const clearVoteTimer = (roomCode: string) => {
    const t = voteTimers.get(roomCode);
    if (t) {
      t.cancel();
      voteTimers.delete(roomCode);
    }
  };

  socket.on('net:ping', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowPing(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many ping requests'));
        return;
      }
      if (
        !isPlainObject(payload) ||
        typeof payload.clientTime !== 'number' ||
        !Number.isFinite(payload.clientTime)
      ) {
        ack?.(ackErr('INVALID_PAYLOAD', 'Invalid ping payload'));
        return;
      }
      ack?.(ackOk({ clientTime: payload.clientTime, serverTime: ctx.clock.now() }));
    } catch (err) {
      logger.error('net:ping handler error', err);
    }
  });

  socket.on('room:list', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many room requests'));
        return;
      }
      ack?.(ackOk(ctx.roomManager.listPublicRooms()));
    } catch (err) {
      logger.error('room:list error', err);
    }
  });

  socket.on('room:create', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many room requests'));
        return;
      }
      const parsed = parseRoomCreate(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }

      const prev = ctx.roomManager.leaveSocket(socket.id);
      if (prev) {
        socket.leave(prev.room.code);
        if (prev.deleted) {
          clearVoteTimer(prev.room.code);
          ctx.sessions.get(prev.room.code)?.dispose();
          ctx.sessions.delete(prev.room.code);
        } else {
          if (prev.newHostId && prev.newHostNickname) {
            ctx.io.to(prev.room.code).emit('room:host-migrated', {
              newHostId: prev.newHostId,
              newHostNickname: prev.newHostNickname,
              reason: 'leave',
            });
          }
          ctx.io.to(prev.room.code).emit('room:update', prev.room.toState());
        }
      }

      const { room, player } = ctx.roomManager.createRoom({
        socketId: socket.id,
        playerToken,
        nowMs: ctx.clock.now(),
        ...parsed.data,
      });
      socket.join(room.code);
      ack?.(ackOk({ room: room.toState(), playerId: player.id, role: player.role }));
      ctx.io.to(room.code).emit('room:update', room.toState());
    } catch (err) {
      logger.error('room:create error', err);
    }
  });

  socket.on('room:join', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many room requests'));
        return;
      }
      const parsed = parseRoomJoin(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }

      const joined = ctx.roomManager.joinRoom(parsed.data.code, {
        socketId: socket.id,
        playerToken,
        nowMs: ctx.clock.now(),
        nickname: parsed.data.nickname,
        vehicleId: parsed.data.vehicleId,
        color: parsed.data.color,
        vinyl: parsed.data.vinyl,
        wheelStyle: parsed.data.wheelStyle,
        spoilerStyle: parsed.data.spoilerStyle,
        headlightTint: parsed.data.headlightTint,
        customization: parsed.data.customization,
        steering: parsed.data.steering,
        asSpectator: parsed.data.asSpectator,
      });
      if (!joined.ok) {
        ack?.(ackErr(joined.code, joined.message));
        return;
      }

      socket.join(joined.room.code);
      ack?.(
        ackOk({
          room: joined.room.toState(),
          playerId: joined.player.id,
          role: joined.player.role,
          reconnected: joined.reconnected,
        }),
      );
      ctx.io.to(joined.room.code).emit('room:update', joined.room.toState());

      const session = ctx.sessions.get(joined.room.code);
      if (joined.reconnected && joined.player.role === 'racer' && session) {
        const info = session.handlePlayerReconnect(joined.player.id);
        socket.emit('race:load', info.loadPayload);
        if (info.phase === 'countdown') {
          socket.emit('race:countdown', {
            startAt: info.startAt,
            durationMs: Math.max(0, info.startAt - ctx.clock.now()),
          });
        } else if (info.phase === 'racing' || info.phase === 'finishing') {
          socket.emit('race:start', { startAt: info.startAt });
        }
      } else if (joined.player.role === 'spectator' && session && joined.room.isRacePhase()) {
        const sync = session.getSpectatorSyncPayload();
        socket.emit('race:load', sync.loadPayload);
        if (sync.phase === 'countdown') {
          socket.emit('race:countdown', {
            startAt: sync.startAt,
            durationMs: Math.max(0, sync.startAt - ctx.clock.now()),
          });
        } else if (sync.phase === 'racing' || sync.phase === 'finishing') {
          socket.emit('race:start', { startAt: sync.startAt });
        }
        socket.emit('race:snapshot', sync.snapshot);
      }
    } catch (err) {
      logger.error('room:join error', err);
    }
  });

  socket.on('room:leave', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const res = ctx.roomManager.leaveSocket(socket.id);
      if (res) {
        socket.leave(res.room.code);
        const session = ctx.sessions.get(res.room.code);
        if (res.deleted) {
          clearVoteTimer(res.room.code);
          session?.dispose();
          ctx.sessions.delete(res.room.code);
        } else {
          if (res.wasInRace) {
            session?.handlePlayerDisconnect(res.player.id);
            ctx.io.to(res.room.code).emit('player:disconnect', {
              playerId: res.player.id,
              nickname: res.player.nickname,
              inRace: true,
            });
          }
          if (res.newHostId && res.newHostNickname) {
            ctx.io.to(res.room.code).emit('room:host-migrated', {
              newHostId: res.newHostId,
              newHostNickname: res.newHostNickname,
              reason: 'leave',
            });
          }
          ctx.io.to(res.room.code).emit('room:update', res.room.toState());
        }
      }
      ack?.(ackOk({ left: true as const }));
    } catch (err) {
      logger.error('room:leave error', err);
    }
  });

  socket.on('room:settings', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many requests'));
        return;
      }
      const patch = sanitizePartialSettings(payload);
      if (!patch) {
        ack?.(ackErr('INVALID_PAYLOAD', 'Invalid match settings'));
        return;
      }
      const res = ctx.roomManager.updateSettings(socket.id, patch);
      if (!res.ok) {
        ack?.(ackErr(res.code, res.message));
        return;
      }
      ack?.(ackOk(res.room.toState()));
      ctx.io.to(res.room.code).emit('room:update', res.room.toState());
    } catch (err) {
      logger.error('room:settings error', err);
    }
  });

  socket.on('player:update', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many requests'));
        return;
      }
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators cannot customize an active race vehicle'));
        return;
      }
      if (!found.room.isLobbyPhase()) {
        ack?.(ackErr('INVALID_PHASE', 'Cannot change vehicle during a race'));
        return;
      }
      const parsed = parsePlayerUpdate(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }
      found.player.vehicleId = parsed.data.vehicleId;
      found.player.color = parsed.data.color;
      found.player.vinyl = parsed.data.vinyl;
      found.player.wheelStyle = parsed.data.wheelStyle;
      found.player.spoilerStyle = parsed.data.spoilerStyle;
      found.player.headlightTint = parsed.data.headlightTint;
      found.player.customization = parsed.data.customization;
      ack?.(ackOk(found.room.toState()));
      ctx.io.to(found.room.code).emit('room:update', found.room.toState());
    } catch (err) {
      logger.error('player:update error', err);
    }
  });

  socket.on('player:steering', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many steering preference updates'));
        return;
      }
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators cannot update racer steering settings'));
        return;
      }
      const parsed = parsePlayerSteering(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }
      found.player.steering = parsed.steering;
      const session = ctx.sessions.get(found.room.code);
      session?.updatePlayerSteering(found.player.id, parsed.steering);
      ack?.(ackOk({ steering: parsed.steering }));
    } catch (err) {
      logger.error('player:steering error', err);
    }
  });

  socket.on('player:ready', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many requests'));
        return;
      }
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators do not ready up as active racers'));
        return;
      }
      if (!found.room.isLobbyPhase()) {
        ack?.(ackErr('INVALID_PHASE', 'Cannot toggle ready during a race'));
        return;
      }
      const parsed = parseReady(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }
      found.player.ready = parsed.ready;
      found.room.recomputeLobbyPhase();
      ack?.(ackOk(found.room.toState()));
      ctx.io.to(found.room.code).emit('room:update', found.room.toState());
    } catch (err) {
      logger.error('player:ready error', err);
    }
  });

  socket.on('chat:send', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowChat(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Slow down quick chat messages'));
        return;
      }
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      const parsed = parseChatSend(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }
      const text = CHAT_TEXT_MAP.get(parsed.messageId);
      if (!text) {
        ack?.(ackErr('INVALID_PAYLOAD', 'Unknown quick chat message'));
        return;
      }
      ctx.io.to(found.room.code).emit('chat:message', {
        id: generateId('msg'),
        senderId: found.player.id,
        senderNickname: found.player.nickname,
        senderRole: found.player.role,
        messageId: parsed.messageId,
        text,
        timestamp: ctx.clock.now(),
      });
      ack?.(ackOk({ sent: true as const }));
    } catch (err) {
      logger.error('chat:send error', err);
    }
  });

  socket.on('vote:start', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer' || found.room.hostId !== found.player.id) {
        ack?.(ackErr('NOT_HOST', 'Only the host can start a course vote'));
        return;
      }
      if (!found.room.settings.votingEnabled) {
        ack?.(ackErr('INVALID_PHASE', 'Voting is disabled in room settings'));
        return;
      }
      if (!found.room.isLobbyPhase() && found.room.phase !== 'results') {
        ack?.(ackErr('INVALID_PHASE', 'Voting is only allowed in lobby or post-race'));
        return;
      }
      clearVoteTimer(found.room.code);
      const vote = found.room.startVote(ctx.clock.now());
      const timer = ctx.clock.setTimeout(() => {
        voteTimers.delete(found.room.code);
        const r = ctx.roomManager.getRoom(found.room.code);
        if (!r || !r.vote?.active) return;
        const done = r.finalizeVote();
        ctx.io.to(r.code).emit('vote:update', done);
        ctx.io.to(r.code).emit('room:update', r.toState());
      }, VOTE_DURATION_MS);
      voteTimers.set(found.room.code, timer);

      ack?.(ackOk(vote));
      ctx.io.to(found.room.code).emit('vote:update', vote);
      ctx.io.to(found.room.code).emit('room:update', found.room.toState());
    } catch (err) {
      logger.error('vote:start error', err);
    }
  });

  socket.on('vote:cast', (payload, rawAck) => {
    try {
      const ack = safeAck(rawAck);
      if (!limiter.allowRoom(ctx.clock.now())) {
        ack?.(ackErr('RATE_LIMITED', 'Too many requests'));
        return;
      }
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators cannot vote on competitive settings'));
        return;
      }
      const parsed = parseVoteCast(payload);
      if (!parsed.ok) {
        ack?.(ackErr(parsed.code, parsed.message));
        return;
      }
      const res = found.room.castVote(found.player.id, parsed.optionId);
      if (!res.ok) {
        ack?.(ackErr(res.code, res.message));
        return;
      }
      let voteOut = res.vote;
      if (res.allVoted) {
        clearVoteTimer(found.room.code);
        voteOut = found.room.finalizeVote() ?? res.vote;
      }
      ack?.(ackOk(voteOut));
      ctx.io.to(found.room.code).emit('vote:update', voteOut);
      ctx.io.to(found.room.code).emit('room:update', found.room.toState());
    } catch (err) {
      logger.error('vote:cast error', err);
    }
  });

  socket.on('race:start', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer' || found.room.hostId !== found.player.id) {
        ack?.(ackErr('NOT_HOST', 'Only the host can start the race'));
        return;
      }
      const can = found.room.canStartRace();
      if (!can.ok) {
        ack?.(ackErr(can.code, can.message));
        return;
      }
      clearVoteTimer(found.room.code);
      if (found.room.vote?.active) {
        found.room.finalizeVote();
      }
      const prevSession = ctx.sessions.get(found.room.code);
      prevSession?.dispose();

      const session = new RaceSession(found.room, ctx.clock, hooks);
      ctx.sessions.set(found.room.code, session);
      ack?.(ackOk({ started: true as const }));
      session.beginLoading();
    } catch (err) {
      logger.error('race:start error', err);
    }
  });

  socket.on('race:loaded', () => {
    try {
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found || found.player.role !== 'racer') return;
      ctx.sessions.get(found.room.code)?.markLoaded(found.player.id);
    } catch (err) {
      logger.error('race:loaded error', err);
    }
  });

  socket.on('player:input', (frame) => {
    try {
      const check = limiter.allowInput(ctx.clock.now());
      if (!check.allowed) {
        if (check.shouldDisconnect) {
          socket.emit('error:notice', {
            code: 'RATE_LIMITED',
            message: 'Disconnected due to excessive input rate',
          });
          socket.disconnect(true);
        }
        return;
      }
      if (!isInputFrame(frame)) return;
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      // Strictly reject spectator input injection
      if (!found || found.player.role !== 'racer') return;
      ctx.sessions.get(found.room.code)?.queueInput(found.player.id, frame);
    } catch (err) {
      logger.error('player:input error', err);
    }
  });

  socket.on('vehicle:reset', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators cannot reset vehicles'));
        return;
      }
      const session = ctx.sessions.get(found.room.code);
      if (!session) {
        ack?.(ackErr('INVALID_PHASE', 'No active race'));
        return;
      }
      const ok = session.requestReset(found.player.id);
      if (!ok) {
        ack?.(ackErr('COOLDOWN', 'Reset is on cooldown'));
        return;
      }
      ack?.(ackOk({ reset: true as const }));
    } catch (err) {
      logger.error('vehicle:reset error', err);
    }
  });

  socket.on('race:rematch', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.player.role !== 'racer') {
        ack?.(ackErr('FORBIDDEN_ROLE', 'Spectators cannot trigger rematch'));
        return;
      }
      if (found.room.phase === 'results') {
        found.player.rematch = true;
        found.room.returnToLobby();
        ctx.sessions.get(found.room.code)?.dispose();
        ctx.sessions.delete(found.room.code);
        ctx.io.to(found.room.code).emit('room:update', found.room.toState());
      } else if (found.room.isLobbyPhase()) {
        found.player.ready = true;
        found.room.recomputeLobbyPhase();
        ctx.io.to(found.room.code).emit('room:update', found.room.toState());
      } else {
        ack?.(ackErr('INVALID_PHASE', 'Rematch not available yet'));
        return;
      }
      ack?.(ackOk(found.room.toState()));
    } catch (err) {
      logger.error('race:rematch error', err);
    }
  });

  socket.on('room:return', (rawAck) => {
    try {
      const ack = safeAck(rawAck);
      const found = ctx.roomManager.getRoomOfSocket(socket.id);
      if (!found) {
        ack?.(ackErr('NOT_IN_ROOM', 'Not in a room'));
        return;
      }
      if (found.room.phase === 'results') {
        found.player.rematch = false;
        found.room.returnToLobby();
        ctx.sessions.get(found.room.code)?.dispose();
        ctx.sessions.delete(found.room.code);
        ctx.io.to(found.room.code).emit('room:update', found.room.toState());
      } else if (!found.room.isLobbyPhase()) {
        ack?.(ackErr('INVALID_PHASE', 'Cannot return to lobby during race'));
        return;
      }
      ack?.(ackOk(found.room.toState()));
    } catch (err) {
      logger.error('room:return error', err);
    }
  });

  socket.on('disconnect', () => {
    try {
      const res = ctx.roomManager.leaveSocket(socket.id);
      if (!res) return;
      const session = ctx.sessions.get(res.room.code);
      if (res.deleted) {
        clearVoteTimer(res.room.code);
        session?.dispose();
        ctx.sessions.delete(res.room.code);
      } else {
        if (res.wasInRace) {
          session?.handlePlayerDisconnect(res.player.id);
        }
        if (res.newHostId && res.newHostNickname) {
          ctx.io.to(res.room.code).emit('room:host-migrated', {
            newHostId: res.newHostId,
            newHostNickname: res.newHostNickname,
            reason: 'disconnect',
          });
        }
        ctx.io.to(res.room.code).emit('player:disconnect', {
          playerId: res.player.id,
          nickname: res.player.nickname,
          inRace: res.wasInRace,
        });
        ctx.io.to(res.room.code).emit('room:update', res.room.toState());
      }
    } catch (err) {
      logger.error('disconnect handler error', err);
    }
  });
}
