import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D } from 'three';
import type { GameController } from '../systems/GameController';
import type { GraphicsPreset } from '../../stores/useSettingsStore';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function TireSmoke({
  controller,
  preset,
}: {
  controller: GameController;
  preset: GraphicsPreset;
}) {
  const maxParticles = preset === 'low' ? 64 : preset === 'medium' ? 128 : 220;
  const meshRef = useRef<InstancedMesh>(null);
  const particles = useMemo<Particle[]>(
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
    if (!mesh) return;

    // Spawn particles from drifting or boosting cars
    for (const c of controller.getRenderCars()) {
      if (!c.state.drifting && c.state.boostTimer <= 0) continue;
      const fx = Math.sin(c.state.yaw);
      const fz = Math.cos(c.state.yaw);
      const rx = -fz;
      const rz = fx;
      for (const side of [-0.9, 0.9]) {
        const p = particles[cursor.current % maxParticles];
        cursor.current += 1;
        p.x = c.state.x - fx * 1.9 + rx * side;
        p.y = 0.25;
        p.z = c.state.z - fz * 1.9 + rz * side;
        p.vx = (Math.random() - 0.5) * 1.4;
        p.vy = 0.8 + Math.random() * 1.0;
        p.vz = (Math.random() - 0.5) * 1.4;
        p.maxLife = c.state.drifting ? 0.55 : 0.28;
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
        const scale = 0.35 + t * 0.85;
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(scale, scale, scale);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxParticles]} frustumCulled={false}>
      <icosahedronGeometry args={[0.32, 0]} />
      <meshBasicMaterial color="#94A3B8" transparent opacity={0.35} depthWrite={false} />
    </instancedMesh>
  );
}
