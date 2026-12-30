import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, InstancedMesh, Object3D } from 'three';
import { getVehicleDef } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  isSpark: boolean; // true = guardrail orange spark, false = gutter concrete dust spark
}

const MAX_SPARKS = 72;

/**
 * Lightweight single-draw-call GPU InstancedMesh for:
 * - Metallic guardrail scraping sparks scaled by contact severity & sliding speed
 * - Subtle concrete contact particles when inside wheels ride a mountain gutter trough
 */
export function ContactSparks({
  controller,
  enabled = true,
}: {
  controller: GameController;
  enabled?: boolean;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const pool = useMemo<SparkParticle[]>(
    () =>
      Array.from({ length: MAX_SPARKS }, () => ({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.35,
        isSpark: true,
      })),
    [],
  );
  const cursorRef = useRef(0);
  const emitAccumRef = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const colSpark = useMemo(() => new Color('#FFAE42'), []);
  const colDust = useMemo(() => new Color('#C7C2B8'), []);

  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!enabled) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const dt = Math.min(rawDelta, 0.05);
    emitAccumRef.current += dt;

    const spawn = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      isSpark: boolean,
    ) => {
      const p = pool[cursorRef.current];
      cursorRef.current = (cursorRef.current + 1) % MAX_SPARKS;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.age = 0;
      p.maxAge = isSpark ? 0.24 + Math.random() * 0.22 : 0.22 + Math.random() * 0.16;
      p.isSpark = isSpark;
    };

    if (emitAccumRef.current >= 0.028) {
      emitAccumRef.current = 0;
      const cars = controller.getRenderCars();
      for (const car of cars) {
        const st = car.state;
        const speed = Math.hypot(st.vx, st.vz);
        if (speed < 5) continue;
        const veh = getVehicleDef(car.vehicleId);
        const fx = Math.sin(st.yaw);
        const fz = Math.cos(st.yaw);
        const lx = fz;
        const lz = -fx;

        // Guardrail metallic sparks along contacted body side
        if (st.barrierContactSide !== 0) {
          const sideSign = st.barrierContactSide; // +1 left (+l), -1 right (-l)
          const halfW = veh.dimensions.bodyWidth * 0.5;
          const count = st.lastBarrierImpactSeverity > 0.35 ? 3 : 1;
          for (let k = 0; k < count; k++) {
            const zOff = (Math.random() - 0.35) * veh.dimensions.bodyLength * 0.65;
            const sx = st.x + fx * zOff + lx * sideSign * halfW;
            const sz = st.z + fz * zOff + lz * sideSign * halfW;
            const sy = st.y + 0.45 + Math.random() * 0.28;
            const backScale = 0.45 + Math.random() * 0.35;
            spawn(
              sx,
              sy,
              sz,
              st.vx * backScale - lx * sideSign * (1.2 + Math.random() * 2.5),
              1.4 + Math.random() * 2.6,
              st.vz * backScale - lz * sideSign * (1.2 + Math.random() * 2.5),
              true,
            );
          }
        }

        // Subtle gutter concrete dust / contact particles near inside wheel
        if (st.inGutter && st.gutterSide !== 0 && Math.random() < 0.55) {
          const sideSign = st.gutterSide;
          const sx = st.x + fx * veh.dimensions.rearAxleZ + lx * sideSign * veh.dimensions.trackHalfX;
          const sz = st.z + fz * veh.dimensions.rearAxleZ + lz * sideSign * veh.dimensions.trackHalfX;
          spawn(
            sx,
            st.y + 0.14,
            sz,
            st.vx * 0.25 + (Math.random() - 0.5) * 1.4,
            0.8 + Math.random() * 1.1,
            st.vz * 0.25 + (Math.random() - 0.5) * 1.4,
            false,
          );
        }
      }
    }

    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = pool[i];
      if (!p.active) {
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const life = 1 - p.age / p.maxAge;
      dummy.position.set(p.x, p.y, p.z);
      if (p.isSpark) {
        dummy.scale.set(0.055 * life, 0.055 * life, 0.28 * life);
        dummy.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
      } else {
        const s = 0.11 * (0.5 + (1 - life) * 0.8) * life;
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, p.isSpark ? colSpark : colDust);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_SPARKS]}
      frustumCulled={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color="#FFFFFF"
        transparent
        opacity={0.9}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  );
}
