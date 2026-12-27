import { formatTimeMs } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { getSocket } from '../game/networking/socket';
import { useAppStore } from '../stores/useAppStore';

export function Results() {
  const results = useAppStore((s) => s.raceResults);
  const raceMode = useAppStore((s) => s.raceMode);
  const playerId = useAppStore((s) => s.playerId);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceResults = useAppStore((s) => s.setRaceResults);
  const setLastError = useAppStore((s) => s.setLastError);

  const handleRematch = () => {
    if (raceMode === 'solo') {
      setRaceResults(null);
      setScreen('race');
      return;
    }
    const socket = getSocket();
    socket.emit('race:rematch', (res) => {
      if (!res.ok) {
        setLastError(res.error.message);
        return;
      }
      useAppStore.getState().setRoom(res.data);
      setScreen('lobby');
    });
  };

  const handleReturn = () => {
    if (raceMode === 'solo') {
      setRaceResults(null);
      setScreen('menu');
      return;
    }
    const socket = getSocket();
    socket.emit('room:return', (res) => {
      if (!res.ok) {
        setScreen('menu');
        return;
      }
      useAppStore.getState().setRoom(res.data);
      setScreen('lobby');
    });
  };

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080B14] p-6">
      <Panel className="w-full max-w-3xl space-y-6" data-testid="results-screen">
        <div className="text-center">
          <p className="font-display text-xs uppercase tracking-[0.35em] text-[#8B5CF6]">
            {raceMode === 'multiplayer' ? 'Server-Confirmed Results' : 'Solo Practice Complete'}
          </p>
          <h1 className="font-display neon-text-cyan mt-1 text-4xl font-black text-[#00E5FF]">
            Race Results
          </h1>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#F5F7FA]/15 text-xs uppercase tracking-wider text-[#F5F7FA]/60">
                <th className="py-2 pr-3">Pos</th>
                <th className="py-2 pr-3">Driver</th>
                <th className="py-2 pr-3">Vehicle</th>
                <th className="py-2 pr-3">Total Time</th>
                <th className="py-2 pr-3">Best Lap</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {(results?.entries ?? []).map((entry) => {
                const isMe = entry.playerId === playerId || (raceMode === 'solo' && entry.playerId === 'local');
                return (
                  <tr
                    key={entry.playerId}
                    data-testid={`result-row-${entry.place}`}
                    className={`border-b border-[#F5F7FA]/10 ${
                      isMe ? 'bg-[#00E5FF]/10' : ''
                    }`}
                  >
                    <td className="font-display py-3 pr-3 font-black text-[#00E5FF]">
                      P{entry.place}
                    </td>
                    <td className="py-3 pr-3 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: entry.color }}
                        />
                        {entry.nickname}
                      </span>
                    </td>
                    <td className="py-3 pr-3 capitalize text-[#F5F7FA]/80">
                      {entry.vehicleId}
                    </td>
                    <td className="font-display py-3 pr-3 tabular-nums">
                      {formatTimeMs(entry.totalTimeMs)}
                    </td>
                    <td className="font-display py-3 pr-3 tabular-nums text-[#F5F7FA]/75">
                      {formatTimeMs(entry.bestLapMs)}
                    </td>
                    <td className="py-3 uppercase">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          entry.status === 'finished'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : entry.status === 'dnf'
                              ? 'bg-[#FF6B35]/20 text-[#FF6B35]'
                              : 'bg-slate-500/25 text-slate-300'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          <Button variant="primary" onClick={handleRematch} data-testid="results-play-again">
            {raceMode === 'solo' ? 'Race Again' : 'Play Again'}
          </Button>
          <Button variant="secondary" onClick={handleReturn} data-testid="results-return">
            {raceMode === 'solo' ? 'Main Menu' : 'Return to Lobby'}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
