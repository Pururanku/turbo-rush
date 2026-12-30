import type { TrackId, VehicleId, WeatherType } from '@turbo-rush/shared';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AmbienceAudio } from '../audio/AmbienceAudio';
import { AudioAssetManager } from '../audio/AudioAssetManager';
import { AudioMixer } from '../audio/AudioMixer';
import { CollisionAudio } from '../audio/CollisionAudio';
import { LocalEngineAudio } from '../audio/EngineAudio';
import { InterfaceAudio } from '../audio/InterfaceAudio';
import { MusicDirector } from '../audio/MusicDirector';
import { SpatialOpponentsAudio } from '../audio/SpatialOpponentsAudio';
import { TireSurfaceAudio } from '../audio/TireSurfaceAudio';
import type {
  AudioSettingsSnapshot,
  CameraAudioState,
  CollisionAudioEvent,
  LocalAudioTelemetry,
  MusicCategory,
  OpponentAudioTelemetry,
  UiSfxName,
} from '../audio/audioTypes';

function readAudioSettings(): AudioSettingsSnapshot {
  const s = useSettingsStore.getState();
  return {
    muteAll: s.muteAll,
    masterVolume: s.masterVolume,
    musicEnabled: s.musicEnabled,
    musicVolume: s.musicVolume,
    engineEnabled: s.engineEnabled,
    engineVolume: s.engineVolume,
    opponentVolume: s.opponentVolume,
    environmentVolume: s.environmentVolume,
    ambientEnabled: s.ambientEnabled,
    sfxEnabled: s.sfxEnabled,
    sfxVolume: s.sfxVolume,
    interfaceVolume: s.interfaceVolume,
    dynamicRange: s.dynamicRange,
    spatialAudioMode: s.spatialAudioMode,
    musicTrack: s.musicTrack,
  };
}

/**
 * Turbo Rush: Midnight Pass — Unified Adaptive Automotive Audio & Soundtrack Engine.
 * Orchestrates:
 * - 8-bus Web Audio mixer with dynamic range control, peak limiting, camera EQ & tunnel reverb
 * - Shared Ogg Opus AudioBuffer cache with lazy track & vehicle-bank loading
 * - Multi-RPM 5-band layered engine audio for all 7 vehicles + turbo/BOV/pops/transmission
 * - Dynamic slip-driven tire & road surface layers (asphalt, squeal, drift, gravel, grass, wet, gutter)
 * - Cooldown-throttled multi-variation collisions & metallic guardrail scrape
 * - Japanese mountain forest, rainfall, speed wind, and tunnel bore ambience
 * - 3D spatialized virtualized multiplayer opponent audio (zero extra Socket.IO traffic)
 * - Adaptive 6-category original Japanese racing soundtrack with smooth crossfades
 * - Refined motorsport UI & telemetry interface sound effects
 */
class SoundEngine {
  readonly mixer = new AudioMixer();
  readonly assets = new AudioAssetManager();
  readonly engine = new LocalEngineAudio(this.mixer, this.assets);
  readonly tires = new TireSurfaceAudio(this.mixer, this.assets);
  readonly collisions = new CollisionAudio(this.mixer, this.assets);
  readonly ambience = new AmbienceAudio(this.mixer, this.assets);
  readonly opponents = new SpatialOpponentsAudio(this.mixer, this.assets);
  readonly music = new MusicDirector(this.mixer, this.assets);
  readonly ui = new InterfaceAudio(this.mixer, this.assets);

  private initialized = false;
  private raceActive = false;
  private settingsUnsub: (() => void) | null = null;
  private gestureAttached = false;

  private ensureInitialized(): AudioContext | null {
    const ctx = this.mixer.ensureContext();
    if (!ctx) return null;
    this.assets.bindContext(ctx);

    if (!this.initialized) {
      this.initialized = true;
      const snap = readAudioSettings();
      this.mixer.applySettings(snap);
      this.music.setEnabled(snap.musicEnabled && !snap.muteAll);
      this.music.setPlaylist(snap.musicTrack);
      this.ui.preload();

      this.settingsUnsub = useSettingsStore.subscribe(() => {
        this.syncSettings();
      });
    }
    return ctx;
  }

  /** Attach lightweight one-time browser autoplay unlock listeners on first pointer/keyboard gesture */
  attachAutoplayUnlock(): void {
    if (typeof window === 'undefined' || this.gestureAttached) return;
    this.gestureAttached = true;
    const onGesture = () => {
      this.unlock();
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }

  unlock(): void {
    const ctx = this.ensureInitialized();
    if (!ctx) return;
    this.syncSettings();
    this.music.onUnlocked();
  }

  syncSettings(): void {
    const snap = readAudioSettings();
    this.mixer.applySettings(snap);
    this.music.setEnabled(snap.musicEnabled && !snap.muteAll);
    this.music.setPlaylist(snap.musicTrack);
    this.opponents.setMode(snap.spatialAudioMode);
  }

  /** Smoothly transitions the original Japanese soundtrack for the active screen/context */
  setMusicContext(category: MusicCategory): void {
    this.ensureInitialized();
    this.mixer.setInActiveRace(category === 'race-circuit' || category === 'race-downhill');
    this.syncSettings();
    this.music.setContext(category);
  }

  setRaceMusicForTrack(trackId: TrackId): void {
    const cat: MusicCategory =
      trackId === 'kuroyama-peak-downhill' ? 'race-downhill' : 'race-circuit';
    this.setMusicContext(cat);
  }

  /** Starts all live race audio layers cleanly (engine, tires, collisions, ambience, spatial opponents) */
  startRaceAudio(
    vehicleId: VehicleId = 'hachiro',
    opponentVehicleIds: readonly VehicleId[] = [],
    playIgnition = true,
  ): void {
    const ctx = this.ensureInitialized();
    if (!ctx) return;
    this.raceActive = true;
    const snap = readAudioSettings();
    this.mixer.setInActiveRace(true);
    this.mixer.applySettings(snap);

    this.engine.start(vehicleId, playIgnition);
    this.tires.start();
    this.collisions.start();
    this.ambience.start();
    this.opponents.start(snap.spatialAudioMode, opponentVehicleIds);
  }

  /** Backwards-compatible alias used by existing hooks */
  startEngine(vehicleId: VehicleId = 'hachiro'): void {
    this.startRaceAudio(vehicleId, [], true);
  }

  /**
   * Per-frame (~60 Hz) continuous telemetry update driven from GameCanvas `useFrame`
   * strictly AFTER vehicle transforms and camera matrices have updated.
   */
  updateRaceFrame(
    local: LocalAudioTelemetry,
    opponents: readonly OpponentAudioTelemetry[],
    camera: CameraAudioState,
    dt: number,
  ): void {
    if (!this.raceActive) return;
    if (!this.mixer.getContext()) return;

    this.mixer.updateCameraAndTunnel(camera, local.tunnelFactor);
    this.engine.update(local, dt);
    this.tires.update(local);
    this.collisions.updateScrape(local.speedMs, local.frozen);
    this.ambience.update(local);
    this.opponents.update(opponents, camera, local.frozen);
  }

  /** Legacy compatibility wrapper (safe no-op if full frame updater is active) */
  updateEngine(
    speedMs: number,
    boosting: boolean,
    rpm = 2000,
    gear = 1,
    drifting = false,
    driftFactor = 0,
    inGutter = false,
    weather: WeatherType = 'clear',
    _nearestRivalDistM = 999,
  ): void {
    if (!this.raceActive || !this.mixer.getContext()) return;
    this.engine.update(
      {
        vehicleId: 'hachiro',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: speedMs,
        speedMs,
        forwardSpeedMs: speedMs,
        lateralSpeedMs: 0,
        rpm,
        gear,
        throttle: boosting ? 1 : 0.5,
        braking: false,
        reversing: gear === 0,
        handbrake: false,
        boosting,
        slipAngle: drifting ? 0.3 : 0,
        drifting,
        driftFactor,
        rearGrip: drifting ? 0.6 : 1,
        inGutter,
        gutterFactor: inGutter ? 1 : 0,
        edgeRatio: 0,
        tunnelFactor: 0,
        weather,
        frozen: false,
      },
      0.05,
    );
  }

  triggerCollision(event: CollisionAudioEvent): void {
    if (!this.raceActive) return;
    this.collisions.trigger(event);
  }

  stopRaceAudio(): void {
    this.raceActive = false;
    this.engine.stop();
    this.tires.stop();
    this.collisions.stop();
    this.ambience.stop();
    this.opponents.stop();
    this.mixer.resetRaceEffects();
    this.syncSettings();
  }

  stopEngine(): void {
    this.stopRaceAudio();
  }

  startMusic(): void {
    this.attachAutoplayUnlock();
    this.ensureInitialized();
    this.syncSettings();
    this.music.setContext('menu');
  }

  stopMusic(): void {
    this.music.stop();
  }

  // Refined Motorsport Interface & Race Event Sound Effects
  playUi(name: UiSfxName, gainMult = 1): void {
    this.ensureInitialized();
    this.ui.play(name, gainMult);
  }

  playMenuSelect(): void {
    this.playUi('select');
  }

  playMenuConfirm(): void {
    this.playUi('confirm');
  }

  playVehicleSelect(): void {
    this.playUi('vehicleSelect');
  }

  playRoomJoin(): void {
    this.playUi('roomJoin');
  }

  playReady(): void {
    this.playUi('ready');
  }

  playCountdown(label: string): void {
    this.playUi(label === 'GO!' ? 'raceGo' : 'countdownTick');
  }

  playCheckpoint(): void {
    this.playUi('checkpoint');
  }

  playLap(): void {
    this.playUi('lap');
  }

  playBoost(): void {
    this.playUi('turboBoost');
  }

  playRaceFinish(): void {
    this.playUi('raceFinish');
  }

  playConnectionAlert(): void {
    this.playUi('connectionAlert');
  }

  getDiagnostics(): {
    contextState: string;
    raceActive: boolean;
    activeMusicUrl: string | null;
    cachedBuffers: number;
    failedBuffers: number;
  } {
    const stats = this.assets.getStats();
    return {
      contextState: this.mixer.getContext()?.state ?? 'uninitialized',
      raceActive: this.raceActive,
      activeMusicUrl: this.music.getActiveUrl(),
      cachedBuffers: stats.cachedCount,
      failedBuffers: stats.failedCount,
    };
  }

  dispose(): void {
    this.stopRaceAudio();
    this.stopMusic();
    this.settingsUnsub?.();
    this.settingsUnsub = null;
  }
}

export const soundEngine = new SoundEngine();
