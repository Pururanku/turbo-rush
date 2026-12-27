import { useRaceStore } from '../../stores/useRaceStore';

export function PositionLap() {
  const place = useRaceStore((s) => s.place);
  const totalRacers = useRaceStore((s) => s.totalRacers);
  const lap = useRaceStore((s) => s.lap);
  const totalLaps = useRaceStore((s) => s.totalLaps);

  return (
    <div className="flex items-stretch gap-2.5">
      <div className="touge-panel touge-accent-bar rounded-sm px-4 py-2 text-center">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-[#E9AA54]">
          POS
        </div>
        <div className="font-display text-3xl font-black italic text-[#F4F0E8]" data-testid="hud-pos">
          {place}
          <span className="text-sm font-semibold not-italic text-[#F4F0E8]/55">/{totalRacers}</span>
        </div>
      </div>
      <div className="touge-panel rounded-sm px-4 py-2 text-center">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-[#F4F0E8]/60">
          LAP
        </div>
        <div className="font-display text-3xl font-black italic text-[#F4F0E8]" data-testid="hud-lap">
          {lap}
          <span className="text-sm font-semibold not-italic text-[#F4F0E8]/55">/{totalLaps}</span>
        </div>
      </div>
    </div>
  );
}
