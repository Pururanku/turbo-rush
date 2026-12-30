import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_BUILT_TRACKS,
  VEHICLE_LIST,
  computeTunnelFactor,
  type VehicleId,
} from '@turbo-rush/shared';
import { AudioAssetManager } from '../src/game/audio/AudioAssetManager';
import {
  AudioMixer,
  computeBusGains,
  computeCameraAcousticMix,
} from '../src/game/audio/AudioMixer';
import { CollisionAudio } from '../src/game/audio/CollisionAudio';
import { computeEngineBandWeights } from '../src/game/audio/EngineAudio';
import { resolveMusicTrack } from '../src/game/audio/MusicDirector';
import {
  MAX_AUDIBLE_OPPONENTS,
  OPPONENT_AUDIBLE_RADIUS_M,
  selectAudibleOpponents,
} from '../src/game/audio/SpatialOpponentsAudio';
import { computeTireLayerLevels } from '../src/game/audio/TireSurfaceAudio';
import {
  AUDIO_URLS,
  VEHICLE_AUDIO_PROFILES,
  getVehicleEngineBandUrl,
  type AudioSettingsSnapshot,
  type CameraAudioState,
  type LocalAudioTelemetry,
  type OpponentAudioTelemetry,
} from '../src/game/audio/audioTypes';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUDIO_ROOT = path.resolve(__dirname, '../public/assets/audio');

const BASE_SETTINGS: AudioSettingsSnapshot = {
  muteAll: false,
  masterVolume: 0.85,
  musicEnabled: true,
  musicVolume: 0.5,
  engineEnabled: true,
  engineVolume: 0.75,
  opponentVolume: 0.65,
  environmentVolume: 0.5,
  ambientEnabled: true,
  sfxEnabled: true,
  sfxVolume: 0.7,
  interfaceVolume: 0.65,
  dynamicRange: 'standard',
  spatialAudioMode: 'spatial',
  musicTrack: 'auto',
};

const BASE_TELEMETRY: LocalAudioTelemetry = {
  vehicleId: 'hachiro',
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 26,
  speedMs: 26,
  forwardSpeedMs: 26,
  lateralSpeedMs: 0.4,
  rpm: 4600,
  gear: 3,
  throttle: 0.8,
  braking: false,
  reversing: false,
  handbrake: false,
  boosting: false,
  slipAngle: 0.04,
  drifting: false,
  driftFactor: 0,
  rearGrip: 1.0,
  inGutter: false,
  gutterFactor: 0,
  edgeRatio: 0.15,
  tunnelFactor: 0,
  weather: 'clear',
  frozen: false,
};

const BASE_CAMERA: CameraAudioState = {
  mode: 'chase',
  posX: 0,
  posY: 2.5,
  posZ: -6,
  fwdX: 0,
  fwdY: 0,
  fwdZ: 1,
  upX: 0,
  upY: 1,
  upZ: 0,
  velX: 0,
  velY: 0,
  velZ: 25,
  distToHeroM: 6.2,
};

describe('Audio Assets & Ogg Opus Packaging', () => {
  it('ships valid RFC 7845 Ogg Opus files across all 8 categories and all 7 vehicles', () => {
    const manifestPath = path.join(AUDIO_ROOT, 'manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      totalFiles: number;
      assets: { path: string; category: string; bytes: number; rms: number }[];
    };

    const categories = new Set(manifest.assets.map((a) => a.category));
    for (const required of [
      'music',
      'engines',
      'turbochargers',
      'transmissions',
      'tires',
      'collisions',
      'environment',
      'interface',
    ]) {
      expect(categories.has(required)).toBe(true);
    }

    // Verify every single engine band file for all 7 vehicles exists & begins with OggS + OpusHead
    for (const v of VEHICLE_LIST) {
      for (const band of ['idle', 'low', 'mid', 'high', 'decel'] as const) {
        const rel = getVehicleEngineBandUrl(v.id as VehicleId, band).replace(/^\/assets\/audio\//, '');
        const full = path.join(AUDIO_ROOT, rel);
        expect(fs.existsSync(full), `Missing ${rel}`).toBe(true);
        const hdr = fs.readFileSync(full).subarray(0, 48).toString('latin1');
        expect(hdr.startsWith('OggS')).toBe(true);
        expect(hdr.includes('OpusHead')).toBe(true);
      }
    }

    // Verify all soundtrack, tunnel IR, and interface URLs exist on disk
    const checkUrls = [
      ...Object.values(AUDIO_URLS.music),
      ...Object.values(AUDIO_URLS.starters),
      AUDIO_URLS.turbo.spool,
      AUDIO_URLS.turbo.bov,
      AUDIO_URLS.turbo.bovRally,
      ...AUDIO_URLS.turbo.pops,
      ...Object.values(AUDIO_URLS.transmissions),
      ...Object.values(AUDIO_URLS.tires),
      AUDIO_URLS.collisions.carLight,
      AUDIO_URLS.collisions.carHeavy,
      ...AUDIO_URLS.collisions.guardrail,
      AUDIO_URLS.collisions.guardrailScrape,
      ...AUDIO_URLS.collisions.concrete,
      AUDIO_URLS.collisions.debris,
      ...Object.values(AUDIO_URLS.environment),
      ...Object.values(AUDIO_URLS.interface),
    ];

    for (const url of checkUrls) {
      const full = path.join(AUDIO_ROOT, url.replace(/^\/assets\/audio\//, ''));
      expect(fs.existsSync(full), `Missing asset ${url}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(512);
    }
    expect(manifest.totalFiles).toBeGreaterThanOrEqual(80);
  });
});

describe('Layered Multi-RPM Engine Audio Math', () => {
  it('crossfades smoothly from idle to redline with bounded natural playbackRate and decel swap', () => {
    for (const v of VEHICLE_LIST) {
      const profile = VEHICLE_AUDIO_PROFILES[v.id];
      const atIdle = computeEngineBandWeights(profile.idleRpm, 0.1, profile);
      const atMid = computeEngineBandWeights(profile.anchors.mid, 0.9, profile);
      const atHigh = computeEngineBandWeights(profile.redlineRpm, 1.0, profile);
      const atDecel = computeEngineBandWeights(profile.anchors.mid, 0.0, profile);

      expect(atIdle.idle).toBeGreaterThan(0.75);
      expect(atIdle.high).toBe(0);
      expect(atMid.mid).toBeGreaterThan(0.7);
      expect(atHigh.high).toBeGreaterThan(0.85);
      expect(atDecel.decel).toBeGreaterThan(0.5);
      expect(atMid.decel).toBeLessThan(0.15);

      // Playback rates stay strictly bounded to avoid artificial chipmunk stretching
      for (const rate of Object.values(atHigh.playbackRates)) {
        expect(rate).toBeGreaterThanOrEqual(0.5);
        expect(rate).toBeLessThanOrEqual(1.6);
      }
    }
  });
});

describe('Dynamic Tire & Surface Telemetry Mapping', () => {
  it('keeps squeal silent during gentle cornering and ramps realistically under slip, rain, gravel, and gutters', () => {
    const gentle = computeTireLayerLevels({
      ...BASE_TELEMETRY,
      slipAngle: 0.08, // ~4.6 deg gentle bend
      lateralSpeedMs: 1.4,
      drifting: false,
      driftFactor: 0,
    });
    expect(gentle.asphalt).toBeGreaterThan(0.1);
    expect(gentle.squealLight).toBe(0);
    expect(gentle.driftHeavy).toBe(0);

    const drifting = computeTireLayerLevels({
      ...BASE_TELEMETRY,
      slipAngle: 0.36,
      lateralSpeedMs: 6.8,
      drifting: true,
      driftFactor: 0.78,
      rearGrip: 0.55,
    });
    expect(drifting.squealLight).toBeGreaterThan(0.2);
    expect(drifting.driftHeavy).toBeGreaterThan(0.4);

    const wetGutter = computeTireLayerLevels({
      ...BASE_TELEMETRY,
      weather: 'heavy-rain',
      inGutter: true,
      gutterFactor: 0.9,
      edgeRatio: 0.92,
    });
    expect(wetGutter.wetSpray).toBeGreaterThan(0.25);
    expect(wetGutter.gutter).toBeGreaterThan(0.3);
    expect(wetGutter.gravel).toBeGreaterThan(0.1);

    const stopped = computeTireLayerLevels({ ...BASE_TELEMETRY, speedMs: 0.1, drifting: true });
    expect(stopped.squealLight).toBe(0);
    expect(stopped.driftHeavy).toBe(0);
    expect(stopped.asphalt).toBe(0);
  });
});

describe('Adaptive Mixer, Camera Acoustic EQ & Collision Throttling', () => {
  it('respects mute-all and ducks background music during active races', () => {
    const menuGains = computeBusGains(BASE_SETTINGS, false);
    const raceGains = computeBusGains(BASE_SETTINGS, true);
    expect(raceGains.music).toBeLessThan(menuGains.music);
    expect(raceGains.localEngine).toBeGreaterThan(raceGains.music);

    const muted = computeBusGains({ ...BASE_SETTINGS, muteAll: true }, true);
    for (const val of Object.values(muted)) {
      expect(val).toBe(0);
    }
  });

  it('produces distinct cockpit vs chase vs distant cinematic camera acoustic profiles', () => {
    const chase = computeCameraAcousticMix({ ...BASE_CAMERA, mode: 'chase' });
    const cockpit = computeCameraAcousticMix({ ...BASE_CAMERA, mode: 'cockpit' });
    const farCinematic = computeCameraAcousticMix({
      ...BASE_CAMERA,
      mode: 'cinematic',
      distToHeroM: 42,
    });

    expect(cockpit.exteriorCutoffHz).toBeLessThan(chase.exteriorCutoffHz * 0.35);
    expect(cockpit.cabinResonanceDb).toBeGreaterThan(2);
    expect(cockpit.windScale).toBeLessThan(chase.windScale * 0.5);
    expect(cockpit.transmissionScale).toBeGreaterThan(chase.transmissionScale * 1.8);
    expect(farCinematic.enginePresence).toBeLessThan(chase.enginePresence * 0.55);
  });

  it('throttles rapid frame-by-frame collision triggers cleanly per surface', () => {
    const mixer = new AudioMixer();
    const assets = new AudioAssetManager();
    const coll = new CollisionAudio(mixer, assets);

    expect(coll.trigger({ surface: 'guardrail', severity: 0.6 }, 1000)).toBe(true);
    expect(coll.trigger({ surface: 'guardrail', severity: 0.6 }, 1033)).toBe(false);
    expect(coll.trigger({ surface: 'car', severity: 0.5 }, 1033)).toBe(true);
    expect(coll.trigger({ surface: 'guardrail', severity: 0.7 }, 1250)).toBe(true);
  });
});

describe('3D Spatial Opponent Virtualization, Music Director & Tunnel Zones', () => {
  it('caps active spatial opponents, culls distant/disconnected cars, and computes Doppler/azimuth', () => {
    const opponents: OpponentAudioTelemetry[] = [
      // Approaching from right front
      {
        id: 'opp1',
        vehicleId: 'kage',
        x: 8,
        y: 0,
        z: 14,
        vx: 0,
        vy: 0,
        vz: 10,
        rpm: 5600,
        speedMs: 10,
        drifting: false,
        disconnected: false,
      },
      // Very close left side
      {
        id: 'opp2',
        vehicleId: 'raijin',
        x: -4,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 26,
        rpm: 6200,
        speedMs: 26,
        drifting: true,
        disconnected: false,
      },
      // Mid distance
      {
        id: 'opp3',
        vehicleId: 'kitsune',
        x: 0,
        y: 0,
        z: 35,
        vx: 0,
        vy: 0,
        vz: 25,
        rpm: 7400,
        speedMs: 25,
        drifting: false,
        disconnected: false,
      },
      // 4th car within radius (should be virtualized out by MAX_AUDIBLE_OPPONENTS = 3)
      {
        id: 'opp4',
        vehicleId: 'hayate',
        x: 0,
        y: 0,
        z: 55,
        vx: 0,
        vy: 0,
        vz: 25,
        rpm: 5200,
        speedMs: 25,
        drifting: false,
        disconnected: false,
      },
      // Far car beyond OPPONENT_AUDIBLE_RADIUS_M
      {
        id: 'oppFar',
        vehicleId: 'shiden',
        x: 0,
        y: 0,
        z: OPPONENT_AUDIBLE_RADIUS_M + 40,
        vx: 0,
        vy: 0,
        vz: 30,
        rpm: 6000,
        speedMs: 30,
        drifting: false,
        disconnected: false,
      },
      // Disconnected nearby car (must be culled)
      {
        id: 'oppDc',
        vehicleId: 'enso',
        x: 2,
        y: 0,
        z: -5,
        vx: 0,
        vy: 0,
        vz: 0,
        rpm: 1100,
        speedMs: 0,
        drifting: false,
        disconnected: true,
      },
    ];

    const selected = selectAudibleOpponents(opponents, BASE_CAMERA);
    expect(selected.length).toBe(MAX_AUDIBLE_OPPONENTS);
    expect(selected[0].opponent.id).toBe('opp2');
    expect(selected.some((s) => s.opponent.id === 'oppFar' || s.opponent.id === 'oppDc')).toBe(false);
    // Approaching car (opp1 slower ahead while listener approaches at 25 m/s) has Doppler > 1
    const opp1 = selected.find((s) => s.opponent.id === 'opp1')!;
    expect(opp1.dopplerRatio).toBeGreaterThan(1.0);
    // Left-side car (opp2 at x = -4, forward = +z, right = -x in Three.js or +x depending on cross) has non-zero pan
    expect(Math.abs(selected[0].stereoPan)).toBeGreaterThan(0.3);
  });

  it('routes music categories and manual playlist selections cleanly', () => {
    expect(resolveMusicTrack('menu', 'auto').url).toBe(AUDIO_URLS.music.menu);
    expect(resolveMusicTrack('garage', 'auto').url).toBe(AUDIO_URLS.music.garage);
    expect(resolveMusicTrack('race-downhill', 'auto').url).toBe(AUDIO_URLS.music['race-downhill']);
    expect(resolveMusicTrack('results-victory', 'auto').loop).toBe(false);
    expect(resolveMusicTrack('menu', 'midnight-rush').url).toBe(AUDIO_URLS.music['race-circuit']);
    expect(resolveMusicTrack('results-finish', 'tuner-workshop').loop).toBe(true);
  });

  it('provides smooth tunnel acoustic zones across all three mountain tracks', () => {
    for (const track of Object.values(ALL_BUILT_TRACKS)) {
      expect(track.tunnelZones.length).toBeGreaterThanOrEqual(1);
      const tz = track.tunnelZones[0];
      const mid = Math.floor((tz.startSampleIndex + tz.endSampleIndex) / 2);
      expect(computeTunnelFactor(track, 0)).toBe(0);
      expect(computeTunnelFactor(track, mid)).toBe(1);
      const portal = computeTunnelFactor(track, tz.startSampleIndex - 3);
      expect(portal).toBeGreaterThan(0.1);
      expect(portal).toBeLessThan(0.9);
    }
  });
});
