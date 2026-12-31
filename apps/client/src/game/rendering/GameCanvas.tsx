import { lazy, Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { PerspectiveCamera, Vector3, type Group } from 'three';
import {
  CAR_RADIUS,
  computeTunnelFactor,
  sampleTrackSurface,
  type TimeOfDay,
  type WeatherType,
} from '@turbo-rush/shared';
import type { GameController, RenderCarState } from '../systems/GameController';
import type { ReplayCameraMode } from '../replay/replayTypes';
import { soundEngine } from '../systems/audio';
import { isTestHooksEnabled } from '../systems/input';
import { useRaceStore } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { TrackMesh } from '../tracks/TrackMesh';
import { TunnelStructures } from '../tracks/TunnelStructures';
import { Barriers } from '../tracks/Barriers';
import { Gates } from '../tracks/Gates';
import { BoostPads } from '../tracks/BoostPads';
import { GutterChannels } from '../tracks/GutterChannels';
import { RoadsideDetails } from '../tracks/RoadsideDetails';
import { Forest } from '../tracks/Forest';
import { CarVisual } from '../vehicles/CarModel';
import { CockpitInterior } from '../vehicles/CockpitInterior';
import { useCameraUpdater, type PhotoModeConfig } from '../cameras/CameraRig';
import type { VisualVehicleTransform } from '../cameras/chaseCameraSolver';
import { Effects } from './Effects';
import { PBR_ATMOSPHERE, SceneEnvironment } from './SceneEnvironment';
import { SpeedLines } from './SpeedLines';
import { TireSmoke } from './TireSmoke';
import { SkidMarks } from './SkidMarks';
import { PhysicsVectors } from './PhysicsVectors';
import { ContactSparks } from './ContactSparks';
import { WeatherSystem } from './WeatherSystem';
const LazyRapierProps = lazy(() =>
  import('../physics/RapierProps').then((m) => ({ default: m.RapierProps })),
);

function CarsAndCameraLayer({
  controller,
  timeOfDay,
  weather,
  followCarId,
  cinematicCamera,
  photoConfig,
  audioFrozen = false,
}: {
  controller: GameController;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  followCarId?: string | null;
  cinematicCamera?: ReplayCameraMode | null;
  photoConfig?: PhotoModeConfig | null;
  audioFrozen?: boolean;
}) {
  const carRefs = useRef<Map<string, Group>>(new Map());
  const exteriorRefs = useRef<Map<string, Group>>(new Map());
  const smoothOrientRefs = useRef<
    Map<string, { pitch: number; roll: number; x: number; y: number; z: number }>
  >(new Map());
  const localVisualRef = useRef<VisualVehicleTransform | null>(null);
  const prevAudioCamPosRef = useRef<Vector3 | null>(null);
  const prevHeroVelRef = useRef<{ vx: number; vz: number } | null>(null);
  const audioAccumRef = useRef(0);
  const camFwdVec = useMemo(() => new Vector3(), []);
  const cars = controller.getRenderCars();
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const renderStyle = useSettingsStore((s) => s.renderStyle);
  const toonOutlines = useSettingsStore((s) => s.toonOutlines);
  const headlightQuality = useSettingsStore((s) => s.headlightQuality);
  const cameraMode = useSettingsStore((s) => s.cameraMode);
  const cameraUpdater = useCameraUpdater(controller);

  const followedCar =
    (followCarId ? cars.find((c) => c.id === followCarId) : undefined) ??
    controller.getLocalRenderCar() ??
    cars[0];
  const cockpitEnabled =
    cameraMode === 'cockpit' && !cinematicCamera && !photoConfig?.active;

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.1);

    // 1. Advance sub-tick visual interpolation & smooth reconciliation decay
    controller.updateRender(dt);

    // 2. Apply interpolated 3D visual root transforms + smooth surface pitch/roll alignment FIRST
    const orientAlpha = 1 - Math.exp(-dt * 14);
    const liveCars = controller.getRenderCars();
    const targetId =
      followCarId ??
      controller.getLocalRenderCar()?.id ??
      liveCars[0]?.id ??
      null;

    let targetTransform: VisualVehicleTransform | null = null;
    for (const c of liveCars) {
      const grp = carRefs.current.get(c.id);
      let orient = smoothOrientRefs.current.get(c.id);
      const jumped =
        !orient ||
        Math.hypot(c.state.x - orient.x, c.state.y - orient.y, c.state.z - orient.z) > 6.0;
      if (jumped || !orient) {
        orient = {
          pitch: c.state.pitch,
          roll: c.state.roll,
          x: c.state.x,
          y: c.state.y,
          z: c.state.z,
        };
        smoothOrientRefs.current.set(c.id, orient);
      } else {
        orient.pitch += (c.state.pitch - orient.pitch) * orientAlpha;
        orient.roll += (c.state.roll - orient.roll) * orientAlpha;
        orient.x = c.state.x;
        orient.y = c.state.y;
        orient.z = c.state.z;
      }

      if (grp) {
        grp.position.set(c.state.x, c.state.y, c.state.z);
        grp.rotation.order = 'YXZ';
        grp.rotation.set(-orient.pitch, c.state.yaw, -orient.roll);
      }
      const extGrp = exteriorRefs.current.get(c.id);
      if (extGrp) {
        const hideExterior =
          cockpitEnabled &&
          c.id === targetId &&
          (controller.getCountdownProgress?.() ?? null) === null;
        extGrp.visible = !hideExterior;
      }
      if (c.id === targetId) {
        targetTransform = {
          x: grp ? grp.position.x : c.state.x,
          y: grp ? grp.position.y : c.state.y,
          z: grp ? grp.position.z : c.state.z,
          yaw: grp ? grp.rotation.y : c.state.yaw,
          pitch: orient.pitch,
          roll: orient.roll,
          vx: c.state.vx,
          vy: c.state.vy,
          vz: c.state.vz,
          yawRate: c.state.yawRate,
          slipAngle: c.state.slipAngle,
          weightTransfer: c.state.weightTransfer,
          boostTimer: c.state.boostTimer,
          trackIndex: c.state.trackIndex,
        };
      }
    }
    localVisualRef.current = targetTransform;

    // 3. Update active camera strictly AFTER visual vehicle transforms are committed
    cameraUpdater.update(clock.elapsedTime, delta, localVisualRef.current, {
      cinematicCamera,
      photoConfig,
    });

    // 4. Adaptive audio telemetry (~25 Hz throttled; Web Audio setTargetAtTime interpolates smoothly at 48 kHz)
    audioAccumRef.current += dt;
    const heroCar = liveCars.find((c) => c.id === targetId);
    if (heroCar && targetTransform && audioAccumRef.current >= 0.04) {
      const audioDt = audioAccumRef.current;
      audioAccumRef.current = 0;
      const frozenAudio = audioFrozen || Boolean(photoConfig?.active) || useRaceStore.getState().paused;
      const st = heroCar.state;
      const fx = Math.sin(st.yaw);
      const fz = Math.cos(st.yaw);
      const rx = -fz;
      const rz = fx;
      const forwardSpeedMs = st.vx * fx + st.vz * fz;
      const lateralSpeedMs = st.vx * rx + st.vz * rz;
      const speedMs = Math.hypot(st.vx, st.vz);
      const surf = sampleTrackSurface(controller.track, st.x, st.z, st.trackIndex, st.y);
      const edgeRatio = Math.abs(surf.lateral) / Math.max(1, surf.halfWidth);
      const tunnelFactor = computeTunnelFactor(controller.track, surf.index);
      const boosting = st.boostTimer > 0 || st.nitroCooldown > 0.6;

      // Trigger collision audio directly from authoritative barrier & car-contact physics telemetry
      // (ensures valid gutter riding NEVER triggers false guardrail clangs, and scrapes scale cleanly!)
      const prevV = prevHeroVelRef.current;
      if (prevV && !frozenAudio && audioDt > 0.002) {
        const dvx = st.vx - prevV.vx;
        const dvz = st.vz - prevV.vz;
        const impulse = Math.hypot(dvx, dvz);

        if (st.barrierContactSide !== 0 && speedMs > 3.5) {
          const isConcreteWall = tunnelFactor > 0.35 || st.barrierContactSide > 0;
          const surface = isConcreteWall ? 'concrete' : 'guardrail';
          const sev = Math.max(
            st.lastBarrierImpactSeverity ?? 0,
            Math.min(0.45, (st.barrierNormalVel ?? 0) / 14),
          );
          soundEngine.triggerCollision({
            surface,
            severity: Math.max(0.08, sev),
            scraping: true,
            scrapeSpeedMs: Math.max(st.barrierTangentVel ?? 0, speedMs),
          });
        } else if (impulse > 2.8) {
          // Check proximity to any rival car for vehicle-to-vehicle impact
          let hitCar = false;
          for (const other of liveCars) {
            if (other.id === heroCar.id) continue;
            const d = Math.hypot(other.state.x - st.x, other.state.z - st.z);
            if (d < CAR_RADIUS * 2.55) {
              hitCar = true;
              break;
            }
          }
          if (hitCar) {
            soundEngine.triggerCollision({
              surface: 'car',
              severity: Math.min(1, impulse / 15),
            });
          }
        }
      }
      prevHeroVelRef.current = { vx: st.vx, vz: st.vz };

      // Camera 3D AudioListener coordinates & velocity for Doppler/spatialization
      camera.getWorldDirection(camFwdVec);
      const prevCam = prevAudioCamPosRef.current;
      const camVelX = prevCam && audioDt > 0.002 ? (camera.position.x - prevCam.x) / audioDt : st.vx;
      const camVelY = prevCam && audioDt > 0.002 ? (camera.position.y - prevCam.y) / audioDt : st.vy;
      const camVelZ = prevCam && audioDt > 0.002 ? (camera.position.z - prevCam.z) / audioDt : st.vz;
      if (!prevAudioCamPosRef.current) {
        prevAudioCamPosRef.current = camera.position.clone();
      } else {
        prevAudioCamPosRef.current.copy(camera.position);
      }
      const distToHeroM = Math.hypot(
        camera.position.x - targetTransform.x,
        camera.position.y - (targetTransform.y ?? st.y),
        camera.position.z - targetTransform.z,
      );

      const audioCamMode = cinematicCamera
        ? controller.isSpectating
          ? 'spectator'
          : 'replay'
        : useSettingsStore.getState().cameraMode;

      const opponents = [];
      for (const c of liveCars) {
        if (c.id === heroCar.id) continue;
        opponents.push({
          id: c.id,
          vehicleId: c.vehicleId,
          x: c.state.x,
          y: c.state.y,
          z: c.state.z,
          vx: c.state.vx,
          vy: c.state.vy,
          vz: c.state.vz,
          rpm: c.state.rpm,
          speedMs: Math.hypot(c.state.vx, c.state.vz),
          drifting: c.state.drifting,
          disconnected: c.disconnected,
        });
      }

      soundEngine.updateRaceFrame(
        {
          vehicleId: heroCar.vehicleId,
          x: st.x,
          y: st.y,
          z: st.z,
          vx: st.vx,
          vy: st.vy,
          vz: st.vz,
          speedMs,
          forwardSpeedMs,
          lateralSpeedMs,
          rpm: st.rpm,
          gear: st.gear,
          throttle: st.braking ? 0 : Math.max(0, Math.min(1, st.weightTransfer * 0.9 + (boosting ? 1 : 0.25))),
          braking: st.braking,
          reversing: st.reversing,
          handbrake: st.handbrakeActive,
          boosting,
          slipAngle: st.slipAngle,
          drifting: st.drifting,
          driftFactor: st.driftFactor,
          rearGrip: st.rearGrip,
          inGutter: st.inGutter,
          gutterFactor: st.gutterFactor,
          edgeRatio,
          tunnelFactor,
          weather,
          frozen: frozenAudio,
        },
        opponents,
        {
          mode: audioCamMode,
          cinematicSubMode: cinematicCamera ?? null,
          posX: camera.position.x,
          posY: camera.position.y,
          posZ: camera.position.z,
          fwdX: camFwdVec.x,
          fwdY: camFwdVec.y,
          fwdZ: camFwdVec.z,
          upX: camera.up.x,
          upY: camera.up.y,
          upZ: camera.up.z,
          velX: camVelX,
          velY: camVelY,
          velZ: camVelZ,
          distToHeroM,
        },
        audioDt,
      );
    }

    // Dev/test-only per-frame driving camera telemetry (excludes pre-race intro cuts)
    const inIntro = (controller.getCountdownProgress?.() ?? null) !== null;
    if (isTestHooksEnabled() && targetTransform && window.__TURBO_RUSH__ && !inIntro) {
      const dist = Math.hypot(
        camera.position.x - targetTransform.x,
        camera.position.z - targetTransform.z,
      );
      const fov = camera instanceof PerspectiveCamera ? camera.fov : 68;
      const samples = (window.__TURBO_RUSH__.cameraSamples ??= []);
      samples.push({
        dt: delta,
        speed: Math.hypot(targetTransform.vx, targetTransform.vz),
        dist,
        fov,
        camY: camera.position.y,
      });
      if (samples.length > 240) {
        samples.shift();
      }
    }
  });

  return (
    <group>
      {cars.map((car: RenderCarState) => {
        const isHeroCar = car.id === followedCar?.id;
        return (
          <group
            key={car.id}
            ref={(el) => {
              if (el) carRefs.current.set(car.id, el);
              else carRefs.current.delete(car.id);
            }}
          >
            <group
              ref={(el) => {
                if (el) exteriorRefs.current.set(car.id, el);
                else exteriorRefs.current.delete(car.id);
              }}
            >
              <CarVisual
                vehicleId={car.vehicleId}
                color={car.color}
                vinyl={car.vinyl}
                wheelStyle={car.wheelStyle}
                spoilerStyle={car.spoilerStyle}
                headlightTint={car.headlightTint}
                customization={car.customization}
                nickname={car.nickname}
                showTag={!isHeroCar && preset !== 'low' && !photoConfig?.active}
                isLocal={isHeroCar}
                timeOfDay={timeOfDay}
                outlinesEnabled={toonOutlines}
                renderStyle={renderStyle}
                headlightQuality={headlightQuality}
                useLod={preset === 'low' && !isHeroCar}
                hideForCockpit={false}
                getLiveState={() => {
                  const live = controller.getRenderCars().find((r) => r.id === car.id);
                  return live
                    ? {
                        state: live.state,
                        steerAngle: live.steerAngle,
                        wheelSpin: live.wheelSpin,
                      }
                    : null;
                }}
              />
            </group>
            <CockpitInterior
              controller={controller}
              vehicleId={car.vehicleId}
              color={car.color}
              customization={car.customization}
              cockpitEnabled={cockpitEnabled}
              isLocalCar={isHeroCar}
            />
          </group>
        );
      })}
    </group>
  );
}

export function GameCanvas({
  controller,
  timeOfDay = 'midnight',
  weather,
  followCarId,
  cinematicCamera,
  photoConfig,
  onPerfSample,
}: {
  controller: GameController;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  followCarId?: string | null;
  cinematicCamera?: ReplayCameraMode | null;
  photoConfig?: PhotoModeConfig | null;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}) {
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
  const fogEnabled = useSettingsStore((s) => s.fogEnabled);
  const particlesEnabled = useSettingsStore((s) => s.particlesEnabled);
  const vegetationDensity = useSettingsStore((s) => s.vegetationDensity);

  const effectiveTime: TimeOfDay =
    photoConfig?.active && photoConfig.timeOfDayOverride
      ? photoConfig.timeOfDayOverride
      : timeOfDay;
  const effectiveWeather: WeatherType = weather ?? controller.weather ?? 'clear';
  const showVfx = photoConfig?.active ? photoConfig.showVfx : true;
  const isCinematicDofContext = Boolean(cinematicCamera || photoConfig?.active);

  const skyAnchor = useMemo(() => {
    const samples = controller.track.samples;
    let sumX = 0;
    let sumZ = 0;
    let maxY = 0;
    for (const smp of samples) {
      sumX += smp.x;
      sumZ += smp.z;
      if (smp.y > maxY) maxY = smp.y;
    }
    const n = Math.max(1, samples.length);
    return { cx: sumX / n, cz: sumZ / n, maxY };
  }, [controller.track]);

  const atmo = PBR_ATMOSPHERE[effectiveTime] ?? PBR_ATMOSPHERE.midnight;

  // Weather-adjusted atmospheric fog visibility (realistic layered mountain mist)
  let fogNear = atmo.fogNear;
  let fogFar = atmo.fogFar;
  let fogColor = atmo.fogColor;
  let skyColor = atmo.sky;
  if (effectiveWeather === 'fog') {
    fogNear = 20;
    fogFar = 175;
    fogColor =
      effectiveTime === 'daylight'
        ? '#B7C8D4'
        : effectiveTime === 'overcast'
          ? '#8B98A2'
          : '#263447';
    skyColor = fogColor;
  } else if (effectiveWeather === 'heavy-rain') {
    fogNear = 46;
    fogFar = 320;
    fogColor =
      effectiveTime === 'daylight'
        ? '#647686'
        : effectiveTime === 'overcast'
          ? '#4F5C66'
          : '#101A2B';
  } else if (effectiveWeather === 'light-rain') {
    fogNear = 80;
    fogFar = 470;
  } else if (effectiveWeather === 'snow') {
    fogNear = 56;
    fogFar = 370;
    fogColor =
      effectiveTime === 'daylight' || effectiveTime === 'overcast' ? '#A4B4C2' : '#1D293E';
  }

  const dpr: [number, number] =
    preset === 'low'
      ? [1, 1]
      : preset === 'medium'
        ? [1, 1.35]
        : preset === 'high'
          ? [1, 1.75]
          : [1, 2];

  return (
    <Canvas
      tabIndex={0}
      shadows={shadowsEnabled}
      dpr={dpr}
      gl={{
        antialias: preset !== 'low',
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      }}
      camera={{ fov: 68, near: 0.15, far: 2600, position: [0, 5, -12] }}
      className="h-full w-full outline-none"
    >
      <color attach="background" args={[skyColor]} />
      {(fogEnabled || effectiveWeather === 'fog') && (
        <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      )}

      {/* Physically Based Lighting, HDR PMREM Reflections & Tracking Shadow Frustum */}
      <SceneEnvironment
        mode={effectiveTime}
        weather={effectiveWeather}
        controller={controller}
        followCarId={followCarId}
        exposureOverride={photoConfig?.active ? photoConfig.exposure : null}
      />

      {atmo.showStars && effectiveWeather === 'clear' && (
        <group position={[skyAnchor.cx, skyAnchor.maxY + 80, skyAnchor.cz]}>
          <Stars
            radius={1150}
            depth={180}
            count={preset === 'low' ? 600 : 1800}
            factor={4.2}
            fade
          />
        </group>
      )}

      {atmo.showMoon && effectiveWeather !== 'fog' && effectiveWeather !== 'heavy-rain' && (
        <mesh position={[skyAnchor.cx + 420, skyAnchor.maxY + 340, skyAnchor.cz - 780]}>
          <sphereGeometry args={[34, 24, 24]} />
          <meshBasicMaterial color="#F8F3E4" toneMapped={false} />
        </mesh>
      )}

      {atmo.showSun && effectiveWeather !== 'fog' && effectiveWeather !== 'heavy-rain' && (
        <mesh
          position={[
            skyAnchor.cx + (effectiveTime === 'twilight' ? 540 : 420),
            skyAnchor.maxY + (effectiveTime === 'twilight' ? 140 : 460),
            skyAnchor.cz - 760,
          ]}
        >
          <sphereGeometry args={[42, 24, 24]} />
          <meshBasicMaterial
            color={effectiveTime === 'twilight' ? '#FFB56B' : '#FFF7DC'}
            toneMapped={false}
          />
        </mesh>
      )}

      <TrackMesh track={controller.track} timeOfDay={effectiveTime} weather={effectiveWeather} />
      <TunnelStructures track={controller.track} />
      <GutterChannels track={controller.track} />
      <Barriers track={controller.track} />
      <Gates
        track={controller.track}
        getNextCheckpoint={() => controller.getLocalRenderCar()?.progress.nextCheckpoint ?? 0}
      />
      <BoostPads track={controller.track} />
      <RoadsideDetails track={controller.track} timeOfDay={effectiveTime} />
      <Forest
        track={controller.track}
        preset={preset}
        timeOfDay={effectiveTime}
        densityMultiplier={vegetationDensity}
      />
      {preset !== 'low' && (
        <Suspense fallback={null}>
          <LazyRapierProps controller={controller} />
        </Suspense>
      )}
      <CarsAndCameraLayer
        controller={controller}
        timeOfDay={effectiveTime}
        weather={effectiveWeather}
        followCarId={followCarId}
        cinematicCamera={cinematicCamera}
        photoConfig={photoConfig}
      />
      <PhysicsVectors controller={controller} />
      <SkidMarks controller={controller} enabled={particlesEnabled && showVfx} />
      <ContactSparks controller={controller} enabled={particlesEnabled && showVfx} />
      <TireSmoke
        controller={controller}
        preset={preset}
        weather={effectiveWeather}
        enabled={particlesEnabled && showVfx}
      />
      {showVfx && <WeatherSystem weather={effectiveWeather} preset={preset} />}
      {showVfx && <SpeedLines controller={controller} />}
      <Effects
        controller={controller}
        enableDof={isCinematicDofContext}
        onPerfSample={onPerfSample}
      />
    </Canvas>
  );
}
