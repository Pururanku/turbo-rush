import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { MenuBackground } from '../game/rendering/MenuBackground';
import { soundEngine } from '../game/systems/audio';
import { useAppStore } from '../stores/useAppStore';

export function MainMenu() {
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceMode = useAppStore((s) => s.setRaceMode);

  const startSolo = () => {
    soundEngine.unlock();
    setRaceMode('solo');
    setScreen('race');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080B14]">
      <MenuBackground />

      <div className="relative z-10 flex h-full flex-col justify-between p-8 md:p-14">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-display text-xs tracking-[0.35em] text-[#8B5CF6]">
              LAB 4 · WEBGL2 MULTIPLAYER RACER
            </p>
            <h1 className="font-display neon-text-cyan mt-2 text-5xl font-black tracking-widest text-[#00E5FF] md:text-7xl">
              TURBO
              <span className="block text-[#F5F7FA]">RUSH</span>
            </h1>
          </div>
          <ConnectionBadge />
        </div>

        <nav className="flex max-w-sm flex-col gap-3">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              soundEngine.unlock();
              setScreen('multiplayer');
            }}
            data-testid="menu-multiplayer"
          >
            Play Multiplayer
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={startSolo}
            data-testid="menu-solo"
          >
            Solo Practice
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="ghost" onClick={() => setScreen('garage')} data-testid="menu-garage">
              Garage
            </Button>
            <Button variant="ghost" onClick={() => setScreen('how-to-play')}>
              How to Play
            </Button>
            <Button variant="ghost" onClick={() => setScreen('settings')}>
              Settings
            </Button>
            <Button variant="ghost" onClick={() => setScreen('credits')}>
              Credits
            </Button>
          </div>
        </nav>

        <footer className="text-xs text-[#F5F7FA]/50">
          Neon Circuit · 2–6 Players Real-Time · Three.js + React Three Fiber + Socket.IO
        </footer>
      </div>
    </div>
  );
}
