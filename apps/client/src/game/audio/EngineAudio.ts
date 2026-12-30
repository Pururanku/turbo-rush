import type { VehicleId } from '@turbo-rush/shared';
import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import {
  AUDIO_URLS,
  VEHICLE_AUDIO_PROFILES,
  getVehicleEngineBandUrl,
  type LocalAudioTelemetry,
  type VehicleAudioProfile,
} from './audioTypes';

export interface EngineBandWeights {
  idle: number;
  low: number;
  mid: number;
  high: number;
  decel: number;
  playbackRates: {
    idle: number;
    low: number;
    mid: number;
    high: number;
    decel: number;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure equal-power multi-band RPM crossfade weight solver.
 * Guarantees smooth continuous blending across idle -> low -> mid -> high -> redline
 * plus smooth load <-> off-throttle engine-braking decel transitions with bounded playbackRate
 * (no cartoonish chipmunk pitch stretching!).
 */
export function computeEngineBandWeights(
  rpm: number,
  throttleLoad: number,
  profile: VehicleAudioProfile,
): EngineBandWeights {
  const { idle, low, mid, high, decel } = profile.anchors;
  const r = clamp(rpm, 750, profile.redlineRpm * 1.1);
  const load = clamp(throttleLoad, 0, 1);

  // Smooth triangular/cosine-squared equal-power band windows
  const wIdleRaw =
    r <= idle
      ? 1
      : r >= low
        ? 0
        : Math.cos(((r - idle) / Math.max(200, low - idle)) * Math.PI * 0.5);

  const wLowRaw =
    r <= idle || r >= mid
      ? 0
      : r <= low
        ? Math.sin(((r - idle) / Math.max(200, low - idle)) * Math.PI * 0.5)
        : Math.cos(((r - low) / Math.max(200, mid - low)) * Math.PI * 0.5);

  const wMidRaw =
    r <= low || r >= high
      ? 0
      : r <= mid
        ? Math.sin(((r - low) / Math.max(200, mid - low)) * Math.PI * 0.5)
        : Math.cos(((r - mid) / Math.max(200, high - mid)) * Math.PI * 0.5);

  const wHighRaw =
    r <= mid
      ? 0
      : r >= high
        ? 1
        : Math.sin(((r - mid) / Math.max(200, high - mid)) * Math.PI * 0.5);

  // Off-throttle engine braking replaces part of upper load layers above 2200 RPM
  const decelAllowed = clamp((r - 2100) / 2200, 0, 1);
  const decelBlend = (1 - load) * decelAllowed * 0.78;
  const loadGain = 0.55 + 0.45 * load;

  return {
    idle: wIdleRaw * (0.8 + 0.2 * load),
    low: wLowRaw * (1 - decelBlend * 0.55) * loadGain,
    mid: wMidRaw * (1 - decelBlend * 0.72) * loadGain,
    high: wHighRaw * (1 - decelBlend * 0.75) * (0.62 + 0.38 * load),
    decel: decelBlend * 0.92,
    playbackRates: {
      idle: clamp(r / idle, 0.72, 1.55),
      low: clamp(r / low, 0.62, 1.48),
      mid: clamp(r / mid, 0.62, 1.45),
      high: clamp(r / high, 0.68, 1.32),
      decel: clamp(r / decel, 0.55, 1.48),
    },
  };
}

interface LoopChannel {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Realistic Layered Automotive Engine, Turbocharger, Exhaust & Transmission Audio Voice.
 * - Plays 5 seamless Ogg Opus multi-RPM loops (`idle`, `low`, `mid`, `high`, `decel`) simultaneously
 *   with continuous equal-power crossfading and exponential parameter smoothing (zero clicks!)
 * - Drives progressive turbo spool, throttle-lift blow-off valve / rally wastegate flutter,
 *   high-RPM overrun exhaust pops, and genuine transmission shift clunks + brief RPM dip + rev-match
 * - Never restarts engine loops on camera switches!
 */
export class LocalEngineAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private activeVehicleId: VehicleId | null = null;
  private running = false;
  private loadGeneration = 0;

  private bands: Partial<Record<'idle' | 'low' | 'mid' | 'high' | 'decel', LoopChannel>> = {};
  private turboLoop: LoopChannel | null = null;
  private gearWhineLoop: LoopChannel | null = null;
  private loadFilter: BiquadFilterNode | null = null;
  private engineSubGain: GainNode | null = null;

  // Stateful telemetry trackers for genuine shift / BOV / exhaust-pop detection
  private lastGear = 1;
  private smoothThrottle = 0;
  private boostPressure = 0; // 0..1 simulated boost bar
  private prevBoostPressure = 0;
  private shiftRpmDipOffset = 0; // momentary dip/blip on genuine gear change
  private lastBovMs = 0;
  private lastPopMs = 0;
  private lastShiftMs = 0;
  private popIndex = 0;
  private prevSpeedMs = 0;

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  start(vehicleId: VehicleId, playIgnition = true): void {
    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('localEngine');
    if (!ctx || !bus) return;

    if (this.running && this.activeVehicleId === vehicleId) return;
    this.stop();

    this.activeVehicleId = vehicleId;
    this.running = true;
    const gen = ++this.loadGeneration;
    const profile = VEHICLE_AUDIO_PROFILES[vehicleId] ?? VEHICLE_AUDIO_PROFILES.hachiro;

    this.lastGear = 1;
    this.smoothThrottle = 0;
    this.boostPressure = 0;
    this.prevBoostPressure = 0;
    this.shiftRpmDipOffset = 0;
    this.prevSpeedMs = 0;

    // Load-responsive intake/exhaust tonal filter (opens up under full throttle, warms on coast!)
    const loadFilter = ctx.createBiquadFilter();
    loadFilter.type = 'lowpass';
    loadFilter.frequency.value = 3400;
    loadFilter.Q.value = 0.72;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.0001;
    loadFilter.connect(subGain);
    subGain.connect(bus);
    this.loadFilter = loadFilter;
    this.engineSubGain = subGain;

    void Promise.all([
      this.assets.preloadVehicleBank(vehicleId, profile.isRotary),
      this.assets.loadMany([
        AUDIO_URLS.turbo.spool,
        AUDIO_URLS.turbo.bov,
        AUDIO_URLS.turbo.bovRally,
        ...AUDIO_URLS.turbo.pops,
        AUDIO_URLS.transmissions.upshift,
        AUDIO_URLS.transmissions.downshift,
        AUDIO_URLS.transmissions.gearWhine,
      ]),
    ]).then(() => {
      if (!this.running || gen !== this.loadGeneration || !this.loadFilter) return;
      this.attachLoops(ctx, profile);
      if (playIgnition) {
        this.playIgnitionStarter(ctx, profile);
      }
      // Gentle 260 ms fade-in so startup never clicks
      this.engineSubGain?.gain.setTargetAtTime(1.0, ctx.currentTime, 0.09);
    });
  }

  private attachLoops(ctx: AudioContext, profile: VehicleAudioProfile): void {
    const bus = this.mixer.getBus('localEngine');
    if (!bus || !this.loadFilter) return;

    const startLoop = (url: string, target: AudioNode, initRate = 1): LoopChannel | null => {
      const buf = this.assets.getCached(url);
      if (!buf) return null;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = initRate;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(target);
      // Slight staggered start offset avoids any phase lock across bands
      src.start(0, Math.random() * Math.min(0.4, buf.duration * 0.25));
      return { src, gain };
    };

    const bandNames = ['idle', 'low', 'mid', 'high', 'decel'] as const;
    for (const band of bandNames) {
      const ch = startLoop(getVehicleEngineBandUrl(profile.id, band), this.loadFilter, 1);
      if (ch) this.bands[band] = ch;
    }

    if (profile.hasTurbo) {
      this.turboLoop = startLoop(AUDIO_URLS.turbo.spool, bus, 0.75);
    }
    this.gearWhineLoop = startLoop(AUDIO_URLS.transmissions.gearWhine, bus, 0.85);
  }

  private playIgnitionStarter(ctx: AudioContext, profile: VehicleAudioProfile): void {
    const bus = this.mixer.getBus('localEngine');
    if (!bus) return;
    const url = profile.isRotary ? AUDIO_URLS.starters.rotary : AUDIO_URLS.starters.piston;
    const buf = this.assets.getCached(url);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = 0.58;
    src.connect(gain);
    gain.connect(bus);
    src.start();
  }

  private playOneShot(url: string, gainVal: number, rate = 1): void {
    const ctx = this.mixer.getContext();
    const bus = this.mixer.getBus('localEngine');
    if (!ctx || !bus || gainVal <= 0.005) return;
    const buf = this.assets.getCached(url);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = clamp(rate, 0.65, 1.5);
    const g = ctx.createGain();
    g.gain.value = clamp(gainVal, 0, 1.2);
    src.connect(g);
    g.connect(bus);
    src.start();
  }

  update(telemetry: LocalAudioTelemetry, dt: number): void {
    const ctx = this.mixer.getContext();
    if (!ctx || !this.running) return;

    // Hot-swap vehicle engine bank cleanly if spectator switches followed vehicle
    if (this.activeVehicleId !== telemetry.vehicleId) {
      this.start(telemetry.vehicleId, false);
      return;
    }

    const now = ctx.currentTime;
    const nowMs = performance.now();
    const profile = VEHICLE_AUDIO_PROFILES[telemetry.vehicleId] ?? VEHICLE_AUDIO_PROFILES.hachiro;
    const camMix = this.mixer.getCameraMix();

    if (telemetry.frozen) {
      this.engineSubGain?.gain.setTargetAtTime(0.08, now, 0.09);
      this.turboLoop?.gain.gain.setTargetAtTime(0, now, 0.06);
      this.gearWhineLoop?.gain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    // Estimate true engine throttle load from explicit throttle + positive longitudinal acceleration
    const accelMs2 = dt > 0.002 ? (telemetry.speedMs - this.prevSpeedMs) / dt : 0;
    this.prevSpeedMs = telemetry.speedMs;
    const inferredThrottle =
      telemetry.throttle > 0.02
        ? telemetry.throttle
        : telemetry.boosting
          ? 1.0
          : telemetry.braking
            ? 0
            : clamp(accelMs2 / 8.5 + (telemetry.speedMs > 4 ? 0.12 : 0), 0, 1);

    const prevThrottle = this.smoothThrottle;
    const thAlpha = 1 - Math.exp(-Math.min(dt, 0.1) * 14);
    this.smoothThrottle += (inferredThrottle - this.smoothThrottle) * thAlpha;

    // Detect genuine transmission gear shifts (upshift clunk + RPM dip; downshift heel-toe rev-match blip!)
    if (telemetry.gear !== this.lastGear && telemetry.speedMs > 6 && nowMs - this.lastShiftMs > 240) {
      const isUpshift = telemetry.gear > this.lastGear && this.lastGear > 0;
      const isDownshift = telemetry.gear < this.lastGear && telemetry.gear > 0;
      this.lastShiftMs = nowMs;

      if (isUpshift) {
        this.shiftRpmDipOffset = -620;
        this.playOneShot(
          AUDIO_URLS.transmissions.upshift,
          0.34 * camMix.transmissionScale,
          0.95 + Math.random() * 0.1,
        );
        // Turbo blow-off valve releases pressurized boost between upshifts!
        if (profile.hasTurbo && this.boostPressure > 0.34 && nowMs - this.lastBovMs > 420) {
          this.lastBovMs = nowMs;
          this.playOneShot(
            profile.isRallyTurbo ? AUDIO_URLS.turbo.bovRally : AUDIO_URLS.turbo.bov,
            (0.28 + this.boostPressure * 0.24) * profile.turboIntensity,
            0.94 + Math.random() * 0.12,
          );
          this.boostPressure *= 0.32;
        }
      } else if (isDownshift) {
        // Authentic rev-match throttle blip & occasional exhaust overrun crackle!
        this.shiftRpmDipOffset = 540;
        this.playOneShot(
          AUDIO_URLS.transmissions.downshift,
          0.36 * camMix.transmissionScale,
          0.96 + Math.random() * 0.08,
        );
        if (
          telemetry.rpm > 3800 &&
          nowMs - this.lastPopMs > 580 &&
          Math.random() < profile.exhaustPopChance
        ) {
          this.lastPopMs = nowMs;
          const popUrl = AUDIO_URLS.turbo.pops[this.popIndex % AUDIO_URLS.turbo.pops.length];
          this.popIndex++;
          this.playOneShot(popUrl, 0.34, 0.92 + Math.random() * 0.16);
        }
      }
    }
    this.lastGear = telemetry.gear;

    // Smoothly decay transient shift RPM dip / rev-match flare back to zero
    this.shiftRpmDipOffset *= Math.exp(-Math.min(dt, 0.1) * 11);

    // Effective RPM with redline flutter micro-limiter if revving past redline
    const rawRpm = clamp(telemetry.rpm + this.shiftRpmDipOffset, profile.idleRpm * 0.85, profile.redlineRpm * 1.06);
    const overRedline = rawRpm > profile.redlineRpm * 0.97;
    const revLimiterMod = overRedline
      ? 1 - 0.18 * Math.max(0, Math.sin(now * Math.PI * 36))
      : 1;

    // Update 5 multi-RPM seamless engine layers
    const weights = computeEngineBandWeights(rawRpm, this.smoothThrottle, profile);
    const bandKeys = ['idle', 'low', 'mid', 'high', 'decel'] as const;
    for (const k of bandKeys) {
      const ch = this.bands[k];
      if (!ch) continue;
      ch.src.playbackRate.setTargetAtTime(weights.playbackRates[k], now, 0.032);
      const gainTarget = weights[k] * 0.72 * camMix.enginePresence * revLimiterMod;
      ch.gain.gain.setTargetAtTime(gainTarget, now, 0.04);
    }

    // Dynamic throttle-load brightness filter (closed/warm on idle/coast, wide open bark on WOT!)
    if (this.loadFilter) {
      const rpmNorm = clamp((rawRpm - profile.idleRpm) / (profile.redlineRpm - profile.idleRpm), 0, 1);
      const cutoff = 1650 + rpmNorm * 4200 + this.smoothThrottle * 3200 + (telemetry.boosting ? 1800 : 0);
      this.loadFilter.frequency.setTargetAtTime(clamp(cutoff, 1100, 12000), now, 0.05);
    }
    this.engineSubGain?.gain.setTargetAtTime(1.0, now, 0.06);

    // Progressive turbocharger boost simulation & throttle-lift BOV + exhaust overrun pops
    const rpmBoostFactor = clamp((rawRpm - 2600) / (profile.redlineRpm - 2600), 0, 1);
    const targetBoost = profile.hasTurbo
      ? clamp(
          (this.smoothThrottle * rpmBoostFactor * (telemetry.boosting ? 1.35 : 0.95)),
          0,
          1,
        )
      : 0;
    const spoolRate = targetBoost > this.boostPressure ? 3.2 : 6.8;
    this.prevBoostPressure = this.boostPressure;
    this.boostPressure += (targetBoost - this.boostPressure) * (1 - Math.exp(-Math.min(dt, 0.1) * spoolRate));

    if (this.turboLoop && profile.hasTurbo) {
      const spoolGain =
        this.boostPressure > 0.08
          ? Math.pow(this.boostPressure, 1.35) * 0.24 * profile.turboIntensity * camMix.enginePresence
          : 0;
      const spoolRatePitch = 0.62 + this.boostPressure * 0.72 + (telemetry.boosting ? 0.15 : 0);
      this.turboLoop.src.playbackRate.setTargetAtTime(spoolRatePitch, now, 0.05);
      this.turboLoop.gain.gain.setTargetAtTime(spoolGain, now, 0.055);
    }

    // Sudden throttle lift after high boost triggers blow-off valve & occasional overrun pop!
    const throttleLifted = prevThrottle > 0.62 && this.smoothThrottle < 0.24;
    if (throttleLifted && telemetry.speedMs > 12) {
      if (profile.hasTurbo && this.prevBoostPressure > 0.45 && nowMs - this.lastBovMs > 520) {
        this.lastBovMs = nowMs;
        this.playOneShot(
          profile.isRallyTurbo ? AUDIO_URLS.turbo.bovRally : AUDIO_URLS.turbo.bov,
          (0.24 + this.prevBoostPressure * 0.22) * profile.turboIntensity,
          0.95 + Math.random() * 0.1,
        );
      }
      if (
        rawRpm > 4800 &&
        nowMs - this.lastPopMs > 750 &&
        Math.random() < profile.exhaustPopChance * 0.8
      ) {
        this.lastPopMs = nowMs;
        const popUrl = AUDIO_URLS.turbo.pops[this.popIndex % AUDIO_URLS.turbo.pops.length];
        this.popIndex++;
        this.playOneShot(popUrl, 0.3, 0.9 + Math.random() * 0.2);
      }
    }

    // Subtle mechanical transmission gear whine (prominent in cockpit & reverse!)
    if (this.gearWhineLoop) {
      const speedNorm = clamp(telemetry.speedMs / 50, 0, 1.15);
      const revBoost = telemetry.reversing ? 2.1 : 1.0;
      const whineGain =
        speedNorm > 0.06
          ? speedNorm * profile.gearWhineGain * 0.22 * camMix.transmissionScale * revBoost
          : 0;
      const whinePitch = telemetry.reversing
        ? 0.58 + clamp(telemetry.speedMs / 14, 0, 1) * 0.65
        : 0.55 + speedNorm * 0.85 + telemetry.gear * 0.06;
      this.gearWhineLoop.src.playbackRate.setTargetAtTime(clamp(whinePitch, 0.5, 1.9), now, 0.05);
      this.gearWhineLoop.gain.gain.setTargetAtTime(clamp(whineGain, 0, 0.32), now, 0.06);
    }
  }

  stop(): void {
    this.running = false;
    this.loadGeneration++;
    this.activeVehicleId = null;

    const stopChannel = (ch: LoopChannel | null | undefined) => {
      if (!ch) return;
      try {
        ch.src.stop();
        ch.src.disconnect();
        ch.gain.disconnect();
      } catch {
        // already stopped
      }
    };

    for (const ch of Object.values(this.bands)) {
      stopChannel(ch);
    }
    this.bands = {};
    stopChannel(this.turboLoop);
    this.turboLoop = null;
    stopChannel(this.gearWhineLoop);
    this.gearWhineLoop = null;

    try {
      this.loadFilter?.disconnect();
      this.engineSubGain?.disconnect();
    } catch {
      // ignore
    }
    this.loadFilter = null;
    this.engineSubGain = null;
  }
}
