import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, InstancedMesh, Object3D } from 'three';
import type { WeatherType } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getSmokePuffTexture } from '../assets/pbrTextures';

interface SmokeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isWater: boolean;
}

/**
 * Soft billboarded radial cloud tire smoke (drift & lockup) + wet-road tire water spray
 * driven strictly by actual simulation velocity, slip angle, and weather telemetry.
 */
export function TireSmoke({
  controller,
  preset,
  weather = 'clear',
  enabled = true,
}: {
  controller: GameController;
  preset: GraphicsPreset;
  weather?: WeatherType;
  enabled?: boolean;
}) {
  const { camera } = useThree();
  const maxParticles =
    preset === 'low' ? 60 : preset === 'medium' ? 150 : preset === 'high' ? 240 : 340;
  const meshRef = useRef<InstancedMesh>(null);
  const puffTex = useMemo(() => getSmokePuffTexture(), []);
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
        isWater: false,
      })),
    [maxParticles],
  );
  const cursor = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const col = useMemo(() => new Color(), []);
  const isWet = weather === 'light-rain' || weather === 'heavy-rain';

  useFrame((_state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const mesh = meshRef.current;
    if (!mesh || !enabled) return;

    for (const c of controller.getRenderCars()) {
      const speed = Math.hypot(c.state.vx, c.state.vz);
      const heavyBrakeLock = c.state.braking && !c.state.handbrakeActive && speed > 26;
      const shouldSmoke =
        (c.state.drifting && c.state.driftFactor > 0.12 && speed > 8) || heavyBrakeLock;
      const shouldSpray = isWet && speed > 14 && Math.random() < (weather === 'heavy-rain' ? 0.8 : 0.45);

      if (!shouldSmoke && !shouldSpray) continue;

      const intensity = c.state.drifting ? Math.max(0.35, c.state.driftFactor) : 0.42;
      const fx = Math.sin(c.state.yaw);
      const fz = Math.cos(c.state.yaw);
      const rx = -fz;
      const rz = fx;
      const rearDrop = Math.sin(c.state.pitch) * 1.4;

      for (const side of [-0.78, 0.78]) {
        const p = particles[cursor.current % maxParticles];
        cursor.current += 1;
        p.x = c.state.x - fx * 1.42 + rx * side + (Math.random() - 0.5) * 0.18;
        p.y = c.state.y - rearDrop + 0.22;
        p.z = c.state.z - fz * 1.42 + rz * side + (Math.random() - 0.5) * 0.18;
        p.isWater = !shouldSmoke && shouldSpray;
        if (p.isWater) {
          p.vx = (Math.random() - 0.5) * 1.2 - c.state.vx * 0.18;
          p.vy = 1.2 + Math.min(2.6, speed * 0.05) + Math.random() * 0.8;
          p.vz = (Math.random() - 0.5) * 1.2 - c.state.vz * 0.18;
          p.maxLife = 0.28 + Math.random() * 0.18;
        } else {
          p.vx = (Math.random() - 0.5) * 1.4 - c.state.vx * 0.07;
          p.vy = 0.75 + Math.random() * 1.05 * intensity;
          p.vz = (Math.random() - 0.5) * 1.4 - c.state.vz * 0.07;
          p.maxLife = c.state.drifting ? 0.52 + intensity * 0.48 : 0.34;
        }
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
        const baseScale = p.isWater ? 0.55 + t * 1.15 : 0.65 + t * 1.85;
        const fadeScale = baseScale * (1 - t * 0.42);
        dummy.position.set(p.x, p.y, p.z);
        dummy.quaternion.copy(camera.quaternion);
        dummy.scale.set(fadeScale, fadeScale, fadeScale);
        col.set(p.isWater ? '#BDD4EB' : '#DCD8CE');
        mesh.setColorAt(i, col);
      } else {
        dummy.position.set(0, -500, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  if (!enabled) return null;

  return (
    <instancedMesh
      key={`smoke-${maxParticles}`}
      ref={meshRef}
      args={[undefined, undefined, maxParticles]}
      frustumCulled={false}
      renderOrder={3}
    >
      <planeGeometry args={[1, 1]} />
      <meshLambertMaterial
        map={puffTex}
        transparent
        opacity={0.42}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
