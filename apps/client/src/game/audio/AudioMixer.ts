import type {
  AudioBusName,
  AudioSettingsSnapshot,
  CameraAudioState,
  DynamicAudioRange,
} from './audioTypes';

export interface CameraAcousticMix {
  exteriorCutoffHz: number;
  cabinResonanceDb: number;
  windScale: number;
  tireScale: number;
  transmissionScale: number;
  enginePresence: number;
  environmentScale: number;
}

/**
 * Pure helper computing smooth camera-dependent acoustic target parameters
 * so cockpit, chase, hood, cinematic, and spectator views feel authentically distinct
 * without ever restarting active engine loops.
 */
export function computeCameraAcousticMix(cam: CameraAudioState): CameraAcousticMix {
  switch (cam.mode) {
    case 'cockpit':
      return {
        exteriorCutoffHz: 2350, // insulated glass + chassis firewall muffle
        cabinResonanceDb: 4.2, // warm interior 180 Hz cabin boom
        windScale: 0.32, // strongly reduced cabin wind
        tireScale: 0.58, // muted exterior tire noise
        transmissionScale: 1.45, // prominent mechanical gearbox whine & shifter clunk
        enginePresence: 0.92,
        environmentScale: 0.38,
      };
    case 'hood':
      return {
        exteriorCutoffHz: 7400, // exposed induction & engine bay clarity
        cabinResonanceDb: 1.2,
        windScale: 0.95,
        tireScale: 0.92,
        transmissionScale: 0.95,
        enginePresence: 1.08,
        environmentScale: 0.78,
      };
    case 'cinematic':
    case 'spectator':
    case 'replay': {
      // Distance-attenuated cinematic / trackside perspective
      const dist = Math.max(0, cam.distToHeroM);
      const distAtten = 1 / (1 + dist * 0.042);
      const airCutoff = Math.max(1800, 11500 - dist * 130);
      return {
        exteriorCutoffHz: airCutoff,
        cabinResonanceDb: 0,
        windScale: 0.65,
        tireScale: Math.max(0.28, distAtten * 0.95),
        transmissionScale: Math.max(0.2, distAtten * 0.5),
        enginePresence: Math.max(0.22, distAtten * 1.05),
        environmentScale: 1.05,
      };
    }
    case 'chase':
    default:
      return {
        exteriorCutoffHz: 11000, // crisp open-air exterior exhaust & intake
        cabinResonanceDb: 0,
        windScale: 0.85,
        tireScale: 1.0,
        transmissionScale: 0.62,
        enginePresence: 1.0,
        environmentScale: 0.88,
      };
  }
}

/**
 * Computes effective bus gains from persisted settings + race-ducking state.
 * Keeps engine & tires clearly audible over music during active races.
 */
export function computeBusGains(
  settings: AudioSettingsSnapshot,
  inActiveRace: boolean,
): Record<AudioBusName, number> {
  if (settings.muteAll) {
    return {
      master: 0,
      music: 0,
      localEngine: 0,
      opponentEngines: 0,
      tires: 0,
      collisions: 0,
      environment: 0,
      interface: 0,
    };
  }

  // Slight race ducking ensures engine & tire cues cut cleanly over Eurobeat music
  const raceMusicDuck = inActiveRace ? 0.62 : 1.0;

  return {
    master: Math.max(0, Math.min(1, settings.masterVolume)),
    music: settings.musicEnabled ? settings.musicVolume * 0.58 * raceMusicDuck : 0,
    localEngine: settings.engineEnabled ? settings.engineVolume * 0.95 : 0,
    opponentEngines: settings.engineEnabled ? settings.opponentVolume * 0.82 : 0,
    tires: settings.sfxEnabled ? settings.sfxVolume * 0.88 : 0,
    collisions: settings.sfxEnabled ? settings.sfxVolume * 0.95 : 0,
    environment: settings.ambientEnabled ? settings.environmentVolume * 0.72 : 0,
    interface: settings.sfxEnabled ? settings.interfaceVolume * 0.82 : 0,
  };
}

/**
 * Adaptive 8-bus Web Audio mixer with:
 * - Separate buses: Master, Music, Local Engine, Opponent Engines, Tires, Collisions, Environment, Interface
 * - Dynamic Audio Range shaping (Full / Standard / Night compressed)
 * - Master brickwall peak limiter preventing clipping when many sounds overlap
 * - Camera-dependent live EQ/filter bus (zero engine-loop restarts on camera toggle!)
 * - Tunnel acoustic ConvolverNode reverb send with smooth wet/dry transitions
 * - 3D AudioListener transform sync for multiplayer opponent spatialization
 */
export class AudioMixer {
  private ctx: AudioContext | null = null;
  private buses: Record<AudioBusName, GainNode> | null = null;
  private vehicleWorldFilter: BiquadFilterNode | null = null;
  private cabinResonanceFilter: BiquadFilterNode | null = null;
  private dynamicCompressor: DynamicsCompressorNode | null = null;
  private tunnelConvolver: ConvolverNode | null = null;
  private tunnelSendGain: GainNode | null = null;
  private tunnelDryBoost: BiquadFilterNode | null = null;
  private inActiveRace = false;
  private currentDynamicRange: DynamicAudioRange = 'standard';
  private lastCameraMix: CameraAcousticMix = computeCameraAcousticMix({
    mode: 'chase',
    posX: 0,
    posY: 2,
    posZ: 0,
    fwdX: 0,
    fwdY: 0,
    fwdZ: 1,
    upX: 0,
    upY: 1,
    upZ: 0,
    velX: 0,
    velY: 0,
    velZ: 0,
    distToHeroM: 6,
  });

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  getBus(name: AudioBusName): GainNode | null {
    return this.buses ? this.buses[name] : null;
  }

  getCameraMix(): CameraAcousticMix {
    return this.lastCameraMix;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    const music = ctx.createGain();
    const localEngine = ctx.createGain();
    const opponentEngines = ctx.createGain();
    const tires = ctx.createGain();
    const collisions = ctx.createGain();
    const environment = ctx.createGain();
    const iface = ctx.createGain();

    // Camera-dependent world acoustic filter chain for local vehicle & tires
    const vehicleWorldFilter = ctx.createBiquadFilter();
    vehicleWorldFilter.type = 'lowpass';
    vehicleWorldFilter.frequency.value = 11000;
    vehicleWorldFilter.Q.value = 0.72;

    const cabinResonanceFilter = ctx.createBiquadFilter();
    cabinResonanceFilter.type = 'peaking';
    cabinResonanceFilter.frequency.value = 185;
    cabinResonanceFilter.Q.value = 1.6;
    cabinResonanceFilter.gain.value = 0;

    // Tunnel acoustic reflection & ConvolverNode reverb send
    const tunnelSendGain = ctx.createGain();
    tunnelSendGain.gain.value = 0;
    const tunnelConvolver = ctx.createConvolver();
    tunnelConvolver.normalize = true;
    const tunnelReturnGain = ctx.createGain();
    tunnelReturnGain.gain.value = 0.75;
    const tunnelDryBoost = ctx.createBiquadFilter();
    tunnelDryBoost.type = 'peaking';
    tunnelDryBoost.frequency.value = 340;
    tunnelDryBoost.Q.value = 1.2;
    tunnelDryBoost.gain.value = 0;

    // User-selectable dynamic range compressor (Full / Standard / Night)
    const dynamicCompressor = ctx.createDynamicsCompressor();
    // Master brickwall peak limiter preventing digital clipping under heavy multi-car action
    const masterLimiter = ctx.createDynamicsCompressor();
    masterLimiter.threshold.value = -2.2;
    masterLimiter.knee.value = 3.0;
    masterLimiter.ratio.value = 18.0;
    masterLimiter.attack.value = 0.002;
    masterLimiter.release.value = 0.08;

    // Wire local engine & tires through camera EQ + tunnel reverb send
    localEngine.connect(vehicleWorldFilter);
    tires.connect(vehicleWorldFilter);
    collisions.connect(vehicleWorldFilter);
    vehicleWorldFilter.connect(cabinResonanceFilter);
    cabinResonanceFilter.connect(tunnelDryBoost);
    tunnelDryBoost.connect(dynamicCompressor);

    // Parallel tunnel reverberation send from local engine, opponents, tires, and collisions
    localEngine.connect(tunnelSendGain);
    opponentEngines.connect(tunnelSendGain);
    tires.connect(tunnelSendGain);
    collisions.connect(tunnelSendGain);
    tunnelSendGain.connect(tunnelConvolver);
    tunnelConvolver.connect(tunnelReturnGain);
    tunnelReturnGain.connect(dynamicCompressor);

    // Direct buses into dynamic range stage
    opponentEngines.connect(dynamicCompressor);
    environment.connect(dynamicCompressor);
    music.connect(dynamicCompressor);
    iface.connect(master); // Interface cues stay ultra-crisp, limited by masterLimiter only

    dynamicCompressor.connect(master);
    master.connect(masterLimiter);
    masterLimiter.connect(ctx.destination);

    this.buses = {
      master,
      music,
      localEngine,
      opponentEngines,
      tires,
      collisions,
      environment,
      interface: iface,
    };
    this.vehicleWorldFilter = vehicleWorldFilter;
    this.cabinResonanceFilter = cabinResonanceFilter;
    this.dynamicCompressor = dynamicCompressor;
    this.tunnelConvolver = tunnelConvolver;
    this.tunnelSendGain = tunnelSendGain;
    this.tunnelDryBoost = tunnelDryBoost;

    this.applyDynamicRange(this.currentDynamicRange);
  }

  setTunnelImpulseResponse(buffer: AudioBuffer | null): void {
    if (this.tunnelConvolver && buffer) {
      this.tunnelConvolver.buffer = buffer;
    }
  }

  setInActiveRace(active: boolean): void {
    this.inActiveRace = active;
  }

  applyDynamicRange(mode: DynamicAudioRange): void {
    this.currentDynamicRange = mode;
    if (!this.ctx || !this.dynamicCompressor) return;
    const now = this.ctx.currentTime;
    const c = this.dynamicCompressor;
    if (mode === 'full') {
      c.threshold.setTargetAtTime(-6, now, 0.05);
      c.knee.setTargetAtTime(12, now, 0.05);
      c.ratio.setTargetAtTime(1.8, now, 0.05);
      c.attack.setTargetAtTime(0.015, now, 0.05);
      c.release.setTargetAtTime(0.18, now, 0.05);
    } else if (mode === 'night') {
      // Late-night compressed mix: lifts quiet details, tames loud crashes & high-RPM spikes
      c.threshold.setTargetAtTime(-24, now, 0.05);
      c.knee.setTargetAtTime(18, now, 0.05);
      c.ratio.setTargetAtTime(6.0, now, 0.05);
      c.attack.setTargetAtTime(0.004, now, 0.05);
      c.release.setTargetAtTime(0.12, now, 0.05);
    } else {
      // Balanced standard studio mix
      c.threshold.setTargetAtTime(-14, now, 0.05);
      c.knee.setTargetAtTime(14, now, 0.05);
      c.ratio.setTargetAtTime(3.2, now, 0.05);
      c.attack.setTargetAtTime(0.008, now, 0.05);
      c.release.setTargetAtTime(0.14, now, 0.05);
    }
  }

  applySettings(settings: AudioSettingsSnapshot): void {
    if (!this.ctx || !this.buses) return;
    const now = this.ctx.currentTime;
    const gains = computeBusGains(settings, this.inActiveRace);
    for (const [key, val] of Object.entries(gains) as [AudioBusName, number][]) {
      this.buses[key].gain.setTargetAtTime(val, now, 0.055);
    }
    if (settings.dynamicRange !== this.currentDynamicRange) {
      this.applyDynamicRange(settings.dynamicRange);
    }
  }

  /**
   * Smoothly adapts camera EQ, tunnel reverb wet/dry, and 3D AudioListener coordinates.
   */
  updateCameraAndTunnel(cam: CameraAudioState, tunnelFactor: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const mix = computeCameraAcousticMix(cam);
    this.lastCameraMix = mix;

    const t = Math.max(0, Math.min(1, tunnelFactor));

    if (this.vehicleWorldFilter) {
      this.vehicleWorldFilter.frequency.setTargetAtTime(mix.exteriorCutoffHz, now, 0.08);
    }
    if (this.cabinResonanceFilter) {
      this.cabinResonanceFilter.gain.setTargetAtTime(mix.cabinResonanceDb, now, 0.08);
    }
    if (this.tunnelSendGain && this.tunnelDryBoost) {
      // Smoothly ramp into rich cylindrical-bore tunnel reverb & reflected exhaust mid-body
      const wetTarget = t * (cam.mode === 'cockpit' ? 0.36 : 0.62);
      this.tunnelSendGain.gain.setTargetAtTime(wetTarget, now, 0.16);
      this.tunnelDryBoost.gain.setTargetAtTime(t * 3.4, now, 0.16);
    }

    // Update Web Audio 3D Listener orientation for multiplayer opponent spatialization
    const listener = this.ctx.listener;
    if (listener && typeof listener.positionX !== 'undefined') {
      listener.positionX.setTargetAtTime(cam.posX, now, 0.02);
      listener.positionY.setTargetAtTime(cam.posY, now, 0.02);
      listener.positionZ.setTargetAtTime(cam.posZ, now, 0.02);
      listener.forwardX.setTargetAtTime(cam.fwdX, now, 0.02);
      listener.forwardY.setTargetAtTime(cam.fwdY, now, 0.02);
      listener.forwardZ.setTargetAtTime(cam.fwdZ, now, 0.02);
      listener.upX.setTargetAtTime(cam.upX, now, 0.02);
      listener.upY.setTargetAtTime(cam.upY, now, 0.02);
      listener.upZ.setTargetAtTime(cam.upZ, now, 0.02);
    }
  }

  resetRaceEffects(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tunnelSendGain?.gain.setTargetAtTime(0, now, 0.08);
    this.tunnelDryBoost?.gain.setTargetAtTime(0, now, 0.08);
    this.vehicleWorldFilter?.frequency.setTargetAtTime(11000, now, 0.08);
    this.cabinResonanceFilter?.gain.setTargetAtTime(0, now, 0.08);
    this.inActiveRace = false;
  }
}
