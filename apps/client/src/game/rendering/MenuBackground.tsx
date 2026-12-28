import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { Color, InstancedMesh, Object3D } from 'three';
import { useAppStore } from '../../stores/useAppStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getAsphaltTexture } from '../tracks/textures';
import { CarVisual } from '../vehicles/CarModel';
import { getToonGradient3 } from './toonMaterials';

/**
 * Dramatic moonlit Kuroyama Mountain Overlook scene for the Main Menu:
 * - Sculpted JDM tuner car parked at a paved mountain turnout with headlights on
 * - Weathered steel guardrail, warm roadside lamp, pine silhouettes, distant valley town lights
 * - Slow cinematic camera orbit
 */
function OverlookScene() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const wheelStyle = useAppStore((s) => s.wheelStyle);
  const spoilerStyle = useAppStore((s) => s.spoilerStyle);
  const headlightTint = useAppStore((s) => s.headlightTint);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const toonOutlines = useSettingsStore((s) => s.toonOutlines);

  const asphalt = useMemo(() => getAsphaltTexture(), []);
  const gradient3 = useMemo(() => getToonGradient3(), []);
  const townRef = useRef<InstancedMesh>(null);

  // Distant sparkling valley town lights far below the mountain pass
  const townLights = useMemo(() => {
    const out: { x: number; y: number; z: number; col: string }[] = [];
    const palette = ['#F4D89E', '#E9AA54', '#F4F0E8', '#D96B52'];
    let seed = 86;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 95; i++) {
      out.push({
        x: -38 + rng() * 84,
        y: -14 - rng() * 7,
        z: -42 - rng() * 58,
        col: palette[Math.floor(rng() * palette.length)],
      });
    }
    return out;
  }, []);

  const dummy = useMemo(() => new Object3D(), []);
  const tmpColor = useMemo(() => new Color(), []);
  const townInit = useRef(false);

  useFrame(({ camera, clock }) => {
    if (!townInit.current && townRef.current) {
      townInit.current = true;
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
    }

    if (!reducedMotion) {
      const t = clock.elapsedTime * 0.16;
      camera.position.set(4.1 + Math.sin(t) * 0.9, 1.85 + Math.cos(t * 0.7) * 0.12, 6.2 + Math.cos(t) * 0.7);
      camera.lookAt(1.05, 0.75, 0.2);
    }
  });

  return (
    <>
      <color attach="background" args={['#111A2E']} />
      <fog attach="fog" args={['#131E34', 18, 95]} />

      <hemisphereLight args={['#88A7D4', '#1E2A26', 1.15]} />
      <directionalLight position={[10, 16, 12]} intensity={1.45} color="#DCEBFF" />
      <pointLight position={[5.2, 5.2, -3.5]} intensity={24} distance={22} color="#F2B866" />

      <Stars radius={120} depth={30} count={1100} factor={2.2} fade />

      {/* Moon over the distant peaks */}
      <mesh position={[24, 21, -68]}>
        <sphereGeometry args={[3.4, 16, 16]} />
        <meshBasicMaterial color="#F7F1DF" toneMapped={false} />
      </mesh>

      {/* Mountain overlook asphalt turnout */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 18]} />
        <meshStandardMaterial map={asphalt} roughness={0.85} />
      </mesh>

      {/* Weathered steel overlook guardrail */}
      <group position={[0, 0, -5.2]}>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[24, 0.34, 0.16]} />
          <meshToonMaterial color="#D6D3CB" gradientMap={gradient3} />
        </mesh>
        {[-9, -6, -3, 0, 3, 6, 9].map((px) => (
          <mesh key={px} position={[px, 0.45, -0.08]}>
            <cylinderGeometry args={[0.06, 0.06, 0.9, 6]} />
            <meshToonMaterial color="#6B7280" gradientMap={gradient3} />
          </mesh>
        ))}
      </group>

      {/* Warm Japanese roadside streetlamp overlooking the turnout */}
      <group position={[5.6, 0, -5.0]}>
        <mesh position={[0, 3.2, 0]}>
          <cylinderGeometry args={[0.1, 0.14, 6.4, 7]} />
          <meshToonMaterial color="#4A453F" gradientMap={gradient3} />
        </mesh>
        <mesh position={[-0.75, 5.8, 0.4]} rotation={[0, 0, 0.25]}>
          <boxGeometry args={[1.7, 0.08, 0.08]} />
          <meshToonMaterial color="#4A453F" gradientMap={gradient3} />
        </mesh>
        <mesh position={[-1.4, 5.95, 0.5]}>
          <boxGeometry args={[0.45, 0.14, 0.28]} />
          <meshBasicMaterial color="#F5C16C" toneMapped={false} />
        </mesh>
      </group>

      {/* Pine silhouettes framing the overlook */}
      {[
        [-8.5, -1.5, -7.8, 1.15],
        [-5.2, -2.5, -9.2, 0.95],
        [8.4, -2.0, -8.0, 1.2],
        [11.2, -3.0, -10.5, 1.35],
      ].map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={[s, s, s]}>
          <mesh position={[0, 2.2, 0]}>
            <cylinderGeometry args={[0.22, 0.34, 4.4, 6]} />
            <meshToonMaterial color="#3A2D25" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 5.5, 0]}>
            <coneGeometry args={[2.2, 5.6, 7]} />
            <meshToonMaterial color="#1D332B" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 8.2, 0]}>
            <coneGeometry args={[1.6, 4.5, 7]} />
            <meshToonMaterial color="#243E34" gradientMap={gradient3} />
          </mesh>
        </group>
      ))}

      {/* Layered distant mountain ridge silhouettes */}
      {[
        [-32, -8, -58, 28, 36],
        [-2, -10, -72, 38, 44],
        [34, -8, -62, 32, 40],
      ].map(([x, y, z, r, h], i) => (
        <mesh key={i} position={[x, y + h / 2, z]}>
          <coneGeometry args={[r, h, 6]} />
          <meshToonMaterial color={i === 1 ? '#152238' : '#1B2A42'} gradientMap={gradient3} />
        </mesh>
      ))}

      {/* Sparkling valley town lights far below */}
      <instancedMesh ref={townRef} args={[undefined, undefined, townLights.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Parked player retro JDM tuner car angled heroically at the overlook */}
      <group position={[1.45, 0, -0.4]} rotation={[0, -0.58, 0]}>
        <CarVisual
          vehicleId={vehicleId}
          color={color}
          vinyl={vinyl}
          wheelStyle={wheelStyle}
          spoilerStyle={spoilerStyle}
          headlightTint={headlightTint}
          isLocal={true}
          timeOfDay="midnight"
          outlinesEnabled={toonOutlines}
          headlightQuality="high"
        />
      </group>
    </>
  );
}

export function MenuBackground() {
  return (
    <div className="pointer-events-none fixed inset-0">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [4.2, 1.9, 6.4], fov: 44 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <OverlookScene />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-r from-[#15171B]/90 via-[#15171B]/42 to-transparent" />
    </div>
  );
}
