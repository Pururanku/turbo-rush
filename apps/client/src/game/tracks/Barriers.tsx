import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Matrix4, Object3D } from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';

export function Barriers({ track }: { track: BuiltTrack }) {
  const leftRef = useRef<InstancedMesh>(null);
  const rightRef = useRef<InstancedMesh>(null);
  const stripLeftRef = useRef<InstancedMesh>(null);
  const stripRightRef = useRef<InstancedMesh>(null);

  const step = 3; // every 6m (sampleSpacing=2)
  const count = useMemo(() => Math.ceil(track.samples.length / step), [track]);
  const segLen = track.sampleSpacing * step + 0.35;

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const cyan = new Color('#00E5FF');
    const purple = new Color('#8B5CF6');
    const m = new Matrix4();

    for (let i = 0; i < count; i++) {
      const smp = track.samples[(i * step) % track.samples.length];
      const yaw = Math.atan2(smp.tx, smp.tz);
      const col = i % 2 === 0 ? cyan : purple;

      // Left wall
      const lx = smp.x + smp.nx * (track.halfWidth + 0.55);
      const lz = smp.z + smp.nz * (track.halfWidth + 0.55);
      dummy.position.set(lx, 0.85, lz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.copy(dummy.matrix);
      leftRef.current?.setMatrixAt(i, m);

      dummy.position.set(lx, 1.55, lz);
      dummy.updateMatrix();
      stripLeftRef.current?.setMatrixAt(i, dummy.matrix);
      stripLeftRef.current?.setColorAt(i, col);

      // Right wall
      const rx = smp.x - smp.nx * (track.halfWidth + 0.55);
      const rz = smp.z - smp.nz * (track.halfWidth + 0.55);
      dummy.position.set(rx, 0.85, rz);
      dummy.updateMatrix();
      rightRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(rx, 1.55, rz);
      dummy.updateMatrix();
      stripRightRef.current?.setMatrixAt(i, dummy.matrix);
      stripRightRef.current?.setColorAt(i, col);
    }

    [leftRef, rightRef, stripLeftRef, stripRightRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      }
    });
  }, [track, count]);

  return (
    <group>
      <instancedMesh ref={leftRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.9, 1.7, segLen]} />
        <meshStandardMaterial color="#141a2e" roughness={0.6} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={rightRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.9, 1.7, segLen]} />
        <meshStandardMaterial color="#141a2e" roughness={0.6} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={stripLeftRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[1.02, 0.24, segLen * 0.94]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={stripRightRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[1.02, 0.24, segLen * 0.94]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
