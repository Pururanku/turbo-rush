import { useEffect, useRef } from 'react';

/**
 * Global UI-level Escape listener decoupled from vehicle driving controls and canvas focus.
 * Runs in the capture phase so Escape works reliably across:
 * - Starting-grid cinematics and race countdowns
 * - Active solo and multiplayer races
 * - Spectator mode
 * - Focused buttons, range sliders, checkboxes, and select controls inside settings overlays
 */
export function useGlobalEscape(onEscape: () => void, enabled = true): void {
  const handlerRef = useRef(onEscape);
  handlerRef.current = onEscape;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (e.repeat) return;

      // If focused inside a text-entry input, blur it cleanly while still toggling the menu
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT')
      ) {
        active.blur();
      }

      e.preventDefault();
      e.stopPropagation();
      handlerRef.current();
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [enabled]);
}
