import { useState } from 'react';
import {
  AVAILABLE_TRACKS,
  COLLISION_MODES,
  HANDLING_MODES,
  LAPS_RANGE,
  MIN_PLAYERS,
  ROOM_VISIBILITIES,
  TIME_OF_DAY_OPTIONS,
  VEHICLE_LIST,
  WEATHER_OPTIONS,
  getTrack,
  type CollisionMode,
  type HandlingMode,
  type RoomVisibility,
  type TimeOfDay,
  type TrackId,
  type WeatherType,
} from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ColorSwatches } from '../components/ColorSwatches';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ElevationProfile } from '../components/ElevationProfile';
import { Panel } from '../components/Panel';
import { QuickChat } from '../components/QuickChat';
import { VotePanel } from '../components/VotePanel';
import { getSocket } from '../game/networking/socket';
import { soundEngine } from '../game/systems/audio';
import { useAppStore } from '../stores/useAppStore';

const COLLISION_LABELS: Record<CollisionMode, string> = {
  full: 'Full Contact',
  ghost: 'Ghost Mode',
  grace: '10s Grace',
};

export function Lobby() {
  const room = useAppStore((s) => s.room);
  const playerId = useAppStore((s) => s.playerId);
  const playerRole = useAppStore((s) => s.playerRole);
  const systemNotice = useAppStore((s) => s.systemNotice);
  const setRoom = useAppStore((s) => s.setRoom);
  const setScreen = useAppStore((s) => s.setScreen);
  const openGarageFrom = useAppStore((s) => s.openGarageFrom);
  const setVehicleId = useAppStore((s) => s.setVehicleId);
  const setColor = useAppStore((s) => s.setColor);

  const [copiedMode, setCopiedMode] = useState<'code' | 'invite' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!room) {
    return (
      <div className="flex h-full items-center justify-center bg-[#15171B]">
        <Button onClick={() => setScreen('multiplayer')}>Back to Multiplayer</Button>
      </div>
    );
  }

  const isSpectator = playerRole === 'spectator';
  const me = room.players.find((p) => p.id === playerId);
  const isHost = !isSpectator && room.hostId === playerId;
  const connectedCount = room.players.filter((p) => p.connected).length;
  const allReady = room.players.filter((p) => p.connected).every((p) => p.ready);
  const canStart = isHost && connectedCount >= MIN_PLAYERS && allReady;
  const selectedTrack = getTrack(room.settings.trackId);
  const catalogEntry =
    AVAILABLE_TRACKS.find((t) => t.id === room.settings.trackId) ?? AVAILABLE_TRACKS[0];

  const copyText = async (text: string, mode: 'code' | 'invite') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedMode(mode);
    window.setTimeout(() => setCopiedMode(null), 1800);
  };

  const copyInviteLink = () => {
    // Public room code only — zero session credentials or tokens in invite URL!
    const inviteUrl = `${window.location.origin}/?join=${room.code}`;
    copyText(inviteUrl, 'invite');
  };

  const emitSettings = (partial: Record<string, unknown>) => {
    setError(null);
    getSocket().emit('room:settings', partial, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const toggleReady = () => {
    if (!me) return;
    soundEngine.playReady();
    getSocket().emit('player:ready', { ready: !me.ready }, (res) => {
      if (!res.ok) setError(res.error.message);
      else setRoom(res.data);
    });
  };

  const updateLoadout = (
    vehicleId: (typeof room.players)[number]['vehicleId'],
    color: (typeof room.players)[number]['color'],
  ) => {
    soundEngine.playVehicleSelect();
    setVehicleId(vehicleId);
    setColor(color);
    const nextState = useAppStore.getState();
    getSocket().emit(
      'player:update',
      {
        vehicleId,
        color,
        vinyl: nextState.vinyl,
        wheelStyle: nextState.wheelStyle,
        spoilerStyle: nextState.spoilerStyle,
        headlightTint: nextState.headlightTint,
        customization: nextState.customization,
      },
      (res) => {
        if (res.ok) setRoom(res.data);
      },
    );
  };

  const startRace = () => {
    setError(null);
    soundEngine.playMenuConfirm();
    getSocket().emit('race:start', (res) => {
      if (!res.ok) setError(res.error.message);
    });
  };

  const leaveRoom = () => {
    getSocket().emit('room:leave', () => undefined);
    setRoom(null);
    useAppStore.getState().setPlayerRole('racer');
    setScreen('multiplayer');
  };

  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#15171B] px-5 py-4">
      <div className="my-auto grid w-full max-w-6xl gap-4 lg:grid-cols-12">
        {/* Left 7 cols: Room Header, Grid, Spectators, Loadout, Voting & Quick Chat */}
        <Panel className="touge-accent-bar space-y-4 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F0E8]/12 pb-3">
            <div>
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#E9AA54]">
                <span>{room.settings.roomName}</span>
                <span className="rounded-sm border border-[#E9AA54]/45 px-1.5 py-0.5 text-[9px] font-bold">
                  {room.settings.visibility}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span
                  className="font-display text-3xl font-black italic tracking-[0.22em] text-[#F4F0E8]"
                  data-testid="lobby-room-code"
                >
                  {room.code}
                </span>
                <Button variant="ghost" size="sm" onClick={() => copyText(room.code, 'code')}>
                  {copiedMode === 'code' ? 'Copied!' : 'Copy Code'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={copyInviteLink}
                  data-testid="copy-invite-btn"
                >
                  {copiedMode === 'invite' ? 'Link Copied!' : 'Copy Invite Link'}
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="font-display rounded-sm border border-[#E9AA54]/50 bg-[#17243B] px-2.5 py-1 text-[10px] uppercase text-[#E9AA54]"
                data-testid="lobby-phase"
              >
                {room.phase}
              </span>
              <ConnectionBadge compact />
            </div>
          </div>

          {systemNotice && (
            <div
              className="rounded-sm border border-[#E9AA54]/50 bg-[#E9AA54]/12 px-3 py-1.5 text-xs text-[#E9AA54]"
              data-testid="system-notice"
            >
              {systemNotice}
            </div>
          )}

          {/* Course Telemetry & Elevation Profile */}
          <div className="grid gap-3 rounded-sm border border-[#F4F0E8]/12 bg-[#0E1117]/80 p-3 md:grid-cols-2">
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-black italic text-[#F4F0E8]">
                  {selectedTrack.name}
                </span>
                <span className="rounded-sm bg-[#D92C32]/25 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E9AA54]">
                  {catalogEntry.formatLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-[#F4F0E8]/75">
                <span>Length:</span>
                <span className="text-right font-mono text-[#F4F0E8]">
                  {(selectedTrack.length / 1000).toFixed(2)} km
                </span>
                <span>Start → Finish:</span>
                <span className="text-right font-mono text-[#F4F0E8]">
                  {selectedTrack.startElevationM}m → {selectedTrack.finishElevationM}m
                </span>
                <span>Elevation Change:</span>
                <span className="text-right font-mono text-[#E9AA54]">
                  {selectedTrack.elevationChangeM !== 0
                    ? `${selectedTrack.elevationChangeM > 0 ? '+' : ''}${selectedTrack.elevationChangeM}m (${selectedTrack.averageGradientPct}%)`
                    : `±${selectedTrack.elevationReliefM}m relief (${selectedTrack.averageGradientPct}%)`}
                </span>
                <span>Weather / Contact:</span>
                <span className="text-right capitalize text-[#E9AA54]">
                  {room.settings.weather.replace('-', ' ')} ·{' '}
                  {COLLISION_LABELS[room.settings.collisionMode]}
                </span>
              </div>
            </div>
            <ElevationProfile track={selectedTrack} />
          </div>

          {/* Starting Grid Drivers */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#F4F0E8]/65">
              <span>
                Starting Grid ({room.players.length}/{room.settings.maxPlayers})
              </span>
              {room.spectators.length > 0 && (
                <span className="text-sky-300" data-testid="lobby-spectator-count">
                  {room.spectators.length}/{room.settings.maxSpectators} Spectators
                </span>
              )}
            </div>
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-sm border px-3.5 py-2 ${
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
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span>{p.nickname}</span>
                      {p.isHost && (
                        <span className="font-display rounded-sm bg-[#E9AA54] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#15171B]">
                          HOST
                        </span>
                      )}
                      {!p.connected && (
                        <span className="rounded-sm bg-slate-600/40 px-1.5 py-0.5 text-[9px] text-slate-300">
                          RECONNECTING
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] capitalize text-[#F4F0E8]/65">
                      {p.vehicleId}
                      {p.customization?.personalization.vehicleNickname
                        ? ` "${p.customization.personalization.vehicleNickname}"`
                        : ''}{' '}
                      · {p.customization?.paint.finish ?? 'gloss'} · {p.vinyl}
                      {p.customization?.personalization.plateText
                        ? ` · [${p.customization.personalization.plateText}]`
                        : ''}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-display rounded-sm px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    p.ready
                      ? 'border border-emerald-400/40 bg-[#263E34] text-[#F4F0E8]'
                      : 'bg-[#F4F0E8]/10 text-[#F4F0E8]/55'
                  }`}
                >
                  {p.ready ? 'Ready' : 'Waiting'}
                </span>
              </div>
            ))}

            {/* Dedicated Spectators list */}
            {room.spectators.length > 0 && (
              <div
                className="mt-2 rounded-sm border border-sky-400/20 bg-[#17243B]/40 px-3 py-2 text-xs"
                data-testid="lobby-spectator-list"
              >
                <span className="mr-2 font-display text-[10px] uppercase tracking-wider text-sky-300">
                  Spectators:
                </span>
                {room.spectators.map((sp) => sp.nickname).join(', ')}
              </div>
            )}
          </div>

          {/* 7-Car Loadout Picker (racers only) */}
          {me && !isSpectator && (
            <div className="space-y-2 rounded-sm bg-[#F4F0E8]/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs uppercase tracking-wider text-[#F4F0E8]/70">
                  Your Machine &amp; Paint (7-Car Touge Roster)
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="lobby-open-garage"
                  onClick={() => {
                    soundEngine.playMenuConfirm();
                    openGarageFrom('lobby');
                  }}
                >
                  Open Workshop Garage
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VEHICLE_LIST.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateLoadout(v.id, me.color)}
                    className={`font-display cursor-pointer rounded-sm border px-2.5 py-1 text-[11px] uppercase italic ${
                      me.vehicleId === v.id
                        ? 'border-[#D92C32] bg-[#D92C32] text-[#F4F0E8]'
                        : 'border-[#F4F0E8]/20 text-[#F4F0E8]/75 hover:border-[#E9AA54]/50'
                    }`}
                  >
                    {v.name}{' '}
                    <span className="text-[9px] not-italic opacity-75">
                      {v.drivetrain.toUpperCase()}
                    </span>
                  </button>
                ))}
              </div>
              <ColorSwatches
                value={me.color}
                onChange={(col) => updateLoadout(me.vehicleId, col)}
              />
            </div>
          )}

          {/* Next Race Voting */}
          <VotePanel
            room={room}
            playerId={playerId}
            isHost={isHost}
            isSpectator={isSpectator}
          />

          {/* Quick Chat */}
          <QuickChat />

          {error && (
            <div className="rounded-sm border border-[#D92C32]/65 bg-[#D92C32]/15 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="danger" onClick={leaveRoom}>
              Leave Room
            </Button>
            {isSpectator ? (
              <div
                className="rounded-sm border border-sky-400/40 bg-[#17243B] px-3 py-1.5 text-xs text-sky-200"
                data-testid="spectator-lobby-banner"
              >
                Spectator Mode — Waiting for host to launch race
              </div>
            ) : (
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
            )}
          </div>
          {isHost && !canStart && (
            <p className="text-right text-xs text-[#F4F0E8]/55">
              {connectedCount < MIN_PLAYERS
                ? `Need at least ${MIN_PLAYERS} drivers to start.`
                : 'Waiting for all connected drivers to ready up.'}
            </p>
          )}
        </Panel>

        {/* Right 5 cols: Host-Controlled Expanded Race Settings */}
        <Panel className="space-y-3 p-5 lg:col-span-5">
          <h2 className="font-display text-sm uppercase italic tracking-widest text-[#E9AA54]">
            Pass &amp; Match Settings {!isHost && '(Host Only)'}
          </h2>

          {/* Visibility */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Room Visibility</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ROOM_VISIBILITIES.map((vis: RoomVisibility) => (
                <button
                  key={vis}
                  type="button"
                  disabled={!isHost}
                  onClick={() => emitSettings({ visibility: vis })}
                  className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
                    room.settings.visibility === vis
                      ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                      : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                  }`}
                >
                  {vis}
                </button>
              ))}
            </div>
          </div>

          {/* Course & Race Mode */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Race Mode &amp; Course</label>
            <div className="flex flex-col gap-1.5">
              {AVAILABLE_TRACKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={!isHost}
                  data-testid={`track-btn-${t.id}`}
                  onClick={() => emitSettings({ trackId: t.id as TrackId })}
                  className={`cursor-pointer rounded-sm border px-3 py-1.5 text-left text-xs transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                    room.settings.trackId === t.id
                      ? 'border-[#D92C32] bg-[#D92C32]/25 text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/75'
                  }`}
                >
                  <div className="font-display text-[11px] font-bold uppercase italic">
                    {t.formatLabel}
                  </div>
                  <div className="text-[10px] text-[#F4F0E8]/65">{t.name}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Time of Day */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Time of Day</label>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_OF_DAY_OPTIONS.map((tod: TimeOfDay) => (
                <button
                  key={tod}
                  type="button"
                  disabled={!isHost}
                  onClick={() => emitSettings({ timeOfDay: tod })}
                  className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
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

          {/* Dynamic Weather */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Weather (Synchronized Grip)</label>
            <div className="grid grid-cols-3 gap-1.5">
              {WEATHER_OPTIONS.map((w: WeatherType) => (
                <button
                  key={w}
                  type="button"
                  disabled={!isHost}
                  data-testid={`weather-btn-${w}`}
                  onClick={() => emitSettings({ weather: w })}
                  className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
                    room.settings.weather === w
                      ? 'border-sky-400 bg-sky-400 font-bold text-[#0F1115]'
                      : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                  }`}
                >
                  {w.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>

          {/* Collision Rules */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Vehicle Collisions</label>
            <div className="grid grid-cols-3 gap-1.5">
              {COLLISION_MODES.map((cm: CollisionMode) => (
                <button
                  key={cm}
                  type="button"
                  disabled={!isHost}
                  data-testid={`collision-btn-${cm}`}
                  onClick={() => emitSettings({ collisionMode: cm })}
                  className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
                    room.settings.collisionMode === cm
                      ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                  }`}
                >
                  {COLLISION_LABELS[cm]}
                </button>
              ))}
            </div>
          </div>

          {/* Handling Assist */}
          <div className="space-y-1">
            <label className="text-xs text-[#F4F0E8]/65">Handling Assist (Shared)</label>
            <div className="grid grid-cols-3 gap-1.5">
              {HANDLING_MODES.map((hm: HandlingMode) => (
                <button
                  key={hm}
                  type="button"
                  disabled={!isHost}
                  onClick={() => emitSettings({ handlingMode: hm })}
                  className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase disabled:cursor-not-allowed disabled:opacity-50 ${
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

          {/* Laps (closed circuit) */}
          {selectedTrack.isClosed ? (
            <div className="space-y-1">
              <label className="text-xs text-[#F4F0E8]/65">Laps ({room.settings.laps})</label>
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
                    onClick={() => emitSettings({ laps: n })}
                    className={`font-display flex-1 cursor-pointer rounded-sm border py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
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
          ) : (
            <div className="rounded-sm border border-[#E9AA54]/30 bg-[#17243B]/60 px-3 py-1.5 text-[11px] text-[#E9AA54]">
              Point-to-Point Sprint · Single Run ({selectedTrack.checkpoints.length} Gates)
            </div>
          )}

          {/* Capacity & Voting */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[#F4F0E8]/65">Max Drivers</span>
              <select
                disabled={!isHost}
                value={room.settings.maxPlayers}
                onChange={(e) => emitSettings({ maxPlayers: Number(e.target.value) })}
                className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-2.5 py-1.5 text-xs disabled:opacity-60"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} Drivers
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#F4F0E8]/65">Max Spectators</span>
              <select
                disabled={!isHost}
                value={room.settings.maxSpectators}
                onChange={(e) => emitSettings({ maxSpectators: Number(e.target.value) })}
                className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-2.5 py-1.5 text-xs disabled:opacity-60"
              >
                {[0, 2, 4, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} Spectators
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-xs text-[#F4F0E8]/80">
            <span>Enable Lobby Voting</span>
            <input
              type="checkbox"
              disabled={!isHost}
              checked={room.settings.votingEnabled}
              onChange={(e) => emitSettings({ votingEnabled: e.target.checked })}
            />
          </label>
        </Panel>
      </div>
    </div>
  );
}
