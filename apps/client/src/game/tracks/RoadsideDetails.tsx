import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, InstancedMesh, Object3D, SRGBColorSpace } from 'three';
import type { BuiltTrack, TimeOfDay } from '@turbo-rush/shared';
import { getSmokePuffTexture } from '../assets/pbrTextures';

function makeChevronTex(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#E9AA54';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#15171B';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(34, 18);
  ctx.lineTo(86, 64);
  ctx.lineTo(34, 110);
  ctx.stroke();
  ctx.strokeStyle = '#15171B';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeVendingFrontTex(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ECEAE2';
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#C9272D';
  ctx.fillRect(0, 0, 256, 54);
  ctx.fillStyle = '#FFF8EC';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KUROYAMA DRINKS', 128, 34);
  const colors = ['#D92C32', '#2E7D32', '#1976D2', '#E9AA54', '#5D4037', '#F4F0E8'];
  for (let row = 0; row < 3; row++) {
    const ry = 70 + row * 56;
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(18, ry, 220, 44);
    for (let c = 0; c < 7; c++) {
      ctx.fillStyle = colors[(row * 3 + c) % colors.length];
      ctx.fillRect(26 + c * 30, ry + 8, 18, 28);
    }
  }
  ctx.fillStyle = '#252932';
  ctx.fillRect(18, 250, 220, 112);
  ctx.fillStyle = '#111318';
  ctx.fillRect(32, 294, 192, 54);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * GPU-Instanced PBR Japanese mountain pass roadside infrastructure (~12 draw calls total!):
 * - Tapered concrete utility poles, steel crossarms & warm cobra-head sodium streetlamps + glow pools
 * - Convex safety traffic mirrors at tight hairpins
 * - Reflective chevron corner warning signs
 * - Detailed weathered wooden turnout shelter & glowing beverage vending machine
 */
export function RoadsideDetails({
  track,
  timeOfDay = 'midnight',
}: {
  track: BuiltTrack;
  timeOfDay?: TimeOfDay;
}) {
  const chevronTex = useMemo(() => makeChevronTex(), []);
  const vendingTex = useMemo(() => makeVendingFrontTex(), []);
  const lampGlowTex = useMemo(() => getSmokePuffTexture(), []);
  const lampsOn = timeOfDay === 'midnight' || timeOfDay === 'twilight';

  const poleMastRef = useRef<InstancedMesh>(null);
  const poleArmRef = useRef<InstancedMesh>(null);
  const lampBoomRef = useRef<InstancedMesh>(null);
  const lampBulbRef = useRef<InstancedMesh>(null);
  const lampGlowRef = useRef<InstancedMesh>(null);
  const chevPostRef = useRef<InstancedMesh>(null);
  const chevFaceRef = useRef<InstancedMesh>(null);
  const mirPostRef = useRef<InstancedMesh>(null);
  const mirHoodRef = useRef<InstancedMesh>(null);
  const mirDomeRef = useRef<InstancedMesh>(null);

  const { poles, lampPoles, mirrors, chevrons, shelters } = useMemo(() => {
    const samples = track.samples;
    const poleList: { x: number; y: number; z: number; yaw: number; hasLamp: boolean }[] = [];
    const mirrorList: { x: number; y: number; z: number; yaw: number }[] = [];
    const chevronList: { x: number; y: number; z: number; yaw: number }[] = [];
    const shelterList: { x: number; y: number; z: number; yaw: number }[] = [];

    const edge = track.halfWidth + 1.5;

    for (let i = 0; i < samples.length; i += 12) {
      const smp = samples[i];
      const yaw = Math.atan2(smp.htx, smp.htz);
      const bankDrop = Math.sin(smp.banking) * edge;

      poleList.push({
        x: smp.x + smp.nx * edge,
        y: smp.y - bankDrop,
        z: smp.z + smp.nz * edge,
        yaw,
        hasLamp: i % 24 === 0,
      });

      const curv = Math.abs(smp.curvature);
      if (curv > 0.008) {
        const side = smp.curvature > 0 ? -1 : 1;
        const lat = edge * side;
        chevronList.push({
          x: smp.x + smp.nx * lat,
          y: smp.y - Math.sin(smp.banking) * lat,
          z: smp.z + smp.nz * lat,
          yaw: yaw + (side > 0 ? Math.PI * 0.25 : -Math.PI * 0.25),
        });
      }

      if (curv > 0.011 && i % 24 === 0) {
        const side = smp.curvature > 0 ? -1 : 1;
        const lat = (edge + 0.5) * side;
        mirrorList.push({
          x: smp.x + smp.nx * lat,
          y: smp.y - Math.sin(smp.banking) * lat,
          z: smp.z + smp.nz * lat,
          yaw: yaw + Math.PI,
        });
      }
    }

    const turnoutIdx1 = Math.floor(samples.length * 0.28);
    const turnoutIdx2 = Math.floor(samples.length * 0.76);
    for (const idx of [turnoutIdx1, turnoutIdx2]) {
      const s = samples[idx];
      if (!s) continue;
      const lat = -(edge + 2.4);
      shelterList.push({
        x: s.x + s.nx * lat,
        y: s.y - Math.sin(s.banking) * lat,
        z: s.z + s.nz * lat,
        yaw: Math.atan2(s.htx, s.htz),
      });
    }

    return {
      poles: poleList,
      lampPoles: poleList.filter((p) => p.hasLamp),
      mirrors: mirrorList,
      chevrons: chevronList,
      shelters: shelterList,
    };
  }, [track]);

  useEffect(() => {
    const dummy = new Object3D();
    dummy.rotation.order = 'YXZ';

    if (poleMastRef.current && poleArmRef.current) {
      poles.forEach((p, i) => {
        dummy.position.set(p.x, p.y + 4.1, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMastRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, p.y + 7.6, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.updateMatrix();
        poleArmRef.current?.setMatrixAt(i, dummy.matrix);
      });
      poleMastRef.current.instanceMatrix.needsUpdate = true;
      poleArmRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampBoomRef.current && lampBulbRef.current) {
      lampPoles.forEach((p, i) => {
        const rx = Math.cos(p.yaw);
        const rz = -Math.sin(p.yaw);
        dummy.position.set(p.x - rx * 1.3, p.y + 6.75, p.z - rz * 1.3);
        dummy.rotation.set(0, p.yaw, -0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampBoomRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x - rx * 2.55, p.y + 6.98, p.z - rz * 2.55);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.updateMatrix();
        lampBulbRef.current?.setMatrixAt(i, dummy.matrix);

        if (lampGlowRef.current) {
          dummy.position.set(p.x - rx * 2.6, p.y + 0.06, p.z - rz * 2.6);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.updateMatrix();
          lampGlowRef.current.setMatrixAt(i, dummy.matrix);
        }
      });
      lampBoomRef.current.instanceMatrix.needsUpdate = true;
      lampBulbRef.current.instanceMatrix.needsUpdate = true;
      if (lampGlowRef.current) lampGlowRef.current.instanceMatrix.needsUpdate = true;
    }

    if (chevPostRef.current && chevFaceRef.current) {
      chevrons.forEach((c, i) => {
        dummy.position.set(c.x, c.y + 1.0, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chevPostRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.x, c.y + 2.05, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.updateMatrix();
        chevFaceRef.current?.setMatrixAt(i, dummy.matrix);
      });
      chevPostRef.current.instanceMatrix.needsUpdate = true;
      chevFaceRef.current.instanceMatrix.needsUpdate = true;
    }

    if (mirPostRef.current && mirHoodRef.current && mirDomeRef.current) {
      mirrors.forEach((m, i) => {
        dummy.position.set(m.x, m.y + 1.85, m.z);
        dummy.rotation.set(0, m.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mirPostRef.current?.setMatrixAt(i, dummy.matrix);

        const fx = Math.sin(m.yaw);
        const fz = Math.cos(m.yaw);
        dummy.position.set(m.x - fx * 0.04, m.y + 3.7, m.z - fz * 0.04);
        dummy.rotation.set(Math.PI / 2, m.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mirHoodRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(m.x + fx * 0.04, m.y + 3.7, m.z + fz * 0.04);
        dummy.rotation.set(0, m.yaw, 0);
        dummy.scale.set(1, 1, 0.25);
        dummy.updateMatrix();
        mirDomeRef.current?.setMatrixAt(i, dummy.matrix);
      });
      mirPostRef.current.instanceMatrix.needsUpdate = true;
      mirHoodRef.current.instanceMatrix.needsUpdate = true;
      mirDomeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [poles, lampPoles, chevrons, mirrors, lampsOn]);

  return (
    <group>
      {/* Instanced Utility Pole Masts & Crossarms (2 draw calls for entire mountain pass!) */}
      {poles.length > 0 && (
        <>
          <instancedMesh
            key={`pm-${poles.length}`}
            ref={poleMastRef}
            args={[undefined, undefined, poles.length]}
          >
            <cylinderGeometry args={[0.11, 0.18, 9.0, 9]} />
            <meshStandardMaterial color="#6D6A63" roughness={0.86} metalness={0.08} />
          </instancedMesh>
          <instancedMesh
            key={`pa-${poles.length}`}
            ref={poleArmRef}
            args={[undefined, undefined, poles.length]}
          >
            <boxGeometry args={[2.1, 0.11, 0.12]} />
            <meshStandardMaterial color="#4A4E57" metalness={0.68} roughness={0.48} />
          </instancedMesh>
        </>
      )}

      {/* Instanced Cobra-Head Sodium Streetlamps & Road Illumination Pools */}
      {lampPoles.length > 0 && (
        <>
          <instancedMesh
            key={`lb-${lampPoles.length}`}
            ref={lampBoomRef}
            args={[undefined, undefined, lampPoles.length]}
          >
            <cylinderGeometry args={[0.045, 0.055, 2.7, 7]} />
            <meshStandardMaterial color="#606772" metalness={0.75} roughness={0.42} />
          </instancedMesh>
          <instancedMesh
            key={`ll-${lampPoles.length}`}
            ref={lampBulbRef}
            args={[undefined, undefined, lampPoles.length]}
          >
            <boxGeometry args={[0.62, 0.12, 0.3]} />
            <meshStandardMaterial
              color={lampsOn ? '#FFD07A' : '#8A919C'}
              emissive={lampsOn ? '#F5A638' : '#000000'}
              emissiveIntensity={lampsOn ? 3.2 : 0}
              roughness={0.2}
              toneMapped={false}
            />
          </instancedMesh>
          {lampsOn && (
            <instancedMesh
              key={`lg-${lampPoles.length}`}
              ref={lampGlowRef}
              args={[undefined, undefined, lampPoles.length]}
            >
              <planeGeometry args={[12.5, 12.5]} />
              <meshBasicMaterial
                map={lampGlowTex}
                color="#F5B258"
                transparent
                opacity={0.26}
                blending={AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </instancedMesh>
          )}
        </>
      )}

      {/* Instanced Hairpin Chevron Warning Boards */}
      {chevrons.length > 0 && (
        <>
          <instancedMesh
            key={`cp-${chevrons.length}`}
            ref={chevPostRef}
            args={[undefined, undefined, chevrons.length]}
          >
            <cylinderGeometry args={[0.045, 0.05, 2.5, 7]} />
            <meshStandardMaterial color="#707884" metalness={0.75} roughness={0.42} />
          </instancedMesh>
          <instancedMesh
            key={`cf-${chevrons.length}`}
            ref={chevFaceRef}
            args={[undefined, undefined, chevrons.length]}
          >
            <boxGeometry args={[0.94, 0.94, 0.05]} />
            <meshStandardMaterial
              map={chevronTex}
              emissive="#E9AA54"
              emissiveIntensity={lampsOn ? 0.55 : 0.08}
              roughness={0.32}
              metalness={0.18}
            />
          </instancedMesh>
        </>
      )}

      {/* Instanced Japanese Convex Traffic Mirrors */}
      {mirrors.length > 0 && (
        <>
          <instancedMesh
            key={`mp-${mirrors.length}`}
            ref={mirPostRef}
            args={[undefined, undefined, mirrors.length]}
          >
            <cylinderGeometry args={[0.065, 0.075, 4.3, 8]} />
            <meshStandardMaterial color="#D9A03C" roughness={0.42} metalness={0.35} />
          </instancedMesh>
          <instancedMesh
            key={`mh-${mirrors.length}`}
            ref={mirHoodRef}
            args={[undefined, undefined, mirrors.length]}
          >
            <cylinderGeometry args={[0.56, 0.56, 0.14, 16]} />
            <meshStandardMaterial color="#C83428" roughness={0.38} metalness={0.25} />
          </instancedMesh>
          <instancedMesh
            key={`md-${mirrors.length}`}
            ref={mirDomeRef}
            args={[undefined, undefined, mirrors.length]}
          >
            <sphereGeometry args={[0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color="#F1F5F9"
              metalness={0.96}
              roughness={0.05}
              envMapIntensity={1.8}
            />
          </instancedMesh>
        </>
      )}

      {/* Detailed Rural Japanese Mountain Turnout Shelter & Illuminated Beverage Vending Machine */}
      {shelters.map((s, idx) => (
        <group key={`s-${idx}`} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
          <mesh position={[0, -0.05, 0]} receiveShadow>
            <boxGeometry args={[4.4, 0.4, 6.2]} />
            <meshStandardMaterial color="#52565E" roughness={0.9} metalness={0.05} />
          </mesh>
          <mesh position={[-1.4, 1.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 2.9, 4.4]} />
            <meshStandardMaterial color="#3B2E26" roughness={0.9} />
          </mesh>
          {[-2.1, 2.1].map((bz) => (
            <mesh key={bz} position={[0.95, 1.55, bz]} castShadow>
              <boxGeometry args={[0.18, 2.9, 0.18]} />
              <meshStandardMaterial color="#46352A" roughness={0.88} />
            </mesh>
          ))}
          <mesh position={[-0.2, 3.12, 0]} rotation={[0, 0, -0.14]} castShadow>
            <boxGeometry args={[3.4, 0.14, 5.2]} />
            <meshStandardMaterial color="#39444E" metalness={0.58} roughness={0.52} />
          </mesh>
          <mesh position={[-0.7, 0.55, -0.8]}>
            <boxGeometry args={[0.62, 0.08, 1.9]} />
            <meshStandardMaterial color="#5B4433" roughness={0.85} />
          </mesh>
          <group position={[-0.65, 1.15, 1.45]}>
            <mesh castShadow>
              <boxGeometry args={[0.88, 2.1, 1.18]} />
              <meshStandardMaterial color="#D8D6CE" roughness={0.38} metalness={0.28} />
            </mesh>
            <mesh position={[0.45, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[1.08, 1.94]} />
              <meshStandardMaterial
                map={vendingTex}
                emissive="#FFF3D6"
                emissiveMap={vendingTex}
                emissiveIntensity={lampsOn ? 1.1 : 0.25}
                roughness={0.22}
              />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
