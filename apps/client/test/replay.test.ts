import { describe, expect, it } from 'vitest';
import {
  MAX_REPLAY_FRAMES,
  REPLAY_SAMPLE_INTERVAL_MS,
  ReplayRecorder,
  sampleReplayAtTime,
  type ReplayCarFrame,
} from '../src/game/replay/replayTypes';
import { ReplayGameController } from '../src/game/replay/ReplayGameController';
import { classifyLatency } from '../src/components/ConnectionBadge';

function makeFrame(id: string, x: number, z: number, yaw = 0, speed = 25): ReplayCarFrame {
  return {
    id,
    x,
    y: 0,
    z,
    yaw,
    pitch: 0,
    roll: 0,
    vx: Math.sin(yaw) * speed,
    vy: 0,
    vz: Math.cos(yaw) * speed,
    yawRate: 0,
    slipAngle: 0,
    weightTransfer: 0,
    lateralG: 0,
    steerInput: 0,
    drifting: false,
    driftFactor: 0,
    braking: false,
    reversing: false,
    boostTimer: 0,
    slipstream: 0,
    inGutter: false,
    gear: 3,
    rpm: 5200,
    trackIndex: 0,
    place: 1,
  };
}

describe('Replay Recorder, Playback & Network Latency Indicators', () => {
  it('records frames at ~15 Hz, interpolates smoothly when scrubbed, and enforces bounded memory', () => {
    const rec = new ReplayRecorder({
      trackId: 'kuroyama-pass',
      timeOfDay: 'midnight',
      weather: 'light-rain',
      laps: 1,
      cars: [
        {
          id: 'p1',
          nickname: 'Takumi',
          vehicleId: 'kitsune',
          color: '#E9AA54',
          vinyl: 'two-tone',
          wheelStyle: 'deep-dish',
          spoilerStyle: 'gt-wing',
          headlightTint: 'warm',
          isLocal: true,
        },
      ],
    });

    // Record 5 seconds worth of samples
    for (let t = 0; t <= 5000; t += 100) {
      rec.recordFrame(t, [makeFrame('p1', t * 0.01, t * 0.04, 0.2)]);
    }

    const replay = rec.finalize(null);
    expect(replay.frames.length).toBeGreaterThan(20);
    expect(replay.durationMs).toBe(5000);

    // Midpoint scrub interpolation between timestamps
    const mid = sampleReplayAtTime(replay, 2550);
    expect(mid.length).toBe(1);
    expect(mid[0].x).toBeCloseTo(25.5, 1);
    expect(mid[0].z).toBeCloseTo(102.0, 1);

    // Bounded memory cap under very long sessions
    const longRec = new ReplayRecorder({
      trackId: 'kuroyama-pass',
      timeOfDay: 'midnight',
      weather: 'clear',
      laps: 3,
      cars: [],
    });
    for (let i = 0; i < MAX_REPLAY_FRAMES + 250; i++) {
      longRec.recordFrame(i * (REPLAY_SAMPLE_INTERVAL_MS + 5), []);
    }
    expect(longRec.frameCount).toBeLessThanOrEqual(MAX_REPLAY_FRAMES);
  });

  it('ReplayGameController supports 0.25x..2x speeds, scrubbing, and vehicle switching without physics drift', () => {
    const rec = new ReplayRecorder({
      trackId: 'kuroyama-peak-downhill',
      timeOfDay: 'twilight',
      weather: 'fog',
      laps: 1,
      cars: [
        {
          id: 'c1',
          nickname: 'DriverOne',
          vehicleId: 'hayate',
          color: '#1E4DB7',
          vinyl: 'touge-club',
          wheelStyle: 'rally-gold',
          spoilerStyle: 'stock',
          headlightTint: 'amber-fog',
          isLocal: true,
        },
        {
          id: 'c2',
          nickname: 'DriverTwo',
          vehicleId: 'enso',
          color: '#2F6B4F',
          vinyl: 'clean',
          wheelStyle: '5-spoke',
          spoilerStyle: 'ducktail',
          headlightTint: 'warm',
          isLocal: false,
        },
      ],
    });

    for (let t = 0; t <= 4000; t += 100) {
      rec.recordFrame(t, [
        makeFrame('c1', 0, t * 0.03),
        makeFrame('c2', 3, t * 0.025),
      ]);
    }
    const controller = new ReplayGameController(rec.finalize(null));

    controller.playbackSpeed = 0.25;
    controller.updateRender(1.0); // 1 real second -> 250 ms replay
    expect(controller.currentTimeMs).toBeCloseTo(250, 0);

    controller.playbackSpeed = 2;
    controller.updateRender(1.0); // +2000 ms -> 2250 ms
    expect(controller.currentTimeMs).toBeCloseTo(2250, 0);

    controller.seek(1000);
    expect(controller.currentTimeMs).toBe(1000);
    expect(controller.getRenderCars()[0].state.z).toBeCloseTo(30, 0);

    controller.setFocusedCarId('c2');
    expect(controller.getLocalRenderCar()?.id).toBe('c2');
  });

  it('classifies real round-trip latency into Excellent, Good, Fair, and Poor tiers', () => {
    expect(classifyLatency(24).quality).toBe('Excellent');
    expect(classifyLatency(80).quality).toBe('Good');
    expect(classifyLatency(160).quality).toBe('Fair');
    expect(classifyLatency(280).quality).toBe('Poor');
  });
});
