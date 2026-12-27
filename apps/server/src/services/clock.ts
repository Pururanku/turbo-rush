export interface ClockTimer {
  cancel(): void;
}

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): ClockTimer;
  setInterval(fn: () => void, ms: number): ClockTimer;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout(fn, ms) {
    const id = globalThis.setTimeout(fn, ms);
    return { cancel: () => globalThis.clearTimeout(id) };
  },
  setInterval(fn, ms) {
    const id = globalThis.setInterval(fn, ms);
    return { cancel: () => globalThis.clearInterval(id) };
  },
};

export class FakeClock implements Clock {
  private currentMs: number;
  private nextId = 1;
  private timers = new Map<
    number,
    { at: number; interval?: number; fn: () => void; cancelled: boolean }
  >();

  constructor(startMs = 1_700_000_000_000) {
    this.currentMs = startMs;
  }

  now(): number {
    return this.currentMs;
  }

  setTimeout(fn: () => void, ms: number): ClockTimer {
    const id = this.nextId++;
    this.timers.set(id, { at: this.currentMs + ms, fn, cancelled: false });
    return {
      cancel: () => {
        const entry = this.timers.get(id);
        if (entry) entry.cancelled = true;
        this.timers.delete(id);
      },
    };
  }

  setInterval(fn: () => void, ms: number): ClockTimer {
    const id = this.nextId++;
    this.timers.set(id, {
      at: this.currentMs + ms,
      interval: ms,
      fn,
      cancelled: false,
    });
    return {
      cancel: () => {
        const entry = this.timers.get(id);
        if (entry) entry.cancelled = true;
        this.timers.delete(id);
      },
    };
  }

  advance(ms: number): void {
    const target = this.currentMs + ms;
    let safety = 0;
    while (safety++ < 10_000) {
      let nextId: number | null = null;
      let nextAt = target + 1;
      for (const [id, entry] of this.timers) {
        if (!entry.cancelled && entry.at <= target && entry.at < nextAt) {
          nextAt = entry.at;
          nextId = id;
        }
      }
      if (nextId === null) break;
      const entry = this.timers.get(nextId)!;
      this.currentMs = entry.at;
      if (entry.interval !== undefined) {
        entry.at += entry.interval;
      } else {
        this.timers.delete(nextId);
      }
      entry.fn();
    }
    this.currentMs = target;
  }
}
