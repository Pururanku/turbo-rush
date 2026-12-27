import { Button } from '../Button';
import { ControlsTable } from '../ControlsTable';
import { Panel } from '../Panel';
import { useSettingsStore, type GraphicsPreset } from '../../stores/useSettingsStore';

interface PauseMenuProps {
  onResume: () => void;
  onReset: () => void;
  onLeave: () => void;
}

export function PauseMenu({ onResume, onReset, onLeave }: PauseMenuProps) {
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const sfxEnabled = useSettingsStore((s) => s.sfxEnabled);
  const engineEnabled = useSettingsStore((s) => s.engineEnabled);
  const musicEnabled = useSettingsStore((s) => s.musicEnabled);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#080B14]/70 p-6 backdrop-blur-sm">
      <Panel className="w-full max-w-lg space-y-5">
        <h2 className="font-display text-2xl font-bold text-[#00E5FF]">Paused</h2>

        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-[#F5F7FA]/80">Graphics</span>
            <div className="flex gap-1.5">
              {(['low', 'medium', 'high'] as GraphicsPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => updateSettings({ graphicsPreset: p })}
                  className={`font-display cursor-pointer rounded px-2.5 py-1 text-xs uppercase ${
                    preset === p
                      ? 'bg-[#00E5FF] font-bold text-[#080B14]'
                      : 'bg-[#F5F7FA]/10 text-[#F5F7FA]/80'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              />
              Reduced Motion
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={engineEnabled}
                onChange={(e) => updateSettings({ engineEnabled: e.target.checked })}
              />
              Engine
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={sfxEnabled}
                onChange={(e) => updateSettings({ sfxEnabled: e.target.checked })}
              />
              SFX
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={musicEnabled}
                onChange={(e) => updateSettings({ musicEnabled: e.target.checked })}
              />
              Music
            </label>
          </div>
        </div>

        <ControlsTable compact />

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={onReset}>
            Reset Car
          </Button>
          <Button variant="danger" onClick={onLeave}>
            Leave Race
          </Button>
          <Button variant="primary" onClick={onResume}>
            Resume
          </Button>
        </div>
      </Panel>
    </div>
  );
}
