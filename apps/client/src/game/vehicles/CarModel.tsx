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
  RingGeometry,
  SRGBColorSpace,
  Vector2,
  type Group,
  type SpotLight,
} from 'three';
import {
  sanitizeCustomization,
  type CarState,
  type HeadlightStyle,
  type HeadlightTint,
  type SpoilerStyle,
  type TimeOfDay,
  type VehicleCustomization,
  type VehicleId,
  type VinylStyle,
  type WheelDesign,
  type WheelStyle,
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
import { AftermarketParts } from './AftermarketParts';
import { SCULPTED_CAR_SPECS, getCarBodyGeometry, getCarCabinGeometry } from './carBuilder';
import {
  applyWheelFinishMaterial,
  applyZonePaintMaterial,
  createLicensePlateTexture,
  getTireSidewallTexture,
} from './paintMaterials';

export interface CarVisualProps {
  vehicleId: VehicleId;
  color: string;
  vinyl?: VinylStyle;
  wheelStyle?: WheelStyle;
  spoilerStyle?: SpoilerStyle;
  headlightTint?: HeadlightTint;
  customization?: VehicleCustomization;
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

const HEADLIGHT_STYLE_COLORS: Record<HeadlightStyle, string> = {
  halogen: '#FFF2CC',
  'cool-white': '#E2F2FF',
  projector: '#CBE8FF',
  'led-drl': '#ECF8FF',
  'amber-fog': '#FBBF24',
};

const WHEEL_SUFFIXES = ['FL', 'FR', 'RL', 'RR'] as const;

const WHEEL_NODE_PREFIX: Record<WheelDesign, string> = {
  '5-spoke': 'Rim_5Spoke',
  '6-spoke': 'Rim_6Spoke',
  'multi-spoke': 'Rim_MultiSpoke',
  mesh: 'Rim_Mesh',
  'deep-dish': 'Rim_DeepDish',
  forged: 'Rim_Forged',
  'retro-jdm': 'Rim_RetroJdm',
  'rally-gold': 'Rim_RallyGold',
};

interface BoundVehicleNodes {
  chassis: Object3D | null;
  steerFL: Object3D | null;
  steerFR: Object3D | null;
  axleRL: Object3D | null;
  axleRR: Object3D | null;
  wheels: (Object3D | null)[];
  popUpL: Object3D | null;
  popUpR: Object3D | null;
  steeringWheel: Object3D | null;
  paintMat: MeshPhysicalMaterial | MeshToonMaterial;
  roofMat: MeshPhysicalMaterial | MeshToonMaterial;
  hoodMat: MeshPhysicalMaterial | MeshToonMaterial;
  frontBumperMat: MeshPhysicalMaterial | MeshToonMaterial;
  rearBumperMat: MeshPhysicalMaterial | MeshToonMaterial;
  sideSkirtMat: MeshPhysicalMaterial | MeshToonMaterial;
  mirrorMat: MeshPhysicalMaterial | MeshToonMaterial;
  spoilerMat: MeshPhysicalMaterial | MeshToonMaterial;
  carbonMat: MeshPhysicalMaterial;
  darkTrimMat: MeshStandardMaterial;
  rimAlloyMat: MeshStandardMaterial;
  rimLipMat: MeshStandardMaterial;
  rimCapMat: MeshStandardMaterial;
  caliperMat: MeshStandardMaterial;
  interiorAccentMat: MeshStandardMaterial;
  accentRedMat: MeshPhysicalMaterial;
  accentAmberMat: MeshPhysicalMaterial;
  plateMat: MeshStandardMaterial;
  brakeMat: MeshStandardMaterial;
  reverseMat: MeshStandardMaterial;
  headlightMat: MeshStandardMaterial;
  sidewallMeshes: Mesh[];
  sidewallMat: MeshStandardMaterial;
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
          metalness={0.55}
          roughness={0.24}
          clearcoat={0.95}
          clearcoatRoughness={0.1}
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
  customization,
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

  // Resolve full authoritative customization (falls back seamlessly for legacy callers)
  const custom = useMemo(
    () =>
      customization ??
      sanitizeCustomization(undefined, vehicleId, {
        color,
        vinyl,
        wheelStyle,
        spoilerStyle,
        headlightTint,
      }),
    [customization, vehicleId, color, vinyl, wheelStyle, spoilerStyle, headlightTint],
  );

  const spec = SCULPTED_CAR_SPECS[vehicleId];
  const halfL = spec.length / 2;
  const lightsOn = timeOfDay === 'midnight' || timeOfDay === 'twilight';
  const activeHeadlightColor = lightsOn
    ? HEADLIGHT_STYLE_COLORS[custom.lighting.headlightStyle]
    : '#8B929E';

  const { template: glbTemplate } = useVehicleGlb(vehicleId, useLod);
  const tirePbr = useMemo(() => getTirePbrSet(), []);
  const carbonPbr = useMemo(() => getCarbonPbrSet(), []);
  const projectionTex = useMemo(() => getHeadlightProjectionTexture(), []);
  const contactShadowTex = useMemo(() => getCarContactShadowTexture(), []);
  const gradient4 = useMemo(() => getToonGradient4(), []);
  const outlineMat = useMemo(() => getOutlineMaterial(), []);

  // Clone the cached GLB template and allocate INDEPENDENT per-car zone materials (zero cross-car pollution!)
  const { clonedScene, bound } = useMemo<{
    clonedScene: Group | null;
    bound: BoundVehicleNodes | null;
  }>(() => {
    if (!glbTemplate) return { clonedScene: null, bound: null };

    const clone = glbTemplate.clone(true) as Group;

    const makePaintMat = () =>
      isAnime
        ? new MeshToonMaterial({ color: new Color(color), gradientMap: gradient4 })
        : new MeshPhysicalMaterial({
            color: new Color(color),
            metalness: 0.45,
            roughness: 0.24,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
            reflectivity: 0.96,
            envMapIntensity: 1.5,
          });

    const paintMat = makePaintMat();
    const roofMat = makePaintMat();
    const hoodMat = makePaintMat();
    const frontBumperMat = makePaintMat();
    const rearBumperMat = makePaintMat();
    const sideSkirtMat = makePaintMat();
    const mirrorMat = makePaintMat();
    const spoilerMat = makePaintMat();

    const carbonMat = new MeshPhysicalMaterial({
      color: '#222730',
      map: carbonPbr.map,
      normalMap: carbonPbr.normalMap,
      normalScale: new Vector2(0.45, 0.45),
      metalness: 0.24,
      roughness: 0.3,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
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
      opacity: 0.56,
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
      color: '#C51D34',
      metalness: 0.08,
      roughness: 0.7,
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
      metalness: 0.88,
      roughness: 0.2,
      envMapIntensity: 1.5,
    });

    const rimLipMat = new MeshStandardMaterial({
      color: '#E2E8F0',
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.65,
    });

    const rimCapMat = new MeshStandardMaterial({
      color: '#181B22',
      metalness: 0.55,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });

    const rotorMat = new MeshStandardMaterial({
      color: '#9BA3AF',
      metalness: 0.85,
      roughness: 0.34,
      envMapIntensity: 1.15,
    });

    const caliperMat = new MeshStandardMaterial({
      color: '#C51D34',
      metalness: 0.58,
      roughness: 0.26,
      envMapIntensity: 1.25,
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
      color: '#F3F1E8',
      metalness: 0.14,
      roughness: 0.36,
    });

    const sidewallMat = new MeshStandardMaterial({
      color: '#FFFFFF',
      transparent: true,
      roughness: 0.82,
      metalness: 0.04,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const byName: Record<string, MeshStandardMaterial | MeshPhysicalMaterial | MeshToonMaterial> = {
      Mat_Paint: paintMat,
      Mat_ZoneRoof: roofMat,
      Mat_ZoneHood: hoodMat,
      Mat_ZoneFrontBumper: frontBumperMat,
      Mat_ZoneRearBumper: rearBumperMat,
      Mat_ZoneSideSkirts: sideSkirtMat,
      Mat_ZoneMirrors: mirrorMat,
      Mat_ZoneSpoiler: spoilerMat,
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
      Mat_RimGold: rimAlloyMat,
      Mat_RimLip: rimLipMat,
      Mat_RimCap: rimCapMat,
      Mat_BrakeRotor: rotorMat,
      Mat_Caliper: caliperMat,
    };

    const outlineMeshes: Mesh[] = [];

    clone.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow =
        obj.name === 'Chassis_Paint' ||
        obj.name.startsWith('Zone_') ||
        obj.name.startsWith('Spoiler_') ||
        obj.name.startsWith('Tire_');
      obj.receiveShadow = true;
      const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const matName = origMat?.name ?? '';
      if (matName && byName[matName]) {
        obj.material = byName[matName];
      }
      if (isAnime && showAnimeOutlines && obj.name === 'Chassis_Paint') {
        outlineMeshes.push(obj);
      }
    });

    for (const src of outlineMeshes) {
      const outline = new Mesh(src.geometry, outlineMat);
      outline.scale.set(1.018, 1.022, 1.012);
      outline.castShadow = false;
      outline.receiveShadow = false;
      src.parent?.add(outline);
    }

    // Attach lightweight spinning tire sidewall lettering rings directly inside each Wheel_FL..RR node
    const wheels = WHEEL_SUFFIXES.map((s) => clone.getObjectByName(`Wheel_${s}`) ?? null);
    const sidewallMeshes: Mesh[] = [];
    if (!useLod) {
      const ringGeo = new RingGeometry(spec.wheelRadius * 0.69, spec.wheelRadius * 0.96, 28);
      const hw = spec.wheelWidth * 0.5;
      wheels.forEach((wNode, idx) => {
        if (!wNode) return;
        const sideSign = idx === 0 || idx === 2 ? 1 : -1; // FL, RL = +X; FR, RR = -X
        const ring = new Mesh(ringGeo, sidewallMat);
        ring.position.set(sideSign * (hw * 1.036), 0, 0);
        ring.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        ring.visible = false;
        ring.renderOrder = 2;
        wNode.add(ring);
        sidewallMeshes.push(ring);
      });
    }

    const nodes: BoundVehicleNodes = {
      chassis: clone.getObjectByName('Chassis') ?? null,
      steerFL: clone.getObjectByName('Steer_FL') ?? null,
      steerFR: clone.getObjectByName('Steer_FR') ?? null,
      axleRL: clone.getObjectByName('Axle_RL') ?? null,
      axleRR: clone.getObjectByName('Axle_RR') ?? null,
      wheels,
      popUpL: clone.getObjectByName('PopUp_L') ?? null,
      popUpR: clone.getObjectByName('PopUp_R') ?? null,
      steeringWheel: clone.getObjectByName('SteeringWheel') ?? null,
      paintMat,
      roofMat,
      hoodMat,
      frontBumperMat,
      rearBumperMat,
      sideSkirtMat,
      mirrorMat,
      spoilerMat,
      carbonMat,
      darkTrimMat,
      rimAlloyMat,
      rimLipMat,
      rimCapMat,
      caliperMat,
      interiorAccentMat,
      accentRedMat,
      accentAmberMat,
      plateMat,
      brakeMat,
      reverseMat,
      headlightMat,
      sidewallMeshes,
      sidewallMat,
    };

    return { clonedScene: clone, bound: nodes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glbTemplate, isAnime, showAnimeOutlines, tirePbr, carbonPbr, gradient4, outlineMat, useLod]);

  // Dispose per-instance cloned materials & sidewall ring geometry on unmount / swap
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
      if (bound && bound.sidewallMeshes.length > 0) {
        bound.sidewallMeshes[0].geometry.dispose();
      }
    };
  }, [clonedScene, bound, outlineMat]);

  // Dynamic vanity license plate CanvasTexture (disposed cleanly when plateText/team changes!)
  const plateTex = useMemo(
    () =>
      createLicensePlateTexture(
        custom.personalization.plateText,
        custom.personalization.teamName,
        custom.personalization.teamEmblem,
      ),
    [
      custom.personalization.plateText,
      custom.personalization.teamName,
      custom.personalization.teamEmblem,
    ],
  );
  useEffect(() => () => plateTex?.dispose(), [plateTex]);

  // Apply ALL live customization options cleanly without rebuilding GLB geometry!
  useEffect(() => {
    if (!clonedScene || !bound) return;

    const { paint, wheels, spoiler, bodyKit, hood, lighting, livery, stance, exhaust, interior } =
      custom;

    // 1. Multi-Zone Paint & Realistic Automotive Finishes
    const applyZone = (
      mat: MeshPhysicalMaterial | MeshToonMaterial,
      zoneVal: string,
    ) => {
      if (mat instanceof MeshPhysicalMaterial) {
        applyZonePaintMaterial(mat, paint, zoneVal, carbonPbr);
      } else {
        mat.color.set(
          zoneVal === 'carbon' ? '#232830' : zoneVal === 'match' ? paint.primaryColor : zoneVal,
        );
      }
    };

    const effectiveHoodZone = hood === 'carbon' ? 'carbon' : paint.zones.hood;
    const effectiveSpoilerZone =
      spoiler === 'gt-wing' && paint.zones.spoiler === 'match' ? 'carbon' : paint.zones.spoiler;

    applyZone(bound.paintMat, 'match');
    applyZone(bound.roofMat, paint.zones.roof);
    applyZone(bound.hoodMat, effectiveHoodZone);
    applyZone(bound.frontBumperMat, paint.zones.frontBumper);
    applyZone(bound.rearBumperMat, paint.zones.rearBumper);
    applyZone(bound.sideSkirtMat, paint.zones.sideSkirts);
    applyZone(bound.mirrorMat, paint.zones.mirrors);
    applyZone(bound.spoilerMat, effectiveSpoilerZone);

    // 2. Wheel Finishes, Rim Lip, Center Cap, Brake Calipers & Tire Sidewall Lettering
    applyWheelFinishMaterial(bound.rimAlloyMat, wheels.finish, wheels.color);
    bound.rimLipMat.color.set(wheels.lipColor);
    bound.rimCapMat.color.set(wheels.centerCapColor);
    bound.caliperMat.color.set(wheels.caliperColor);
    bound.interiorAccentMat.color.set(interior.trimColor);
    bound.accentRedMat.color.set(livery.primaryColor);
    bound.accentAmberMat.color.set(livery.secondaryColor);

    const sideTex = getTireSidewallTexture(wheels.tireLettering);
    bound.sidewallMat.map = sideTex;
    bound.sidewallMat.needsUpdate = true;
    for (const m of bound.sidewallMeshes) {
      m.visible = Boolean(sideTex);
    }

    // 3. Dynamic License Plate Texture
    if (plateTex) {
      bound.plateMat.map = plateTex;
      bound.plateMat.color.set('#FFFFFF');
      bound.plateMat.needsUpdate = true;
    }

    // 4. Lighting (Headlight & Taillight Lens Styling)
    bound.headlightMat.color.set(activeHeadlightColor);
    bound.headlightMat.emissive.set(activeHeadlightColor);
    bound.headlightMat.emissiveIntensity = lightsOn ? 3.2 : 0.15;

    if (lighting.taillightStyle === 'smoked') {
      bound.brakeMat.color.set('#5C1116');
      bound.brakeMat.emissive.set('#A8141C');
    } else if (lighting.taillightStyle === 'clear-jdm') {
      bound.brakeMat.color.set('#E2E8F0');
      bound.brakeMat.emissive.set('#FF2A32');
    } else {
      bound.brakeMat.color.set('#B91C1C');
      bound.brakeMat.emissive.set('#DC2626');
    }

    // 5. Node Visibility Toggles (Spoilers, Vinyls, 8 Wheel Designs, Stock Aero/Exhaust/Mirrors)
    const setVis = (name: string, visible: boolean) => {
      const node = clonedScene.getObjectByName(name);
      if (node) node.visible = visible;
    };

    // Base GLB vinyl meshes
    setVis('Vinyl_TwoTone', livery.pattern === 'two-tone');
    setVis('Vinyl_RacingStripe', livery.pattern === 'racing-stripe');
    setVis('Vinyl_TougeSide', livery.pattern === 'touge-club');

    // GLB native spoilers (extended low-wing / carbon-track / high-drift rendered by AftermarketParts!)
    const showGlbStock = spoiler === 'stock' && !spec.hasGtWing;
    const showGlbGt = spoiler === 'gt-wing' || (spoiler === 'stock' && spec.hasGtWing);
    setVis('Spoiler_Stock', showGlbStock);
    setVis('Spoiler_GT', showGlbGt);
    setVis('Spoiler_Ducktail', spoiler === 'ducktail');

    // Hide stock splitter/diffuser/exhaust/mirrors cleanly when aftermarket variant is mounted
    setVis('Splitter_Stock', bodyKit.frontSplitter === 'none');
    setVis('Diffuser_Stock', bodyKit.rearDiffuser === 'stock');
    setVis('Exhaust_Stock', exhaust.style === 'stock');
    setVis('Mirrors_Stock', bodyKit.mirrorStyle === 'stock');

    // 8 Sculpted Alloy Wheel Styles across all 4 wheels
    const activePrefix = WHEEL_NODE_PREFIX[wheels.design] ?? 'Rim_5Spoke';
    const allPrefixes = Object.values(WHEEL_NODE_PREFIX);
    for (const suffix of WHEEL_SUFFIXES) {
      for (const prefix of allPrefixes) {
        setVis(`${prefix}_${suffix}`, prefix === activePrefix);
      }
    }

    // 6. Cosmetic Stance (Wheel Offset, Visual Size, Camber — tire bottom stays flush with y = 0!)
    const fCamberRad = (Math.abs(stance.frontCamber) * Math.PI) / 180;
    const rCamberRad = (Math.abs(stance.rearCamber) * Math.PI) / 180;
    const wScale = wheels.wheelSize;
    const yFront = spec.wheelRadius * wScale * Math.cos(fCamberRad);
    const yRear = spec.wheelRadius * wScale * Math.cos(rCamberRad);

    const applyHubStance = (
      node: Object3D | null,
      sideSign: 1 | -1,
      axleZ: number,
      offset: number,
      yPos: number,
      camberRad: number,
    ) => {
      if (!node) return;
      node.position.set(sideSign * (spec.trackHalfX + offset), yPos, axleZ);
      node.scale.setScalar(wScale);
      node.rotation.order = 'YZX';
      // Negative camber tilts top of tire INWARD toward X=0 (+Z for left +X wheel, -Z for right -X wheel)
      node.rotation.z = sideSign * camberRad;
    };

    applyHubStance(bound.steerFL, 1, spec.frontAxleZ, stance.frontOffset, yFront, fCamberRad);
    applyHubStance(bound.steerFR, -1, spec.frontAxleZ, stance.frontOffset, yFront, fCamberRad);
    applyHubStance(bound.axleRL, 1, spec.rearAxleZ, stance.rearOffset, yRear, rCamberRad);
    applyHubStance(bound.axleRR, -1, spec.rearAxleZ, stance.rearOffset, yRear, rCamberRad);
  }, [clonedScene, bound, custom, carbonPbr, plateTex, activeHeadlightColor, lightsOn, spec]);

  const flameRef = useRef<Mesh>(null);
  const spotRef = useRef<SpotLight>(null);
  const aftermarketRef = useRef<Group>(null);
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
      // Pop-up headlight angle (respects auto / raised / sleepy-eye customization!)
      const popState = custom.lighting.popUpState;
      const popPitch =
        popState === 'raised'
          ? -0.42
          : popState === 'sleepy'
            ? -0.17
            : lightsOn
              ? -0.38
              : 0.0;
      if (bound.popUpL) bound.popUpL.rotation.x = popPitch;
      if (bound.popUpR) bound.popUpR.rotation.x = popPitch;

      const baseRideY = custom.stance.rideHeight;

      if (live) {
        const { state } = live;
        const speed = Math.hypot(state.vx, state.vz);
        const dirSign = state.reversing ? -1 : 1;
        spinAngle.current += (speed / (spec.wheelRadius * custom.wheels.wheelSize)) * dt * dirSign;

        for (const w of bound.wheels) {
          if (w) w.rotation.x = spinAngle.current;
        }
        const steerVis = state.steerInput * 0.46;
        if (bound.steerFL) bound.steerFL.rotation.y = steerVis;
        if (bound.steerFR) bound.steerFR.rotation.y = steerVis;
        if (bound.steeringWheel) bound.steeringWheel.rotation.z = state.steerInput * 1.8;

        const gutterDrop = state.gutterSuspensionDrop ?? 0;
        const gutterSide = state.gutterSide ?? 0;
        const gutterRollTilt = -gutterSide * Math.min(0.055, gutterDrop * 0.45);
        const targetRoll = Math.max(-0.13, Math.min(0.13, state.lateralG * 0.044 + gutterRollTilt));
        const targetPitch = Math.max(-0.048, Math.min(0.048, -state.weightTransfer * 0.04));
        smoothRoll.current += (targetRoll - smoothRoll.current) * (1 - Math.exp(-dt * 11));
        smoothPitch.current += (targetPitch - smoothPitch.current) * (1 - Math.exp(-dt * 10));
        smoothSuspDrop.current += (gutterDrop - smoothSuspDrop.current) * (1 - Math.exp(-dt * 12));
        const bump = speed > 4 ? Math.sin(clock.elapsedTime * 22) * 0.008 : 0;
        const chassisY = baseRideY + bump - smoothSuspDrop.current * 0.55;

        if (bound.chassis) {
          bound.chassis.rotation.z = smoothRoll.current;
          bound.chassis.rotation.x = smoothPitch.current;
          bound.chassis.position.y = chassisY;
        }
        if (aftermarketRef.current) {
          aftermarketRef.current.rotation.z = smoothRoll.current;
          aftermarketRef.current.rotation.x = smoothPitch.current;
          aftermarketRef.current.position.y = chassisY;
        }

        // Dynamic brake & reverse light emission
        bound.brakeMat.emissiveIntensity = state.braking ? 5.2 : lightsOn ? 1.65 : 0.4;
        if (custom.lighting.taillightStyle !== 'clear-jdm') {
          bound.brakeMat.color.set(
            state.braking
              ? '#FF2A32'
              : custom.lighting.taillightStyle === 'smoked'
                ? '#5C1116'
                : '#B91C1C',
          );
        }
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
      } else {
        // Static garage / preview pose: still apply cosmetic ride height smoothly!
        if (bound.chassis) {
          bound.chassis.position.y = baseRideY;
          bound.chassis.rotation.x = 0;
          bound.chassis.rotation.z = 0;
        }
        if (aftermarketRef.current) {
          aftermarketRef.current.position.y = baseRideY;
          aftermarketRef.current.rotation.x = 0;
          aftermarketRef.current.rotation.z = 0;
        }
        if (flameRef.current) {
          flameRef.current.visible = false;
        }
      }
    }
  });

  const bodyMatForParts =
    bound?.paintMat instanceof MeshPhysicalMaterial ? bound.paintMat : bound?.darkTrimMat;
  const spoilerMatForParts =
    bound?.spoilerMat instanceof MeshPhysicalMaterial ? bound.spoilerMat : bound?.carbonMat;
  const frontMatForParts =
    bound?.frontBumperMat instanceof MeshPhysicalMaterial ? bound.frontBumperMat : bound?.darkTrimMat;
  const rearMatForParts =
    bound?.rearBumperMat instanceof MeshPhysicalMaterial ? bound.rearBumperMat : bound?.darkTrimMat;
  const skirtMatForParts =
    bound?.sideSkirtMat instanceof MeshPhysicalMaterial ? bound.sideSkirtMat : bound?.darkTrimMat;
  const hoodMatForParts =
    bound?.hoodMat instanceof MeshPhysicalMaterial ? bound.hoodMat : bound?.darkTrimMat;
  const mirrorMatForParts =
    bound?.mirrorMat instanceof MeshPhysicalMaterial ? bound.mirrorMat : bound?.darkTrimMat;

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

      {/* Genuine Sculpted Multi-Zone GLB Automotive Model */}
      {clonedScene ? (
        <primitive object={clonedScene} />
      ) : (
        <FallbackCarMesh vehicleId={vehicleId} color={custom.paint.primaryColor} />
      )}

      {/* Sculpted Interchangeable Aftermarket Aero, Spoilers, Hoods, Exhausts, Lighting, Roll Cages & Decals */}
      {clonedScene &&
        bound &&
        !useLod &&
        bodyMatForParts &&
        spoilerMatForParts &&
        frontMatForParts &&
        rearMatForParts &&
        skirtMatForParts &&
        hoodMatForParts &&
        mirrorMatForParts && (
          <group ref={aftermarketRef}>
            <AftermarketParts
              vehicleId={vehicleId}
              custom={custom}
              lightsOn={lightsOn}
              bodyPaintMat={bodyMatForParts}
              spoilerMat={spoilerMatForParts}
              frontBumperMat={frontMatForParts}
              rearBumperMat={rearMatForParts}
              sideSkirtMat={skirtMatForParts}
              hoodMat={hoodMatForParts}
              mirrorMat={mirrorMatForParts}
              carbonMat={bound.carbonMat}
              darkTrimMat={bound.darkTrimMat}
            />
          </group>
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

      {/* Realistic Headlight Illumination (identical competitive intensity & range regardless of cosmetic tint!) */}
      {lightsOn && (
        <>
          <primitive object={spotTarget} />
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

      {/* Pure WebGL2 sprite driver tag */}
      {showTag && nickname && <DriverTagSprite nickname={nickname} />}
    </group>
  );
}
