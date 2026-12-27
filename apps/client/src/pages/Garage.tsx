import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { VEHICLE_LIST } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ColorSwatches } from '../components/ColorSwatches';
import { Panel } from '../components/Panel';
import { StatBar } from '../components/StatBar';
import { CarVisual } from '../game/vehicles/CarModel';
import { useAppStore } from '../stores/useAppStore';

export function Garage() {
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setColor = useAppStore((s) => s.setColor);
  const setScreen = useAppStore((s) => s.setScreen);

  const activeVehicle = VEHICLE_LIST.find((v) => v.id === vehicleId) ?? VEHICLE_LIST[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080B14]">
      <div className="absolute inset-0">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [4.8, 2.4, 5.4], fov: 45 }}
          gl={{ antialias: true }}
        >
          <color attach="background" args={['#080B14']} />
          <hemisphereLight args={['#38BDF8', '#0f172a', 0.9]} />
          <directionalLight position={[6, 9, 6]} intensity={1.4} />
          <pointLight position={[-5, 3, -4]} intensity={18} color="#8B5CF6" />
          <pointLight position={[5, 2, 4]} intensity={12} color={color} />
          <Stars radius={60} depth={25} count={800} factor={2} fade />

          <mesh position={[0, -0.15, 0]}>
            <cylinderGeometry args={[4.1, 4.4, 0.3, 40]} />
            <meshStandardMaterial color="#101729" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.9, 4.08, 48]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>

          <CarVisual vehicleId={activeVehicle.id} color={color} boosting={false} />
          <OrbitControls
            autoRotate
            autoRotateSpeed={1.2}
            enablePan={false}
            minDistance={4.2}
            maxDistance={10}
            maxPolarAngle={Math.PI / 2 - 0.05}
          />
        </Canvas>
      </div>

      <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between p-6 md:p-10">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-[0.3em] text-[#8B5CF6]">
              Garage
            </p>
            <h1 className="font-display neon-text-cyan text-3xl font-black text-[#00E5FF]">
              {activeVehicle.name}
            </h1>
            <p className="text-sm text-[#F5F7FA]/75">{activeVehicle.tagline}</p>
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
                  className={`font-display cursor-pointer rounded-xl border px-5 py-3 text-left transition-all ${
                    selected
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF] neon-border-cyan'
                      : 'glass-panel border-[#F5F7FA]/15 text-[#F5F7FA]/80 hover:border-[#00E5FF]/50'
                  }`}
                >
                  <div className="text-sm font-bold uppercase">{v.name}</div>
                  <div className="mt-0.5 text-[10px] font-sans text-[#F5F7FA]/60">
                    {v.maxSpeed * 3.6 >= 195 ? 'High Speed' : v.grip >= 9 ? 'High Grip' : 'Balanced'}
                  </div>
                </button>
              );
            })}
          </div>

          <Panel className="pointer-events-auto w-full max-w-sm space-y-4">
            <div className="space-y-2.5">
              <StatBar label="Top Speed" value={activeVehicle.stats.topSpeed} color="#00E5FF" />
              <StatBar label="Acceleration" value={activeVehicle.stats.acceleration} color="#8B5CF6" />
              <StatBar label="Handling" value={activeVehicle.stats.handling} color="#39FF14" />
              <StatBar label="Nitro Capacity" value={activeVehicle.stats.nitro} color="#FF6B35" />
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-[#F5F7FA]/70">Paint Color</div>
              <ColorSwatches value={color} onChange={setColor} />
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
