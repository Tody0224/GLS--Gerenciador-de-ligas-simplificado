import React from 'react';

interface StatBarProps {
  label: string;
  value: number;
  max?: number;
}

export const StatBar: React.FC<StatBarProps> = ({ label, value, max = 255 }) => {
  const percentage = Math.min(100, Math.round((value / max) * 100));
  const barColor =
    value >= 120
      ? 'bg-emerald-400'
      : value >= 90
      ? 'bg-sky-400'
      : value >= 60
      ? 'bg-amber-400'
      : 'bg-rose-500';

  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-16 font-semibold text-slate-400 uppercase">{label}</span>
      <span className="w-9 text-right font-mono font-bold text-slate-100">{value}</span>
      <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
};
