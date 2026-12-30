import type { VehicleId } from '@turbo-rush/shared';
import { AUDIO_URLS, getVehicleEngineBandUrl } from './audioTypes';

/**
 * Shared Web Audio resource manager & buffer cache:
 * - Deduplicates concurrent network fetches & decodeAudioData calls
 * - Caches decoded AudioBuffers per AudioContext instance (zero redundant decoding)
 * - Supports lazy loading of music tracks and per-vehicle engine banks
 * - Handles offline / jsdom / unsupported-codec failures gracefully without crashing gameplay
 */
export class AudioAssetManager {
  private ctx: BaseAudioContext | null = null;
  private cache = new Map<string, AudioBuffer>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();
  private failed = new Set<string>();
  private activeDecodes = 0;
  private decodeWaiters: (() => void)[] = [];

  private async acquireDecodeSlot(): Promise<void> {
    if (this.activeDecodes < 2) {
      this.activeDecodes++;
      return;
    }
    await new Promise<void>((resolve) => this.decodeWaiters.push(resolve));
    this.activeDecodes++;
  }

  private releaseDecodeSlot(): void {
    this.activeDecodes = Math.max(0, this.activeDecodes - 1);
    const next = this.decodeWaiters.shift();
    if (next) next();
  }

  bindContext(ctx: BaseAudioContext): void {
    if (this.ctx !== ctx) {
      this.ctx = ctx;
      this.cache.clear();
      this.inflight.clear();
      this.failed.clear();
    }
  }

  getCached(url: string): AudioBuffer | null {
    return this.cache.get(url) ?? null;
  }

  getStats(): { cachedCount: number; inflightCount: number; failedCount: number } {
    return {
      cachedCount: this.cache.size,
      inflightCount: this.inflight.size,
      failedCount: this.failed.size,
    };
  }

  async load(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx || typeof fetch === 'undefined') return null;
    const hit = this.cache.get(url);
    if (hit) return hit;
    if (this.failed.has(url)) return null;

    const existing = this.inflight.get(url);
    if (existing) return existing;

    const targetCtx = this.ctx;
    const task = (async () => {
      await this.acquireDecodeSlot();
      try {
        if (this.ctx !== targetCtx) return null;
        const res = await fetch(url);
        if (!res.ok) {
          this.failed.add(url);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (!arrayBuf || arrayBuf.byteLength < 32) {
          this.failed.add(url);
          return null;
        }
        const decoded = await targetCtx.decodeAudioData(arrayBuf.slice(0));
        if (this.ctx === targetCtx) {
          this.cache.set(url, decoded);
        }
        return decoded;
      } catch {
        this.failed.add(url);
        return null;
      } finally {
        this.releaseDecodeSlot();
        this.inflight.delete(url);
      }
    })();

    this.inflight.set(url, task);
    return task;
  }

  async loadMany(urls: readonly string[]): Promise<(AudioBuffer | null)[]> {
    return Promise.all(urls.map((u) => this.load(u)));
  }

  /** Preload the 5 multi-RPM bands for a specific vehicle + starter */
  async preloadVehicleBank(vehicleId: VehicleId, isRotary: boolean): Promise<void> {
    const urls = [
      getVehicleEngineBandUrl(vehicleId, 'idle'),
      getVehicleEngineBandUrl(vehicleId, 'low'),
      getVehicleEngineBandUrl(vehicleId, 'mid'),
      getVehicleEngineBandUrl(vehicleId, 'high'),
      getVehicleEngineBandUrl(vehicleId, 'decel'),
      isRotary ? AUDIO_URLS.starters.rotary : AUDIO_URLS.starters.piston,
    ];
    await this.loadMany(urls);
  }

  /** Preload core race SFX (turbo, transmissions, tires, collisions, ambience, tunnel IR) */
  async preloadCoreRaceAssets(): Promise<void> {
    const urls = [
      AUDIO_URLS.turbo.spool,
      AUDIO_URLS.turbo.bov,
      AUDIO_URLS.turbo.bovRally,
      ...AUDIO_URLS.turbo.pops,
      AUDIO_URLS.transmissions.upshift,
      AUDIO_URLS.transmissions.downshift,
      AUDIO_URLS.transmissions.gearWhine,
      AUDIO_URLS.tires.asphalt,
      AUDIO_URLS.tires.squealLight,
      AUDIO_URLS.tires.driftHeavy,
      AUDIO_URLS.tires.gravel,
      AUDIO_URLS.tires.grass,
      AUDIO_URLS.tires.wetSpray,
      AUDIO_URLS.tires.gutter,
      AUDIO_URLS.collisions.carLight,
      AUDIO_URLS.collisions.carHeavy,
      ...AUDIO_URLS.collisions.guardrail,
      AUDIO_URLS.collisions.guardrailScrape,
      ...AUDIO_URLS.collisions.concrete,
      AUDIO_URLS.collisions.debris,
      AUDIO_URLS.environment.forestNight,
      AUDIO_URLS.environment.rainLight,
      AUDIO_URLS.environment.rainHeavy,
      AUDIO_URLS.environment.windRush,
      AUDIO_URLS.environment.tunnelAmbience,
      AUDIO_URLS.environment.tunnelIr,
    ];
    await this.loadMany(urls);
  }

  /** Preload refined motorsport UI cues */
  async preloadInterfaceAssets(): Promise<void> {
    await this.loadMany(Object.values(AUDIO_URLS.interface));
  }

  clear(): void {
    this.cache.clear();
    this.inflight.clear();
    this.failed.clear();
  }
}
