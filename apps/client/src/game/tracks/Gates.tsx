import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshBasicMaterial } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';

interface GatesProps {
  track: BuiltTrack;
  getNextCheckpoint: () => number;
}

export function Gates({ track, getNextCheckpoint }: GatesProps) {
  const matRefs = useRef<(MeshBasicMaterial | null)[]>([]);

  useFrame(({ clock }) => {
    const activeIdx = getNextCheckpoint();
    const pulse = 0.75 + Math.sin(clock.elapsedTime * 6) * 0.25;
    for (let i = 0; i < track.checkpoints.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      if (i === activeIdx) {
        mat.color.set('#00E5FF');
        mat.opacity = 0.9 * pulse;
      } else if (i === 0) {
        mat.color.set('#FF6B35');
        mat.opacity = 0.75;
      } else {
        mat.color.set('#8B5CF6');
        mat.opacity = 0.22;
      }
    }
  });

  return (
    <group>
      {track.checkpoints.map((gate, idx) => {
        const yaw = Math.atan2(gate.tx, gate.tz);
        const span = gate.halfWidth * 2 + 1.8;
        const height = idx === 0 ? 10 : 8.5;
        return (
          <group
            key={gate.index}
            position={[gate.x, 0, gate.z]}
            rotation={[0, yaw, 0]}
          >
            {/* Left & Right Pillars */}
            <mesh position={[gate.halfWidth + 0.9, height / 2, 0]}>
              <boxGeometry args={[1.1, height, 1.1]} />
              <meshStandardMaterial color="#18203a" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[-(gate.halfWidth + 0.9), height / 2, 0]}>
              <boxGeometry args={[1.1, height, 1.1]} />
              <meshStandardMaterial color="#18203a" metalness={0.6} roughness={0.35} />
            </mesh>
            {/* Top Neon Arch */}
            <mesh position={[0, height, 0]}>
              <boxGeometry args={[span + 1.1, idx === 0 ? 1.8 : 0.85, idx === 0 ? 1.6 : 0.9]} />
              <meshBasicMaterial
                ref={(el) => {
                  matRefs.current[idx] = el;
                }}
                color={idx === 0 ? '#FF6B35' : '#8B5CF6'}
                transparent
                opacity={idx === 0 ? 0.85 : 0.25}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
