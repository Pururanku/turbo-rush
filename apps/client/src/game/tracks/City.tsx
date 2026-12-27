import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import { nearestSample, type BuiltTrack } from '@turbo-rush/shared';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getWindowTexture } from './textures';

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  accent: string;
}

export function City({
  track,
  preset,
}: {
  track: BuiltTrack;
  preset: GraphicsPreset;
}) {
  const count = preset === 'low' ? 140 : preset === 'medium' ? 280 : 520;
  const bodyRef = useRef<InstancedMesh>(null);
  const capRef = useRef<InstancedMesh>(null);
  const windowTex = useMemo(() => getWindowTexture(), []);

  const buildings = useMemo<BuildingSpec[]>(() => {
    const out: BuildingSpec[] = [];
    const palette = ['#00E5FF', '#8B5CF6', '#FF6B35'];
    let seed = 2026;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const minDist = track.halfWidth + 24;
    let attempts = 0;
    while (out.length < count && attempts < count * 12) {
      attempts++;
      const x = -480 + rng() * 980;
      const z = -470 + rng() * 640;
      const nearest = nearestSample(track, x, z);
      if (Math.sqrt(nearest.distSq) < minDist) continue;

      const w = 12 + rng() * 24;
      const d = 12 + rng() * 24;
      const h = 22 + Math.pow(rng(), 1.4) * 120;
      out.push({
        x,
        z,
        w,
        h,
        d,
        accent: palette[Math.floor(rng() * palette.length)],
      });
    }
    return out;
  }, [track, count]);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    buildings.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2 - 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bodyRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.h - 0.1, b.z);
      dummy.scale.set(b.w + 0.5, 0.9, b.d + 0.5);
      dummy.updateMatrix();
      capRef.current?.setMatrixAt(i, dummy.matrix);
      color.set(b.accent);
      capRef.current?.setColorAt(i, color);
    });

    if (bodyRef.current) bodyRef.current.instanceMatrix.needsUpdate = true;
    if (capRef.current) {
      capRef.current.instanceMatrix.needsUpdate = true;
      if (capRef.current.instanceColor) capRef.current.instanceColor.needsUpdate = true;
    }
  }, [buildings]);

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, buildings.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={windowTex}
          color="#1e2948"
          emissive="#12234a"
          emissiveMap={windowTex}
          emissiveIntensity={preset === 'low' ? 0.5 : 0.9}
          roughness={0.5}
          metalness={0.4}
        />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[undefined, undefined, buildings.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
