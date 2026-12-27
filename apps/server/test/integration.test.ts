import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  RaceCountdownPayload,
  RoomJoinedData,
  ServerToClientEvents,
  Snapshot,
} from '@turbo-rush/shared';
import { createTurboRushServer, type TurboRushServer } from '../src/index';

type TestClient = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectClient(url: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const client: TestClient = createClient(url, {
      transports: ['websocket'],
      forceNew: true,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

describe('Socket.IO server integration', () => {
  let srv: TurboRushServer;
  let url = '';
  const clients: TestClient[] = [];

  beforeAll(async () => {
    srv = createTurboRushServer({ port: 0, host: '127.0.0.1', serveClient: false });
    await new Promise<void>((resolve) => {
      srv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('No address');
    url = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const c of clients) c.disconnect();
    await srv.close();
  });

  it('coordinates room creation, join, ready, countdown with identical startAt, and snapshots', async () => {
    const a = await connectClient(url);
    const b = await connectClient(url);
    clients.push(a, b);

    const createRes = await new Promise<Ack<RoomJoinedData>>((resolve) => {
      a.emit('room:create', { nickname: 'Alpha', vehicleId: 'velocity', color: '#00E5FF' }, resolve);
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const code = createRes.data.room.code;

    const joinRes = await new Promise<Ack<RoomJoinedData>>((resolve) => {
      b.emit('room:join', { code, nickname: 'Bravo', vehicleId: 'phantom', color: '#8B5CF6' }, resolve);
    });
    expect(joinRes.ok).toBe(true);
    if (!joinRes.ok) return;

    await new Promise((r) => a.emit('player:ready', { ready: true }, r));
    await new Promise((r) => b.emit('player:ready', { ready: true }, r));

    const cdA = new Promise<RaceCountdownPayload>((r) => a.once('race:countdown', r));
    const cdB = new Promise<RaceCountdownPayload>((r) => b.once('race:countdown', r));
    const snapA = new Promise<Snapshot>((r) => a.once('race:snapshot', r));

    a.once('race:load', () => a.emit('race:loaded'));
    b.once('race:load', () => b.emit('race:loaded'));

    const startRes = await new Promise<Ack<{ started: true }>>((resolve) => {
      a.emit('race:start', resolve);
    });
    expect(startRes.ok).toBe(true);

    const [countdownA, countdownB] = await Promise.all([cdA, cdB]);
    expect(countdownA.startAt).toBe(countdownB.startAt);
    expect(countdownA.durationMs).toBe(3000);

    const snapshot = await snapA;
    expect(snapshot.players).toHaveLength(2);
  }, 15_000);

  it('rejects malformed payloads and survives missing acks without crashing', async () => {
    const c = await connectClient(url);
    clients.push(c);

    // Malformed room:create
    const badCreate = await new Promise<Ack<RoomJoinedData>>((resolve) => {
      (c as unknown as Socket).emit('room:create', null, resolve);
    });
    expect(badCreate.ok).toBe(false);
    if (!badCreate.ok) expect(badCreate.error.code).toBe('INVALID_PAYLOAD');

    // Malformed room:join code
    const badJoin = await new Promise<Ack<RoomJoinedData>>((resolve) => {
      c.emit('room:join', { code: 'bad!', nickname: 'Valid', vehicleId: 'velocity', color: '#00E5FF' }, resolve);
    });
    expect(badJoin.ok).toBe(false);
    if (!badJoin.ok) expect(badJoin.error.code).toBe('INVALID_ROOM_CODE');

    // Missing ack should not crash server
    (c as unknown as Socket).emit('room:create', { nickname: 'NoAck', vehicleId: 'velocity', color: '#00E5FF' });
    (c as unknown as Socket).emit('player:input', { seq: -999, throttle: 9, steer: Number.NaN });

    // Flood inputs to verify rate limiting does not crash server
    for (let i = 0; i < 120; i++) {
      c.emit('player:input', { seq: i, throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false });
    }

    const healthResp = await fetch(`${url}/health`);
    const health = (await healthResp.json()) as { ok: boolean };
    expect(health.ok).toBe(true);
  });
});
