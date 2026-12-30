import { useRaceStore } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { isTestHooksEnabled } from '../../game/systems/input';

/**
 * Development-only Physics & Drift Diagnostics Overlay (toggled via F4).
 * Disabled in production builds unless VITE_ENABLE_TEST_HOOKS=true.
 */
export function PhysicsDebugOverlay({
  handlingMode,
  weather = 'clear',
}: {
  handlingMode: string;
  weather?: string;
}) {
  const show = useSettingsStore((s) => s.showPhysicsDebug);
  const r = useRaceStore();

  if (!isTestHooksEnabled() || !show) return null;

  return (
    <div
      className="pointer-events-none absolute right-4 top-28 w-72 rounded-sm border border-[#E9AA54]/50 bg-[#15171B]/92 px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[#F4F0E8]"
      data-testid="physics-debug-overlay"
    >
      <div className="mb-1 flex items-center justify-between border-b border-[#F4F0E8]/15 pb-1 font-bold text-[#E9AA54]">
        <span>PHYSICS TELEMETRY [F4]</span>
        <span className="uppercase">{handlingMode}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-2">
        <span>Fwd Vel:</span>
        <span className="text-right">{r.forwardSpeedMs.toFixed(2)} m/s</span>
        <span>Lat Vel:</span>
        <span className="text-right">{r.lateralSpeedMs.toFixed(2)} m/s</span>
        <span>World Spd:</span>
        <span className="text-right">{r.worldSpeedMs.toFixed(2)} m/s</span>
        <span>Heading:</span>
        <span className="text-right">{r.headingDeg.toFixed(1)}°</span>
        <span>Move Dir:</span>
        <span className="text-right">{r.moveDirDeg.toFixed(1)}°</span>
        <span>Slip Angle:</span>
        <span className={`text-right font-bold ${Math.abs(r.slipAngleDeg) > 10 ? 'text-[#E9AA54]' : ''}`}>
          {r.slipAngleDeg.toFixed(1)}°
        </span>
        <span>Yaw Rate:</span>
        <span className="text-right">{r.yawRateRad.toFixed(2)} rad/s</span>
        <span>Front Grip:</span>
        <span className="text-right">{r.frontGrip.toFixed(2)}</span>
        <span>Rear Grip:</span>
        <span className={`text-right font-bold ${r.rearGrip < 0.7 ? 'text-[#D92C32]' : ''}`}>
          {r.rearGrip.toFixed(2)}
        </span>
        <span>Steer Input:</span>
        <span className="text-right">{r.steerInput.toFixed(2)}</span>
        <span>Weight Trf:</span>
        <span className="text-right">{r.weightTransfer.toFixed(2)}</span>
        <span>Lateral G:</span>
        <span className="text-right">{r.lateralG.toFixed(2)} G</span>
        <span>Drift State:</span>
        <span className={`text-right font-bold ${r.drifting ? 'text-[#D92C32]' : 'text-emerald-400'}`}>
          {r.drifting ? `DRIFT (${Math.round(r.driftFactor * 100)}%)` : 'GRIP'}
        </span>
        <span>Handbrake:</span>
        <span className="text-right">{r.handbrakeActive ? 'ON' : 'OFF'}</span>
        <span>Elevation:</span>
        <span className="text-right">{r.elevationM} m</span>
        <span>Road Grade:</span>
        <span className="text-right">
          {r.gradePct > 0 ? '+' : ''}
          {r.gradePct.toFixed(1)}% ({r.pitchDeg.toFixed(1)}°)
        </span>
        <span>Auto Stab:</span>
        <span className="text-right">{r.stabilizationApplied.toFixed(2)}</span>
        <span>Slipstream:</span>
        <span className={`text-right font-bold ${r.slipstream > 0.18 ? 'text-sky-400' : ''}`}>
          {Math.round(r.slipstream * 100)}%
        </span>
        <span>Gutter Hook:</span>
        <span className={`text-right font-bold ${r.inGutter ? 'text-[#E9AA54]' : ''}`}>
          {r.gutterMode.toUpperCase()} ({Math.round(r.gutterFactor * 100)}%)
        </span>
        <span>Wheels FL/FR:</span>
        <span className="text-right uppercase text-[10px]">
          {r.wheelSurfaces[0].slice(0, 4)}/{r.wheelSurfaces[1].slice(0, 4)}
        </span>
        <span>Wheels RL/RR:</span>
        <span className="text-right uppercase text-[10px]">
          {r.wheelSurfaces[2].slice(0, 4)}/{r.wheelSurfaces[3].slice(0, 4)}
        </span>
        <span>Rail Contact:</span>
        <span
          className={`text-right font-bold ${r.barrierContactSide !== 0 ? 'text-[#D92C32]' : 'text-emerald-400'}`}
        >
          {r.barrierContactSide === 1
            ? 'LEFT RAIL'
            : r.barrierContactSide === -1
              ? 'RIGHT RAIL'
              : 'CLEAR'}
        </span>
        <span>Rail Vn / Vt:</span>
        <span className="text-right">
          {r.barrierNormalVel.toFixed(1)} / {r.barrierTangentVel.toFixed(1)}
        </span>
        <span>Rail Spd Loss:</span>
        <span className="text-right">{r.lastBarrierSpeedLoss.toFixed(2)} m/s</span>
        <span>Weather:</span>
        <span className="text-right uppercase">{weather}</span>
      </div>
    </div>
  );
}
