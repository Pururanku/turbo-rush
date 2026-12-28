import { formatTimeMs, getTrack } from '@turbo-rush/shared';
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

  const winner = results?.entries[0];
  const course = results ? getTrack(results.trackId) : null;
  const isSprint = course ? !course.isClosed : false;

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#15171B] p-6">
      <Panel className="touge-accent-bar w-full max-w-3xl space-y-6" data-testid="results-screen">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F0E8]/15 pb-4">
          <div>
            <p className="font-display text-[11px] uppercase tracking-[0.28em] text-[#E9AA54]">
              {course
                ? `${course.name} · ${
                    course.format === 'downhill'
                      ? `Downhill Sprint (${course.elevationChangeM}m)`
                      : course.format === 'uphill'
                        ? `Uphill Sprint (+${course.elevationChangeM}m)`
                        : `Mountain Circuit (${results?.laps ?? 1} Laps)`
                  }`
                : raceMode === 'multiplayer'
                  ? 'Server-Confirmed Timing Sheet'
                  : 'Kuroyama Pass Run Complete'}
            </p>
            <h1 className="font-display mt-1 text-4xl font-black italic text-[#F4F0E8]">
              RACE <span className="text-[#D92C32]">RESULTS</span>
            </h1>
          </div>
          {winner && (
            <div className="rounded-sm border border-[#E9AA54]/50 bg-[#17243B] px-4 py-2 text-right">
              <div className="text-[10px] uppercase tracking-widest text-[#E9AA54]">
                PASS WINNER
              </div>
              <div className="font-display text-lg font-black italic text-[#F4F0E8]">
                {winner.nickname} · <span className="capitalize text-[#E9AA54]">{winner.vehicleId}</span>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#F4F0E8]/15 text-xs uppercase tracking-wider text-[#F4F0E8]/60">
                <th className="py-2 pr-3">Pos</th>
                <th className="py-2 pr-3">Driver</th>
                <th className="py-2 pr-3">Machine</th>
                <th className="py-2 pr-3">Total Time</th>
                <th className="py-2 pr-3">{isSprint ? 'Sector Split' : 'Best Lap'}</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {(results?.entries ?? []).map((entry) => {
                const isMe =
                  entry.playerId === playerId || (raceMode === 'solo' && entry.playerId === 'local');
                return (
                  <tr
                    key={entry.playerId}
                    data-testid={`result-row-${entry.place}`}
                    className={`border-b border-[#F4F0E8]/10 ${
                      isMe ? 'bg-[#D92C32]/14' : ''
                    }`}
                  >
                    <td className="font-display py-3 pr-3 font-black italic text-[#E9AA54]">
                      P{entry.place}
                    </td>
                    <td className="py-3 pr-3 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-sm border border-[#F4F0E8]/40"
                          style={{ backgroundColor: entry.color }}
                        />
                        {entry.nickname}
                      </span>
                    </td>
                    <td className="py-3 pr-3 capitalize text-[#F4F0E8]/80">
                      {entry.vehicleId}
                    </td>
                    <td className="font-display py-3 pr-3 tabular-nums">
                      {formatTimeMs(entry.totalTimeMs)}
                    </td>
                    <td className="font-display py-3 pr-3 tabular-nums text-[#F4F0E8]/75">
                      {formatTimeMs(entry.bestLapMs)}
                    </td>
                    <td className="py-3 uppercase">
                      <span
                        className={`rounded-sm px-2.5 py-0.5 text-[10px] font-bold ${
                          entry.status === 'finished'
                            ? 'bg-[#263E34] text-[#F4F0E8]'
                            : entry.status === 'dnf'
                              ? 'bg-[#D92C32]/30 text-[#FCA5A5]'
                              : 'bg-slate-600/35 text-slate-300'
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
            {raceMode === 'solo' ? 'Run Again' : 'Play Again'}
          </Button>
          <Button variant="secondary" onClick={handleReturn} data-testid="results-return">
            {raceMode === 'solo' ? 'Main Menu' : 'Return to Lobby'}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
