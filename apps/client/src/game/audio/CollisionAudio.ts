import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import { AUDIO_URLS, type CollisionAudioEvent, type CollisionSurface } from './audioTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

const SURFACE_COOLDOWN_MS: Record<CollisionSurface, number> = {
  car: 170,
  guardrail: 190,
  concrete: 200,
  debris: 320,
};

/**
 * Cooldown-throttled, severity-scaled multi-variation collision & barrier scrape audio system.
 * Prevents frame-by-frame collision spam while delivering metallic guardrail hits,
 * concrete retaining-wall thuds, car-to-car impacts, debris scatter, and continuous rail scraping.
 */
export class CollisionAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private running = false;
  private generation = 0;

  private lastPlayedMs: Record<CollisionSurface, number> = {
    car: 0,
    guardrail: 0,
    concrete: 0,
    debris: 0,
  };
  private variationIdx: Record<CollisionSurface, number> = {
    car: 0,
    guardrail: 0,
    concrete: 0,
    debris: 0,
  };

  private scrapeSrc: AudioBufferSourceNode | null = null;
  private scrapeGain: GainNode | null = null;
  private scrapeHoldUntilMs = 0;
  private scrapeIntensity = 0;

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  start(): void {
    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('collisions');
    if (!ctx || !bus || this.running) return;
    this.running = true;
    const gen = ++this.generation;

    const urls = [
      AUDIO_URLS.collisions.carLight,
      AUDIO_URLS.collisions.carHeavy,
      ...AUDIO_URLS.collisions.guardrail,
      AUDIO_URLS.collisions.guardrailScrape,
      ...AUDIO_URLS.collisions.concrete,
      AUDIO_URLS.collisions.debris,
    ];

    void this.assets.loadMany(urls).then(() => {
      if (!this.running || gen !== this.generation) return;
      const scrapeBuf = this.assets.getCached(AUDIO_URLS.collisions.guardrailScrape);
      if (scrapeBuf) {
        const src = ctx.createBufferSource();
        src.buffer = scrapeBuf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(bus);
        src.start();
        this.scrapeSrc = src;
        this.scrapeGain = gain;
      }
    });
  }

  /**
   * Returns true if the collision cue was triggered (not suppressed by cooldown).
   */
  trigger(ev: CollisionAudioEvent, nowMs: number = performance.now()): boolean {
    const sev = clamp(ev.severity, 0.05, 1);

    // Maintain continuous guardrail scrape envelope if car is sliding along barrier
    if (ev.scraping && (ev.scrapeSpeedMs ?? 0) > 4) {
      this.scrapeHoldUntilMs = nowMs + 160;
      this.scrapeIntensity = clamp((ev.scrapeSpeedMs ?? 10) / 36, 0.15, 0.82);
    }

    const cooldown = SURFACE_COOLDOWN_MS[ev.surface];
    if (nowMs - this.lastPlayedMs[ev.surface] < cooldown) {
      return false;
    }
    this.lastPlayedMs[ev.surface] = nowMs;

    const ctx = this.mixer.getContext();
    const bus = this.mixer.getBus('collisions');
    if (!ctx || !bus) return true;

    let url: string;
    const vIdx = this.variationIdx[ev.surface]++;
    if (ev.surface === 'car') {
      url = sev > 0.52 ? AUDIO_URLS.collisions.carHeavy : AUDIO_URLS.collisions.carLight;
    } else if (ev.surface === 'guardrail') {
      url = AUDIO_URLS.collisions.guardrail[vIdx % AUDIO_URLS.collisions.guardrail.length];
    } else if (ev.surface === 'concrete') {
      url = AUDIO_URLS.collisions.concrete[vIdx % AUDIO_URLS.collisions.concrete.length];
    } else {
      url = AUDIO_URLS.collisions.debris;
    }

    const buf = this.assets.getCached(url);
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      // Subtle organic pitch variation prevents identical mechanical repetition
      src.playbackRate.value = clamp(0.9 + (1 - sev) * 0.14 + (Math.random() - 0.5) * 0.08, 0.8, 1.2);
      const gain = ctx.createGain();
      gain.gain.value = clamp(0.24 + sev * 0.72, 0.2, 0.96);
      src.connect(gain);
      gain.connect(bus);
      src.start();
    }

    // Medium/heavy barrier hits also scatter roadside gravel/debris with its own cooldown
    if (
      (ev.surface === 'guardrail' || ev.surface === 'concrete') &&
      sev > 0.35 &&
      nowMs - this.lastPlayedMs.debris >= SURFACE_COOLDOWN_MS.debris
    ) {
      this.lastPlayedMs.debris = nowMs;
      const debBuf = this.assets.getCached(AUDIO_URLS.collisions.debris);
      if (debBuf) {
        const src = ctx.createBufferSource();
        src.buffer = debBuf;
        src.playbackRate.value = 0.92 + Math.random() * 0.18;
        const g = ctx.createGain();
        g.gain.value = clamp(sev * 0.42, 0.12, 0.45);
        src.connect(g);
        g.connect(bus);
        src.start(ctx.currentTime + 0.04);
      }
    }

    return true;
  }

  updateScrape(speedMs: number, frozen: boolean, nowMs: number = performance.now()): void {
    const ctx = this.mixer.getContext();
    if (!ctx || !this.scrapeGain || !this.scrapeSrc) return;
    const active = !frozen && nowMs < this.scrapeHoldUntilMs && speedMs > 3.5;
    const targetGain = active ? this.scrapeIntensity * 0.44 : 0;
    this.scrapeGain.gain.setTargetAtTime(targetGain, ctx.currentTime, active ? 0.03 : 0.08);
    if (active) {
      this.scrapeSrc.playbackRate.setTargetAtTime(
        clamp(0.75 + (speedMs / 40) * 0.5, 0.7, 1.35),
        ctx.currentTime,
        0.05,
      );
    }
  }

  stop(): void {
    this.running = false;
    this.generation++;
    this.scrapeHoldUntilMs = 0;
    this.scrapeIntensity = 0;
    if (this.scrapeSrc) {
      try {
        this.scrapeSrc.stop();
        this.scrapeSrc.disconnect();
        this.scrapeGain?.disconnect();
      } catch {
        // ignore
      }
    }
    this.scrapeSrc = null;
    this.scrapeGain = null;
  }
}
