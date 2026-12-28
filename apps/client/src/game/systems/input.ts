import type { InputFrame } from '@turbo-rush/shared';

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
  'Escape',
  'F3',
  'F4',
]);

export interface InputCallbacks {
  onReset?: () => void;
  onCameraCycle?: () => void;
  onPhotoModeToggle?: () => void;
  onQuickChatToggle?: () => void;
  onEscape?: () => void;
  onDevToggle?: () => void;
  onPhysicsDebugToggle?: () => void;
}

export class KeyboardInput {
  private keys = new Set<string>();
  private steerValue = 0;
  private active = false;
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
  }

  detach(): void {
    if (!this.active) return;
    this.active = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.keys.clear();
    this.steerValue = 0;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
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
      if (e.code === 'Escape') this.callbacks.onEscape?.();
      if (e.code === 'F3') this.callbacks.onDevToggle?.();
      if (e.code === 'F4') this.callbacks.onPhysicsDebugToggle?.();
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.steerValue = 0;
  };

  sample(seq: number, dt: number): InputFrame {
    const throttle: 0 | 1 =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const brake: 0 | 1 =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    // Positive steer turns LEFT (+yaw)
    const targetSteer = left && !right ? 1 : right && !left ? -1 : 0;
    const ramp = 6 * dt;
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
