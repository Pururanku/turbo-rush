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
import type {
  CarState,
  HeadlightTint,
  SpoilerStyle,
  TimeOfDay,
  VehicleId,
  VinylStyle,
  WheelStyle,
} from '@turbo-rush/shared';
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
  wheelStyle?: WheelStyle;
  spoilerStyle?: SpoilerStyle;
  headlightTint?: HeadlightTint;
  nickname?: string;
  showTag?: boolean;
  isLocal?: boolean;
  timeOfDay?: TimeOfDay;
  outlinesEnabled?: boolean;
  headlightQuality?: 'low' | 'high';
  hideForCockpit?: boolean;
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
  wheelStyle,
}: {
  radius: number;
  width: number;
  rimColor: string;
  wheelStyle: WheelStyle;
}) {
  const spokeCount = wheelStyle === 'mesh' ? 8 : wheelStyle === 'rally-gold' ? 6 : 5;
  const effectiveRim =
    wheelStyle === 'rally-gold'
      ? '#E9AA54'
      : wheelStyle === 'deep-dish'
        ? '#E2E8F0'
        : rimColor;

  return (
    <group>
      {/* Rubber tire */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, width, 16]} />
        <meshToonMaterial color="#181A1F" gradientMap={getToonGradient4()} />
      </mesh>
      {/* Recessed barrel or deep dish lip */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.7, radius * 0.7, width + 0.015, 14]} />
        <meshStandardMaterial
          color={wheelStyle === 'deep-dish' ? '#CBD5E1' : '#252830'}
          metalness={0.72}
          roughness={0.32}
        />
      </mesh>
      {/* Alloy spokes */}
      {Array.from({ length: spokeCount }, (_, i) => (
        <mesh key={i} rotation={[(i * Math.PI * 2) / spokeCount, 0, 0]}>
          <boxGeometry
            args={[
              width + 0.03,
              radius * (wheelStyle === 'deep-dish' ? 1.04 : 1.18),
              wheelStyle === 'mesh' ? 0.036 : 0.055,
            ]}
          />
          <meshStandardMaterial color={effectiveRim} metalness={0.78} roughness={0.25} />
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

const HEADLIGHT_COLORS: Record<HeadlightTint, string> = {
  warm: '#FFF4D6',
  xenon: '#D9EEFF',
  'amber-fog': '#FBBF24',
};

export function CarVisual({
  vehicleId,
  color,
  vinyl = 'two-tone',
  wheelStyle = '5-spoke',
  spoilerStyle = 'stock',
  headlightTint = 'warm',
  nickname,
  showTag = false,
  isLocal = false,
  timeOfDay = 'midnight',
  outlinesEnabled = true,
  headlightQuality = 'high',
  hideForCockpit = false,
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
  const rimColor =
    vehicleId === 'hayate'
      ? '#E9AA54'
      : vehicleId === 'hachiro' || vehicleId === 'enso'
        ? '#D6D3CB'
        : vehicleId === 'kage' || vehicleId === 'kitsune'
          ? '#E2B45A'
          : '#E5E7EB';

  const smoothRoll = useRef(0);
  const smoothPitch = useRef(0);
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

      const dirSign = state.reversing ? -1 : 1;
      spinAngle.current += (speed / spec.wheelRadius) * dt * dirSign;
      for (let i = 0; i < 4; i++) {
        const w = wheelSpinRefs.current[i];
        if (w) w.rotation.x = spinAngle.current;
      }
      const steerVis = state.steerInput * 0.46;
      if (wheelSteerRefs.current[0]) wheelSteerRefs.current[0].rotation.y = steerVis;
      if (wheelSteerRefs.current[1]) wheelSteerRefs.current[1].rotation.y = steerVis;

      const targetRoll = Math.max(-0.11, Math.min(0.11, state.lateralG * 0.048));
      const targetPitch = Math.max(-0.055, Math.min(0.055, -state.weightTransfer * 0.045));
      smoothRoll.current += (targetRoll - smoothRoll.current) * (1 - Math.exp(-dt * 11));
      smoothPitch.current += (targetPitch - smoothPitch.current) * (1 - Math.exp(-dt * 10));
      const bump = speed > 4 ? Math.sin(clock.elapsedTime * 22) * 0.011 : 0;

      chassisRef.current.rotation.z = smoothRoll.current;
      chassisRef.current.rotation.x = smoothPitch.current;
      chassisRef.current.position.y = bump;

      if (brakeMatRef.current) {
        brakeMatRef.current.color.set(state.braking ? '#FF1E28' : '#8C151B');
      }
      if (reverseMatRef.current) {
        reverseMatRef.current.color.set(state.reversing ? '#FFFDF5' : '#3A3A3A');
      }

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

    const popPitch = lightsOn ? -0.35 : 0.0;
    if (popUpLeftRef.current) popUpLeftRef.current.rotation.x = popPitch;
    if (popUpRightRef.current) popUpRightRef.current.rotation.x = popPitch;
  });

  const activeHeadlightColor = lightsOn ? HEADLIGHT_COLORS[headlightTint] : '#8B929E';
  const effectiveSpoiler: SpoilerStyle =
    spoilerStyle === 'stock'
      ? spec.hasGtWing
        ? 'gt-wing'
        : 'stock'
      : spoilerStyle;

  return (
    <group visible={!hideForCockpit}>
      {/* Dynamic suspension & body-roll chassis group */}
      <group ref={chassisRef}>
        <mesh geometry={bodyGeo} castShadow receiveShadow>
          <meshToonMaterial color={color} gradientMap={gradient4} />
        </mesh>

        {/* Symmetrical 3D Vinyl Livery Trim Elements */}
        {vinyl === 'two-tone' && (
          <>
            <mesh position={[0, 0.34, 0]}>
              <boxGeometry args={[spec.width + 0.03, 0.24, spec.length + 0.02]} />
              <meshToonMaterial color="#181B22" gradientMap={gradient4} />
            </mesh>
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
            {!spec.isOpenTop && (
              <mesh position={[0, spec.roofY + 0.072, -0.38]}>
                <boxGeometry args={[0.38, 0.025, 1.04]} />
                <meshToonMaterial color="#D92C32" gradientMap={gradient4} />
              </mesh>
            )}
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

        {outlinesEnabled && (
          <mesh geometry={bodyGeo} material={outlineMat} scale={[1.028, 1.035, 1.016]} />
        )}

        {/* Cabin greenhouse (or raked windshield for Enso open-top roadster) */}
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

        {/* Open-top Roadster cockpit tub, twin bucket seats & chrome roll hoops (Enso) */}
        {spec.isOpenTop ? (
          <group>
            <mesh position={[0, spec.hoodY - 0.04, -0.36]}>
              <boxGeometry args={[spec.width * 0.72, 0.18, 1.15]} />
              <meshToonMaterial color="#181A20" gradientMap={gradient4} />
            </mesh>
            {[-0.36, 0.36].map((sx) => (
              <group key={sx} position={[sx, spec.hoodY + 0.14, -0.58]}>
                <mesh>
                  <boxGeometry args={[0.42, 0.42, 0.14]} />
                  <meshToonMaterial color="#252830" gradientMap={gradient4} />
                </mesh>
                {/* Metallic safety roll hoop behind each seat */}
                <mesh position={[0, 0.24, -0.14]}>
                  <torusGeometry args={[0.16, 0.03, 8, 14, Math.PI]} />
                  <meshStandardMaterial color="#D6D3CB" metalness={0.85} roughness={0.2} />
                </mesh>
              </group>
            ))}
          </group>
        ) : (
          /* Roof cap matching body color on closed coupes/sedans */
          <mesh position={[0, spec.roofY + 0.045, -0.38]}>
            <boxGeometry args={[spec.width * 0.68, 0.04, 1.05]} />
            <meshToonMaterial color={color} gradientMap={gradient4} />
          </mesh>
        )}

        {/* Rally AWD hood intercooler scoop (Hayate) */}
        {spec.hasHoodScoop && (
          <group position={[0, spec.hoodY + 0.09, halfL * 0.46]}>
            <mesh>
              <boxGeometry args={[0.66, 0.13, 0.56]} />
              <meshToonMaterial color={color} gradientMap={gradient4} />
            </mesh>
            <mesh position={[0, -0.01, 0.28]}>
              <boxGeometry args={[0.56, 0.09, 0.04]} />
              <meshBasicMaterial color="#111318" />
            </mesh>
          </group>
        )}

        {/* Wide-body overfenders (Raijin, Hayate, Shiden) */}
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

        {/* Front grille & intercooler */}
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

        {/* Headlights: pop-up housings vs flush housings */}
        {spec.hasPopUpLights ? (
          <>
            <group ref={popUpLeftRef} position={[spec.width * 0.33, spec.hoodY - 0.04, halfL - 0.28]}>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.38, 0.16, 0.34]} />
                <meshToonMaterial color={color} gradientMap={gradient4} />
              </mesh>
              <mesh position={[0, 0.06, 0.175]}>
                <boxGeometry args={[0.32, 0.12, 0.03]} />
                <meshBasicMaterial color={activeHeadlightColor} toneMapped={false} />
              </mesh>
            </group>
            <group ref={popUpRightRef} position={[-spec.width * 0.33, spec.hoodY - 0.04, halfL - 0.28]}>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.38, 0.16, 0.34]} />
                <meshToonMaterial color={color} gradientMap={gradient4} />
              </mesh>
              <mesh position={[0, 0.06, 0.175]}>
                <boxGeometry args={[0.32, 0.12, 0.03]} />
                <meshBasicMaterial color={activeHeadlightColor} toneMapped={false} />
              </mesh>
            </group>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * spec.width * 0.36, 0.47, halfL + 0.02]}>
                <boxGeometry args={[0.24, 0.07, 0.04]} />
                <meshBasicMaterial color="#E9AA54" toneMapped={false} />
              </mesh>
            ))}
          </>
        ) : (
          <>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * spec.width * 0.33, 0.58, halfL + 0.03]}>
                <mesh position={[0, 0, -0.02]}>
                  <boxGeometry args={[0.48, 0.16, 0.06]} />
                  <meshStandardMaterial color="#111318" roughness={0.6} />
                </mesh>
                <mesh position={[0, 0, 0.015]}>
                  <boxGeometry args={[0.42, 0.12, 0.04]} />
                  <meshBasicMaterial color={activeHeadlightColor} toneMapped={false} />
                </mesh>
              </group>
            ))}
            {spec.hasHoodScoop &&
              [-1, 1].map((side) => (
                <mesh
                  key={`fog-${side}`}
                  position={[side * spec.width * 0.31, 0.34, halfL + 0.055]}
                  rotation={[Math.PI / 2, 0, 0]}
                >
                  <cylinderGeometry args={[0.09, 0.09, 0.04, 12]} />
                  <meshBasicMaterial color="#FBBF24" toneMapped={false} />
                </mesh>
              ))}
          </>
        )}

        {/* Brake-reactive taillights */}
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

        {/* Customizable Rear Spoiler / GT Wing / Ducktail / Rally Wing */}
        {effectiveSpoiler === 'ducktail' && (
          <mesh position={[0, spec.trunkY + 0.08, -halfL + 0.06]} rotation={[0.38, 0, 0]}>
            <boxGeometry args={[spec.width * 0.88, 0.14, 0.22]} />
            <meshToonMaterial color={color} gradientMap={gradient4} />
          </mesh>
        )}
        {effectiveSpoiler === 'gt-wing' && (
          <>
            <mesh position={[0, spec.spoilerY + 0.14, spec.spoilerZ]}>
              <boxGeometry args={[spec.spoilerWidth + 0.12, 0.06, 0.36]} />
              <meshToonMaterial color="#181B22" gradientMap={gradient4} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh position={[side * spec.spoilerWidth * 0.32, spec.spoilerY - 0.06, spec.spoilerZ]}>
                  <boxGeometry args={[0.06, 0.36, 0.16]} />
                  <meshToonMaterial color="#181B22" gradientMap={gradient4} />
                </mesh>
                {/* Wing endplates */}
                <mesh position={[side * (spec.spoilerWidth * 0.5 + 0.06), spec.spoilerY + 0.14, spec.spoilerZ]}>
                  <boxGeometry args={[0.04, 0.24, 0.42]} />
                  <meshToonMaterial color="#D92C32" gradientMap={gradient4} />
                </mesh>
              </group>
            ))}
          </>
        )}
        {effectiveSpoiler === 'stock' && (
          <>
            <mesh position={[0, spec.spoilerY, spec.spoilerZ]}>
              <boxGeometry
                args={[spec.spoilerWidth, 0.07, spec.hasRallyWing ? 0.34 : 0.26]}
              />
              <meshToonMaterial color={color} gradientMap={gradient4} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[
                  side * (spec.hasRallyWing ? spec.spoilerWidth * 0.47 : spec.spoilerWidth * 0.36),
                  spec.spoilerY - (spec.hasRallyWing ? 0.18 : 0.13),
                  spec.spoilerZ,
                ]}
              >
                <boxGeometry args={[0.08, spec.hasRallyWing ? 0.36 : 0.26, 0.22]} />
                <meshToonMaterial color={spec.hasRallyWing ? color : '#181B22'} gradientMap={gradient4} />
              </mesh>
            ))}
          </>
        )}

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

        {/* Cinematic Headlight Beams */}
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
                color={activeHeadlightColor}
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
                  color={activeHeadlightColor}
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

      {/* 4 Detailed Customizable Alloy Wheels */}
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
            <AlloyWheel
              radius={spec.wheelRadius}
              width={spec.wheelWidth}
              rimColor={rimColor}
              wheelStyle={wheelStyle}
            />
          </group>
        </group>
      ))}

      {/* Clean fixed-size driver tag for remote opponents */}
      {showTag && nickname && (
        <Html position={[0, 2.25, 0]} center zIndexRange={[5, 0]}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-sm border border-[#F4F0E8]/30 bg-[#15171B]/85 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#F4F0E8]">
            {nickname}
          </div>
        </Html>
      )}
    </group>
  );
}
