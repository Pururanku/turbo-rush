import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import { AUDIO_URLS, type UiSfxName } from './audioTypes';

const UI_GAIN_SCALES: Record<UiSfxName, number> = {
  select: 0.42,
  confirm: 0.56,
  vehicleSelect: 0.65,
  roomJoin: 0.62,
  ready: 0.6,
  countdownTick: 0.72,
  raceGo: 0.85,
  checkpoint: 0.58,
  lap: 0.72,
  turboBoost: 0.78,
  raceFinish: 0.85,
  connectionAlert: 0.55,
};

const UI_COOLDOWN_MS: Partial<Record<UiSfxName, number>> = {
  select: 45,
  confirm: 70,
  checkpoint: 180,
  turboBoost: 240,
  connectionAlert: 400,
};

/**
 * Refined Motorsport Interface & Race-Event Sound Effects Player.
 * Replaces raw retro arcade oscillator beeps with studio-rendered telemetry chimes
 * routed cleanly through the dedicated `interface` mixer bus.
 */
export class InterfaceAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private lastPlayedMs = new Map<UiSfxName, number>();

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  preload(): void {
    void this.assets.preloadInterfaceAssets();
  }

  play(name: UiSfxName, gainMult = 1): void {
    const nowMs = performance.now();
    const minCd = UI_COOLDOWN_MS[name] ?? 50;
    const prev = this.lastPlayedMs.get(name) ?? 0;
    if (nowMs - prev < minCd) return;
    this.lastPlayedMs.set(name, nowMs);

    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('interface');
    if (!ctx || !bus) return;

    const url = AUDIO_URLS.interface[name];
    const cached = this.assets.getCached(url);
    if (cached) {
      this.fireBuffer(ctx, bus, cached, (UI_GAIN_SCALES[name] ?? 0.6) * gainMult);
      return;
    }

    // Lazy-load on first click if not yet cached
    void this.assets.load(url).then((buf) => {
      if (!buf) return;
      const liveCtx = this.mixer.getContext();
      const liveBus = this.mixer.getBus('interface');
      if (liveCtx && liveBus) {
        this.fireBuffer(liveCtx, liveBus, buf, (UI_GAIN_SCALES[name] ?? 0.6) * gainMult);
      }
    });
  }

  private fireBuffer(ctx: AudioContext, bus: GainNode, buf: AudioBuffer, gainVal: number): void {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.2, gainVal));
    src.connect(gain);
    gain.connect(bus);
    src.start();
    src.onended = () => {
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  }
}
