import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { GameController } from '../systems/GameController';
import { getSmokePuffTexture } from '../assets/pbrTextures';

const MAX_MARKS = 380;

/** Persistent feathered rubber tire skid marks stamped onto 3D sloped asphalt during drifts & hard braking */
export function SkidMarks({
  controller,
  enabled = true,
}: {
  controller: GameController;
  enabled?: boolean;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const softTex = useMemo(() => getSmokePuffTexture(), []);
  const cursor = useRef(0);
  const dummy = useMemo(() => {
    const obj = new Object3D();
    obj.rotation.order = 'YXZ';
    return obj;
  }, []);
  const initDone = useRef(false);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh || !enabled) return;

    if (!initDone.current) {
      initDone.current = true;
      dummy.position.set(0, -500, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      for (let i = 0; i < MAX_MARKS; i++) {
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    let dirty = false;
    for (const c of controller.getRenderCars()) {
      const speed = Math.hypot(c.state.vx, c.state.vz);
      const heavyLock = c.state.braking && !c.state.handbrakeActive && speed > 25;
      if (!((c.state.drifting && speed > 8) || heavyLock)) continue;

      const fx = Math.sin(c.state.yaw);
      const fz = Math.cos(c.state.yaw);
      const rx = -fz;
      const rz = fx;
      const travelYaw = Math.atan2(c.state.vx, c.state.vz);
      const rearPitchDrop = Math.sin(c.state.pitch) * 1.3;

      for (const side of [-0.76, 0.76]) {
        const idx = cursor.current % MAX_MARKS;
        cursor.current += 1;
        dummy.position.set(
          c.state.x - fx * 1.3 + rx * side,
          c.state.y - rearPitchDrop + 0.036,
          c.state.z - fz * 1.3 + rz * side,
        );
        dummy.rotation.set(-Math.PI / 2 - c.state.pitch, travelYaw, 0);
        dummy.scale.set(0.32, 1.55, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        dirty = true;
      }
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  });

  if (!enabled) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_MARKS]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={softTex}
        color="#0A0B0F"
        transparent
        opacity={0.46}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
