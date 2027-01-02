import {
  STEERING_LIMITS,
  STEERING_PRESETS,
  STEERING_PRESET_IDS,
  type SteeringPresetId,
} from '@turbo-rush/shared';
import { useSettingsStore } from '../stores/useSettingsStore';

interface SteeringSettingsPanelProps {
  compact?: boolean;
  showServerNotice?: boolean;
}

export function SteeringSettingsPanel({
  compact = false,
  showServerNotice = false,
}: SteeringSettingsPanelProps) {
  const steering = useSettingsStore((s) => s.steering);
  const applySteeringPreset = useSettingsStore((s) => s.applySteeringPreset);
  const updateSteering = useSettingsStore((s) => s.updateSteering);
  const resetSteering = useSettingsStore((s) => s.resetSteering);

  const activePresetDef =
    steering.preset !== 'custom' ? STEERING_PRESETS[steering.preset] : null;

  return (
    <div
      className={`space-y-2.5 ${compact ? 'text-xs' : 'text-xs'}`}
      data-testid="steering-settings-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold uppercase tracking-wider text-[#E9AA54]">
            Steering
          </span>
          {steering.preset === 'custom' && (
            <span className="rounded-sm border border-[#E9AA54]/40 bg-[#E9AA54]/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#E9AA54]">
              Custom
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid="steering-reset-btn"
          onClick={resetSteering}
          className="cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-2 py-0.5 font-display text-[10px] uppercase text-[#F4F0E8]/80 transition hover:border-[#E9AA54]/60 hover:text-[#F4F0E8]"
        >
          Reset to Default
        </button>
      </div>

      {/* Three Steering Presets: Smooth / Balanced / Responsive */}
      <div className="grid grid-cols-3 gap-1.5">
        {STEERING_PRESET_IDS.map((id: SteeringPresetId) => {
          const def = STEERING_PRESETS[id];
          const active = steering.preset === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`steering-preset-${id}`}
              onClick={() => applySteeringPreset(id)}
              className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase transition ${
                active
                  ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                  : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80 hover:border-[#E9AA54]/50'
              }`}
            >
              {def.label}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-[#F4F0E8]/65">
        {activePresetDef
          ? activePresetDef.description
          : 'Custom progressive steering curve within server-validated limits.'}
      </p>

      {/* Four Fine-Tuning Sliders */}
      <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2'}>
        <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-2.5 py-1.5">
          <span>
            Sensitivity <strong className="font-mono text-[#E9AA54]">{Math.round(steering.sensitivity * 100)}%</strong>
          </span>
          <input
            type="range"
            data-testid="steering-sensitivity-slider"
            min={STEERING_LIMITS.sensitivity.min}
            max={STEERING_LIMITS.sensitivity.max}
            step={0.02}
            value={steering.sensitivity}
            onChange={(e) => updateSteering({ sensitivity: Number(e.target.value) })}
          />
        </label>

        <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-2.5 py-1.5">
          <span>
            Response Speed <strong className="font-mono text-[#E9AA54]">{Math.round(steering.responseSpeed * 100)}%</strong>
          </span>
          <input
            type="range"
            data-testid="steering-response-slider"
            min={STEERING_LIMITS.responseSpeed.min}
            max={STEERING_LIMITS.responseSpeed.max}
            step={0.02}
            value={steering.responseSpeed}
            onChange={(e) => updateSteering({ responseSpeed: Number(e.target.value) })}
          />
        </label>

        <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-2.5 py-1.5">
          <span>
            Return Speed <strong className="font-mono text-[#E9AA54]">{Math.round(steering.returnSpeed * 100)}%</strong>
          </span>
          <input
            type="range"
            data-testid="steering-return-slider"
            min={STEERING_LIMITS.returnSpeed.min}
            max={STEERING_LIMITS.returnSpeed.max}
            step={0.02}
            value={steering.returnSpeed}
            onChange={(e) => updateSteering({ returnSpeed: Number(e.target.value) })}
          />
        </label>

        <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-2.5 py-1.5">
          <span>
            High-Speed Assist <strong className="font-mono text-[#E9AA54]">{Math.round(steering.highSpeedAssist * 100)}%</strong>
          </span>
          <input
            type="range"
            data-testid="steering-highspeed-slider"
            min={STEERING_LIMITS.highSpeedAssist.min}
            max={STEERING_LIMITS.highSpeedAssist.max}
            step={0.02}
            value={steering.highSpeedAssist}
            onChange={(e) => updateSteering({ highSpeedAssist: Number(e.target.value) })}
          />
        </label>
      </div>

      {showServerNotice && (
        <p className="text-[10px] text-sky-300/80">
          Steering curves are server-validated within fair limits and sync live without altering max turning angle or grip.
        </p>
      )}
    </div>
  );
}
