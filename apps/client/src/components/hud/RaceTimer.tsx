import { formatTimeMs } from '@turbo-rush/shared';
import { useRaceStore } from '../../stores/useRaceStore';

export function RaceTimer() {
  const raceTimeMs = useRaceStore((s) => s.raceTimeMs);
  const bestLapMs = useRaceStore((s) => s.bestLapMs);

  return (
    <div className="glass-panel rounded-xl px-4 py-2 text-right">
      <div className="font-display text-2xl font-bold tabular-nums text-[#F5F7FA]" data-testid="hud-timer">
        {formatTimeMs(raceTimeMs)}
      </div>
      <div className="text-[10px] uppercase tracking-wider text-[#F5F7FA]/60">
        BEST {formatTimeMs(bestLapMs)}
      </div>
    </div>
  );
}
