import { getVehicleDef, type VehicleId, type WeatherType } from '@turbo-rush/shared';
import { useSettingsStore } from '../../stores/useSettingsStore';

/**
 * Original procedural Web Audio sound engine:
 * - Vehicle-specific twin-oscillator engine synth (inline-4, rotary, boxer AWD, twin-turbo GT)
 * - Turbo spool whine & gear-upshift blow-off chirp
 * - Filtered noise tire screech during touge drifts
 * - Distinct roadside gutter-channel tire rumble feedback
 * - Weather rainfall & high-speed wind ambience layer
 * - Distance-attenuated nearby rival engine presence
 * - Original 148 BPM procedural Eurobeat-inspired synth bass & arpeggio
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private driftNoise: AudioBufferSourceNode | null = null;
  private gutterGain: GainNode | null = null;
  private gutterOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientNoise: AudioBufferSourceNode | null = null;
  private rivalOsc: OscillatorNode | null = null;
  private rivalGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private lastGear = 1;
  private activeVehicleId: VehicleId = 'hachiro';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  startEngine(vehicleId: VehicleId = 'hachiro'): void {
    this.activeVehicleId = vehicleId;
    const s = useSettingsStore.getState();
    if (!s.engineEnabled && !s.sfxEnabled && !s.ambientEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || this.engineOsc1) return;

    const prof = getVehicleDef(vehicleId).soundProfile;

    // Primary vehicle-specific twin oscillators
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = vehicleId === 'kitsune' ? 920 : 560;

    const osc1 = ctx.createOscillator();
    osc1.type = prof.oscType;
    osc1.frequency.value = prof.baseFreq;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = prof.baseFreq * prof.harmonicMult;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineGain = gain;

    // Turbo spool harmonic whine
    const tOsc = ctx.createOscillator();
    tOsc.type = 'sine';
    tOsc.frequency.value = 650;
    const tGain = ctx.createGain();
    tGain.gain.value = 0;
    tOsc.connect(tGain);
    tGain.connect(ctx.destination);
    tOsc.start();
    this.turboOsc = tOsc;
    this.turboGain = tGain;

    // Distance-attenuated nearby rival car engine layer
    const rOsc = ctx.createOscillator();
    rOsc.type = 'sawtooth';
    rOsc.frequency.value = 78;
    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'lowpass';
    rFilter.frequency.value = 340;
    const rGain = ctx.createGain();
    rGain.gain.value = 0;
    rOsc.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(ctx.destination);
    rOsc.start();
    this.rivalOsc = rOsc;
    this.rivalGain = rGain;

    // Shared white-noise buffer for tire screech & weather/wind ambience
    const bufLen = ctx.sampleRate * 1;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Tire screech bandpass noise
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 5.5;
    const dGain = ctx.createGain();
    dGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(dGain);
    dGain.connect(ctx.destination);
    noise.start();
    this.driftNoise = noise;
    this.driftGain = dGain;

    // Gutter concrete-channel rumble oscillator
    const gOsc = ctx.createOscillator();
    gOsc.type = 'triangle';
    gOsc.frequency.value = 92;
    const gGain = ctx.createGain();
    gGain.gain.value = 0;
    gOsc.connect(gGain);
    gGain.connect(ctx.destination);
    gOsc.start();
    this.gutterOsc = gOsc;
    this.gutterGain = gGain;

    // Wind & weather rain ambience layer
    const ambNoise = ctx.createBufferSource();
    ambNoise.buffer = noiseBuf;
    ambNoise.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 850;
    const ambGain = ctx.createGain();
    ambGain.gain.value = 0;
    ambNoise.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(ctx.destination);
    ambNoise.start();
    this.ambientNoise = ambNoise;
    this.ambientFilter = ambFilter;
    this.ambientGain = ambGain;
  }

  updateEngine(
    speedMs: number,
    boosting: boolean,
    rpm = 2000,
    gear = 1,
    drifting = false,
    driftFactor = 0,
    inGutter = false,
    weather: WeatherType = 'clear',
    nearestRivalDistM = 999,
  ): void {
    const s = useSettingsStore.getState();
    if (!this.ctx) return;

    const prof = getVehicleDef(this.activeVehicleId).soundProfile;
    const rpmNorm = Math.max(0, Math.min(1.25, (rpm - 1000) / Math.max(4000, prof.redlineRpm - 1000)));

    if (this.engineGain && this.engineOsc1 && this.engineOsc2) {
      if (!s.engineEnabled) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      } else {
        const freq = prof.baseFreq + rpmNorm * 175 + (boosting ? 28 : 0);
        this.engineOsc1.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.045);
        this.engineOsc2.frequency.setTargetAtTime(freq * prof.harmonicMult, this.ctx.currentTime, 0.045);
        this.engineGain.gain.setTargetAtTime(
          s.engineVolume * (0.045 + Math.min(1, speedMs / 50) * 0.085),
          this.ctx.currentTime,
          0.07,
        );
      }
    }

    if (this.turboOsc && this.turboGain) {
      const turboVol =
        s.engineEnabled && prof.turboWhine > 0.15
          ? s.engineVolume * 0.03 * prof.turboWhine * (boosting ? 1.5 : rpmNorm)
          : 0;
      this.turboOsc.frequency.setTargetAtTime(620 + rpmNorm * 1350 + (boosting ? 350 : 0), this.ctx.currentTime, 0.06);
      this.turboGain.gain.setTargetAtTime(turboVol, this.ctx.currentTime, 0.07);
    }

    if (gear > this.lastGear && speedMs > 8) {
      // Gear upshift turbo flutter chirp
      this.playTone(prof.turboWhine > 0.5 ? 1050 : 840, 0.06, 'sine', 0.075);
    }
    this.lastGear = gear;

    if (this.driftGain) {
      const intensity = Math.max(0.25, Math.min(1, driftFactor));
      const targetDriftVol =
        s.sfxEnabled && drifting && speedMs > 9 ? s.sfxVolume * 0.16 * intensity : 0;
      this.driftGain.gain.setTargetAtTime(targetDriftVol, this.ctx.currentTime, 0.06);
    }

    if (this.gutterGain && this.gutterOsc) {
      const gutterVol = s.sfxEnabled && inGutter && speedMs > 10 ? s.sfxVolume * 0.12 : 0;
      this.gutterOsc.frequency.setTargetAtTime(75 + speedMs * 1.4, this.ctx.currentTime, 0.05);
      this.gutterGain.gain.setTargetAtTime(gutterVol, this.ctx.currentTime, 0.05);
    }

    // Ambient rain + high-speed wind soundscape
    if (this.ambientGain && this.ambientFilter) {
      if (!s.ambientEnabled) {
        this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      } else {
        const rainBase =
          weather === 'heavy-rain' ? 0.12 : weather === 'light-rain' ? 0.065 : weather === 'snow' ? 0.045 : 0.015;
        const windAdd = Math.max(0, (speedMs - 20) / 40) * 0.08;
        this.ambientFilter.frequency.setTargetAtTime(
          weather === 'heavy-rain' ? 1900 : weather === 'light-rain' ? 1400 : 620 + speedMs * 14,
          this.ctx.currentTime,
          0.12,
        );
        this.ambientGain.gain.setTargetAtTime(
          s.ambientVolume * (rainBase + windAdd),
          this.ctx.currentTime,
          0.1,
        );
      }
    }

    // Distance-attenuated nearby opponent engine hum (within 28m)
    if (this.rivalGain && this.rivalOsc) {
      const prox = Math.max(0, 1 - nearestRivalDistM / 28);
      const rVol = s.engineEnabled && prox > 0.02 ? s.engineVolume * 0.055 * prox * prox : 0;
      this.rivalOsc.frequency.setTargetAtTime(84 + prox * 38, this.ctx.currentTime, 0.08);
      this.rivalGain.gain.setTargetAtTime(rVol, this.ctx.currentTime, 0.08);
    }
  }

  stopEngine(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.turboOsc?.stop();
      this.driftNoise?.stop();
      this.gutterOsc?.stop();
      this.ambientNoise?.stop();
      this.rivalOsc?.stop();
    } catch {
      // ignore if already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.turboOsc = null;
    this.engineGain = null;
    this.turboGain = null;
    this.driftNoise = null;
    this.driftGain = null;
    this.gutterOsc = null;
    this.gutterGain = null;
    this.ambientNoise = null;
    this.ambientFilter = null;
    this.ambientGain = null;
    this.rivalOsc = null;
    this.rivalGain = null;
  }

  playTone(freq: number, durationS: number, type: OscillatorType = 'sine', gainScale = 0.22): void {
    const s = useSettingsStore.getState();
    if (!s.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = s.sfxVolume * gainScale;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationS);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationS);
  }

  playCountdown(label: string): void {
    if (label === 'GO!') {
      this.playTone(880, 0.34, 'sawtooth', 0.22);
    } else {
      this.playTone(440, 0.16, 'triangle', 0.2);
    }
  }

  playCheckpoint(): void {
    this.playTone(622, 0.12, 'triangle', 0.16);
  }

  playLap(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.22);
    window.setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.22), 110);
  }

  playBoost(): void {
    this.playTone(280, 0.26, 'sawtooth', 0.14);
  }

  /** Original 148 BPM procedural Eurobeat-style driving octave bass + synth riff */
  startMusic(): void {
    if (this.musicTimer !== null) return;
    const bassLine = [73.42, 146.83, 73.42, 146.83, 87.31, 174.61, 98.0, 196.0];
    const leadLine = [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66, 261.63];

    this.musicTimer = window.setInterval(() => {
      const s = useSettingsStore.getState();
      if (!s.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;

      const idx = this.musicStep % bassLine.length;
      const now = this.ctx.currentTime;

      const bass = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.value = bassLine[idx];
      bGain.gain.value = s.musicVolume * 0.055;
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      bass.connect(bGain);
      bGain.connect(this.ctx.destination);
      bass.start(now);
      bass.stop(now + 0.18);

      if (this.musicStep % 2 === 0) {
        const lead = this.ctx.createOscillator();
        const lGain = this.ctx.createGain();
        lead.type = 'square';
        lead.frequency.value = leadLine[(this.musicStep / 2) % leadLine.length];
        lGain.gain.value = s.musicVolume * 0.032;
        lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        lead.connect(lGain);
        lGain.connect(this.ctx.destination);
        lead.start(now);
        lead.stop(now + 0.16);
      }

      this.musicStep += 1;
    }, 202);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
