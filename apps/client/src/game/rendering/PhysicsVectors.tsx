import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, LineSegments, Mesh, MeshBasicMaterial } from 'three';
import {
  computeVehicleWheelContacts,
  getEffectiveBarrierOffset,
  getVehicleDef,
  type WheelSurfaceType,
} from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import { isTestHooksEnabled } from '../systems/input';
import { useSettingsStore } from '../../stores/useSettingsStore';

const SURFACE_COLORS: Record<WheelSurfaceType, string> = {
  asphalt: '#F4F0E8',
  gutter: '#F59E0B',
  kerb: '#38BDF8',
  gravel: '#FB923C',
  grass: '#34D399',
};

/**
 * Development-only 3D Physics, Wheel-Contact, Gutter & Guardrail Debug Visualization (F4).
 * Disabled in production builds unless VITE_ENABLE_TEST_HOOKS=true.
 * Renders:
 * - Individual 4-wheel contact points color-coded by surface (asphalt / gutter / kerb / gravel / grass)
 * - Oriented vehicle collision bounding box
 * - Vehicle heading (ivory), world velocity (amber), lateral slip (crimson), and barrier contact normal (cyan)
 * - Track gutter zone boundaries (amber) and authoritative guardrail collision lines (crimson)
 */
export function PhysicsVectors({ controller }: { controller: GameController }) {
  const show = useSettingsStore((s) => s.showPhysicsDebug);
  const fwdRef = useRef<LineSegments>(null);
  const velRef = useRef<LineSegments>(null);
  const latRef = useRef<LineSegments>(null);
  const normRef = useRef<LineSegments>(null);
  const obbRef = useRef<LineSegments>(null);
  const wheelRefs = useRef<(Mesh | null)[]>([null, null, null, null]);

  const { fwdGeo, velGeo, latGeo, normGeo, obbGeo, gutterGeo, barrierGeo } = useMemo(() => {
    const makeLine = (verts = 2) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(verts * 3), 3));
      return g;
    };

    // Static track debug overlay geometries: authoritative gutter bounds & guardrail collision bounds
    const track = controller.track;
    const gPos: number[] = [];
    for (const gz of track.gutterZones) {
      const s0 = Math.max(0, gz.startSampleIndex - gz.entryTransitionSamples);
      const s1 = Math.min(track.samples.length - 1, gz.endSampleIndex + gz.exitTransitionSamples);
      const inLat = gz.side * gz.innerEdge;
      const outLat = gz.side * gz.outerEdge;
      for (let i = s0; i < s1; i++) {
        const a = track.samples[i];
        const b = track.samples[i + 1];
        const yAIn = a.y - Math.sin(a.banking) * inLat + 0.12;
        const yBIn = b.y - Math.sin(b.banking) * inLat + 0.12;
        const yAOut = a.y - Math.sin(a.banking) * outLat + 0.12;
        const yBOut = b.y - Math.sin(b.banking) * outLat + 0.12;
        gPos.push(
          a.x + a.nx * inLat, yAIn, a.z + a.nz * inLat,
          b.x + b.nx * inLat, yBIn, b.z + b.nz * inLat,
          a.x + a.nx * outLat, yAOut, a.z + a.nz * outLat,
          b.x + b.nx * outLat, yBOut, b.z + b.nz * outLat,
        );
      }
    }
    const gutterBounds = new BufferGeometry();
    gutterBounds.setAttribute('position', new BufferAttribute(new Float32Array(gPos), 3));

    const bPos: number[] = [];
    const barOff = getEffectiveBarrierOffset(track, track.halfWidth);
    const maxI = track.isClosed ? track.samples.length : track.samples.length - 1;
    for (let i = 0; i < maxI; i += 2) {
      const a = track.samples[i];
      const b = track.samples[(i + 2) % track.samples.length];
      for (const side of [-1, 1]) {
        const lat = side * barOff;
        bPos.push(
          a.x + a.nx * lat, a.y - Math.sin(a.banking) * lat + 0.55, a.z + a.nz * lat,
          b.x + b.nx * lat, b.y - Math.sin(b.banking) * lat + 0.55, b.z + b.nz * lat,
        );
      }
    }
    const barrierBounds = new BufferGeometry();
    barrierBounds.setAttribute('position', new BufferAttribute(new Float32Array(bPos), 3));

    return {
      fwdGeo: makeLine(2),
      velGeo: makeLine(2),
      latGeo: makeLine(2),
      normGeo: makeLine(2),
      obbGeo: makeLine(8), // 4 sides * 2 vertices
      gutterGeo: gutterBounds,
      barrierGeo: barrierBounds,
    };
  }, [controller.track]);

  useFrame(() => {
    if (!show || !isTestHooksEnabled()) return;
    const local = controller.getLocalRenderCar();
    if (!local) return;
    const st = local.state;
    const { x, y: carY, z, yaw, vx, vz } = st;
    const veh = getVehicleDef(local.vehicleId);
    const y = carY + 1.65;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const lx = fz;
    const lz = -fx;
    const rx = -fz;
    const rz = fx;
    const vL = vx * rx + vz * rz;

    const setSeg = (
      geo: BufferGeometry,
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
    ) => {
      const attr = geo.getAttribute('position') as BufferAttribute;
      attr.setXYZ(0, x1, y1, z1);
      attr.setXYZ(1, x2, y2, z2);
      attr.needsUpdate = true;
    };

    setSeg(fwdGeo, x, y, z, x + fx * 5.0, y, z + fz * 5.0);
    setSeg(velGeo, x, y, z, x + vx * 0.18, y, z + vz * 0.18);
    setSeg(latGeo, x, y, z, x + rx * vL * 0.35, y, z + rz * vL * 0.35);

    // Guardrail contact normal vector (visible during barrier contact)
    if (st.barrierContactSide !== 0) {
      setSeg(
        normGeo,
        x,
        carY + 0.85,
        z,
        x + st.lastBarrierNormalX * 3.8,
        carY + 0.85,
        z + st.lastBarrierNormalZ * 3.8,
      );
    } else {
      setSeg(normGeo, 0, -999, 0, 0, -999, 0);
    }

    // Oriented vehicle collision bounding box at road level
    const hw = veh.dimensions.bodyWidth * 0.5;
    const hl = veh.dimensions.bodyLength * 0.5;
    const by = carY + 0.35;
    const cFL = [x + fx * hl + lx * hw, z + fz * hl + lz * hw];
    const cFR = [x + fx * hl - lx * hw, z + fz * hl - lz * hw];
    const cRR = [x - fx * hl - lx * hw, z - fz * hl - lz * hw];
    const cRL = [x - fx * hl + lx * hw, z - fz * hl + lz * hw];
    const obbAttr = obbGeo.getAttribute('position') as BufferAttribute;
    obbAttr.setXYZ(0, cFL[0], by, cFL[1]);
    obbAttr.setXYZ(1, cFR[0], by, cFR[1]);
    obbAttr.setXYZ(2, cFR[0], by, cFR[1]);
    obbAttr.setXYZ(3, cRR[0], by, cRR[1]);
    obbAttr.setXYZ(4, cRR[0], by, cRR[1]);
    obbAttr.setXYZ(5, cRL[0], by, cRL[1]);
    obbAttr.setXYZ(6, cRL[0], by, cRL[1]);
    obbAttr.setXYZ(7, cFL[0], by, cFL[1]);
    obbAttr.needsUpdate = true;

    // Update 4 individual wheel contact markers color-coded by live wheel surface
    const contacts = computeVehicleWheelContacts(
      x,
      carY,
      z,
      yaw,
      st.trackIndex,
      veh,
      controller.track,
    );
    contacts.forEach((wc, idx) => {
      const m = wheelRefs.current[idx];
      if (!m) return;
      m.position.set(wc.x, wc.y + 0.14, wc.z);
      const mat = m.material as MeshBasicMaterial;
      mat.color.set(SURFACE_COLORS[wc.surface] ?? '#F4F0E8');
    });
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
      <lineSegments ref={normRef} geometry={normGeo} frustumCulled={false}>
        <lineBasicMaterial color="#38BDF8" />
      </lineSegments>
      <lineSegments ref={obbRef} geometry={obbGeo} frustumCulled={false}>
        <lineBasicMaterial color="#34D399" />
      </lineSegments>
      <lineSegments geometry={gutterGeo} frustumCulled={false}>
        <lineBasicMaterial color="#F59E0B" />
      </lineSegments>
      <lineSegments geometry={barrierGeo} frustumCulled={false}>
        <lineBasicMaterial color="#EF4444" />
      </lineSegments>
      {[0, 1, 2, 3].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            wheelRefs.current[idx] = el;
          }}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.16, 10, 10]} />
          <meshBasicMaterial color={new Color('#F4F0E8')} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
