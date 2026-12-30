import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CanvasTexture, SRGBColorSpace, Vector2 } from 'three';
import {
  HEADLIGHT_TINTS,
  SPOILER_STYLES,
  VEHICLE_LIST,
  VINYL_STYLES,
  WHEEL_STYLES,
  type HeadlightTint,
  type SpoilerStyle,
  type VehicleId,
  type VinylStyle,
  type WheelStyle,
} from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ColorSwatches } from '../components/ColorSwatches';
import { Panel } from '../components/Panel';
import { StatBar } from '../components/StatBar';
import { getGuardrailPbrSet, getWorkshopFloorPbrSet } from '../game/assets/pbrTextures';
import { Effects } from '../game/rendering/Effects';
import { SceneEnvironment } from '../game/rendering/SceneEnvironment';
import { soundEngine } from '../game/systems/audio';
import { CarVisual } from '../game/vehicles/CarModel';
import { useAppStore } from '../stores/useAppStore';
import { useSettingsStore } from '../stores/useSettingsStore';

const VINYL_LABELS: Record<VinylStyle, string> = {
  'two-tone': 'Two-Tone',
  clean: 'Clean',
  'racing-stripe': 'Stripe',
  'touge-club': 'Touge Club',
};

const WHEEL_LABELS: Record<WheelStyle, string> = {
  '5-spoke': '5-Spoke',
  mesh: 'Mesh',
  'deep-dish': 'Deep Dish',
  'rally-gold': 'Rally Gold',
};

const SPOILER_LABELS: Record<SpoilerStyle, string> = {
  stock: 'Factory',
  'gt-wing': 'GT Wing',
  ducktail: 'Ducktail',
  none: 'Wingless',
};

const HEADLIGHT_LABELS: Record<HeadlightTint, string> = {
  warm: 'Warm Hal.',
  xenon: 'Xenon Ice',
  'amber-fog': 'Amber Fog',
};

const SHOWCASE_NEW_CARS: {
  id: VehicleId;
  color: string;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  pos: [number, number, number];
  rotY: number;
}[] = [
  {
    id: 'kitsune',
    color: '#E9AA54',
    vinyl: 'clean',
    wheelStyle: 'deep-dish',
    spoilerStyle: 'gt-wing',
    headlightTint: 'warm',
    pos: [-3.95, 0, -0.9],
    rotY: 0.34,
  },
  {
    id: 'hayate',
    color: '#1E4DB7',
    vinyl: 'touge-club',
    wheelStyle: 'rally-gold',
    spoilerStyle: 'stock',
    headlightTint: 'amber-fog',
    pos: [-1.32, 0, -1.45],
    rotY: 0.12,
  },
  {
    id: 'shiden',
    color: '#8E99A8',
    vinyl: 'racing-stripe',
    wheelStyle: 'mesh',
    spoilerStyle: 'gt-wing',
    headlightTint: 'xenon',
    pos: [1.32, 0, -1.45],
    rotY: -0.12,
  },
  {
    id: 'enso',
    color: '#2F6B4F',
    vinyl: 'racing-stripe',
    wheelStyle: '5-spoke',
    spoilerStyle: 'ducktail',
    headlightTint: 'warm',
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

/**
 * Semi-realistic Japanese Tuner Workshop Garage:
 * - HDR studio softbox PMREM reflections sweeping across clearcoat paint & alloy rims
 * - Sealed epoxy-concrete PBR floor with normal/roughness sheen & painted safety bay
 * - Two-post hydraulic vehicle lift, detailed drawer rolling tool chest, multi-tier tire rack,
 *   corrugated rolling steel shutter doors, workbench, framed posters & overhead shop lights
 */
function TunerWorkshop({
  vehicleId,
  color,
  vinyl,
  wheelStyle,
  spoilerStyle,
  headlightTint,
  showcaseMode,
}: {
  vehicleId: VehicleId;
  color: string;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  showcaseMode: boolean;
}) {
  const floorPbr = useMemo(() => getWorkshopFloorPbrSet(), []);
  const shutterPbr = useMemo(() => getGuardrailPbrSet(), []);
  const poster1 = useMemo(() => makePosterTex('KUROYAMA', 'MIDNIGHT PASS', '#17243B'), []);
  const poster2 = useMemo(() => makePosterTex('TURBO RUSH', '7-CAR TOUGE', '#263E34'), []);
  const renderStyle = useSettingsStore((s) => s.renderStyle);

  return (
    <>
      <color attach="background" args={['#14181F']} />
      <fog attach="fog" args={['#14181F', 16, 34]} />

      {/* Studio Softbox HDR PMREM Environment for crisp metallic automotive paint reflections */}
      <SceneEnvironment mode="workshop" />

      <hemisphereLight args={['#E6EEF8', '#222630', 0.72]} />
      <directionalLight
        position={[5.5, 9.5, 6.5]}
        intensity={1.65}
        color="#FFF7E8"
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
      <pointLight position={[0, 4.9, 1.4]} intensity={42} distance={22} decay={1.6} color="#F7FAFF" />
      <pointLight position={[-5.8, 3.3, -3.2]} intensity={20} distance={18} decay={1.7} color="#F5B864" />
      <pointLight position={[5.8, 3.3, -3.2]} intensity={18} distance={18} decay={1.7} color="#9AC5FA" />

      {/* Sealed Epoxy Concrete Workshop Floor with PBR Normal & Specular Roughness */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 18]} />
        <meshStandardMaterial
          map={floorPbr.map}
          normalMap={floorPbr.normalMap}
          normalScale={new Vector2(0.45, 0.45)}
          roughnessMap={floorPbr.roughnessMap}
          roughness={0.62}
          metalness={0.14}
          envMapIntensity={1.1}
        />
      </mesh>

      {/* Back Workshop Concrete Wall, Wainscoting & Corrugated Steel Shutter Doors */}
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
          {/* Corrugated steel roll-up bay door */}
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
          {/* Steel door frame tracks */}
          {[-2.74, 2.74].map((tx) => (
            <mesh key={tx} position={[tx, 0, 0.08]}>
              <boxGeometry args={[0.14, 4.5, 0.14]} />
              <meshStandardMaterial color="#252932" metalness={0.7} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Left Wall with Framed Motorsport Posters */}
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

      {/* Two-Post Hydraulic Automotive Lift (behind car bay, framing single car nicely!) */}
      {!showcaseMode && (
        <group position={[0, 0, -0.6]}>
          {[-2.65, 2.65].map((lx) => (
            <group key={lx} position={[lx, 0, 0]}>
              {/* Steel lift column */}
              <mesh position={[0, 1.95, 0]} castShadow>
                <boxGeometry args={[0.26, 3.9, 0.34]} />
                <meshStandardMaterial color="#B8252A" metalness={0.45} roughness={0.36} />
              </mesh>
              {/* Bolted steel floor anchor plate */}
              <mesh position={[0, 0.04, 0]}>
                <boxGeometry args={[0.56, 0.08, 0.62]} />
                <meshStandardMaterial color="#2D323B" metalness={0.78} roughness={0.42} />
              </mesh>
              {/* Swing-out hydraulic lift arm parked neatly */}
              <mesh position={[lx > 0 ? -0.45 : 0.45, 0.14, 0.45]} rotation={[0, lx > 0 ? 0.5 : -0.5, 0]}>
                <boxGeometry args={[0.92, 0.11, 0.12]} />
                <meshStandardMaterial color="#383E4A" metalness={0.75} roughness={0.4} />
              </mesh>
            </group>
          ))}
          {/* Overhead lift equalizer steel gantry beam */}
          <mesh position={[0, 3.88, 0]}>
            <boxGeometry args={[5.56, 0.22, 0.24]} />
            <meshStandardMaterial color="#9E2025" metalness={0.48} roughness={0.38} />
          </mesh>
        </group>
      )}

      {/* Detailed Multi-Drawer Rolling Mechanic's Tool Chest (replaces primitive red cube!) */}
      <group position={[-6.8, 0, -4.4]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[1.38, 1.24, 0.68]} />
          <meshStandardMaterial color="#C8282E" metalness={0.55} roughness={0.32} />
        </mesh>
        {/* Black rubberized mechanic's work mat on top */}
        <mesh position={[0, 1.36, 0]}>
          <boxGeometry args={[1.4, 0.04, 0.7]} />
          <meshStandardMaterial color="#181B20" roughness={0.85} />
        </mesh>
        {/* Brushed aluminum drawer handles (5 stacked drawers) */}
        {[0.28, 0.5, 0.72, 0.94, 1.16].map((dy) => (
          <mesh key={dy} position={[0, dy, 0.35]}>
            <boxGeometry args={[1.18, 0.045, 0.035]} />
            <meshStandardMaterial color="#D8DEE6" metalness={0.9} roughness={0.22} />
          </mesh>
        ))}
        {/* Caster wheels */}
        {[
          [-0.55, 0.06, -0.24],
          [0.55, 0.06, -0.24],
          [-0.55, 0.06, 0.24],
          [0.55, 0.06, 0.24],
        ].map(([cx, cy, cz], ci) => (
          <mesh key={ci} position={[cx, cy, cz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.06, 0.06, 0.05, 10]} />
            <meshStandardMaterial color="#1C1F25" roughness={0.8} />
          </mesh>
        ))}
      </group>

      {/* Multi-Tier Steel Tire Rack with Semi-Slick Track Tires */}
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

      {/* Hero Sculpted GLB Vehicle(s) */}
      {showcaseMode ? (
        <group>
          {SHOWCASE_NEW_CARS.map((c) => (
            <group key={c.id} position={c.pos} rotation={[0, c.rotY, 0]}>
              <CarVisual
                vehicleId={c.id}
                color={c.color}
                vinyl={c.vinyl}
                wheelStyle={c.wheelStyle}
                spoilerStyle={c.spoilerStyle}
                headlightTint={c.headlightTint}
                isLocal={false}
                timeOfDay="overcast"
                renderStyle={renderStyle}
                headlightQuality="low"
              />
            </group>
          ))}
        </group>
      ) : (
        <CarVisual
          vehicleId={vehicleId}
          color={color}
          vinyl={vinyl}
          wheelStyle={wheelStyle}
          spoilerStyle={spoilerStyle}
          headlightTint={headlightTint}
          isLocal={false}
          timeOfDay="overcast"
          renderStyle={renderStyle}
          headlightQuality="low"
        />
      )}

      <OrbitControls
        autoRotate={!showcaseMode}
        autoRotateSpeed={0.7}
        enablePan={false}
        target={showcaseMode ? [0, 0.68, -1.1] : [0, 0.62, 0]}
        minDistance={showcaseMode ? 6.2 : 3.6}
        maxDistance={showcaseMode ? 13.5 : 8.2}
        maxPolarAngle={Math.PI / 2 - 0.05}
      />

      <Effects enableDof={false} />
    </>
  );
}

export function Garage() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const wheelStyle = useAppStore((s) => s.wheelStyle);
  const spoilerStyle = useAppStore((s) => s.spoilerStyle);
  const headlightTint = useAppStore((s) => s.headlightTint);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setColor = useAppStore((s) => s.setColor);
  const setVinyl = useAppStore((s) => s.setVinyl);
  const setWheelStyle = useAppStore((s) => s.setWheelStyle);
  const setSpoilerStyle = useAppStore((s) => s.setSpoilerStyle);
  const setHeadlightTint = useAppStore((s) => s.setHeadlightTint);
  const setScreen = useAppStore((s) => s.setScreen);

  const [showcaseMode, setShowcaseMode] = useState(false);

  const activeVehicle = VEHICLE_LIST.find((v) => v.id === vehicleId) ?? VEHICLE_LIST[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#14181F]" data-testid="garage-screen">
      <div className="absolute inset-0">
        <Canvas
          key={showcaseMode ? 'showcase' : 'single'}
          shadows
          dpr={[1, 1.75]}
          camera={{
            position: showcaseMode ? [0, 2.95, 7.6] : [4.45, 1.78, 4.95],
            fov: showcaseMode ? 46 : 41,
          }}
          gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
        >
          <TunerWorkshop
            vehicleId={activeVehicle.id}
            color={color}
            vinyl={vinyl}
            wheelStyle={wheelStyle}
            spoilerStyle={spoilerStyle}
            headlightTint={headlightTint}
            showcaseMode={showcaseMode}
          />
        </Canvas>
      </div>

      <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between p-5 md:p-8">
        {/* Top bar */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="touge-panel touge-accent-bar rounded-sm px-5 py-3">
            <div className="flex items-center gap-2">
              <p className="font-display text-[11px] uppercase tracking-[0.26em] text-[#E9AA54]">
                {showcaseMode
                  ? 'NEW EXPANSION LINEUP · 4 MACHINES'
                  : `Tuner Workshop · ${activeVehicle.jpLabel}`}
              </p>
              {!showcaseMode && (
                <span className="rounded-sm bg-[#17243B] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                  {activeVehicle.drivetrain}
                </span>
              )}
            </div>
            <h1 className="font-display text-3xl font-black italic text-[#F4F0E8]">
              {showcaseMode ? 'KITSUNE · HAYATE · SHIDEN · ENSO' : activeVehicle.name}
            </h1>
            <p className="mt-0.5 text-xs text-[#F4F0E8]/75">
              {showcaseMode
                ? 'Rotary Coupe · AWD Rally Sedan · Twin-Turbo GT · Open-Top Roadster'
                : activeVehicle.tagline}
            </p>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <Button
              variant={showcaseMode ? 'primary' : 'secondary'}
              size="sm"
              data-testid="garage-showcase-toggle"
              onClick={() => setShowcaseMode((v) => !v)}
            >
              {showcaseMode ? 'Single Car View' : 'New Cars Showcase'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
              Back to Menu
            </Button>
          </div>
        </div>

        {/* Bottom controls: 7-Car Roster + Full Customization Panel */}
        <div className="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-end">
          <div className="pointer-events-auto grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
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
                    setVehicleId(v.id);
                  }}
                  className={`font-display cursor-pointer rounded-sm border px-3 py-2 text-left italic transition-all ${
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

          {!showcaseMode && (
            <Panel className="pointer-events-auto w-full max-w-sm space-y-3 p-4">
              <div className="space-y-1.5">
                <StatBar label="Top Speed" value={activeVehicle.stats.topSpeed} color="#D92C32" />
                <StatBar
                  label="Acceleration"
                  value={activeVehicle.stats.acceleration}
                  color="#E9AA54"
                />
                <StatBar label="Cornering" value={activeVehicle.stats.handling} color="#F4F0E8" />
                <StatBar label="Turbo Boost" value={activeVehicle.stats.boost} color="#263E34" />
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                  Metallic Clearcoat Paint
                </div>
                <ColorSwatches value={color} onChange={setColor} />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[10px]">
                <div className="space-y-1">
                  <div className="uppercase tracking-wider text-[#F4F0E8]/70">Vinyl Livery</div>
                  <div className="grid grid-cols-2 gap-1">
                    {VINYL_STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setVinyl(style)}
                        className={`font-display cursor-pointer rounded-sm border px-1.5 py-1 uppercase ${
                          vinyl === style
                            ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {VINYL_LABELS[style]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="uppercase tracking-wider text-[#F4F0E8]/70">Alloy Wheels</div>
                  <div className="grid grid-cols-2 gap-1">
                    {WHEEL_STYLES.map((ws) => (
                      <button
                        key={ws}
                        type="button"
                        onClick={() => setWheelStyle(ws)}
                        className={`font-display cursor-pointer rounded-sm border px-1.5 py-1 uppercase ${
                          wheelStyle === ws
                            ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {WHEEL_LABELS[ws]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="uppercase tracking-wider text-[#F4F0E8]/70">Rear Spoiler</div>
                  <div className="grid grid-cols-2 gap-1">
                    {SPOILER_STYLES.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpoilerStyle(sp)}
                        className={`font-display cursor-pointer rounded-sm border px-1.5 py-1 uppercase ${
                          spoilerStyle === sp
                            ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {SPOILER_LABELS[sp]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="uppercase tracking-wider text-[#F4F0E8]/70">Headlights</div>
                  <div className="grid grid-cols-1 gap-1">
                    {HEADLIGHT_TINTS.map((ht) => (
                      <button
                        key={ht}
                        type="button"
                        onClick={() => setHeadlightTint(ht)}
                        className={`font-display cursor-pointer rounded-sm border px-1.5 py-0.5 uppercase ${
                          headlightTint === ht
                            ? 'border-sky-400 bg-sky-400 font-bold text-[#0F1115]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {HEADLIGHT_LABELS[ht]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={() => {
                  soundEngine.playMenuConfirm();
                  setScreen('menu');
                }}
              >
                Select Machine
              </Button>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
