import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import type { Group } from 'three';
import type { GameController, RenderCarState } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { TrackMesh } from '../tracks/TrackMesh';
import { Barriers } from '../tracks/Barriers';
import { Gates } from '../tracks/Gates';
import { BoostPads } from '../tracks/BoostPads';
import { CarVisual } from '../vehicles/CarModel';
import { CameraRig } from '../cameras/CameraRig';
import { City } from '../tracks/City';
import { Effects } from './Effects';
import { SpeedLines } from './SpeedLines';
import { TireSmoke } from './TireSmoke';
import { RapierProps } from '../physics/RapierProps';

function CarsLayer({ controller }: { controller: GameController }) {
  const carRefs = useRef<Map<string, Group>>(new Map());
  const cars = controller.getRenderCars();
  const preset = useSettingsStore((s) => s.graphicsPreset);

  useFrame((_state, delta) => {
    controller.updateRender(Math.min(delta, 0.05));
    for (const c of controller.getRenderCars()) {
      const grp = carRefs.current.get(c.id);
      if (!grp) continue;
      grp.position.set(c.state.x, 0, c.state.z);
      grp.rotation.y = c.state.yaw;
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
            nickname={car.nickname}
            showTag={!car.isLocal && preset !== 'low'}
            boosting={car.state.boostTimer > 0}
            steerAngle={car.steerAngle}
          />
        </group>
      ))}
    </group>
  );
}

export function GameCanvas({
  controller,
  onPerfSample,
}: {
  controller: GameController;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}) {
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const dpr: [number, number] =
    preset === 'low' ? [1, 1] : preset === 'medium' ? [1, 1.5] : [1, 2];

  return (
    <Canvas
      tabIndex={0}
      shadows={preset === 'high'}
      dpr={dpr}
      gl={{
        antialias: preset !== 'low',
        powerPreference: 'high-performance',
      }}
      camera={{ fov: 72, near: 0.4, far: 1400, position: [0, 8, -20] }}
      className="h-full w-full outline-none"
    >
      <color attach="background" args={['#080B14']} />
      <fog attach="fog" args={['#080B14', 120, 560]} />

      <hemisphereLight args={['#60A5FA', '#0f172a', 0.9]} />
      <directionalLight
        position={[120, 180, 90]}
        intensity={1.15}
        color="#E0F2FE"
        castShadow={preset === 'high'}
      />
      <ambientLight intensity={0.35} />

      <Stars
        radius={420}
        depth={80}
        count={preset === 'low' ? 600 : 1800}
        factor={3}
        fade
      />

      <TrackMesh track={controller.track} />
      <Barriers track={controller.track} />
      <Gates
        track={controller.track}
        getNextCheckpoint={() => controller.getLocalRenderCar()?.progress.nextCheckpoint ?? 0}
      />
      <BoostPads track={controller.track} />
      <City track={controller.track} preset={preset} />
      {preset !== 'low' && <RapierProps controller={controller} />}
      <CarsLayer controller={controller} />
      <TireSmoke controller={controller} preset={preset} />
      <SpeedLines controller={controller} preset={preset} />
      <CameraRig controller={controller} />
      <Effects controller={controller} preset={preset} onPerfSample={onPerfSample} />
    </Canvas>
  );
}
