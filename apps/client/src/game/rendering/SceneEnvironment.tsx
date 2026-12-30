import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { ACESFilmicToneMapping, DirectionalLight, Object3D, PCFSoftShadowMap } from 'three';
import type { TimeOfDay, WeatherType } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

export interface AtmospherePreset {
  sky: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  dirColor: string;
  dirInt: number;
  dirOffset: [number, number, number];
  ambInt: number;
  envIntensity: number;
  exposure: number;
  showStars: boolean;
  showMoon: boolean;
  showSun: boolean;
}

export const PBR_ATMOSPHERE: Record<TimeOfDay, AtmospherePreset> = {
  midnight: {
    sky: '#0E1729',
    skyTop: '#080E1C',
    skyHorizon: '#1D2F4D',
    fogColor: '#121E33',
    fogNear: 115,
    fogFar: 660,
    hemiSky: '#6C8DC4',
    hemiGround: '#1B2524',
    hemiInt: 0.72,
    dirColor: '#BFD8FF',
    dirInt: 1.45,
    dirOffset: [55, 85, 42],
    ambInt: 0.18,
    envIntensity: 0.72,
    exposure: 1.08,
    showStars: true,
    showMoon: true,
    showSun: false,
  },
  twilight: {
    sky: '#2B223C',
    skyTop: '#1A1C36',
    skyHorizon: '#E88F5A',
    fogColor: '#3B2D45',
    fogNear: 120,
    fogFar: 690,
    hemiSky: '#F0AE7E',
    hemiGround: '#242A36',
    hemiInt: 0.92,
    dirColor: '#FFC48A',
    dirInt: 2.05,
    dirOffset: [75, 42, -55],
    ambInt: 0.22,
    envIntensity: 0.92,
    exposure: 1.05,
    showStars: true,
    showMoon: false,
    showSun: true,
  },
  overcast: {
    sky: '#6B7A84',
    skyTop: '#56646E',
    skyHorizon: '#9AA8B2',
    fogColor: '#768590',
    fogNear: 95,
    fogFar: 540,
    hemiSky: '#DCE6EE',
    hemiGround: '#324139',
    hemiInt: 1.15,
    dirColor: '#F2F6FA',
    dirInt: 1.25,
    dirOffset: [40, 92, 35],
    ambInt: 0.34,
    envIntensity: 0.95,
    exposure: 1.0,
    showStars: false,
    showMoon: false,
    showSun: false,
  },
  daylight: {
    sky: '#6AA7DF',
    skyTop: '#2E6CB8',
    skyHorizon: '#CFE4F7',
    fogColor: '#9AC0DE',
    fogNear: 155,
    fogFar: 820,
    hemiSky: '#CBE6FF',
    hemiGround: '#3D4D39',
    hemiInt: 1.05,
    dirColor: '#FFF5E0',
    dirInt: 2.65,
    dirOffset: [68, 95, 52],
    ambInt: 0.24,
    envIntensity: 1.08,
    exposure: 1.0,
    showStars: false,
    showMoon: false,
    showSun: true,
  },
};

/**
 * Configures WebGL2 ACESFilmicToneMapping + PCFSoftShadowMap and renders a
 * GPU-generated HDR PMREM Environment map (for metallic car paint, tinted glass,
 * alloy wheels, and wet road reflections) PLUS a camera-tracking directional
 * shadow light so shadows stay razor-sharp around the active car across all 4 km.
 */
export function SceneEnvironment({
  mode,
  weather = 'clear',
  controller,
  followCarId,
  exposureOverride,
}: {
  mode: TimeOfDay | 'workshop';
  weather?: WeatherType;
  controller?: GameController;
  followCarId?: string | null;
  exposureOverride?: number | null;
}) {
  const { gl, scene } = useThree();
  const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
  const shadowMapSize = useSettingsStore((s) => s.shadowMapSize);
  const reflectionQuality = useSettingsStore((s) => s.reflectionQuality);

  const dirRef = useRef<DirectionalLight>(null);
  const dirTarget = useMemo(() => new Object3D(), []);

  const isWorkshop = mode === 'workshop';
  const atmo = isWorkshop ? null : PBR_ATMOSPHERE[mode];

  const envRes = reflectionQuality === 'high' ? 256 : reflectionQuality === 'medium' ? 128 : 64;
  const envIntensity = isWorkshop
    ? 1.05
    : weather === 'heavy-rain'
      ? (atmo?.envIntensity ?? 0.8) * 0.82
      : (atmo?.envIntensity ?? 0.85);

  // Configure physically based ACES Filmic tone mapping & soft shadows once
  useEffect(() => {
    gl.toneMapping = ACESFilmicToneMapping;
    gl.shadowMap.type = PCFSoftShadowMap;
    scene.environmentIntensity = envIntensity;
  }, [gl, scene, envIntensity]);

  // Keep directional shadow frustum tightly centered on the followed vehicle so shadows never blur or shimmer!
  useFrame(() => {
    const desiredExp =
      exposureOverride != null
        ? exposureOverride
        : isWorkshop
          ? 1.04
          : (atmo?.exposure ?? 1.02);
    if (Math.abs(gl.toneMappingExposure - desiredExp) > 0.005) {
      gl.toneMappingExposure = desiredExp;
    }

    if (isWorkshop || !dirRef.current || !atmo) return;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    if (controller) {
      const cars = controller.getRenderCars();
      const targetCar =
        (followCarId ? cars.find((c) => c.id === followCarId) : undefined) ??
        controller.getLocalRenderCar() ??
        cars[0];
      if (targetCar) {
        cx = targetCar.state.x;
        cy = targetCar.state.y;
        cz = targetCar.state.z;
      }
    }
    const [ox, oy, oz] = atmo.dirOffset;
    dirRef.current.position.set(cx + ox, cy + oy, cz + oz);
    dirTarget.position.set(cx, cy, cz);
    if (dirRef.current.target !== dirTarget) {
      dirRef.current.target = dirTarget;
    }
    dirTarget.updateMatrixWorld();
  });

  if (isWorkshop) {
    return (
      <>
        <Environment resolution={envRes} frames={1}>
          {/* Overhead fluorescent softbox reflection strips across car hood & roof */}
          <Lightformer
            form="rect"
            intensity={4.2}
            color="#F8FBFF"
            position={[0, 7, 1.5]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[11, 1.6, 1]}
          />
          <Lightformer
            form="rect"
            intensity={3.6}
            color="#FFF4E0"
            position={[0, 7, -3.2]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[11, 1.5, 1]}
          />
          {/* Side warm amber & cool tungsten garage rim softboxes */}
          <Lightformer
            form="rect"
            intensity={2.4}
            color="#F5B86A"
            position={[-9, 3.2, 1]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[10, 2.4, 1]}
          />
          <Lightformer
            form="rect"
            intensity={2.2}
            color="#9BC5F8"
            position={[9, 3.2, 1]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[10, 2.4, 1]}
          />
          <Lightformer
            form="ring"
            intensity={1.5}
            color="#E8EEF6"
            position={[0, 2.5, 9]}
            rotation={[0, Math.PI, 0]}
            scale={[6, 6, 1]}
          />
        </Environment>
      </>
    );
  }

  // Outdoor Japanese Mountain Sky HDRI Lightformers for Midnight / Twilight / Overcast / Daylight
  const rainDim = weather === 'heavy-rain' ? 0.68 : weather === 'light-rain' ? 0.84 : 1.0;

  return (
    <>
      <primitive object={dirTarget} />

      <hemisphereLight args={[atmo!.hemiSky, atmo!.hemiGround, atmo!.hemiInt * rainDim]} />
      <ambientLight intensity={atmo!.ambInt} />

      <directionalLight
        ref={dirRef}
        position={atmo!.dirOffset}
        intensity={atmo!.dirInt * rainDim}
        color={atmo!.dirColor}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={15}
        shadow-camera-far={185}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      <Environment resolution={envRes} frames={1}>
        {/* Zenith sky dome */}
        <Lightformer
          form="ring"
          intensity={mode === 'daylight' ? 2.4 : mode === 'overcast' ? 1.8 : 1.1}
          color={atmo!.skyTop}
          position={[0, 24, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[45, 45, 1]}
        />
        {/* 360-degree mountain horizon glow band (gives crisp horizontal reflection line along car doors!) */}
        <Lightformer
          form="rect"
          intensity={mode === 'daylight' ? 2.6 : mode === 'twilight' ? 2.8 : mode === 'overcast' ? 1.7 : 1.25}
          color={atmo!.skyHorizon}
          position={[0, 5, -28]}
          scale={[64, 9, 1]}
        />
        <Lightformer
          form="rect"
          intensity={mode === 'daylight' ? 2.1 : mode === 'twilight' ? 1.5 : 1.0}
          color={atmo!.hemiSky}
          position={[0, 5, 28]}
          rotation={[0, Math.PI, 0]}
          scale={[64, 9, 1]}
        />
        <Lightformer
          form="rect"
          intensity={mode === 'daylight' ? 2.0 : 1.05}
          color={atmo!.dirColor}
          position={[28, 7, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[56, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={mode === 'midnight' ? 1.45 : mode === 'twilight' ? 1.8 : 1.6}
          color={mode === 'midnight' ? '#F2B866' : atmo!.skyHorizon}
          position={[-28, 6, 0]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[56, 7, 1]}
        />
        {/* Key moonlight / sunlight specular disc for crisp clearcoat highlights on car roofs & hoods */}
        <Lightformer
          form="circle"
          intensity={mode === 'daylight' ? 9.0 : mode === 'twilight' ? 6.5 : mode === 'midnight' ? 4.5 : 2.2}
          color={atmo!.dirColor}
          position={[18, 20, 14]}
          rotation={[Math.PI / 3, Math.PI / 4, 0]}
          scale={[8, 8, 1]}
        />
        {/* Forest dark ground bounce so lower bodywork has realistic grounded dark reflections */}
        <Lightformer
          form="rect"
          intensity={0.45}
          color={atmo!.hemiGround}
          position={[0, -14, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[70, 70, 1]}
        />
      </Environment>
    </>
  );
}
