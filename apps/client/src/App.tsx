import { useEffect, useMemo } from 'react';
import type { RaceLoadPayload, RoomState } from '@turbo-rush/shared';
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
import { Results } from './pages/Results';
import { SettingsPage } from './pages/SettingsPage';
import { useAppStore } from './stores/useAppStore';

export function App() {
  const screen = useAppStore((s) => s.screen);
  const setConnectionStatus = useAppStore((s) => s.setConnectionStatus);
  const setNetMetrics = useAppStore((s) => s.setNetMetrics);
  const setRoom = useAppStore((s) => s.setRoom);
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveRaceConfig = useAppStore((s) => s.setActiveRaceConfig);
  const setRaceMode = useAppStore((s) => s.setRaceMode);

  const socket = useMemo(() => getSocket(), []);
  const clockSync = useMemo(
    () => new ClockSync(socket, (rtt, offset) => setNetMetrics(rtt, offset)),
    [socket, setNetMetrics],
  );

  useEffect(() => {
    const onConnect = () => {
      setConnectionStatus('connected');
      clockSync.start();
    };
    const onDisconnect = () => {
      setConnectionStatus('disconnected');
      clockSync.stop();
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
      setActiveRaceConfig(payload.trackId, payload.laps, payload.timeOfDay, payload.handlingMode);
      setScreen('race');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:update', onRoomUpdate);
    socket.on('race:load', onRaceLoad);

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
      clockSync.stop();
      soundEngine.stopMusic();
    };
  }, [socket, clockSync, setConnectionStatus, setRoom, setScreen, setActiveRaceConfig, setRaceMode]);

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
    default:
      return <MainMenu />;
  }
}
