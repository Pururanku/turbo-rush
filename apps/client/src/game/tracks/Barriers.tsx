import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  Object3D,
  Vector2,
} from 'three';
import type { BuiltTrack } from '@turbo-rush/shared';
import { getGuardrailPbrSet } from '../assets/pbrTextures';

interface RailSeg {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  len: number;
}

interface PostInst {
  x: number;
  y: number;
  z: number;
  yaw: number;
  isAmber: boolean;
}

/** Build an authentic corrugated W-beam Japanese steel highway guardrail segment (1m unit length along Z) */
function createWBeamSegmentGeometry(): BufferGeometry {
  // Cross-section points [x_depth, y_height] of a real W-beam corrugated rail
  const profile: [number, number][] = [
    [-0.08, -0.17],
    [0.06, -0.15],
    [0.09, -0.09],
    [0.01, -0.02],
    [0.01, 0.02],
    [0.09, 0.09],
    [0.06, 0.15],
    [-0.08, 0.17],
    [-0.09, 0.11],
    [-0.04, 0.0],
    [-0.09, -0.11],
    [-0.08, -0.17],
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = profile.length;

  for (let zi = 0; zi < 2; zi++) {
    const z = zi === 0 ? -0.5 : 0.5;
    for (let p = 0; p < n; p++) {
      positions.push(profile[p][0], profile[p][1], z);
      uvs.push(zi, p / (n - 1));
    }
  }
  for (let p = 0; p < n - 1; p++) {
    const a = p;
    const b = p + 1;
    const c = n + p;
    const d = n + p + 1;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Galvanized PBR corrugated W-beam Japanese mountain guardrails,
 * flanged steel posts, and reflective corner delineators following exact 3D road elevation.
 */
export function Barriers({ track }: { track: BuiltTrack }) {
  const railRef = useRef<InstancedMesh>(null);
  const postRef = useRef<InstancedMesh>(null);
  const reflRef = useRef<InstancedMesh>(null);
  const guardrailPbr = useMemo(() => getGuardrailPbrSet(), []);
  const wBeamGeo = useMemo(() => createWBeamSegmentGeometry(), []);

  const { rails, posts } = useMemo(() => {
    const railList: RailSeg[] = [];
    const postList: PostInst[] = [];
    const samples = track.samples;
    const count = samples.length;
    // Align W-beam inner face 1:1 with authoritative physics track.barrierOffset (halfWidth + 0.65m)
    const offset = (track.barrierOffset ?? track.halfWidth + 0.65) + 0.08;
    const step = 2;
    const maxI = track.isClosed ? count : count - step;

    for (let i = 0; i < maxI; i += step) {
      const a = samples[i];
      const b = samples[(i + step) % count];
      for (const side of [-1, 1]) {
        const ax = a.x + a.nx * offset * side;
        const ay = a.y - Math.sin(a.banking) * offset * side;
        const az = a.z + a.nz * offset * side;

        const bx = b.x + b.nx * offset * side;
        const by = b.y - Math.sin(b.banking) * offset * side;
        const bz = b.z + b.nz * offset * side;

        const dx = bx - ax;
        const dy = by - ay;
        const dz = bz - az;
        const horizLen = Math.hypot(dx, dz);
        const len3D = Math.hypot(dx, dy, dz);
        if (len3D < 0.01) continue;

        const yaw = Math.atan2(dx, dz);
        const pitch = Math.atan2(dy, Math.max(0.001, horizLen));
        railList.push({
          x: (ax + bx) * 0.5,
          y: (ay + by) * 0.5 + 0.68,
          z: (az + bz) * 0.5,
          yaw,
          pitch,
          len: len3D + 0.14,
        });

        if ((i / step) % 2 === 0) {
          postList.push({
            x: ax + a.nx * 0.14 * side,
            y: ay + 0.36,
            z: az + a.nz * 0.14 * side,
            yaw,
            isAmber: Math.abs(a.curvature) > 0.0085,
          });
        }
      }
    }
    return { rails: railList, posts: postList };
  }, [track]);

  useEffect(() => {
    const dummy = new Object3D();
    dummy.rotation.order = 'YXZ';
    const col = new Color();

    if (railRef.current) {
      rails.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(-r.pitch, r.yaw, 0);
        dummy.scale.set(1, 1, r.len);
        dummy.updateMatrix();
        railRef.current?.setMatrixAt(i, dummy.matrix);
      });
      railRef.current.instanceMatrix.needsUpdate = true;
    }

    if (postRef.current && reflRef.current) {
      posts.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, p.y + 0.54, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        reflRef.current?.setMatrixAt(i, dummy.matrix);

        col.set(p.isAmber ? '#F5A623' : '#F4F2EA');
        reflRef.current?.setColorAt(i, col);
      });
      postRef.current.instanceMatrix.needsUpdate = true;
      reflRef.current.instanceMatrix.needsUpdate = true;
      if (reflRef.current.instanceColor) reflRef.current.instanceColor.needsUpdate = true;
    }
  }, [rails, posts]);

  return (
    <group>
      {/* Galvanized PBR W-Beam Steel Guardrails */}
      <instancedMesh
        key={`wbeam-${rails.length}`}
        ref={railRef}
        geometry={wBeamGeo}
        args={[undefined, undefined, rails.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={guardrailPbr.map}
          normalMap={guardrailPbr.normalMap}
          normalScale={new Vector2(0.95, 0.95)}
          roughnessMap={guardrailPbr.roughnessMap}
          color="#DCDAD4"
          metalness={0.68}
          roughness={0.48}
          envMapIntensity={1.15}
        />
      </instancedMesh>

      {/* Galvanized H-beam Support Posts */}
      <instancedMesh
        key={`posts-${posts.length}`}
        ref={postRef}
        args={[undefined, undefined, posts.length]}
      >
        <boxGeometry args={[0.11, 1.15, 0.12]} />
        <meshStandardMaterial color="#737B88" metalness={0.72} roughness={0.46} />
      </instancedMesh>

      {/* High-visibility Cat's-Eye Roadside Reflectors */}
      <instancedMesh
        key={`refl-${posts.length}`}
        ref={reflRef}
        args={[undefined, undefined, posts.length]}
      >
        <boxGeometry args={[0.15, 0.08, 0.15]} />
        <meshStandardMaterial
          color="#FFFFFF"
          emissive="#F5B84A"
          emissiveIntensity={1.45}
          roughness={0.2}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}
