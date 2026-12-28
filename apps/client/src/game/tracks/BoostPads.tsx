import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Euler } from 'three';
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
        <group
          key={pad.id}
          position={[pad.x, pad.y + 0.06, pad.z]}
          rotation={new Euler(-pad.pitch, pad.yaw, 0, 'YXZ')}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[pad.lateralHalfWidth * 2, pad.length]} />
            <meshBasicMaterial map={tex} transparent opacity={0.95} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
