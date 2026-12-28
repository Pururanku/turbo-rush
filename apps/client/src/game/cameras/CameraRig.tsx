import { useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, sampleTrackSurface, type TimeOfDay } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import type { ReplayCameraMode } from '../replay/replayTypes';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  createInitialChaseCameraState,
  stepChaseCamera,
  type VisualVehicleTransform,
} from './chaseCameraSolver';

export interface PhotoModeConfig {
  active: boolean;
  yawOffsetDeg: number; // -180..180 around car
  pitchDeg: number; // -15..55
  distance: number; // 3.5..24
  heightOffset: number; // -0.5..8
  fov: number; // 28..95
  exposure: number; // 0.6..1.8
  showVfx: boolean;
  hideHud: boolean;
  timeOfDayOverride: TimeOfDay | null;
}

export const DEFAULT_PHOTO_MODE_CONFIG: PhotoModeConfig = {
  active: false,
  yawOffsetDeg: 38,
  pitchDeg: 10,
  distance: 7.4,
  heightOffset: 1.55,
  fov: 52,
  exposure: 1.05,
  showVfx: true,
  hideHud: false,
  timeOfDayOverride: null,
};

export interface CameraUpdaterOptions {
  cinematicCamera?: ReplayCameraMode | null;
  photoConfig?: PhotoModeConfig | null;
}

export interface CameraUpdaterHandle {
  update: (
    elapsedTimeS: number,
    rawDelta: number,
    localTransform: VisualVehicleTransform | null,
    opts?: CameraUpdaterOptions,
  ) => void;
}

function setFovSmooth(camera: PerspectiveCamera, targetFov: number, dt: number, rate = 5.5): void {
  const nextFov = camera.fov + (targetFov - camera.fov) * (1 - Math.exp(-dt * rate));
  if (Math.abs(nextFov - camera.fov) > 0.01) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
}

/**
 * Creates a frame-rate-independent camera updater executed explicitly AFTER
 * all vehicle visual transforms have been interpolated and applied.
 * Supports:
 * - Chase (critically damped, jitter-free), Cockpit (RHD), Hood, Cinematic
 * - Synchronized Race Intro cinematic sweep during countdown
 * - Photo Mode interactive orbit camera with anti-clipping
 * - All 7 Spectator & Replay cameras: chase, low-rear, side-track, roadside, overhead, orbit, broadcast
 */
export function useCameraUpdater(controller: GameController): CameraUpdaterHandle {
  const { camera } = useThree();
  const chaseState = useRef(createInitialChaseCameraState());
  const lookVec = useRef(new Vector3());
  const smoothPos = useRef(new Vector3());
  const smoothPosInit = useRef(false);
  const lastMode = useRef<string>('chase');

  const update = (
    elapsedTimeS: number,
    rawDelta: number,
    localTransform: VisualVehicleTransform | null,
    opts?: CameraUpdaterOptions,
  ) => {
    if (!localTransform) return;

    const dt = clamp(rawDelta, 1 / 500, 0.1);
    const s = useSettingsStore.getState();
    const {
      cameraMode,
      reducedMotion,
      chaseDistance,
      chaseHeight,
      chaseStiffness,
      chaseDamping,
      cameraShakeEnabled,
      skipRaceIntro,
    } = s;

    const { x, z, yaw, vx, vz, trackIndex } = localTransform;
    const y = localTransform.y ?? 0;
    const pitch = localTransform.pitch ?? 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz; // right-hand lateral vector (RHD driver side)
    const rz = fx;
    const speed = Math.hypot(vx, vz);

    // 1. Photo Mode free orbit camera (works cleanly while solo/replay is paused)
    if (opts?.photoConfig?.active) {
      const pc = opts.photoConfig;
      const radYaw = yaw + (pc.yawOffsetDeg * Math.PI) / 180;
      const radPitch = clamp((pc.pitchDeg * Math.PI) / 180, -0.25, 1.15);
      const horiz = pc.distance * Math.cos(radPitch);
      const camX = x + Math.sin(radYaw) * horiz;
      const camZ = z + Math.cos(radYaw) * horiz;
      const rawCamY = y + pc.heightOffset + pc.distance * Math.sin(radPitch);
      const near = sampleTrackSurface(controller.track, camX, camZ, trackIndex, y);
      const safeY = Math.max(near.y + 0.55, rawCamY);

      camera.position.set(camX, safeY, camZ);
      lookVec.current.set(x, y + 0.85, z);
      camera.lookAt(lookVec.current);

      if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - pc.fov) > 0.05) {
        camera.fov = pc.fov;
        camera.updateProjectionMatrix();
      }
      return;
    }

    // 2. Synchronized Race Introduction Cinematic during countdown (never delays start!)
    const introProgress = controller.getCountdownProgress?.() ?? null;
    if (
      introProgress !== null &&
      !skipRaceIntro &&
      !reducedMotion &&
      !opts?.cinematicCamera
    ) {
      let camX = x;
      let camY = y + 3;
      let camZ = z;
      let lookX = x;
      let lookY = y + 1;
      let lookZ = z;
      let fov = 56;

      if (introProgress < 0.36) {
        // Shot 1: Sweeping mountain pass overview over the starting grid
        const u = introProgress / 0.36;
        const sweepLat = -8 + u * 16;
        camX = x + fx * (18 - u * 4) + rx * sweepLat;
        camY = y + 9.5 - u * 3.0;
        camZ = z + fz * (18 - u * 4) + rz * sweepLat;
        lookX = x - fx * 3;
        lookY = y + 1.0;
        lookZ = z - fz * 3;
        fov = 52;
      } else if (introProgress < 0.68) {
        // Shot 2: Low hero close-up sweeping past headlights & hood
        const u = (introProgress - 0.36) / 0.32;
        const side = 3.8 - u * 7.2;
        camX = x + fx * 4.6 + rx * side;
        camY = y + 1.25 + u * 0.45;
        camZ = z + fz * 4.6 + rz * side;
        lookX = x + fx * 0.5;
        lookY = y + 0.85;
        lookZ = z + fz * 0.5;
        fov = 48;
      } else {
        // Shot 3: Smooth cubic ease-out glide into exact chase position by 88% (zero snap at GO!)
        const u = clamp((introProgress - 0.68) / 0.2, 0, 1);
        const ease = 1 - Math.pow(1 - u, 3);
        const startX = x - fx * 3.0 - rx * 4.2;
        const startY = y + 2.0;
        const startZ = z - fz * 3.0 - rz * 4.2;
        const endDist = 6.3 * clamp(chaseDistance, 0.8, 1.35);
        const endHeight = 2.45 * clamp(chaseHeight, 0.8, 1.35);
        const endX = x - fx * endDist;
        const endY = y - Math.sin(pitch) * endDist * 0.65 + endHeight;
        const endZ = z - fz * endDist;
        camX = startX + (endX - startX) * ease;
        camY = startY + (endY - startY) * ease;
        camZ = startZ + (endZ - startZ) * ease;
        lookX = x + fx * 10.5;
        lookY = y + 1.05 + Math.sin(pitch) * 10.5 * 0.82;
        lookZ = z + fz * 10.5;
        fov = 54 + 12 * ease;
      }

      const near = sampleTrackSurface(controller.track, camX, camZ, trackIndex, y);
      camera.position.set(camX, Math.max(near.y + 0.8, camY), camZ);
      lookVec.current.set(lookX, lookY, lookZ);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        setFovSmooth(camera, fov, dt, 8);
      }
      chaseState.current.initialized = false;
      return;
    }

    // 3. Determine active camera mode (Cinematic Spectator/Replay override vs player camera)
    let activeMode: string = opts?.cinematicCamera ?? cameraMode;

    // Broadcast auto-director chooses dramatic angle by road curvature & track sector
    if (activeMode === 'broadcast') {
      const sample = controller.track.samples[clamp(trackIndex, 0, controller.track.samples.length - 1)];
      const curv = Math.abs(sample?.curvature ?? 0);
      const sector = Math.floor(trackIndex / 45) % 4;
      if (curv > 0.011) {
        activeMode = sector % 2 === 0 ? 'side-track' : 'roadside';
      } else if (sector === 0) {
        activeMode = 'roadside';
      } else if (sector === 1) {
        activeMode = 'low-rear';
      } else if (sector === 2) {
        activeMode = 'overhead';
      } else {
        activeMode = 'chase';
      }
    }

    if (activeMode !== lastMode.current) {
      lastMode.current = activeMode;
      smoothPosInit.current = false;
      if (activeMode === 'chase') {
        chaseState.current.initialized = false;
      }
    }

    // 4. Cockpit Camera (RHD interior perspective aligned to road pitch, zero chassis vibration)
    if (activeMode === 'cockpit') {
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      // Driver eye seated in right-hand cabin slightly behind wheel so gauges, wheel & mirror frame the pass
      const eyeX = x + rx * 0.3 - fx * 0.34 * cosP;
      const eyeY = y + 1.19 - sinP * 0.34;
      const eyeZ = z + rz * 0.3 - fz * 0.34 * cosP;
      camera.position.set(eyeX, eyeY, eyeZ);
      lookVec.current.set(
        eyeX + fx * 28 * cosP,
        eyeY - 0.85 + sinP * 28,
        eyeZ + fz * 28 * cosP,
      );
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        const targetFov = reducedMotion ? 70 : 68 + Math.min(speed / 56, 1.1) * 8;
        setFovSmooth(camera, targetFov, dt, 4.8);
      }
      return;
    }

    if (activeMode === 'hood') {
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      camera.position.set(x + fx * 0.65 * cosP, y + 1.38 + sinP * 0.65, z + fz * 0.65 * cosP);
      lookVec.current.set(x + fx * 30 * cosP, y + 1.05 + sinP * 30, z + fz * 30 * cosP);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        const targetFov = reducedMotion ? 68 : 66 + Math.min(speed / 54, 1.15) * 10;
        setFovSmooth(camera, targetFov, dt, 4.5);
      }
      return;
    }

    if (activeMode === 'low-rear') {
      const targetX = x - fx * 3.85 - rx * clamp(localTransform.slipAngle * 1.4, -1.2, 1.2);
      const targetZ = z - fz * 3.85 - rz * clamp(localTransform.slipAngle * 1.4, -1.2, 1.2);
      const near = sampleTrackSurface(controller.track, targetX, targetZ, trackIndex, y);
      const targetY = Math.max(near.y + 0.9, y + 1.15 - Math.sin(pitch) * 1.4);
      if (!smoothPosInit.current) {
        smoothPos.current.set(targetX, targetY, targetZ);
        smoothPosInit.current = true;
      } else {
        const a = 1 - Math.exp(-dt * 11);
        smoothPos.current.lerp(lookVec.current.set(targetX, targetY, targetZ), a);
      }
      camera.position.copy(smoothPos.current);
      lookVec.current.set(x + fx * 12, y + 0.92 + Math.sin(pitch) * 8, z + fz * 12);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        setFovSmooth(camera, 74 + Math.min(speed / 54, 1) * 7, dt, 4.5);
      }
      return;
    }

    if (activeMode === 'side-track') {
      const sideSign = localTransform.slipAngle >= 0 ? 1 : -1;
      const targetX = x + rx * sideSign * 6.4 - fx * 2.1;
      const targetZ = z + rz * sideSign * 6.4 - fz * 2.1;
      const near = sampleTrackSurface(controller.track, targetX, targetZ, trackIndex, y);
      const targetY = Math.max(near.y + 1.25, y + 1.85);
      if (!smoothPosInit.current) {
        smoothPos.current.set(targetX, targetY, targetZ);
        smoothPosInit.current = true;
      } else {
        const a = 1 - Math.exp(-dt * 6.5);
        smoothPos.current.lerp(lookVec.current.set(targetX, targetY, targetZ), a);
      }
      camera.position.copy(smoothPos.current);
      lookVec.current.set(x + fx * 1.6, y + 0.9, z + fz * 1.6);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        setFovSmooth(camera, 56, dt, 4.5);
      }
      return;
    }

    if (activeMode === 'roadside') {
      // Predefined trackside camera pods spaced cleanly along the outer shoulder
      const podSpacing = Math.max(24, Math.round(180 / controller.track.sampleSpacing));
      const podIdx = clamp(
        Math.floor((trackIndex + podSpacing * 0.45) / podSpacing) * podSpacing,
        0,
        controller.track.samples.length - 1,
      );
      const pod = controller.track.samples[podIdx];
      const shoulderSide = (podIdx / podSpacing) % 2 === 0 ? -1 : 1;
      const podX = pod.x + pod.nx * shoulderSide * (controller.track.halfWidth + 2.8);
      const podZ = pod.z + pod.nz * shoulderSide * (controller.track.halfWidth + 2.8);
      const podY = pod.y + 3.6;

      camera.position.set(podX, podY, podZ);
      lookVec.current.set(x, y + 0.9, z);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        const dist = Math.hypot(podX - x, podZ - z);
        const teleFov = clamp(62 - dist * 0.25, 36, 58);
        setFovSmooth(camera, teleFov, dt, 6);
      }
      return;
    }

    if (activeMode === 'overhead') {
      const targetX = x - fx * 9.0;
      const targetY = y + 26.0;
      const targetZ = z - fz * 9.0;
      if (!smoothPosInit.current) {
        smoothPos.current.set(targetX, targetY, targetZ);
        smoothPosInit.current = true;
      } else {
        const a = 1 - Math.exp(-dt * 5.0);
        smoothPos.current.lerp(lookVec.current.set(targetX, targetY, targetZ), a);
      }
      camera.position.copy(smoothPos.current);
      lookVec.current.set(x + fx * 6, y + 0.5, z + fz * 6);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        setFovSmooth(camera, 58, dt, 4.5);
      }
      return;
    }

    if (activeMode === 'cinematic' || activeMode === 'orbit') {
      const t = elapsedTimeS * 0.34;
      const orbX = x + Math.sin(t) * 10.5;
      const orbZ = z + Math.cos(t) * 10.5;
      const near = sampleTrackSurface(controller.track, orbX, orbZ, trackIndex, y);
      camera.position.set(orbX, Math.max(near.y + 1.4, y + 4.4), orbZ);
      lookVec.current.set(x + fx * 1.8, y + 0.9, z + fz * 1.8);
      camera.lookAt(lookVec.current);
      if (camera instanceof PerspectiveCamera) {
        setFovSmooth(camera, 56, dt, 4.5);
      }
      return;
    }

    // Default: stabilized chase camera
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
