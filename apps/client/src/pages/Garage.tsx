import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { VEHICLE_LIST, VINYL_STYLES, type VinylStyle } from '@turbo-rush/shared';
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
  clean: 'Factory Clean',
  'racing-stripe': 'Racing Stripe',
  'touge-club': 'Touge Club',
};

function makeWorkshopFloorTex(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#363A42';
  ctx.fillRect(0, 0, 512, 512);
  // Concrete tile expansion seams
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
  // Yellow safety bay border
  ctx.strokeStyle = '#E9AA54';
  ctx.lineWidth = 10;
  ctx.strokeRect(56, 48, 400, 416);
  // Subtle oil stain under engine bay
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
  // Minimal stylized mountain hairpin line art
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

/** Authentic Japanese mountain tuner workshop environment */
function TunerWorkshop({
  vehicleId,
  color,
  vinyl,
  outlines,
}: {
  vehicleId: 'hachiro' | 'kage' | 'raijin';
  color: string;
  vinyl: VinylStyle;
  outlines: boolean;
}) {
  const floorTex = useMemo(() => makeWorkshopFloorTex(), []);
  const poster1 = useMemo(() => makePosterTex('KUROYAMA', 'MIDNIGHT PASS', '#17243B'), []);
  const poster2 = useMemo(() => makePosterTex('TURBO RUSH', 'TOUGE CLUB 86', '#263E34'), []);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  return (
    <>
      <color attach="background" args={['#1A1D22']} />
      <hemisphereLight args={['#F4F0E8', '#252932', 1.1]} />
      <directionalLight position={[4, 8, 5]} intensity={1.35} color="#FFF8EB" castShadow />
      <pointLight position={[0, 4.4, 0]} intensity={32} distance={18} color="#F7FAFC" />
      <pointLight position={[-4.5, 3.2, -3.5]} intensity={14} distance={14} color="#E9AA54" />

      {/* Concrete workshop floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={floorTex} roughness={0.82} />
      </mesh>

      {/* Back workshop wall & corrugated metal roll-up garage door */}
      <mesh position={[0, 2.7, -5.6]}>
        <boxGeometry args={[14, 5.4, 0.25]} />
        <meshToonMaterial color="#2C3038" gradientMap={gradient3} />
      </mesh>
      <mesh position={[0.4, 2.1, -5.42]}>
        <boxGeometry args={[5.4, 4.2, 0.14]} />
        <meshToonMaterial color="#494F5A" gradientMap={gradient3} />
      </mesh>
      {/* Horizontal shutter ribs */}
      {[0.6, 1.2, 1.8, 2.4, 3.0, 3.6].map((y) => (
        <mesh key={y} position={[0.4, y, -5.33]}>
          <boxGeometry args={[5.35, 0.05, 0.05]} />
          <meshBasicMaterial color="#2A2D34" />
        </mesh>
      ))}

      {/* Left concrete side wall with original motorsport posters */}
      <mesh position={[-5.8, 2.7, 0]}>
        <boxGeometry args={[0.25, 5.4, 14]} />
        <meshToonMaterial color="#282C34" gradientMap={gradient3} />
      </mesh>
      <mesh position={[-5.65, 2.7, -1.8]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.35, 2.0]} />
        <meshBasicMaterial map={poster1} />
      </mesh>
      <mesh position={[-5.65, 2.7, 0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.35, 2.0]} />
        <meshBasicMaterial map={poster2} />
      </mesh>

      {/* Overhead industrial fluorescent tube fixtures */}
      {[-1.8, 1.8].map((z) => (
        <group key={z} position={[0, 4.85, z]}>
          <mesh>
            <boxGeometry args={[4.4, 0.12, 0.32]} />
            <meshToonMaterial color="#2B2F37" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, -0.07, 0]}>
            <boxGeometry args={[4.1, 0.05, 0.14]} />
            <meshBasicMaterial color="#FFFDF7" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Crimson steel mechanic's tool cabinet */}
      <group position={[-4.5, 0, -3.9]}>
        <mesh position={[0, 0.72, 0]}>
          <boxGeometry args={[1.35, 1.44, 0.75]} />
          <meshToonMaterial color="#D92C32" gradientMap={gradient3} />
        </mesh>
        {[0.32, 0.58, 0.84, 1.1].map((dy) => (
          <mesh key={dy} position={[0, dy, 0.39]}>
            <boxGeometry args={[1.15, 0.06, 0.04]} />
            <meshStandardMaterial color="#D6D3CB" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* Stacked spare semi-slick racing tires */}
      {[0.18, 0.54, 0.9].map((ty, i) => (
        <mesh key={i} position={[4.1, ty, -3.8]}>
          <cylinderGeometry args={[0.42, 0.42, 0.32, 16]} />
          <meshToonMaterial color="#1A1C21" gradientMap={gradient3} />
        </mesh>
      ))}
      {[0.18, 0.54].map((ty, i) => (
        <mesh key={`b-${i}`} position={[4.85, ty, -3.1]}>
          <cylinderGeometry args={[0.42, 0.42, 0.32, 16]} />
          <meshToonMaterial color="#1A1C21" gradientMap={gradient3} />
        </mesh>
      ))}

      {/* Hydraulic service jack beside the bay */}
      <group position={[-2.6, 0.14, 1.6]} rotation={[0, 0.4, 0]}>
        <mesh>
          <boxGeometry args={[0.42, 0.16, 0.85]} />
          <meshToonMaterial color="#D92C32" gradientMap={gradient3} />
        </mesh>
        <mesh position={[0, 0.42, -0.58]} rotation={[0.75, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 1.15, 6]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>

      {/* Showcased player car */}
      <CarVisual
        vehicleId={vehicleId}
        color={color}
        vinyl={vinyl}
        isLocal={false}
        timeOfDay="midnight"
        outlinesEnabled={outlines}
        headlightQuality="low"
      />

      <OrbitControls
        autoRotate
        autoRotateSpeed={0.9}
        enablePan={false}
        minDistance={3.8}
        maxDistance={8.5}
        maxPolarAngle={Math.PI / 2 - 0.06}
      />
    </>
  );
}

export function Garage() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setColor = useAppStore((s) => s.setColor);
  const setVinyl = useAppStore((s) => s.setVinyl);
  const setScreen = useAppStore((s) => s.setScreen);
  const toonOutlines = useSettingsStore((s) => s.toonOutlines);

  const activeVehicle = VEHICLE_LIST.find((v) => v.id === vehicleId) ?? VEHICLE_LIST[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]">
      <div className="absolute inset-0">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [4.6, 1.95, 5.1], fov: 44 }}
          gl={{ antialias: true }}
        >
          <TunerWorkshop
            vehicleId={activeVehicle.id}
            color={color}
            vinyl={vinyl}
            outlines={toonOutlines}
          />
        </Canvas>
      </div>

      <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between p-6 md:p-10">
        <div className="flex items-start justify-between">
          <div className="touge-panel touge-accent-bar rounded-sm px-5 py-3">
            <p className="font-display text-[11px] uppercase tracking-[0.28em] text-[#E9AA54]">
              Tuner Workshop · {activeVehicle.jpLabel}
            </p>
            <h1 className="font-display text-3xl font-black italic text-[#F4F0E8]">
              {activeVehicle.name}
            </h1>
            <p className="mt-0.5 text-xs text-[#F4F0E8]/75">{activeVehicle.tagline}</p>
          </div>
          <div className="pointer-events-auto">
            <Button variant="ghost" onClick={() => setScreen('menu')}>
              Back to Menu
            </Button>
          </div>
        </div>

        <div className="flex flex-col items-stretch justify-between gap-4 md:flex-row md:items-end">
          <div className="pointer-events-auto flex flex-wrap gap-2.5">
            {VEHICLE_LIST.map((v) => {
              const selected = v.id === vehicleId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVehicleId(v.id)}
                  className={`font-display cursor-pointer rounded-sm border px-5 py-3 text-left italic transition-all ${
                    selected
                      ? 'border-[#D92C32] bg-[#D92C32]/90 text-[#F4F0E8]'
                      : 'touge-panel border-[#F4F0E8]/18 text-[#F4F0E8]/85 hover:border-[#E9AA54]/60'
                  }`}
                >
                  <div className="text-sm font-black uppercase">{v.name}</div>
                  <div className="mt-0.5 font-sans text-[10px] not-italic text-[#F4F0E8]/75">
                    {v.category}
                  </div>
                </button>
              );
            })}
          </div>

          <Panel className="pointer-events-auto w-full max-w-sm space-y-4">
            <div className="space-y-2.5">
              <StatBar label="Top Speed" value={activeVehicle.stats.topSpeed} color="#D92C32" />
              <StatBar label="Acceleration" value={activeVehicle.stats.acceleration} color="#E9AA54" />
              <StatBar label="Cornering" value={activeVehicle.stats.handling} color="#F4F0E8" />
              <StatBar label="Turbo Boost" value={activeVehicle.stats.boost} color="#263E34" />
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-[#F4F0E8]/70">Body Paint</div>
              <ColorSwatches value={color} onChange={setColor} />
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-[#F4F0E8]/70">Vinyl Livery</div>
              <div className="grid grid-cols-2 gap-1.5">
                {VINYL_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setVinyl(style)}
                    className={`font-display cursor-pointer rounded-sm border px-2.5 py-1.5 text-[11px] uppercase transition-all ${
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

            <Button variant="primary" className="w-full" onClick={() => setScreen('menu')}>
              Select Vehicle
            </Button>
          </Panel>
        </div>
      </div>
    </div>
  );
}
