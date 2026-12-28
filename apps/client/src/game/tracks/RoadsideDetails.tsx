import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry } from 'three';
import type { BuiltTrack, TimeOfDay } from '@turbo-rush/shared';
import { getRadialGlowTexture, getToonGradient3 } from '../rendering/toonMaterials';
import { getCornerSignTexture, getSpeedSignTexture } from './textures';

/**
 * 3D elevation-anchored rural Japanese touge roadside infrastructure:
 * - Utility poles & sagging overhead power lines following road elevation
 * - Warm sodium-vapor streetlights with slope-aligned road glow pools
 * - Convex orange-hooded traffic mirrors (カーブミラー) at hairpins
 * - Reflective yellow/black corner chevron signs & 40 km/h speed signs
 * - Start overlook wooden shelter & illuminated roadside vending machine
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

  const { poles, wireGeo, mirrors, cornerSigns, speedSigns, overlooks } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const poleStep = Math.max(20, Math.round(52 / track.sampleSpacing));
    const poleList: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      hasLamp: boolean;
    }[] = [];
    const wireVerts: number[] = [];

    const edgeOffset = track.halfWidth + 1.5;
    for (let i = 0; i < count; i += poleStep) {
      const smp = samples[i];
      const yaw = Math.atan2(smp.htx, smp.htz);
      const px = smp.x + smp.nx * edgeOffset;
      const py = smp.y - Math.sin(smp.banking) * edgeOffset;
      const pz = smp.z + smp.nz * edgeOffset;
      const hasLamp = Math.floor(i / poleStep) % 2 === 0;
      poleList.push({
        x: px,
        y: py,
        z: pz,
        yaw,
        pitch: smp.pitch,
        hasLamp,
      });
    }

    // Overhead power lines connecting consecutive utility poles (never wrap finish->start on sprints!)
    const wireSegments = track.isClosed ? poleList.length : Math.max(0, poleList.length - 1);
    for (let i = 0; i < wireSegments; i++) {
      const a = poleList[i];
      const b = poleList[(i + 1) % poleList.length];
      for (const h of [7.6, 7.05]) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 + h - 0.65;
        const mz = (a.z + b.z) / 2;
        wireVerts.push(a.x, a.y + h, a.z, mx, my, mz);
        wireVerts.push(mx, my, mz, b.x, b.y + h, b.z);
      }
    }
    const wGeo = new BufferGeometry();
    wGeo.setAttribute('position', new BufferAttribute(new Float32Array(wireVerts), 3));

    // Detect sharp corners for convex traffic mirrors & chevron warning markers
    const mirrorList: { x: number; y: number; z: number; yaw: number }[] = [];
    const signList: { x: number; y: number; z: number; yaw: number }[] = [];
    const speedList: { x: number; y: number; z: number; yaw: number }[] = [];

    const scanStart = track.isClosed ? 0 : 12;
    const scanEnd = track.isClosed ? count : count - 12;
    for (let i = scanStart; i < scanEnd; i += 10) {
      const pIdx = track.isClosed ? (i - 8 + count) % count : Math.max(0, i - 8);
      const nIdx = track.isClosed ? (i + 8) % count : Math.min(count - 1, i + 8);
      const prev = samples[pIdx];
      const curr = samples[i];
      const next = samples[nIdx];
      const cross = prev.htx * next.htz - prev.htz * next.htx;
      const curvature = Math.abs(cross);
      const yaw = Math.atan2(curr.htx, curr.htz);

      if (curvature > 0.22) {
        const side = cross > 0 ? 1 : -1;
        const off = side * (track.halfWidth + 1.15);
        signList.push({
          x: curr.x + curr.nx * off,
          y: curr.y - Math.sin(curr.banking) * off,
          z: curr.z + curr.nz * off,
          yaw: yaw + (side > 0 ? -0.35 : 0.35),
        });

        if (curvature > 0.38 && mirrorList.length < 16) {
          const mOff = side * (track.halfWidth + 1.35);
          mirrorList.push({
            x: curr.x + curr.nx * mOff,
            y: curr.y - Math.sin(curr.banking) * mOff,
            z: curr.z + curr.nz * mOff,
            yaw: yaw + Math.PI,
          });
        }
      } else if (i % 140 === 20) {
        const sOff = -(track.halfWidth + 1.25);
        speedList.push({
          x: curr.x + curr.nx * sOff,
          y: curr.y - Math.sin(curr.banking) * sOff,
          z: curr.z + curr.nz * sOff,
          yaw,
        });
      }
    }

    // Overlook turnout shelter(s) anchored at exact road elevation
    const makeOverlook = (sampleIdx: number) => {
      const smp = samples[sampleIdx];
      const yaw = Math.atan2(smp.htx, smp.htz);
      const off = -(track.halfWidth + 3.6);
      return {
        x: smp.x + smp.nx * off,
        y: smp.y - Math.sin(smp.banking) * off,
        z: smp.z + smp.nz * off,
        yaw,
      };
    };

    const overlookList = [
      makeOverlook(track.isClosed ? count - 12 : Math.max(4, track.startSampleIndex - 6)),
    ];
    if (!track.isClosed) {
      overlookList.push(makeOverlook(Math.min(count - 5, track.finishSampleIndex + 4)));
    }

    return {
      poles: poleList,
      wireGeo: wGeo,
      mirrors: mirrorList,
      cornerSigns: signList.slice(0, 48),
      speedSigns: speedList.slice(0, 12),
      overlooks: overlookList,
    };
  }, [track]);

  return (
    <group>
      {/* Utility poles & warm sodium streetlights */}
      {poles.map((p, idx) => (
        <group key={idx} position={[p.x, p.y, p.z]} rotation={[0, p.yaw, 0]}>
          <mesh position={[0, 3.8, 0]}>
            <cylinderGeometry args={[0.13, 0.18, 8.8, 7]} />
            <meshToonMaterial color="#4A453F" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 7.5, 0]}>
            <boxGeometry args={[1.9, 0.12, 0.14]} />
            <meshToonMaterial color="#3A3835" gradientMap={gradient3} />
          </mesh>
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
              {/* Soft warm amber light pool tilted to match local road slope */}
              {lampsOn && (
                <mesh position={[-2.4, 0.08, 0]} rotation={[-Math.PI / 2 - p.pitch, 0, 0]}>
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

      {/* Convex traffic mirrors at sharp corners */}
      {mirrors.map((m, idx) => (
        <group key={idx} position={[m.x, m.y, m.z]} rotation={[0, m.yaw, 0]}>
          <mesh position={[0, 1.55, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 3.9, 6]} />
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
        <group key={idx} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 2.0, 5]} />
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
        <group key={idx} position={[s.x, s.y, s.z]} rotation={[0, s.yaw + Math.PI, 0]}>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 2.8, 5]} />
            <meshToonMaterial color="#9CA3AF" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 2.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.45, 0.06, 16]} />
            <meshBasicMaterial map={speedTex} />
          </mesh>
        </group>
      ))}

      {/* Rural Kuroyama Overlook shelters & glowing roadside vending machines */}
      {overlooks.map((overlook, idx) => (
        <group key={idx} position={[overlook.x, overlook.y, overlook.z]} rotation={[0, overlook.yaw, 0]}>
          <mesh position={[0, -0.35, 0]}>
            <boxGeometry args={[5.8, 0.85, 12.2]} />
            <meshToonMaterial color="#3A3D45" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0.6, 1.5, -2.5]}>
            <boxGeometry args={[2.8, 3.0, 5.0]} />
            <meshToonMaterial color="#4A3B31" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0.6, 3.25, -2.5]} rotation={[0, 0, 0.12]}>
            <boxGeometry args={[3.6, 0.28, 5.8]} />
            <meshToonMaterial color="#2C323B" gradientMap={gradient3} />
          </mesh>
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
      ))}
    </group>
  );
}
