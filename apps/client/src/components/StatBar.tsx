interface StatBarProps {
  label: string;
  value: number; // 0..10
  color?: string;
}

export function StatBar({ label, value, color = '#D92C32' }: StatBarProps) {
  const pct = Math.max(0, Math.min(100, (value / 10) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#F4F0E8]/75">
        <span>{label}</span>
        <span className="font-display font-semibold text-[#F4F0E8]">{value}/10</span>
      </div>
      <div className="h-2 w-full overflow-hidden bg-[#F4F0E8]/12">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
