import {
  PLAYLIST_LABELS,
  type DynamicAudioRange,
  type PlaylistSelection,
  type SpatialAudioMode,
} from '../game/audio/audioTypes';
import { soundEngine } from '../game/systems/audio';
import { useSettingsStore } from '../stores/useSettingsStore';

const DYNAMIC_RANGES: { id: DynamicAudioRange; label: string }[] = [
  { id: 'full', label: 'Full' },
  { id: 'standard', label: 'Standard' },
  { id: 'night', label: 'Night' },
];

const SPATIAL_MODES: { id: SpatialAudioMode; label: string }[] = [
  { id: 'spatial', label: '3D Spatial' },
  { id: 'stereo', label: 'Stereo' },
];

const PLAYLIST_OPTIONS = Object.keys(PLAYLIST_LABELS) as PlaylistSelection[];

/**
 * Shared comprehensive Audio Settings panel rendered in both SettingsPage and in-game PauseMenu.
 * All changes persist immediately to localStorage and update the live 8-bus Web Audio mixer.
 */
export function AudioSettingsPanel({ compact = false }: { compact?: boolean }) {
  const s = useSettingsStore();

  const rowClass = compact
    ? 'flex items-center justify-between gap-3 rounded-sm bg-[#F4F0E8]/5 px-3 py-1.5'
    : 'flex items-center justify-between gap-3';

  return (
    <div className="space-y-2.5 text-xs" data-testid="audio-settings-panel">
      {/* Master Mute & Master Volume */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold uppercase tracking-wider text-[#E9AA54]">
          Audio &amp; Mix
        </span>
        <label className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-2 py-0.5 text-[11px]">
          <input
            type="checkbox"
            data-testid="audio-mute-all"
            checked={s.muteAll}
            onChange={(e) => s.updateSettings({ muteAll: e.target.checked })}
          />
          <span className={s.muteAll ? 'font-bold text-[#FCA5A5]' : 'text-[#F4F0E8]/85'}>
            Mute All
          </span>
        </label>
      </div>

      <label className={rowClass}>
        <span className="w-36 shrink-0 font-semibold text-[#F4F0E8]">
          Master ({Math.round(s.masterVolume * 100)}%)
        </span>
        <input
          type="range"
          data-testid="slider-master-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll}
          value={s.masterVolume}
          onChange={(e) => s.updateSettings({ masterVolume: Number(e.target.value) })}
          className="flex-1 accent-[#E9AA54]"
        />
      </label>

      {/* Music Channel */}
      <label className={rowClass}>
        <span className="flex w-36 shrink-0 items-center gap-2">
          <input
            type="checkbox"
            data-testid="toggle-music-enabled"
            checked={s.musicEnabled}
            onChange={(e) => s.updateSettings({ musicEnabled: e.target.checked })}
          />
          <span>Music ({Math.round(s.musicVolume * 100)}%)</span>
        </span>
        <input
          type="range"
          data-testid="slider-music-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.musicEnabled}
          value={s.musicVolume}
          onChange={(e) => s.updateSettings({ musicVolume: Number(e.target.value) })}
          className="flex-1 accent-[#D92C32]"
        />
      </label>

      {/* Local Engine & Exhaust */}
      <label className={rowClass}>
        <span className="flex w-36 shrink-0 items-center gap-2">
          <input
            type="checkbox"
            data-testid="toggle-engine-enabled"
            checked={s.engineEnabled}
            onChange={(e) => s.updateSettings({ engineEnabled: e.target.checked })}
          />
          <span>Engine ({Math.round(s.engineVolume * 100)}%)</span>
        </span>
        <input
          type="range"
          data-testid="slider-engine-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.engineEnabled}
          value={s.engineVolume}
          onChange={(e) => s.updateSettings({ engineVolume: Number(e.target.value) })}
          className="flex-1 accent-[#D92C32]"
        />
      </label>

      {/* Opponent Vehicles */}
      <label className={rowClass}>
        <span className="w-36 shrink-0 text-[#F4F0E8]/90">
          Opponents ({Math.round(s.opponentVolume * 100)}%)
        </span>
        <input
          type="range"
          data-testid="slider-opponent-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.engineEnabled}
          value={s.opponentVolume}
          onChange={(e) => s.updateSettings({ opponentVolume: Number(e.target.value) })}
          className="flex-1 accent-[#E9AA54]"
        />
      </label>

      {/* Environment Ambience */}
      <label className={rowClass}>
        <span className="flex w-36 shrink-0 items-center gap-2">
          <input
            type="checkbox"
            data-testid="toggle-ambient-enabled"
            checked={s.ambientEnabled}
            onChange={(e) => s.updateSettings({ ambientEnabled: e.target.checked })}
          />
          <span>Environment ({Math.round(s.environmentVolume * 100)}%)</span>
        </span>
        <input
          type="range"
          data-testid="slider-environment-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.ambientEnabled}
          value={s.environmentVolume}
          onChange={(e) => s.updateSettings({ environmentVolume: Number(e.target.value) })}
          className="flex-1 accent-[#E9AA54]"
        />
      </label>

      {/* Sound Effects (Tires, Collisions, Gutter) */}
      <label className={rowClass}>
        <span className="flex w-36 shrink-0 items-center gap-2">
          <input
            type="checkbox"
            data-testid="toggle-sfx-enabled"
            checked={s.sfxEnabled}
            onChange={(e) => s.updateSettings({ sfxEnabled: e.target.checked })}
          />
          <span>Sound Effects ({Math.round(s.sfxVolume * 100)}%)</span>
        </span>
        <input
          type="range"
          data-testid="slider-sfx-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.sfxEnabled}
          value={s.sfxVolume}
          onChange={(e) => s.updateSettings({ sfxVolume: Number(e.target.value) })}
          className="flex-1 accent-[#E9AA54]"
        />
      </label>

      {/* Interface Cues */}
      <label className={rowClass}>
        <span className="w-36 shrink-0 text-[#F4F0E8]/90">
          Interface ({Math.round(s.interfaceVolume * 100)}%)
        </span>
        <input
          type="range"
          data-testid="slider-interface-volume"
          min={0}
          max={1}
          step={0.05}
          disabled={s.muteAll || !s.sfxEnabled}
          value={s.interfaceVolume}
          onChange={(e) => s.updateSettings({ interfaceVolume: Number(e.target.value) })}
          className="flex-1 accent-[#E9AA54]"
        />
      </label>

      {/* Dynamic Audio Range & Spatial/Stereo Mode */}
      <div className="grid gap-2 pt-1 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
            Dynamic Range
          </div>
          <div className="grid grid-cols-3 gap-1">
            {DYNAMIC_RANGES.map((dr) => (
              <button
                key={dr.id}
                type="button"
                data-testid={`dynamic-range-${dr.id}`}
                onClick={() => {
                  soundEngine.playMenuSelect();
                  s.updateSettings({ dynamicRange: dr.id });
                }}
                className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase ${
                  s.dynamicRange === dr.id
                    ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                    : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                }`}
              >
                {dr.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
            Audio Output
          </div>
          <div className="grid grid-cols-2 gap-1">
            {SPATIAL_MODES.map((sm) => (
              <button
                key={sm.id}
                type="button"
                data-testid={`spatial-mode-${sm.id}`}
                onClick={() => {
                  soundEngine.playMenuSelect();
                  s.updateSettings({ spatialAudioMode: sm.id });
                }}
                className={`font-display cursor-pointer rounded-sm border py-1 text-[10px] uppercase ${
                  s.spatialAudioMode === sm.id
                    ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                    : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                }`}
              >
                {sm.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Soundtrack Playlist Selector */}
      <label className="block space-y-1 pt-0.5">
        <span className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
          Soundtrack Playlist
        </span>
        <select
          data-testid="select-music-playlist"
          value={s.musicTrack}
          onChange={(e) => {
            soundEngine.playMenuSelect();
            s.updateSettings({ musicTrack: e.target.value as PlaylistSelection });
          }}
          className="w-full rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-2.5 py-1.5 text-xs text-[#F4F0E8] focus:border-[#E9AA54] focus:outline-none"
        >
          {PLAYLIST_OPTIONS.map((id) => (
            <option key={id} value={id}>
              {PLAYLIST_LABELS[id]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
