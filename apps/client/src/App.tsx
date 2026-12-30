import { useEffect, useMemo } from 'react';
import {
  extractInviteCodeFromSearch,
  type HostMigratedPayload,
  type QuickChatBroadcast,
  type RaceLoadPayload,
  type RoomState,
  type VoteState,
} from '@turbo-rush/shared';
import { ClockSync } from './game/networking/clockSync';
import { getSocket } from './game/networking/socket';
import { soundEngine } from './game/systems/audio';
import { Credits } from './pages/Credits';
import { Garage } from './pages/Garage';
import { HowToPlay } from './pages/HowToPlay';
import { Lobby } from './pages/Lobby';
import { MainMenu } from './pages/MainMenu';
import { MultiplayerMenu } from './pages/MultiplayerMenu';
import { RacePage } from './pages/RacePage';
import { ReplayPage } from './pages/ReplayPage';
import { Results } from './pages/Results';
import { SettingsPage } from './pages/SettingsPage';
import { useAppStore } from './stores/useAppStore';

export function App() {
  const screen = useAppStore((s) => s.screen);
  const raceMode = useAppStore((s) => s.raceMode);
  const activeTrackId = useAppStore((s) => s.activeTrackId);
  const soloTrackId = useAppStore((s) => s.soloTrackId);
  const raceResults = useAppStore((s) => s.raceResults);
  const lastReplay = useAppStore((s) => s.lastReplay);
  const playerId = useAppStore((s) => s.playerId);
  const setConnectionStatus = useAppStore((s) => s.setConnectionStatus);
  const setReconnecting = useAppStore((s) => s.setReconnecting);
  const setNetMetrics = useAppStore((s) => s.setNetMetrics);
  const setRoom = useAppStore((s) => s.setRoom);
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveRaceConfig = useAppStore((s) => s.setActiveRaceConfig);
  const setRaceMode = useAppStore((s) => s.setRaceMode);
  const setPendingInviteCode = useAppStore((s) => s.setPendingInviteCode);
  const pushChatMessage = useAppStore((s) => s.pushChatMessage);
  const setSystemNotice = useAppStore((s) => s.setSystemNotice);

  const socket = useMemo(() => getSocket(), []);
  const clockSync = useMemo(
    () => new ClockSync(socket, (rtt, offset) => setNetMetrics(rtt, offset)),
    [socket, setNetMetrics],
  );

  // Detect shareable ?join=CODE invitation links on initial load
  useEffect(() => {
    const invite = extractInviteCodeFromSearch(window.location.search);
    if (invite) {
      setPendingInviteCode(invite);
      setScreen('multiplayer');
    }
  }, [setPendingInviteCode, setScreen]);

  useEffect(() => {
    const onConnect = () => {
      setConnectionStatus('connected');
      clockSync.start();

      // Automatic room & race session recovery after temporary drop
      const state = useAppStore.getState();
      if (state.reconnecting && state.lastRoomCode && state.nickname.trim().length >= 2) {
        socket.emit(
          'room:join',
          {
            code: state.lastRoomCode,
            nickname: state.nickname,
            vehicleId: state.vehicleId,
            color: state.color,
            vinyl: state.vinyl,
            wheelStyle: state.wheelStyle,
            spoilerStyle: state.spoilerStyle,
            headlightTint: state.headlightTint,
            asSpectator: state.playerRole === 'spectator',
          },
          (res) => {
            setReconnecting(false);
            if (res.ok) {
              setRoom(res.data.room);
              state.setPlayerId(res.data.playerId);
              state.setPlayerRole(res.data.role);
              setSystemNotice('Reconnected to room!');
              window.setTimeout(() => setSystemNotice(null), 3000);
            }
          },
        );
      } else {
        setReconnecting(false);
      }
    };

    const onDisconnect = () => {
      setConnectionStatus('disconnected');
      clockSync.stop();
      if (useAppStore.getState().room) {
        setReconnecting(true);
        soundEngine.playConnectionAlert();
      }
    };

    const onConnectError = () => {
      setConnectionStatus('error');
    };

    const onRoomUpdate = (room: RoomState) => {
      setRoom(room);
      const curScreen = useAppStore.getState().screen;
      if (curScreen === 'results' && (room.phase === 'waiting' || room.phase === 'lobby-ready')) {
        setScreen('lobby');
      }
    };

    const onRaceLoad = (payload: RaceLoadPayload) => {
      setRaceMode('multiplayer');
      setActiveRaceConfig(
        payload.trackId,
        payload.laps,
        payload.timeOfDay,
        payload.handlingMode,
        payload.weather,
        payload.collisionMode,
      );
      setScreen('race');
    };

    const onChatMessage = (msg: QuickChatBroadcast) => {
      pushChatMessage(msg);
    };

    const onVoteUpdate = (vote: VoteState | null) => {
      const cur = useAppStore.getState().room;
      if (cur) {
        setRoom({ ...cur, vote });
      }
    };

    const onHostMigrated = (payload: HostMigratedPayload) => {
      setSystemNotice(`Host transferred to ${payload.newHostNickname}`);
      soundEngine.playConnectionAlert();
      window.setTimeout(() => setSystemNotice(null), 4000);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:update', onRoomUpdate);
    socket.on('race:load', onRaceLoad);
    socket.on('chat:message', onChatMessage);
    socket.on('vote:update', onVoteUpdate);
    socket.on('room:host-migrated', onHostMigrated);

    setConnectionStatus('connecting');
    socket.connect();
    if (socket.connected) onConnect();

    soundEngine.startMusic();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:update', onRoomUpdate);
      socket.off('race:load', onRaceLoad);
      socket.off('chat:message', onChatMessage);
      socket.off('vote:update', onVoteUpdate);
      socket.off('room:host-migrated', onHostMigrated);
      clockSync.stop();
      soundEngine.stopMusic();
    };
  }, [
    socket,
    clockSync,
    setConnectionStatus,
    setReconnecting,
    setRoom,
    setScreen,
    setActiveRaceConfig,
    setRaceMode,
    pushChatMessage,
    setSystemNotice,
  ]);

  // Adaptive Japanese Racing Soundtrack context transitions (smooth crossfades between screens)
  useEffect(() => {
    if (screen === 'garage') {
      soundEngine.setMusicContext('garage');
    } else if (screen === 'lobby') {
      soundEngine.setMusicContext('lobby');
    } else if (screen === 'race') {
      const tid = raceMode === 'multiplayer' ? activeTrackId : soloTrackId;
      soundEngine.setRaceMusicForTrack(tid);
    } else if (screen === 'replay') {
      soundEngine.setRaceMusicForTrack(lastReplay?.trackId ?? soloTrackId);
    } else if (screen === 'results') {
      const myEntry = raceResults?.entries.find(
        (e) => e.playerId === playerId || (raceMode === 'solo' && e.playerId === 'local'),
      );
      const isVictory = Boolean(myEntry && myEntry.status === 'finished' && myEntry.place <= 1);
      soundEngine.setMusicContext(isVictory ? 'results-victory' : 'results-finish');
    } else {
      soundEngine.setMusicContext('menu');
    }
  }, [screen, raceMode, activeTrackId, soloTrackId, raceResults, lastReplay, playerId]);

  switch (screen) {
    case 'menu':
      return <MainMenu />;
    case 'multiplayer':
      return <MultiplayerMenu />;
    case 'lobby':
      return <Lobby />;
    case 'garage':
      return <Garage />;
    case 'how-to-play':
      return <HowToPlay />;
    case 'settings':
      return <SettingsPage />;
    case 'credits':
      return <Credits />;
    case 'race':
      return <RacePage clockSync={clockSync} />;
    case 'results':
      return <Results />;
    case 'replay':
      return <ReplayPage />;
    default:
      return <MainMenu />;
  }
}
