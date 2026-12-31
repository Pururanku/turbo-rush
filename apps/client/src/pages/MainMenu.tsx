import { AVAILABLE_TRACKS, getTrack, type TrackId } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { TurboLogo } from '../components/TurboLogo';
import { MenuBackground } from '../game/rendering/MenuBackground';
import { soundEngine } from '../game/systems/audio';
import { useAppStore } from '../stores/useAppStore';

export function MainMenu() {
  const setScreen = useAppStore((s) => s.setScreen);
  const openGarageFrom = useAppStore((s) => s.openGarageFrom);
  const setRaceMode = useAppStore((s) => s.setRaceMode);
  const soloTrackId = useAppStore((s) => s.soloTrackId);
  const setSoloTrackId = useAppStore((s) => s.setSoloTrackId);
  const lastReplay = useAppStore((s) => s.lastReplay);

  const selectedTrack = getTrack(soloTrackId);

  const startSolo = (trackOverride?: TrackId) => {
    soundEngine.unlock();
    soundEngine.playMenuConfirm();
    if (trackOverride) setSoloTrackId(trackOverride);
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
              soundEngine.playMenuConfirm();
              setScreen('multiplayer');
            }}
            data-testid="menu-multiplayer"
          >
            Multiplayer
          </Button>

          {/* Solo Course Mode Selector */}
          <div className="touge-panel space-y-2 rounded-sm p-2.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-[#E9AA54]">
              <span>Solo Route</span>
              <span className="font-mono text-[#F4F0E8]/70">
                {(selectedTrack.length / 1000).toFixed(2)} km ·{' '}
                {selectedTrack.elevationChangeM !== 0
                  ? `${selectedTrack.elevationChangeM > 0 ? '+' : ''}${selectedTrack.elevationChangeM}m`
                  : `±${selectedTrack.elevationReliefM}m`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {AVAILABLE_TRACKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`solo-mode-${t.format}`}
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playMenuSelect();
                    setSoloTrackId(t.id);
                  }}
                  className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] font-bold uppercase transition-all ${
                    soloTrackId === t.id
                      ? 'border-[#D92C32] bg-[#D92C32] text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/20 bg-[#15171B]/80 text-[#F4F0E8]/75 hover:border-[#E9AA54]/60'
                  }`}
                >
                  {t.format === 'circuit' ? 'Circuit' : t.format === 'downhill' ? 'Downhill' : 'Uphill'}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => startSolo()}
              data-testid="menu-solo"
            >
              Solo Race — {selectedTrack.format === 'circuit' ? 'Circuit' : selectedTrack.format === 'downhill' ? 'Downhill' : 'Uphill'}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="ghost"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playMenuConfirm();
                openGarageFrom('menu');
              }}
              data-testid="menu-garage"
            >
              Garage
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playMenuSelect();
                setScreen('how-to-play');
              }}
            >
              How to Play
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playMenuSelect();
                setScreen('settings');
              }}
            >
              Settings
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playMenuSelect();
                setScreen('credits');
              }}
            >
              Credits
            </Button>
          </div>
          {lastReplay && lastReplay.frames.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setScreen('replay')}
              data-testid="menu-watch-replay"
            >
              Watch Last Replay
            </Button>
          )}
        </nav>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F0E8]/60">
          <span>Kuroyama Mountain Pass &amp; Peak Run · 2–6 Players Real-Time Touge</span>
          <span className="font-display tracking-widest text-[#E9AA54]/80">
            WEBGL2 · SOCKET.IO
          </span>
        </footer>
      </div>
    </div>
  );
}
