import {
  DEFAULT_STEERING_SENSITIVITY,
  STEERING_SENSITIVITY_MAX,
  STEERING_SENSITIVITY_MIN,
} from '@turbo-rush/shared';
import { useSettingsStore } from '../stores/useSettingsStore';

interface SteeringSettingsPanelProps {
  compact?: boolean;
  showServerNotice?: boolean;
}

const SENSITIVITY_SHORTCUTS = [
  { id: 'gentle', label: 'Gentle (60%)', value: 0.6 },
  { id: 'moderate', label: 'Moderate (80%)', value: 0.8 },
  { id: 'original', label: 'Original (100%)', value: DEFAULT_STEERING_SENSITIVITY },
] as const;

export function SteeringSettingsPanel({
  compact = false,
  showServerNotice = false,
}: SteeringSettingsPanelProps) {
  const sensitivity = useSettingsStore((s) => s.steeringSensitivity);
  const setSteeringSensitivity = useSettingsStore((s) => s.setSteeringSensitivity);
  const resetSteeringSensitivity = useSettingsStore((s) => s.resetSteeringSensitivity);

  const isDefault = Math.abs(sensitivity - DEFAULT_STEERING_SENSITIVITY) < 0.005;

  return (
    <div
      className={`space-y-2.5 ${compact ? 'text-xs' : 'text-xs'}`}
      data-testid="steering-settings-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold uppercase tracking-wider text-[#E9AA54]">
            Keyboard Steering Sensitivity
          </span>
          {isDefault && (
            <span className="rounded-sm border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-emerald-300">
              Original Default
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid="steering-reset-btn"
          onClick={resetSteeringSensitivity}
          className="cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-2 py-0.5 font-display text-[10px] uppercase text-[#F4F0E8]/80 transition hover:border-[#E9AA54]/60 hover:text-[#F4F0E8]"
        >
          Reset to Default
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {SENSITIVITY_SHORTCUTS.map((opt) => {
          const active = Math.abs(sensitivity - opt.value) < 0.015;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`steering-preset-${opt.id}`}
              onClick={() => setSteeringSensitivity(opt.value)}
              className={`font-display cursor-pointer rounded-sm border py-1.5 text-[10px] uppercase transition ${
                active
                  ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
                  : 'border-[#F4F0E8]/20 bg-[#15171B] text-[#F4F0E8]/80 hover:border-[#E9AA54]/50'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <label className="flex items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/5 px-2.5 py-1.5">
        <span>
          Input Sensitivity{' '}
          <strong className="font-mono text-[#E9AA54]">{Math.round(sensitivity * 100)}%</strong>
        </span>
        <input
          type="range"
          data-testid="steering-sensitivity-slider"
          min={STEERING_SENSITIVITY_MIN}
          max={STEERING_SENSITIVITY_MAX}
          step={0.02}
          value={sensitivity}
          onChange={(e) => setSteeringSensitivity(Number(e.target.value))}
        />
      </label>

      <p className="text-[11px] text-[#F4F0E8]/65">
        100% reproduces the exact original vehicle handling. Lower values gently soften keyboard
        tap ramp speed without altering vehicle physics, grip, drift behavior, or max steering angle.
      </p>

      {showServerNotice && (
        <p className="text-[10px] text-sky-300/80">
          Personal keyboard preference only — competitive server physics and maximum steering limits
          remain identical for all players.
        </p>
      )}
    </div>
  );
}
