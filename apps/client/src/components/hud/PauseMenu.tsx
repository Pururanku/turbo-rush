import { useState } from 'react';
import { HANDLING_MODES, type HandlingMode } from '@turbo-rush/shared';
import { Button } from '../Button';
import { ControlsTable } from '../ControlsTable';
import { Panel } from '../Panel';
import {
  useSettingsStore,
  type CameraMode,
  type GraphicsPreset,
  type RenderStyle,
} from '../../stores/useSettingsStore';

export type PauseSettingsTab = 'graphics' | 'audio' | 'controls' | 'camera';

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
  { id: 'cinematic', label: 'Cinematic' },
];

export interface PauseMenuProps {
  raceMode: 'solo' | 'multiplayer';
  isSpectating: boolean;
  requireLeaveConfirm: boolean;
  phaseLabel: string;
  onResume: () => void;
  onReset?: () => void;
  onLeave: () => void;
}

export function PauseMenu({
  raceMode,
  isSpectating,
  requireLeaveConfirm,
  phaseLabel,
  onResume,
  onReset,
  onLeave,
}: PauseMenuProps) {
  const s = useSettingsStore();
  const [activeTab, setActiveTab] = useState<PauseSettingsTab>('graphics');
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  const modeBadge =
    raceMode === 'solo'
      ? 'SOLO PAUSED'
      : isSpectating
        ? 'SPECTATOR · LIVE RACE'
        : 'MULTIPLAYER · LIVE RACE (INPUTS NEUTRAL)';

  const handleLeaveClick = () => {
    if (requireLeaveConfirm && !confirmingLeave) {
      setConfirmingLeave(true);
      return;
    }
    onLeave();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="In-Game Pause and Settings Menu"
      data-testid="pause-menu"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0D1016]/80 p-4 backdrop-blur-sm"
    >
      <Panel className="touge-accent-bar flex max-h-[90vh] w-full max-w-2xl flex-col space-y-4 overflow-hidden p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F4F0E8]/14 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`font-display rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${
                  raceMode === 'solo'
                    ? 'bg-[#E9AA54] text-[#15171B]'
                    : 'bg-[#17243B] text-sky-300 border border-sky-400/40'
                }`}
                data-testid="pause-mode-badge"
              >
                {modeBadge}
              </span>
              <span className="font-mono text-[10px] uppercase text-[#F4F0E8]/55">
                {phaseLabel}
              </span>
            </div>
            <h2 className="font-display mt-1 text-2xl font-black italic text-[#F4F0E8]">
              {raceMode === 'solo' ? 'PAUSED' : 'RACE MENU'}{' '}
              <span className="text-[#D92C32]">/ SETTINGS</span>
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onResume}
            aria-label="Close settings and resume"
          >
            Esc · Close
          </Button>
        </div>

        {/* Navigation Tabs: Graphics, Audio, Controls, Camera */}
        <div role="tablist" aria-label="Settings Categories" className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['graphics', 'Graphics Settings'],
              ['audio', 'Audio Settings'],
              ['controls', 'Control Settings'],
              ['camera', 'Camera Settings'],
            ] as const
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={activeTab === tabId}
              data-testid={`pause-tab-${tabId}`}
              onClick={() => setActiveTab(tabId)}
              className={`font-display cursor-pointer rounded-sm border px-2 py-2 text-[11px] font-bold uppercase tracking-wide transition ${
                activeTab === tabId
                  ? 'border-[#D92C32] bg-[#D92C32] text-[#F4F0E8]'
                  : 'border-[#F4F0E8]/18 bg-[#0F1115] text-[#F4F0E8]/75 hover:border-[#E9AA54]/55'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Active Tab Content */}
        <div className="min-h-[240px] flex-1 overflow-y-auto rounded-sm border border-[#F4F0E8]/12 bg-[#0E1117]/85 p-4 text-xs">
          {activeTab === 'graphics' && (
            <div className="space-y-4" data-testid="pause-panel-graphics">
              <div className="space-y-2">
                <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                  Render Style
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['semi-realistic', 'Semi-Realistic PBR'],
                      ['classic-anime', 'Classic Anime'],
                    ] as [RenderStyle, string][]
                  ).map(([styleId, label]) => (
                    <button
                      key={styleId}
                      type="button"
                      onClick={() => s.setRenderStyle(styleId)}
                      className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase transition ${
                        s.renderStyle === styleId
                          ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                          : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                  Graphics Preset
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      data-testid={`pause-preset-${p}`}
                      onClick={() => s.applyPreset(p)}
                      className={`font-display cursor-pointer rounded-sm border py-1.5 text-[11px] uppercase transition ${
                        s.graphicsPreset === p
                          ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                          : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Anime Toon Outlines</span>
                  <input
                    type="checkbox"
                    checked={s.toonOutlines}
                    onChange={(e) => s.updateSettings({ toonOutlines: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Dynamic Shadows</span>
                  <input
                    type="checkbox"
                    checked={s.shadowsEnabled}
                    onChange={(e) => s.updateSettings({ shadowsEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Atmospheric Mountain Fog</span>
                  <input
                    type="checkbox"
                    checked={s.fogEnabled}
                    onChange={(e) => s.updateSettings({ fogEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>High-Quality Headlights</span>
                  <input
                    type="checkbox"
                    checked={s.headlightQuality === 'high'}
                    onChange={(e) =>
                      s.updateSettings({ headlightQuality: e.target.checked ? 'high' : 'low' })
                    }
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Drift Smoke &amp; Skid Marks</span>
                  <input
                    type="checkbox"
                    checked={s.particlesEnabled}
                    onChange={(e) => s.updateSettings({ particlesEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Bloom &amp; Anime Speed Lines</span>
                  <input
                    type="checkbox"
                    checked={s.postProcessingEnabled && s.speedLinesEnabled}
                    onChange={(e) =>
                      s.updateSettings({
                        postProcessingEnabled: e.target.checked,
                        speedLinesEnabled: e.target.checked,
                      })
                    }
                  />
                </label>
              </div>

              <label className="flex items-center justify-between gap-3">
                <span>Forest Density ({Math.round(s.vegetationDensity * 100)}%)</span>
                <input
                  type="range"
                  min={0.5}
                  max={1.25}
                  step={0.15}
                  value={s.vegetationDensity}
                  onChange={(e) => s.updateSettings({ vegetationDensity: Number(e.target.value) })}
                />
              </label>
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-3" data-testid="pause-panel-audio">
              <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                Audio Channels &amp; Mix
              </div>
              <label className="flex items-center justify-between gap-3 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.musicEnabled}
                    onChange={(e) => s.updateSettings({ musicEnabled: e.target.checked })}
                  />
                  Eurobeat Synth Music
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.musicVolume}
                  onChange={(e) => s.updateSettings({ musicVolume: Number(e.target.value) })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.engineEnabled}
                    onChange={(e) => s.updateSettings({ engineEnabled: e.target.checked })}
                  />
                  Engine &amp; Exhaust Synth
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.engineVolume}
                  onChange={(e) => s.updateSettings({ engineVolume: Number(e.target.value) })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.sfxEnabled}
                    onChange={(e) => s.updateSettings({ sfxEnabled: e.target.checked })}
                  />
                  Tire Squeal, Gutter &amp; SFX
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.sfxVolume}
                  onChange={(e) => s.updateSettings({ sfxVolume: Number(e.target.value) })}
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.ambientEnabled}
                    onChange={(e) => s.updateSettings({ ambientEnabled: e.target.checked })}
                  />
                  Rain &amp; Wind Ambience
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.ambientVolume}
                  onChange={(e) => s.updateSettings({ ambientVolume: Number(e.target.value) })}
                />
              </label>
            </div>
          )}

          {activeTab === 'controls' && (
            <div className="space-y-3" data-testid="pause-panel-controls">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                  Keyboard Controls
                </span>
                {raceMode === 'multiplayer' && (
                  <span className="text-[11px] text-sky-300">
                    Vehicle inputs neutralized while menu is open
                  </span>
                )}
              </div>
              <ControlsTable />

              {raceMode === 'solo' && (
                <div className="space-y-1.5 border-t border-[#F4F0E8]/12 pt-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#E9AA54]">
                    Solo Handling Preset (Applies Next Run)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {HANDLING_MODES.map((hm: HandlingMode) => (
                      <button
                        key={hm}
                        type="button"
                        onClick={() => s.updateSettings({ handlingMode: hm })}
                        className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase ${
                          s.handlingMode === hm
                            ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {hm}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="space-y-3" data-testid="pause-panel-camera">
              {!isSpectating && (
                <div className="space-y-1.5">
                  <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                    Active Camera View (C)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CAMERA_MODES.map((cm) => (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => s.setCameraMode(cm.id)}
                        className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase ${
                          s.cameraMode === cm.id
                            ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                            : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                        }`}
                      >
                        {cm.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-1.5">
                  <span>Distance ({s.chaseDistance.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.8}
                    max={1.35}
                    step={0.05}
                    value={s.chaseDistance}
                    onChange={(e) => s.updateSettings({ chaseDistance: Number(e.target.value) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-1.5">
                  <span>Height ({s.chaseHeight.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.8}
                    max={1.35}
                    step={0.05}
                    value={s.chaseHeight}
                    onChange={(e) => s.updateSettings({ chaseHeight: Number(e.target.value) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-1.5">
                  <span>Stiffness ({s.chaseStiffness.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={s.chaseStiffness}
                    onChange={(e) => s.updateSettings({ chaseStiffness: Number(e.target.value) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-1.5">
                  <span>Damping ({s.chaseDamping.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={s.chaseDamping}
                    onChange={(e) => s.updateSettings({ chaseDamping: Number(e.target.value) })}
                  />
                </label>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Camera Shake</span>
                  <input
                    type="checkbox"
                    checked={s.cameraShakeEnabled}
                    onChange={(e) => s.updateSettings({ cameraShakeEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Reduced Motion</span>
                  <input
                    type="checkbox"
                    checked={s.reducedMotion}
                    onChange={(e) => s.updateSettings({ reducedMotion: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Cockpit Rearview Mirror</span>
                  <input
                    type="checkbox"
                    checked={s.mirrorsEnabled}
                    onChange={(e) => s.updateSettings({ mirrorsEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-3 py-2">
                  <span>Skip Race Intro Cinematic</span>
                  <input
                    type="checkbox"
                    checked={s.skipRaceIntro}
                    onChange={(e) => s.updateSettings({ skipRaceIntro: e.target.checked })}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Active Multiplayer Leave Confirmation Dialog */}
        {confirmingLeave && (
          <div
            role="alertdialog"
            aria-label="Confirm leaving active multiplayer race"
            data-testid="leave-confirm-dialog"
            className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D92C32]/75 bg-[#D92C32]/18 px-4 py-3 text-xs"
          >
            <div className="space-y-0.5">
              <div className="font-display font-bold uppercase text-[#FCA5A5]">
                Leave Active Multiplayer Race?
              </div>
              <div className="text-[#F4F0E8]/80">
                Leaving now disconnects you from this live room and marks your run as DNF.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmingLeave(false)}
                data-testid="leave-cancel-btn"
              >
                Stay in Race
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={onLeave}
                data-testid="leave-confirm-btn"
              >
                Confirm Leave Race
              </Button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F0E8]/14 pt-3">
          <div className="flex items-center gap-2">
            <Button
              variant="danger"
              onClick={handleLeaveClick}
              data-testid="pause-leave-btn"
            >
              Leave Race
            </Button>
            {!isSpectating && onReset && (
              <Button variant="ghost" onClick={onReset} data-testid="pause-reset-btn">
                Reset Car
              </Button>
            )}
          </div>
          <Button variant="primary" onClick={onResume} data-testid="pause-resume-btn">
            Resume
          </Button>
        </div>
      </Panel>
    </div>
  );
}
