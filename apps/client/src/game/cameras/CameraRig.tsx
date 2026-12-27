import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface CameraRigProps {
  controller: GameController;
}

export function CameraRig({ controller }: CameraRigProps) {
  const { camera } = useThree();
  const smoothPos = useRef(new Vector3(0, 5, -10));
  const smoothLook = useRef(new Vector3(0, 1, 0));
  const desiredPos = useRef(new Vector3());
  const desiredLook = useRef(new Vector3());
  const lagOffset = useRef(new Vector3());
  const initialized = useRef(false);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.25);
    const local = controller.getLocalRenderCar();
    if (!local) return;

    const { cameraMode, reducedMotion } = useSettingsStore.getState();
    const { x, z, yaw, vx, vz } = local.state;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const speed = Math.hypot(vx, vz);

    if (cameraMode === 'hood') {
      desiredPos.current.set(x + fx * 0.9, 1.55, z + fz * 0.9);
      desiredLook.current.set(x + fx * 28, 1.2, z + fz * 28);
    } else if (cameraMode === 'cinematic') {
      const t = clock.elapsedTime * 0.35;
      desiredPos.current.set(x + Math.sin(t) * 14, 7.5, z + Math.cos(t) * 14);
      desiredLook.current.set(x + fx * 3, 1.0, z + fz * 3);
    } else {
      // Responsive arcade chase camera: keeps player vehicle heroically framed
      const speedNorm = Math.min(speed / 55, 1);
      const back = 7.2 + speedNorm * 1.6;
      const height = 2.95 + speedNorm * 0.45;
      desiredPos.current.set(x - fx * back, height, z - fz * back);
      desiredLook.current.set(x + fx * 9, 1.15, z + fz * 9);
    }

    if (!initialized.current || cameraMode === 'hood') {
      smoothPos.current.copy(desiredPos.current);
      smoothLook.current.copy(desiredLook.current);
      initialized.current = true;
    } else {
      const alpha = 1 - Math.exp(-dt * 14);
      smoothPos.current.lerp(desiredPos.current, alpha);
      smoothLook.current.lerp(desiredLook.current, alpha);

      // Cap maximum spring lag so low-FPS devices never lose the player's car
      lagOffset.current.subVectors(smoothPos.current, desiredPos.current);
      if (lagOffset.current.lengthSq() > 2.5 * 2.5) {
        lagOffset.current.setLength(2.5);
        smoothPos.current.copy(desiredPos.current).add(lagOffset.current);
      }
      lagOffset.current.subVectors(smoothLook.current, desiredLook.current);
      if (lagOffset.current.lengthSq() > 2.5 * 2.5) {
        lagOffset.current.setLength(2.5);
        smoothLook.current.copy(desiredLook.current).add(lagOffset.current);
      }
    }

    camera.position.copy(smoothPos.current);
    camera.lookAt(smoothLook.current);

    if (camera instanceof PerspectiveCamera) {
      const targetFov = reducedMotion
        ? 72
        : 70 + Math.min(speed / 55, 1.2) * 12;
      const nextFov = camera.fov + (targetFov - camera.fov) * (1 - Math.exp(-dt * 6));
      if (Math.abs(nextFov - camera.fov) > 0.05) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
}
