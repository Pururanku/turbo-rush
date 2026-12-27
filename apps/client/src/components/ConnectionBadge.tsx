import { useAppStore } from '../stores/useAppStore';

export function ConnectionBadge({ compact = false }: { compact?: boolean }) {
  const status = useAppStore((s) => s.connectionStatus);
  const rttMs = useAppStore((s) => s.rttMs);

  const color =
    status === 'connected'
      ? 'bg-emerald-400'
      : status === 'connecting'
        ? 'bg-[#E9AA54]'
        : 'bg-[#D92C32]';

  const label =
    status === 'connected'
      ? rttMs !== null
        ? `${Math.round(rttMs)} ms`
        : 'Online'
      : status === 'connecting'
        ? 'Connecting'
        : 'Offline';

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-sm border border-[#F4F0E8]/18 bg-[#15171B]/85 ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${color}`} />
      <span className="font-display uppercase tracking-wider text-[#F4F0E8]/90">
        {label}
      </span>
    </div>
  );
}
