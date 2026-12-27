import { useRaceStore } from '../../stores/useRaceStore';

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
        className={`font-display text-8xl font-black tracking-widest drop-shadow-2xl ${
          isGo ? 'text-emerald-400' : 'text-[#00E5FF] neon-text-cyan'
        }`}
      >
        {label}
      </div>
    </div>
  );
}
