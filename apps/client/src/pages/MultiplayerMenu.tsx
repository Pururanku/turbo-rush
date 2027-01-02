import { useCallback, useEffect, useState } from 'react';
import {
  AVAILABLE_TRACKS,
  ROOM_VISIBILITIES,
  normalizeNickname,
  normalizeRoomCode,
  type PublicRoomSummary,
  type RoomVisibility,
  type TrackId,
} from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { Panel } from '../components/Panel';
import { getSocket } from '../game/networking/socket';
import { soundEngine } from '../game/systems/audio';
import { useAppStore } from '../stores/useAppStore';
import { useSettingsStore } from '../stores/useSettingsStore';

export function MultiplayerMenu() {
  const nickname = useAppStore((s) => s.nickname);
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const wheelStyle = useAppStore((s) => s.wheelStyle);
  const spoilerStyle = useAppStore((s) => s.spoilerStyle);
  const headlightTint = useAppStore((s) => s.headlightTint);
  const customization = useAppStore((s) => s.customization);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const pendingInviteCode = useAppStore((s) => s.pendingInviteCode);
  const setNickname = useAppStore((s) => s.setNickname);
  const setRoom = useAppStore((s) => s.setRoom);
  const setPlayerId = useAppStore((s) => s.setPlayerId);
  const setPlayerRole = useAppStore((s) => s.setPlayerRole);
  const setPendingInviteCode = useAppStore((s) => s.setPendingInviteCode);
  const setActiveRaceConfig = useAppStore((s) => s.setActiveRaceConfig);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceMode = useAppStore((s) => s.setRaceMode);

  const [roomCode, setRoomCode] = useState(pendingInviteCode ?? '');
  const [visibility, setVisibility] = useState<RoomVisibility>('private');
  const [roomName, setRoomName] = useState('Midnight Touge Run');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Public Room Browser state & filters
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [filterAvailable, setFilterAvailable] = useState(false);
  const [filterTrack, setFilterTrack] = useState<TrackId | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'lobby' | 'racing'>('all');

  useEffect(() => {
    if (pendingInviteCode) {
      setRoomCode(pendingInviteCode);
    }
  }, [pendingInviteCode]);

  const validNick = normalizeNickname(nickname);
  const validCode = normalizeRoomCode(roomCode);

  const ensureConnected = () => {
    const socket = getSocket();
    if (!socket.connected) socket.connect();
    return socket;
  };

  const fetchPublicRooms = useCallback(() => {
    const socket = getSocket();
    if (!socket.connected) return;
    setLoadingRooms(true);
    socket.emit('room:list', (res) => {
      setLoadingRooms(false);
      if (res.ok) setPublicRooms(res.data);
    });
  }, []);

  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    fetchPublicRooms();
    const timer = window.setInterval(fetchPublicRooms, 4000);
    return () => window.clearInterval(timer);
  }, [connectionStatus, fetchPublicRooms]);

  const handleCreate = () => {
    if (!validNick) {
      setError('Enter a driver name (2–16 letters, numbers, spaces, _.-).');
      return;
    }
    setBusy(true);
    setError(null);
    const socket = ensureConnected();
    socket.emit(
      'room:create',
      {
        nickname: validNick,
        vehicleId,
        color,
        vinyl,
        wheelStyle,
        spoilerStyle,
        headlightTint,
        customization,
        steering: useSettingsStore.getState().steering,
        visibility,
        roomName: roomName.trim() || `${validNick}'s Pass`,
      },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          setError(res.error.message);
          return;
        }
        setPendingInviteCode(null);
        soundEngine.playRoomJoin();
        setRaceMode('multiplayer');
        setPlayerId(res.data.playerId);
        setPlayerRole(res.data.role);
        setRoom(res.data.room);
        setScreen('lobby');
      },
    );
  };

  const handleJoinCode = (codeRaw: string, asSpectator = false) => {
    if (!validNick) {
      setError('Enter a driver name (2–16 letters, numbers, spaces, _.-).');
      return;
    }
    const code = normalizeRoomCode(codeRaw);
    if (!code) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setBusy(true);
    setError(null);
    const socket = ensureConnected();
    socket.emit(
      'room:join',
      {
        code,
        nickname: validNick,
        vehicleId,
        color,
        vinyl,
        wheelStyle,
        spoilerStyle,
        headlightTint,
        customization,
        steering: useSettingsStore.getState().steering,
        asSpectator,
      },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          setError(res.error.message);
          return;
        }
        setPendingInviteCode(null);
        soundEngine.playRoomJoin();
        // Clean ?join= query string from URL after joining
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('join')) {
            url.searchParams.delete('join');
            window.history.replaceState({}, '', url.toString());
          }
        } catch {
          // ignore
        }
        setRaceMode('multiplayer');
        setPlayerId(res.data.playerId);
        setPlayerRole(res.data.role);
        setRoom(res.data.room);
        if (
          res.data.role === 'spectator' &&
          (res.data.room.phase === 'loading' ||
            res.data.room.phase === 'countdown' ||
            res.data.room.phase === 'racing' ||
            res.data.room.phase === 'finishing')
        ) {
          const st = res.data.room.settings;
          setActiveRaceConfig(
            st.trackId,
            st.laps,
            st.timeOfDay,
            st.handlingMode,
            st.weather,
            st.collisionMode,
          );
          setScreen('race');
        } else {
          setScreen('lobby');
        }
      },
    );
  };

  const filteredRooms = publicRooms.filter((r) => {
    if (filterAvailable && r.playerCount >= r.maxPlayers) return false;
    if (filterTrack !== 'all' && r.trackId !== filterTrack) return false;
    const isLobby = r.phase === 'waiting' || r.phase === 'lobby-ready';
    if (filterStatus === 'lobby' && !isLobby) return false;
    if (filterStatus === 'racing' && isLobby) return false;
    return true;
  });

  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#15171B] p-5 md:p-8">
      <div className="my-auto grid w-full max-w-6xl gap-5 lg:grid-cols-12">
        {/* Left: Profile, Create & Direct Code Join */}
        <Panel className="touge-accent-bar space-y-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-display text-[11px] uppercase tracking-[0.25em] text-[#E9AA54]">
                黒山峠 · Online Touge
              </p>
              <h1 className="font-display text-2xl font-black italic text-[#F4F0E8]">
                Multiplayer
              </h1>
            </div>
            <ConnectionBadge />
          </div>

          {pendingInviteCode && (
            <div
              className="rounded-sm border border-[#E9AA54]/60 bg-[#17243B]/80 px-3 py-2 text-xs text-[#F4F0E8]"
              data-testid="invite-banner"
            >
              Invitation detected for room{' '}
              <span className="font-display font-bold tracking-widest text-[#E9AA54]">
                {pendingInviteCode}
              </span>
              . Enter your driver nickname and click Join.
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="nick-input"
              className="block text-xs uppercase tracking-wider text-[#F4F0E8]/75"
            >
              Driver Nickname
            </label>
            <input
              id="nick-input"
              data-testid="nickname-input"
              type="text"
              maxLength={16}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Takumi86"
              className="w-full rounded-sm border border-[#F4F0E8]/22 bg-[#0F1115] px-4 py-2 text-sm text-[#F4F0E8] focus:border-[#E9AA54] focus:outline-none"
            />
          </div>

          {/* Create Public or Private Room */}
          <div className="space-y-2.5 rounded-sm border border-[#F4F0E8]/12 bg-[#0E1117]/75 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="uppercase tracking-wider text-[#E9AA54]">Host a Room</span>
              <div className="flex gap-1">
                {ROOM_VISIBILITIES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    data-testid={`visibility-${v}`}
                    onClick={() => setVisibility(v)}
                    className={`font-display cursor-pointer rounded-sm border px-2.5 py-0.5 text-[10px] uppercase ${
                      visibility === v
                        ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                        : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/75'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {visibility === 'public' && (
              <input
                type="text"
                maxLength={32}
                data-testid="room-name-input"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Public Room Name"
                className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-3 py-1.5 text-xs text-[#F4F0E8] focus:border-[#E9AA54] focus:outline-none"
              />
            )}

            <Button
              variant="primary"
              size="md"
              className="w-full"
              disabled={busy || connectionStatus !== 'connected'}
              onClick={handleCreate}
              data-testid="create-room-btn"
            >
              {visibility === 'public' ? 'Create Public Room' : 'Create Private Room'}
            </Button>
          </div>

          {/* Direct Room Code Join / Spectate */}
          <div className="space-y-2">
            <label
              htmlFor="code-input"
              className="block text-xs uppercase tracking-wider text-[#F4F0E8]/75"
            >
              Join or Spectate by Code
            </label>
            <div className="flex gap-2">
              <input
                id="code-input"
                data-testid="room-code-input"
                type="text"
                maxLength={6}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ABC234"
                className="font-display w-full rounded-sm border border-[#F4F0E8]/22 bg-[#0F1115] px-3 py-2 text-center text-base font-bold uppercase tracking-[0.22em] text-[#E9AA54] focus:border-[#E9AA54] focus:outline-none"
              />
              <Button
                variant="secondary"
                disabled={busy || connectionStatus !== 'connected'}
                onClick={() => handleJoinCode(roomCode, false)}
                data-testid="join-room-btn"
              >
                Join
              </Button>
              <Button
                variant="ghost"
                disabled={busy || connectionStatus !== 'connected' || !validCode}
                onClick={() => handleJoinCode(roomCode, true)}
                data-testid="spectate-code-btn"
              >
                Watch
              </Button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-sm border border-[#D92C32]/65 bg-[#D92C32]/15 px-3 py-2 text-xs text-[#FCA5A5]"
              data-testid="mp-error"
            >
              {error}
            </div>
          )}

          <Button variant="ghost" className="w-full" onClick={() => setScreen('menu')}>
            Back to Menu
          </Button>
        </Panel>

        {/* Right: Public Room Browser */}
        <Panel className="flex flex-col space-y-4 lg:col-span-7" data-testid="public-room-browser">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F0E8]/12 pb-3">
            <div>
              <h2 className="font-display text-lg font-black italic uppercase text-[#F4F0E8]">
                Public Room Browser
              </h2>
              <p className="text-xs text-[#F4F0E8]/60">
                Join an open mountain pass lobby or spectate live races
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={fetchPublicRooms}
              disabled={loadingRooms || connectionStatus !== 'connected'}
              data-testid="refresh-rooms-btn"
            >
              {loadingRooms ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={filterTrack}
              onChange={(e) => setFilterTrack(e.target.value as TrackId | 'all')}
              className="rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#F4F0E8]"
              aria-label="Filter by course"
            >
              <option value="all">All Courses</option>
              {AVAILABLE_TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.formatLabel} — {t.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'lobby' | 'racing')}
              className="rounded-sm border border-[#F4F0E8]/20 bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#F4F0E8]"
              aria-label="Filter by match status"
            >
              <option value="all">All Statuses</option>
              <option value="lobby">Open Lobby</option>
              <option value="racing">Race In Progress</option>
            </select>

            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[#F4F0E8]/80">
              <input
                type="checkbox"
                checked={filterAvailable}
                onChange={(e) => setFilterAvailable(e.target.checked)}
              />
              Open slots only
            </label>
          </div>

          {/* Room Cards */}
          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 420 }}>
            {filteredRooms.length === 0 ? (
              <div
                className="flex h-48 flex-col items-center justify-center rounded-sm border border-dashed border-[#F4F0E8]/18 bg-[#0E1117]/60 px-6 text-center"
                data-testid="empty-room-browser"
              >
                <div className="font-display text-sm font-bold uppercase tracking-wider text-[#E9AA54]">
                  No Public Rooms Found
                </div>
                <p className="mt-1 text-xs text-[#F4F0E8]/60">
                  Switch host visibility to <span className="text-[#F4F0E8]">Public</span> on the
                  left to open a new touge room for other drivers.
                </p>
              </div>
            ) : (
              filteredRooms.map((r) => {
                const track = AVAILABLE_TRACKS.find((t) => t.id === r.trackId);
                const isLobby = r.phase === 'waiting' || r.phase === 'lobby-ready';
                const canDrive = isLobby && r.playerCount < r.maxPlayers;
                const canSpectate = r.maxSpectators > 0 && r.spectatorCount < r.maxSpectators;
                return (
                  <div
                    key={r.code}
                    data-testid={`public-room-card-${r.code}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#F4F0E8]/15 bg-[#0E1117]/85 px-4 py-3 transition hover:border-[#E9AA54]/55"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-black italic text-[#F4F0E8]">
                          {r.roomName}
                        </span>
                        <span
                          className={`rounded-sm px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            isLobby
                              ? 'bg-[#263E34] text-emerald-200'
                              : 'bg-[#D92C32]/30 text-[#FCA5A5]'
                          }`}
                        >
                          {isLobby ? 'LOBBY' : r.phase}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#F4F0E8]/70">
                        <span>Host: {r.hostNickname}</span>
                        <span className="text-[#E9AA54]">
                          {track?.formatLabel ?? r.trackId}
                        </span>
                        <span className="capitalize">
                          {r.timeOfDay} · {r.weather.replace('-', ' ')}
                        </span>
                        <span className="font-mono text-[#F4F0E8]">
                          {r.playerCount}/{r.maxPlayers} Drivers
                        </span>
                        {r.maxSpectators > 0 && (
                          <span className="font-mono text-sky-300">
                            {r.spectatorCount}/{r.maxSpectators} Spec
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canDrive && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          data-testid={`browser-join-${r.code}`}
                          onClick={() => handleJoinCode(r.code, false)}
                        >
                          Join
                        </Button>
                      )}
                      {canSpectate && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          data-testid={`browser-spectate-${r.code}`}
                          onClick={() => handleJoinCode(r.code, true)}
                        >
                          Spectate
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
