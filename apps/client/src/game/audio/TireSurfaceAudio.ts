import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import { AUDIO_URLS, type LocalAudioTelemetry } from './audioTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface TireLayerLevels {
  asphalt: number;
  squealLight: number;
  driftHeavy: number;
  gravel: number;
  grass: number;
  wetSpray: number;
  gutter: number;
}

/**
 * Pure physically-driven tire & surface intensity mapping.
 * Ensures ordinary gentle cornering never triggers excessive tire squeal,
 * while genuine simulated lateral slip, hard braking lockup, wheelspin, wet weather,
 * gravel/grass shoulders, and roadside gutters each drive realistic layered audio.
 */
export function computeTireLayerLevels(t: LocalAudioTelemetry): TireLayerLevels {
  if (t.frozen || t.speedMs < 0.8) {
    return { asphalt: 0, squealLight: 0, driftHeavy: 0, gravel: 0, grass: 0, wetSpray: 0, gutter: 0 };
  }

  const speedNorm = clamp(t.speedMs / 46, 0, 1.25);
  const absSlip = Math.abs(t.slipAngle);
  const absLat = Math.abs(t.lateralSpeedMs);
  const isWet = t.weather === 'light-rain' || t.weather === 'heavy-rain';
  const isSnow = t.weather === 'snow';

  // Surface detection from lateral road-edge ratio (0.86..0.96 = gravel shoulder, >0.96 = roadside grass)
  const onGravel = clamp((t.edgeRatio - 0.83) / 0.14, 0, 1);
  const onGrass = clamp((t.edgeRatio - 0.94) / 0.1, 0, 1);
  const asphaltMask = clamp(1 - onGravel * 0.7 - onGrass * 0.85, 0.15, 1);

  // Normal asphalt tire rolling hum
  const asphalt = Math.pow(speedNorm, 1.1) * 0.34 * asphaltMask;

  // Meaningful tire slip threshold: ordinary gentle steering (< ~9 deg & < 2.5 m/s lat) stays silent!
  const slipExceed = clamp((absSlip - 0.155) / 0.36, 0, 1);
  const latExceed = clamp((absLat - 2.6) / 6.5, 0, 1);
  const hardBrakeLock =
    t.braking && t.speedMs > 14 ? clamp((t.speedMs - 14) / 28, 0, 1) * (t.handbrake ? 0.85 : 0.45) : 0;
  const wheelspin =
    t.throttle > 0.85 && t.gear === 1 && t.speedMs < 13 && t.rpm > 4500 ? 0.38 : 0;
  const gripLoss = clamp((0.92 - t.rearGrip) / 0.45, 0, 1);

  // Wet/snow tires squeal softer & spray more water instead
  const drySquealScale = isWet ? 0.42 : isSnow ? 0.25 : 1.0;

  const combinedSlip = Math.max(slipExceed, latExceed * 0.85, hardBrakeLock, wheelspin, t.driftFactor * 0.8);
  const squealLight =
    t.speedMs > 7.5
      ? clamp(combinedSlip * (0.45 + 0.55 * speedNorm) * 0.52 * drySquealScale * asphaltMask, 0, 0.65)
      : 0;

  const driftHeavy =
    t.drifting && t.speedMs > 9.5
      ? clamp((0.28 + t.driftFactor * 0.72 + gripLoss * 0.25) * 0.64 * drySquealScale, 0, 0.78)
      : 0;

  const gravel = onGravel * clamp(speedNorm * 1.15, 0, 1) * 0.52;
  const grass = onGrass * clamp(speedNorm * 1.1, 0, 1) * 0.42;

  const wetBase = t.weather === 'heavy-rain' ? 0.58 : t.weather === 'light-rain' ? 0.36 : 0;
  const wetSpray = wetBase * Math.pow(speedNorm, 1.2) * (1 + combinedSlip * 0.45);

  const gutter =
    t.inGutter && t.speedMs > 8
      ? clamp(Math.max(0.35, t.gutterFactor) * clamp(t.speedMs / 30, 0.35, 1.1) * 0.58, 0, 0.68)
      : 0;

  return { asphalt, squealLight, driftHeavy, gravel, grass, wetSpray, gutter };
}

interface TireLoop {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Dynamic multi-layer tire & road-surface audio controller.
 */
export class TireSurfaceAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private running = false;
  private generation = 0;
  private loops: Partial<Record<keyof TireLayerLevels, TireLoop>> = {};

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  start(): void {
    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('tires');
    if (!ctx || !bus || this.running) return;
    this.running = true;
    const gen = ++this.generation;

    const urlMap: Record<keyof TireLayerLevels, string> = {
      asphalt: AUDIO_URLS.tires.asphalt,
      squealLight: AUDIO_URLS.tires.squealLight,
      driftHeavy: AUDIO_URLS.tires.driftHeavy,
      gravel: AUDIO_URLS.tires.gravel,
      grass: AUDIO_URLS.tires.grass,
      wetSpray: AUDIO_URLS.tires.wetSpray,
      gutter: AUDIO_URLS.tires.gutter,
    };

    void this.assets.loadMany(Object.values(urlMap)).then(() => {
      if (!this.running || gen !== this.generation) return;
      for (const [key, url] of Object.entries(urlMap) as [keyof TireLayerLevels, string][]) {
        const buf = this.assets.getCached(url);
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(bus);
        src.start(0, Math.random() * Math.min(0.4, buf.duration * 0.2));
        this.loops[key] = { src, gain };
      }
    });
  }

  update(telemetry: LocalAudioTelemetry): void {
    const ctx = this.mixer.getContext();
    if (!ctx || !this.running) return;
    const now = ctx.currentTime;
    const levels = computeTireLayerLevels(telemetry);
    const camScale = this.mixer.getCameraMix().tireScale;
    const speedPitch = clamp(0.76 + (telemetry.speedMs / 46) * 0.44, 0.72, 1.32);

    const setLayer = (key: keyof TireLayerLevels, gain: number, rate: number, tc = 0.055) => {
      const l = this.loops[key];
      if (!l) return;
      l.gain.gain.setTargetAtTime(gain * camScale, now, tc);
      l.src.playbackRate.setTargetAtTime(rate, now, 0.07);
    };

    setLayer('asphalt', levels.asphalt, speedPitch, 0.08);
    setLayer(
      'squealLight',
      levels.squealLight,
      clamp(0.88 + Math.abs(telemetry.slipAngle) * 0.35 + (telemetry.speedMs / 65) * 0.22, 0.82, 1.36),
      0.045,
    );
    setLayer(
      'driftHeavy',
      levels.driftHeavy,
      clamp(0.86 + telemetry.driftFactor * 0.26, 0.82, 1.24),
      0.05,
    );
    setLayer('gravel', levels.gravel, clamp(0.8 + (telemetry.speedMs / 35) * 0.42, 0.75, 1.35), 0.05);
    setLayer('grass', levels.grass, clamp(0.82 + (telemetry.speedMs / 35) * 0.36, 0.78, 1.28), 0.06);
    setLayer('wetSpray', levels.wetSpray, clamp(0.82 + (telemetry.speedMs / 45) * 0.38, 0.8, 1.32), 0.07);
    setLayer('gutter', levels.gutter, clamp(0.78 + (telemetry.speedMs / 38) * 0.55, 0.72, 1.45), 0.04);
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
