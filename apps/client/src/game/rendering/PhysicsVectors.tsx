import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, LineSegments } from 'three';
import type { GameController } from '../systems/GameController';
import { isTestHooksEnabled } from '../systems/input';
import { useSettingsStore } from '../../stores/useSettingsStore';

/**
 * Optional 3D debug vector lines drawn above the local vehicle when F4 physics debug is active:
 * - Ivory line: vehicle forward heading vector
 * - Amber line: actual world-space velocity vector
 * - Crimson line: lateral slip component
 */
export function PhysicsVectors({ controller }: { controller: GameController }) {
  const show = useSettingsStore((s) => s.showPhysicsDebug);
  const fwdRef = useRef<LineSegments>(null);
  const velRef = useRef<LineSegments>(null);
  const latRef = useRef<LineSegments>(null);

  const [fwdGeo, velGeo, latGeo] = useMemo(() => {
    const makeLine = () => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
      return g;
    };
    return [makeLine(), makeLine(), makeLine()];
  }, []);

  useFrame(() => {
    if (!show || !isTestHooksEnabled()) return;
    const local = controller.getLocalRenderCar();
    if (!local) return;
    const { x, y: carY, z, yaw, vx, vz } = local.state;
    const y = carY + 1.65;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const vL = vx * rx + vz * rz;

    const setSeg = (geo: BufferGeometry, x1: number, z1: number, x2: number, z2: number) => {
      const attr = geo.getAttribute('position') as BufferAttribute;
      attr.setXYZ(0, x1, y, z1);
      attr.setXYZ(1, x2, y, z2);
      attr.needsUpdate = true;
    };

    setSeg(fwdGeo, x, z, x + fx * 5.0, z + fz * 5.0);
    setSeg(velGeo, x, z, x + vx * 0.18, z + vz * 0.18);
    setSeg(latGeo, x, z, x + rx * vL * 0.35, z + rz * vL * 0.35);
  });

  if (!show || !isTestHooksEnabled()) return null;

  return (
    <group>
      <lineSegments ref={fwdRef} geometry={fwdGeo} frustumCulled={false}>
        <lineBasicMaterial color="#F4F0E8" />
      </lineSegments>
      <lineSegments ref={velRef} geometry={velGeo} frustumCulled={false}>
        <lineBasicMaterial color="#E9AA54" />
      </lineSegments>
      <lineSegments ref={latRef} geometry={latGeo} frustumCulled={false}>
        <lineBasicMaterial color="#D92C32" />
      </lineSegments>
    </group>
  );
}
