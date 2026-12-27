import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CuboidCollider,
  Physics,
  RigidBody,
  type RapierRigidBody,
} from '@react-three/rapier';
import type { GameController } from '../systems/GameController';
import { getToonGradient3 } from '../rendering/toonMaterials';

/**
 * Client-side cosmetic Rapier physics props:
 * Japanese reflective red/ivory road safety pylons placed along hairpin turn apexes.
 */
function RapierScene({ controller }: { controller: GameController }) {
  const carBodyRef = useRef<RapierRigidBody>(null);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  const cones = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    const samples = controller.track.samples;
    const fractions = [0.22, 0.24, 0.43, 0.45, 0.72, 0.74];
    for (const f of fractions) {
      const idx = Math.floor(f * samples.length) % samples.length;
      const smp = samples[idx];
      for (const side of [-1, 1]) {
        const lat = side * (controller.track.halfWidth - 1.25);
        out.push({ x: smp.x + smp.nx * lat, z: smp.z + smp.nz * lat });
        out.push({
          x: smp.x + smp.tx * 4.5 + smp.nx * lat,
          z: smp.z + smp.tz * 4.5 + smp.nz * lat,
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
      y: 0.7,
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
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[600, 0.25, 600]} position={[0, -0.25, -140]} />
      </RigidBody>

      <RigidBody ref={carBodyRef} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[1.05, 0.7, 2.25]} />
      </RigidBody>

      {cones.map((c, idx) => (
        <RigidBody
          key={idx}
          position={[c.x, 0.45, c.z]}
          mass={0.4}
          linearDamping={0.4}
          angularDamping={0.5}
          colliders="cuboid"
        >
          <group>
            <mesh>
              <coneGeometry args={[0.28, 0.82, 8]} />
              <meshToonMaterial color="#D92C32" gradientMap={gradient3} />
            </mesh>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.17, 0.21, 0.16, 8]} />
              <meshBasicMaterial color="#F4F0E8" />
            </mesh>
          </group>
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
