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
 * Japanese reflective red/ivory road safety pylons anchored to 3D road elevation
 * along hairpin apexes, with local sloped ground pads so cones rest accurately on hills.
 */
function RapierScene({ controller }: { controller: GameController }) {
  const carBodyRef = useRef<RapierRigidBody>(null);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  const { cones, pads } = useMemo(() => {
    const outCones: { x: number; y: number; z: number }[] = [];
    const outPads: { x: number; y: number; z: number; yaw: number; pitch: number }[] = [];
    const samples = controller.track.samples;
    const startIdx = controller.track.startSampleIndex;
    const endIdx = controller.track.isClosed
      ? samples.length - 1
      : controller.track.finishSampleIndex;
    const span = Math.max(10, endIdx - startIdx);
    const fractions = [0.22, 0.44, 0.72];

    for (const f of fractions) {
      const idx = Math.min(samples.length - 1, Math.round(startIdx + f * span));
      const smp = samples[idx];
      const yaw = Math.atan2(smp.htx, smp.htz);
      outPads.push({ x: smp.x, y: smp.y, z: smp.z, yaw, pitch: smp.pitch });

      for (const side of [-1, 1]) {
        const lat = side * (controller.track.halfWidth - 1.25);
        const bankY = -Math.sin(smp.banking) * lat;
        outCones.push({
          x: smp.x + smp.nx * lat,
          y: smp.y + bankY,
          z: smp.z + smp.nz * lat,
        });
        outCones.push({
          x: smp.x + smp.htx * 4.2 + smp.nx * lat,
          y: smp.y + bankY + Math.sin(smp.pitch) * 4.2,
          z: smp.z + smp.htz * 4.2 + smp.nz * lat,
        });
      }
    }
    return { cones: outCones, pads: outPads };
  }, [controller.track]);

  useFrame(() => {
    const local = controller.getLocalRenderCar();
    if (!local || !carBodyRef.current) return;
    const half = local.state.yaw / 2;
    carBodyRef.current.setNextKinematicTranslation({
      x: local.state.x,
      y: local.state.y + 0.7,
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
      {pads.map((pad, idx) => (
        <RigidBody
          key={`pad-${idx}`}
          type="fixed"
          position={[pad.x, pad.y - 0.25, pad.z]}
          rotation={[-pad.pitch, pad.yaw, 0]}
          colliders={false}
        >
          <CuboidCollider args={[14, 0.25, 14]} />
        </RigidBody>
      ))}

      <RigidBody ref={carBodyRef} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[1.05, 0.7, 2.25]} />
      </RigidBody>

      {cones.map((c, idx) => (
        <RigidBody
          key={idx}
          position={[c.x, c.y + 0.45, c.z]}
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
