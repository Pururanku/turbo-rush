import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

/** Expressive peripheral anime manga speed lines triggered only at high speed or turbo boost */
export function SpeedLines({ controller }: { controller: GameController }) {
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const enabled = useSettingsStore((s) => s.speedLinesEnabled);
  const { camera } = useThree();
  const count = 36;
  const meshRef = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        angle: (i / count) * Math.PI * 2,
        radius: 7.8 + (i % 6) * 1.15,
        phase: (i * 0.37) % 1,
      })),
    [],
  );

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const local = controller.getLocalRenderCar();
    const speed = local ? Math.hypot(local.state.vx, local.state.vz) : 0;
    const boosting = local ? local.state.boostTimer > 0 : false;
    const active = !reducedMotion && enabled && (speed > 38 || boosting);

    if (!active) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const intensity = Math.min(1, (speed - 38) / 20 + (boosting ? 0.35 : 0));
    const t = clock.elapsedTime;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const z = -((t * 3.4 + s.phase) % 1) * 22 - 3;
      const x = Math.cos(s.angle) * s.radius;
      const y = Math.sin(s.angle) * s.radius * 0.58;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.022, 0.022, 1.5 + intensity * 2.2);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.position.copy(camera.position);
    mesh.quaternion.copy(camera.quaternion);
  });

  if (!enabled || reducedMotion) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#F4F0E8" transparent opacity={0.28} depthWrite={false} />
    </instancedMesh>
  );
}
