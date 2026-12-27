import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import type { Group } from 'three';
import { useAppStore } from '../../stores/useAppStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { CarVisual } from '../vehicles/CarModel';

function ShowcaseScene() {
  const carRef = useRef<Group>(null);
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  useFrame(({ clock }, delta) => {
    if (!carRef.current) return;
    if (!reducedMotion) {
      carRef.current.rotation.y += delta * 0.35;
      carRef.current.position.y = Math.sin(clock.elapsedTime * 1.4) * 0.04;
    }
  });

  return (
    <>
      <color attach="background" args={['#080B14']} />
      <fog attach="fog" args={['#080B14', 18, 70]} />
      <hemisphereLight args={['#7DD3FC', '#1e293b', 1.25]} />
      <directionalLight position={[6, 12, 10]} intensity={1.65} color="#F0F9FF" />
      <pointLight position={[-6, 4, -5]} intensity={22} color="#8B5CF6" />
      <pointLight position={[6, 3, 6]} intensity={18} color="#00E5FF" />

      <Stars radius={90} depth={30} count={1200} factor={2.5} fade />

      {/* Rotating neon showcase platform */}
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <cylinderGeometry args={[4.4, 4.7, 0.3, 40]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.15, 4.35, 48]} />
        <meshBasicMaterial color="#00E5FF" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.4, 3.48, 48]} />
        <meshBasicMaterial color="#8B5CF6" toneMapped={false} />
      </mesh>

      {/* Distant stylized cityscape ring */}
      {Array.from({ length: 24 }, (_, i) => {
        const ang = (i / 24) * Math.PI * 2;
        const r = 34 + (i % 3) * 6;
        const h = 8 + ((i * 7) % 18);
        return (
          <mesh
            key={i}
            position={[Math.cos(ang) * r, h / 2 - 2, Math.sin(ang) * r]}
          >
            <boxGeometry args={[3.2, h, 3.2]} />
            <meshStandardMaterial
              color="#0d1324"
              emissive={i % 2 === 0 ? '#00E5FF' : '#8B5CF6'}
              emissiveIntensity={0.14}
            />
          </mesh>
        );
      })}

      <group ref={carRef} position={[1.4, 0, 0]}>
        <CarVisual vehicleId={vehicleId} color={color} boosting={false} />
      </group>
    </>
  );
}

export function MenuBackground() {
  return (
    <div className="pointer-events-none fixed inset-0">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [4.2, 2.7, 7.6], fov: 46 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <ShowcaseScene />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-r from-[#080B14]/88 via-[#080B14]/45 to-transparent" />
    </div>
  );
}
