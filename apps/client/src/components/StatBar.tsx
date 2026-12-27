interface StatBarProps {
  label: string;
  value: number; // 0..10
  color?: string;
}

export function StatBar({ label, value, color = '#00E5FF' }: StatBarProps) {
  const pct = Math.max(0, Math.min(100, (value / 10) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#F5F7FA]/80">
        <span>{label}</span>
        <span className="font-display font-semibold text-[#F5F7FA]">{value}/10</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F5F7FA]/10">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 10px ${color}80` }}
        />
      </div>
    </div>
  );
}
