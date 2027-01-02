import {
  DEFAULT_STEERING_SENSITIVITY,
  sanitizeSteeringSensitivity,
  type InputFrame,
} from '@turbo-rush/shared';

/** Vehicle driving & in-race gameplay keys (global UI shortcuts like Escape live separately). */
const GAME_KEY_CODES = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyR',
  'KeyC',
  'KeyP',
  'KeyT',
  'F3',
  'F4',
]);

export interface InputCallbacks {
  onReset?: () => void;
  onCameraCycle?: () => void;
  onPhotoModeToggle?: () => void;
  onQuickChatToggle?: () => void;
  onDevToggle?: () => void;
  onPhysicsDebugToggle?: () => void;
}

export class KeyboardInput {
  private keys = new Set<string>();
  private rawSteerValue: -1 | 0 | 1 = 0;
  private steerValue = 0;
  private active = false;
  private suppressed = false;
  private callbacks: InputCallbacks;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  attach(): void {
    if (this.active) return;
    this.active = true;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  detach(): void {
    if (!this.active) return;
    this.active = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.clearHeldKeys();
  }

  /**
   * Suppresses all vehicle movement and gameplay shortcuts while an overlay menu is open.
   * Immediately flushes held keys & steering so live multiplayer vehicles never experience
   * stuck acceleration, braking, handbrake, or steering inputs.
   */
  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) {
      this.clearHeldKeys();
    }
  }

  isSuppressed(): boolean {
    return this.suppressed;
  }

  clearHeldKeys(): void {
    this.keys.clear();
    this.rawSteerValue = 0;
    this.steerValue = 0;
  }

  /** Latest raw digital keyboard steering intent (-1 right, 0 neutral, +1 left) for diagnostics. */
  getLastRawSteer(): -1 | 0 | 1 {
    return this.rawSteerValue;
  }

  /** Latest processed keyboard steering value sent in InputFrame (-1..1) for diagnostics. */
  getLastProcessedSteer(): number {
    return this.steerValue;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    // Global interface keys (e.g., Escape) are owned by dedicated UI listeners, never here.
    if (e.key === 'Escape' || e.code === 'Escape') return;

    // When Pause/Settings menu is open, ignore vehicle controls & allow normal UI keyboard focus/sliders
    if (this.suppressed) return;

    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (GAME_KEY_CODES.has(e.code)) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === 'KeyR') this.callbacks.onReset?.();
      if (e.code === 'KeyC') this.callbacks.onCameraCycle?.();
      if (e.code === 'KeyP') this.callbacks.onPhotoModeToggle?.();
      if (e.code === 'KeyT') this.callbacks.onQuickChatToggle?.();
      if (e.code === 'F3') this.callbacks.onDevToggle?.();
      if (e.code === 'F4') this.callbacks.onPhysicsDebugToggle?.();
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.clearHeldKeys();
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.clearHeldKeys();
    }
  };

  sample(
    seq: number,
    dt: number,
    steeringSensitivity = DEFAULT_STEERING_SENSITIVITY,
  ): InputFrame {
    if (this.suppressed) {
      this.rawSteerValue = 0;
      this.steerValue = 0;
      return {
        seq,
        throttle: 0,
        brake: 0,
        steer: 0,
        handbrake: false,
        nitro: false,
      };
    }

    const throttle: 0 | 1 =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const brake: 0 | 1 =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    // Positive steer turns LEFT (+yaw).
    // At default steeringSensitivity = 1.0, ramp === 6 * dt (bit-for-bit identical to original handling).
    // Lowering personal sensitivity (0.40..0.99) only softens engagement ramp; release stays crisp 6 * dt.
    const targetSteer: -1 | 0 | 1 = left && !right ? 1 : right && !left ? -1 : 0;
    this.rawSteerValue = targetSteer;

    const sens = sanitizeSteeringSensitivity(steeringSensitivity);
    const isReturning = targetSteer === 0 || targetSteer * this.steerValue < 0;
    const ramp = (isReturning ? 6 : 6 * sens) * dt;
    if (this.steerValue < targetSteer) {
      this.steerValue = Math.min(targetSteer, this.steerValue + ramp);
    } else if (this.steerValue > targetSteer) {
      this.steerValue = Math.max(targetSteer, this.steerValue - ramp);
    }
    if (Math.abs(targetSteer) === 0 && Math.abs(this.steerValue) < 0.05) {
      this.steerValue = 0;
    }

    return {
      seq,
      throttle,
      brake,
      steer: this.steerValue,
      handbrake: this.keys.has('Space'),
      nitro: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }
}

export function isTestHooksEnabled(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_ENABLE_TEST_HOOKS === 'true');
}

export function isAutopilotRequested(): boolean {
  if (!isTestHooksEnabled()) return false;
  try {
    return new URLSearchParams(window.location.search).get('autopilot') === '1';
  } catch {
    return false;
  }
}
