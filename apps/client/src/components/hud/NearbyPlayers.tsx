import { useRaceStore } from '../../stores/useRaceStore';

export function NearbyPlayers() {
  const nearby = useRaceStore((s) => s.nearby);
  if (nearby.length === 0) return null;

  return (
    <div className="glass-panel space-y-1 rounded-xl px-3 py-2 text-xs">
      <div className="text-[10px] uppercase tracking-widest text-[#F5F7FA]/55">NEARBY</div>
      {nearby.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 font-medium text-[#F5F7FA]/90">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.color }} />
            <span>P{r.place}</span>
            <span className="max-w-[90px] truncate">{r.nickname}</span>
          </span>
          <span className={r.gapM > 0 ? 'text-[#FF6B35]' : 'text-emerald-400'}>
            {r.gapM > 0 ? `+${r.gapM}m` : `${r.gapM}m`}
          </span>
        </div>
      ))}
    </div>
  );
}
