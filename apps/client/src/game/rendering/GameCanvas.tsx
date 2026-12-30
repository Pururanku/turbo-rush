import { lazy, Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { PerspectiveCamera, type Group } from 'three';
import type { TimeOfDay, WeatherType } from '@turbo-rush/shared';
import type { GameController, RenderCarState } from '../systems/GameController';
import type { ReplayCameraMode } from '../replay/replayTypes';
import { isTestHooksEnabled } from '../systems/input';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { TrackMesh } from '../tracks/TrackMesh';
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
import { WeatherSystem } from './WeatherSystem';
const LazyRapierProps = lazy(() =>
  import('../physics/RapierProps').then((m) => ({ default: m.RapierProps })),
);

function CarsAndCameraLayer({
  controller,
  timeOfDay,
  followCarId,
  cinematicCamera,
  photoConfig,
}: {
  controller: GameController;
  timeOfDay: TimeOfDay;
  followCarId?: string | null;
  cinematicCamera?: ReplayCameraMode | null;
  photoConfig?: PhotoModeConfig | null;
}) {
  const carRefs = useRef<Map<string, Group>>(new Map());
  const exteriorRefs = useRef<Map<string, Group>>(new Map());
  const smoothOrientRefs = useRef<
    Map<string, { pitch: number; roll: number; x: number; y: number; z: number }>
  >(new Map());
  const localVisualRef = useRef<VisualVehicleTransform | null>(null);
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
        followCarId={followCarId}
        cinematicCamera={cinematicCamera}
        photoConfig={photoConfig}
      />
      <PhysicsVectors controller={controller} />
      <SkidMarks controller={controller} enabled={particlesEnabled && showVfx} />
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
