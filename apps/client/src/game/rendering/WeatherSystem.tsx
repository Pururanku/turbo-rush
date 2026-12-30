import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { WeatherType } from '@turbo-rush/shared';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getSmokePuffTexture } from '../assets/pbrTextures';

/**
 * Refined semi-realistic dynamic weather precipitation:
 * - Natural fine wind-angled rain streaks (light-rain / heavy-rain)
 * - Soft drifting snow flakes (snow)
 * Scaled cleanly by graphics preset without altering authoritative multiplayer physics.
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
  const snowTex = useMemo(() => getSmokePuffTexture(), []);

  const isRain = weather === 'light-rain' || weather === 'heavy-rain';
  const isSnow = weather === 'snow';
  const active = isRain || isSnow;

  const count = useMemo(() => {
    if (!active) return 0;
    const base = weather === 'heavy-rain' ? 920 : weather === 'snow' ? 620 : 460;
    const mult =
      preset === 'low' ? 0.35 : preset === 'medium' ? 0.68 : preset === 'high' ? 1.0 : 1.3;
    return Math.max(90, Math.round(base * mult));
  }, [active, weather, preset]);

  const seeds = useMemo(() => {
    const arr = new Float32Array(Math.max(1, count) * 4);
    let s = 4201;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    for (let i = 0; i < count; i++) {
      arr[i * 4] = (rng() - 0.5) * 74;
      arr[i * 4 + 1] = rng() * 34;
      arr[i * 4 + 2] = (rng() - 0.5) * 74;
      arr[i * 4 + 3] = 0.78 + rng() * 0.45;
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
    const fallSpeed = weather === 'heavy-rain' ? 52 : weather === 'light-rain' ? 38 : 5.2;

    for (let i = 0; i < count; i++) {
      const ox = seeds[i * 4];
      const oy = seeds[i * 4 + 1];
      const oz = seeds[i * 4 + 2];
      const sp = seeds[i * 4 + 3];

      const yCycle = (((oy - t * fallSpeed * sp) % 34) + 34) % 34;
      const windDrift = isRain ? (34 - yCycle) * 0.08 : Math.sin(t * 1.9 + i) * 1.5;
      const swayZ = isSnow ? Math.cos(t * 1.5 + i) * 1.4 : 0;

      dummy.position.set(cx + ox + windDrift, cy - 6 + yCycle, cz + oz + swayZ);
      if (isRain) {
        dummy.rotation.set(0.11, 0, -0.09);
        dummy.scale.set(1, weather === 'heavy-rain' ? 1.55 : 1.15, 1);
      } else {
        dummy.quaternion.copy(camera.quaternion);
        const s = 0.14 + (sp - 0.78) * 0.25;
        dummy.scale.set(s, s, s);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!active || count === 0) return null;

  return (
    <instancedMesh
      key={`weather-${weather}-${count}`}
      ref={meshRef}
      args={[undefined, undefined, count]}
      frustumCulled={false}
    >
      {isRain ? (
        <boxGeometry args={[0.014, 1.45, 0.014]} />
      ) : (
        <planeGeometry args={[1, 1]} />
      )}
      <meshBasicMaterial
        map={isSnow ? snowTex : undefined}
        color={isRain ? '#D4E6FA' : '#F4F8FF'}
        transparent
        opacity={weather === 'heavy-rain' ? 0.44 : isRain ? 0.32 : 0.78}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
