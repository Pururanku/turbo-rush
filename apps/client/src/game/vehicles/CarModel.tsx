import { useRef } from 'react';
import { Html } from '@react-three/drei';
import type { Group, Mesh } from 'three';
import type { VehicleId } from '@turbo-rush/shared';
import { VEHICLE_DIMENSIONS } from './carGeometry';

export interface CarVisualProps {
  vehicleId: VehicleId;
  color: string;
  nickname?: string;
  showTag?: boolean;
  boosting?: boolean;
  wheelSpin?: number;
  steerAngle?: number;
}

export function CarVisual({
  vehicleId,
  color,
  nickname,
  showTag = false,
  boosting = false,
  steerAngle = 0,
}: CarVisualProps) {
  const dim = VEHICLE_DIMENSIONS[vehicleId];
  const flameRef = useRef<Mesh>(null);
  const wheelY = dim.wheelRadius;
  const bodyY = wheelY + dim.bodyHeight * 0.42;
  const frontZ = dim.length * 0.31;
  const rearZ = -dim.length * 0.32;
  const trackX = dim.width * 0.52;

  return (
    <group>
      {/* Main lower chassis */}
      <mesh position={[0, bodyY, 0]} castShadow>
        <boxGeometry args={[dim.width, dim.bodyHeight, dim.length]} />
        <meshStandardMaterial
          color={color}
          metalness={0.65}
          roughness={0.28}
          emissive={color}
          emissiveIntensity={0.14}
        />
      </mesh>

      {/* Sloped nose wedge */}
      <mesh
        position={[0, bodyY - dim.bodyHeight * 0.14, dim.length * 0.44]}
        rotation={[0.25, 0, 0]}
        castShadow
      >
        <boxGeometry args={[dim.width * 0.88, dim.bodyHeight * 0.55, 0.9]} />
        <meshStandardMaterial color="#0f1526" metalness={0.7} roughness={0.25} />
      </mesh>

      {/* Cockpit canopy */}
      <mesh
        position={[0, bodyY + dim.bodyHeight * 0.5 + dim.canopyHeight * 0.36, dim.canopyZ]}
        castShadow
      >
        <boxGeometry args={[dim.canopyWidth, dim.canopyHeight, dim.canopyLength]} />
        <meshStandardMaterial
          color="#0a1020"
          metalness={0.9}
          roughness={0.12}
          emissive="#00E5FF"
          emissiveIntensity={0.12}
        />
      </mesh>

      {/* Phantom dorsal fin */}
      {dim.hasFin && (
        <mesh position={[0, bodyY + dim.bodyHeight * 0.85, -dim.length * 0.24]}>
          <boxGeometry args={[0.12, 0.5, 1.4]} />
          <meshStandardMaterial color={color} metalness={0.6} roughness={0.3} />
        </mesh>
      )}

      {/* Rear spoiler */}
      <mesh position={[0, bodyY + dim.bodyHeight * 0.5 + dim.spoilerHeight, -dim.length * 0.44]}>
        <boxGeometry args={[dim.spoilerWidth, 0.1, 0.45]} />
        <meshStandardMaterial color="#0f1526" metalness={0.7} roughness={0.25} />
      </mesh>
      <mesh position={[-dim.spoilerWidth * 0.34, bodyY + dim.bodyHeight * 0.45, -dim.length * 0.44]}>
        <boxGeometry args={[0.1, dim.spoilerHeight, 0.25]} />
        <meshStandardMaterial color="#0f1526" />
      </mesh>
      <mesh position={[dim.spoilerWidth * 0.34, bodyY + dim.bodyHeight * 0.45, -dim.length * 0.44]}>
        <boxGeometry args={[0.1, dim.spoilerHeight, 0.25]} />
        <meshStandardMaterial color="#0f1526" />
      </mesh>

      {/* Headlights */}
      <mesh position={[dim.width * 0.32, bodyY, dim.length * 0.5 + 0.01]}>
        <boxGeometry args={[0.42, 0.14, 0.06]} />
        <meshBasicMaterial color="#F5F7FA" toneMapped={false} />
      </mesh>
      <mesh position={[-dim.width * 0.32, bodyY, dim.length * 0.5 + 0.01]}>
        <boxGeometry args={[0.42, 0.14, 0.06]} />
        <meshBasicMaterial color="#F5F7FA" toneMapped={false} />
      </mesh>

      {/* Emissive tail light bar */}
      <mesh position={[0, bodyY + 0.06, -dim.length * 0.5 - 0.02]}>
        <boxGeometry args={[dim.width * 0.86, 0.14, 0.08]} />
        <meshBasicMaterial color="#FF2E55" toneMapped={false} />
      </mesh>

      {/* Neon underglow strip */}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[dim.width * 0.82, 0.05, dim.length * 0.8]} />
        <meshBasicMaterial color={color} transparent opacity={0.75} toneMapped={false} />
      </mesh>

      {/* Nitro flame cone */}
      <mesh
        ref={flameRef}
        position={[0, bodyY - 0.05, -dim.length * 0.5 - (boosting ? 0.85 : 0.3)]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={boosting ? [1.2, 2.2, 1.2] : [0.001, 0.001, 0.001]}
      >
        <coneGeometry args={[0.42, 1.3, 10]} />
        <meshBasicMaterial color="#00E5FF" transparent opacity={0.85} toneMapped={false} />
      </mesh>

      {/* 4 Wheels */}
      {(
        [
          [trackX, wheelY, frontZ, true],
          [-trackX, wheelY, frontZ, true],
          [trackX, wheelY, rearZ, false],
          [-trackX, wheelY, rearZ, false],
        ] as const
      ).map(([x, y, z, isFront], idx) => (
        <group
          key={idx}
          position={[x, y, z]}
          rotation={[0, isFront ? steerAngle : 0, 0]}
        >
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[dim.wheelRadius, dim.wheelRadius, dim.wheelWidth, 12]} />
            <meshStandardMaterial color="#141820" roughness={0.85} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[dim.wheelRadius * 0.55, dim.wheelRadius * 0.55, dim.wheelWidth + 0.02, 8]}
            />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Optional remote player name tag */}
      {showTag && nickname && (
        <Html position={[0, 2.6, 0]} center distanceFactor={28}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#F5F7FA]/25 bg-[#080B14]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#F5F7FA]">
            {nickname}
          </div>
        </Html>
      )}
    </group>
  );
}

export function CarModelGroup({
  groupRef,
  ...props
}: CarVisualProps & { groupRef: React.RefObject<Group | null> }) {
  return (
    <group ref={groupRef}>
      <CarVisual {...props} />
    </group>
  );
}
