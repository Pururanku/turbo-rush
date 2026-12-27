import { useRaceStore } from '../../stores/useRaceStore';

export function PositionLap() {
  const place = useRaceStore((s) => s.place);
  const totalRacers = useRaceStore((s) => s.totalRacers);
  const lap = useRaceStore((s) => s.lap);
  const totalLaps = useRaceStore((s) => s.totalLaps);

  return (
    <div className="flex items-stretch gap-3">
      <div className="glass-panel rounded-xl px-4 py-2 text-center">
        <div className="text-[10px] uppercase tracking-widest text-[#F5F7FA]/60">POS</div>
        <div className="font-display text-3xl font-black text-[#00E5FF]" data-testid="hud-pos">
          {place}
          <span className="text-base font-semibold text-[#F5F7FA]/60">/{totalRacers}</span>
        </div>
      </div>
      <div className="glass-panel rounded-xl px-4 py-2 text-center">
        <div className="text-[10px] uppercase tracking-widest text-[#F5F7FA]/60">LAP</div>
        <div className="font-display text-3xl font-black text-[#F5F7FA]" data-testid="hud-lap">
          {lap}
          <span className="text-base font-semibold text-[#F5F7FA]/60">/{totalLaps}</span>
        </div>
      </div>
    </div>
  );
}
