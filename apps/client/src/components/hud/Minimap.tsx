import { useMemo } from 'react';
import type { BuiltTrack } from '@turbo-rush/shared';
import { useRaceStore } from '../../stores/useRaceStore';
import { ElevationProfile } from '../ElevationProfile';

export function Minimap({ track }: { track: BuiltTrack }) {
  const dots = useRaceStore((s) => s.minimapDots);
  const progressPct = useRaceStore((s) => s.progressPct);

  const { pointsAttr, mapX, mapZ, startPt, finishPt } = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const smp of track.samples) {
      if (smp.x < minX) minX = smp.x;
      if (smp.x > maxX) maxX = smp.x;
      if (smp.z < minZ) minZ = smp.z;
      if (smp.z > maxZ) maxZ = smp.z;
    }
    const pad = 28;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((156 - pad) / spanX, (124 - pad) / spanZ);
    const ox = (156 - spanX * scale) / 2;
    const oz = (124 - spanZ * scale) / 2;
    const toX = (x: number) => ox + (x - minX) * scale;
    const toZ = (z: number) => oz + (z - minZ) * scale;

    const step = Math.max(4, Math.floor(track.samples.length / 150));
    const pts: string[] = [];
    for (let i = 0; i < track.samples.length; i += step) {
      const smp = track.samples[i];
      pts.push(`${toX(smp.x).toFixed(1)},${toZ(smp.z).toFixed(1)}`);
    }
    if (!track.isClosed) {
      const last = track.samples[track.samples.length - 1];
      pts.push(`${toX(last.x).toFixed(1)},${toZ(last.z).toFixed(1)}`);
    }

    const g0 = track.checkpoints[0];
    const gEnd = track.checkpoints[track.checkpoints.length - 1];

    return {
      pointsAttr: pts.join(' '),
      mapX: toX,
      mapZ: toZ,
      startPt: { x: toX(g0.x), z: toZ(g0.z) },
      finishPt: !track.isClosed ? { x: toX(gEnd.x), z: toZ(gEnd.z) } : null,
    };
  }, [track]);

  return (
    <div className="touge-panel rounded-sm p-2">
      <svg width={156} height={124} viewBox="0 0 156 124" className="block">
        {track.isClosed ? (
          <>
            <polygon
              points={pointsAttr}
              fill="none"
              stroke="rgba(244,240,232,0.22)"
              strokeWidth={6}
              strokeLinejoin="round"
            />
            <polygon
              points={pointsAttr}
              fill="none"
              stroke="#E9AA54"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <polyline
              points={pointsAttr}
              fill="none"
              stroke="rgba(244,240,232,0.22)"
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={pointsAttr}
              fill="none"
              stroke="#E9AA54"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Start & Finish pins */}
        <circle cx={startPt.x} cy={startPt.z} r={3.2} fill="#34D399" stroke="#15171B" strokeWidth={1} />
        {finishPt && (
          <circle cx={finishPt.x} cy={finishPt.z} r={3.5} fill="#F4F0E8" stroke="#D92C32" strokeWidth={1.5} />
        )}

        {dots.map((d) => (
          <circle
            key={d.id}
            cx={mapX(d.x)}
            cy={mapZ(d.z)}
            r={d.isLocal ? 5 : 3.5}
            fill={d.isLocal ? '#D92C32' : d.color}
            stroke="#F4F0E8"
            strokeWidth={d.isLocal ? 1.5 : 0.8}
          />
        ))}
      </svg>

      <ElevationProfile track={track} progressPct={progressPct} compact />
    </div>
  );
}
