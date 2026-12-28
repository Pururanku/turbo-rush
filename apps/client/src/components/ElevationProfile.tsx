import type { BuiltTrack } from '@turbo-rush/shared';

interface ElevationProfileProps {
  track: BuiltTrack;
  progressPct?: number; // optional live player progress marker 0..100
  compact?: boolean;
}

/**
 * Clean retro motorsport SVG elevation profile chart computed strictly
 * from the authoritative BuiltTrack 3D elevation profile.
 */
export function ElevationProfile({
  track,
  progressPct,
  compact = false,
}: ElevationProfileProps) {
  const width = compact ? 156 : 260;
  const height = compact ? 38 : 66;
  const padX = compact ? 4 : 8;
  const padY = compact ? 5 : 9;

  const prof = track.elevationProfile;
  const minE = track.minElevationM;
  const maxE = Math.max(minE + 10, track.maxElevationM);
  const spanE = maxE - minE;

  const toX = (frac: number) => padX + frac * (width - padX * 2);
  const toY = (elevM: number) =>
    height - padY - ((elevM - minE) / spanE) * (height - padY * 2);

  const linePoints = prof.map((p) => `${toX(p.frac).toFixed(1)},${toY(p.elevM).toFixed(1)}`).join(' ');
  const areaPoints = `${toX(0).toFixed(1)},${(height - padY).toFixed(1)} ${linePoints} ${toX(1).toFixed(1)},${(height - padY).toFixed(1)}`;

  let markerX: number | null = null;
  let markerY: number | null = null;
  if (progressPct !== undefined) {
    const frac = Math.max(0, Math.min(1, progressPct / 100));
    const idx = Math.min(prof.length - 1, Math.round(frac * (prof.length - 1)));
    markerX = toX(frac);
    markerY = toY(prof[idx].elevM);
  }

  const accentColor =
    track.format === 'downhill'
      ? '#E9AA54'
      : track.format === 'uphill'
        ? '#D92C32'
        : '#38BDF8';

  return (
    <div className={compact ? 'mt-1.5 border-t border-[#F4F0E8]/12 pt-1.5' : 'rounded-sm border border-[#F4F0E8]/12 bg-[#0E1117] p-2'}>
      {!compact && (
        <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-[#F4F0E8]/60">
          <span>Elevation Profile</span>
          <span className="font-mono text-[#E9AA54]">
            {track.startElevationM}m → {track.finishElevationM}m
          </span>
        </div>
      )}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block w-full">
        <polygon points={areaPoints} fill={accentColor} fillOpacity={0.16} />
        <polyline
          points={linePoints}
          fill="none"
          stroke={accentColor}
          strokeWidth={compact ? 1.8 : 2.2}
          strokeLinejoin="round"
        />
        {markerX !== null && markerY !== null && (
          <circle
            cx={markerX}
            cy={markerY}
            r={compact ? 3 : 3.8}
            fill="#F4F0E8"
            stroke="#D92C32"
            strokeWidth={1.5}
          />
        )}
      </svg>
      {compact && (
        <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] text-[#F4F0E8]/55">
          <span>{track.startElevationM}m</span>
          <span>
            {track.elevationChangeM !== 0
              ? `${track.elevationChangeM > 0 ? '+' : ''}${track.elevationChangeM}m`
              : `±${track.elevationReliefM}m`}
          </span>
          <span>{track.finishElevationM}m</span>
        </div>
      )}
    </div>
  );
}
