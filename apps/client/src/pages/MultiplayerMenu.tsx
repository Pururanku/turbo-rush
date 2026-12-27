import { useState } from 'react';
import { normalizeNickname, normalizeRoomCode } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { Panel } from '../components/Panel';
import { getSocket } from '../game/networking/socket';
import { useAppStore } from '../stores/useAppStore';

export function MultiplayerMenu() {
  const nickname = useAppStore((s) => s.nickname);
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const setNickname = useAppStore((s) => s.setNickname);
  const setRoom = useAppStore((s) => s.setRoom);
  const setPlayerId = useAppStore((s) => s.setPlayerId);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceMode = useAppStore((s) => s.setRaceMode);

  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const validNick = normalizeNickname(nickname);
  const validCode = normalizeRoomCode(roomCode);

  const ensureConnected = () => {
    const socket = getSocket();
    if (!socket.connected) socket.connect();
    return socket;
  };

  const handleCreate = () => {
    if (!validNick) {
      setError('Enter a nickname (2–16 letters, numbers, spaces, _.-).');
      return;
    }
    setBusy(true);
    setError(null);
    const socket = ensureConnected();
    socket.emit('room:create', { nickname: validNick, vehicleId, color }, (res) => {
      setBusy(false);
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setRaceMode('multiplayer');
      setPlayerId(res.data.playerId);
      setRoom(res.data.room);
      setScreen('lobby');
    });
  };

  const handleJoin = () => {
    if (!validNick) {
      setError('Enter a nickname (2–16 letters, numbers, spaces, _.-).');
      return;
    }
    if (!validCode) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setBusy(true);
    setError(null);
    const socket = ensureConnected();
    socket.emit(
      'room:join',
      { code: validCode, nickname: validNick, vehicleId, color },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          setError(res.error.message);
          return;
        }
        setRaceMode('multiplayer');
        setPlayerId(res.data.playerId);
        setRoom(res.data.room);
        setScreen('lobby');
      },
    );
  };

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#080B14] p-6">
      <Panel className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-[0.25em] text-[#8B5CF6]">
              Online Lobby
            </p>
            <h1 className="font-display neon-text-cyan text-2xl font-black text-[#00E5FF]">
              Multiplayer
            </h1>
          </div>
          <ConnectionBadge />
        </div>

        <div className="space-y-2">
          <label htmlFor="nick-input" className="block text-xs uppercase tracking-wider text-[#F5F7FA]/75">
            Player Nickname
          </label>
          <input
            id="nick-input"
            data-testid="nickname-input"
            type="text"
            maxLength={16}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="e.g. TurboAce"
            className="w-full rounded-lg border border-[#F5F7FA]/20 bg-[#080B14] px-4 py-2.5 text-sm text-[#F5F7FA] focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy || connectionStatus !== 'connected'}
          onClick={handleCreate}
          data-testid="create-room-btn"
        >
          Create Private Room
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#F5F7FA]/15" />
          <span className="mx-3 text-xs uppercase tracking-widest text-[#F5F7FA]/50">or</span>
          <div className="flex-grow border-t border-[#F5F7FA]/15" />
        </div>

        <div className="space-y-3">
          <label htmlFor="code-input" className="block text-xs uppercase tracking-wider text-[#F5F7FA]/75">
            Join With Room Code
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
              className="font-display w-full rounded-lg border border-[#F5F7FA]/20 bg-[#080B14] px-4 py-2.5 text-center text-base font-bold uppercase tracking-[0.25em] text-[#00E5FF] focus:border-[#00E5FF] focus:outline-none"
            />
            <Button
              variant="secondary"
              disabled={busy || connectionStatus !== 'connected'}
              onClick={handleJoin}
              data-testid="join-room-btn"
            >
              Join
            </Button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[#FF6B35]/50 bg-[#FF6B35]/15 px-3 py-2 text-xs text-[#FF6B35]"
            data-testid="mp-error"
          >
            {error}
          </div>
        )}

        <Button variant="ghost" className="w-full" onClick={() => setScreen('menu')}>
          Back to Menu
        </Button>
      </Panel>
    </div>
  );
}
