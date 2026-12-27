import { useState } from 'react';
import { AVAILABLE_TRACKS, LAPS_RANGE, MIN_PLAYERS, VEHICLE_LIST } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ColorSwatches } from '../components/ColorSwatches';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ControlsTable } from '../components/ControlsTable';
import { Panel } from '../components/Panel';
import { getSocket } from '../game/networking/socket';
import { useAppStore } from '../stores/useAppStore';

export function Lobby() {
  const room = useAppStore((s) => s.room);
  const playerId = useAppStore((s) => s.playerId);
  const setRoom = useAppStore((s) => s.setRoom);
  const setScreen = useAppStore((s) => s.setScreen);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setColor = useAppStore((s) => s.setColor);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!room) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080B14]">
        <Button onClick={() => setScreen('multiplayer')}>Back to Multiplayer</Button>
      </div>
    );
  }

  const me = room.players.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const connectedCount = room.players.filter((p) => p.connected).length;
  const allReady = room.players.filter((p) => p.connected).every((p) => p.ready);
  const canStart = isHost && connectedCount >= MIN_PLAYERS && allReady;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = room.code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const toggleReady = () => {
    if (!me) return;
    getSocket().emit('player:ready', { ready: !me.ready }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const updateLoadout = (vehicleId: typeof room.players[number]['vehicleId'], color: typeof room.players[number]['color']) => {
    setVehicleId(vehicleId);
    setColor(color);
    getSocket().emit('player:update', { vehicleId, color }, (res) => {
      if (res.ok) setRoom(res.data);
    });
  };

  const updateLaps = (laps: number) => {
    getSocket().emit('room:settings', { laps }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const updateMaxPlayers = (maxPlayers: number) => {
    getSocket().emit('room:settings', { maxPlayers }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const startRace = () => {
    setError(null);
    getSocket().emit('race:start', (res) => {
      if (!res.ok) setError(res.error.message);
    });
  };

  const leaveRoom = () => {
    getSocket().emit('room:leave', () => {
      setRoom(null);
      setScreen('multiplayer');
    });
  };

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080B14] p-6">
      <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-3">
        {/* Left 2 cols: Room header & players */}
        <Panel className="space-y-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F5F7FA]/10 pb-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-[#F5F7FA]/60">
                Room Code
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span
                  className="font-display neon-text-cyan text-3xl font-black tracking-[0.25em] text-[#00E5FF]"
                  data-testid="lobby-room-code"
                >
                  {room.code}
                </span>
                <Button variant="ghost" size="sm" onClick={copyCode}>
                  {copied ? 'Copied!' : 'Copy'}
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span
                className="font-display rounded-full border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 px-3 py-1 text-[11px] uppercase text-[#C4B5FD]"
                data-testid="lobby-phase"
              >
                {room.phase}
              </span>
              <ConnectionBadge compact />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs uppercase tracking-wider text-[#F5F7FA]/65">
              Drivers ({room.players.length}/{room.settings.maxPlayers})
            </div>
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                  p.id === playerId
                    ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10'
                    : 'border-[#F5F7FA]/10 bg-[#F5F7FA]/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-4 w-4 rounded-full border border-[#F5F7FA]/40"
                    style={{ backgroundColor: p.color }}
                  />
                  <div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span>{p.nickname}</span>
                      {p.isHost && (
                        <span className="font-display rounded bg-[#FF6B35]/25 px-1.5 py-0.5 text-[10px] uppercase text-[#FF6B35]">
                          HOST
                        </span>
                      )}
                      {!p.connected && (
                        <span className="rounded bg-slate-600/40 px-1.5 py-0.5 text-[10px] text-slate-300">
                          OFFLINE
                        </span>
                      )}
                    </div>
                    <div className="text-xs capitalize text-[#F5F7FA]/60">
                      {p.vehicleId}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-display rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                    p.ready
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-[#F5F7FA]/10 text-[#F5F7FA]/55'
                  }`}
                >
                  {p.ready ? 'Ready' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>

          {me && (
            <div className="space-y-3 rounded-xl bg-[#F5F7FA]/5 p-4">
              <div className="text-xs uppercase tracking-wider text-[#F5F7FA]/70">
                Your Vehicle &amp; Color
              </div>
              <div className="flex flex-wrap gap-2">
                {VEHICLE_LIST.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateLoadout(v.id, me.color)}
                    className={`font-display cursor-pointer rounded-lg border px-3 py-1.5 text-xs uppercase ${
                      me.vehicleId === v.id
                        ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]'
                        : 'border-[#F5F7FA]/20 text-[#F5F7FA]/75'
                    }`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
              <ColorSwatches
                value={me.color}
                onChange={(col) => updateLoadout(me.vehicleId, col)}
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#FF6B35]/50 bg-[#FF6B35]/15 px-3 py-2 text-xs text-[#FF6B35]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="danger" onClick={leaveRoom}>
              Leave Room
            </Button>
            <div className="flex items-center gap-3">
              <Button
                variant={me?.ready ? 'ghost' : 'secondary'}
                onClick={toggleReady}
                data-testid="ready-btn"
              >
                {me?.ready ? 'Unready' : 'Ready Up'}
              </Button>
              {isHost && (
                <Button
                  variant="primary"
                  disabled={!canStart}
                  onClick={startRace}
                  data-testid="start-race-btn"
                >
                  Start Race
                </Button>
              )}
            </div>
          </div>
          {isHost && !canStart && (
            <p className="text-right text-xs text-[#F5F7FA]/55">
              {connectedCount < MIN_PLAYERS
                ? `Need at least ${MIN_PLAYERS} players to start.`
                : 'Waiting for all connected players to ready up.'}
            </p>
          )}
        </Panel>

        {/* Right col: Settings & controls */}
        <Panel className="space-y-5">
          <div className="space-y-3">
            <h2 className="font-display text-sm uppercase tracking-widest text-[#00E5FF]">
              Match Settings
            </h2>

            <div className="space-y-1">
              <label className="text-xs text-[#F5F7FA]/65">Track</label>
              <select
                disabled={!isHost}
                value={room.settings.trackId}
                onChange={() => undefined}
                className="w-full rounded-lg border border-[#F5F7FA]/20 bg-[#080B14] px-3 py-2 text-sm disabled:opacity-60"
              >
                {AVAILABLE_TRACKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F5F7FA]/65">
                Laps ({room.settings.laps})
              </label>
              <div className="flex gap-1.5">
                {Array.from(
                  { length: LAPS_RANGE[1] - LAPS_RANGE[0] + 1 },
                  (_, i) => LAPS_RANGE[0] + i,
                ).map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={!isHost}
                    data-testid={`laps-btn-${n}`}
                    onClick={() => updateLaps(n)}
                    className={`font-display flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                      room.settings.laps === n
                        ? 'border-[#00E5FF] bg-[#00E5FF] text-[#080B14]'
                        : 'border-[#F5F7FA]/20 bg-[#080B14] text-[#F5F7FA]/80'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F5F7FA]/65">
                Max Players ({room.settings.maxPlayers})
              </label>
              <select
                disabled={!isHost}
                value={room.settings.maxPlayers}
                onChange={(e) => updateMaxPlayers(Number(e.target.value))}
                className="w-full rounded-lg border border-[#F5F7FA]/20 bg-[#080B14] px-3 py-2 text-sm disabled:opacity-60"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} Players
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#F5F7FA]/10 pt-4">
            <h3 className="font-display text-xs uppercase tracking-widest text-[#8B5CF6]">
              Controls
            </h3>
            <ControlsTable compact />
          </div>
        </Panel>
      </div>
    </div>
  );
}
