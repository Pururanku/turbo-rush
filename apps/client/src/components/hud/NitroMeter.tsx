import { useRaceStore } from '../../stores/useRaceStore';

/** Retro motorsport Turbo Boost reserve & boost-pressure bar gauge */
export function NitroMeter() {
  const nitroRatio = useRaceStore((s) => s.nitroRatio);
  const turboBar = useRaceStore((s) => s.turboBar);
  const boosting = useRaceStore((s) => s.boosting);
  const pct = Math.max(0, Math.min(100, nitroRatio * 100));

  return (
    <div className="touge-panel w-60 rounded-md px-4 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
        <span className={boosting ? 'text-[#D92C32]' : 'text-[#E9AA54]'}>
          TURBO BOOST [SHIFT]
        </span>
        <span className="font-display text-[#F4F0E8]">{turboBar.toFixed(2)} BAR</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden bg-[#F4F0E8]/12">
        <div
          className="h-full transition-[width] duration-75"
          style={{
            width: `${pct}%`,
            background: boosting
              ? 'linear-gradient(90deg, #E9AA54, #D92C32)'
              : 'linear-gradient(90deg, #263E34, #E9AA54)',
          }}
        />
      </div>
    </div>
  );
}
