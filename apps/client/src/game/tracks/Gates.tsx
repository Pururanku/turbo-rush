import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshBasicMaterial } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getToonGradient3 } from '../rendering/toonMaterials';

interface GatesProps {
  track: BuiltTrack;
  getNextCheckpoint: () => number;
}

/**
 * Mountain-pass motorsport start/finish steel truss gantry and understated
 * sector timing markers (warm amber for active sector, crimson for start/finish).
 */
export function Gates({ track, getNextCheckpoint }: GatesProps) {
  const matRefs = useRef<(MeshBasicMaterial | null)[]>([]);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  useFrame(({ clock }) => {
    const activeIdx = getNextCheckpoint();
    const pulse = 0.78 + Math.sin(clock.elapsedTime * 5) * 0.22;
    for (let i = 0; i < track.checkpoints.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      if (i === 0) {
        mat.color.set(activeIdx === 0 ? '#E9AA54' : '#D92C32');
        mat.opacity = 0.95;
      } else if (i === activeIdx) {
        mat.color.set('#E9AA54');
        mat.opacity = 0.92 * pulse;
      } else {
        mat.color.set('#5C6470');
        mat.opacity = 0.28;
      }
    }
  });

  return (
    <group>
      {track.checkpoints.map((gate, idx) => {
        const yaw = Math.atan2(gate.tx, gate.tz);
        const span = gate.halfWidth * 2 + 1.8;
        const isStart = idx === 0;
        const height = isStart ? 8.2 : 6.4;

        return (
          <group
            key={gate.index}
            position={[gate.x, 0, gate.z]}
            rotation={[0, yaw, 0]}
          >
            {/* Galvanized steel roadside timing pillars */}
            <mesh position={[gate.halfWidth + 0.9, height / 2, 0]}>
              <boxGeometry args={[0.55, height, 0.55]} />
              <meshToonMaterial color="#4B525C" gradientMap={gradient3} />
            </mesh>
            <mesh position={[-(gate.halfWidth + 0.9), height / 2, 0]}>
              <boxGeometry args={[0.55, height, 0.55]} />
              <meshToonMaterial color="#4B525C" gradientMap={gradient3} />
            </mesh>

            {isStart ? (
              <>
                {/* Start/Finish Steel Overhead Motorsport Truss Banner */}
                <mesh position={[0, height, 0]}>
                  <boxGeometry args={[span + 0.8, 1.5, 0.9]} />
                  <meshToonMaterial color="#1A1D24" gradientMap={gradient3} />
                </mesh>
                <mesh position={[0, height - 0.58, 0]}>
                  <boxGeometry args={[span + 0.82, 0.28, 0.94]} />
                  <meshBasicMaterial
                    ref={(el) => {
                      matRefs.current[idx] = el;
                    }}
                    color="#D92C32"
                    transparent
                    opacity={0.95}
                    toneMapped={false}
                  />
                </mesh>
              </>
            ) : (
              /* Subtle roadside sector marker beacon strip */
              <mesh position={[0, height, 0]}>
                <boxGeometry args={[span + 0.6, 0.34, 0.34]} />
                <meshBasicMaterial
                  ref={(el) => {
                    matRefs.current[idx] = el;
                  }}
                  color="#E9AA54"
                  transparent
                  opacity={0.35}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
