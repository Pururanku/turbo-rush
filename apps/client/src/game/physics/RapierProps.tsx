import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CuboidCollider,
  Physics,
  RigidBody,
  type RapierRigidBody,
} from '@react-three/rapier';
import type { GameController } from '../systems/GameController';

/**
 * Client-side cosmetic Rapier physics props (traffic cones placed along corner apexes).
 * Authoritative vehicle racing physics runs deterministically in @turbo-rush/shared;
 * Rapier handles dynamic knockable props driven by kinematic car proxies.
 */
function RapierScene({ controller }: { controller: GameController }) {
  const carBodyRef = useRef<RapierRigidBody>(null);

  const cones = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    const samples = controller.track.samples;
    const fractions = [0.22, 0.24, 0.42, 0.44, 0.72, 0.74];
    for (const f of fractions) {
      const idx = Math.floor(f * samples.length) % samples.length;
      const smp = samples[idx];
      for (const side of [-1, 1]) {
        const lat = side * (controller.track.halfWidth - 1.4);
        out.push({ x: smp.x + smp.nx * lat, z: smp.z + smp.nz * lat });
        out.push({
          x: smp.x + smp.tx * 5 + smp.nx * lat,
          z: smp.z + smp.tz * 5 + smp.nz * lat,
        });
      }
    }
    return out;
  }, [controller.track]);

  useFrame(() => {
    const local = controller.getLocalRenderCar();
    if (!local || !carBodyRef.current) return;
    const half = local.state.yaw / 2;
    carBodyRef.current.setNextKinematicTranslation({
      x: local.state.x,
      y: 0.75,
      z: local.state.z,
    });
    carBodyRef.current.setNextKinematicRotation({
      x: 0,
      y: Math.sin(half),
      z: 0,
      w: Math.cos(half),
    });
  });

  return (
    <>
      {/* Static floor collider */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[600, 0.25, 600]} position={[0, -0.25, -140]} />
      </RigidBody>

      {/* Kinematic proxy for local car so it knocks cones cleanly */}
      <RigidBody ref={carBodyRef} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[1.1, 0.75, 2.3]} />
      </RigidBody>

      {/* Dynamic knockable neon cones */}
      {cones.map((c, idx) => (
        <RigidBody
          key={idx}
          position={[c.x, 0.5, c.z]}
          mass={0.4}
          linearDamping={0.4}
          angularDamping={0.5}
          colliders="cuboid"
        >
          <mesh>
            <coneGeometry args={[0.35, 0.95, 8]} />
            <meshStandardMaterial
              color="#FF6B35"
              emissive="#FF6B35"
              emissiveIntensity={0.45}
            />
          </mesh>
        </RigidBody>
      ))}
    </>
  );
}

export function RapierProps({ controller }: { controller: GameController }) {
  return (
    <Physics gravity={[0, -18, 0]} timeStep={1 / 30}>
      <RapierScene controller={controller} />
    </Physics>
  );
}
