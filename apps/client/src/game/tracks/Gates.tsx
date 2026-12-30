import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshStandardMaterial } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';

interface GatesProps {
  track: BuiltTrack;
  getNextCheckpoint: () => number;
}

/**
 * Metallic PBR steel motorsport timing gantries with overhead truss framing
 * and dynamic LED sector timing bars anchored cleanly to 3D mountain elevations.
 */
export function Gates({ track, getNextCheckpoint }: GatesProps) {
  const matRefs = useRef<(MeshStandardMaterial | null)[]>([]);

  useFrame(({ clock }) => {
    const activeIdx = getNextCheckpoint();
    const pulse = 0.8 + Math.sin(clock.elapsedTime * 5) * 0.2;
    for (let i = 0; i < track.checkpoints.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      const gate = track.checkpoints[i];
      if (gate.isFinish) {
        const col = activeIdx === i ? '#E9AA54' : '#D92C32';
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 2.2;
        mat.opacity = 0.96;
      } else if (i === 0) {
        const col = activeIdx === 0 ? '#34D399' : '#D92C32';
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 2.0;
        mat.opacity = 0.95;
      } else if (i === activeIdx) {
        mat.color.set('#E9AA54');
        mat.emissive.set('#E9AA54');
        mat.emissiveIntensity = 2.1 * pulse;
        mat.opacity = 0.92;
      } else {
        mat.color.set('#5C6470');
        mat.emissive.set('#5C6470');
        mat.emissiveIntensity = 0.25;
        mat.opacity = 0.32;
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
          <group key={gate.index} position={[gate.x, gate.y, gate.z]} rotation={[0, yaw, 0]}>
            {/* Galvanized steel truss columns grounded securely below road shoulder */}
            {[-1, 1].map((side) => (
              <group key={side} position={[side * (gate.halfWidth + 0.92), height / 2 - 0.5, 0]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[0.48, height + 1.2, 0.48]} />
                  <meshStandardMaterial color="#58616E" metalness={0.78} roughness={0.36} />
                </mesh>
                <mesh position={[0, -height / 2 + 0.8, 0]}>
                  <boxGeometry args={[0.72, 0.9, 0.72]} />
                  <meshStandardMaterial color="#70757D" roughness={0.86} metalness={0.08} />
                </mesh>
              </group>
            ))}

            {isMajor ? (
              <>
                <mesh position={[0, height, 0]} castShadow>
                  <boxGeometry args={[span + 0.8, 1.45, 0.85]} />
                  <meshStandardMaterial
                    color={gate.isFinish && idx !== 0 ? '#24181C' : '#1A1E26'}
                    metalness={0.55}
                    roughness={0.4}
                  />
                </mesh>
                <mesh position={[0, height + 0.8, 0]}>
                  <boxGeometry args={[span + 1.0, 0.16, 0.96]} />
                  <meshStandardMaterial color="#7A8492" metalness={0.8} roughness={0.3} />
                </mesh>
                <mesh position={[0, height - 0.58, 0]}>
                  <boxGeometry args={[span + 0.82, 0.26, 0.9]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      matRefs.current[idx] = el;
                    }}
                    color={gate.isFinish ? '#D92C32' : '#34D399'}
                    emissive={gate.isFinish ? '#D92C32' : '#34D399'}
                    emissiveIntensity={2.1}
                    transparent
                    opacity={0.95}
                    toneMapped={false}
                  />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, height + 0.2, 0]}>
                  <boxGeometry args={[span + 0.6, 0.16, 0.26]} />
                  <meshStandardMaterial color="#5A6370" metalness={0.75} roughness={0.4} />
                </mesh>
                <mesh position={[0, height - 0.04, 0]}>
                  <boxGeometry args={[span + 0.5, 0.22, 0.22]} />
                  <meshStandardMaterial
                    ref={(el) => {
                      matRefs.current[idx] = el;
                    }}
                    color="#E9AA54"
                    emissive="#E9AA54"
                    emissiveIntensity={0.4}
                    transparent
                    opacity={0.35}
                    toneMapped={false}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
}
