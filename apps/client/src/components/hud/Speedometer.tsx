import { useRaceStore } from '../../stores/useRaceStore';

export function Speedometer() {
  const speedKmh = useRaceStore((s) => s.speedKmh);
  const boosting = useRaceStore((s) => s.boosting);
  const drifting = useRaceStore((s) => s.drifting);

  return (
    <div className="glass-panel min-w-[148px] rounded-2xl px-5 py-3 text-right">
      <div
        className={`font-display text-5xl font-black leading-none tracking-tight ${
          boosting ? 'text-[#FF6B35]' : 'text-[#00E5FF] neon-text-cyan'
        }`}
        data-testid="hud-speed"
      >
        {String(speedKmh).padStart(3, '0')}
      </div>
      <div className="mt-1 flex items-center justify-end gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#F5F7FA]/70">
        {drifting && <span className="text-[#8B5CF6]">DRIFT</span>}
        {boosting && <span className="text-[#FF6B35]">BOOST</span>}
        <span>KM/H</span>
      </div>
    </div>
  );
}
