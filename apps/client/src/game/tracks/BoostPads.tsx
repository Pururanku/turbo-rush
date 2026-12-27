import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getBoostPadTexture } from './textures';

export function BoostPads({ track }: { track: BuiltTrack }) {
  const tex = useMemo(() => getBoostPadTexture(), []);

  useFrame((_state, delta) => {
    tex.offset.y -= delta * 1.4;
  });

  return (
    <group>
      {track.boostPads.map((pad) => (
        <mesh
          key={pad.id}
          position={[pad.x, 0.05, pad.z]}
          rotation={[-Math.PI / 2, 0, pad.yaw]}
        >
          <planeGeometry args={[pad.lateralHalfWidth * 2, pad.length]} />
          <meshBasicMaterial map={tex} transparent opacity={0.95} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
