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
  const phaseLabel = useRaceStore((s) => s.phaseLabel);

  if (!show) return null;

  return (
    <div className="pointer-events-none absolute left-4 top-20 rounded-lg border border-[#00E5FF]/30 bg-[#080B14]/85 px-3 py-2 font-mono text-[11px] leading-relaxed text-[#00E5FF]">
      <div>FPS: {fps} | Draw Calls: {drawCalls} | Tris: {triangles}</div>
      <div>Phase: {phaseLabel}</div>
      <div>RTT: {rttMs !== null ? `${rttMs.toFixed(1)} ms` : 'n/a'} | Offset: {clockOffsetMs.toFixed(1)} ms</div>
      <div>Server Tick: {serverTickRate.toFixed(1)} Hz | Snap: {snapshotRateHz.toFixed(1)} Hz</div>
      <div>Pending Inputs: {pendingInputs} | Reconcile Err: {lastReconcileErrM.toFixed(2)} m</div>
    </div>
  );
}
