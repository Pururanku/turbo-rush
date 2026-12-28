import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as ioc, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  SESSION_TOKEN_TTL_MS,
  extractInviteCodeFromSearch,
  type Ack,
  type ClientToServerEvents,
  type PublicRoomSummary,
  type RoomJoinedData,
  type ServerToClientEvents,
} from '@turbo-rush/shared';
import { registerSocketHandlers } from '../src/networking/registerHandlers';
import { RoomManager } from '../src/rooms/RoomManager';
import { FakeClock, realClock } from '../src/services/clock';

const pArgs = (n: string, tok = 'a'.repeat(32)) => ({
  socketId: `sock_${n}`,
  playerToken: tok,
  nickname: n,
  vehicleId: 'kitsune' as const,
  color: '#F4F0E8' as const,
});

describe('Server Phase 1 QoL: Public/Private Rooms, Spectators, Voting, Host Migration & Tokens', () => {
  it('isolates private rooms from the public room browser and parses invite URLs safely', () => {
    const rm = new RoomManager(30);
    const priv = rm.createRoom({ ...pArgs('PrivHost', '1'.repeat(32)), visibility: 'private', roomName: 'Secret Touge' });
    const pub = rm.createRoom({ ...pArgs('PubHost', '2'.repeat(32)), visibility: 'public', roomName: 'Midnight Open Pass' });

    const list = rm.listPublicRooms();
    expect(list).toHaveLength(1);
    expect(list[0].code).toBe(pub.room.code);
    expect(list[0].roomName).toBe('Midnight Open Pass');
    expect(list.some((r) => r.code === priv.room.code)).toBe(false);

    // Invitation link parsing never includes secrets/tokens
    expect(extractInviteCodeFromSearch(`?join=${pub.room.code}`)).toBe(pub.room.code);
    expect(extractInviteCodeFromSearch('?join=invalid!')).toBeNull();
  });

  it('enforces spectator permissions, capacity, and allows spectating active races', () => {
    const rm = new RoomManager(30);
    const { room, player: host } = rm.createRoom({ ...pArgs('Host', '1'.repeat(32)), visibility: 'public' });
    rm.joinRoom(room.code, pArgs('Racer2', '2'.repeat(32)));
    rm.updateSettings(host.socketId, { maxSpectators: 1 });

    // Simulate race in progress
    room.transition('lobby-ready');
    room.transition('loading');
    room.transition('countdown');
    room.transition('racing');

    // New racer blocked during active race
    const lateRacer = rm.joinRoom(room.code, pArgs('LateRacer', '3'.repeat(32)));
    expect(lateRacer.ok).toBe(false);
    if (!lateRacer.ok) expect(lateRacer.code).toBe('RACE_IN_PROGRESS');

    // Spectator permitted during active race
    const spec1 = rm.joinRoom(room.code, { ...pArgs('Spec1', '4'.repeat(32)), asSpectator: true });
    expect(spec1.ok).toBe(true);
    expect(room.spectators.size).toBe(1);
    expect(room.players.size).toBe(2);

    // Second spectator rejected when maxSpectators = 1
    const spec2 = rm.joinRoom(room.code, { ...pArgs('Spec2', '5'.repeat(32)), asSpectator: true });
    expect(spec2.ok).toBe(false);
    if (!spec2.ok) expect(spec2.code).toBe('SPECTATORS_FULL');

    // Spectator cannot change room settings
    const denied = rm.updateSettings('sock_Spec1', { weather: 'snow' });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe('FORBIDDEN_ROLE');

    // Spectator leaves without affecting active racers
    const left = rm.leaveSocket('sock_Spec1');
    expect(left?.deleted).toBe(false);
    expect(left?.wasInRace).toBe(false);
    expect(room.spectators.size).toBe(0);
    expect(room.connectedPlayers().length).toBe(2);
  });

  it('prevents duplicate votes, resolves ties deterministically, and applies winning settings', () => {
    const rm = new RoomManager(30);
    const clock = new FakeClock(1_000_000);
    const { room, player: a } = rm.createRoom(pArgs('A', '1'.repeat(32)));
    const bJoin = rm.joinRoom(room.code, pArgs('B', '2'.repeat(32)));
    if (!bJoin.ok) throw new Error('join failed');
    const b = bJoin.player;

    const vote = room.startVote(clock.now());
    expect(vote.options).toHaveLength(4);

    // Player A votes opt_2 then switches to opt_1 -> no duplicate count
    room.castVote(a.id, 'opt_2');
    room.castVote(a.id, 'opt_1');
    expect(room.vote!.tally.opt_2).toBe(0);
    expect(room.vote!.tally.opt_1).toBe(1);

    // Player B votes opt_2 -> 1-1 tie between opt_1 and opt_2 -> lowest index (opt_1) wins deterministically
    const resB = room.castVote(b.id, 'opt_2');
    expect(resB.ok).toBe(true);
    if (resB.ok) expect(resB.allVoted).toBe(true);

    const done = room.finalizeVote()!;
    expect(done.active).toBe(false);
    expect(done.winnerId).toBe('opt_1');
    const opt1 = done.options[1];
    expect(room.settings.trackId).toBe(opt1.trackId);
    expect(room.settings.weather).toBe(opt1.weather);
    expect(room.settings.timeOfDay).toBe(opt1.timeOfDay);
  });

  it('enforces expiring session token TTL on reconnection and migrates host cleanly on disconnect', () => {
    const rm = new RoomManager(30);
    const t0 = 5_000_000;
    const { room, player: host } = rm.createRoom({ ...pArgs('Host', 'a'.repeat(32)), nowMs: t0 });
    const p2Join = rm.joinRoom(room.code, { ...pArgs('P2', 'b'.repeat(32)), nowMs: t0 });
    if (!p2Join.ok) throw new Error('join failed');
    const p2 = p2Join.player;

    room.transition('lobby-ready');
    room.transition('loading');
    room.transition('countdown');
    room.transition('racing');

    // Host disconnects mid-race -> host migrates to P2
    const left = rm.leaveSocket(host.socketId);
    expect(left?.newHostId).toBe(p2.id);
    expect(room.hostId).toBe(p2.id);

    // Expired token (> TTL) cannot hijack disconnected slot
    const expired = rm.joinRoom(room.code, {
      ...pArgs('Host', 'a'.repeat(32)),
      socketId: 'sock_expired',
      nowMs: t0 + SESSION_TOKEN_TTL_MS + 10_000,
    });
    expect(expired.ok).toBe(false);

    // Valid non-expired token recovers disconnected slot cleanly
    const valid = rm.joinRoom(room.code, {
      ...pArgs('Host', 'a'.repeat(32)),
      socketId: 'sock_recovered',
      nowMs: t0 + 30_000,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.reconnected).toBe(true);
      expect(valid.player.id).toBe(host.id);
    }
  });
});

describe('Socket.IO Phase 1 Integration: Public List, Quick Chat Rate Limit & Spectator Blocks', () => {
  const httpServer = createServer();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer);
  const roomManager = new RoomManager(30);
  const sessions = new Map();
  let port = 0;

  beforeAll(async () => {
    io.on('connection', (socket) => {
      registerSocketHandlers({ io, roomManager, sessions, clock: realClock }, socket);
    });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    io.close();
    httpServer.close();
  });

  it('lists public rooms, broadcasts quick chat with rate limits, and blocks spectator ready', async () => {
    const c1: ClientSocket<ServerToClientEvents, ClientToServerEvents> = ioc(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { playerToken: 'a'.repeat(32) } },
    );
    const c2: ClientSocket<ServerToClientEvents, ClientToServerEvents> = ioc(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { playerToken: 'b'.repeat(32) } },
    );

    try {
      await Promise.all([
        new Promise<void>((r) => c1.on('connect', () => r())),
        new Promise<void>((r) => c2.on('connect', () => r())),
      ]);

      const created = await new Promise<Ack<RoomJoinedData>>((resolve) =>
        c1.emit(
          'room:create',
          {
            nickname: 'PublicHost',
            vehicleId: 'hayate',
            color: '#17243B',
            visibility: 'public',
            roomName: 'Kuroyama Night Run',
          },
          resolve,
        ),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      // Client 2 discovers room via public room:list
      const listed = await new Promise<Ack<PublicRoomSummary[]>>((resolve) =>
        c2.emit('room:list', resolve),
      );
      expect(listed.ok).toBe(true);
      if (listed.ok) {
        expect(listed.data.some((r) => r.code === created.data.room.code)).toBe(true);
      }

      // Client 2 joins as spectator
      const joinedSpec = await new Promise<Ack<RoomJoinedData>>((resolve) =>
        c2.emit(
          'room:join',
          {
            code: created.data.room.code,
            nickname: 'WatchCam',
            vehicleId: 'enso',
            color: '#F4F0E8',
            asSpectator: true,
          },
          resolve,
        ),
      );
      expect(joinedSpec.ok).toBe(true);
      if (joinedSpec.ok) expect(joinedSpec.data.role).toBe('spectator');

      // Spectator blocked from player:ready
      const badReady = await new Promise<Ack<unknown>>((resolve) =>
        c2.emit('player:ready', { ready: true }, resolve),
      );
      expect(badReady.ok).toBe(false);

      // Quick chat broadcasts & rate limits burst > 3
      const receivedTexts: string[] = [];
      c2.on('chat:message', (msg) => receivedTexts.push(msg.text));

      const chatAcks: boolean[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await new Promise<Ack<{ sent: true }>>((resolve) =>
          c1.emit('chat:send', { messageId: 'nice-drift' }, resolve),
        );
        chatAcks.push(res.ok);
      }
      expect(chatAcks.slice(0, 3)).toEqual([true, true, true]);
      expect(chatAcks[4]).toBe(false); // rate limited!
      await new Promise((r) => setTimeout(r, 80));
      expect(receivedTexts.length).toBeGreaterThanOrEqual(3);
      expect(receivedTexts[0]).toBe('Nice drift!');
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});
