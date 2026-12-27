import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore, type GraphicsPreset } from '../../stores/useSettingsStore';

export function SpeedLines({
  controller,
  preset,
}: {
  controller: GameController;
  preset: GraphicsPreset;
}) {
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const { camera } = useThree();
  const count = 42;
  const meshRef = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        angle: (i / count) * Math.PI * 2,
        radius: 7.4 + (i % 7) * 1.2,
        phase: (i * 0.37) % 1,
      })),
    [],
  );

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const local = controller.getLocalRenderCar();
    const speed = local ? Math.hypot(local.state.vx, local.state.vz) : 0;
    const active = !reducedMotion && preset !== 'low' && speed > 36;

    if (!active) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const intensity = Math.min(1, (speed - 36) / 22);
    const t = clock.elapsedTime;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const z = -((t * 3.2 + s.phase) % 1) * 24 - 2;
      const x = Math.cos(s.angle) * s.radius;
      const y = Math.sin(s.angle) * s.radius * 0.6;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.025, 0.025, 1.6 + intensity * 2.2);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.position.copy(camera.position);
    mesh.quaternion.copy(camera.quaternion);
  });

  if (preset === 'low' || reducedMotion) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#00E5FF" transparent opacity={0.32} depthWrite={false} />
    </instancedMesh>
  );
}
