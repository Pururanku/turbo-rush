import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardInput } from '../src/game/systems/input';

interface MinimalKeyboardEvent {
  code: string;
  key: string;
  repeat: boolean;
  target: { tagName: string } | null;
  defaultPrevented: boolean;
  preventDefault(): void;
}

function makeKeyEvent(code: string, key: string, tagName = 'CANVAS'): MinimalKeyboardEvent {
  const ev: MinimalKeyboardEvent = {
    code,
    key,
    repeat: false,
    target: { tagName },
    defaultPrevented: false,
    preventDefault() {
      ev.defaultPrevented = true;
    },
  };
  return ev;
}

describe('Vehicle KeyboardInput separation & menu suppression', () => {
  const winListeners = new Map<string, Set<(e: unknown) => void>>();
  const docListeners = new Map<string, Set<(e: unknown) => void>>();
  let input: KeyboardInput | null = null;
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  function emitWindow(type: string, event: unknown): void {
    for (const fn of winListeners.get(type) ?? []) fn(event);
  }

  beforeEach(() => {
    winListeners.clear();
    docListeners.clear();
    vi.stubGlobal('window', {
      addEventListener(type: string, fn: (e: unknown) => void) {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: (e: unknown) => void) {
        winListeners.get(type)?.delete(fn);
      },
    });
    vi.stubGlobal('document', {
      hidden: false,
      addEventListener(type: string, fn: (e: unknown) => void) {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: (e: unknown) => void) {
        docListeners.get(type)?.delete(fn);
      },
    });
  });

  afterEach(() => {
    input?.detach();
    input = null;
    vi.stubGlobal('window', origWindow);
    vi.stubGlobal('document', origDocument);
  });

  it('clears held acceleration, steering, handbrake & nitro immediately when suppressed (no stuck MP inputs)', () => {
    input = new KeyboardInput();
    input.attach();

    emitWindow('keydown', makeKeyEvent('KeyW', 'w'));
    emitWindow('keydown', makeKeyEvent('KeyA', 'a'));
    emitWindow('keydown', makeKeyEvent('Space', ' '));
    emitWindow('keydown', makeKeyEvent('ShiftLeft', 'Shift'));

    const activeFrame = input.sample(1, 0.25);
    expect(activeFrame.throttle).toBe(1);
    expect(activeFrame.steer).toBeGreaterThan(0.5);
    expect(activeFrame.handbrake).toBe(true);
    expect(activeFrame.nitro).toBe(true);

    // Opening in-game settings suppresses driving input and immediately zeroes every axis
    input.setSuppressed(true);
    const neutralFrame = input.sample(2, 1 / 30);
    expect(neutralFrame).toEqual({
      seq: 2,
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: false,
      nitro: false,
    });

    // Pressing driving keys while menu is open remains ignored
    emitWindow('keydown', makeKeyEvent('KeyW', 'w'));
    emitWindow('keydown', makeKeyEvent('KeyD', 'd'));
    const stillNeutral = input.sample(3, 1 / 30);
    expect(stillNeutral.throttle).toBe(0);
    expect(stillNeutral.steer).toBe(0);

    // Resuming starts clean neutral until player presses keys again
    input.setSuppressed(false);
    const postResume = input.sample(4, 1 / 30);
    expect(postResume.throttle).toBe(0);
    expect(postResume.steer).toBe(0);
  });

  it('does not swallow Escape and blocks gameplay shortcuts while settings overlay is open', () => {
    const onReset = vi.fn();
    const onCameraCycle = vi.fn();
    input = new KeyboardInput({ onReset, onCameraCycle });
    input.attach();

    // Escape belongs strictly to the global UI listener, never KeyboardInput
    const escEv = makeKeyEvent('Escape', 'Escape');
    emitWindow('keydown', escEv);
    expect(escEv.defaultPrevented).toBe(false);

    // Suppressing input blocks R / C shortcuts while interacting with settings controls
    input.setSuppressed(true);
    emitWindow('keydown', makeKeyEvent('KeyR', 'r'));
    emitWindow('keydown', makeKeyEvent('KeyC', 'c'));
    expect(onReset).not.toHaveBeenCalled();
    expect(onCameraCycle).not.toHaveBeenCalled();

    // Re-enabling restores gameplay shortcuts
    input.setSuppressed(false);
    emitWindow('keydown', makeKeyEvent('KeyC', 'c'));
    expect(onCameraCycle).toHaveBeenCalledTimes(1);
  });

  it('reproduces exact original 6*dt ramp at default 1.0 sensitivity and scales only engagement when reduced', () => {
    input = new KeyboardInput();
    input.attach();

    const dt = 1 / 30;
    emitWindow('keydown', makeKeyEvent('KeyA', 'a'));
    const f1 = input.sample(1, dt, 1.0);
    expect(input.getLastRawSteer()).toBe(1);
    expect(f1.steer).toBeCloseTo(6 * dt, 6);
    expect(input.getLastProcessedSteer()).toBeCloseTo(6 * dt, 6);

    // Release returns cleanly at 6 * dt and snaps < 0.05 to 0
    emitWindow('keyup', makeKeyEvent('KeyA', 'a'));
    const f2 = input.sample(2, dt, 1.0);
    expect(input.getLastRawSteer()).toBe(0);
    expect(f2.steer).toBe(0);

    // Reduced personal sensitivity (0.60) softens engagement ramp while keeping release crisp
    emitWindow('keydown', makeKeyEvent('KeyD', 'd'));
    const gentle1 = input.sample(3, dt, 0.6);
    expect(gentle1.steer).toBeCloseTo(-6 * 0.6 * dt, 6);
    expect(Math.abs(gentle1.steer)).toBeLessThan(Math.abs(f1.steer));

    // Releasing key returns at full 6 * dt even when personal engagement sensitivity is lowered
    emitWindow('keyup', makeKeyEvent('KeyD', 'd'));
    const gentleRelease = input.sample(4, dt, 0.6);
    expect(gentleRelease.steer).toBe(0);
  });
});
