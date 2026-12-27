import { useRaceStore } from '../../stores/useRaceStore';

export function NitroMeter() {
  const nitroRatio = useRaceStore((s) => s.nitroRatio);
  const boosting = useRaceStore((s) => s.boosting);
  const pct = Math.max(0, Math.min(100, nitroRatio * 100));

  return (
    <div className="glass-panel w-52 rounded-xl px-4 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest">
        <span className={boosting ? 'text-[#FF6B35]' : 'text-[#00E5FF]'}>NITRO [SHIFT]</span>
        <span className="font-display text-[#F5F7FA]">{Math.round(pct)}%</span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-[#F5F7FA]/10">
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${pct}%`,
            background: boosting
              ? 'linear-gradient(90deg, #FF6B35, #FFD166)'
              : 'linear-gradient(90deg, #8B5CF6, #00E5FF)',
            boxShadow: boosting ? '0 0 14px #FF6B35' : '0 0 12px #00E5FF',
          }}
        />
      </div>
    </div>
  );
}
