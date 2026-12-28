import { useState } from 'react';
import { QUICK_CHAT_MESSAGES, type QuickChatId } from '@turbo-rush/shared';
import { getSocket } from '../game/networking/socket';
import { useAppStore } from '../stores/useAppStore';

export function QuickChat({
  compact = false,
  open = true,
  onClose,
}: {
  compact?: boolean;
  open?: boolean;
  onClose?: () => void;
}) {
  const messages = useAppStore((s) => s.chatMessages);
  const mutedIds = useAppStore((s) => s.mutedPlayerIds);
  const playerId = useAppStore((s) => s.playerId);
  const toggleMute = useAppStore((s) => s.toggleMutePlayer);
  const [statusError, setStatusError] = useState<string | null>(null);

  const visibleMessages = messages
    .filter((m) => !mutedIds.includes(m.senderId))
    .slice(compact ? -4 : -8);

  const sendPreset = (messageId: QuickChatId) => {
    setStatusError(null);
    getSocket().emit('chat:send', { messageId }, (res) => {
      if (!res.ok) {
        setStatusError(res.error.message);
        window.setTimeout(() => setStatusError(null), 2200);
      }
    });
  };

  return (
    <div
      className={`pointer-events-auto flex flex-col gap-2 ${compact ? 'w-72' : 'w-full'}`}
      data-testid="quick-chat"
    >
      {/* Non-obstructive quick chat feed */}
      {visibleMessages.length > 0 && (
        <div
          className="space-y-1 rounded-sm border border-[#F4F0E8]/15 bg-[#111318]/85 p-2 text-xs"
          data-testid="quick-chat-feed"
        >
          {visibleMessages.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate">
                <span className="font-semibold text-[#E9AA54]">{m.senderNickname}</span>
                {m.senderRole === 'spectator' && (
                  <span className="ml-1 rounded-sm bg-[#17243B] px-1 text-[9px] uppercase text-sky-300">
                    SPEC
                  </span>
                )}
                <span className="text-[#F4F0E8]/50">: </span>
                <span className="text-[#F4F0E8]">{m.text}</span>
              </div>
              {m.senderId !== playerId && (
                <button
                  type="button"
                  title={`Mute ${m.senderNickname}`}
                  onClick={() => toggleMute(m.senderId)}
                  className="shrink-0 cursor-pointer text-[10px] uppercase text-[#F4F0E8]/45 hover:text-[#D92C32]"
                >
                  Mute
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Predefined quick-chat preset buttons */}
      {open && (
        <div className="rounded-sm border border-[#F4F0E8]/15 bg-[#15171B]/92 p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-[#E9AA54]">
            <span>Quick Chat</span>
            <div className="flex items-center gap-2">
              {mutedIds.length > 0 && (
                <span className="text-[#F4F0E8]/55">{mutedIds.length} muted</span>
              )}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer text-[#F4F0E8]/60 hover:text-[#F4F0E8]"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          <div className={compact ? 'grid grid-cols-2 gap-1' : 'grid grid-cols-4 gap-1'}>
            {QUICK_CHAT_MESSAGES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`quick-chat-btn-${preset.id}`}
                onClick={() => sendPreset(preset.id)}
                className="cursor-pointer rounded-sm border border-[#F4F0E8]/18 bg-[#0E1015] px-2 py-1 text-left text-[11px] text-[#F4F0E8]/85 transition hover:border-[#E9AA54] hover:text-[#E9AA54]"
              >
                {preset.text}
              </button>
            ))}
          </div>
          {statusError && (
            <div className="mt-1.5 text-[10px] text-[#FCA5A5]">{statusError}</div>
          )}
        </div>
      )}
    </div>
  );
}
