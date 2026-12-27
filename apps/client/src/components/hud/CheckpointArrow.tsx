import { useRaceStore } from '../../stores/useRaceStore';

export function CheckpointArrow() {
  const angleRad = useRaceStore((s) => s.checkpointAngleRad);
  const wrongWay = useRaceStore((s) => s.wrongWay);
  // Positive yaw turns LEFT (+x when facing +z), so negate for CSS clockwise rotation
  const deg = (-angleRad * 180) / Math.PI;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="glass-panel flex h-11 w-11 items-center justify-center rounded-full">
        <svg
          width={24}
          height={24}
          viewBox="0 0 24 24"
          style={{ transform: `rotate(${deg.toFixed(1)}deg)` }}
          className="transition-transform duration-75"
        >
          <path
            d="M12 2L20 20L12 15.5L4 20L12 2Z"
            fill={wrongWay ? '#FF6B35' : '#00E5FF'}
          />
        </svg>
      </div>
      {wrongWay && (
        <div className="font-display animate-pulse rounded-md bg-[#FF6B35] px-3 py-0.5 text-xs font-black tracking-widest text-[#080B14]">
          WRONG WAY
        </div>
      )}
    </div>
  );
}
