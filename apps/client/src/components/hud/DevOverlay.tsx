import { useAppStore } from '../../stores/useAppStore';
import { useRaceStore } from '../../stores/useRaceStore';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface DevOverlayProps {
  fps: number;
  drawCalls: number;
  triangles: number;
}

export function DevOverlay({ fps, drawCalls, triangles }: DevOverlayProps) {
  const show = useSettingsStore((s) => s.showDevOverlay);
  const rttMs = useAppStore((s) => s.rttMs);
  const clockOffsetMs = useAppStore((s) => s.clockOffsetMs);
  const serverTickRate = useRaceStore((s) => s.serverTickRate);
  const snapshotRateHz = useRaceStore((s) => s.snapshotRateHz);
  const pendingInputs = useRaceStore((s) => s.pendingInputs);
  const lastReconcileErrM = useRaceStore((s) => s.lastReconcileErrM);
  const reconcileHz = useRaceStore((s) => s.reconcileHz);
  const phaseLabel = useRaceStore((s) => s.phaseLabel);

  if (!show) return null;

  const frameTimeMs = fps > 0 ? 1000 / fps : 0;

  return (
    <div className="pointer-events-none absolute left-4 top-20 rounded-sm border border-[#E9AA54]/40 bg-[#15171B]/90 px-3 py-2 font-mono text-[11px] leading-relaxed text-[#E9AA54]">
      <div>
        FPS: {fps} ({frameTimeMs.toFixed(1)} ms) | Draw Calls: {drawCalls} | Tris: {triangles}
      </div>
      <div>Phase: {phaseLabel}</div>
      <div>RTT: {rttMs !== null ? `${rttMs.toFixed(1)} ms` : 'n/a'} | Offset: {clockOffsetMs.toFixed(1)} ms</div>
      <div>Server Tick: {serverTickRate.toFixed(1)} Hz | Snap: {snapshotRateHz.toFixed(1)} Hz</div>
      <div>
        Pending: {pendingInputs} | Reconcile: {reconcileHz.toFixed(0)} Hz ({lastReconcileErrM.toFixed(2)} m)
      </div>
    </div>
  );
}
