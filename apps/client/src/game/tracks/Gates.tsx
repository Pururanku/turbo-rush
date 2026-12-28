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
 * 3D elevation-anchored mountain-pass motorsport timing gantries.
 * Circuits display Start/Finish truss at gate 0; point-to-point sprints
 * display distinct START (gate 0) and FINISH (final gate) overhead trusses.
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
      const gate = track.checkpoints[i];
      if (gate.isFinish) {
        mat.color.set(activeIdx === i ? '#E9AA54' : '#D92C32');
        mat.opacity = 0.95;
      } else if (i === 0) {
        mat.color.set(activeIdx === 0 ? '#34D399' : '#D92C32');
        mat.opacity = 0.92;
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
        const yaw = Math.atan2(gate.htx, gate.htz);
        const span = gate.halfWidth * 2 + 1.8;
        const isMajor = idx === 0 || gate.isFinish;
        const height = isMajor ? 8.2 : 6.4;

        return (
          <group
            key={gate.index}
            position={[gate.x, gate.y, gate.z]}
            rotation={[0, yaw, 0]}
          >
            {/* Plumb steel timing pillars extended below road shoulder so they never float on hills */}
            <mesh position={[gate.halfWidth + 0.9, height / 2 - 0.5, 0]}>
              <boxGeometry args={[0.55, height + 1.2, 0.55]} />
              <meshToonMaterial color="#4B525C" gradientMap={gradient3} />
            </mesh>
            <mesh position={[-(gate.halfWidth + 0.9), height / 2 - 0.5, 0]}>
              <boxGeometry args={[0.55, height + 1.2, 0.55]} />
              <meshToonMaterial color="#4B525C" gradientMap={gradient3} />
            </mesh>

            {isMajor ? (
              <>
                <mesh position={[0, height, 0]}>
                  <boxGeometry args={[span + 0.8, 1.5, 0.9]} />
                  <meshToonMaterial
                    color={gate.isFinish && idx !== 0 ? '#24181C' : '#1A1D24'}
                    gradientMap={gradient3}
                  />
                </mesh>
                <mesh position={[0, height - 0.58, 0]}>
                  <boxGeometry args={[span + 0.82, 0.28, 0.94]} />
                  <meshBasicMaterial
                    ref={(el) => {
                      matRefs.current[idx] = el;
                    }}
                    color={gate.isFinish ? '#D92C32' : '#34D399'}
                    transparent
                    opacity={0.95}
                    toneMapped={false}
                  />
                </mesh>
              </>
            ) : (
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
