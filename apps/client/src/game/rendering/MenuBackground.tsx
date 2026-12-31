import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Object3D,
  Vector2,
} from 'three';
import { useAppStore } from '../../stores/useAppStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  getAsphaltPbrSet,
  getFoliageTexture,
  getGuardrailPbrSet,
  getSmokePuffTexture,
} from '../assets/pbrTextures';
import { CarVisual } from '../vehicles/CarModel';
import { Effects } from './Effects';
import { SceneEnvironment } from './SceneEnvironment';

/** Build an organic continuous distant mountain ridge backdrop for the menu overlook */
function createOverlookMountainRidgeGeo(zDist: number, spanX: number, baseH: number, seed: number) {
  const segs = 64;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * spanX;
    const h =
      baseH +
      Math.sin(t * Math.PI * 3.2 + seed) * 14 +
      Math.cos(t * Math.PI * 7.5 - seed * 1.4) * 7.5 +
      Math.sin(t * Math.PI * 15 + seed * 2.1) * 3.2;
    positions.push(x, -18, zDist);
    positions.push(x, h, zDist - 6);
    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Semi-realistic moonlit Kuroyama Mountain Overlook for the Main Menu:
 * - Sculpted PBR clearcoat GLB tuner car parked heroically on damp mountain asphalt
 * - HDR PMREM sky & lamp reflections, galvanized steel guardrail, warm cobra-head streetlamp
 * - Botanical Japanese cedar & pine trees, organic mountain ridge silhouettes & distant valley town lights
 */
function OverlookScene() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const wheelStyle = useAppStore((s) => s.wheelStyle);
  const spoilerStyle = useAppStore((s) => s.spoilerStyle);
  const headlightTint = useAppStore((s) => s.headlightTint);
  const customization = useAppStore((s) => s.customization);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const renderStyle = useSettingsStore((s) => s.renderStyle);

  const asphaltPbr = useMemo(() => getAsphaltPbrSet(8), []);
  const guardrailPbr = useMemo(() => getGuardrailPbrSet(), []);
  const cedarTex = useMemo(() => getFoliageTexture('cedar'), []);
  const pineTex = useMemo(() => getFoliageTexture('pine'), []);
  const glowTex = useMemo(() => getSmokePuffTexture(), []);
  const nearRidgeGeo = useMemo(() => createOverlookMountainRidgeGeo(-54, 170, 18, 0.8), []);
  const farRidgeGeo = useMemo(() => createOverlookMountainRidgeGeo(-82, 230, 30, 2.7), []);

  const townRef = useRef<InstancedMesh>(null);

  const townLights = useMemo(() => {
    const out: { x: number; y: number; z: number; col: string }[] = [];
    const palette = ['#F7DDA2', '#E9AA54', '#FFF5E0', '#E27D60'];
    let seed = 86;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 110; i++) {
      out.push({
        x: -44 + rng() * 96,
        y: -14 - rng() * 7,
        z: -42 - rng() * 58,
        col: palette[Math.floor(rng() * palette.length)],
      });
    }
    return out;
  }, []);

  useEffect(() => {
    if (!townRef.current) return;
    const dummy = new Object3D();
    const tmpColor = new Color();
    townLights.forEach((l, i) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.scale.set(0.32, 0.22, 0.32);
      dummy.updateMatrix();
      townRef.current?.setMatrixAt(i, dummy.matrix);
      tmpColor.set(l.col);
      townRef.current?.setColorAt(i, tmpColor);
    });
    townRef.current.instanceMatrix.needsUpdate = true;
    if (townRef.current.instanceColor) townRef.current.instanceColor.needsUpdate = true;
  }, [townLights]);

  useFrame(({ camera, clock }) => {
    if (!reducedMotion) {
      const t = clock.elapsedTime * 0.14;
      camera.position.set(
        4.1 + Math.sin(t) * 0.85,
        1.78 + Math.cos(t * 0.7) * 0.1,
        6.15 + Math.cos(t) * 0.65,
      );
      camera.lookAt(1.05, 0.72, -0.15);
    }
  });

  return (
    <>
      <color attach="background" args={['#0E1729']} />
      <fog attach="fog" args={['#121E33', 20, 105]} />

      {/* Full HDR PMREM Sky Reflections & Soft Directional Moonlight */}
      <SceneEnvironment mode="midnight" weather="clear" />

      {/* Warm Japanese sodium streetlamp key accent over the parked car */}
      <pointLight position={[4.5, 5.1, -3.4]} intensity={34} distance={24} decay={1.6} color="#F7BA63" />
      <pointLight position={[-3.2, 2.2, 4.5]} intensity={10} distance={16} decay={1.8} color="#9AC4F8" />

      <Stars radius={125} depth={32} count={1300} factor={2.3} fade />

      {/* Moon over the distant mountain range */}
      <mesh position={[24, 21, -70]}>
        <sphereGeometry args={[3.2, 24, 24]} />
        <meshBasicMaterial color="#F8F3E4" toneMapped={false} />
      </mesh>

      {/* PBR Weathered Mountain Overlook Asphalt Turnout */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[32, 20]} />
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={new Vector2(0.8, 0.8)}
          roughnessMap={asphaltPbr.wetRoughnessMap}
          roughness={0.78}
          metalness={0.14}
          envMapIntensity={1.25}
        />
      </mesh>

      {/* Galvanized PBR Steel Overlook Guardrail */}
      <group position={[0, 0, -5.2]}>
        <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
          <boxGeometry args={[28, 0.34, 0.14]} />
          <meshStandardMaterial
            map={guardrailPbr.map}
            normalMap={guardrailPbr.normalMap}
            roughnessMap={guardrailPbr.roughnessMap}
            color="#DAD8D2"
            metalness={0.74}
            roughness={0.44}
          />
        </mesh>
        {[-12, -9, -6, -3, 0, 3, 6, 9, 12].map((px) => (
          <group key={px} position={[px, 0.44, -0.09]}>
            <mesh>
              <boxGeometry args={[0.11, 0.92, 0.12]} />
              <meshStandardMaterial color="#6D7480" metalness={0.75} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.44, 0.08]}>
              <boxGeometry args={[0.14, 0.07, 0.05]} />
              <meshStandardMaterial
                color="#F5A623"
                emissive="#F5A623"
                emissiveIntensity={1.6}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Tapered Japanese Roadside Sodium Streetlamp */}
      <group position={[5.5, 0, -5.0]}>
        <mesh position={[0, 3.2, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.14, 6.4, 12]} />
          <meshStandardMaterial color="#5E636B" metalness={0.62} roughness={0.48} />
        </mesh>
        <mesh position={[-0.78, 5.8, 0.42]} rotation={[0, 0, 0.25]}>
          <cylinderGeometry args={[0.038, 0.048, 1.85, 8]} />
          <meshStandardMaterial color="#5E636B" metalness={0.72} roughness={0.42} />
        </mesh>
        <mesh position={[-1.45, 5.98, 0.52]}>
          <boxGeometry args={[0.56, 0.12, 0.3]} />
          <meshStandardMaterial color="#3E444D" metalness={0.75} roughness={0.38} />
        </mesh>
        <mesh position={[-1.45, 5.9, 0.52]}>
          <boxGeometry args={[0.42, 0.07, 0.22]} />
          <meshStandardMaterial
            color="#FFD584"
            emissive="#F7B34B"
            emissiveIntensity={3.4}
            toneMapped={false}
          />
        </mesh>
        {/* Warm asphalt sodium light pool */}
        <mesh position={[-1.6, 0.03, 0.9]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[10.5, 10.5]} />
          <meshBasicMaterial
            map={glowTex}
            color="#F5B258"
            transparent
            opacity={0.28}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Botanical Japanese Cedar & Pine Trees framing the mountain overlook (ZERO cones!) */}
      {[
        { pos: [-7.8, -1.6, -7.8] as [number, number, number], s: 8.6, tex: cedarTex },
        { pos: [-4.4, -2.4, -9.2] as [number, number, number], s: 7.4, tex: pineTex },
        { pos: [8.4, -2.0, -8.2] as [number, number, number], s: 9.2, tex: cedarTex },
        { pos: [11.6, -3.0, -10.8] as [number, number, number], s: 10.4, tex: pineTex },
      ].map((t, i) => (
        <group key={i} position={t.pos}>
          {[0, Math.PI / 3, (Math.PI * 2) / 3].map((rot, k) => (
            <mesh key={k} position={[0, t.s * 0.5, 0]} rotation={[0, rot + i * 0.5, 0]}>
              <planeGeometry args={[t.s * 0.72, t.s]} />
              <meshStandardMaterial
                map={t.tex}
                color="#7B9E8E"
                alphaTest={0.4}
                roughness={0.86}
                side={DoubleSide}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Organic Continuous Layered Mountain Ridges (ZERO 6-sided pyramids!) */}
      <mesh geometry={nearRidgeGeo}>
        <meshStandardMaterial color="#162436" roughness={0.96} side={DoubleSide} />
      </mesh>
      <mesh geometry={farRidgeGeo}>
        <meshStandardMaterial color="#1D2E46" roughness={0.98} side={DoubleSide} />
      </mesh>

      {/* Sparkling valley town lights far below the pass */}
      <instancedMesh ref={townRef} args={[undefined, undefined, townLights.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Sculpted GLB Player Car angled heroically at the mountain overlook */}
      <group position={[1.45, 0, -0.35]} rotation={[0, -0.6, 0]}>
        <CarVisual
          vehicleId={vehicleId}
          color={color}
          vinyl={vinyl}
          wheelStyle={wheelStyle}
          spoilerStyle={spoilerStyle}
          headlightTint={headlightTint}
          customization={customization}
          isLocal={true}
          timeOfDay="midnight"
          renderStyle={renderStyle}
          headlightQuality="high"
        />
      </group>

      <Effects />
    </>
  );
}

export function MenuBackground() {
  return (
    <div className="pointer-events-none fixed inset-0">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [4.2, 1.82, 6.2], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      >
        <OverlookScene />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0E1117]/88 via-[#0E1117]/38 to-transparent" />
    </div>
  );
}
