export function TurboLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="select-none">
      <div className="flex items-center gap-2.5">
        <span className="inline-block h-2.5 w-8 -skew-x-12 bg-[#D92C32]" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#E9AA54]">
          黒山峠 · MIDNIGHT PASS
        </span>
      </div>
      <h1
        className={`font-display mt-1 font-black italic tracking-tight text-[#F4F0E8] ${
          compact ? 'text-3xl' : 'text-5xl md:text-7xl'
        }`}
        style={{ textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}
      >
        TURBO<span className="text-[#D92C32]">RUSH</span>
      </h1>
      {!compact && (
        <div className="mt-1.5 flex items-center gap-3">
          <span className="h-[2px] w-14 bg-[#D92C32]" />
          <span className="font-display text-xs font-semibold uppercase tracking-[0.35em] text-[#F4F0E8]/75">
            TOUGE STREET RACING
          </span>
        </div>
      )}
    </div>
  );
}
