import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { PerspectiveCamera, type Group } from 'three';
import type { TimeOfDay } from '@turbo-rush/shared';
import type { GameController, RenderCarState } from '../systems/GameController';
import { isTestHooksEnabled } from '../systems/input';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { TrackMesh } from '../tracks/TrackMesh';
import { Barriers } from '../tracks/Barriers';
import { Gates } from '../tracks/Gates';
import { BoostPads } from '../tracks/BoostPads';
import { RoadsideDetails } from '../tracks/RoadsideDetails';
import { Forest } from '../tracks/Forest';
import { CarVisual } from '../vehicles/CarModel';
import { useCameraUpdater } from '../cameras/CameraRig';
import type { VisualVehicleTransform } from '../cameras/chaseCameraSolver';
import { Effects } from './Effects';
import { SpeedLines } from './SpeedLines';
import { TireSmoke } from './TireSmoke';
import { SkidMarks } from './SkidMarks';
import { PhysicsVectors } from './PhysicsVectors';
import { RapierProps } from '../physics/RapierProps';

const ATMOSPHERE: Record<
  TimeOfDay,
  {
    sky: string;
    fogColor: string;
    fogNear: number;
    fogFar: number;
    hemiSky: string;
    hemiGround: string;
    hemiInt: number;
    dirColor: string;
    dirInt: number;
    ambInt: number;
    showStars: boolean;
    showMoon: boolean;
  }
> = {
  midnight: {
    sky: '#111A2E',
    fogColor: '#131D33',
    fogNear: 95,
    fogFar: 460,
    hemiSky: '#7C9AC7',
    hemiGround: '#1D2926',
    hemiInt: 1.05,
    dirColor: '#CFE2FF',
    dirInt: 1.25,
    ambInt: 0.45,
    showStars: true,
    showMoon: true,
  },
  twilight: {
    sky: '#2B213A',
    fogColor: '#3A2940',
    fogNear: 100,
    fogFar: 480,
    hemiSky: '#F0A875',
    hemiGround: '#242936',
    hemiInt: 1.15,
    dirColor: '#FFD6A5',
    dirInt: 1.45,
    ambInt: 0.48,
    showStars: true,
    showMoon: false,
  },
  overcast: {
    sky: '#5C6970',
    fogColor: '#66747A',
    fogNear: 80,
    fogFar: 410,
    hemiSky: '#DCE6EB',
    hemiGround: '#32423A',
    hemiInt: 1.35,
    dirColor: '#F3F6F8',
    dirInt: 1.15,
    ambInt: 0.65,
    showStars: false,
    showMoon: false,
  },
};

function CarsAndCameraLayer({
  controller,
  timeOfDay,
}: {
  controller: GameController;
  timeOfDay: TimeOfDay;
}) {
  const carRefs = useRef<Map<string, Group>>(new Map());
  const localVisualRef = useRef<VisualVehicleTransform | null>(null);
  const cars = controller.getRenderCars();
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const toonOutlines = useSettingsStore((s) => s.toonOutlines);
  const headlightQuality = useSettingsStore((s) => s.headlightQuality);
  const cameraUpdater = useCameraUpdater(controller);

  useFrame(({ clock, camera }, delta) => {
    // 1. Advance sub-tick visual interpolation & smooth reconciliation decay
    controller.updateRender(Math.min(delta, 0.1));

    // 2. Apply interpolated visual root transforms to all vehicles FIRST
    let localTransform: VisualVehicleTransform | null = null;
    for (const c of controller.getRenderCars()) {
      const grp = carRefs.current.get(c.id);
      if (grp) {
        grp.position.set(c.state.x, 0, c.state.z);
        grp.rotation.y = c.state.yaw;
      }
      if (c.isLocal) {
        localTransform = {
          x: grp ? grp.position.x : c.state.x,
          z: grp ? grp.position.z : c.state.z,
          yaw: grp ? grp.rotation.y : c.state.yaw,
          vx: c.state.vx,
          vz: c.state.vz,
          yawRate: c.state.yawRate,
          slipAngle: c.state.slipAngle,
          weightTransfer: c.state.weightTransfer,
          boostTimer: c.state.boostTimer,
          trackIndex: c.state.trackIndex,
        };
      }
    }
    localVisualRef.current = localTransform;

    // 3. Update chase camera strictly AFTER visual vehicle transforms are committed
    cameraUpdater.update(clock.elapsedTime, delta, localVisualRef.current);

    // Dev/test-only per-frame camera telemetry for automated smoothness verification
    if (isTestHooksEnabled() && localTransform && window.__TURBO_RUSH__) {
      const dist = Math.hypot(
        camera.position.x - localTransform.x,
        camera.position.z - localTransform.z,
      );
      const fov = camera instanceof PerspectiveCamera ? camera.fov : 68;
      const samples = (window.__TURBO_RUSH__.cameraSamples ??= []);
      samples.push({
        dt: delta,
        speed: Math.hypot(localTransform.vx, localTransform.vz),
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
      {cars.map((car: RenderCarState) => (
        <group
          key={car.id}
          ref={(el) => {
            if (el) carRefs.current.set(car.id, el);
            else carRefs.current.delete(car.id);
          }}
        >
          <CarVisual
            vehicleId={car.vehicleId}
            color={car.color}
            vinyl={car.vinyl}
            nickname={car.nickname}
            showTag={!car.isLocal && preset !== 'low'}
            isLocal={car.isLocal}
            timeOfDay={timeOfDay}
            outlinesEnabled={toonOutlines}
            headlightQuality={headlightQuality}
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
      ))}
    </group>
  );
}

export function GameCanvas({
  controller,
  timeOfDay = 'midnight',
  onPerfSample,
}: {
  controller: GameController;
  timeOfDay?: TimeOfDay;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}) {
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
  const fogEnabled = useSettingsStore((s) => s.fogEnabled);
  const particlesEnabled = useSettingsStore((s) => s.particlesEnabled);
  const vegetationDensity = useSettingsStore((s) => s.vegetationDensity);

  const atmo = ATMOSPHERE[timeOfDay];
  const dpr: [number, number] =
    preset === 'low' ? [1, 1] : preset === 'medium' ? [1, 1.35] : preset === 'high' ? [1, 1.75] : [1, 2];

  return (
    <Canvas
      tabIndex={0}
      shadows={shadowsEnabled}
      dpr={dpr}
      gl={{
        antialias: preset !== 'low',
        powerPreference: 'high-performance',
      }}
      camera={{ fov: 68, near: 0.4, far: 1400, position: [0, 5, -12] }}
      className="h-full w-full outline-none"
    >
      <color attach="background" args={[atmo.sky]} />
      {fogEnabled && <fog attach="fog" args={[atmo.fogColor, atmo.fogNear, atmo.fogFar]} />}

      <hemisphereLight args={[atmo.hemiSky, atmo.hemiGround, atmo.hemiInt]} />
      <directionalLight
        position={[140, 190, 90]}
        intensity={atmo.dirInt}
        color={atmo.dirColor}
        castShadow={shadowsEnabled}
      />
      <ambientLight intensity={atmo.ambInt} />

      {atmo.showStars && (
        <Stars
          radius={440}
          depth={90}
          count={preset === 'low' ? 500 : 1400}
          factor={2.6}
          fade
        />
      )}

      {/* Full moon hanging over Kuroyama Pass at midnight */}
      {atmo.showMoon && (
        <mesh position={[280, 195, -460]}>
          <sphereGeometry args={[22, 18, 18]} />
          <meshBasicMaterial color="#F7F1DF" toneMapped={false} />
        </mesh>
      )}

      <TrackMesh track={controller.track} timeOfDay={timeOfDay} />
      <Barriers track={controller.track} />
      <Gates
        track={controller.track}
        getNextCheckpoint={() => controller.getLocalRenderCar()?.progress.nextCheckpoint ?? 0}
      />
      <BoostPads track={controller.track} />
      <RoadsideDetails track={controller.track} timeOfDay={timeOfDay} />
      <Forest
        track={controller.track}
        preset={preset}
        timeOfDay={timeOfDay}
        densityMultiplier={vegetationDensity}
      />
      {preset !== 'low' && <RapierProps controller={controller} />}
      <CarsAndCameraLayer controller={controller} timeOfDay={timeOfDay} />
      <PhysicsVectors controller={controller} />
      <SkidMarks controller={controller} enabled={particlesEnabled} />
      <TireSmoke controller={controller} preset={preset} enabled={particlesEnabled} />
      <SpeedLines controller={controller} />
      <Effects controller={controller} onPerfSample={onPerfSample} />
    </Canvas>
  );
}
