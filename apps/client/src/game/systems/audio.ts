import { useSettingsStore } from '../../stores/useSettingsStore';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    if (!s.engineEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || this.engineOsc1) return;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 58;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 116;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineGain = gain;
  }

  updateEngine(speedMs: number, boosting: boolean): void {
    const s = useSettingsStore.getState();
    if (!this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.ctx) return;
    if (!s.engineEnabled) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const norm = Math.min(1.2, speedMs / 55);
    const freq = 52 + norm * 145 + (boosting ? 35 : 0);
    this.engineOsc1.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.99, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(
      s.engineVolume * (0.04 + norm * 0.08),
      this.ctx.currentTime,
      0.08,
    );
  }

  stopEngine(): void {
    this.engineOsc1?.stop();
    this.engineOsc2?.stop();
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
  }

  playTone(freq: number, durationS: number, type: OscillatorType = 'sine', gainScale = 0.25): void {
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
      this.playTone(880, 0.35, 'triangle', 0.3);
    } else {
      this.playTone(440, 0.18, 'sine', 0.22);
    }
  }

  playCheckpoint(): void {
    this.playTone(660, 0.14, 'triangle', 0.2);
  }

  playLap(): void {
    this.playTone(587, 0.12, 'triangle', 0.25);
    window.setTimeout(() => this.playTone(880, 0.22, 'triangle', 0.25), 110);
  }

  playBoost(): void {
    this.playTone(220, 0.28, 'sawtooth', 0.14);
  }

  startMusic(): void {
    if (this.musicTimer !== null) return;
    const notes = [110, 130.81, 146.83, 164.81, 196, 164.81, 146.83, 130.81];
    this.musicTimer = window.setInterval(() => {
      const s = useSettingsStore.getState();
      if (!s.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      gain.gain.value = s.musicVolume * 0.06;
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.24);
    }, 260);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
