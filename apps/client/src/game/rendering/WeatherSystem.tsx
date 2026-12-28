import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { WeatherType } from '@turbo-rush/shared';
import type { GraphicsPreset } from '../../stores/useSettingsStore';

/**
 * Synchronized dynamic weather precipitation particles (light rain, heavy rain, snow).
 * Graphics preset scales particle density ONLY — authoritative traction is identical for all players.
 */
export function WeatherSystem({
  weather,
  preset,
}: {
  weather: WeatherType;
  preset: GraphicsPreset;
}) {
  const { camera } = useThree();
  const meshRef = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const isRain = weather === 'light-rain' || weather === 'heavy-rain';
  const isSnow = weather === 'snow';
  const active = isRain || isSnow;

  const count = useMemo(() => {
    if (!active) return 0;
    const base = weather === 'heavy-rain' ? 750 : weather === 'snow' ? 520 : 380;
    const mult = preset === 'low' ? 0.35 : preset === 'medium' ? 0.65 : preset === 'high' ? 1.0 : 1.3;
    return Math.max(80, Math.round(base * mult));
  }, [active, weather, preset]);

  const seeds = useMemo(() => {
    const arr = new Float32Array(Math.max(1, count) * 4);
    let s = 4201;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    for (let i = 0; i < count; i++) {
      arr[i * 4] = (rng() - 0.5) * 76; // x offset around camera
      arr[i * 4 + 1] = rng() * 34; // y height cycle
      arr[i * 4 + 2] = (rng() - 0.5) * 76; // z offset around camera
      arr[i * 4 + 3] = 0.75 + rng() * 0.5; // fall speed multiplier
    }
    return arr;
  }, [count]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh || !active || count === 0) return;

    const t = clock.elapsedTime;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const fallSpeed = weather === 'heavy-rain' ? 46 : weather === 'light-rain' ? 34 : 6.5;

    for (let i = 0; i < count; i++) {
      const ox = seeds[i * 4];
      const oy = seeds[i * 4 + 1];
      const oz = seeds[i * 4 + 2];
      const sp = seeds[i * 4 + 3];

      const yCycle = ((oy - t * fallSpeed * sp) % 34 + 34) % 34;
      const swayX = isSnow ? Math.sin(t * 2.1 + i) * 1.4 : 0;
      const swayZ = isSnow ? Math.cos(t * 1.7 + i) * 1.4 : 0;

      dummy.position.set(cx + ox + swayX, cy - 6 + yCycle, cz + oz + swayZ);
      if (isRain) {
        dummy.rotation.set(0.14, 0, 0.08);
        dummy.scale.set(1, weather === 'heavy-rain' ? 1.45 : 1.0, 1);
      } else {
        dummy.rotation.set(t + i, t * 0.8 + i, 0);
        dummy.scale.set(1, 1, 1);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!active || count === 0) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      {isRain ? (
        <boxGeometry args={[0.032, 1.35, 0.032]} />
      ) : (
        <octahedronGeometry args={[0.13, 0]} />
      )}
      <meshBasicMaterial
        color={isRain ? '#CBE2FF' : '#F4F7FC'}
        transparent
        opacity={weather === 'heavy-rain' ? 0.58 : isRain ? 0.42 : 0.82}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
