import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getAsphaltTexture, getStartLineTexture } from './textures';

export function TrackMesh({ track }: { track: BuiltTrack }) {
  const { geometry, startPos, startYaw } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const halfW = track.halfWidth;

    const positions = new Float32Array((count + 1) * 2 * 3);
    const uvs = new Float32Array((count + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= count; i++) {
      const smp = samples[i % count];
      const vCoord = (i * track.sampleSpacing) / 14;

      const lx = smp.x + smp.nx * halfW;
      const lz = smp.z + smp.nz * halfW;
      const rx = smp.x - smp.nx * halfW;
      const rz = smp.z - smp.nz * halfW;

      const vi = i * 2;
      positions[vi * 3] = lx;
      positions[vi * 3 + 1] = 0.0;
      positions[vi * 3 + 2] = lz;

      positions[(vi + 1) * 3] = rx;
      positions[(vi + 1) * 3 + 1] = 0.0;
      positions[(vi + 1) * 3 + 2] = rz;

      uvs[vi * 2] = 0;
      uvs[vi * 2 + 1] = vCoord;
      uvs[(vi + 1) * 2] = 1;
      uvs[(vi + 1) * 2 + 1] = vCoord;

      if (i < count) {
        const a = vi;
        const b = vi + 1;
        const c = vi + 2;
        const d = vi + 3;
        // Upward (+Y) winding
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('uv', new BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const s0 = samples[0];
    return {
      geometry: geo,
      startPos: [s0.x, 0.03, s0.z] as [number, number, number],
      startYaw: Math.atan2(s0.tx, s0.tz),
    };
  }, [track]);

  const asphalt = useMemo(() => getAsphaltTexture(), []);
  const startTex = useMemo(() => getStartLineTexture(), []);

  return (
    <group>
      {/* Distant midnight ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.25, -140]} receiveShadow>
        <planeGeometry args={[1800, 1800]} />
        <meshStandardMaterial color="#060911" roughness={0.95} metalness={0.1} />
      </mesh>

      {/* Main racing surface */}
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial
          map={asphalt}
          roughness={0.72}
          metalness={0.18}
          emissive="#071326"
          emissiveIntensity={0.4}
        />
      </mesh>

      {/* Checkered start/finish line */}
      <mesh position={startPos} rotation={[-Math.PI / 2, 0, startYaw]}>
        <planeGeometry args={[track.halfWidth * 1.95, 5.2]} />
        <meshStandardMaterial map={startTex} roughness={0.6} />
      </mesh>
    </group>
  );
}
