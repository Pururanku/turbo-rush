import { getSocket } from '../game/networking/socket';
import { useAppStore } from '../stores/useAppStore';

export type LatencyQuality = 'Excellent' | 'Good' | 'Fair' | 'Poor';

export function classifyLatency(rttMs: number | null): {
  quality: LatencyQuality;
  dotColor: string;
  textColor: string;
} {
  if (rttMs === null || rttMs < 55) {
    return { quality: 'Excellent', dotColor: 'bg-emerald-400', textColor: 'text-emerald-300' };
  }
  if (rttMs < 115) {
    return { quality: 'Good', dotColor: 'bg-sky-400', textColor: 'text-sky-300' };
  }
  if (rttMs < 200) {
    return { quality: 'Fair', dotColor: 'bg-[#E9AA54]', textColor: 'text-[#E9AA54]' };
  }
  return { quality: 'Poor', dotColor: 'bg-[#D92C32]', textColor: 'text-[#FCA5A5]' };
}

export function ConnectionBadge({ compact = false }: { compact?: boolean }) {
  const status = useAppStore((s) => s.connectionStatus);
  const reconnecting = useAppStore((s) => s.reconnecting);
  const rttMs = useAppStore((s) => s.rttMs);

  const lat = classifyLatency(rttMs);

  const color = reconnecting
    ? 'bg-[#E9AA54] animate-pulse'
    : status === 'connected'
      ? lat.dotColor
      : status === 'connecting'
        ? 'bg-[#E9AA54]'
        : 'bg-[#D92C32]';

  const label = reconnecting
    ? 'Reconnecting...'
    : status === 'connected'
      ? rttMs !== null
        ? `${lat.quality} · ${Math.round(rttMs)} ms`
        : 'Online'
      : status === 'connecting'
        ? 'Connecting'
        : 'Offline';

  const handleRetry = () => {
    const socket = getSocket();
    if (!socket.connected) socket.connect();
  };

  return (
    <div
      className={`pointer-events-auto inline-flex items-center gap-2 rounded-sm border border-[#F4F0E8]/18 bg-[#15171B]/88 ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      }`}
      data-testid="connection-badge"
    >
      <span className={`h-2 w-2 rounded-full ${color}`} />
      <span
        className={`font-display uppercase tracking-wider ${
          status === 'connected' && !reconnecting ? lat.textColor : 'text-[#F4F0E8]/90'
        }`}
      >
        {label}
      </span>
      {(status === 'disconnected' || status === 'error') && !compact && (
        <button
          type="button"
          onClick={handleRetry}
          className="ml-1 cursor-pointer rounded-sm border border-[#E9AA54]/50 bg-[#E9AA54]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#E9AA54] hover:bg-[#E9AA54]/30"
        >
          Retry
        </button>
      )}
    </div>
  );
}
