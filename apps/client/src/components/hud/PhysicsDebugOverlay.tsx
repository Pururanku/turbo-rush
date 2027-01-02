import { useAppStore } from '../../stores/useAppStore';
import { useRaceStore } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { isTestHooksEnabled } from '../../game/systems/input';

/**
 * Development-only Physics, Steering & Multiplayer Diagnostics Overlay (toggled via F4).
 * Disabled in production builds unless VITE_ENABLE_TEST_HOOKS=true.
 */
export function PhysicsDebugOverlay({
  handlingMode,
  weather = 'clear',
  fps = 0,
}: {
  handlingMode: string;
  weather?: string;
  fps?: number;
}) {
  const show = useSettingsStore((s) => s.showPhysicsDebug);
  const steeringSensitivity = useSettingsStore((s) => s.steeringSensitivity);
  const cameraMode = useSettingsStore((s) => s.cameraMode);
  const graphicsPreset = useSettingsStore((s) => s.graphicsPreset);
  const rttMs = useAppStore((s) => s.rttMs);
  const r = useRaceStore();

  if (!isTestHooksEnabled() || !show) return null;

  const frameTimeMs = fps > 0 ? 1000 / fps : 0;

  return (
    <div
      className="pointer-events-none absolute right-4 top-24 w-80 rounded-sm border border-[#E9AA54]/50 bg-[#15171B]/92 px-3 py-2 font-mono text-[10.5px] leading-snug text-[#F4F0E8]"
      data-testid="physics-debug-overlay"
    >
      <div className="mb-1 flex items-center justify-between border-b border-[#F4F0E8]/15 pb-1 font-bold text-[#E9AA54]">
        <span>STEERING &amp; PHYSICS [F4]</span>
        <span className="uppercase">{handlingMode}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-2">
        <span>FPS / Frame Time:</span>
        <span className="text-right">
          {fps} fps ({frameTimeMs.toFixed(1)} ms)
        </span>
        <span>Network RTT:</span>
        <span className="text-right">{rttMs !== null ? `${rttMs.toFixed(1)} ms` : 'solo'}</span>
        <span>Physics Timestep:</span>
        <span className="text-right">
          {r.physicsTickMs.toFixed(1)} ms ({Math.round(1000 / Math.max(1, r.physicsTickMs))} Hz)
        </span>
        <span>Reconcile Freq:</span>
        <span className="text-right">
          {r.reconcileHz.toFixed(0)} Hz ({r.lastReconcileErrM.toFixed(2)} m)
        </span>
        <span>Raw Steer Key:</span>
        <span className="text-right">{r.rawSteerInput.toFixed(0)}</span>
        <span>Processed Steer:</span>
        <span className="text-right">{r.processedSteerInput.toFixed(2)}</span>
        <span>Sim Steer Input:</span>
        <span className="text-right">{r.steerInput.toFixed(2)}</span>
        <span>Eff. Steer Angle:</span>
        <span className="text-right text-[#E9AA54]">{r.effectiveSteerAngleDeg.toFixed(1)}°</span>
        <span>Yaw Angular Vel:</span>
        <span className="text-right">
          {r.yawRateRad.toFixed(2)} rad/s ({((r.yawRateRad * 180) / Math.PI).toFixed(0)}°/s)
        </span>
        <span>Control Settings:</span>
        <span className="text-right uppercase text-[10px]">
          {Math.round(steeringSensitivity * 100)}% · {cameraMode} · {graphicsPreset}
        </span>
        <span>Fwd / Lat Vel:</span>
        <span className="text-right">
          {r.forwardSpeedMs.toFixed(1)} / {r.lateralSpeedMs.toFixed(1)} m/s
        </span>
        <span>Slip Angle:</span>
        <span className={`text-right font-bold ${Math.abs(r.slipAngleDeg) > 10 ? 'text-[#E9AA54]' : ''}`}>
          {r.slipAngleDeg.toFixed(1)}°
        </span>
        <span>Front / Rear Grip:</span>
        <span className={`text-right ${r.rearGrip < 0.7 ? 'font-bold text-[#D92C32]' : ''}`}>
          {r.frontGrip.toFixed(2)} / {r.rearGrip.toFixed(2)}
        </span>
        <span>Drift State:</span>
        <span className={`text-right font-bold ${r.drifting ? 'text-[#D92C32]' : 'text-emerald-400'}`}>
          {r.drifting ? `DRIFT (${Math.round(r.driftFactor * 100)}%)` : 'GRIP'}
        </span>
        <span>Elevation / Grade:</span>
        <span className="text-right">
          {r.elevationM}m ({r.gradePct > 0 ? '+' : ''}
          {r.gradePct.toFixed(1)}%)
        </span>
        <span>Gutter Hook:</span>
        <span className={`text-right font-bold ${r.inGutter ? 'text-[#E9AA54]' : ''}`}>
          {r.gutterMode.toUpperCase()} ({Math.round(r.gutterFactor * 100)}%)
        </span>
        <span>Rail Contact:</span>
        <span
          className={`text-right font-bold ${r.barrierContactSide !== 0 ? 'text-[#D92C32]' : 'text-emerald-400'}`}
        >
          {r.barrierContactSide === 1
            ? 'LEFT'
            : r.barrierContactSide === -1
              ? 'RIGHT'
              : 'CLEAR'}{' '}
          ({r.lastBarrierSpeedLoss.toFixed(1)})
        </span>
        <span>Weather:</span>
        <span className="text-right uppercase">{weather}</span>
      </div>
    </div>
  );
}
