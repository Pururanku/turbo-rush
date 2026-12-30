import { useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Object3D,
  Vector2,
} from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getCliffPbrSet } from '../assets/pbrTextures';

/**
 * Arched Japanese concrete mountain bore tunnels aligned precisely to `track.tunnelZones`.
 * Uses 1 merged arched tunnel vault mesh + 1 instanced overhead warm sodium light-strip mesh
 * (2 draw calls total across the entire course) and matches the ConvolverNode tunnel acoustic zones.
 */
export function TunnelStructures({ track }: { track: BuiltTrack }) {
  const rockPbr = useMemo(() => getCliffPbrSet(), []);
  const lightRef = useRef<InstancedMesh>(null);

  const { vaultGeo, lampPositions } = useMemo(() => {
    const zones = track.tunnelZones ?? [];
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const lamps: { x: number; y: number; z: number; yaw: number; pitch: number }[] = [];

    const archSteps = 10;
    const archHalfW = track.halfWidth + 2.3;
    const wallStraightH = 2.6;
    const archRadiusY = 4.9;

    // Precompute semi-elliptical concrete mountain tunnel cross-section profile
    const profile: { lat: number; h: number; nx: number; ny: number; v: number }[] = [];
    for (let k = 0; k <= archSteps; k++) {
      const frac = k / archSteps;
      const theta = Math.PI * (1 - frac); // PI (left base) -> 0 (right base)
      const lat = Math.cos(theta) * archHalfW;
      const h = wallStraightH + Math.sin(theta) * archRadiusY;
      const nx = -Math.cos(theta);
      const ny = -Math.sin(theta);
      profile.push({ lat, h, nx, ny, v: frac * 2.5 });
    }
    // Add vertical concrete lower side walls touching the road shoulder cleanly
    const fullProfile = [
      { lat: -archHalfW, h: -0.6, nx: 1, ny: 0, v: -0.3 },
      ...profile,
      { lat: archHalfW, h: -0.6, nx: -1, ny: 0, v: 2.8 },
    ];
    const ringLen = fullProfile.length;

    let baseVertex = 0;
    for (const tz of zones) {
      const sStart = Math.max(0, tz.startSampleIndex);
      const sEnd = Math.min(track.samples.length - 1, tz.endSampleIndex);
      if (sEnd <= sStart + 1) continue;

      const sliceCount = sEnd - sStart + 1;
      for (let i = sStart; i <= sEnd; i++) {
        const smp = track.samples[i];
        const uCoord = (i - sStart) * 0.28;
        for (let p = 0; p < ringLen; p++) {
          const pt = fullProfile[p];
          const wx = smp.x + smp.nx * pt.lat;
          const wy = smp.y - Math.sin(smp.banking) * pt.lat + pt.h;
          const wz = smp.z + smp.nz * pt.lat;
          positions.push(wx, wy, wz);
          normals.push(smp.nx * pt.nx, pt.ny, smp.nz * pt.nx);
          uvs.push(uCoord, pt.v);
        }

        // Warm recessed sodium ceiling light strip every 6 samples (~12-15m)
        if ((i - sStart) % 6 === 2 && i < sEnd - 1) {
          lamps.push({
            x: smp.x,
            y: smp.y + wallStraightH + archRadiusY - 0.28,
            z: smp.z,
            yaw: Math.atan2(smp.htx, smp.htz),
            pitch: smp.pitch,
          });
        }
      }

      for (let s = 0; s < sliceCount - 1; s++) {
        const rowA = baseVertex + s * ringLen;
        const rowB = baseVertex + (s + 1) * ringLen;
        for (let p = 0; p < ringLen - 1; p++) {
          const a = rowA + p;
          const b = rowB + p;
          const c = rowB + p + 1;
          const d = rowA + p + 1;
          indices.push(a, b, c, a, c, d);
        }
      }
      baseVertex += sliceCount * ringLen;
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return { vaultGeo: geo, lampPositions: lamps };
  }, [track]);

  useEffect(() => {
    if (!lightRef.current || lampPositions.length === 0) return;
    const dummy = new Object3D();
    dummy.rotation.order = 'YXZ';
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.rotation.set(-lp.pitch, lp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lightRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    lightRef.current.instanceMatrix.needsUpdate = true;
  }, [lampPositions]);

  useEffect(() => {
    return () => {
      vaultGeo.dispose();
    };
  }, [vaultGeo]);

  if (!track.tunnelZones || track.tunnelZones.length === 0) return null;

  return (
    <group>
      <mesh geometry={vaultGeo} receiveShadow>
        <meshStandardMaterial
          map={rockPbr.map}
          normalMap={rockPbr.normalMap}
          normalScale={new Vector2(0.55, 0.55)}
          roughnessMap={rockPbr.roughnessMap}
          color="#464A52"
          roughness={0.86}
          metalness={0.08}
          side={DoubleSide}
        />
      </mesh>
      {lampPositions.length > 0 && (
        <instancedMesh
          key={`tl-${lampPositions.length}`}
          ref={lightRef}
          args={[undefined, undefined, lampPositions.length]}
        >
          <boxGeometry args={[1.6, 0.14, 2.2]} />
          <meshStandardMaterial
            color="#FFD799"
            emissive="#FFAD42"
            emissiveIntensity={3.0}
            roughness={0.25}
            toneMapped={false}
          />
        </instancedMesh>
      )}
    </group>
  );
}
