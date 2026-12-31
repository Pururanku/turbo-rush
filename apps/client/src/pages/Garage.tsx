import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { CanvasTexture, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  CUSTOMIZATION_PRESETS,
  VEHICLE_LIST,
  createFactoryCustomization,
  type TimeOfDay,
  type VehicleCustomization,
  type VehicleId,
} from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { StatBar } from '../components/StatBar';
import { GaragePanel, type GarageTabId } from '../components/garage/GaragePanel';
import { getGuardrailPbrSet, getWorkshopFloorPbrSet, loadPbrTexture } from '../game/assets/pbrTextures';
import { getSocket } from '../game/networking/socket';
import { Effects } from '../game/rendering/Effects';
import { SceneEnvironment } from '../game/rendering/SceneEnvironment';
import { soundEngine } from '../game/systems/audio';
import { CarVisual } from '../game/vehicles/CarModel';
import { useAppStore } from '../stores/useAppStore';
import { useSettingsStore } from '../stores/useSettingsStore';

type WorkshopLighting = 'workshop' | 'daylight' | 'midnight';
type GarageCameraView = 'orbit' | 'front' | 'rear' | 'side' | 'wheels' | 'interior';

const CAMERA_PRESETS: Record<
  GarageCameraView,
  { label: string; pos: [number, number, number]; target: [number, number, number]; autoRotate: boolean }
> = {
  orbit: { label: '360°', pos: [4.35, 1.72, 4.75], target: [0, 0.62, 0], autoRotate: true },
  front: { label: 'Front', pos: [1.55, 1.15, 4.55], target: [0, 0.56, 0.6], autoRotate: false },
  rear: { label: 'Rear', pos: [-1.75, 1.28, -4.65], target: [0, 0.62, -0.55], autoRotate: false },
  side: { label: 'Side', pos: [5.35, 1.22, 0.15], target: [0, 0.58, 0], autoRotate: false },
  wheels: { label: 'Wheels', pos: [2.75, 0.62, 1.75], target: [0.65, 0.36, 1.1], autoRotate: false },
  interior: { label: 'Interior', pos: [0.35, 1.48, -0.55], target: [-0.28, 0.85, 0.82], autoRotate: false },
};

const SHOWCASE_CARS: {
  id: VehicleId;
  custom: VehicleCustomization;
  pos: [number, number, number];
  rotY: number;
}[] = [
  {
    id: 'kitsune',
    custom: CUSTOMIZATION_PRESETS[3].build('kitsune'),
    pos: [-3.95, 0, -0.9],
    rotY: 0.34,
  },
  {
    id: 'hayate',
    custom: CUSTOMIZATION_PRESETS[0].build('hayate'),
    pos: [-1.32, 0, -1.45],
    rotY: 0.12,
  },
  {
    id: 'shiden',
    custom: CUSTOMIZATION_PRESETS[2].build('shiden'),
    pos: [1.32, 0, -1.45],
    rotY: -0.12,
  },
  {
    id: 'enso',
    custom: CUSTOMIZATION_PRESETS[4].build('enso'),
    pos: [3.95, 0, -0.9],
    rotY: -0.34,
  },
];

function makePosterTex(title: string, subtitle: string, bg: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#D92C32';
  ctx.fillRect(0, 0, 256, 52);
  ctx.fillStyle = '#F4F0E8';
  ctx.font = 'italic bold 26px sans-serif';
  ctx.fillText(title, 20, 122);
  ctx.fillStyle = '#E9AA54';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(subtitle, 20, 158);
  ctx.strokeStyle = '#F4F0E8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(30, 320);
  ctx.quadraticCurveTo(130, 205, 220, 255);
  ctx.quadraticCurveTo(100, 290, 210, 344);
  ctx.stroke();
  ctx.strokeStyle = '#E9AA54';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, 236, 364);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Smoothly eases the workshop camera when switching presets without locking manual OrbitControls! */
function CameraPresetRig({
  cameraView,
  cameraJumpTick,
  showcaseMode,
}: {
  cameraView: GarageCameraView;
  cameraJumpTick: number;
  showcaseMode: boolean;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const animating = useRef(false);
  const goalPos = useRef(new Vector3(4.35, 1.72, 4.75));
  const goalTarget = useRef(new Vector3(0, 0.62, 0));

  useEffect(() => {
    if (showcaseMode) {
      goalPos.current.set(0, 2.95, 7.6);
      goalTarget.current.set(0, 0.68, -1.1);
    } else {
      const p = CAMERA_PRESETS[cameraView];
      goalPos.current.set(...p.pos);
      goalTarget.current.set(...p.target);
    }
    animating.current = true;
  }, [cameraView, cameraJumpTick, showcaseMode]);

  useFrame((_, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl || !animating.current) return;
    const alpha = 1 - Math.exp(-Math.min(delta, 0.05) * 6.5);
    camera.position.lerp(goalPos.current, alpha);
    ctrl.target.lerp(goalTarget.current, alpha);
    ctrl.update();
    if (
      camera.position.distanceTo(goalPos.current) < 0.03 &&
      ctrl.target.distanceTo(goalTarget.current) < 0.02
    ) {
      animating.current = false;
    }
  });

  const preset = CAMERA_PRESETS[cameraView];
  return (
    <OrbitControls
      ref={controlsRef}
      autoRotate={!showcaseMode && preset.autoRotate}
      autoRotateSpeed={0.55}
      enablePan={false}
      onStart={() => {
        animating.current = false;
      }}
      minDistance={showcaseMode ? 6.0 : cameraView === 'interior' ? 0.6 : 2.3}
      maxDistance={showcaseMode ? 13.5 : 8.8}
      maxPolarAngle={Math.PI / 2 - 0.04}
    />
  );
}

/**
 * Semi-realistic Japanese Tuner Workshop with live Workshop / Daylight / Midnight lighting switch.
 */
function TunerWorkshop({
  vehicleId,
  custom,
  lightingMode,
  cameraView,
  cameraJumpTick,
  showcaseMode,
}: {
  vehicleId: VehicleId;
  custom: VehicleCustomization;
  lightingMode: WorkshopLighting;
  cameraView: GarageCameraView;
  cameraJumpTick: number;
  showcaseMode: boolean;
}) {
  const floorPbr = useMemo(() => getWorkshopFloorPbrSet(), []);
  const outdoorPadPbr = useMemo(
    () => ({
      map: loadPbrTexture('workshop_floor_albedo.png', { srgb: true, repeat: [6, 6], anisotropy: 8 }),
      normalMap: loadPbrTexture('workshop_floor_normal.png', {
        srgb: false,
        repeat: [6, 6],
        anisotropy: 8,
      }),
      roughnessMap: loadPbrTexture('workshop_floor_roughness.png', {
        srgb: false,
        repeat: [6, 6],
        anisotropy: 8,
      }),
    }),
    [],
  );
  const shutterPbr = useMemo(() => getGuardrailPbrSet(), []);
  const poster1 = useMemo(() => makePosterTex('KUROYAMA', 'MIDNIGHT PASS', '#17243B'), []);
  const poster2 = useMemo(() => makePosterTex('SAPPHIRE', 'JDM WORKSHOP', '#0754A6'), []);
  const renderStyle = useSettingsStore((s) => s.renderStyle);

  const isDay = lightingMode === 'daylight';
  const isNight = lightingMode === 'midnight';
  const carTimeOfDay: TimeOfDay = isNight ? 'midnight' : isDay ? 'daylight' : 'overcast';
  const bgColor = isDay ? '#6CA7DF' : isNight ? '#0B1220' : '#14181F';
  const fogColor = isDay ? '#9BC0DE' : isNight ? '#101B2E' : '#14181F';

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[fogColor, 18, 42]} />

      <SceneEnvironment mode={lightingMode} />

      {isNight && <Stars radius={85} depth={30} count={900} factor={2.5} fade />}

      <hemisphereLight
        args={[
          isDay ? '#D8ECFF' : isNight ? '#7FA2DA' : '#E6EEF8',
          isDay ? '#3D483F' : '#1C2029',
          isDay ? 1.15 : isNight ? 0.65 : 0.78,
        ]}
      />
      <directionalLight
        position={isDay ? [7.5, 11, 6] : isNight ? [4.5, 8.5, 6] : [5.5, 9.5, 6.5]}
        intensity={isDay ? 2.6 : isNight ? 1.35 : 1.75}
        color={isDay ? '#FFF6E3' : isNight ? '#BBD7FF' : '#FFF7E8'}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />

      {lightingMode === 'workshop' && (
        <>
          <pointLight position={[0, 4.9, 1.4]} intensity={46} distance={22} decay={1.6} color="#F7FAFF" />
          <pointLight position={[-5.8, 3.3, -3.2]} intensity={22} distance={18} decay={1.7} color="#F5B864" />
          <pointLight position={[5.8, 3.3, -3.2]} intensity={24} distance={18} decay={1.7} color="#8CC8FF" />
        </>
      )}
      {isNight && (
        <>
          <pointLight position={[-5.5, 5.4, 3.2]} intensity={14} distance={24} decay={1.7} color="#F5C378" />
          <pointLight position={[5.0, 4.2, -3.5]} intensity={14} distance={22} decay={1.7} color="#7CB3FF" />
        </>
      )}

      {/* Sealed Epoxy Concrete Floor in Workshop OR Clean Mountain Overlook Pad in Daylight/Midnight */}
      {lightingMode === 'workshop' ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[28, 24]} />
          <meshStandardMaterial
            map={floorPbr.map}
            normalMap={floorPbr.normalMap}
            normalScale={new Vector2(0.45, 0.45)}
            roughnessMap={floorPbr.roughnessMap}
            color="#FFFFFF"
            roughness={0.6}
            metalness={0.14}
            envMapIntensity={1.15}
          />
        </mesh>
      ) : (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[56, 56]} />
            <meshStandardMaterial
              map={outdoorPadPbr.map}
              normalMap={outdoorPadPbr.normalMap}
              normalScale={new Vector2(0.22, 0.22)}
              roughnessMap={outdoorPadPbr.roughnessMap}
              color={isNight ? '#232934' : '#6F7782'}
              roughness={isNight ? 0.56 : 0.78}
              metalness={isNight ? 0.14 : 0.05}
              envMapIntensity={isNight ? 0.95 : 0.7}
            />
          </mesh>
          {/* Mountain overlook galvanized guardrail along back ridge */}
          <group position={[0, 0, -7.2]}>
            <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
              <boxGeometry args={[24, 0.28, 0.1]} />
              <meshStandardMaterial
                map={shutterPbr.map}
                normalMap={shutterPbr.normalMap}
                roughnessMap={shutterPbr.roughnessMap}
                color={isNight ? '#828B99' : '#B8C0CC'}
                metalness={0.68}
                roughness={0.42}
              />
            </mesh>
            {[-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10].map((px) => (
              <mesh key={px} position={[px, 0.34, -0.05]} castShadow>
                <boxGeometry args={[0.1, 0.68, 0.1]} />
                <meshStandardMaterial color="#4B5563" metalness={0.6} roughness={0.5} />
              </mesh>
            ))}
          </group>
        </group>
      )}

      {/* Indoor Japanese Tuner Workshop Architecture (visible in Workshop mode) */}
      {lightingMode === 'workshop' && (
        <group>
          <mesh position={[0, 3.0, -6.5]} receiveShadow>
            <boxGeometry args={[22, 6.0, 0.3]} />
            <meshStandardMaterial color="#2A2F38" roughness={0.86} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.6, -6.32]}>
            <boxGeometry args={[22, 1.2, 0.08]} />
            <meshStandardMaterial color="#1E2229" roughness={0.78} metalness={0.12} />
          </mesh>
          {[-3.4, 3.4].map((dx) => (
            <group key={dx} position={[dx, 2.2, -6.28]}>
              <mesh receiveShadow>
                <boxGeometry args={[5.4, 4.4, 0.14]} />
                <meshStandardMaterial
                  map={shutterPbr.map}
                  normalMap={shutterPbr.normalMap}
                  roughnessMap={shutterPbr.roughnessMap}
                  color="#636B78"
                  metalness={0.65}
                  roughness={0.48}
                />
              </mesh>
              {[-2.74, 2.74].map((tx) => (
                <mesh key={tx} position={[tx, 0, 0.08]}>
                  <boxGeometry args={[0.14, 4.5, 0.14]} />
                  <meshStandardMaterial color="#252932" metalness={0.7} roughness={0.4} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Left Wall + Motorsport Posters */}
          <mesh position={[-8.6, 3.0, 0]} receiveShadow>
            <boxGeometry args={[0.3, 6.0, 18]} />
            <meshStandardMaterial color="#262B33" roughness={0.88} metalness={0.06} />
          </mesh>
          {[
            { z: -2.2, tex: poster1 },
            { z: 0.3, tex: poster2 },
          ].map((p, idx) => (
            <group key={idx} position={[-8.4, 2.8, p.z]} rotation={[0, Math.PI / 2, 0]}>
              <mesh position={[0, 0, -0.02]}>
                <boxGeometry args={[1.48, 2.14, 0.04]} />
                <meshStandardMaterial color="#14161B" roughness={0.4} metalness={0.5} />
              </mesh>
              <mesh>
                <planeGeometry args={[1.36, 2.02]} />
                <meshStandardMaterial map={p.tex} roughness={0.35} />
              </mesh>
            </group>
          ))}

          {/* Overhead Suspended Fluorescent Shop Light Banks */}
          {[-2.2, 1.8].map((z) => (
            <group key={z} position={[0, 5.2, z]}>
              <mesh>
                <boxGeometry args={[9.6, 0.14, 0.42]} />
                <meshStandardMaterial color="#2D323C" metalness={0.75} roughness={0.38} />
              </mesh>
              <mesh position={[0, -0.08, 0]}>
                <boxGeometry args={[9.1, 0.05, 0.2]} />
                <meshStandardMaterial
                  color="#FFFFFF"
                  emissive="#F6FAFF"
                  emissiveIntensity={2.8}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}

          {/* Two-Post Hydraulic Lift */}
          {!showcaseMode && (
            <group position={[0, 0, -0.6]}>
              {[-2.65, 2.65].map((lx) => (
                <group key={lx} position={[lx, 0, 0]}>
                  <mesh position={[0, 1.95, 0]} castShadow>
                    <boxGeometry args={[0.26, 3.9, 0.34]} />
                    <meshStandardMaterial color="#B8252A" metalness={0.45} roughness={0.36} />
                  </mesh>
                  <mesh position={[0, 0.04, 0]}>
                    <boxGeometry args={[0.56, 0.08, 0.62]} />
                    <meshStandardMaterial color="#2D323B" metalness={0.78} roughness={0.42} />
                  </mesh>
                  <mesh
                    position={[lx > 0 ? -0.45 : 0.45, 0.14, 0.45]}
                    rotation={[0, lx > 0 ? 0.5 : -0.5, 0]}
                  >
                    <boxGeometry args={[0.92, 0.11, 0.12]} />
                    <meshStandardMaterial color="#383E4A" metalness={0.75} roughness={0.4} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 3.88, 0]}>
                <boxGeometry args={[5.56, 0.22, 0.24]} />
                <meshStandardMaterial color="#9E2025" metalness={0.48} roughness={0.38} />
              </mesh>
            </group>
          )}

          {/* Rolling Tool Chest & Multi-Tier Tire Rack */}
          <group position={[-6.8, 0, -4.4]} rotation={[0, 0.35, 0]}>
            <mesh position={[0, 0.72, 0]} castShadow>
              <boxGeometry args={[1.38, 1.24, 0.68]} />
              <meshStandardMaterial color="#C8282E" metalness={0.55} roughness={0.32} />
            </mesh>
            <mesh position={[0, 1.36, 0]}>
              <boxGeometry args={[1.4, 0.04, 0.7]} />
              <meshStandardMaterial color="#181B20" roughness={0.85} />
            </mesh>
            {[0.28, 0.5, 0.72, 0.94, 1.16].map((dy) => (
              <mesh key={dy} position={[0, dy, 0.35]}>
                <boxGeometry args={[1.18, 0.045, 0.035]} />
                <meshStandardMaterial color="#D8DEE6" metalness={0.9} roughness={0.22} />
              </mesh>
            ))}
          </group>
          <group position={[6.7, 0, -4.3]} rotation={[0, -0.35, 0]}>
            {[-1.1, 1.1].map((rx) => (
              <mesh key={rx} position={[rx, 1.1, 0]}>
                <boxGeometry args={[0.08, 2.2, 0.72]} />
                <meshStandardMaterial color="#38404C" metalness={0.75} roughness={0.4} />
              </mesh>
            ))}
            {[0.55, 1.45].map((ry) => (
              <group key={ry} position={[0, ry, 0]}>
                <mesh position={[0, -0.28, 0]}>
                  <boxGeometry args={[2.24, 0.07, 0.62]} />
                  <meshStandardMaterial color="#4B5563" metalness={0.7} roughness={0.42} />
                </mesh>
                {[-0.78, -0.26, 0.26, 0.78].map((tx) => (
                  <mesh key={tx} position={[tx, 0.08, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                    <torusGeometry args={[0.25, 0.11, 12, 22]} />
                    <meshStandardMaterial color="#1B1E23" roughness={0.86} metalness={0.05} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        </group>
      )}

      {/* Hero Sculpted Vehicle(s) */}
      {showcaseMode ? (
        <group>
          {SHOWCASE_CARS.map((c) => (
            <group key={c.id} position={c.pos} rotation={[0, c.rotY, 0]}>
              <CarVisual
                vehicleId={c.id}
                color={c.custom.paint.primaryColor}
                customization={c.custom}
                isLocal={false}
                timeOfDay={carTimeOfDay}
                renderStyle={renderStyle}
                headlightQuality="low"
              />
            </group>
          ))}
        </group>
      ) : (
        <CarVisual
          vehicleId={vehicleId}
          color={custom.paint.primaryColor}
          customization={custom}
          isLocal={isNight}
          timeOfDay={carTimeOfDay}
          renderStyle={renderStyle}
          headlightQuality={isNight ? 'high' : 'low'}
        />
      )}

      <CameraPresetRig
        cameraView={cameraView}
        cameraJumpTick={cameraJumpTick}
        showcaseMode={showcaseMode}
      />

      <Effects enableDof={false} />
    </>
  );
}

export function Garage() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const customization = useAppStore((s) => s.customization);
  const savedBuilds = useAppStore((s) => s.savedBuilds);
  const customColors = useAppStore((s) => s.customColors);
  const garageReturnScreen = useAppStore((s) => s.garageReturnScreen);
  const room = useAppStore((s) => s.room);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setCustomization = useAppStore((s) => s.setCustomization);
  const resetCustomizationToFactory = useAppStore((s) => s.resetCustomizationToFactory);
  const addCustomColor = useAppStore((s) => s.addCustomColor);
  const removeCustomColor = useAppStore((s) => s.removeCustomColor);
  const saveBuild = useAppStore((s) => s.saveBuild);
  const loadBuild = useAppStore((s) => s.loadBuild);
  const renameBuild = useAppStore((s) => s.renameBuild);
  const duplicateBuild = useAppStore((s) => s.duplicateBuild);
  const deleteBuild = useAppStore((s) => s.deleteBuild);
  const setRoom = useAppStore((s) => s.setRoom);
  const setScreen = useAppStore((s) => s.setScreen);

  const [showcaseMode, setShowcaseMode] = useState(false);
  const [activeTab, setActiveTab] = useState<GarageTabId>('paint');
  const [lightingMode, setLightingMode] = useState<WorkshopLighting>('workshop');
  const [cameraView, setCameraView] = useState<GarageCameraView>('orbit');
  const [cameraJumpTick, setCameraJumpTick] = useState(0);
  const [compareStock, setCompareStock] = useState(false);
  const [undoStack, setUndoStack] = useState<VehicleCustomization[]>([]);
  const [redoStack, setRedoStack] = useState<VehicleCustomization[]>([]);

  const activeVehicle = VEHICLE_LIST.find((v) => v.id === vehicleId) ?? VEHICLE_LIST[0];
  const factoryPreview = useMemo(() => createFactoryCustomization(activeVehicle.id), [activeVehicle.id]);
  const displayedCustom = compareStock ? factoryPreview : customization;

  const commitCustomization = (next: VehicleCustomization) => {
    setCompareStock(false);
    setUndoStack((prev) => [...prev.slice(-24), customization]);
    setRedoStack([]);
    setCustomization(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, customization]);
    setCustomization(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, customization]);
    setCustomization(next);
  };

  const handleTabChange = (tab: GarageTabId) => {
    setActiveTab(tab);
    if (tab === 'wheels' || tab === 'stance') {
      setCameraView('wheels');
      setCameraJumpTick((t) => t + 1);
    } else if (tab === 'spoilers' || tab === 'exhaust') {
      setCameraView('rear');
      setCameraJumpTick((t) => t + 1);
    } else if (tab === 'hood' || tab === 'lighting') {
      setCameraView('front');
      setCameraJumpTick((t) => t + 1);
    } else if (tab === 'interior') {
      setCameraView('interior');
      setCameraJumpTick((t) => t + 1);
    }
  };

  const applyAndExit = () => {
    soundEngine.playMenuConfirm();
    const s = useAppStore.getState();
    if (room && garageReturnScreen === 'lobby') {
      getSocket().emit(
        'player:update',
        {
          vehicleId: s.vehicleId,
          color: s.color,
          vinyl: s.vinyl,
          wheelStyle: s.wheelStyle,
          spoilerStyle: s.spoilerStyle,
          headlightTint: s.headlightTint,
          customization: s.customization,
        },
        (res) => {
          if (res.ok) setRoom(res.data);
          setScreen('lobby');
        },
      );
      return;
    }
    setScreen('menu');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#14181F]" data-testid="garage-screen">
      {/* Full-Viewport 3D Interactive Workshop */}
      <div className="absolute inset-0">
        <Canvas
          key={showcaseMode ? 'showcase' : 'single'}
          shadows
          dpr={[1, 1.75]}
          camera={{
            position: showcaseMode ? [0, 2.95, 7.6] : [4.35, 1.72, 4.75],
            fov: showcaseMode ? 46 : 41,
          }}
          gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
        >
          <TunerWorkshop
            vehicleId={activeVehicle.id}
            custom={displayedCustom}
            lightingMode={lightingMode}
            cameraView={cameraView}
            cameraJumpTick={cameraJumpTick}
            showcaseMode={showcaseMode}
          />
        </Canvas>
      </div>

      {/* Workshop Overlay HUD (strict flex column with shrink-0 top/bottom & min-h-0 flex-1 middle — ZERO overlap!) */}
      <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between gap-2 p-4">
        {/* Top Row (single compact bar): Machine Badge + Action Buttons */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          {/* Compact Vehicle Title & Spec Pill */}
          <div className="touge-panel touge-accent-bar flex items-center gap-4 rounded-sm px-3.5 py-2">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="font-display text-[9px] uppercase tracking-[0.22em] text-[#E9AA54]">
                  {showcaseMode
                    ? 'JDM SHOWCASE · 4 CUSTOM BUILDS'
                    : `JDM Workshop · ${activeVehicle.jpLabel}`}
                </p>
                {!showcaseMode && (
                  <>
                    <span className="rounded-sm bg-[#17243B] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-300">
                      {activeVehicle.drivetrain}
                    </span>
                    <span className="rounded-sm border border-[#F4F0E8]/25 bg-[#F4F0E8]/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#F4F0E8]">
                      {displayedCustom.personalization.plateText}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <h1 className="font-display text-xl font-black italic leading-tight text-[#F4F0E8] md:text-2xl">
                  {showcaseMode ? 'KITSUNE · HAYATE · SHIDEN · ENSO' : activeVehicle.name}
                </h1>
                {!showcaseMode && displayedCustom.personalization.vehicleNickname && (
                  <span className="text-[11px] italic text-[#E9AA54]">
                    &ldquo;{displayedCustom.personalization.vehicleNickname}&rdquo;
                  </span>
                )}
              </div>
            </div>
            {!showcaseMode && (
              <div className="hidden w-48 grid-cols-2 gap-x-3 gap-y-0.5 border-l border-[#F4F0E8]/12 pl-3 xl:grid">
                <StatBar label="Speed" value={activeVehicle.stats.topSpeed} color="#D92C32" />
                <StatBar label="Accel" value={activeVehicle.stats.acceleration} color="#E9AA54" />
                <StatBar label="Grip" value={activeVehicle.stats.handling} color="#F4F0E8" />
                <StatBar label="Boost" value={activeVehicle.stats.boost} color="#263E34" />
              </div>
            )}
          </div>

          {/* Right Action Controls: Undo / Redo / Compare / Reset / Showcase / Apply */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {!showcaseMode && (
              <>
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  data-testid="garage-undo-btn"
                  onClick={handleUndo}
                  className="font-display cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#12151B]/90 px-2.5 py-1.5 text-[10px] uppercase text-[#F4F0E8] disabled:opacity-35"
                >
                  Undo
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  data-testid="garage-redo-btn"
                  onClick={handleRedo}
                  className="font-display cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#12151B]/90 px-2.5 py-1.5 text-[10px] uppercase text-[#F4F0E8] disabled:opacity-35"
                >
                  Redo
                </button>
                <button
                  type="button"
                  data-testid="garage-compare-btn"
                  onClick={() => setCompareStock((v) => !v)}
                  className={`font-display cursor-pointer rounded-sm border px-2.5 py-1.5 text-[10px] uppercase ${
                    compareStock
                      ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                      : 'border-[#F4F0E8]/20 bg-[#12151B]/90 text-[#F4F0E8]'
                  }`}
                >
                  {compareStock ? 'Viewing Stock' : 'Compare Stock'}
                </button>
                <button
                  type="button"
                  data-testid="garage-reset-factory-btn"
                  onClick={() => {
                    soundEngine.playMenuSelect();
                    setUndoStack((prev) => [...prev.slice(-24), customization]);
                    setRedoStack([]);
                    resetCustomizationToFactory();
                  }}
                  className="font-display cursor-pointer rounded-sm border border-[#D92C32]/50 bg-[#12151B]/90 px-2.5 py-1.5 text-[10px] uppercase text-rose-300 hover:bg-[#D92C32]/20"
                >
                  Reset
                </button>
              </>
            )}

            <Button
              variant={showcaseMode ? 'primary' : 'secondary'}
              size="sm"
              data-testid="garage-showcase-toggle"
              onClick={() => setShowcaseMode((v) => !v)}
            >
              {showcaseMode ? 'Single Car' : 'Showcase'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              data-testid="garage-apply-return"
              onClick={applyAndExit}
            >
              {room && garageReturnScreen === 'lobby' ? 'Apply & Return to Lobby' : 'Back to Menu'}
            </Button>
          </div>
        </div>

        {/* Center Section (min-h-0 flex-1): Bottom-left Lighting/Camera Controls + Right Workshop Drawer */}
        <div className="flex min-h-0 flex-1 items-stretch justify-between gap-4 overflow-hidden">
          <div className="flex flex-1 flex-col items-start justify-end gap-1.5">
            {compareStock && !showcaseMode && (
              <div
                className="rounded-sm border border-[#E9AA54] bg-[#15171B]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E9AA54]"
                data-testid="garage-compare-banner"
              >
                Before / After · Previewing Factory Stock Spec
              </div>
            )}

            {/* Preview Lighting & Camera Presets docked cleanly above the 7-car roster */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <div className="flex rounded-sm border border-[#F4F0E8]/18 bg-[#12151B]/88 p-0.5 backdrop-blur-sm">
                {(['workshop', 'daylight', 'midnight'] as WorkshopLighting[]).map((lm) => (
                  <button
                    key={lm}
                    type="button"
                    data-testid={`garage-light-${lm}`}
                    onClick={() => setLightingMode(lm)}
                    className={`font-display cursor-pointer rounded-sm px-2 py-1 text-[10px] uppercase ${
                      lightingMode === lm
                        ? 'bg-[#E9AA54] font-bold text-[#15171B]'
                        : 'text-[#F4F0E8]/75 hover:text-[#F4F0E8]'
                    }`}
                  >
                    {lm}
                  </button>
                ))}
              </div>

              {!showcaseMode && (
                <div className="flex rounded-sm border border-[#F4F0E8]/18 bg-[#12151B]/88 p-0.5 backdrop-blur-sm">
                  {(Object.keys(CAMERA_PRESETS) as GarageCameraView[]).map((cv) => (
                    <button
                      key={cv}
                      type="button"
                      data-testid={`garage-cam-${cv}`}
                      onClick={() => {
                        setCameraView(cv);
                        setCameraJumpTick((t) => t + 1);
                      }}
                      className={`font-display cursor-pointer rounded-sm px-2 py-1 text-[10px] uppercase ${
                        cameraView === cv
                          ? 'bg-[#38BDF8] font-bold text-[#0F1115]'
                          : 'text-[#F4F0E8]/75 hover:text-[#F4F0E8]'
                      }`}
                    >
                      {CAMERA_PRESETS[cv].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {!showcaseMode && (
            <GaragePanel
              activeTab={activeTab}
              onTabChange={handleTabChange}
              vehicle={activeVehicle}
              custom={customization}
              onChange={commitCustomization}
              customColors={customColors}
              onAddCustomColor={addCustomColor}
              onRemoveCustomColor={removeCustomColor}
              savedBuilds={savedBuilds}
              onSaveBuild={saveBuild}
              onLoadBuild={(id) => {
                setCompareStock(false);
                loadBuild(id);
              }}
              onRenameBuild={renameBuild}
              onDuplicateBuild={duplicateBuild}
              onDeleteBuild={deleteBuild}
            />
          )}
        </div>

        {/* Bottom Rail (shrink-0): 7-Car JDM Roster Selector */}
        <div className="pointer-events-auto grid max-w-4xl shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {VEHICLE_LIST.map((v) => {
            const selected = !showcaseMode && v.id === vehicleId;
            return (
              <button
                key={v.id}
                type="button"
                data-testid={`garage-car-${v.id}`}
                onClick={() => {
                  soundEngine.playVehicleSelect();
                  setShowcaseMode(false);
                  setCompareStock(false);
                  setUndoStack([]);
                  setRedoStack([]);
                  setVehicleId(v.id);
                }}
                className={`font-display cursor-pointer rounded-sm border px-2.5 py-1.5 text-left italic transition-all ${
                  selected
                    ? 'border-[#D92C32] bg-[#D92C32]/90 text-[#F4F0E8]'
                    : 'touge-panel border-[#F4F0E8]/18 text-[#F4F0E8]/85 hover:border-[#E9AA54]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-black uppercase">
                  <span>{v.name}</span>
                  <span className="font-mono text-[9px] not-italic opacity-75">
                    {v.drivetrain}
                  </span>
                </div>
                <div className="mt-0.5 truncate font-sans text-[9px] not-italic text-[#F4F0E8]/70">
                  {v.category}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
