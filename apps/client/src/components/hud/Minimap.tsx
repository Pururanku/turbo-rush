import { useMemo } from 'react';
import type { BuiltTrack } from '@turbo-rush/shared';
import { useRaceStore } from '../../stores/useRaceStore';

export function Minimap({ track }: { track: BuiltTrack }) {
  const dots = useRaceStore((s) => s.minimapDots);

  const { pointsAttr, mapX, mapZ } = useMemo(() => {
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
    const pad = 32;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((156 - pad) / spanX, (124 - pad) / spanZ);
    const ox = (156 - spanX * scale) / 2;
    const oz = (124 - spanZ * scale) / 2;
    const toX = (x: number) => ox + (x - minX) * scale;
    const toZ = (z: number) => oz + (z - minZ) * scale;

    const pts: string[] = [];
    for (let i = 0; i < track.samples.length; i += 6) {
      const smp = track.samples[i];
      pts.push(`${toX(smp.x).toFixed(1)},${toZ(smp.z).toFixed(1)}`);
    }
    return { pointsAttr: pts.join(' '), mapX: toX, mapZ: toZ };
  }, [track]);

  return (
    <div className="touge-panel rounded-sm p-2">
      <svg width={156} height={124} viewBox="0 0 156 124" className="block">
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
    </div>
  );
}
