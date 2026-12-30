import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isTimeOfDay,
  isTrackId,
  isWeatherType,
  type TimeOfDay,
  type TrackId,
  type WeatherType,
} from '@turbo-rush/shared';
import {
  preloadVehicleAssets,
  type VehicleLoadProgress,
} from '../game/assets/vehicleAssets';
import { Button } from '../components/Button';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PhotoModeOverlay } from '../components/PhotoModeOverlay';
import { QuickChat } from '../components/QuickChat';
import { CheckpointArrow } from '../components/hud/CheckpointArrow';
import { Countdown } from '../components/hud/Countdown';
import { DevOverlay } from '../components/hud/DevOverlay';
import { Minimap } from '../components/hud/Minimap';
import { NearbyPlayers } from '../components/hud/NearbyPlayers';
import { NitroMeter } from '../components/hud/NitroMeter';
import { PauseMenu } from '../components/hud/PauseMenu';
import { PhysicsDebugOverlay } from '../components/hud/PhysicsDebugOverlay';
import { PositionLap } from '../components/hud/PositionLap';
import { RaceTimer } from '../components/hud/RaceTimer';
import { Speedometer } from '../components/hud/Speedometer';
import {
  DEFAULT_PHOTO_MODE_CONFIG,
  type PhotoModeConfig,
} from '../game/cameras/CameraRig';
import type { ClockSync } from '../game/networking/clockSync';
import { NetGameController } from '../game/networking/NetGameController';
import { getSocket } from '../game/networking/socket';
import { GameCanvas } from '../game/rendering/GameCanvas';
import type { ReplayCameraMode } from '../game/replay/replayTypes';
import { soundEngine } from '../game/systems/audio';
import type { GameController } from '../game/systems/GameController';
import { KeyboardInput, isTestHooksEnabled } from '../game/systems/input';
import { LocalGameController } from '../game/systems/LocalGameController';
import { useGlobalEscape } from '../game/systems/useGlobalEscape';
import { useAppStore } from '../stores/useAppStore';
import { useRaceStore } from '../stores/useRaceStore';
import { useSettingsStore, type CameraMode } from '../stores/useSettingsStore';

const SPECTATOR_CAMERAS: { id: ReplayCameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'low-rear', label: 'Low Rear' },
  { id: 'side-track', label: 'Side' },
  { id: 'roadside', label: 'Roadside' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'broadcast', label: 'Broadcast' },
];

declare global {
  interface Window {
    __TURBO_RUSH__?: {
      phase: string;
      weather: WeatherType;
      isSpectating: boolean;
      paused: boolean;
      inputSuppressed: boolean;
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
        slipstream: number;
        inGutter: boolean;
        steerInput: number;
      } | null;
      remotes: { id: string; x: number; y: number; z: number }[];
      results: unknown;
      cameraSamples?: { dt: number; speed: number; dist: number; fov: number; camY: number }[];
      perf?: { fps: number; drawCalls: number; triangles: number };
      openPhotoMode?: () => void;
      setCamera?: (mode: CameraMode) => void;
      setPreset?: (preset: 'low' | 'medium' | 'high' | 'ultra') => void;
      saveReplayNow?: () => void;
    };
  }
}

export function RacePage({ clockSync }: { clockSync: ClockSync }) {
  const raceMode = useAppStore((s) => s.raceMode);
  const activeTrackId = useAppStore((s) => s.activeTrackId);
  const activeTimeOfDay = useAppStore((s) => s.activeTimeOfDay);
  const activeWeather = useAppStore((s) => s.activeWeather);
  const activeHandlingMode = useAppStore((s) => s.activeHandlingMode);
  const activeCollisionMode = useAppStore((s) => s.activeCollisionMode);
  const activeLaps = useAppStore((s) => s.activeLaps);
  const soloTrackId = useAppStore((s) => s.soloTrackId);
  const soloLaps = useAppStore((s) => s.soloLaps);
  const soloBotCount = useAppStore((s) => s.soloBotCount);
  const nickname = useAppStore((s) => s.nickname);
  const vehicleId = useAppStore((s) => s.vehicleId);
  const color = useAppStore((s) => s.color);
  const vinyl = useAppStore((s) => s.vinyl);
  const wheelStyle = useAppStore((s) => s.wheelStyle);
  const spoilerStyle = useAppStore((s) => s.spoilerStyle);
  const headlightTint = useAppStore((s) => s.headlightTint);
  const room = useAppStore((s) => s.room);
  const playerId = useAppStore((s) => s.playerId);
  const playerRole = useAppStore((s) => s.playerRole);
  const systemNotice = useAppStore((s) => s.systemNotice);
  const setScreen = useAppStore((s) => s.setScreen);
  const setRaceResults = useAppStore((s) => s.setRaceResults);
  const setLastReplay = useAppStore((s) => s.setLastReplay);

  const soloTimeOfDay = useSettingsStore((s) => s.timeOfDay);
  const soloWeather = useSettingsStore((s) => s.weather);
  const soloHandlingMode = useSettingsStore((s) => s.handlingMode);
  const paused = useRaceStore((s) => s.paused);
  const finished = useRaceStore((s) => s.finished);
  const phaseLabel = useRaceStore((s) => s.phaseLabel);
  const setPaused = useRaceStore((s) => s.setPaused);
  const resetHud = useRaceStore((s) => s.resetHud);
  const updateHud = useRaceStore((s) => s.updateHud);

  const isSpectating = raceMode === 'multiplayer' && playerRole === 'spectator';

  const queryParams = useMemo(() => {
    if (!isTestHooksEnabled()) return null;
    try {
      return new URLSearchParams(window.location.search);
    } catch {
      return null;
    }
  }, []);

  const queryWeatherRaw = queryParams?.get('weather') ?? null;
  const queryTimeRaw = queryParams?.get('timeOfDay') ?? null;
  const effectiveWeather: WeatherType =
    raceMode === 'multiplayer'
      ? activeWeather
      : isWeatherType(queryWeatherRaw)
        ? queryWeatherRaw
        : soloWeather;
  const timeOfDay: TimeOfDay =
    raceMode === 'multiplayer'
      ? activeTimeOfDay
      : isTimeOfDay(queryTimeRaw)
        ? queryTimeRaw
        : soloTimeOfDay;
  const handlingMode = raceMode === 'multiplayer' ? activeHandlingMode : soloHandlingMode;

  const [perf, setPerf] = useState({ fps: 0, drawCalls: 0, triangles: 0 });
  const perfRef = useRef(perf);
  perfRef.current = perf;
  const [assetProgress, setAssetProgress] = useState<VehicleLoadProgress | null>(null);
  const [photoConfig, setPhotoConfig] = useState<PhotoModeConfig>(DEFAULT_PHOTO_MODE_CONFIG);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const [spectatorTargetId, setSpectatorTargetId] = useState<string | null>(null);
  const [spectatorCamera, setSpectatorCamera] = useState<ReplayCameraMode>('broadcast');
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);

  const controllerRef = useRef<GameController | null>(null);
  const inputRef = useRef<KeyboardInput | null>(null);
  const spectatorTargetRef = useRef<string | null>(null);
  spectatorTargetRef.current = spectatorTargetId;
  const photoActiveRef = useRef(false);
  photoActiveRef.current = photoConfig.active;

  const canUsePhotoMode = raceMode === 'solo' || isSpectating || finished;
  const canUsePhotoModeRef = useRef(canUsePhotoMode);
  canUsePhotoModeRef.current = canUsePhotoMode;

  const focusGameCanvas = useCallback(() => {
    window.requestAnimationFrame(() => {
      const canvas = document.querySelector('canvas');
      if (canvas instanceof HTMLElement) {
        canvas.focus({ preventScroll: true });
      }
    });
  }, []);

  const setMenuOpen = useCallback(
    (open: boolean) => {
      setPaused(open);
      inputRef.current?.setSuppressed(open);
      if (open) {
        setQuickChatOpen(false);
      } else {
        focusGameCanvas();
      }
      // Pause simulation strictly in Solo mode; never pause authoritative multiplayer races
      if (raceMode === 'solo') {
        controllerRef.current?.setPaused?.(open);
      }
    },
    [focusGameCanvas, raceMode, setPaused],
  );

  const exitPhotoMode = useCallback(() => {
    setPhotoConfig((prev) => (prev.active ? { ...prev, active: false } : prev));
    if (raceMode === 'solo') {
      controllerRef.current?.setPaused?.(false);
    }
    inputRef.current?.setSuppressed(false);
    focusGameCanvas();
  }, [focusGameCanvas, raceMode]);

  const togglePhotoMode = useCallback(() => {
    if (photoActiveRef.current) {
      exitPhotoMode();
      return;
    }
    if (!canUsePhotoModeRef.current) {
      setPhotoNotice('Photo Mode is available in Solo, Spectator, Replay, or after finishing.');
      window.setTimeout(() => setPhotoNotice(null), 2600);
      return;
    }
    setPaused(false);
    setQuickChatOpen(false);
    inputRef.current?.setSuppressed(true);
    if (raceMode === 'solo') {
      controllerRef.current?.setPaused?.(true);
    }
    setPhotoConfig({ ...DEFAULT_PHOTO_MODE_CONFIG, active: true });
  }, [exitPhotoMode, raceMode, setPaused]);

  // Dedicated global UI Escape handler decoupled from vehicle controls, canvas focus, and StrictMode updaters
  const handleGlobalEscape = useCallback(() => {
    if (photoActiveRef.current) {
      exitPhotoMode();
      return;
    }
    const currentlyPaused = useRaceStore.getState().paused;
    setMenuOpen(!currentlyPaused);
  }, [exitPhotoMode, setMenuOpen]);

  useGlobalEscape(handleGlobalEscape, true);

  // Vehicle movement & gameplay shortcuts (separate from global UI Escape)
  const input = useMemo(
    () =>
      new KeyboardInput({
        onReset: () => controllerRef.current?.requestReset(),
        onCameraCycle: () => {
          if (isSpectating) {
            setSpectatorCamera((cur) => {
              const idx = SPECTATOR_CAMERAS.findIndex((c) => c.id === cur);
              return SPECTATOR_CAMERAS[(idx + 1) % SPECTATOR_CAMERAS.length].id;
            });
          } else {
            useSettingsStore.getState().cycleCameraMode();
          }
        },
        onPhotoModeToggle: () => togglePhotoMode(),
        onQuickChatToggle: () => {
          if (raceMode === 'multiplayer') setQuickChatOpen((v) => !v);
        },
        onDevToggle: () => useSettingsStore.getState().toggleDevOverlay(),
        onPhysicsDebugToggle: () => useSettingsStore.getState().togglePhysicsDebug(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSpectating, raceMode],
  );
  inputRef.current = input;

  const controller = useMemo<GameController>(() => {
    if (raceMode === 'multiplayer' && room && playerId) {
      return new NetGameController({
        socket: getSocket(),
        clockSync,
        room,
        localPlayerId: playerId,
        isSpectating,
        trackId: activeTrackId,
        timeOfDay: activeTimeOfDay,
        weather: activeWeather,
        collisionMode: activeCollisionMode,
        handlingMode: activeHandlingMode,
        laps: activeLaps,
        initialStarted: room.phase === 'racing' || room.phase === 'finishing',
        input,
        onCountdownBeep: (label) => soundEngine.playCountdown(label),
        onEvent: (ev) => {
          if (isSpectating || ev.playerId !== playerId) return;
          if (ev.type === 'checkpoint') soundEngine.playCheckpoint();
          if (ev.type === 'lap') soundEngine.playLap();
          if (ev.type === 'boost') soundEngine.playBoost();
        },
        onResults: (results) => {
          const rep = controllerRef.current?.getReplay?.();
          if (rep && rep.frames.length > 0) setLastReplay(rep);
          setPaused(false);
          setRaceResults(results);
          setScreen('results');
        },
      });
    }

    const queryTrackRaw = queryParams?.get('track') ?? null;
    const chosenSoloTrack: TrackId = isTrackId(queryTrackRaw) ? queryTrackRaw : soloTrackId;

    return new LocalGameController({
      trackId: chosenSoloTrack,
      timeOfDay: soloTimeOfDay,
      weather: effectiveWeather,
      collisionMode: 'full',
      handlingMode: soloHandlingMode,
      laps: soloLaps,
      playerNickname: nickname || 'Driver',
      playerVehicleId: vehicleId,
      playerColor: color,
      playerVinyl: vinyl,
      playerWheelStyle: wheelStyle,
      playerSpoilerStyle: spoilerStyle,
      playerHeadlightTint: headlightTint,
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
        const rep = controllerRef.current?.getReplay?.();
        if (rep && rep.frames.length > 0) setLastReplay(rep);
        setPaused(false);
        setRaceResults(results);
        setScreen('results');
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const queryCam = queryParams?.get('camera') as CameraMode | null;
    if (queryCam && ['chase', 'cockpit', 'hood', 'cinematic'].includes(queryCam)) {
      useSettingsStore.getState().setCameraMode(queryCam);
    }
    const queryPreset = queryParams?.get('preset');
    if (queryPreset && ['low', 'medium', 'high', 'ultra'].includes(queryPreset)) {
      useSettingsStore
        .getState()
        .applyPreset(queryPreset as 'low' | 'medium' | 'high' | 'ultra');
    }

    // Preload sculpted vehicle GLB models cleanly with live progress tracking
    const vehicleIds = controller.getRenderCars().map((c) => c.vehicleId);
    let mounted = true;
    void preloadVehicleAssets(vehicleIds, false, (progress) => {
      if (mounted) setAssetProgress(progress.ratio < 1 ? progress : null);
    });

    controllerRef.current = controller;
    resetHud();
    input.setSuppressed(false);
    input.attach();
    controller.start();
    const initialCar = controller.getLocalRenderCar();
    soundEngine.startEngine(initialCar?.vehicleId ?? vehicleId);

    const hudInterval = window.setInterval(() => {
      const targetId = isSpectating ? spectatorTargetRef.current ?? undefined : undefined;
      const hud = controller.getHudState(targetId);
      updateHud(hud);

      const cars = controller.getRenderCars();
      const followed =
        (targetId ? cars.find((c) => c.id === targetId) : undefined) ??
        controller.getLocalRenderCar();

      if (followed) {
        const soloFrozen = raceMode === 'solo' && useRaceStore.getState().paused;
        let nearestDist = 999;
        for (const other of cars) {
          if (other.id === followed.id) continue;
          const d = Math.hypot(
            other.state.x - followed.state.x,
            other.state.y - followed.state.y,
            other.state.z - followed.state.z,
          );
          if (d < nearestDist) nearestDist = d;
        }
        soundEngine.updateEngine(
          soloFrozen ? 0 : Math.hypot(followed.state.vx, followed.state.vz),
          soloFrozen ? false : followed.state.boostTimer > 0,
          soloFrozen ? 1100 : followed.state.rpm,
          followed.state.gear,
          soloFrozen ? false : followed.state.drifting,
          soloFrozen ? 0 : followed.state.driftFactor,
          soloFrozen ? false : followed.state.inGutter,
          controller.weather,
          soloFrozen ? 999 : nearestDist,
        );
      }

      if (isTestHooksEnabled()) {
        const prevSamples = window.__TURBO_RUSH__?.cameraSamples ?? [];
        window.__TURBO_RUSH__ = {
          phase: hud.phaseLabel ?? 'unknown',
          weather: controller.weather,
          isSpectating,
          paused: useRaceStore.getState().paused,
          inputSuppressed: input.isSuppressed(),
          localState: followed
            ? {
                x: followed.state.x,
                y: followed.state.y,
                z: followed.state.z,
                yaw: followed.state.yaw,
                pitch: followed.state.pitch,
                speed: Math.hypot(followed.state.vx, followed.state.vz),
                gradePct: Number((followed.state.slopeGradient * 100).toFixed(1)),
                progressPct: followed.progress.progressPct,
                drifting: followed.state.drifting,
                slipstream: followed.state.slipstream,
                inGutter: followed.state.inGutter,
                steerInput: followed.state.steerInput,
              }
            : null,
          remotes: cars
            .filter((c) => c.id !== followed?.id)
            .map((c) => ({ id: c.id, x: c.state.x, y: c.state.y, z: c.state.z })),
          results: controller.getResults(),
          cameraSamples: prevSamples,
          perf: perfRef.current,
          openPhotoMode: () => togglePhotoMode(),
          setCamera: (mode) => useSettingsStore.getState().setCameraMode(mode),
          setPreset: (preset) => useSettingsStore.getState().applyPreset(preset),
          saveReplayNow: () => {
            const rep = controller.getReplay?.();
            if (rep && rep.frames.length > 0) setLastReplay(rep);
          },
        };
      }
    }, 100);

    return () => {
      mounted = false;
      window.clearInterval(hudInterval);
      input.detach();
      const rep = controller.getReplay?.();
      if (rep && rep.frames.length > 4) {
        setLastReplay(rep);
      }
      controller.dispose();
      soundEngine.stopEngine();
      if (isTestHooksEnabled()) {
        delete window.__TURBO_RUSH__;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, input, resetHud, updateHud]);

  const handleLeave = () => {
    setMenuOpen(false);
    if (raceMode === 'multiplayer') {
      getSocket().emit('room:leave', () => undefined);
      useAppStore.getState().setRoom(null);
      useAppStore.getState().setPlayerRole('racer');
      setScreen('menu');
    } else {
      setScreen('menu');
    }
  };

  const renderCars = controller.getRenderCars();
  const activeSpectatorCar =
    (spectatorTargetId ? renderCars.find((c) => c.id === spectatorTargetId) : undefined) ??
    renderCars[0];
  const requireLeaveConfirm = raceMode === 'multiplayer' && !isSpectating && !finished;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]">
      <GameCanvas
        controller={controller}
        timeOfDay={timeOfDay}
        weather={effectiveWeather}
        followCarId={isSpectating ? activeSpectatorCar?.id ?? null : null}
        cinematicCamera={isSpectating ? spectatorCamera : null}
        photoConfig={photoConfig}
        onPerfSample={(fps, drawCalls, triangles) =>
          setPerf({ fps, drawCalls, triangles })
        }
      />

      {/* Standard Racing HUD (hidden during Photo Mode) */}
      {!photoConfig.active && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-5">
          <div className="flex items-start justify-between gap-4">
            <PositionLap weather={effectiveWeather} />
            {isSpectating ? (
              <div
                className="pointer-events-auto z-30 flex max-w-3xl flex-wrap items-center justify-center gap-1.5 rounded-sm border border-sky-400/50 bg-[#15171B]/95 px-3 py-1.5 text-xs shadow-lg"
                data-testid="spectator-hud"
              >
                <span className="font-display rounded-sm bg-sky-500 px-2 py-0.5 text-[10px] font-bold uppercase text-[#0F1115]">
                  SPECTATOR
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {renderCars.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`spectate-car-${c.id}`}
                      onClick={() => setSpectatorTargetId(c.id)}
                      className={`cursor-pointer rounded-sm border px-2 py-0.5 text-[11px] font-semibold ${
                        activeSpectatorCar?.id === c.id
                          ? 'border-[#E9AA54] bg-[#E9AA54] text-[#15171B]'
                          : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                      }`}
                    >
                      P{c.place} {c.nickname}
                    </button>
                  ))}
                </div>
                <span className="text-[#F4F0E8]/30">|</span>
                <div className="flex flex-wrap items-center gap-1">
                  {SPECTATOR_CAMERAS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      data-testid={`spectate-cam-${cam.id}`}
                      onClick={() => setSpectatorCamera(cam.id)}
                      className={`font-display cursor-pointer rounded-sm border px-1.5 py-0.5 text-[10px] uppercase ${
                        spectatorCamera === cam.id
                          ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                          : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/75'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="secondary" onClick={togglePhotoMode}>
                  Photo
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={handleLeave}
                  data-testid="spectator-exit-btn"
                >
                  Exit
                </Button>
              </div>
            ) : (
              <CheckpointArrow />
            )}
            <div className="flex flex-col items-end gap-2">
              <RaceTimer />
              <div className="pointer-events-auto flex items-center gap-2">
                {raceMode === 'multiplayer' && <ConnectionBadge compact />}
                <button
                  type="button"
                  onClick={() => setMenuOpen(!paused)}
                  data-testid="hud-settings-btn"
                  aria-label="Open Settings Menu"
                  className="font-display cursor-pointer rounded-sm border border-[#F4F0E8]/25 bg-[#15171B]/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F4F0E8] transition hover:border-[#E9AA54] hover:text-[#E9AA54]"
                >
                  Settings [Esc]
                </button>
              </div>
            </div>
          </div>

          {systemNotice && (
            <div className="mx-auto rounded-sm border border-[#E9AA54]/55 bg-[#15171B]/90 px-4 py-1.5 text-xs font-semibold text-[#E9AA54]">
              {systemNotice}
            </div>
          )}

          {photoNotice && (
            <div className="mx-auto rounded-sm border border-[#D92C32]/60 bg-[#15171B]/90 px-4 py-1.5 text-xs text-[#FCA5A5]">
              {photoNotice}
            </div>
          )}

          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              {raceMode === 'multiplayer' && (
                <QuickChat
                  compact
                  open={quickChatOpen}
                  onClose={() => setQuickChatOpen(false)}
                />
              )}
              <Minimap track={controller.track} />
              <NearbyPlayers />
            </div>

            <div className="flex flex-col items-end gap-2.5">
              {!isSpectating && <NitroMeter />}
              <Speedometer />
            </div>
          </div>
        </div>
      )}

      {photoConfig.active && (
        <PhotoModeOverlay
          config={photoConfig}
          allowTimeOverride={raceMode === 'solo'}
          onChange={setPhotoConfig}
          onExit={exitPhotoMode}
        />
      )}

      {assetProgress && assetProgress.ratio < 1 && (
        <div
          data-testid="asset-loading-banner"
          className="pointer-events-none fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-sm border border-[#E9AA54]/50 bg-[#15171B]/95 px-4 py-2 text-xs text-[#F4F0E8] shadow-lg"
        >
          <span className="font-display uppercase tracking-wider text-[#E9AA54]">
            Loading 3D Vehicles
          </span>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#F4F0E8]/15">
            <div
              className="h-full bg-[#E9AA54] transition-all"
              style={{ width: `${Math.round(assetProgress.ratio * 100)}%` }}
            />
          </div>
          <span className="font-mono text-[11px]">
            {assetProgress.loaded}/{assetProgress.total}
          </span>
        </div>
      )}

      {!photoConfig.active && !paused && <Countdown />}
      {!photoConfig.active && (
        <DevOverlay fps={perf.fps} drawCalls={perf.drawCalls} triangles={perf.triangles} />
      )}
      {!photoConfig.active && (
        <PhysicsDebugOverlay handlingMode={handlingMode} weather={effectiveWeather} />
      )}

      {paused && !photoConfig.active && (
        <PauseMenu
          raceMode={raceMode}
          isSpectating={isSpectating}
          requireLeaveConfirm={requireLeaveConfirm}
          phaseLabel={phaseLabel}
          onResume={() => setMenuOpen(false)}
          onReset={
            isSpectating
              ? undefined
              : () => {
                  controller.requestReset();
                  setMenuOpen(false);
                }
          }
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
