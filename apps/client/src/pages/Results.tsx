import { formatTimeMs, getTrack, getVehicleDef } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { VotePanel } from '../components/VotePanel';
import { getSocket } from '../game/networking/socket';
import { soundEngine } from '../game/systems/audio';
import { useAppStore } from '../stores/useAppStore';

export function Results() {
  const results = useAppStore((s) => s.raceResults);
  const raceMode = useAppStore((s) => s.raceMode);
  const room = useAppStore((s) => s.room);
  const playerId = useAppStore((s) => s.playerId);
  const playerRole = useAppStore((s) => s.playerRole);
  const lastReplay = useAppStore((s) => s.lastReplay);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceResults = useAppStore((s) => s.setRaceResults);
  const setLastError = useAppStore((s) => s.setLastError);

  const handleRematch = () => {
    soundEngine.playMenuConfirm();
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
    soundEngine.playMenuSelect();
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

  const entries = results?.entries ?? [];
  const winner = entries[0];
  const podiumOrder = [entries[1], entries[0], entries[2]].filter(Boolean);
  const course = results ? getTrack(results.trackId) : null;
  const isSprint = course ? !course.isClosed : false;
  const isHost = Boolean(room && room.hostId === playerId && playerRole !== 'spectator');

  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#15171B] p-6">
      <Panel className="touge-accent-bar my-auto w-full max-w-4xl space-y-6" data-testid="results-screen">
        {/* Header & Winner Banner */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F0E8]/15 pb-4">
          <div>
            <p className="font-display text-[11px] uppercase tracking-[0.28em] text-[#E9AA54]">
              {course
                ? `${course.name} · ${
                    course.format === 'downhill'
                      ? `Downhill Sprint (${course.elevationChangeM}m)`
                      : course.format === 'uphill'
                        ? `Uphill Sprint (+${course.elevationChangeM}m)`
                        : `Mountain Circuit (${results?.laps ?? 1} ${(results?.laps ?? 1) === 1 ? 'Lap' : 'Laps'})`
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
            <div className="rounded-sm border border-[#E9AA54]/55 bg-[#17243B] px-4 py-2 text-right">
              <div className="text-[10px] uppercase tracking-widest text-[#E9AA54]">
                PASS CHAMPION
              </div>
              <div className="font-display text-lg font-black italic text-[#F4F0E8]">
                {winner.nickname} ·{' '}
                <span className="text-[#E9AA54]">{getVehicleDef(winner.vehicleId).name}</span>
              </div>
              <div className="font-mono text-xs text-[#F4F0E8]/70">
                {formatTimeMs(winner.totalTimeMs)}
              </div>
            </div>
          )}
        </div>

        {/* Cinematic Podium Showcase */}
        {podiumOrder.length > 0 && (
          <div className="grid grid-cols-3 items-end gap-3" data-testid="results-podium">
            {podiumOrder.map((entry) => {
              const isFirst = entry.place === 1;
              const veh = getVehicleDef(entry.vehicleId);
              return (
                <div
                  key={entry.playerId}
                  className={`rounded-sm border p-3 text-center ${
                    isFirst
                      ? 'border-[#E9AA54] bg-gradient-to-b from-[#17243B] to-[#15171B] py-5 shadow-lg'
                      : 'border-[#F4F0E8]/18 bg-[#0E1117]/85 py-3'
                  }`}
                >
                  <div
                    className={`font-display text-2xl font-black italic ${
                      isFirst ? 'text-[#E9AA54]' : 'text-[#F4F0E8]/75'
                    }`}
                  >
                    P{entry.place}
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1.5 font-semibold text-[#F4F0E8]">
                    <span
                      className="h-3 w-3 rounded-sm border border-[#F4F0E8]/45"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate">{entry.nickname}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wider text-[#E9AA54]/85">
                    {veh.name} ({veh.drivetrain})
                  </div>
                  <div className="mt-1 font-mono text-xs text-[#F4F0E8]/75">
                    {formatTimeMs(entry.totalTimeMs)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Full Standings Table */}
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
              {entries.map((entry) => {
                const isMe =
                  entry.playerId === playerId ||
                  (raceMode === 'solo' && entry.playerId === 'local');
                return (
                  <tr
                    key={entry.playerId}
                    data-testid={`result-row-${entry.place}`}
                    className={`border-b border-[#F4F0E8]/10 ${isMe ? 'bg-[#D92C32]/14' : ''}`}
                  >
                    <td className="font-display py-2.5 pr-3 font-black italic text-[#E9AA54]">
                      P{entry.place}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-sm border border-[#F4F0E8]/40"
                          style={{ backgroundColor: entry.color }}
                        />
                        {entry.nickname}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[#F4F0E8]/80">
                      {getVehicleDef(entry.vehicleId).name}
                    </td>
                    <td className="font-display py-2.5 pr-3 tabular-nums">
                      {formatTimeMs(entry.totalTimeMs)}
                    </td>
                    <td className="font-display py-2.5 pr-3 tabular-nums text-[#F4F0E8]/75">
                      {formatTimeMs(entry.bestLapMs)}
                    </td>
                    <td className="py-2.5 uppercase">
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

        {/* Post-race Next Course Voting in Multiplayer */}
        {raceMode === 'multiplayer' && room && (
          <VotePanel
            room={room}
            playerId={playerId}
            isHost={isHost}
            isSpectator={playerRole === 'spectator'}
          />
        )}

        <div className="flex flex-wrap justify-center gap-3">
          {lastReplay && lastReplay.frames.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => setScreen('replay')}
              data-testid="results-watch-replay"
            >
              Watch Replay ({lastReplay.frames.length} Frames)
            </Button>
          )}
          <Button variant="primary" onClick={handleRematch} data-testid="results-play-again">
            {raceMode === 'solo' ? 'Run Again' : 'Play Again'}
          </Button>
          <Button variant="ghost" onClick={handleReturn} data-testid="results-return">
            {raceMode === 'solo' ? 'Main Menu' : 'Return to Lobby'}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
