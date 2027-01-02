import { describe, expect, it } from 'vitest';
import {
  KUROYAMA_PASS,
  KUROYAMA_PEAK_DOWNHILL,
  RECONNECT_GRACE_MS,
  TICK_DT,
  computeAutopilotInput,
  computeSlipstreamTarget,
  createInitialCarState,
  getVehicleDef,
  stepCar,
  type RaceResults,
} from '@turbo-rush/shared';
import { RoomManager } from '../src/rooms/RoomManager';
import { RaceSession } from '../src/game/RaceSession';
import { FakeClock } from '../src/services/clock';

const pArgs = (n: string, tok = 'a'.repeat(32)) => ({
  socketId: `sock_${n}`,
  playerToken: tok,
  nickname: n,
  vehicleId: 'hachiro' as const,
  color: '#F4F0E8' as const,
});

describe('RoomManager & Room state machine', () => {
  it('validates creation, joining, capacity, host permissions, and ready gates', () => {
    const rm = new RoomManager(30);
    const { room, player: host } = rm.createRoom(pArgs('Host'));
    expect(room.code).toHaveLength(6);
    expect(room.hostId).toBe(host.id);
    expect(room.phase).toBe('waiting');

    // Join nonexistent room
    const missing = rm.joinRoom('ZZZZZZ', pArgs('Ghost'));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('ROOM_NOT_FOUND');

    // Cannot start with only 1 player
    expect(room.canStartRace().ok).toBe(false);

    // Join 5 more players (total 6 = full)
    for (let i = 2; i <= 6; i++) {
      const joined = rm.joinRoom(room.code, pArgs(`P${i}`, String(i).repeat(32)));
      expect(joined.ok).toBe(true);
    }

    // 7th player rejected as ROOM_FULL
    const seventh = rm.joinRoom(room.code, pArgs('P7', '7'.repeat(32)));
    expect(seventh.ok).toBe(false);
    if (!seventh.ok) expect(seventh.code).toBe('ROOM_FULL');

    // Non-host cannot change settings
    const nonHostSet = rm.updateSettings('sock_P2', { laps: 1 });
    expect(nonHostSet.ok).toBe(false);
    if (!nonHostSet.ok) expect(nonHostSet.code).toBe('NOT_HOST');

    // Host can change settings
    const hostSet = rm.updateSettings('sock_Host', { laps: 1 });
    expect(hostSet.ok).toBe(true);
    expect(room.settings.laps).toBe(1);

    // Not all ready -> cannot start
    expect(room.canStartRace().ok).toBe(false);

    // Ready all -> phase becomes lobby-ready
    for (const p of room.players.values()) p.ready = true;
    room.recomputeLobbyPhase();
    expect(room.phase).toBe('lobby-ready');
    expect(room.canStartRace().ok).toBe(true);
  });

  it('throws on illegal phase transitions', () => {
    const rm = new RoomManager(30);
    const { room } = rm.createRoom(pArgs('Host'));
    expect(() => room.transition('racing')).toThrow(/Illegal room phase transition/);
    expect(() => room.transition('results')).toThrow(/Illegal room phase transition/);
  });

  it('transfers host ownership when host leaves lobby or disconnects during race', () => {
    const rm = new RoomManager(30);
    const { room } = rm.createRoom(pArgs('Host'));
    const p2 = rm.joinRoom(room.code, pArgs('Bravo', 'b'.repeat(32)));
    expect(p2.ok).toBe(true);

    rm.leaveSocket('sock_Host');
    expect(room.players.size).toBe(1);
    if (p2.ok) expect(room.hostId).toBe(p2.player.id);
  });

  it('rejects joining while a race is in progress', () => {
    const rm = new RoomManager(30);
    const { room } = rm.createRoom(pArgs('Alpha'));
    rm.joinRoom(room.code, pArgs('Bravo', 'b'.repeat(32)));
    for (const p of room.players.values()) p.ready = true;
    room.recomputeLobbyPhase();
    room.transition('loading');

    const late = rm.joinRoom(room.code, pArgs('Late', 'c'.repeat(32)));
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.code).toBe('RACE_IN_PROGRESS');
  });
});

describe('RaceSession lifecycle with FakeClock', () => {
  function setupTwoPlayerRoom(laps = 1, finishTimeoutSec = 10) {
    const clock = new FakeClock();
    const rm = new RoomManager(finishTimeoutSec);
    const { room, player: a } = rm.createRoom({
      ...pArgs('Alpha', 'a'.repeat(32)),
      vehicleId: 'kage',
    });
    const j = rm.joinRoom(room.code, {
      ...pArgs('Bravo', 'b'.repeat(32)),
      vehicleId: 'raijin',
    });
    if (!j.ok) throw new Error('join failed');
    const b = j.player;
    room.settings.laps = laps;
    a.ready = true;
    b.ready = true;
    room.recomputeLobbyPhase();

    let finalResults: RaceResults | null = null;
    const session = new RaceSession(room, clock, {
      onRoomUpdate: () => undefined,
      onLoad: () => undefined,
      onCountdown: () => undefined,
      onStart: () => undefined,
      onSnapshot: () => undefined,
      onEvent: () => undefined,
      onFinish: () => undefined,
      onResults: (_code, res) => {
        finalResults = res;
      },
      onReturnedToLobby: () => undefined,
    });

    return { clock, rm, room, a, b, session, getResults: () => finalResults };
  }

  it('completes a 1-lap autopilot race with ordered results', () => {
    const { room, a, b, session, getResults } = setupTwoPlayerRoom(1);
    session.beginLoading();
    session.markLoaded(a.id);
    expect(room.phase).toBe('loading');
    session.markLoaded(b.id);
    expect(room.phase).toBe('countdown');
    session.beginRacing();
    expect(room.phase).toBe('racing');

    for (let t = 0; t < 30 * 120 && room.phase !== 'results'; t++) {
      const ca = session.sim.getCarState(a.id)!;
      const cb = session.sim.getCarState(b.id)!;
      session.queueInput(a.id, computeAutopilotInput(ca, KUROYAMA_PASS, t + 1, 0));
      session.queueInput(b.id, computeAutopilotInput(cb, KUROYAMA_PASS, t + 1, 0));
      session.tickOnce();
    }

    const res = getResults();
    expect(room.phase).toBe('results');
    expect(res).not.toBeNull();
    expect(res!.entries).toHaveLength(2);
    expect(res!.entries[0].place).toBe(1);
    expect(res!.entries[1].place).toBe(2);
    expect(res!.entries[0].status).toBe('finished');
    expect(res!.entries[1].status).toBe('finished');
    expect(res!.entries[0].totalTimeMs!).toBeLessThanOrEqual(res!.entries[1].totalTimeMs!);
    session.dispose();
  });

  it('marks unfinished racer DNF after finish timeout', () => {
    const { clock, room, a, b, session, getResults } = setupTwoPlayerRoom(1, 10);
    session.beginLoading();
    session.markLoaded(a.id);
    session.markLoaded(b.id);
    session.beginRacing();

    // Only Alpha drives; Bravo sits idle
    for (let t = 0; t < 30 * 90 && room.phase === 'racing'; t++) {
      const ca = session.sim.getCarState(a.id)!;
      session.queueInput(a.id, computeAutopilotInput(ca, KUROYAMA_PASS, t + 1, 0));
      session.tickOnce();
    }
    expect(room.phase).toBe('finishing');

    // Advance past 10s finish timeout
    clock.advance(10_500);
    const res = getResults();
    expect(room.phase).toBe('results');
    const bravoEntry = res!.entries.find((e) => e.playerId === b.id)!;
    expect(bravoEntry.status).toBe('dnf');
    session.dispose();
  });

  it('handles disconnect grace period and reconnection within grace', () => {
    const { clock, rm, room, a, b, session, getResults } = setupTwoPlayerRoom(1);
    session.beginLoading();
    session.markLoaded(a.id);
    session.markLoaded(b.id);
    session.beginRacing();

    // Disconnect Bravo and reconnect within grace
    session.handlePlayerDisconnect(b.id);
    b.connected = false;
    expect(session.sim.getProgress(b.id)?.disconnected).toBe(true);
    const rejoin = rm.joinRoom(room.code, {
      ...pArgs('Bravo', 'b'.repeat(32)),
      socketId: 'sock_Bravo_new',
    });
    expect(rejoin.ok).toBe(true);
    if (rejoin.ok) {
      expect(rejoin.reconnected).toBe(true);
      session.handlePlayerReconnect(b.id);
    }
    expect(session.sim.getProgress(b.id)?.disconnected).toBe(false);

    // Now disconnect permanently past grace period
    b.connected = false;
    session.handlePlayerDisconnect(b.id);
    clock.advance(RECONNECT_GRACE_MS + 100);
    session.finalizeResults();
    const bravoRes = getResults()!.entries.find((e) => e.playerId === b.id)!;
    expect(bravoRes.status).toBe('disconnected');

    // Test rematch return-to-lobby flag preservation
    a.rematch = true;
    room.returnToLobby();
    expect(room.players.has(a.id)).toBe(true);
    expect(room.players.get(a.id)!.ready).toBe(true);
    expect(room.players.has(b.id)).toBe(false);
    expect(room.phase).toBe('waiting');
    session.dispose();
  });

  it('runs a server-authoritative Downhill Sprint with coerced single-run laps and exact client prediction parity', () => {
    const clock = new FakeClock(2_000_000);
    const rm = new RoomManager(15);
    const { room, player: a } = rm.createRoom(pArgs('Summit', 'e'.repeat(32)));
    const joined = rm.joinRoom(room.code, pArgs('Valley', 'f'.repeat(32)));
    if (!joined.ok) throw new Error('join failed');
    const b = joined.player;

    // Host switches to Downhill Sprint -> laps coerced to 1
    const upd = rm.updateSettings(a.socketId, { trackId: 'kuroyama-peak-downhill', laps: 4 });
    expect(upd.ok).toBe(true);
    expect(room.settings.trackId).toBe('kuroyama-peak-downhill');
    expect(room.settings.laps).toBe(1);

    a.ready = true;
    b.ready = true;
    room.recomputeLobbyPhase();

    let results: RaceResults | null = null;
    const session = new RaceSession(room, clock, {
      onRoomUpdate: () => undefined,
      onLoad: () => undefined,
      onCountdown: () => undefined,
      onStart: () => undefined,
      onSnapshot: () => undefined,
      onEvent: () => undefined,
      onFinish: () => undefined,
      onResults: (_c, res) => {
        results = res;
      },
      onReturnedToLobby: () => undefined,
    });

    session.beginLoading();
    session.markLoaded(a.id);
    session.markLoaded(b.id);
    session.beginRacing();

    // Verify client prediction matches authoritative server 3D position & pitch on downhill slope
    const slotA = KUROYAMA_PEAK_DOWNHILL.spawnSlots[0];
    const vehA = getVehicleDef(a.vehicleId);
    let predictedA = createInitialCarState(
      slotA.x,
      slotA.z,
      slotA.yaw,
      slotA.trackIndex,
      vehA.nitroCapacity,
      slotA.y,
      slotA.pitch,
    );
    expect(predictedA.y).toBeGreaterThan(340);

    for (let t = 0; t < 30 * 140 && room.phase !== 'results'; t++) {
      const ca = session.sim.getCarState(a.id)!;
      const cb = session.sim.getCarState(b.id)!;
      const inA = computeAutopilotInput(ca, KUROYAMA_PEAK_DOWNHILL, t + 1, -3.5);
      const inB = computeAutopilotInput(cb, KUROYAMA_PEAK_DOWNHILL, t + 1, 3.5);
      session.queueInput(a.id, inA);
      session.queueInput(b.id, inB);
      session.tickOnce();

      // Compare client prediction against server for first 60 ticks before any car-to-car bump
      if (t < 60) {
        const slipTarget = computeSlipstreamTarget(
          a.id,
          predictedA,
          [{ id: b.id, state: cb, eligibleLeader: true }],
          room.settings.collisionMode,
        );
        predictedA = stepCar(
          predictedA,
          inA,
          vehA,
          KUROYAMA_PEAK_DOWNHILL,
          TICK_DT,
          false,
          room.settings.handlingMode,
          { weather: room.settings.weather, slipstreamTarget: slipTarget },
        ).state;
        const srvA = session.sim.getCarState(a.id)!;
        expect(Math.hypot(predictedA.x - srvA.x, predictedA.y - srvA.y, predictedA.z - srvA.z)).toBeLessThan(0.001);
        expect(Math.abs(predictedA.pitch - srvA.pitch)).toBeLessThan(0.0001);
      }
    }

    expect(room.phase).toBe('results');
    expect(results).not.toBeNull();
    expect(results!.trackId).toBe('kuroyama-peak-downhill');
    expect(results!.entries.every((e) => e.status === 'finished')).toBe(true);
    // Final car elevation dropped all the way down to valley floor (~0m world / 500m ASL)
    expect(session.sim.getCarState(a.id)!.y).toBeLessThan(5);
    session.dispose();
  });

  it('keeps tickOnce dt deterministic', () => {
    expect(TICK_DT).toBeCloseTo(1 / 30, 5);
  });
});
