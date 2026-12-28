import { useState } from 'react';
import { TIME_OF_DAY_OPTIONS, type TimeOfDay } from '@turbo-rush/shared';
import type { PhotoModeConfig } from '../game/cameras/CameraRig';
import { Button } from './Button';

export function PhotoModeOverlay({
  config,
  allowTimeOverride,
  onChange,
  onExit,
}: {
  config: PhotoModeConfig;
  allowTimeOverride: boolean;
  onChange: (next: PhotoModeConfig) => void;
  onExit: () => void;
}) {
  const [captureMsg, setCaptureMsg] = useState<string | null>(null);

  const captureScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
      setCaptureMsg('No WebGL canvas found.');
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `turbo-rush-photo-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setCaptureMsg('Saved PNG screenshot!');
      window.setTimeout(() => setCaptureMsg(null), 2400);
    } catch {
      setCaptureMsg('Unable to export screenshot.');
    }
  };

  if (config.hideHud) {
    return (
      <div className="pointer-events-auto fixed bottom-4 right-4 z-40 flex gap-2">
        <Button size="sm" variant="secondary" onClick={captureScreenshot} data-testid="photo-capture-btn">
          Capture PNG
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange({ ...config, hideHud: false })}
        >
          Show Controls
        </Button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4"
      data-testid="photo-mode-overlay"
    >
      {/* Top photo studio header */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E9AA54]/45 bg-[#15171B]/90 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="font-display rounded-sm bg-[#D92C32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#F4F0E8]">
            PHOTO MODE
          </span>
          <span className="text-xs text-[#F4F0E8]/75">
            Adjust lens, framing &amp; exposure — capture directly from WebGL2
          </span>
        </div>
        <div className="flex items-center gap-2">
          {captureMsg && (
            <span className="text-xs font-semibold text-emerald-300" data-testid="photo-capture-msg">
              {captureMsg}
            </span>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onChange({ ...config, hideHud: true })}
          >
            Hide UI
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={captureScreenshot}
            data-testid="photo-capture-btn"
          >
            Capture PNG
          </Button>
          <Button size="sm" variant="secondary" onClick={onExit} data-testid="photo-exit-btn">
            Exit Photo Mode
          </Button>
        </div>
      </div>

      {/* Bottom studio controls panel */}
      <div className="pointer-events-auto mx-auto grid w-full max-w-4xl gap-3 rounded-sm border border-[#F4F0E8]/18 bg-[#15171B]/92 p-3.5 text-xs md:grid-cols-3">
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-2">
            <span>Orbit Angle ({Math.round(config.yawOffsetDeg)}°)</span>
            <input
              type="range"
              min={-180}
              max={180}
              step={2}
              value={config.yawOffsetDeg}
              onChange={(e) => onChange({ ...config, yawOffsetDeg: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Tilt Pitch ({Math.round(config.pitchDeg)}°)</span>
            <input
              type="range"
              min={-10}
              max={50}
              step={1}
              value={config.pitchDeg}
              onChange={(e) => onChange({ ...config, pitchDeg: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Distance ({config.distance.toFixed(1)}m)</span>
            <input
              type="range"
              min={3.5}
              max={20}
              step={0.3}
              value={config.distance}
              onChange={(e) => onChange({ ...config, distance: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between gap-2">
            <span>Height ({config.heightOffset.toFixed(1)}m)</span>
            <input
              type="range"
              min={0.3}
              max={6.5}
              step={0.15}
              value={config.heightOffset}
              onChange={(e) => onChange({ ...config, heightOffset: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Lens FOV ({Math.round(config.fov)}°)</span>
            <input
              type="range"
              min={28}
              max={92}
              step={1}
              value={config.fov}
              onChange={(e) => onChange({ ...config, fov: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Exposure ({config.exposure.toFixed(2)})</span>
            <input
              type="range"
              min={0.6}
              max={1.75}
              step={0.05}
              value={config.exposure}
              onChange={(e) => onChange({ ...config, exposure: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between">
            <span>Weather &amp; Speed VFX</span>
            <input
              type="checkbox"
              checked={config.showVfx}
              onChange={(e) => onChange({ ...config, showVfx: e.target.checked })}
            />
          </label>
          {allowTimeOverride ? (
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#E9AA54]">
                Solo Lighting Override
              </div>
              <div className="grid grid-cols-3 gap-1">
                {TIME_OF_DAY_OPTIONS.map((tod: TimeOfDay) => (
                  <button
                    key={tod}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        timeOfDayOverride: config.timeOfDayOverride === tod ? null : tod,
                      })
                    }
                    className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase ${
                      config.timeOfDayOverride === tod
                        ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                        : 'border-[#F4F0E8]/20 bg-[#0F1115] text-[#F4F0E8]/80'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-[#F4F0E8]/55">
              Lighting locked to synchronized race session.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
