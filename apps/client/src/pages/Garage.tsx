import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CanvasTexture, SRGBColorSpace } from 'three';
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
import { getToonGradient3 } from '../game/rendering/toonMaterials';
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
    pos: [-3.9, 0, -1.1],
    rotY: 0.34,
  },
  {
    id: 'hayate',
    color: '#1E4DB7',
    vinyl: 'touge-club',
    wheelStyle: 'rally-gold',
    spoilerStyle: 'stock',
    headlightTint: 'amber-fog',
    pos: [-1.3, 0, -1.6],
    rotY: 0.12,
  },
  {
    id: 'shiden',
    color: '#8E99A8',
    vinyl: 'racing-stripe',
    wheelStyle: 'mesh',
    spoilerStyle: 'gt-wing',
    headlightTint: 'xenon',
    pos: [1.3, 0, -1.6],
    rotY: -0.12,
  },
  {
    id: 'enso',
    color: '#2F6B4F',
    vinyl: 'racing-stripe',
    wheelStyle: '5-spoke',
    spoilerStyle: 'ducktail',
    headlightTint: 'warm',
    pos: [3.9, 0, -1.1],
    rotY: -0.34,
  },
];

function makeWorkshopFloorTex(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#363A42';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#25282E';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = '#E9AA54';
  ctx.lineWidth = 10;
  ctx.strokeRect(40, 48, 432, 416);
  const oil = ctx.createRadialGradient(256, 230, 8, 256, 230, 72);
  oil.addColorStop(0, 'rgba(18, 20, 24, 0.55)');
  oil.addColorStop(1, 'rgba(18, 20, 24, 0)');
  ctx.fillStyle = oil;
  ctx.fillRect(160, 150, 192, 160);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makePosterTex(title: string, subtitle: string, bg: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#D92C32';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#F4F0E8';
  ctx.font = 'italic bold 26px sans-serif';
  ctx.fillText(title, 20, 120);
  ctx.fillStyle = '#E9AA54';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(subtitle, 20, 160);
  ctx.strokeStyle = '#F4F0E8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(30, 320);
  ctx.quadraticCurveTo(130, 210, 220, 260);
  ctx.quadraticCurveTo(100, 290, 210, 340);
  ctx.stroke();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function TunerWorkshop({
  vehicleId,
  color,
  vinyl,
  wheelStyle,
  spoilerStyle,
  headlightTint,
  outlines,
  showcaseMode,
}: {
  vehicleId: VehicleId;
  color: string;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  outlines: boolean;
  showcaseMode: boolean;
}) {
  const floorTex = useMemo(() => makeWorkshopFloorTex(), []);
  const poster1 = useMemo(() => makePosterTex('KUROYAMA', 'MIDNIGHT PASS', '#17243B'), []);
  const poster2 = useMemo(() => makePosterTex('TURBO RUSH', '7-CAR TOUGE', '#263E34'), []);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  return (
    <>
      <color attach="background" args={['#1A1D22']} />
      <hemisphereLight args={['#F4F0E8', '#252932', 1.15]} />
      <directionalLight position={[5, 9, 6]} intensity={1.4} color="#FFF8EB" castShadow />
      <pointLight position={[0, 4.8, 1]} intensity={42} distance={24} color="#F7FAFC" />
      <pointLight position={[-5.5, 3.2, -3.5]} intensity={16} distance={18} color="#E9AA54" />
      <pointLight position={[5.5, 3.2, -3.5]} intensity={16} distance={18} color="#93C5FD" />

      {/* Concrete workshop floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 16]} />
        <meshStandardMaterial map={floorTex} roughness={0.82} />
      </mesh>

      {/* Back workshop wall & garage doors */}
      <mesh position={[0, 2.9, -6.2]}>
        <boxGeometry args={[20, 5.8, 0.25]} />
        <meshToonMaterial color="#2C3038" gradientMap={gradient3} />
      </mesh>
      {[-3.2, 3.2].map((dx) => (
        <mesh key={dx} position={[dx, 2.1, -6.02]}>
          <boxGeometry args={[5.4, 4.2, 0.14]} />
          <meshToonMaterial color="#494F5A" gradientMap={gradient3} />
        </mesh>
      ))}

      {/* Left wall with motorsport posters */}
      <mesh position={[-8.2, 2.9, 0]}>
        <boxGeometry args={[0.25, 5.8, 16]} />
        <meshToonMaterial color="#282C34" gradientMap={gradient3} />
      </mesh>
      <mesh position={[-8.05, 2.7, -2.0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.35, 2.0]} />
        <meshBasicMaterial map={poster1} />
      </mesh>
      <mesh position={[-8.05, 2.7, 0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.35, 2.0]} />
        <meshBasicMaterial map={poster2} />
      </mesh>

      {/* Overhead fluorescent tubes */}
      {[-2.0, 2.0].map((z) => (
        <group key={z} position={[0, 5.1, z]}>
          <mesh>
            <boxGeometry args={[9.2, 0.12, 0.32]} />
            <meshToonMaterial color="#2B2F37" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, -0.07, 0]}>
            <boxGeometry args={[8.8, 0.05, 0.14]} />
            <meshBasicMaterial color="#FFFDF7" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Crimson steel mechanic's tool cabinet */}
      <group position={[-6.8, 0, -4.4]}>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[1.35, 1.44, 0.75]} />
          <meshToonMaterial color="#D92C32" gradientMap={gradient3} />
        </mesh>
      </group>

      {/* Stacked semi-slick tires */}
      {[0.18, 0.54, 0.9].map((ty, i) => (
        <mesh key={i} position={[6.8, ty, -4.2]}>
          <cylinderGeometry args={[0.42, 0.42, 0.32, 16]} />
          <meshToonMaterial color="#1A1C21" gradientMap={gradient3} />
        </mesh>
      ))}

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
                timeOfDay="midnight"
                outlinesEnabled={outlines}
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
          timeOfDay="midnight"
          outlinesEnabled={outlines}
          headlightQuality="low"
        />
      )}

      <OrbitControls
        autoRotate={!showcaseMode}
        autoRotateSpeed={0.85}
        enablePan={false}
        target={showcaseMode ? [0, 0.7, -1.2] : [0, 0.65, 0]}
        minDistance={showcaseMode ? 6.5 : 3.8}
        maxDistance={showcaseMode ? 14 : 8.5}
        maxPolarAngle={Math.PI / 2 - 0.06}
      />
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
  const toonOutlines = useSettingsStore((s) => s.toonOutlines);

  const [showcaseMode, setShowcaseMode] = useState(false);

  const activeVehicle = VEHICLE_LIST.find((v) => v.id === vehicleId) ?? VEHICLE_LIST[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]" data-testid="garage-screen">
      <div className="absolute inset-0">
        <Canvas
          key={showcaseMode ? 'showcase' : 'single'}
          dpr={[1, 1.5]}
          camera={{
            position: showcaseMode ? [0, 3.1, 7.6] : [4.6, 1.95, 5.1],
            fov: showcaseMode ? 48 : 44,
          }}
          gl={{ antialias: true }}
        >
          <TunerWorkshop
            vehicleId={activeVehicle.id}
            color={color}
            vinyl={vinyl}
            wheelStyle={wheelStyle}
            spoilerStyle={spoilerStyle}
            headlightTint={headlightTint}
            outlines={toonOutlines}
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
                  Body Paint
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

              <Button variant="primary" size="sm" className="w-full" onClick={() => setScreen('menu')}>
                Select Machine
              </Button>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
