import { useRaceStore } from '../../stores/useRaceStore';

/** Synchronized motorsport race introduction title + slanted countdown banner */
export function Countdown() {
  const label = useRaceStore((s) => s.countdownLabel);
  const courseLabel = useRaceStore((s) => s.courseLabel);
  const totalRacers = useRaceStore((s) => s.totalRacers);
  if (!label) return null;
  const isGo = label === 'GO!';

  return (
    <div
      className="pointer-events-none absolute inset-0 z-25 flex flex-col items-center justify-center gap-4"
      data-testid="countdown-overlay"
    >
      {!isGo && (
        <div
          className="touge-panel touge-accent-bar rounded-sm px-6 py-2 text-center shadow-xl"
          data-testid="race-intro-banner"
        >
          <div className="font-display text-[11px] font-bold uppercase tracking-[0.35em] text-[#E9AA54]">
            TURBO RUSH: MIDNIGHT PASS · {totalRacers} CARS ON GRID
          </div>
          <div className="font-display mt-0.5 text-lg font-black italic tracking-wider text-[#F4F0E8]">
            {courseLabel}
          </div>
        </div>
      )}

      <div
        className={`racing-slant border-y-4 px-12 py-4 shadow-2xl ${
          isGo
            ? 'border-[#E9AA54] bg-[#263E34]/90'
            : 'border-[#D92C32] bg-[#15171B]/90'
        }`}
      >
        <div
          className={`racing-unslant font-display text-8xl font-black italic tracking-widest ${
            isGo ? 'text-[#E9AA54]' : 'text-[#F4F0E8]'
          }`}
        >
          {label}
        </div>
      </div>
    </div>
  );
}
