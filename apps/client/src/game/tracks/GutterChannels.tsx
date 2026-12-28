import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getToonGradient3 } from '../rendering/toonMaterials';

/**
 * Renders visible recessed concrete roadside drainage gutter channels ONLY in the
 * track's authoritative `gutterZones` (selected inner hairpin apexes), plus amber/black
 * entry/exit curb markers so players can intentionally spot & execute gutter cornering.
 */
export function GutterChannels({ track }: { track: BuiltTrack }) {
  const gradient3 = useMemo(() => getToonGradient3(), []);

  const { channelGeo, markerPosts } = useMemo(() => {
    const positions: number[] = [];
    const indices: number[] = [];
    const posts: { x: number; y: number; z: number; yaw: number; isEntry: boolean }[] = [];

    let vBase = 0;
    for (const gz of track.gutterZones) {
      const start = Math.max(0, gz.startSampleIndex);
      const end = Math.min(track.samples.length - 1, gz.endSampleIndex);
      const innerLat = gz.side > 0 ? gz.lateralMin : gz.lateralMax;
      const outerLat = gz.side > 0 ? gz.lateralMax : gz.lateralMin;
      const midLat = (innerLat + outerLat) * 0.5;

      for (let i = start; i <= end; i++) {
        const smp = track.samples[i];
        const yIn = smp.y - Math.sin(smp.banking) * innerLat + 0.03;
        const yMid = smp.y - Math.sin(smp.banking) * midLat - 0.14;
        const yOut = smp.y - Math.sin(smp.banking) * outerLat + 0.03;

        positions.push(
          smp.x + smp.nx * innerLat,
          yIn,
          smp.z + smp.nz * innerLat,
          smp.x + smp.nx * midLat,
          yMid,
          smp.z + smp.nz * midLat,
          smp.x + smp.nx * outerLat,
          yOut,
          smp.z + smp.nz * outerLat,
        );

        if (i < end) {
          const r0 = vBase + (i - start) * 3;
          const r1 = r0 + 3;
          indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
          indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        }
      }
      vBase += (end - start + 1) * 3;

      // Recognizable entry & exit gutter curb markers beside the channel
      const sEntry = track.samples[start];
      const sExit = track.samples[end];
      const markerLat = gz.side * (track.halfWidth + 0.2);
      posts.push({
        x: sEntry.x + sEntry.nx * markerLat,
        y: sEntry.y - Math.sin(sEntry.banking) * markerLat,
        z: sEntry.z + sEntry.nz * markerLat,
        yaw: Math.atan2(sEntry.htx, sEntry.htz),
        isEntry: true,
      });
      posts.push({
        x: sExit.x + sExit.nx * markerLat,
        y: sExit.y - Math.sin(sExit.banking) * markerLat,
        z: sExit.z + sExit.nz * markerLat,
        yaw: Math.atan2(sExit.htx, sExit.htz),
        isEntry: false,
      });
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { channelGeo: geo, markerPosts: posts };
  }, [track]);

  if (track.gutterZones.length === 0) return null;

  return (
    <group>
      {/* Concrete recessed U-channel gutters */}
      <mesh geometry={channelGeo} receiveShadow>
        <meshToonMaterial color="#575D68" gradientMap={gradient3} side={DoubleSide} />
      </mesh>

      {/* High-visibility entry (amber) & exit (ivory) gutter marker bollards */}
      {markerPosts.map((p, idx) => (
        <group key={idx} position={[p.x, p.y + 0.45, p.z]} rotation={[0, p.yaw, 0]}>
          <mesh>
            <cylinderGeometry args={[0.08, 0.08, 0.9, 6]} />
            <meshBasicMaterial color={p.isEntry ? '#E9AA54' : '#F4F0E8'} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
