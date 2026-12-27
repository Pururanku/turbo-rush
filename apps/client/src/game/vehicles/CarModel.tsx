import { useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  Object3D,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type SpotLight,
} from 'three';
import type { CarState, TimeOfDay, VehicleId, VinylStyle } from '@turbo-rush/shared';
import {
  getHeadlightBeamTexture,
  getOutlineMaterial,
  getToonGradient4,
} from '../rendering/toonMaterials';
import {
  SCULPTED_CAR_SPECS,
  getCarBodyGeometry,
  getCarCabinGeometry,
} from './carBuilder';

export interface CarVisualProps {
  vehicleId: VehicleId;
  color: string;
  vinyl?: VinylStyle;
  nickname?: string;
  showTag?: boolean;
  isLocal?: boolean;
  timeOfDay?: TimeOfDay;
  outlinesEnabled?: boolean;
  headlightQuality?: 'low' | 'high';
  getLiveState?: () => {
    state: CarState;
    steerAngle: number;
    wheelSpin: number;
  } | null;
}

function AlloyWheel({
  radius,
  width,
  rimColor,
}: {
  radius: number;
  width: number;
  rimColor: string;
}) {
  return (
    <group>
      {/* Rubber tire */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, width, 16]} />
        <meshToonMaterial color="#181A1F" gradientMap={getToonGradient4()} />
      </mesh>
      {/* Recessed dark barrel */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.68, radius * 0.68, width + 0.015, 14]} />
        <meshStandardMaterial color="#252830" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* Alloy 5-spoke star */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          rotation={[(i * Math.PI * 2) / 5, 0, 0]}
          position={[0, 0, 0]}
        >
          <boxGeometry args={[width + 0.03, radius * 1.18, 0.055]} />
          <meshStandardMaterial color={rimColor} metalness={0.78} roughness={0.25} />
        </mesh>
      ))}
      {/* Center hubcap */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.18, radius * 0.18, width + 0.04, 10]} />
        <meshStandardMaterial color="#D92C32" metalness={0.5} roughness={0.35} />
      </mesh>
    </group>
  );
}

export function CarVisual({
  vehicleId,
  color,
  vinyl = 'two-tone',
  nickname,
  showTag = false,
  isLocal = false,
  timeOfDay = 'midnight',
  outlinesEnabled = true,
  headlightQuality = 'high',
  getLiveState,
}: CarVisualProps) {
  const spec = SCULPTED_CAR_SPECS[vehicleId];
  const bodyGeo = useMemo(() => getCarBodyGeometry(vehicleId), [vehicleId]);
  const cabinGeo = useMemo(() => getCarCabinGeometry(vehicleId), [vehicleId]);
  const beamTex = useMemo(() => getHeadlightBeamTexture(), []);
  const gradient4 = useMemo(() => getToonGradient4(), []);
  const outlineMat = useMemo(() => getOutlineMaterial(), []);

  const chassisRef = useRef<Group>(null);
  const wheelSpinRefs = useRef<(Group | null)[]>([]);
  const wheelSteerRefs = useRef<(Group | null)[]>([]);
  const brakeMatRef = useRef<MeshBasicMaterial>(null);
  const reverseMatRef = useRef<MeshBasicMaterial>(null);
  const flameRef = useRef<Mesh>(null);
  const popUpLeftRef = useRef<Group>(null);
  const popUpRightRef = useRef<Group>(null);
  const spotTarget = useMemo(() => {
    const obj = new Object3D();
    obj.position.set(0, 0.2, 28);
    return obj;
  }, []);
  const spotRef = useRef<SpotLight>(null);

  const halfL = spec.length / 2;
  const lightsOn = timeOfDay !== 'overcast';
  const rimColor = vehicleId === 'hachiro' ? '#D6D3CB' : vehicleId === 'kage' ? '#E2B45A' : '#E5E7EB';

  // Animate wheels, steering, body roll, pitch, brake/reverse lights, pop-up headlights, turbo flame
  const smoothRoll = useRef(0);
  const smoothPitch = useRef(0);
  const prevSpeed = useRef(0);
  const spinAngle = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const live = getLiveState?.();

    if (spotRef.current && spotRef.current.target !== spotTarget) {
      spotRef.current.target = spotTarget;
    }

    if (live && chassisRef.current) {
      const { state } = live;
      const speed = Math.hypot(state.vx, state.vz);
      const accelEst = (speed - prevSpeed.current) / Math.max(dt, 0.016);
      prevSpeed.current = speed;

      // Wheel rotation & front steering
      const dirSign = state.reversing ? -1 : 1;
      spinAngle.current += (speed / spec.wheelRadius) * dt * dirSign;
      for (let i = 0; i < 4; i++) {
        const w = wheelSpinRefs.current[i];
        if (w) w.rotation.x = spinAngle.current;
      }
      const steerVis = state.steerInput * 0.42;
      if (wheelSteerRefs.current[0]) wheelSteerRefs.current[0].rotation.y = steerVis;
      if (wheelSteerRefs.current[1]) wheelSteerRefs.current[1].rotation.y = steerVis;

      // Body roll during turning/drifting + pitch weight transfer + subtle road suspension
      const targetRoll = -state.yawRate * 0.055 * Math.min(speed / 20, 1.3) * (state.drifting ? 1.35 : 1);
      const targetPitch = Math.max(-0.045, Math.min(0.045, -accelEst * 0.0014));
      smoothRoll.current += (targetRoll - smoothRoll.current) * (1 - Math.exp(-dt * 12));
      smoothPitch.current += (targetPitch - smoothPitch.current) * (1 - Math.exp(-dt * 10));
      const bump = speed > 4 ? Math.sin(clock.elapsedTime * 22) * 0.012 : 0;

      chassisRef.current.rotation.z = smoothRoll.current;
      chassisRef.current.rotation.x = smoothPitch.current;
      chassisRef.current.position.y = bump;

      // Brake & reverse lights
      if (brakeMatRef.current) {
        brakeMatRef.current.color.set(state.braking ? '#FF1E28' : '#8C151B');
      }
      if (reverseMatRef.current) {
        reverseMatRef.current.color.set(state.reversing ? '#FFFDF5' : '#3A3A3A');
      }

      // Turbo boost exhaust flame burst
      if (flameRef.current) {
        const boosting = state.boostTimer > 0 || (state.nitroCooldown > 0.65 && speed > 15);
        if (boosting) {
          const flicker = 0.85 + Math.sin(clock.elapsedTime * 48) * 0.25;
          flameRef.current.scale.set(0.95, 1.45 * flicker, 0.95);
          flameRef.current.visible = true;
        } else {
          flameRef.current.visible = false;
        }
      }
    } else if (flameRef.current) {
      flameRef.current.visible = false;
    }

    // Pop-up headlights angle on Hachiro
    const popPitch = lightsOn ? -0.35 : 0.0;
    if (popUpLeftRef.current) popUpLeftRef.current.rotation.x = popPitch;
    if (popUpRightRef.current) popUpRightRef.current.rotation.x = popPitch;
  });

  const headlightColor = lightsOn ? '#FFF4D6' : '#8B929E';

  return (
    <group>
      {/* Dynamic suspension & body-roll chassis group */}
      <group ref={chassisRef}>
        {/* Sculpted automotive main body (crisp symmetrical cel-shaded paint) */}
        <mesh geometry={bodyGeo} castShadow receiveShadow>
          <meshToonMaterial color={color} gradientMap={gradient4} />
        </mesh>

        {/* Symmetrical 3D Vinyl Livery Trim Elements */}
        {vinyl === 'two-tone' && (
          <>
            {/* Classic JDM two-tone dark lower skirt & bumper wrap */}
            <mesh position={[0, 0.34, 0]}>
              <boxGeometry args={[spec.width + 0.03, 0.24, spec.length + 0.02]} />
              <meshToonMaterial color="#181B22" gradientMap={gradient4} />
            </mesh>
            {/* Crimson beltline pinstripe separating upper & lower tone */}
            <mesh position={[0, 0.47, 0]}>
              <boxGeometry args={[spec.width + 0.04, 0.04, spec.length + 0.03]} />
              <meshToonMaterial color="#D92C32" gradientMap={gradient4} />
            </mesh>
          </>
        )}
        {vinyl === 'racing-stripe' && (
          <>
            <mesh position={[0, spec.hoodY + 0.06, halfL * 0.45]}>
              <boxGeometry args={[0.38, 0.03, spec.length * 0.36]} />
              <meshToonMaterial color="#D92C32" gradientMap={gradient4} />
            </mesh>
            <mesh position={[0, spec.roofY + 0.072, -0.38]}>
              <boxGeometry args={[0.38, 0.025, 1.04]} />
              <meshToonMaterial color="#D92C32" gradientMap={gradient4} />
            </mesh>
          </>
        )}
        {vinyl === 'touge-club' && (
          <>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * (spec.width * 0.5 + 0.02), 0.52, -0.1]}>
                <boxGeometry args={[0.03, 0.14, spec.length * 0.62]} />
                <meshToonMaterial color="#181B22" gradientMap={gradient4} />
              </mesh>
            ))}
            {[-1, 1].map((side) => (
              <mesh key={`r-${side}`} position={[side * (spec.width * 0.5 + 0.025), 0.61, -0.1]}>
                <boxGeometry args={[0.03, 0.04, spec.length * 0.62]} />
                <meshToonMaterial color="#E9AA54" gradientMap={gradient4} />
              </mesh>
            ))}
          </>
        )}

        {/* Selective anime ink outline on lower body */}
        {outlinesEnabled && (
          <mesh geometry={bodyGeo} material={outlineMat} scale={[1.028, 1.035, 1.016]} />
        )}

        {/* Sculpted tinted greenhouse cabin */}
        <mesh geometry={cabinGeo} castShadow>
          <meshStandardMaterial
            color="#151E2E"
            metalness={0.82}
            roughness={0.14}
            emissive="#1C2940"
            emissiveIntensity={0.2}
          />
        </mesh>
        {outlinesEnabled && (
          <mesh geometry={cabinGeo} material={outlineMat} scale={[1.03, 1.03, 1.02]} />
        )}

        {/* Roof cap matching body color */}
        <mesh position={[0, spec.roofY + 0.045, -0.38]}>
          <boxGeometry args={[spec.width * 0.68, 0.04, 1.05]} />
          <meshToonMaterial color={color} gradientMap={gradient4} />
        </mesh>

        {/* Wide-body overfenders (Raijin) */}
        {spec.hasWideFenders &&
          [
            [spec.width * 0.5, 0.52, spec.frontAxleZ],
            [-spec.width * 0.5, 0.52, spec.frontAxleZ],
            [spec.width * 0.51, 0.54, spec.rearAxleZ],
            [-spec.width * 0.51, 0.54, spec.rearAxleZ],
          ].map(([x, y, z], i) => (
            <mesh key={i} position={[x, y, z]}>
              <boxGeometry args={[0.15, 0.36, 0.92]} />
              <meshToonMaterial color={color} gradientMap={gradient4} />
            </mesh>
          ))}

        {/* Front grille & intercooler air dam */}
        <mesh position={[0, 0.36, halfL + 0.01]}>
          <boxGeometry args={[spec.width * 0.72, 0.22, 0.08]} />
          <meshStandardMaterial color="#101216" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.35, halfL + 0.045]}>
          <boxGeometry args={[spec.width * 0.44, 0.14, 0.03]} />
          <meshStandardMaterial color="#9CA3AF" metalness={0.75} roughness={0.35} />
        </mesh>

        {/* Front splitter lip */}
        <mesh position={[0, 0.21, halfL + 0.06]}>
          <boxGeometry args={[spec.width * 0.96, 0.06, 0.24]} />
          <meshToonMaterial color="#181B22" gradientMap={gradient4} />
        </mesh>

        {/* Rear diffuser & license plate */}
        <mesh position={[0, 0.27, -halfL - 0.03]}>
          <boxGeometry args={[spec.width * 0.88, 0.18, 0.1]} />
          <meshToonMaterial color="#171920" gradientMap={gradient4} />
        </mesh>
        <mesh position={[0, 0.46, -halfL - 0.045]}>
          <boxGeometry args={[0.42, 0.18, 0.02]} />
          <meshBasicMaterial color="#F4F0E8" />
        </mesh>

        {/* Side mirrors */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * (spec.width * 0.48), spec.hoodY + 0.14, 0.42]}>
            <mesh>
              <boxGeometry args={[0.2, 0.11, 0.14]} />
              <meshToonMaterial color={color} gradientMap={gradient4} />
            </mesh>
          </group>
        ))}

        {/* Headlights: Hachiro retractable pop-ups vs flush sleek housings */}
        {spec.hasPopUpLights ? (
          <>
            <group ref={popUpLeftRef} position={[spec.width * 0.33, spec.hoodY - 0.04, halfL - 0.28]}>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.38, 0.16, 0.34]} />
                <meshToonMaterial color={color} gradientMap={gradient4} />
              </mesh>
              <mesh position={[0, 0.06, 0.175]}>
                <boxGeometry args={[0.32, 0.12, 0.03]} />
                <meshBasicMaterial color={headlightColor} toneMapped={false} />
              </mesh>
            </group>
            <group ref={popUpRightRef} position={[-spec.width * 0.33, spec.hoodY - 0.04, halfL - 0.28]}>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.38, 0.16, 0.34]} />
                <meshToonMaterial color={color} gradientMap={gradient4} />
              </mesh>
              <mesh position={[0, 0.06, 0.175]}>
                <boxGeometry args={[0.32, 0.12, 0.03]} />
                <meshBasicMaterial color={headlightColor} toneMapped={false} />
              </mesh>
            </group>
            {/* Amber front bumper turn-signal lamps */}
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * spec.width * 0.36, 0.47, halfL + 0.02]}>
                <boxGeometry args={[0.24, 0.07, 0.04]} />
                <meshBasicMaterial color="#E9AA54" toneMapped={false} />
              </mesh>
            ))}
          </>
        ) : (
          [-1, 1].map((side) => (
            <mesh key={side} position={[side * spec.width * 0.33, 0.56, halfL - 0.01]}>
              <boxGeometry args={[0.42, 0.12, 0.08]} />
              <meshBasicMaterial color={headlightColor} toneMapped={false} />
            </mesh>
          ))
        )}

        {/* Taillights (brake-reactive!) */}
        {spec.hasQuadTaillights ? (
          [-0.64, -0.34, 0.34, 0.64].map((x, idx) => (
            <mesh key={idx} position={[x, 0.68, -halfL - 0.03]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.11, 0.11, 0.05, 12]} />
              <meshBasicMaterial
                ref={idx === 0 ? brakeMatRef : undefined}
                color="#C92228"
                toneMapped={false}
              />
            </mesh>
          ))
        ) : (
          <>
            <mesh position={[spec.width * 0.31, 0.66, -halfL - 0.03]}>
              <boxGeometry args={[0.52, 0.14, 0.05]} />
              <meshBasicMaterial ref={brakeMatRef} color="#C92228" toneMapped={false} />
            </mesh>
            <mesh position={[-spec.width * 0.31, 0.66, -halfL - 0.03]}>
              <boxGeometry args={[0.52, 0.14, 0.05]} />
              <meshBasicMaterial color="#C92228" toneMapped={false} />
            </mesh>
          </>
        )}

        {/* Reverse light strip */}
        <mesh position={[0, 0.66, -halfL - 0.032]}>
          <boxGeometry args={[0.32, 0.07, 0.04]} />
          <meshBasicMaterial ref={reverseMatRef} color="#3A3A3A" />
        </mesh>

        {/* Rear spoiler / GT wing */}
        <mesh position={[0, spec.spoilerY, spec.spoilerZ]}>
          <boxGeometry args={[spec.spoilerWidth, 0.07, spec.hasGtWing ? 0.36 : 0.28]} />
          <meshToonMaterial color={spec.hasGtWing ? '#181B22' : color} gradientMap={gradient4} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * spec.spoilerWidth * 0.36, spec.spoilerY - 0.13, spec.spoilerZ]}
          >
            <boxGeometry args={[0.08, 0.26, 0.18]} />
            <meshToonMaterial color="#181B22" gradientMap={gradient4} />
          </mesh>
        ))}

        {/* Angled muffler exhaust tip(s) */}
        {(spec.hasDualExhaust ? [-0.52, 0.52] : [0.54]).map((exX, i) => (
          <mesh
            key={i}
            position={[exX, 0.24, -halfL - 0.08]}
            rotation={[Math.PI / 2, 0, 0.08]}
          >
            <cylinderGeometry args={[0.065, 0.075, 0.22, 10]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.85} roughness={0.2} />
          </mesh>
        ))}

        {/* Brief turbo backfire exhaust flame */}
        <mesh
          ref={flameRef}
          visible={false}
          position={[spec.hasDualExhaust ? -0.52 : 0.54, 0.24, -halfL - 0.48]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <coneGeometry args={[0.14, 0.72, 8]} />
          <meshBasicMaterial color="#F59E0B" transparent opacity={0.9} toneMapped={false} />
        </mesh>

        {/* Cinematic Headlight Beams (soft additive fade cones + real SpotLight for local car) */}
        {lightsOn && (
          <>
            <primitive object={spotTarget} />
            {isLocal && headlightQuality === 'high' && (
              <spotLight
                ref={spotRef}
                position={[0, 1.05, halfL + 0.15]}
                angle={0.62}
                penumbra={0.65}
                intensity={210}
                distance={78}
                decay={1.35}
                color="#FFF3D6"
              />
            )}
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * spec.width * 0.33, 0.42, halfL + 5.8]}
                rotation={[-Math.PI / 2 - 0.06, 0, 0]}
              >
                <coneGeometry args={[1.35, 11.5, 14, 1, true]} />
                <meshBasicMaterial
                  map={beamTex}
                  transparent
                  opacity={isLocal ? 0.55 : 0.42}
                  blending={AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </>
        )}
      </group>

      {/* 4 Detailed Alloy Wheels (independent of chassis body roll) */}
      {(
        [
          [spec.trackHalfX, spec.wheelRadius, spec.frontAxleZ, true],
          [-spec.trackHalfX, spec.wheelRadius, spec.frontAxleZ, true],
          [spec.trackHalfX, spec.wheelRadius, spec.rearAxleZ, false],
          [-spec.trackHalfX, spec.wheelRadius, spec.rearAxleZ, false],
        ] as const
      ).map(([x, y, z, isFront], idx) => (
        <group
          key={idx}
          position={[x, y, z]}
          ref={(el) => {
            if (isFront) wheelSteerRefs.current[idx] = el;
          }}
        >
          <group
            ref={(el) => {
              wheelSpinRefs.current[idx] = el;
            }}
          >
            <AlloyWheel radius={spec.wheelRadius} width={spec.wheelWidth} rimColor={rimColor} />
          </group>
        </group>
      ))}

      {/* Clean driver tag for remote opponents */}
      {showTag && nickname && (
        <Html position={[0, 2.25, 0]} center distanceFactor={28}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#F4F0E8]/30 bg-[#15171B]/85 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#F4F0E8]">
            {nickname}
          </div>
        </Html>
      )}
    </group>
  );
}
