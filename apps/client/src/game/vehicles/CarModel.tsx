import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  Object3D,
  SRGBColorSpace,
  Vector2,
  type Group,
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
  getCarContactShadowTexture,
  getCarbonPbrSet,
  getHeadlightProjectionTexture,
  getTirePbrSet,
} from '../assets/pbrTextures';
import { useVehicleGlb } from '../assets/vehicleAssets';
import { getOutlineMaterial, getToonGradient4 } from '../rendering/toonMaterials';
import { useSettingsStore, type RenderStyle } from '../../stores/useSettingsStore';
import { SCULPTED_CAR_SPECS, getCarBodyGeometry, getCarCabinGeometry } from './carBuilder';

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
  useLod?: boolean;
  renderStyle?: RenderStyle;
  getLiveState?: () => {
    state: CarState;
    steerAngle: number;
    wheelSpin: number;
  } | null;
}

const HEADLIGHT_COLORS: Record<HeadlightTint, string> = {
  warm: '#FFF3D1',
  xenon: '#D6ECFF',
  'amber-fog': '#FBBF24',
};

const WHEEL_SUFFIXES = ['FL', 'FR', 'RL', 'RR'] as const;

interface BoundVehicleNodes {
  chassis: Object3D | null;
  steerFL: Object3D | null;
  steerFR: Object3D | null;
  wheels: (Object3D | null)[];
  popUpL: Object3D | null;
  popUpR: Object3D | null;
  steeringWheel: Object3D | null;
  paintMat: MeshPhysicalMaterial | MeshToonMaterial;
  brakeMat: MeshStandardMaterial;
  reverseMat: MeshStandardMaterial;
  headlightMat: MeshStandardMaterial;
}

function DriverTagSprite({ nickname }: { nickname: string }) {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(21, 23, 27, 0.86)';
      ctx.fillRect(6, 10, 244, 44);
      ctx.strokeStyle = 'rgba(244, 240, 232, 0.42)';
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 10, 244, 44);
      ctx.fillStyle = '#F4F0E8';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nickname.slice(0, 14), 128, 33);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [nickname]);

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <sprite position={[0, 2.25, 0]} scale={[2.4, 0.6, 1]} renderOrder={10}>
      <spriteMaterial map={tex} transparent depthTest={false} toneMapped={false} />
    </sprite>
  );
}

/**
 * Lightweight procedural fallback rendered ONLY for the brief fraction of a second while a GLB
 * streams in or if network loading fails — ensures zero blank frames or crashes.
 */
function FallbackCarMesh({
  vehicleId,
  color,
}: {
  vehicleId: VehicleId;
  color: string;
}) {
  const bodyGeo = useMemo(() => getCarBodyGeometry(vehicleId), [vehicleId]);
  const cabinGeo = useMemo(() => getCarCabinGeometry(vehicleId), [vehicleId]);
  return (
    <group>
      <mesh geometry={bodyGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={color}
          metalness={0.35}
          roughness={0.26}
          clearcoat={0.9}
          clearcoatRoughness={0.12}
        />
      </mesh>
      <mesh geometry={cabinGeo} castShadow>
        <meshPhysicalMaterial
          color="#111A28"
          metalness={0.15}
          roughness={0.08}
          clearcoat={1}
          transparent
          opacity={0.72}
        />
      </mesh>
    </group>
  );
}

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
  outlinesEnabled,
  headlightQuality = 'high',
  hideForCockpit = false,
  useLod = false,
  renderStyle: renderStyleProp,
  getLiveState,
}: CarVisualProps) {
  const storeStyle = useSettingsStore((s) => s.renderStyle);
  const storeOutlines = useSettingsStore((s) => s.toonOutlines);
  const renderStyle = renderStyleProp ?? storeStyle;
  const showAnimeOutlines = outlinesEnabled ?? storeOutlines;
  const isAnime = renderStyle === 'classic-anime';

  const spec = SCULPTED_CAR_SPECS[vehicleId];
  const halfL = spec.length / 2;
  const lightsOn = timeOfDay === 'midnight' || timeOfDay === 'twilight';
  const activeHeadlightColor = lightsOn ? HEADLIGHT_COLORS[headlightTint] : '#8B929E';

  const { template: glbTemplate } = useVehicleGlb(vehicleId, useLod);
  const tirePbr = useMemo(() => getTirePbrSet(), []);
  const carbonPbr = useMemo(() => getCarbonPbrSet(), []);
  const projectionTex = useMemo(() => getHeadlightProjectionTexture(), []);
  const contactShadowTex = useMemo(() => getCarContactShadowTexture(), []);
  const gradient4 = useMemo(() => getToonGradient4(), []);
  const outlineMat = useMemo(() => getOutlineMaterial(), []);

  // Clone the cached GLB template and bind physically based automotive materials per car instance
  const { clonedScene, bound } = useMemo<{
    clonedScene: Group | null;
    bound: BoundVehicleNodes | null;
  }>(() => {
    if (!glbTemplate) return { clonedScene: null, bound: null };

    const clone = glbTemplate.clone(true) as Group;

    // 1. Physically Based Automotive Materials (or Classic Anime preset override)
    const paintMat = isAnime
      ? new MeshToonMaterial({ color: new Color(color), gradientMap: gradient4 })
      : new MeshPhysicalMaterial({
          color: new Color(color),
          metalness: 0.42,
          roughness: 0.24,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          reflectivity: 0.95,
          envMapIntensity: 1.45,
        });

    const carbonMat = new MeshPhysicalMaterial({
      color: '#1E222A',
      map: carbonPbr.map,
      normalMap: carbonPbr.normalMap,
      normalScale: new Vector2(0.45, 0.45),
      metalness: 0.22,
      roughness: 0.34,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.15,
    });

    const darkTrimMat = new MeshStandardMaterial({
      color: '#161920',
      metalness: 0.18,
      roughness: 0.68,
      envMapIntensity: 0.7,
    });

    const chromeMat = new MeshStandardMaterial({
      color: '#E2E8F0',
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.55,
    });

    const glassMat = new MeshPhysicalMaterial({
      color: '#0D1522',
      metalness: 0.08,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: DoubleSide,
      envMapIntensity: 1.85,
    });

    const headlightGlassMat = new MeshPhysicalMaterial({
      color: '#EBF5FF',
      metalness: 0.05,
      roughness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      envMapIntensity: 1.6,
    });

    const headlightMat = new MeshStandardMaterial({
      color: new Color(activeHeadlightColor),
      emissive: new Color(activeHeadlightColor),
      emissiveIntensity: lightsOn ? 3.2 : 0.15,
      roughness: 0.15,
      metalness: 0.1,
      toneMapped: false,
    });

    const amberMat = new MeshStandardMaterial({
      color: '#F59E0B',
      emissive: new Color('#F59E0B'),
      emissiveIntensity: lightsOn ? 1.85 : 0.2,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });

    const brakeMat = new MeshStandardMaterial({
      color: '#B91C1C',
      emissive: new Color('#DC2626'),
      emissiveIntensity: lightsOn ? 1.65 : 0.45,
      roughness: 0.18,
      metalness: 0.12,
      toneMapped: false,
    });

    const reverseMat = new MeshStandardMaterial({
      color: '#3A3D45',
      emissive: new Color('#000000'),
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.1,
      toneMapped: false,
    });

    const interiorMat = new MeshStandardMaterial({
      color: '#191C22',
      metalness: 0.05,
      roughness: 0.85,
    });

    const interiorAccentMat = new MeshStandardMaterial({
      color: '#991B1B',
      metalness: 0.08,
      roughness: 0.72,
    });

    const tireMat = new MeshStandardMaterial({
      color: '#202328',
      map: tirePbr.map,
      normalMap: tirePbr.normalMap,
      normalScale: new Vector2(0.85, 0.85),
      metalness: 0.02,
      roughness: 0.84,
      envMapIntensity: 0.45,
    });

    const rimAlloyMat = new MeshStandardMaterial({
      color: '#D8DEE6',
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: 1.5,
    });

    const rimGoldMat = new MeshStandardMaterial({
      color: '#E6B34A',
      metalness: 0.86,
      roughness: 0.22,
      envMapIntensity: 1.45,
    });

    const rotorMat = new MeshStandardMaterial({
      color: '#9BA3AF',
      metalness: 0.85,
      roughness: 0.34,
      envMapIntensity: 1.15,
    });

    const accentRedMat = new MeshPhysicalMaterial({
      color: '#D92C32',
      metalness: 0.35,
      roughness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });

    const accentAmberMat = new MeshPhysicalMaterial({
      color: '#E9AA54',
      metalness: 0.35,
      roughness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });

    const plateMat = new MeshStandardMaterial({
      color: '#F1EDE2',
      metalness: 0.12,
      roughness: 0.42,
    });

    const byName: Record<string, MeshStandardMaterial | MeshPhysicalMaterial | MeshToonMaterial> = {
      Mat_Paint: paintMat,
      Mat_Carbon: carbonMat,
      Mat_DarkTrim: darkTrimMat,
      Mat_Chrome: chromeMat,
      Mat_Glass: glassMat,
      Mat_HeadlightEmissive: headlightMat,
      Mat_HeadlightAmber: amberMat,
      Mat_HeadlightGlass: headlightGlassMat,
      Mat_BrakeLight: brakeMat,
      Mat_ReverseLight: reverseMat,
      Mat_Interior: interiorMat,
      Mat_InteriorAccent: interiorAccentMat,
      Mat_Plate: plateMat,
      Mat_AccentRed: accentRedMat,
      Mat_AccentAmber: accentAmberMat,
      Mat_Tire: tireMat,
      Mat_RimAlloy: rimAlloyMat,
      Mat_RimGold: rimGoldMat,
      Mat_BrakeRotor: rotorMat,
    };

    const outlineMeshes: Mesh[] = [];

    clone.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      // Only outer silhouette meshes cast shadows (cuts shadow-map vertex work ~65% with identical shadows!)
      obj.castShadow =
        obj.name === 'Chassis_Paint' ||
        obj.name.startsWith('Spoiler_') ||
        obj.name.startsWith('Tire_');
      obj.receiveShadow = true;
      const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const matName = origMat?.name ?? '';
      if (matName && byName[matName]) {
        obj.material = byName[matName];
      } else if (matName === 'Mat_Caliper') {
        const origColor = (origMat as MeshStandardMaterial)?.color ?? new Color('#D92C32');
        obj.material = new MeshStandardMaterial({
          color: origColor.clone(),
          metalness: 0.55,
          roughness: 0.28,
        });
      }
      if (isAnime && showAnimeOutlines && obj.name === 'Chassis_Paint') {
        outlineMeshes.push(obj);
      }
    });

    // Optional Classic Anime inverted-hull subtle ink outline (ONLY when classic-anime mode active!)
    for (const src of outlineMeshes) {
      const outline = new Mesh(src.geometry, outlineMat);
      outline.scale.set(1.018, 1.022, 1.012);
      outline.castShadow = false;
      outline.receiveShadow = false;
      src.parent?.add(outline);
    }

    const nodes: BoundVehicleNodes = {
      chassis: clone.getObjectByName('Chassis') ?? null,
      steerFL: clone.getObjectByName('Steer_FL') ?? null,
      steerFR: clone.getObjectByName('Steer_FR') ?? null,
      wheels: WHEEL_SUFFIXES.map((s) => clone.getObjectByName(`Wheel_${s}`) ?? null),
      popUpL: clone.getObjectByName('PopUp_L') ?? null,
      popUpR: clone.getObjectByName('PopUp_R') ?? null,
      steeringWheel: clone.getObjectByName('SteeringWheel') ?? null,
      paintMat,
      brakeMat,
      reverseMat,
      headlightMat,
    };

    return { clonedScene: clone, bound: nodes };
    // Rebuild cloned instance only when vehicle model, LOD, or major render style changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glbTemplate, isAnime, showAnimeOutlines, tirePbr, carbonPbr, gradient4, outlineMat]);

  // Dispose per-instance cloned materials on unmount / swap
  useEffect(() => {
    return () => {
      if (!clonedScene) return;
      const mats = new Set<MeshStandardMaterial | MeshPhysicalMaterial | MeshToonMaterial | MeshBasicMaterial>();
      clonedScene.traverse((o) => {
        if (o instanceof Mesh && o.material && !Array.isArray(o.material) && o.material !== outlineMat) {
          mats.add(o.material as MeshStandardMaterial);
        }
      });
      mats.forEach((m) => m.dispose());
    };
  }, [clonedScene, outlineMat]);

  // Apply live customization (paint color, vinyl livery, spoiler, wheel style, headlight tint) cleanly without rebuilding geometry!
  useEffect(() => {
    if (!clonedScene || !bound) return;

    bound.paintMat.color.set(color);
    bound.headlightMat.color.set(activeHeadlightColor);
    bound.headlightMat.emissive.set(activeHeadlightColor);
    bound.headlightMat.emissiveIntensity = lightsOn ? 3.2 : 0.15;

    const effectiveSpoiler: SpoilerStyle =
      spoilerStyle === 'stock'
        ? spec.hasGtWing
          ? 'gt-wing'
          : 'stock'
        : spoilerStyle;

    const setVis = (name: string, visible: boolean) => {
      const node = clonedScene.getObjectByName(name);
      if (node) node.visible = visible;
    };

    // Vinyl liveries
    setVis('Vinyl_TwoTone', vinyl === 'two-tone');
    setVis('Vinyl_RacingStripe', vinyl === 'racing-stripe');
    setVis('Vinyl_TougeSide', vinyl === 'touge-club');

    // Spoilers
    setVis('Spoiler_Stock', effectiveSpoiler === 'stock');
    setVis('Spoiler_GT', effectiveSpoiler === 'gt-wing');
    setVis('Spoiler_Ducktail', effectiveSpoiler === 'ducktail');

    // 4 Sculpted Alloy Wheel Styles across all 4 wheels
    for (const suffix of WHEEL_SUFFIXES) {
      setVis(`Rim_5Spoke_${suffix}`, wheelStyle === '5-spoke');
      setVis(`Rim_Mesh_${suffix}`, wheelStyle === 'mesh');
      setVis(`Rim_DeepDish_${suffix}`, wheelStyle === 'deep-dish');
      setVis(`Rim_RallyGold_${suffix}`, wheelStyle === 'rally-gold');
    }
  }, [clonedScene, bound, color, vinyl, spoilerStyle, wheelStyle, activeHeadlightColor, lightsOn, spec.hasGtWing]);

  // Exhaust flame & real-time local headlight spot refs
  const flameRef = useRef<Mesh>(null);
  const spotRef = useRef<SpotLight>(null);
  const spotTarget = useMemo(() => {
    const obj = new Object3D();
    obj.position.set(0, -0.3, 30);
    return obj;
  }, []);

  const smoothRoll = useRef(0);
  const smoothPitch = useRef(0);
  const smoothSuspDrop = useRef(0);
  const spinAngle = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const live = getLiveState?.();

    if (spotRef.current && spotRef.current.target !== spotTarget) {
      spotRef.current.target = spotTarget;
    }

    if (bound) {
      // Pop-up headlight angle
      const popPitch = lightsOn ? -0.38 : 0.0;
      if (bound.popUpL) bound.popUpL.rotation.x = popPitch;
      if (bound.popUpR) bound.popUpR.rotation.x = popPitch;

      if (live) {
        const { state } = live;
        const speed = Math.hypot(state.vx, state.vz);
        const dirSign = state.reversing ? -1 : 1;
        spinAngle.current += (speed / spec.wheelRadius) * dt * dirSign;

        for (const w of bound.wheels) {
          if (w) w.rotation.x = spinAngle.current;
        }
        const steerVis = state.steerInput * 0.46;
        if (bound.steerFL) bound.steerFL.rotation.y = steerVis;
        if (bound.steerFR) bound.steerFR.rotation.y = steerVis;
        if (bound.steeringWheel) bound.steeringWheel.rotation.z = state.steerInput * 1.8;

        // Smooth visual chassis roll, squat/dive pitch, gutter trough dip & micro road compliance
        // Strictly isolated to the visual chassis mesh (never fed back into stabilized chase camera!)
        const gutterDrop = state.gutterSuspensionDrop ?? 0;
        const gutterSide = state.gutterSide ?? 0;
        const gutterRollTilt = -gutterSide * Math.min(0.055, gutterDrop * 0.45);
        const targetRoll = Math.max(-0.13, Math.min(0.13, state.lateralG * 0.044 + gutterRollTilt));
        const targetPitch = Math.max(-0.048, Math.min(0.048, -state.weightTransfer * 0.04));
        smoothRoll.current += (targetRoll - smoothRoll.current) * (1 - Math.exp(-dt * 11));
        smoothPitch.current += (targetPitch - smoothPitch.current) * (1 - Math.exp(-dt * 10));
        smoothSuspDrop.current += (gutterDrop - smoothSuspDrop.current) * (1 - Math.exp(-dt * 12));
        const bump = speed > 4 ? Math.sin(clock.elapsedTime * 22) * 0.008 : 0;

        if (bound.chassis) {
          bound.chassis.rotation.z = smoothRoll.current;
          bound.chassis.rotation.x = smoothPitch.current;
          bound.chassis.position.y = bump - smoothSuspDrop.current * 0.55;
        }

        // Dynamic brake & reverse light emission
        bound.brakeMat.emissiveIntensity = state.braking ? 5.2 : lightsOn ? 1.65 : 0.4;
        bound.brakeMat.color.set(state.braking ? '#FF2A32' : '#B91C1C');
        bound.reverseMat.color.set(state.reversing ? '#FFFDF5' : '#3A3D45');
        bound.reverseMat.emissive.set(state.reversing ? '#FFFDF5' : '#000000');
        bound.reverseMat.emissiveIntensity = state.reversing ? 2.6 : 0;

        if (flameRef.current) {
          const boosting = state.boostTimer > 0 || (state.nitroCooldown > 0.65 && speed > 15);
          if (boosting) {
            const flicker = 0.85 + Math.sin(clock.elapsedTime * 52) * 0.25;
            flameRef.current.scale.set(0.82, 1.35 * flicker, 0.82);
            flameRef.current.visible = true;
          } else {
            flameRef.current.visible = false;
          }
        }
      } else if (flameRef.current) {
        flameRef.current.visible = false;
      }
    }
  });

  return (
    <group visible={!hideForCockpit}>
      {/* Ground-hugging soft underbody ambient occlusion contact shadow (never floats!) */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[spec.width * 1.34, spec.length * 1.18]} />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={timeOfDay === 'midnight' ? 0.72 : 0.58}
          depthWrite={false}
        />
      </mesh>

      {/* Genuine Sculpted GLB Automotive Model (or smooth PBR fallback while streaming) */}
      {clonedScene ? (
        <primitive object={clonedScene} />
      ) : (
        <FallbackCarMesh vehicleId={vehicleId} color={color} />
      )}

      {/* Exhaust turbo backfire blue-amber flame jet */}
      <mesh
        ref={flameRef}
        visible={false}
        position={[spec.hasDualExhaust ? -0.52 : 0.54, 0.23, -halfL - 0.38]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <coneGeometry args={[0.09, 0.56, 10]} />
        <meshBasicMaterial
          color="#FF9F2E"
          transparent
          opacity={0.86}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Realistic Headlight Illumination (zero ugly floating triangle cones!) */}
      {lightsOn && (
        <>
          <primitive object={spotTarget} />
          {/* Real-time dynamic SpotLight illuminating asphalt, rocks, guardrails & nearby cars */}
          {isLocal && headlightQuality === 'high' && (
            <spotLight
              ref={spotRef}
              position={[0, 0.88, halfL + 0.12]}
              angle={0.58}
              penumbra={0.78}
              intensity={240}
              distance={85}
              decay={1.45}
              color={activeHeadlightColor}
            />
          )}

          {/* Soft ground-hugging asymmetric low-beam road projection light pool */}
          <mesh
            position={[0, 0.045, halfL + 11.2]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={2}
          >
            <planeGeometry args={[10.5, 22.5]} />
            <meshBasicMaterial
              map={projectionTex}
              color={activeHeadlightColor}
              transparent
              opacity={isLocal ? 0.42 : 0.28}
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* Pure WebGL2 sprite driver tag (zero DOM portal removeChild races, visible in WebGL photo captures!) */}
      {showTag && nickname && <DriverTagSprite nickname={nickname} />}
    </group>
  );
}
