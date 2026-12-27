import { useRaceStore } from '../../stores/useRaceStore';

export function CheckpointArrow() {
  const angleRad = useRaceStore((s) => s.checkpointAngleRad);
  const wrongWay = useRaceStore((s) => s.wrongWay);
  const deg = (-angleRad * 180) / Math.PI;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="touge-panel flex h-11 w-11 items-center justify-center rounded-full">
        <svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          style={{ transform: `rotate(${deg.toFixed(1)}deg)` }}
          className="transition-transform duration-75"
        >
          <path
            d="M12 2L20 20L12 15.5L4 20L12 2Z"
            fill={wrongWay ? '#D92C32' : '#E9AA54'}
          />
        </svg>
      </div>
      {wrongWay && (
        <div className="font-display animate-pulse rounded-sm bg-[#D92C32] px-3 py-0.5 text-xs font-black italic tracking-widest text-[#F4F0E8]">
          WRONG WAY
        </div>
      )}
    </div>
  );
}
