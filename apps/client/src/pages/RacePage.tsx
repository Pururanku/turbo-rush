import { useEffect, useMemo, useRef, useState } from 'react';
import { isTrackId, type TrackId } from '@turbo-rush/shared';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { CheckpointArrow } from '../components/hud/CheckpointArrow';
import { Countdown } from '../components/hud/Countdown';
import { DevOverlay } from '../components/hud/DevOverlay';
import { PhysicsDebugOverlay } from '../components/hud/PhysicsDebugOverlay';
import { Minimap } from '../components/hud/Minimap';
import { NearbyPlayers } from '../components/hud/NearbyPlayers';
import { NitroMeter } from '../components/hud/NitroMeter';
import { PauseMenu } from '../components/hud/PauseMenu';
import { PositionLap } from '../components/hud/PositionLap';
import { RaceTimer } from '../components/hud/RaceTimer';
import { Speedometer } from '../components/hud/Speedometer';
import { NetGameController } from '../game/networking/NetGameController';
import { getSocket } from '../game/networking/socket';
import type { ClockSync } from '../game/networking/clockSync';
import { GameCanvas } from '../game/rendering/GameCanvas';
import { soundEngine } from '../game/systems/audio';
import type { GameController } from '../game/systems/GameController';
import { KeyboardInput, isTestHooksEnabled } from '../game/systems/input';
import { LocalGameController } from '../game/systems/LocalGameController';
import { useAppStore } from '../stores/useAppStore';
import { useRaceStore } from '../stores/useRaceStore';
import { useSettingsStore } from '../stores/useSettingsStore';

declare global {
  interface Window {
    __TURBO_RUSH__?: {
      phase: string;
      localState: {
        x: number;
        y: number;
        z: number;
        yaw: number;
        pitch: number;
        speed: number;
        gradePct: number;
        progressPct: number;
        drifting: boolean;
      } | null;
      remotes: { id: string; x: number; y: number; z: number }[];
      results: unknown;
      cameraSamples?: { dt: number; speed: number; dist: number; fov: number; camY: number }[];
    };
  }
}

export function RacePage({ clockSync }: { clockSync: ClockSync }) {
  const raceMode = useAppStore((s) => s.raceMode);
  const activeTrackId = useAppStore((s) => s.activeTrackId);
  const activeTimeOfDay = useAppStore((s) => s.activeTimeOfDay);
  const activeHandlingMode = useAppStore((s) => s.activeHandlingMode);
  const activeLaps = useAppStore((s) => s.activeLaps);
  const soloTrackId = useAppStore((s) => s.soloTrackId);
  const soloLaps = useAppStore((s) => s.soloLaps);
  const soloBotCount = useAppStore((s) => s.soloBotCount);
  const nickname = useAppStore((s) => s.nickname);
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const room = useAppStore((s) => s.room);
  const playerId = useAppStore((s) => s.playerId);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceResults = useAppStore((s) => s.setRaceResults);

  const soloTimeOfDay = useSettingsStore((s) => s.timeOfDay);
  const soloHandlingMode = useSettingsStore((s) => s.handlingMode);
  const paused = useRaceStore((s) => s.paused);
  const setPaused = useRaceStore((s) => s.setPaused);
  const resetHud = useRaceStore((s) => s.resetHud);
  const updateHud = useRaceStore((s) => s.updateHud);

  const [perf, setPerf] = useState({ fps: 0, drawCalls: 0, triangles: 0 });
  const controllerRef = useRef<GameController | null>(null);
  const timeOfDay = raceMode === 'multiplayer' ? activeTimeOfDay : soloTimeOfDay;
  const handlingMode = raceMode === 'multiplayer' ? activeHandlingMode : soloHandlingMode;

  const input = useMemo(
    () =>
      new KeyboardInput({
        onReset: () => controllerRef.current?.requestReset(),
        onCameraCycle: () => useSettingsStore.getState().cycleCameraMode(),
        onEscape: () => useRaceStore.getState().setPaused(!useRaceStore.getState().paused),
        onDevToggle: () => useSettingsStore.getState().toggleDevOverlay(),
        onPhysicsDebugToggle: () => useSettingsStore.getState().togglePhysicsDebug(),
      }),
    [],
  );

  const controller = useMemo<GameController>(() => {
    if (raceMode === 'multiplayer' && room && playerId) {
      return new NetGameController({
        socket: getSocket(),
        clockSync,
        room,
        localPlayerId: playerId,
        trackId: activeTrackId,
        handlingMode: activeHandlingMode,
        laps: activeLaps,
        input,
        onCountdownBeep: (label) => soundEngine.playCountdown(label),
        onEvent: (ev) => {
          if (ev.playerId !== playerId) return;
          if (ev.type === 'checkpoint') soundEngine.playCheckpoint();
          if (ev.type === 'lap') soundEngine.playLap();
          if (ev.type === 'boost') soundEngine.playBoost();
        },
        onResults: (results) => {
          setRaceResults(results);
          setScreen('results');
        },
      });
    }
    const queryTrackRaw = isTestHooksEnabled()
      ? new URLSearchParams(window.location.search).get('track')
      : null;
    const chosenSoloTrack: TrackId = isTrackId(queryTrackRaw) ? queryTrackRaw : soloTrackId;

    return new LocalGameController({
      trackId: chosenSoloTrack,
      handlingMode: soloHandlingMode,
      laps: soloLaps,
      playerNickname: nickname || 'Driver',
      playerVehicleId: vehicleId,
      playerColor: color,
      playerVinyl: vinyl,
      botCount: soloBotCount,
      input,
      onCountdownBeep: (label) => soundEngine.playCountdown(label),
      onEvent: (ev) => {
        if (ev.playerId !== 'local') return;
        if (ev.type === 'checkpoint') soundEngine.playCheckpoint();
        if (ev.type === 'lap') soundEngine.playLap();
        if (ev.type === 'boost') soundEngine.playBoost();
      },
      onFinished: (results) => {
        setRaceResults(results);
        setScreen('results');
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current = controller;
    resetHud();
    input.attach();
    controller.start();
    soundEngine.startEngine();

    const hudInterval = window.setInterval(() => {
      const hud = controller.getHudState();
      updateHud(hud);

      const local = controller.getLocalRenderCar();
      if (local) {
        soundEngine.updateEngine(
          Math.hypot(local.state.vx, local.state.vz),
          local.state.boostTimer > 0,
          local.state.rpm,
          local.state.gear,
          local.state.drifting,
          local.state.driftFactor,
        );
      }

      if (isTestHooksEnabled()) {
        const all = controller.getRenderCars();
        const prevSamples = window.__TURBO_RUSH__?.cameraSamples ?? [];
        window.__TURBO_RUSH__ = {
          phase: hud.phaseLabel ?? 'unknown',
          localState: local
            ? {
                x: local.state.x,
                y: local.state.y,
                z: local.state.z,
                yaw: local.state.yaw,
                pitch: local.state.pitch,
                speed: Math.hypot(local.state.vx, local.state.vz),
                gradePct: Number((local.state.slopeGradient * 100).toFixed(1)),
                progressPct: local.progress.progressPct,
                drifting: local.state.drifting,
              }
            : null,
          remotes: all
            .filter((c) => !c.isLocal)
            .map((c) => ({ id: c.id, x: c.state.x, y: c.state.y, z: c.state.z })),
          results: controller.getResults(),
          cameraSamples: prevSamples,
        };
      }
    }, 100);

    return () => {
      window.clearInterval(hudInterval);
      input.detach();
      controller.dispose();
      soundEngine.stopEngine();
      if (isTestHooksEnabled()) {
        delete window.__TURBO_RUSH__;
      }
    };
  }, [controller, input, resetHud, updateHud]);

  const handleLeave = () => {
    setPaused(false);
    if (raceMode === 'multiplayer') {
      getSocket().emit('room:leave', () => {
        useAppStore.getState().setRoom(null);
        setScreen('menu');
      });
    } else {
      setScreen('menu');
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]">
      <GameCanvas
        controller={controller}
        timeOfDay={timeOfDay}
        onPerfSample={(fps, drawCalls, triangles) =>
          setPerf({ fps, drawCalls, triangles })
        }
      />

      {/* Retro Motorsport HUD Overlay */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 md:p-5">
        <div className="flex items-start justify-between gap-4">
          <PositionLap />
          <CheckpointArrow />
          <div className="flex flex-col items-end gap-2">
            <RaceTimer />
            {raceMode === 'multiplayer' && <ConnectionBadge compact />}
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Minimap track={controller.track} />
            <NearbyPlayers />
          </div>

          <div className="flex flex-col items-end gap-2.5">
            <NitroMeter />
            <Speedometer />
          </div>
        </div>
      </div>

      <Countdown />
      <DevOverlay fps={perf.fps} drawCalls={perf.drawCalls} triangles={perf.triangles} />
      <PhysicsDebugOverlay handlingMode={handlingMode} />

      {paused && (
        <PauseMenu
          onResume={() => setPaused(false)}
          onReset={() => {
            controller.requestReset();
            setPaused(false);
          }}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
