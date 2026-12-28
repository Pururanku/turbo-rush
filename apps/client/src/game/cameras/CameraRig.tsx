import { useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  createInitialChaseCameraState,
  stepChaseCamera,
  type VisualVehicleTransform,
} from './chaseCameraSolver';

export interface CameraUpdaterHandle {
  update: (elapsedTimeS: number, rawDelta: number, localTransform: VisualVehicleTransform | null) => void;
}

/**
 * Creates a frame-rate-independent camera updater executed explicitly AFTER
 * all vehicle visual transforms have been interpolated and applied.
 */
export function useCameraUpdater(controller: GameController): CameraUpdaterHandle {
  const { camera } = useThree();
  const chaseState = useRef(createInitialChaseCameraState());
  const lookVec = useRef(new Vector3());
  const lastMode = useRef<string>('chase');

  const update = (
    elapsedTimeS: number,
    rawDelta: number,
    localTransform: VisualVehicleTransform | null,
  ) => {
    if (!localTransform) return;

    const s = useSettingsStore.getState();
    const {
      cameraMode,
      reducedMotion,
      chaseDistance,
      chaseHeight,
      chaseStiffness,
      chaseDamping,
      cameraShakeEnabled,
    } = s;

    if (cameraMode !== lastMode.current) {
      lastMode.current = cameraMode;
      if (cameraMode === 'chase') {
        chaseState.current.initialized = false;
      }
    }

    const { x, z, yaw, vx, vz } = localTransform;
    const y = localTransform.y ?? 0;
    const pitch = localTransform.pitch ?? 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const speed = Math.hypot(vx, vz);

    if (cameraMode === 'hood') {
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      camera.position.set(x + fx * 0.65 * cosP, y + 1.38 + sinP * 0.65, z + fz * 0.65 * cosP);
      lookVec.current.set(x + fx * 30 * cosP, y + 1.05 + sinP * 30, z + fz * 30 * cosP);
      camera.lookAt(lookVec.current);

      if (camera instanceof PerspectiveCamera) {
        const dt = Math.min(rawDelta, 0.1);
        const targetFov = reducedMotion ? 68 : 66 + Math.min(speed / 54, 1.15) * 10;
        const nextFov = camera.fov + (targetFov - camera.fov) * (1 - Math.exp(-dt * 4.5));
        if (Math.abs(nextFov - camera.fov) > 0.01) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
      }
      return;
    }

    if (cameraMode === 'cinematic') {
      const t = elapsedTimeS * 0.32;
      camera.position.set(x + Math.sin(t) * 11, y + 5.2, z + Math.cos(t) * 11);
      lookVec.current.set(x + fx * 3, y + 0.9, z + fz * 3);
      camera.lookAt(lookVec.current);
      return;
    }

    // Chase camera: critically damped car-relative tracking of the visual root transform
    stepChaseCamera(
      chaseState.current,
      localTransform,
      controller.track,
      {
        chaseDistance,
        chaseHeight,
        chaseStiffness,
        chaseDamping,
        cameraShakeEnabled,
        reducedMotion,
      },
      rawDelta,
      elapsedTimeS,
    );

    const cs = chaseState.current;
    camera.position.set(cs.posX, cs.posY, cs.posZ);
    lookVec.current.set(cs.lookX, cs.lookY, cs.lookZ);
    camera.lookAt(lookVec.current);

    if (camera instanceof PerspectiveCamera) {
      if (Math.abs(cs.smoothFov - camera.fov) > 0.01) {
        camera.fov = cs.smoothFov;
        camera.updateProjectionMatrix();
      }
    }
  };

  return { update };
}
