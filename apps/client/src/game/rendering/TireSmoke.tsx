import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { GameController } from '../systems/GameController';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getToonGradient3 } from './toonMaterials';

interface SmokeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

/** Stylized billowy anime tire smoke emitted from rear wheels during touge drifts */
export function TireSmoke({
  controller,
  preset,
  enabled = true,
}: {
  controller: GameController;
  preset: GraphicsPreset;
  enabled?: boolean;
}) {
  const maxParticles =
    preset === 'low' ? 60 : preset === 'medium' ? 140 : preset === 'high' ? 220 : 300;
  const meshRef = useRef<InstancedMesh>(null);
  const gradient3 = useMemo(() => getToonGradient3(), []);
  const particles = useMemo<SmokeParticle[]>(
    () =>
      Array.from({ length: maxParticles }, () => ({
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
      })),
    [maxParticles],
  );
  const cursor = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);

  useFrame((_state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const mesh = meshRef.current;
    if (!mesh || !enabled) return;

    for (const c of controller.getRenderCars()) {
      const speed = Math.hypot(c.state.vx, c.state.vz);
      const shouldSmoke = c.state.drifting || (c.state.braking && speed > 20);
      if (!shouldSmoke) continue;

      const fx = Math.sin(c.state.yaw);
      const fz = Math.cos(c.state.yaw);
      const rx = -fz;
      const rz = fx;
      for (const side of [-0.78, 0.78]) {
        const p = particles[cursor.current % maxParticles];
        cursor.current += 1;
        p.x = c.state.x - fx * 1.45 + rx * side;
        p.y = 0.24;
        p.z = c.state.z - fz * 1.45 + rz * side;
        p.vx = (Math.random() - 0.5) * 1.6 - fx * 1.5;
        p.vy = 0.9 + Math.random() * 1.1;
        p.vz = (Math.random() - 0.5) * 1.6 - fz * 1.5;
        p.maxLife = c.state.drifting ? 0.72 : 0.36;
        p.life = p.maxLife;
      }
    }

    for (let i = 0; i < maxParticles; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = 1 - Math.max(0, p.life / p.maxLife);
        const scale = (0.38 + t * 1.25) * (1 - t * 0.35);
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(scale, scale * 0.82, scale);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!enabled) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxParticles]} frustumCulled={false}>
      <icosahedronGeometry args={[0.38, 1]} />
      <meshToonMaterial
        color="#E6E2D8"
        gradientMap={gradient3}
        transparent
        opacity={0.48}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
