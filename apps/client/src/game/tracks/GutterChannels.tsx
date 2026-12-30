import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Vector2 } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getCliffPbrSet } from '../assets/pbrTextures';

/**
 * Renders PBR textured concrete recessed roadside drainage gutter channels in the
 * track's authoritative `gutterZones` (selected inner hairpin apexes), plus reflective
 * steel/amber entry & exit curb delineators.
 */
export function GutterChannels({ track }: { track: BuiltTrack }) {
  const concretePbr = useMemo(() => getCliffPbrSet(4), []);

  const { channelGeo, markerPosts } = useMemo(() => {
    const positions: number[] = [];
    const uvs: number[] = [];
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
        const v = (i - start) * 0.35;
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
        uvs.push(0.05, v, 0.14, v, 0.24, v);

        if (i < end) {
          const r0 = vBase + (i - start) * 3;
          const r1 = r0 + 3;
          indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
          indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        }
      }
      vBase += (end - start + 1) * 3;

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
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { channelGeo: geo, markerPosts: posts };
  }, [track]);

  if (track.gutterZones.length === 0) return null;

  return (
    <group>
      {/* PBR Concrete recessed U-channel gutters */}
      <mesh geometry={channelGeo} receiveShadow>
        <meshStandardMaterial
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={new Vector2(0.85, 0.85)}
          color="#7A808B"
          roughness={0.86}
          metalness={0.05}
          side={DoubleSide}
        />
      </mesh>

      {/* Reflective entry (amber) & exit (ivory) gutter marker bollards */}
      {markerPosts.map((p, idx) => (
        <group key={idx} position={[p.x, p.y + 0.45, p.z]} rotation={[0, p.yaw, 0]}>
          <mesh>
            <cylinderGeometry args={[0.075, 0.085, 0.9, 10]} />
            <meshStandardMaterial color="#30353E" roughness={0.6} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.22, 10]} />
            <meshStandardMaterial
              color={p.isEntry ? '#E9AA54' : '#F4F0E8'}
              emissive={p.isEntry ? '#E9AA54' : '#F4F0E8'}
              emissiveIntensity={1.6}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
