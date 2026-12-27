import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';
import { useSettingsStore, type GraphicsPreset } from '../stores/useSettingsStore';

export function SettingsPage() {
  const setScreen = useAppStore((s) => s.setScreen);
  const s = useSettingsStore();

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080B14] p-6">
      <Panel className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display neon-text-cyan text-3xl font-black text-[#00E5FF]">
            Settings
          </h1>
          <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
            Back
          </Button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <div className="mb-2 text-xs uppercase tracking-wider text-[#F5F7FA]/70">
              Graphics Quality
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as GraphicsPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => s.updateSettings({ graphicsPreset: p })}
                  className={`font-display cursor-pointer rounded-lg border py-2 text-xs uppercase transition-all ${
                    s.graphicsPreset === p
                      ? 'border-[#00E5FF] bg-[#00E5FF] font-bold text-[#080B14]'
                      : 'border-[#F5F7FA]/20 bg-[#F5F7FA]/5 text-[#F5F7FA]/80'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-[#F5F7FA]/55">
              Low disables bloom, speed lines, and dynamic cones for maximum compatibility.
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#F5F7FA]/5 px-4 py-3">
            <span>Reduced Motion (fixed FOV, no speed lines)</span>
            <input
              type="checkbox"
              checked={s.reducedMotion}
              onChange={(e) => s.updateSettings({ reducedMotion: e.target.checked })}
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#F5F7FA]/5 px-4 py-3">
            <span>Show Developer Metrics Overlay (F3)</span>
            <input
              type="checkbox"
              checked={s.showDevOverlay}
              onChange={(e) => s.updateSettings({ showDevOverlay: e.target.checked })}
            />
          </label>

          <div className="space-y-3 rounded-xl bg-[#F5F7FA]/5 p-4">
            <div className="text-xs uppercase tracking-wider text-[#F5F7FA]/70">Audio</div>
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.musicEnabled}
                  onChange={(e) => s.updateSettings({ musicEnabled: e.target.checked })}
                />
                Music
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
                Engine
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
                Sound Effects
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
          </div>
        </div>
      </Panel>
    </div>
  );
}
