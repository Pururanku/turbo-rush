import { describe, expect, it } from 'vitest';
import { getTrack, sampleTrackSurface } from '@turbo-rush/shared';
import {
  createInitialChaseCameraState,
  stepChaseCamera,
  type CameraTuning,
  type VisualVehicleTransform,
} from '../src/game/cameras/chaseCameraSolver';

const track = getTrack('kuroyama-pass');
const spawn = track.spawnSlots[0];

const DEFAULT_TUNING: CameraTuning = {
  chaseDistance: 1.0,
  chaseHeight: 1.0,
  chaseStiffness: 1.0,
  chaseDamping: 1.0,
  cameraShakeEnabled: false,
  reducedMotion: false,
};

function makeStraightVehicle(
  tSec: number,
  speed: number,
  overrides: Partial<VisualVehicleTransform> = {},
): VisualVehicleTransform {
  const yaw = spawn.yaw;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return {
    x: spawn.x + fx * speed * tSec,
    z: spawn.z + fz * speed * tSec,
    yaw,
    vx: fx * speed,
    vz: fz * speed,
    yawRate: 0,
    slipAngle: 0,
    weightTransfer: 0,
    boostTimer: 0,
    trackIndex: spawn.trackIndex,
    ...overrides,
  };
}

describe('chaseCameraSolver', () => {
  it('stays rock-steady with zero high-speed jitter and identical convergence at 30, 60, 120, and 144 FPS', () => {
    const fpsList = [30, 60, 120, 144];
    const finalResults: { dist: number; height: number; fov: number }[] = [];

    for (const fps of fpsList) {
      const dt = 1 / fps;
      const cam = createInitialChaseCameraState();
      const speed = 54; // ~194 km/h max speed
      let prevDist = -1;
      let maxFrameDelta = 0;

      // Drive straight for 2.0 seconds
      const totalFrames = Math.round(2.0 * fps);
      for (let i = 0; i <= totalFrames; i++) {
        const t = i * dt;
        const veh = makeStraightVehicle(t, speed);
        stepChaseCamera(cam, veh, track, DEFAULT_TUNING, dt, t);

        const dist = Math.hypot(cam.posX - veh.x, cam.posZ - veh.z);
        if (i > Math.round(0.3 * fps)) {
          maxFrameDelta = Math.max(maxFrameDelta, Math.abs(dist - prevDist));
        }
        prevDist = dist;
      }

      // Frame-to-frame distance must have virtually zero vibration (< 5 mm)
      expect(maxFrameDelta).toBeLessThan(0.005);
      finalResults.push({ dist: prevDist, height: cam.posY, fov: cam.smoothFov });
    }

    // Steady-state camera geometry & FOV should match tightly across 30..144 FPS
    for (let i = 1; i < finalResults.length; i++) {
      expect(Math.abs(finalResults[i].dist - finalResults[0].dist)).toBeLessThan(0.02);
      expect(Math.abs(finalResults[i].height - finalResults[0].height)).toBeLessThan(0.01);
      expect(Math.abs(finalResults[i].fov - finalResults[0].fov)).toBeLessThan(0.05);
    }
  });

  it('has zero spring overshoot or oscillation on sharp heading changes across frame rates', () => {
    for (const fps of [30, 60, 120, 144]) {
      const dt = 1 / fps;
      const cam = createInitialChaseCameraState();

      // Initialize at heading 0
      stepChaseCamera(
        cam,
        {
          x: 0,
          z: 0,
          yaw: 0,
          vx: 0,
          vz: 32,
          yawRate: 0,
          slipAngle: 0,
          weightTransfer: 0,
          boostTimer: 0,
          trackIndex: 0,
        },
        track,
        DEFAULT_TUNING,
        dt,
        0,
      );

      // Step heading by +0.85 rad and verify monotone convergence with zero overshoot
      const targetYaw = 0.85;
      let prevYaw = cam.camYaw;
      for (let i = 1; i <= Math.round(1.5 * fps); i++) {
        const t = i * dt;
        stepChaseCamera(
          cam,
          {
            x: 0,
            z: 0,
            yaw: targetYaw,
            vx: Math.sin(targetYaw) * 32,
            vz: Math.cos(targetYaw) * 32,
            yawRate: 0,
            slipAngle: 0,
            weightTransfer: 0,
            boostTimer: 0,
            trackIndex: 0,
          },
          track,
          DEFAULT_TUNING,
          dt,
          t,
        );
        expect(cam.camYaw).toBeGreaterThanOrEqual(prevYaw - 1e-5);
        expect(cam.camYaw).toBeLessThanOrEqual(targetYaw + 1e-4);
        prevYaw = cam.camYaw;
      }
      expect(Math.abs(cam.camYaw - targetYaw)).toBeLessThan(0.02);
    }
  });

  it('smoothly tracks drift velocity heading and recovers without snapping', () => {
    const dt = 1 / 60;
    const cam = createInitialChaseCameraState();

    // Start driving straight at yaw = 0
    stepChaseCamera(
      cam,
      {
        x: spawn.x,
        z: spawn.z,
        yaw: 0,
        vx: 0,
        vz: 34,
        yawRate: 0,
        slipAngle: 0,
        weightTransfer: 0,
        boostTimer: 0,
        trackIndex: spawn.trackIndex,
      },
      track,
      DEFAULT_TUNING,
      dt,
      0,
    );

    // Enter a sustained right drift: car yaw = +0.45 rad, velocity vector at +0.10 rad (slip = 0.35 rad)
    let maxStepYaw = 0;
    for (let i = 1; i <= 45; i++) {
      const prev = cam.camYaw;
      stepChaseCamera(
        cam,
        {
          x: spawn.x,
          z: spawn.z,
          yaw: 0.45,
          vx: Math.sin(0.1) * 30,
          vz: Math.cos(0.1) * 30,
          yawRate: 0.85,
          slipAngle: 0.35,
          weightTransfer: 0.2,
          boostTimer: 0,
          trackIndex: spawn.trackIndex,
        },
        track,
        DEFAULT_TUNING,
        dt,
        i * dt,
      );
      maxStepYaw = Math.max(maxStepYaw, Math.abs(cam.camYaw - prev));
    }

    // Camera should blend smoothly between velocity heading (0.10) and car nose (0.45)
    expect(cam.camYaw).toBeGreaterThan(0.18);
    expect(cam.camYaw).toBeLessThan(0.43);
    expect(maxStepYaw).toBeLessThan(0.06);
  });

  it('produces exact zero shake when disabled and bounded shake when enabled', () => {
    const dt = 1 / 60;
    const camNoShake = createInitialChaseCameraState();
    const camWithShake = createInitialChaseCameraState();
    const shakeTuning: CameraTuning = { ...DEFAULT_TUNING, cameraShakeEnabled: true };

    const yValuesNoShake: number[] = [];
    const yDiffWithShake: number[] = [];

    for (let i = 0; i <= 90; i++) {
      const t = i * dt;
      // Keep vehicle at spawn flat section with 54 m/s velocity + boost to isolate shake strictly
      const veh = makeStraightVehicle(0, 54, { boostTimer: 1.0 });
      stepChaseCamera(camNoShake, veh, track, DEFAULT_TUNING, dt, t);
      stepChaseCamera(camWithShake, veh, track, shakeTuning, dt, t);
      if (i >= 30) {
        yValuesNoShake.push(camNoShake.posY);
        yDiffWithShake.push(camWithShake.posY - camNoShake.posY);
      }
    }

    // Without shake, height is completely constant once settled
    const spreadNoShake = Math.max(...yValuesNoShake) - Math.min(...yValuesNoShake);
    expect(spreadNoShake).toBeLessThan(1e-4);

    // With shake enabled, subtle bounded oscillation is present
    const spreadWithShake = Math.max(...yDiffWithShake) - Math.min(...yDiffWithShake);
    expect(spreadWithShake).toBeGreaterThan(0.01);
    expect(spreadWithShake).toBeLessThan(0.1);

    // Reduced motion overrides shake to exact zero
    const camReduced = createInitialChaseCameraState();
    const reducedY: number[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i * dt;
      const veh = makeStraightVehicle(0, 54, { boostTimer: 1.0 });
      stepChaseCamera(
        camReduced,
        veh,
        track,
        { ...shakeTuning, reducedMotion: true },
        dt,
        t,
      );
      if (i >= 20) reducedY.push(camReduced.posY);
    }
    expect(Math.max(...reducedY) - Math.min(...reducedY)).toBeLessThan(1e-4);
    expect(camReduced.smoothFov).toBeCloseTo(68, 2);
  });

  it('respects configurable distance, height, stiffness, and damping parameters', () => {
    const dt = 1 / 60;
    const camNear = createInitialChaseCameraState();
    const camFar = createInitialChaseCameraState();
    const veh = makeStraightVehicle(0, 40);

    stepChaseCamera(
      camNear,
      veh,
      track,
      { ...DEFAULT_TUNING, chaseDistance: 0.85, chaseHeight: 0.85 },
      dt,
      0,
    );
    stepChaseCamera(
      camFar,
      veh,
      track,
      { ...DEFAULT_TUNING, chaseDistance: 1.3, chaseHeight: 1.3 },
      dt,
      0,
    );

    const distNear = Math.hypot(camNear.posX - veh.x, camNear.posZ - veh.z);
    const distFar = Math.hypot(camFar.posX - veh.x, camFar.posZ - veh.z);
    expect(distFar).toBeGreaterThan(distNear + 2.0);
    expect(camFar.posY).toBeGreaterThan(camNear.posY + 0.8);

    // Higher stiffness converges faster on a turn
    const camSoft = createInitialChaseCameraState();
    const camStiff = createInitialChaseCameraState();
    const initVeh = { ...veh, yaw: 0, vx: 0, vz: 30 };
    const turnVeh = { ...veh, yaw: 0.8, vx: Math.sin(0.8) * 30, vz: Math.cos(0.8) * 30 };
    stepChaseCamera(camSoft, initVeh, track, { ...DEFAULT_TUNING, chaseStiffness: 0.6 }, dt, 0);
    stepChaseCamera(camStiff, initVeh, track, { ...DEFAULT_TUNING, chaseStiffness: 1.6 }, dt, 0);
    for (let i = 1; i <= 15; i++) {
      stepChaseCamera(
        camSoft,
        turnVeh,
        track,
        { ...DEFAULT_TUNING, chaseStiffness: 0.6 },
        dt,
        i * dt,
      );
      stepChaseCamera(
        camStiff,
        turnVeh,
        track,
        { ...DEFAULT_TUNING, chaseStiffness: 1.6 },
        dt,
        i * dt,
      );
    }
    expect(camStiff.camYaw).toBeGreaterThan(camSoft.camYaw + 0.15);
  });

  it('smooths FOV transitions monotonically during acceleration and braking', () => {
    const dt = 1 / 60;
    const cam = createInitialChaseCameraState();
    let prevFov = 0;

    for (let i = 0; i <= 120; i++) {
      const speed = Math.min(54, i * 0.5);
      const veh = makeStraightVehicle(i * dt, speed, { weightTransfer: 0.4 });
      stepChaseCamera(cam, veh, track, DEFAULT_TUNING, dt, i * dt);
      if (i > 0) {
        expect(cam.smoothFov).toBeGreaterThanOrEqual(prevFov - 1e-4);
        expect(cam.smoothFov - prevFov).toBeLessThan(0.4);
      }
      prevFov = cam.smoothFov;
    }
    expect(cam.smoothFov).toBeGreaterThan(74);

    // Braking smoothly reduces FOV & weight-transfer pull without snapping
    for (let i = 1; i <= 60; i++) {
      const speed = Math.max(10, 54 - i * 0.8);
      const veh = makeStraightVehicle((120 + i) * dt, speed, { weightTransfer: -0.8 });
      const beforeFov = cam.smoothFov;
      stepChaseCamera(cam, veh, track, DEFAULT_TUNING, dt, (120 + i) * dt);
      expect(Math.abs(cam.smoothFov - beforeFov)).toBeLessThan(0.5);
    }
  });

  it('snaps cleanly on respawn teleports (>6m) without snapping on small multiplayer corrections', () => {
    const dt = 1 / 60;
    const cam = createInitialChaseCameraState();
    const base = makeStraightVehicle(0, 35);
    stepChaseCamera(cam, base, track, DEFAULT_TUNING, dt, 0);

    // Small reconciliation shift (1.2m) preserves smooth yaw state without resetting
    const shifted = { ...base, x: base.x + 1.2, yaw: base.yaw + 0.4 };
    stepChaseCamera(cam, shifted, track, DEFAULT_TUNING, dt, dt);
    expect(Math.abs(cam.camYaw - base.yaw)).toBeLessThan(0.1);

    // Large respawn teleport (> 6m) snaps directly to new orientation
    const teleported = { ...base, x: base.x + 25, z: base.z + 25, yaw: base.yaw + 1.4 };
    stepChaseCamera(cam, teleported, track, DEFAULT_TUNING, dt, 2 * dt);
    expect(Math.abs(cam.camYaw - teleported.yaw)).toBeLessThan(0.01);
  });

  it('tracks 3D uphill, downhill, and crest transitions smoothly without clipping road surface', () => {
    const downhill = getTrack('kuroyama-peak-downhill');
    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;
      const cam = createInitialChaseCameraState();
      let prevPosY = 0;

      // Drive continuously down 350m of sloped switchbacks at ~42 m/s
      const startIdx = downhill.startSampleIndex + 10;
      const totalFrames = Math.round(3.0 * fps);
      for (let i = 0; i <= totalFrames; i++) {
        const t = i * dt;
        const idx = Math.min(
          downhill.samples.length - 1,
          startIdx + Math.floor((t * 42) / downhill.sampleSpacing),
        );
        const smp = downhill.samples[idx];
        const yaw = Math.atan2(smp.htx, smp.htz);
        stepChaseCamera(
          cam,
          {
            x: smp.x,
            y: smp.y,
            z: smp.z,
            yaw,
            pitch: smp.pitch,
            roll: 0,
            vx: smp.htx * 42,
            vy: smp.ty * 42,
            vz: smp.htz * 42,
            yawRate: 0,
            slipAngle: 0,
            weightTransfer: -0.2,
            boostTimer: 0,
            trackIndex: idx,
          },
          downhill,
          DEFAULT_TUNING,
          dt,
          t,
        );

        const roadAtCam = sampleTrackSurface(downhill, cam.posX, cam.posZ, idx, smp.y);
        // Camera must NEVER clip beneath the 3D sloped asphalt
        expect(cam.posY).toBeGreaterThanOrEqual(roadAtCam.y + 1.1);
        expect(Number.isFinite(cam.posY)).toBe(true);
        expect(Number.isFinite(cam.lookY)).toBe(true);
        if (i > 1) {
          // Vertical tracking remains smooth (no snaps)
          expect(Math.abs(cam.posY - prevPosY)).toBeLessThan(0.6);
        }
        prevPosY = cam.posY;
      }
      // Camera descended cleanly along with the car
      expect(cam.posY).toBeLessThan(downhill.samples[startIdx].y);
    }
  });
});
