import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import { nearestSample } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface CameraRigProps {
  controller: GameController;
}

/**
 * Dramatic anime mountain-racing camera rig:
 * - Lower heroic chase angle with corner anticipation & drift lateral swing
 * - Adjustable chase distance (0.85x..1.25x)
 * - Strict terrain & guardrail anti-clipping clamp
 * - Preserves low-FPS lag cap so player car stays prominently framed
 */
export function CameraRig({ controller }: CameraRigProps) {
  const { camera } = useThree();
  const smoothPos = useRef(new Vector3(0, 3.2, -9));
  const smoothLook = useRef(new Vector3(0, 1, 0));
  const desiredPos = useRef(new Vector3());
  const desiredLook = useRef(new Vector3());
  const lagOffset = useRef(new Vector3());
  const initialized = useRef(false);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.25);
    const local = controller.getLocalRenderCar();
    if (!local) return;

    const { cameraMode, reducedMotion, chaseDistance } = useSettingsStore.getState();
    const { x, z, yaw, vx, vz, yawRate, trackIndex } = local.state;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const speed = Math.hypot(vx, vz);

    if (cameraMode === 'hood') {
      desiredPos.current.set(x + fx * 0.65, 1.38, z + fz * 0.65);
      desiredLook.current.set(x + fx * 30, 1.05, z + fz * 30);
    } else if (cameraMode === 'cinematic') {
      const t = clock.elapsedTime * 0.32;
      desiredPos.current.set(x + Math.sin(t) * 11, 5.2, z + Math.cos(t) * 11);
      desiredLook.current.set(x + fx * 3, 0.9, z + fz * 3);
    } else {
      const speedNorm = Math.min(speed / 54, 1);
      const back = (6.3 + speedNorm * 1.4) * chaseDistance;
      const height = (2.45 + speedNorm * 0.38) * Math.min(1.15, Math.max(0.9, chaseDistance));

      // Blend chase direction smoothly toward world velocity during a drift so the
      // player sees their car's sideways slip angle AND the corner exit clearly!
      const velBlend =
        !reducedMotion && speed > 8
          ? Math.min(0.62, Math.abs(local.state.slipAngle) * 0.95)
          : 0;
      const velFx = speed > 1 ? vx / speed : fx;
      const velFz = speed > 1 ? vz / speed : fz;
      const alignX = fx * (1 - velBlend) + velFx * velBlend;
      const alignZ = fz * (1 - velBlend) + velFz * velBlend;
      const alignLen = Math.hypot(alignX, alignZ) || 1;
      const chaseFx = alignX / alignLen;
      const chaseFz = alignZ / alignLen;

      const lookAheadSide = reducedMotion ? 0 : Math.max(-2.4, Math.min(2.4, yawRate * 0.75));

      let camX = x - chaseFx * back;
      let camZ = z - chaseFz * back;

      // Keep camera safely inside cliffside/guardrail envelope to prevent clipping
      const near = nearestSample(controller.track, camX, camZ, trackIndex);
      const safeLat = controller.track.halfWidth + 0.6;
      if (Math.abs(near.lateral) > safeLat) {
        const smp = controller.track.samples[near.index];
        const sign = near.lateral >= 0 ? 1 : -1;
        const push = Math.abs(near.lateral) - safeLat;
        camX -= smp.nx * sign * push;
        camZ -= smp.nz * sign * push;
      }

      desiredPos.current.set(camX, Math.max(1.3, height), camZ);
      desiredLook.current.set(
        x + chaseFx * 10 + rx * lookAheadSide,
        1.05,
        z + chaseFz * 10 + rz * lookAheadSide,
      );
    }

    if (!initialized.current || cameraMode === 'hood') {
      smoothPos.current.copy(desiredPos.current);
      smoothLook.current.copy(desiredLook.current);
      initialized.current = true;
    } else {
      const alpha = 1 - Math.exp(-dt * 14);
      smoothPos.current.lerp(desiredPos.current, alpha);
      smoothLook.current.lerp(desiredLook.current, alpha);

      lagOffset.current.subVectors(smoothPos.current, desiredPos.current);
      if (lagOffset.current.lengthSq() > 2.2 * 2.2) {
        lagOffset.current.setLength(2.2);
        smoothPos.current.copy(desiredPos.current).add(lagOffset.current);
      }
      lagOffset.current.subVectors(smoothLook.current, desiredLook.current);
      if (lagOffset.current.lengthSq() > 2.2 * 2.2) {
        lagOffset.current.setLength(2.2);
        smoothLook.current.copy(desiredLook.current).add(lagOffset.current);
      }
      if (smoothPos.current.y < 1.15) smoothPos.current.y = 1.15;
    }

    camera.position.copy(smoothPos.current);
    camera.lookAt(smoothLook.current);

    if (camera instanceof PerspectiveCamera) {
      const targetFov = reducedMotion
        ? 68
        : 66 + Math.min(speed / 54, 1.2) * 12;
      const nextFov = camera.fov + (targetFov - camera.fov) * (1 - Math.exp(-dt * 6));
      if (Math.abs(nextFov - camera.fov) > 0.05) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
}
