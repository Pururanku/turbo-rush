import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { TurboLogo } from '../components/TurboLogo';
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
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]">
      <MenuBackground />

      <div className="relative z-10 flex h-full flex-col justify-between p-8 md:p-14">
        <div className="flex items-start justify-between">
          <TurboLogo />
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
            Multiplayer
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={startSolo}
            data-testid="menu-solo"
          >
            Solo Race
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

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F0E8]/60">
          <span>Kuroyama Mountain Pass · 2–6 Players Real-Time Touge</span>
          <span className="font-display tracking-widest text-[#E9AA54]/80">
            WEBGL2 · SOCKET.IO
          </span>
        </footer>
      </div>
    </div>
  );
}
