import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry } from 'three';
import type { BuiltTrack, TimeOfDay } from '@turbo-rush/shared';
import { getRadialGlowTexture, getToonGradient3 } from '../rendering/toonMaterials';
import { getCornerSignTexture, getSpeedSignTexture } from './textures';

/**
 * Rural Japanese touge roadside infrastructure:
 * - Utility poles & overhead power lines
 * - Warm sodium-vapor streetlights at corners
 * - Convex orange-hooded traffic mirrors (カーブミラー)
 * - Reflective yellow/black corner chevron signs & 40 km/h speed limit signs
 * - Mountain overlook shelter & illuminated rural vending machine near start
 */
export function RoadsideDetails({
  track,
  timeOfDay = 'midnight',
}: {
  track: BuiltTrack;
  timeOfDay?: TimeOfDay;
}) {
  const gradient3 = useMemo(() => getToonGradient3(), []);
  const glowTex = useMemo(() => getRadialGlowTexture(), []);
  const chevronTex = useMemo(() => getCornerSignTexture(), []);
  const speedTex = useMemo(() => getSpeedSignTexture(), []);
  const lampsOn = timeOfDay !== 'overcast';

  const { poles, wireGeo, mirrors, cornerSigns, speedSigns, overlook } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const poleStep = 24; // every ~48m
    const poleList: { x: number; z: number; yaw: number; hasLamp: boolean; lampX: number; lampZ: number }[] = [];
    const wireVerts: number[] = [];

    const edgeOffset = track.halfWidth + 1.5;
    for (let i = 0; i < count; i += poleStep) {
      const smp = samples[i];
      const yaw = Math.atan2(smp.tx, smp.tz);
      const px = smp.x + smp.nx * edgeOffset;
      const pz = smp.z + smp.nz * edgeOffset;
      const hasLamp = (i / poleStep) % 2 === 0;
      poleList.push({
        x: px,
        z: pz,
        yaw,
        hasLamp,
        lampX: smp.x + smp.nx * (edgeOffset - 2.6),
        lampZ: smp.z + smp.nz * (edgeOffset - 2.6),
      });
    }

    // Overhead power lines connecting consecutive utility poles
    for (let i = 0; i < poleList.length; i++) {
      const a = poleList[i];
      const b = poleList[(i + 1) % poleList.length];
      for (const h of [7.6, 7.05]) {
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        wireVerts.push(a.x, h, a.z, mx, h - 0.65, mz);
        wireVerts.push(mx, h - 0.65, mz, b.x, h, b.z);
      }
    }
    const wGeo = new BufferGeometry();
    wGeo.setAttribute('position', new BufferAttribute(new Float32Array(wireVerts), 3));

    // Detect sharp corners for convex traffic mirrors & chevron warning markers
    const mirrorList: { x: number; z: number; yaw: number }[] = [];
    const signList: { x: number; z: number; yaw: number }[] = [];
    const speedList: { x: number; z: number; yaw: number }[] = [];

    for (let i = 0; i < count; i += 10) {
      const prev = samples[(i - 8 + count) % count];
      const curr = samples[i];
      const next = samples[(i + 8) % count];
      const cross = prev.tx * next.tz - prev.tz * next.tx;
      const curvature = Math.abs(cross);
      const yaw = Math.atan2(curr.tx, curr.tz);

      if (curvature > 0.22) {
        // Place chevron warning signs on outside of curve
        const side = cross > 0 ? 1 : -1;
        const sx = curr.x + curr.nx * side * (track.halfWidth + 1.15);
        const sz = curr.z + curr.nz * side * (track.halfWidth + 1.15);
        signList.push({ x: sx, z: sz, yaw: yaw + (side > 0 ? -0.35 : 0.35) });

        if (curvature > 0.38 && mirrorList.length < 10) {
          mirrorList.push({
            x: curr.x + curr.nx * side * (track.halfWidth + 1.35),
            z: curr.z + curr.nz * side * (track.halfWidth + 1.35),
            yaw: yaw + Math.PI,
          });
        }
      } else if (i % 120 === 20) {
        speedList.push({
          x: curr.x - curr.nx * (track.halfWidth + 1.25),
          z: curr.z - curr.nz * (track.halfWidth + 1.25),
          yaw,
        });
      }
    }

    // Start overlook rest area (vending machine + weathered wooden mountain shelter)
    const sStart = samples[track.samples.length - 12];
    const startYaw = Math.atan2(sStart.tx, sStart.tz);
    const ox = sStart.x - sStart.nx * (track.halfWidth + 3.6);
    const oz = sStart.z - sStart.nz * (track.halfWidth + 3.6);

    return {
      poles: poleList,
      wireGeo: wGeo,
      mirrors: mirrorList,
      cornerSigns: signList.slice(0, 32),
      speedSigns: speedList.slice(0, 8),
      overlook: { x: ox, z: oz, yaw: startYaw },
    };
  }, [track]);

  return (
    <group>
      {/* Utility poles & warm sodium streetlights */}
      {poles.map((p, idx) => (
        <group key={idx} position={[p.x, 0, p.z]} rotation={[0, p.yaw, 0]}>
          <mesh position={[0, 4.1, 0]}>
            <cylinderGeometry args={[0.13, 0.18, 8.2, 7]} />
            <meshToonMaterial color="#4A453F" gradientMap={gradient3} />
          </mesh>
          {/* Cross-arm */}
          <mesh position={[0, 7.5, 0]}>
            <boxGeometry args={[1.9, 0.12, 0.14]} />
            <meshToonMaterial color="#3A3835" gradientMap={gradient3} />
          </mesh>
          {/* Lamp bracket arm & warm amber emitter */}
          {p.hasLamp && (
            <>
              <mesh position={[-1.25, 6.95, 0]} rotation={[0, 0, 0.18]}>
                <boxGeometry args={[2.5, 0.08, 0.08]} />
                <meshToonMaterial color="#525760" gradientMap={gradient3} />
              </mesh>
              <mesh position={[-2.4, 7.1, 0]}>
                <boxGeometry args={[0.55, 0.16, 0.34]} />
                <meshBasicMaterial
                  color={lampsOn ? '#F5C16C' : '#6B7280'}
                  toneMapped={false}
                />
              </mesh>
              {/* Soft radial warm amber light pool projected on asphalt */}
              {lampsOn && (
                <mesh position={[-2.4, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[15, 15]} />
                  <meshBasicMaterial
                    map={glowTex}
                    transparent
                    blending={AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </>
          )}
        </group>
      ))}

      {/* Overhead power lines */}
      <lineSegments geometry={wireGeo}>
        <lineBasicMaterial color="#181C24" transparent opacity={0.75} />
      </lineSegments>

      {/* Japanese orange-hooded convex traffic mirrors at sharp corners */}
      {mirrors.map((m, idx) => (
        <group key={idx} position={[m.x, 0, m.z]} rotation={[0, m.yaw, 0]}>
          <mesh position={[0, 1.75, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 3.5, 6]} />
            <meshToonMaterial color="#E9AA54" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 3.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.52, 0.52, 0.12, 14]} />
            <meshToonMaterial color="#D9532F" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 3.3, 0.07]}>
            <circleGeometry args={[0.42, 14]} />
            <meshStandardMaterial color="#D6E4F0" metalness={0.95} roughness={0.08} />
          </mesh>
        </group>
      ))}

      {/* Reflective yellow/black chevron corner warning signs */}
      {cornerSigns.map((s, idx) => (
        <group key={idx} position={[s.x, 0, s.z]} rotation={[0, s.yaw, 0]}>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 1.8, 5]} />
            <meshToonMaterial color="#6B7280" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 1.75, 0]}>
            <boxGeometry args={[0.9, 0.9, 0.08]} />
            <meshBasicMaterial map={chevronTex} />
          </mesh>
        </group>
      ))}

      {/* 40 km/h Japanese mountain speed limit signs */}
      {speedSigns.map((s, idx) => (
        <group key={idx} position={[s.x, 0, s.z]} rotation={[0, s.yaw + Math.PI, 0]}>
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 2.6, 5]} />
            <meshToonMaterial color="#9CA3AF" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 2.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.45, 0.06, 16]} />
            <meshBasicMaterial map={speedTex} />
          </mesh>
        </group>
      ))}

      {/* Rural Kuroyama Overlook shelter & glowing roadside vending machine */}
      <group position={[overlook.x, 0, overlook.z]} rotation={[0, overlook.yaw, 0]}>
        {/* Concrete rest turnout pad */}
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[5.5, 0.1, 12]} />
          <meshToonMaterial color="#3A3D45" gradientMap={gradient3} />
        </mesh>
        {/* Weathered wooden shelter */}
        <mesh position={[0.6, 1.5, -2.5]}>
          <boxGeometry args={[2.8, 3.0, 5.0]} />
          <meshToonMaterial color="#4A3B31" gradientMap={gradient3} />
        </mesh>
        <mesh position={[0.6, 3.25, -2.5]} rotation={[0, 0, 0.12]}>
          <boxGeometry args={[3.6, 0.28, 5.8]} />
          <meshToonMaterial color="#2C323B" gradientMap={gradient3} />
        </mesh>
        {/* Classic glowing Japanese roadside vending machine */}
        <group position={[0.4, 1.1, 2.4]}>
          <mesh>
            <boxGeometry args={[0.95, 2.1, 1.35]} />
            <meshToonMaterial color="#D92C32" gradientMap={gradient3} />
          </mesh>
          <mesh position={[-0.49, 0.25, 0]}>
            <boxGeometry args={[0.05, 1.1, 1.1]} />
            <meshBasicMaterial color="#FFF6E5" toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
