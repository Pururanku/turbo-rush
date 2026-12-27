import { useRaceStore } from '../../stores/useRaceStore';

/** Manga-inspired slanted motorsport countdown banner */
export function Countdown() {
  const label = useRaceStore((s) => s.countdownLabel);
  if (!label) return null;
  const isGo = label === 'GO!';

  return (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
      data-testid="countdown-overlay"
    >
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
