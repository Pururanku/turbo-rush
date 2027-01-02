import { describe, expect, it } from 'vitest';
import {
  STEERING_LIMITS,
  getSteeringPreset,
  type SteeringSettings,
} from '@turbo-rush/shared';
import { RaceSession } from '../src/game/RaceSession';
import { RoomManager } from '../src/rooms/RoomManager';
import { FakeClock } from '../src/services/clock';
import { parsePlayerSteering, parseRoomCreate } from '../src/validation/payloads';

describe('Authoritative Server Steering Validation & Synchronization', () => {
  it('sanitizes tampered steering payloads on room:create and player:steering and applies them live per racer', () => {
    const parsedCreate = parseRoomCreate({
      nickname: 'Takumi',
      vehicleId: 'hachiro',
      color: '#0754A6',
      steering: {
        preset: 'responsive',
        sensitivity: 99,
        responseSpeed: 42,
        returnSpeed: 0.01,
        highSpeedAssist: -1,
      },
    });
    expect(parsedCreate.ok).toBe(true);
    if (!parsedCreate.ok) return;
    expect(parsedCreate.data.steering.sensitivity).toBe(STEERING_LIMITS.sensitivity.max);
    expect(parsedCreate.data.steering.responseSpeed).toBe(STEERING_LIMITS.responseSpeed.max);
    expect(parsedCreate.data.steering.returnSpeed).toBe(STEERING_LIMITS.returnSpeed.min);
    expect(parsedCreate.data.steering.highSpeedAssist).toBe(STEERING_LIMITS.highSpeedAssist.min);

    const badSteer = parsePlayerSteering({ steering: 'invalid' });
    expect(badSteer.ok).toBe(false);

    const clock = new FakeClock();
    const rm = new RoomManager(10);
    const { room, player: p1 } = rm.createRoom({
      socketId: 's1',
      playerToken: 'a'.repeat(32),
      nickname: 'SmoothDriver',
      vehicleId: 'hachiro',
      color: '#0754A6',
      steering: getSteeringPreset('smooth'),
    });
    const joined = rm.joinRoom(room.code, {
      socketId: 's2',
      playerToken: 'b'.repeat(32),
      nickname: 'RespDriver',
      vehicleId: 'hachiro',
      color: '#D92C32',
      steering: getSteeringPreset('responsive'),
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const p2 = joined.player;

    p1.ready = true;
    p2.ready = true;
    room.recomputeLobbyPhase();

    const session = new RaceSession(room, clock, {
      onRoomUpdate: () => undefined,
      onLoad: () => undefined,
      onCountdown: () => undefined,
      onStart: () => undefined,
      onSnapshot: () => undefined,
      onEvent: () => undefined,
      onFinish: () => undefined,
      onResults: () => undefined,
      onReturnedToLobby: () => undefined,
    });
    session.beginLoading();
    session.markLoaded(p1.id);
    session.markLoaded(p2.id);
    session.beginRacing();

    // Accelerate straight for 2s, then apply an identical 100ms (3-tick) left tap to both cars
    for (let t = 1; t <= 63; t++) {
      const steer = t > 60 ? 1 : 0;
      session.queueInput(p1.id, { seq: t, throttle: 1, brake: 0, steer, handbrake: false, nitro: false });
      session.queueInput(p2.id, { seq: t, throttle: 1, brake: 0, steer, handbrake: false, nitro: false });
      session.tickOnce();
    }

    const s1 = session.sim.getCarState(p1.id)!;
    const s2 = session.sim.getCarState(p2.id)!;
    // Responsive preset ramps faster than Smooth preset for identical digital input, independently per player
    expect(s2.steerInput).toBeGreaterThan(s1.steerInput);

    // Live mid-race steering update applies cleanly without disturbing other racers
    const liveUpdate: SteeringSettings = getSteeringPreset('responsive');
    const parsedLive = parsePlayerSteering({ steering: liveUpdate });
    expect(parsedLive.ok).toBe(true);
    if (parsedLive.ok) {
      expect(session.updatePlayerSteering(p1.id, parsedLive.steering)).toBe(true);
      expect(session.sim.getPlayerSteering(p1.id)?.preset).toBe('responsive');
      expect(session.sim.getPlayerSteering(p2.id)?.preset).toBe('responsive');
    }

    session.dispose();
  });
});
