const CONTROLS = [
  ['W / ↑', 'Throttle'],
  ['S / ↓', 'Brake / Reverse'],
  ['A / ←', 'Steer Left'],
  ['D / →', 'Steer Right'],
  ['Space', 'Handbrake / Drift'],
  ['Shift', 'Turbo Boost'],
  ['R', 'Reset Car'],
  ['C', 'Cycle Camera (incl. Cockpit)'],
  ['P', 'Photo Mode'],
  ['T', 'Quick Chat (MP)'],
  ['Esc', 'Pause / Settings'],
  ['F3', 'Telemetry Overlay'],
] as const;

export function ControlsTable({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'grid grid-cols-1 gap-1.5 text-xs' : 'grid gap-2 text-sm sm:grid-cols-2'}>
      {CONTROLS.map(([key, action]) => (
        <div
          key={key}
          className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/6 px-3 py-1.5"
        >
          <kbd className="font-display shrink-0 whitespace-nowrap rounded-sm border border-[#E9AA54]/45 bg-[#15171B] px-2 py-0.5 text-[11px] font-semibold text-[#E9AA54]">
            {key}
          </kbd>
          <span className="truncate text-[#F4F0E8]/85">{action}</span>
        </div>
      ))}
    </div>
  );
}
