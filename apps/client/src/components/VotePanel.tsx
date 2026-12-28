import { useEffect, useState } from 'react';
import { AVAILABLE_TRACKS, type RoomState } from '@turbo-rush/shared';
import { getSocket } from '../game/networking/socket';
import { Button } from './Button';

export function VotePanel({
  room,
  playerId,
  isHost,
  isSpectator,
}: {
  room: RoomState;
  playerId: string | null;
  isHost: boolean;
  isSpectator: boolean;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [err, setErr] = useState<string | null>(null);

  const vote = room.vote;

  useEffect(() => {
    if (!vote || !vote.active) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [vote]);

  const startVote = () => {
    setErr(null);
    getSocket().emit('vote:start', (res) => {
      if (!res.ok) setErr(res.error.message);
    });
  };

  const castVote = (optionId: string) => {
    setErr(null);
    getSocket().emit('vote:cast', { optionId }, (res) => {
      if (!res.ok) setErr(res.error.message);
    });
  };

  if (!room.settings.votingEnabled && !vote) return null;

  const remainingSec =
    vote && vote.active ? Math.max(0, Math.ceil((vote.endsAt - nowMs) / 1000)) : 0;
  const myChoice = vote && playerId ? vote.voterChoices[playerId] : undefined;

  return (
    <div
      className="space-y-2.5 rounded-sm border border-[#E9AA54]/30 bg-[#0E1117]/90 p-3"
      data-testid="vote-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-display text-xs font-bold uppercase tracking-widest text-[#E9AA54]">
            Next Touge Vote
          </div>
          {vote?.active && (
            <div className="text-[11px] text-[#F4F0E8]/70">
              Voting closes in <span className="font-mono font-bold text-[#E9AA54]">{remainingSec}s</span>
            </div>
          )}
          {vote && !vote.active && vote.winnerId && (
            <div className="text-[11px] text-emerald-300" data-testid="vote-winner">
              Winner applied to lobby settings!
            </div>
          )}
        </div>
        {isHost && (!vote || !vote.active) && room.settings.votingEnabled && (
          <Button
            variant="secondary"
            size="sm"
            onClick={startVote}
            data-testid="start-vote-btn"
          >
            Start Vote
          </Button>
        )}
      </div>

      {vote && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {vote.options.map((opt) => {
            const count = vote.tally[opt.id] ?? 0;
            const isSelected = myChoice === opt.id;
            const isWinner = !vote.active && vote.winnerId === opt.id;
            const trackEntry = AVAILABLE_TRACKS.find((t) => t.id === opt.trackId);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!vote.active || isSpectator}
                data-testid={`vote-option-${opt.id}`}
                onClick={() => castVote(opt.id)}
                className={`cursor-pointer rounded-sm border p-2 text-left text-xs transition disabled:cursor-not-allowed ${
                  isWinner
                    ? 'border-emerald-400 bg-[#263E34]/80 text-[#F4F0E8]'
                    : isSelected
                      ? 'border-[#E9AA54] bg-[#E9AA54]/20 text-[#F4F0E8]'
                      : 'border-[#F4F0E8]/18 bg-[#15171B] text-[#F4F0E8]/80 hover:border-[#E9AA54]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[11px] font-bold uppercase italic">
                    {trackEntry?.formatLabel ?? opt.trackId}
                  </span>
                  <span className="font-mono rounded-sm bg-[#0F1115] px-1.5 py-0.5 text-[10px] font-bold text-[#E9AA54]">
                    {count} {count === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] capitalize text-[#F4F0E8]/65">
                  {opt.timeOfDay} · {opt.weather.replace('-', ' ')}
                  {opt.trackId === 'kuroyama-pass' ? ` · ${opt.laps} laps` : ' · Sprint'}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {err && <div className="text-[11px] text-[#FCA5A5]">{err}</div>}
    </div>
  );
}
