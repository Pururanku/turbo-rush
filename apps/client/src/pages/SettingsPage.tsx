import {
  HANDLING_MODES,
  TIME_OF_DAY_OPTIONS,
  WEATHER_OPTIONS,
  type HandlingMode,
  type TimeOfDay,
  type WeatherType,
} from '@turbo-rush/shared';
import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';
import {
  useSettingsStore,
  type GraphicsPreset,
  type RenderStyle,
} from '../stores/useSettingsStore';

export function SettingsPage() {
  const setScreen = useAppStore((s) => s.setScreen);
  const s = useSettingsStore();

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#15171B] p-6">
      <Panel className="touge-accent-bar w-full max-w-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-3xl font-black italic text-[#F4F0E8]">
            SETTINGS
          </h1>
          <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
            Back
          </Button>
        </div>

        <div className="grid gap-4 text-sm md:grid-cols-2">
          {/* Graphics Preset & Individual Toggles */}
          <div className="space-y-3 rounded-sm bg-[#F4F0E8]/5 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#E9AA54]">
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
                  data-testid={`render-style-${styleId}`}
                  onClick={() => s.setRenderStyle(styleId)}
                  className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase transition-all ${
                    s.renderStyle === styleId
                      ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                      : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="text-xs font-semibold uppercase tracking-wider text-[#E9AA54]">
              Graphics Preset
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  data-testid={`settings-preset-${p}`}
                  onClick={() => s.applyPreset(p)}
                  className={`font-display cursor-pointer rounded-sm border py-1.5 text-[11px] uppercase transition-all ${
                    s.graphicsPreset === p
                      ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-1 text-xs">
              <div className="flex items-center justify-between">
                <span>Reflections / HDRI</span>
                <div className="flex gap-1">
                  {(['low', 'medium', 'high'] as const).map((rq) => (
                    <button
                      key={rq}
                      type="button"
                      onClick={() => s.updateSettings({ reflectionQuality: rq })}
                      className={`font-display cursor-pointer rounded-sm border px-2 py-0.5 text-[10px] uppercase ${
                        s.reflectionQuality === rq
                          ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                          : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/75'
                      }`}
                    >
                      {rq}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Cinematic Depth of Field (Replay/Photo)</span>
                <input
                  type="checkbox"
                  checked={s.dofEnabled}
                  onChange={(e) => s.updateSettings({ dofEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Anime Toon Outlines</span>
                <input
                  type="checkbox"
                  checked={s.toonOutlines}
                  onChange={(e) => s.updateSettings({ toonOutlines: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Dynamic Shadows</span>
                <input
                  type="checkbox"
                  checked={s.shadowsEnabled}
                  onChange={(e) => s.updateSettings({ shadowsEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Atmospheric Mountain Fog</span>
                <input
                  type="checkbox"
                  checked={s.fogEnabled}
                  onChange={(e) => s.updateSettings({ fogEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Real-Time Local Headlight Spot</span>
                <input
                  type="checkbox"
                  checked={s.headlightQuality === 'high'}
                  onChange={(e) =>
                    s.updateSettings({ headlightQuality: e.target.checked ? 'high' : 'low' })
                  }
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Drift Smoke &amp; Skid Marks</span>
                <input
                  type="checkbox"
                  checked={s.particlesEnabled}
                  onChange={(e) => s.updateSettings({ particlesEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Cinematic Bloom &amp; Grading</span>
                <input
                  type="checkbox"
                  checked={s.postProcessingEnabled}
                  onChange={(e) => s.updateSettings({ postProcessingEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Anime Speed Lines</span>
                <input
                  type="checkbox"
                  checked={s.speedLinesEnabled}
                  onChange={(e) => s.updateSettings({ speedLinesEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Cockpit Rearview Mirror</span>
                <input
                  type="checkbox"
                  checked={s.mirrorsEnabled}
                  onChange={(e) => s.updateSettings({ mirrorsEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Skip Race Intro Cinematic</span>
                <input
                  type="checkbox"
                  checked={s.skipRaceIntro}
                  onChange={(e) => s.updateSettings({ skipRaceIntro: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Camera Shake</span>
                <input
                  type="checkbox"
                  checked={s.cameraShakeEnabled}
                  onChange={(e) => s.updateSettings({ cameraShakeEnabled: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Reduced Motion</span>
                <input
                  type="checkbox"
                  checked={s.reducedMotion}
                  onChange={(e) => s.updateSettings({ reducedMotion: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Telemetry Overlay (F3)</span>
                <input
                  type="checkbox"
                  checked={s.showDevOverlay}
                  onChange={(e) => s.updateSettings({ showDevOverlay: e.target.checked })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Physics Drift Diagnostics (F4, Dev)</span>
                <input
                  type="checkbox"
                  checked={s.showPhysicsDebug}
                  onChange={(e) => s.updateSettings({ showPhysicsDebug: e.target.checked })}
                />
              </label>
            </div>
          </div>

          {/* Solo Atmosphere, Camera & Audio */}
          <div className="space-y-4 rounded-sm bg-[#F4F0E8]/5 p-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#E9AA54]">
                Solo Handling Preset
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

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#E9AA54]">
                Solo Time of Day
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_OF_DAY_OPTIONS.map((tod: TimeOfDay) => (
                  <button
                    key={tod}
                    type="button"
                    data-testid={`solo-tod-${tod}`}
                    onClick={() => s.updateSettings({ timeOfDay: tod })}
                    className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase ${
                      s.timeOfDay === tod
                        ? 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]'
                        : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#E9AA54]">
                Solo Weather
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {WEATHER_OPTIONS.map((w: WeatherType) => (
                  <button
                    key={w}
                    type="button"
                    data-testid={`solo-weather-${w}`}
                    onClick={() => s.updateSettings({ weather: w })}
                    className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase ${
                      s.weather === w
                        ? 'border-sky-400 bg-sky-400 font-bold text-[#0F1115]'
                        : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80'
                    }`}
                  >
                    {w.replace('-', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">
                Chase Camera Tuning
              </div>
              <label className="flex items-center justify-between gap-2">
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
              <label className="flex items-center justify-between gap-2">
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
              <label className="flex items-center justify-between gap-2">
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
              <label className="flex items-center justify-between gap-2">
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
              <label className="flex items-center justify-between gap-2">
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

            <div className="space-y-2.5 border-t border-[#F4F0E8]/12 pt-3 text-xs">
              <div className="font-semibold uppercase tracking-wider text-[#E9AA54]">Audio</div>
              <label className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.musicEnabled}
                    onChange={(e) => s.updateSettings({ musicEnabled: e.target.checked })}
                  />
                  Eurobeat Synth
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
              <label className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.engineEnabled}
                    onChange={(e) => s.updateSettings({ engineEnabled: e.target.checked })}
                  />
                  Engine &amp; Exhaust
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
              <label className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={s.sfxEnabled}
                    onChange={(e) => s.updateSettings({ sfxEnabled: e.target.checked })}
                  />
                  Tires &amp; SFX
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
              <label className="flex items-center justify-between gap-3">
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
          </div>
        </div>
      </Panel>
    </div>
  );
}
