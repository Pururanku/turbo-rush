import { useState } from 'react';
import {
  AVAILABLE_TRACKS,
  HANDLING_MODES,
  LAPS_RANGE,
  MIN_PLAYERS,
  TIME_OF_DAY_OPTIONS,
  VEHICLE_LIST,
  type HandlingMode,
  type TimeOfDay,
} from '@turbo-rush/shared';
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
      <div className="flex h-full items-center justify-center bg-[#15171B]">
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

  const updateLoadout = (
    vehicleId: (typeof room.players)[number]['vehicleId'],
    color: (typeof room.players)[number]['color'],
  ) => {
    setVehicleId(vehicleId);
    setColor(color);
    getSocket().emit(
      'player:update',
      { vehicleId, color, vinyl: me?.vinyl ?? 'two-tone' },
      (res) => {
        if (res.ok) setRoom(res.data);
      },
    );
  };

  const updateLaps = (laps: number) => {
    getSocket().emit('room:settings', { laps }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const updateTimeOfDay = (timeOfDay: TimeOfDay) => {
    getSocket().emit('room:settings', { timeOfDay }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const updateHandlingMode = (handlingMode: HandlingMode) => {
    getSocket().emit('room:settings', { handlingMode }, (res) => {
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
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#15171B] px-6 py-4">
      <div className="my-auto grid w-full max-w-5xl gap-4 lg:grid-cols-3">
        {/* Left 2 cols: Room header & drivers */}
        <Panel className="touge-accent-bar space-y-4 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F4F0E8]/12 pb-4">
            <div>
              <div className="text-[11px] uppercase tracking-[0.25em] text-[#E9AA54]">
                Mountain Pass Room Code
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span
                  className="font-display text-3xl font-black italic tracking-[0.25em] text-[#F4F0E8]"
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
                className="font-display rounded-sm border border-[#E9AA54]/50 bg-[#17243B] px-3 py-1 text-[11px] uppercase text-[#E9AA54]"
                data-testid="lobby-phase"
              >
                {room.phase}
              </span>
              <ConnectionBadge compact />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs uppercase tracking-wider text-[#F4F0E8]/65">
              Starting Grid ({room.players.length}/{room.settings.maxPlayers})
            </div>
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-sm border px-4 py-3 ${
                  p.id === playerId
                    ? 'border-[#D92C32]/65 bg-[#D92C32]/12'
                    : 'border-[#F4F0E8]/12 bg-[#F4F0E8]/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-4 w-4 rounded-sm border border-[#F4F0E8]/45"
                    style={{ backgroundColor: p.color }}
                  />
                  <div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span>{p.nickname}</span>
                      {p.isHost && (
                        <span className="font-display rounded-sm bg-[#E9AA54] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#15171B]">
                          HOST
                        </span>
                      )}
                      {!p.connected && (
                        <span className="rounded-sm bg-slate-600/40 px-1.5 py-0.5 text-[10px] text-slate-300">
                          OFFLINE
                        </span>
                      )}
                    </div>
                    <div className="text-xs capitalize text-[#F4F0E8]/65">
                      {p.vehicleId}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-display rounded-sm px-3 py-1 text-[11px] font-bold uppercase ${
                    p.ready
                      ? 'bg-[#263E34] text-[#F4F0E8] border border-emerald-400/40'
                      : 'bg-[#F4F0E8]/10 text-[#F4F0E8]/55'
                  }`}
                >
                  {p.ready ? 'Ready' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>

          {me && (
            <div className="space-y-3 rounded-sm bg-[#F4F0E8]/5 p-4">
              <div className="text-xs uppercase tracking-wider text-[#F4F0E8]/70">
                Your Car &amp; Paint
              </div>
              <div className="flex flex-wrap gap-2">
                {VEHICLE_LIST.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateLoadout(v.id, me.color)}
                    className={`font-display cursor-pointer rounded-sm border px-3 py-1.5 text-xs uppercase italic ${
                      me.vehicleId === v.id
                        ? 'border-[#D92C32] bg-[#D92C32] text-[#F4F0E8]'
                        : 'border-[#F4F0E8]/20 text-[#F4F0E8]/75'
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
            <div className="rounded-sm border border-[#D92C32]/65 bg-[#D92C32]/15 px-3 py-2 text-xs text-[#FCA5A5]">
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
            <p className="text-right text-xs text-[#F4F0E8]/55">
              {connectedCount < MIN_PLAYERS
                ? `Need at least ${MIN_PLAYERS} drivers to start.`
                : 'Waiting for all connected drivers to ready up.'}
            </p>
          )}
        </Panel>

        {/* Right col: Settings & controls */}
        <Panel className="space-y-4 p-5">
          <div className="space-y-3">
            <h2 className="font-display text-sm uppercase italic tracking-widest text-[#E9AA54]">
              Pass Settings
            </h2>

            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">Mountain Course</label>
              <select
                disabled={!isHost}
                value={room.settings.trackId}
                onChange={() => undefined}
                className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-3 py-2 text-sm disabled:opacity-60"
              >
                {AVAILABLE_TRACKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">Time of Day</label>
              <div className="grid grid-cols-3 gap-1.5">
                {TIME_OF_DAY_OPTIONS.map((tod) => (
                  <button
                    key={tod}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateTimeOfDay(tod)}
                    className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
                      room.settings.timeOfDay === tod
                        ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                        : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">Handling Assist (Shared)</label>
              <div className="grid grid-cols-3 gap-1.5">
                {HANDLING_MODES.map((hm) => (
                  <button
                    key={hm}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateHandlingMode(hm)}
                    className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
                      room.settings.handlingMode === hm
                        ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                        : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                    }`}
                  >
                    {hm}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">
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
                    className={`font-display flex-1 cursor-pointer rounded-sm border py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                      room.settings.laps === n
                        ? 'border-[#D92C32] bg-[#D92C32] text-[#F4F0E8]'
                        : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">
                Max Drivers ({room.settings.maxPlayers})
              </label>
              <select
                disabled={!isHost}
                value={room.settings.maxPlayers}
                onChange={(e) => updateMaxPlayers(Number(e.target.value))}
                className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-3 py-2 text-sm disabled:opacity-60"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} Drivers
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#F4F0E8]/12 pt-4">
            <h3 className="font-display text-xs uppercase tracking-widest text-[#E9AA54]">
              Controls
            </h3>
            <ControlsTable compact />
          </div>
        </Panel>
      </div>
    </div>
  );
}
