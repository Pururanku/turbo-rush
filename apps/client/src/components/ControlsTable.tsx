const CONTROLS = [
  ['W / ↑', 'Accelerate'],
  ['S / ↓', 'Brake / Reverse'],
  ['A / ←', 'Steer Left'],
  ['D / →', 'Steer Right'],
  ['Space', 'Handbrake / Drift'],
  ['Shift', 'Nitro Boost'],
  ['R', 'Reset Vehicle'],
  ['C', 'Change Camera'],
  ['Esc', 'Pause / Settings'],
  ['F3', 'Developer Metrics'],
] as const;

export function ControlsTable({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'grid grid-cols-1 gap-1.5 text-xs' : 'grid gap-2 text-sm sm:grid-cols-2'}>
      {CONTROLS.map(([key, action]) => (
        <div
          key={key}
          className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F7FA]/5 px-3 py-1.5"
        >
          <kbd className="font-display shrink-0 whitespace-nowrap rounded border border-[#00E5FF]/40 bg-[#080B14] px-2 py-0.5 text-[11px] font-semibold text-[#00E5FF]">
            {key}
          </kbd>
          <span className="truncate text-[#F5F7FA]/85">{action}</span>
        </div>
      ))}
    </div>
  );
}
