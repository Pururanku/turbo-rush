import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import { AUDIO_URLS, type LocalAudioTelemetry } from './audioTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

interface EnvLoop {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Japanese Mountain Environmental Ambience & Tunnel Air Layer:
 * - Nighttime cedar forest wind & distant mountain crickets (subtle, secondary to engine!)
 * - Weather-synchronized light & heavy mountain rainfall + drainage wash
 * - Speed-proportional aerodynamic chassis wind rush (attenuated in cockpit camera!)
 * - Tunnel bore air pressure & echo resonance smoothly crossfaded with tunnelFactor
 */
export class AmbienceAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private running = false;
  private generation = 0;
  private loops: Partial<Record<'forest' | 'rainLight' | 'rainHeavy' | 'wind' | 'tunnel', EnvLoop>> =
    {};

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  start(): void {
    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('environment');
    if (!ctx || !bus || this.running) return;
    this.running = true;
    const gen = ++this.generation;

    const urlMap = {
      forest: AUDIO_URLS.environment.forestNight,
      rainLight: AUDIO_URLS.environment.rainLight,
      rainHeavy: AUDIO_URLS.environment.rainHeavy,
      wind: AUDIO_URLS.environment.windRush,
      tunnel: AUDIO_URLS.environment.tunnelAmbience,
    } as const;

    void Promise.all([
      this.assets.loadMany(Object.values(urlMap)),
      this.assets.load(AUDIO_URLS.environment.tunnelIr),
    ]).then(() => {
      if (!this.running || gen !== this.generation) return;

      // Feed stereo acoustic tunnel IR directly into AudioMixer's ConvolverNode!
      this.mixer.setTunnelImpulseResponse(this.assets.getCached(AUDIO_URLS.environment.tunnelIr));

      for (const [key, url] of Object.entries(urlMap) as [keyof typeof urlMap, string][]) {
        const buf = this.assets.getCached(url);
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(bus);
        src.start(0, Math.random() * Math.min(0.8, buf.duration * 0.25));
        this.loops[key] = { src, gain };
      }
    });
  }

  update(telemetry: LocalAudioTelemetry): void {
    const ctx = this.mixer.getContext();
    if (!ctx || !this.running) return;
    const now = ctx.currentTime;
    const camMix = this.mixer.getCameraMix();
    const t = clamp(telemetry.tunnelFactor, 0, 1);
    const outsideMask = 1 - t * 0.85; // forest & rain hush naturally inside concrete tunnels

    const forestVol =
      (telemetry.weather === 'heavy-rain' ? 0.08 : 0.24) *
      outsideMask *
      camMix.environmentScale *
      clamp(1 - telemetry.speedMs / 65, 0.3, 1);

    const rainLightVol =
      (telemetry.weather === 'light-rain' ? 0.38 : telemetry.weather === 'snow' ? 0.14 : 0) *
      outsideMask *
      camMix.environmentScale;

    const rainHeavyVol =
      (telemetry.weather === 'heavy-rain' ? 0.56 : 0) * outsideMask * camMix.environmentScale;

    const windVol = telemetry.frozen
      ? 0
      : Math.pow(clamp((telemetry.speedMs - 14) / 38, 0, 1.2), 1.4) * 0.42 * camMix.windScale;

    const tunnelVol = telemetry.frozen
      ? 0
      : t * (0.24 + clamp(telemetry.speedMs / 46, 0, 1) * 0.32) * camMix.environmentScale;

    this.loops.forest?.gain.gain.setTargetAtTime(forestVol, now, 0.15);
    this.loops.rainLight?.gain.gain.setTargetAtTime(rainLightVol, now, 0.12);
    this.loops.rainHeavy?.gain.gain.setTargetAtTime(rainHeavyVol, now, 0.12);
    if (this.loops.wind) {
      this.loops.wind.gain.gain.setTargetAtTime(windVol, now, 0.09);
      this.loops.wind.src.playbackRate.setTargetAtTime(
        clamp(0.82 + (telemetry.speedMs / 50) * 0.42, 0.8, 1.35),
        now,
        0.1,
      );
    }
    if (this.loops.tunnel) {
      this.loops.tunnel.gain.gain.setTargetAtTime(tunnelVol, now, 0.14);
      this.loops.tunnel.src.playbackRate.setTargetAtTime(
        clamp(0.85 + (telemetry.speedMs / 52) * 0.3, 0.82, 1.25),
        now,
        0.12,
      );
    }
  }

  stop(): void {
    this.running = false;
    this.generation++;
    for (const loop of Object.values(this.loops)) {
      if (!loop) continue;
      try {
        loop.src.stop();
        loop.src.disconnect();
        loop.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.loops = {};
  }
}
