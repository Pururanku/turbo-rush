import type { WeatherType } from '@turbo-rush/shared';
import { useRaceStore } from '../../stores/useRaceStore';

export function PositionLap({ weather = 'clear' }: { weather?: WeatherType }) {
  const place = useRaceStore((s) => s.place);
  const totalRacers = useRaceStore((s) => s.totalRacers);
  const isSprint = useRaceStore((s) => s.isSprint);
  const progressPct = useRaceStore((s) => s.progressPct);
  const elevationM = useRaceStore((s) => s.elevationM);
  const gradePct = useRaceStore((s) => s.gradePct);
  const lap = useRaceStore((s) => s.lap);
  const totalLaps = useRaceStore((s) => s.totalLaps);

  const gradeColor =
    gradePct > 2.5
      ? 'text-[#D92C32]'
      : gradePct < -2.5
        ? 'text-[#E9AA54]'
        : 'text-[#F4F0E8]/85';
  const gradeArrow = gradePct > 1.5 ? '▲' : gradePct < -1.5 ? '▼' : '▬';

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
          {isSprint ? 'COURSE' : 'LAP'}
        </div>
        <div className="font-display text-3xl font-black italic text-[#F4F0E8]" data-testid="hud-lap">
          {isSprint ? (
            <>
              {Math.round(progressPct)}
              <span className="text-sm font-semibold not-italic text-[#E9AA54]">%</span>
            </>
          ) : (
            <>
              {lap}
              <span className="text-sm font-semibold not-italic text-[#F4F0E8]/55">/{totalLaps}</span>
            </>
          )}
        </div>
      </div>

      <div className="touge-panel flex flex-col justify-center rounded-sm px-3 py-1.5 text-right">
        <div className="text-[9px] font-semibold uppercase tracking-widest text-[#F4F0E8]/55">
          ELEV / GRADE
        </div>
        <div className="font-mono text-sm font-bold text-[#F4F0E8]" data-testid="hud-elevation">
          {elevationM}m
        </div>
        <div className={`font-mono text-[11px] font-bold ${gradeColor}`} data-testid="hud-grade">
          {gradeArrow} {gradePct > 0 ? '+' : ''}
          {gradePct.toFixed(1)}%
        </div>
      </div>

      {weather !== 'clear' && (
        <div
          className="touge-panel flex flex-col justify-center rounded-sm border border-sky-400/35 px-3 py-1.5 text-center"
          data-testid="hud-weather-badge"
        >
          <div className="text-[9px] font-semibold uppercase tracking-widest text-sky-300">
            WEATHER
          </div>
          <div className="font-display text-xs font-bold uppercase text-[#F4F0E8]">
            {weather.replace('-', ' ')}
          </div>
        </div>
      )}
    </div>
  );
}
