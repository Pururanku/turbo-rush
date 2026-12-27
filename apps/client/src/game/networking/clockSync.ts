import type { TurboSocket } from './socket';

interface PingSample {
  rttMs: number;
  offsetMs: number;
}

export class ClockSync {
  private socket: TurboSocket;
  private samples: PingSample[] = [];
  private intervalId: number | null = null;
  private onUpdate?: (rttMs: number, offsetMs: number) => void;
  rttMs = 0;
  offsetMs = 0;

  constructor(socket: TurboSocket, onUpdate?: (rttMs: number, offsetMs: number) => void) {
    this.socket = socket;
    this.onUpdate = onUpdate;
  }

  start(): void {
    if (this.intervalId !== null) return;
    // Burst initial samples to lock clock offset quickly
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => this.ping(), i * 250);
    }
    this.intervalId = window.setInterval(() => this.ping(), 2000);
  }

  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  serverNow(): number {
    return Date.now() + this.offsetMs;
  }

  ping(): void {
    if (!this.socket.connected) return;
    const clientTime = Date.now();
    this.socket.emit('net:ping', { clientTime }, (res) => {
      if (!res?.ok) return;
      const now = Date.now();
      const rtt = Math.max(0, now - res.data.clientTime);
      const offset = res.data.serverTime - (res.data.clientTime + rtt / 2);
      this.samples.push({ rttMs: rtt, offsetMs: offset });
      if (this.samples.length > 8) this.samples.shift();

      // Use minimum RTT sample for the least jittery offset estimate
      let best = this.samples[0];
      for (const s of this.samples) {
        if (s.rttMs < best.rttMs) best = s;
      }
      this.rttMs = rtt;
      this.offsetMs = best.offsetMs;
      this.onUpdate?.(this.rttMs, this.offsetMs);
    });
  }
}
