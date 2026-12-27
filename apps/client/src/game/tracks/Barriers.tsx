import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getToonGradient3 } from '../rendering/toonMaterials';

/**
 * Authentic Japanese mountain pass galvanized W-beam steel guardrails,
 * steel support posts, and warm amber/red roadside cat-eye reflectors.
 */
export function Barriers({ track }: { track: BuiltTrack }) {
  const railLeftRef = useRef<InstancedMesh>(null);
  const railRightRef = useRef<InstancedMesh>(null);
  const postLeftRef = useRef<InstancedMesh>(null);
  const postRightRef = useRef<InstancedMesh>(null);
  const reflLeftRef = useRef<InstancedMesh>(null);
  const reflRightRef = useRef<InstancedMesh>(null);

  const step = 3; // every 6m
  const count = useMemo(() => Math.ceil(track.samples.length / step), [track]);
  const segLen = track.sampleSpacing * step + 0.3;
  const gradient3 = useMemo(() => getToonGradient3(), []);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const amber = new Color('#E9AA54');
    const ivory = new Color('#F4F0E8');
    const offsetOut = track.halfWidth + 0.55;

    for (let i = 0; i < count; i++) {
      const smp = track.samples[(i * step) % track.samples.length];
      const yaw = Math.atan2(smp.tx, smp.tz);

      // Left side (cliffside guardrail in front of retaining wall)
      const lx = smp.x + smp.nx * offsetOut;
      const lz = smp.z + smp.nz * offsetOut;

      dummy.position.set(lx, 0.72, lz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railLeftRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx + smp.nx * 0.12, 0.45, lz + smp.nz * 0.12);
      dummy.updateMatrix();
      postLeftRef.current?.setMatrixAt(i, dummy.matrix);

      // Reflector every 2nd post
      if (i % 2 === 0) {
        dummy.position.set(lx - smp.nx * 0.12, 0.98, lz - smp.nz * 0.12);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      reflLeftRef.current?.setMatrixAt(i, dummy.matrix);
      reflLeftRef.current?.setColorAt(i, ivory);

      // Right side (valley drop-off guardrail)
      const rx = smp.x - smp.nx * offsetOut;
      const rz = smp.z - smp.nz * offsetOut;

      dummy.position.set(rx, 0.72, rz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railRightRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(rx - smp.nx * 0.12, 0.45, rz - smp.nz * 0.12);
      dummy.updateMatrix();
      postRightRef.current?.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        dummy.position.set(rx + smp.nx * 0.12, 0.98, rz + smp.nz * 0.12);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      reflRightRef.current?.setMatrixAt(i, dummy.matrix);
      reflRightRef.current?.setColorAt(i, amber);
    }

    [railLeftRef, railRightRef, postLeftRef, postRightRef, reflLeftRef, reflRightRef].forEach(
      (ref) => {
        if (ref.current) {
          ref.current.instanceMatrix.needsUpdate = true;
          if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
        }
      },
    );
  }, [track, count]);

  return (
    <group>
      {/* Galvanized W-beam steel guardrails */}
      <instancedMesh ref={railLeftRef} args={[undefined, undefined, count]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 0.36, segLen]} />
        <meshToonMaterial color="#D6D3CB" gradientMap={gradient3} />
      </instancedMesh>
      <instancedMesh ref={railRightRef} args={[undefined, undefined, count]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 0.36, segLen]} />
        <meshToonMaterial color="#D6D3CB" gradientMap={gradient3} />
      </instancedMesh>

      {/* Steel guardrail support posts */}
      <instancedMesh ref={postLeftRef} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.07, 0.07, 0.95, 6]} />
        <meshToonMaterial color="#6B7280" gradientMap={gradient3} />
      </instancedMesh>
      <instancedMesh ref={postRightRef} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.07, 0.07, 0.95, 6]} />
        <meshToonMaterial color="#6B7280" gradientMap={gradient3} />
      </instancedMesh>

      {/* Reflective roadside delineator cat-eyes (ivory & warm amber) */}
      <instancedMesh ref={reflLeftRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.12, 0.14, 0.16]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={reflRightRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.12, 0.14, 0.16]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
