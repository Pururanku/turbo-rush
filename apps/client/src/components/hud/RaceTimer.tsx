import { formatTimeMs } from '@turbo-rush/shared';
import { useRaceStore } from '../../stores/useRaceStore';

export function RaceTimer() {
  const raceTimeMs = useRaceStore((s) => s.raceTimeMs);
  const bestLapMs = useRaceStore((s) => s.bestLapMs);
  const courseLabel = useRaceStore((s) => s.courseLabel);
  const isSprint = useRaceStore((s) => s.isSprint);

  return (
    <div className="touge-panel rounded-sm px-4 py-2 text-right">
      <div className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#E9AA54]">
        {courseLabel}
      </div>
      <div className="font-display text-2xl font-bold tabular-nums text-[#F4F0E8]" data-testid="hud-timer">
        {formatTimeMs(raceTimeMs)}
      </div>
      {!isSprint && (
        <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/60">
          BEST {formatTimeMs(bestLapMs)}
        </div>
      )}
    </div>
  );
}
