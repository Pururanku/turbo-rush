import { useSettingsStore } from '../../stores/useSettingsStore';

/**
 * Original procedural Web Audio sound engine:
 * - RPM-linked engine synthesizer with gear-shift pitch response
 * - Filtered white-noise tire screech during touge drifts
 * - Turbo spool / blow-off whoosh SFX
 * - Original 148 BPM procedural Eurobeat-inspired synth bass & arpeggio
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private driftNoise: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private lastGear = 1;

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

  startEngine(): void {
    const s = useSettingsStore.getState();
    if (!s.engineEnabled && !s.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || this.engineOsc1) return;

    // Engine twin oscillators
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 62;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 124;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineGain = gain;

    // Tire screech filtered noise loop
    const bufLen = ctx.sampleRate * 1;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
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
  }

  updateEngine(
    speedMs: number,
    boosting: boolean,
    rpm = 2000,
    gear = 1,
    drifting = false,
    driftFactor = 0,
  ): void {
    const s = useSettingsStore.getState();
    if (!this.ctx) return;

    if (this.engineGain && this.engineOsc1 && this.engineOsc2) {
      if (!s.engineEnabled) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      } else {
        const rpmNorm = Math.max(0, Math.min(1.2, (rpm - 1000) / 7200));
        const freq = 48 + rpmNorm * 165 + (boosting ? 28 : 0);
        this.engineOsc1.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.045);
        this.engineOsc2.frequency.setTargetAtTime(freq * 1.98, this.ctx.currentTime, 0.045);
        this.engineGain.gain.setTargetAtTime(
          s.engineVolume * (0.045 + Math.min(1, speedMs / 50) * 0.085),
          this.ctx.currentTime,
          0.07,
        );
      }
    }

    if (gear > this.lastGear && speedMs > 8) {
      // Subtle gear upshift turbo flutter chirp
      this.playTone(920, 0.06, 'sine', 0.08);
    }
    this.lastGear = gear;

    if (this.driftGain) {
      const intensity = Math.max(0.25, Math.min(1, driftFactor));
      const targetDriftVol =
        s.sfxEnabled && drifting && speedMs > 9 ? s.sfxVolume * 0.16 * intensity : 0;
      this.driftGain.gain.setTargetAtTime(targetDriftVol, this.ctx.currentTime, 0.06);
    }
  }

  stopEngine(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.driftNoise?.stop();
    } catch {
      // ignore if already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.driftNoise = null;
    this.driftGain = null;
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

      // Punchy Eurobeat octave bass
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

      // Energetic retro synth arpeggio on alternating steps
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
    }, 202); // ~148 BPM eighth-note pulse
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
