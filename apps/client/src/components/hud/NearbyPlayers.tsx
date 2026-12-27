import { useRaceStore } from '../../stores/useRaceStore';

export function NearbyPlayers() {
  const nearby = useRaceStore((s) => s.nearby);
  if (nearby.length === 0) return null;

  return (
    <div className="touge-panel space-y-1 rounded-sm px-3 py-2 text-xs">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-[#E9AA54]">
        RIVALS
      </div>
      {nearby.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 font-medium text-[#F4F0E8]/90">
            <span
              className="h-2 w-2 rounded-full border border-[#F4F0E8]/40"
              style={{ backgroundColor: r.color }}
            />
            <span className="font-display text-[11px]">P{r.place}</span>
            <span className="max-w-[90px] truncate">{r.nickname}</span>
          </span>
          <span className={r.gapM > 0 ? 'text-[#D92C32] font-semibold' : 'text-emerald-400 font-semibold'}>
            {r.gapM > 0 ? `+${r.gapM}m` : `${r.gapM}m`}
          </span>
        </div>
      ))}
    </div>
  );
}
