import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTimeMs } from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { PhotoModeOverlay } from '../components/PhotoModeOverlay';
import {
  DEFAULT_PHOTO_MODE_CONFIG,
  type PhotoModeConfig,
} from '../game/cameras/CameraRig';
import { GameCanvas } from '../game/rendering/GameCanvas';
import { ReplayGameController } from '../game/replay/ReplayGameController';
import type { ReplayCameraMode } from '../game/replay/replayTypes';
import { soundEngine } from '../game/systems/audio';
import { useGlobalEscape } from '../game/systems/useGlobalEscape';
import { useAppStore } from '../stores/useAppStore';

const REPLAY_CAMERAS: { id: ReplayCameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'low-rear', label: 'Low Rear' },
  { id: 'side-track', label: 'Side Track' },
  { id: 'roadside', label: 'Roadside' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'broadcast', label: 'Broadcast' },
];

const SPEEDS = [0.25, 0.5, 1, 2] as const;

export function ReplayPage() {
  const replay = useAppStore((s) => s.lastReplay);
  const raceResults = useAppStore((s) => s.raceResults);
  const setScreen = useAppStore((s) => s.setScreen);

  const controller = useMemo(
    () => (replay ? new ReplayGameController(replay) : null),
    [replay],
  );

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [timeMs, setTimeMs] = useState(0);
  const [focusedCarId, setFocusedCarId] = useState<string>(controller?.focusedCarId ?? '');
  const [cameraMode, setCameraMode] = useState<ReplayCameraMode>('side-track');
  const [photoConfig, setPhotoConfig] = useState<PhotoModeConfig>(DEFAULT_PHOTO_MODE_CONFIG);
  const [hudSpeedKmh, setHudSpeedKmh] = useState(0);
  const [hudGear, setHudGear] = useState(1);
  const photoActiveRef = useRef(false);
  photoActiveRef.current = photoConfig.active;

  const handleReplayEscape = useCallback(() => {
    if (photoActiveRef.current) {
      setPhotoConfig((prev) => ({ ...prev, active: false }));
      return;
    }
    setScreen(raceResults ? 'results' : 'menu');
  }, [raceResults, setScreen]);

  useGlobalEscape(handleReplayEscape, true);

  useEffect(() => {
    if (!controller) return;
    controller.start();
    const firstCar = controller.getRenderCars()[0];
    const otherIds = controller
      .getRenderCars()
      .slice(1)
      .map((c) => c.vehicleId);
    if (firstCar) {
      soundEngine.startRaceAudio(firstCar.vehicleId, otherIds, false);
    }
    const t = window.setInterval(() => {
      setTimeMs(controller.currentTimeMs);
      setPlaying(controller.playing);
      const hud = controller.getHudState(controller.focusedCarId);
      setHudSpeedKmh(hud.speedKmh ?? 0);
      setHudGear(hud.gear ?? 1);
    }, 80);
    return () => {
      window.clearInterval(t);
      controller.dispose();
      soundEngine.stopRaceAudio();
    };
  }, [controller]);

  if (!replay || !controller) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#15171B] p-6">
        <p className="font-display text-lg uppercase text-[#E9AA54]">No Replay Recorded Yet</p>
        <Button variant="primary" onClick={() => setScreen('menu')}>
          Back to Menu
        </Button>
      </div>
    );
  }

  const togglePlay = () => {
    const next = !controller.playing;
    controller.setPaused(!next);
    setPlaying(next);
  };

  const handleSpeed = (s: number) => {
    controller.playbackSpeed = s;
    setSpeed(s);
  };

  const handleSeek = (val: number) => {
    controller.seek(val);
    setTimeMs(val);
  };

  const handleFocusCar = (id: string) => {
    controller.setFocusedCarId(id);
    setFocusedCarId(id);
  };

  const togglePhoto = () => {
    setPhotoConfig((prev) => {
      if (prev.active) return { ...prev, active: false };
      controller.setPaused(true);
      setPlaying(false);
      return { ...DEFAULT_PHOTO_MODE_CONFIG, active: true };
    });
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#15171B]" data-testid="replay-page">
      <GameCanvas
        controller={controller}
        timeOfDay={replay.timeOfDay}
        weather={replay.weather}
        followCarId={focusedCarId}
        cinematicCamera={cameraMode}
        photoConfig={photoConfig}
      />

      {!photoConfig.active && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 md:p-5">
          {/* Top Replay Header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="touge-panel touge-accent-bar rounded-sm px-4 py-2">
              <div className="font-display text-[10px] font-bold uppercase tracking-[0.28em] text-[#D92C32]">
                CINEMATIC REPLAY THEATER
              </div>
              <div className="font-display text-lg font-black italic text-[#F4F0E8]">
                {controller.track.name} ·{' '}
                <span className="capitalize text-[#E9AA54]">
                  {replay.weather.replace('-', ' ')}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="touge-panel rounded-sm px-3 py-1.5 font-mono text-xs text-[#F4F0E8]">
                {hudSpeedKmh} KM/H · G{hudGear === 0 ? 'R' : hudGear}
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={togglePhoto}
                data-testid="replay-photo-btn"
              >
                Photo Mode
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setScreen(raceResults ? 'results' : 'menu')}
                data-testid="replay-exit-btn"
              >
                Exit Replay
              </Button>
            </div>
          </div>

          {/* Bottom Timeline, Vehicle & 7-Camera Studio Bar */}
          <div className="pointer-events-auto mx-auto w-full max-w-5xl space-y-2.5 rounded-sm border border-[#F4F0E8]/20 bg-[#15171B]/92 p-3.5 text-xs">
            {/* Timeline Scrubber */}
            <div className="flex items-center gap-3">
              <span className="font-mono w-16 text-[#E9AA54]" data-testid="replay-time">
                {formatTimeMs(timeMs)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(100, replay.durationMs)}
                step={50}
                value={timeMs}
                onChange={(e) => handleSeek(Number(e.target.value))}
                data-testid="replay-scrubber"
                className="flex-1 accent-[#D92C32]"
              />
              <span className="font-mono w-16 text-right text-[#F4F0E8]/65">
                {formatTimeMs(replay.durationMs)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Transport & Speed Controls */}
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={togglePlay}
                  data-testid="replay-play-pause"
                >
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    controller.restart();
                    setPlaying(true);
                    setTimeMs(0);
                  }}
                >
                  Restart
                </Button>
                <div className="ml-1 flex gap-1">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      data-testid={`replay-speed-${sp}`}
                      onClick={() => handleSpeed(sp)}
                      className={`font-mono cursor-pointer rounded-sm border px-2 py-1 text-[10px] font-bold ${
                        speed === sp
                          ? 'border-[#E9AA54] bg-[#E9AA54] text-[#15171B]'
                          : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/75'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Car Selector */}
              <div className="flex flex-wrap items-center gap-1">
                {replay.cars.map((car) => (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => handleFocusCar(car.id)}
                    className={`cursor-pointer rounded-sm border px-2 py-1 text-[11px] font-semibold ${
                      focusedCarId === car.id
                        ? 'border-[#E9AA54] bg-[#E9AA54]/20 text-[#E9AA54]'
                        : 'border-[#F4F0E8]/18 bg-[#0F1115] text-[#F4F0E8]/75'
                    }`}
                  >
                    {car.nickname}
                  </button>
                ))}
              </div>
            </div>

            {/* 7 Cinematic Cameras */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F4F0E8]/10 pt-2">
              <span className="mr-1 font-display text-[10px] uppercase tracking-wider text-[#E9AA54]">
                Camera:
              </span>
              {REPLAY_CAMERAS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  data-testid={`replay-cam-${cam.id}`}
                  onClick={() => setCameraMode(cam.id)}
                  className={`font-display cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] uppercase ${
                    cameraMode === cam.id
                      ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80 hover:border-[#E9AA54]/60'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {photoConfig.active && (
        <PhotoModeOverlay
          config={photoConfig}
          allowTimeOverride
          onChange={setPhotoConfig}
          onExit={togglePhoto}
        />
      )}
    </div>
  );
}
