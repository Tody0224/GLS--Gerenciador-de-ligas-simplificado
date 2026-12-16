import React from 'react';

interface GlsSectionHeaderProps {
  code?: string;
  title: string;
  subtitle?: React.ReactNode;
  glyph?: React.ReactNode;
  rightSlot?: React.ReactNode;
  showRainbowRule?: boolean;
}

export const GlsSectionHeader: React.FC<GlsSectionHeaderProps> = ({
  title,
  subtitle,
  glyph,
  rightSlot,
  showRainbowRule = true,
}) => (
  <div className="shrink-0 space-y-2.5">
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2.5">
          {glyph && <span className="text-[#38C8E8] shrink-0">{glyph}</span>}
          <h2 className="font-display text-2xl sm:text-[26px] font-bold text-[#F0F2F5] tracking-tight leading-tight">
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#8793A1] leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {rightSlot && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {rightSlot}
        </div>
      )}
    </div>

    <div className="relative h-px w-full bg-[#28313C]">
      {showRainbowRule && (
        <span className="absolute left-0 top-0 h-[1.5px] w-24 gls-rainbow-line opacity-85" />
      )}
    </div>
  </div>
);

interface GlsHudDividerProps {
  label?: string;
  className?: string;
}

export const GlsHudDivider: React.FC<GlsHudDividerProps> = ({ label, className = '' }) => (
  <div className={`flex items-center gap-3 ${className}`}>
    <span className="w-1.5 h-1.5 bg-[#38C8E8] rotate-45 shrink-0" />
    <span className="h-px flex-1 bg-[#28313C]" />
    {label && (
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8793A1] shrink-0">
        {label}
      </span>
    )}
    <span className="h-px w-10 bg-[#28313C]" />
    <span className="w-1 h-1 border border-[#8793A1] shrink-0" />
  </div>
);

export const GlsGeoLoader: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={`animate-gls-spin text-[#38C8E8] ${className}`}
    aria-hidden="true"
  >
    <circle
      cx="12"
      cy="12"
      r="9"
      stroke="#28313C"
      strokeWidth="1.5"
    />
    <path
      d="M12 3A9 9 0 0 1 21 12"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
    />
    <path
      d="M12 7L16.33 9.5V14.5L12 17L7.67 14.5V9.5L12 7Z"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeOpacity="0.65"
    />
  </svg>
);

export const GlsCornerTicks: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <>
    <span
      className={`pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l transition-colors ${
        active ? 'border-[#38C8E8]' : 'border-[#38C8E8]/40'
      }`}
    />
    <span
      className={`pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r transition-colors ${
        active ? 'border-[#38C8E8]' : 'border-[#38C8E8]/40'
      }`}
    />
    <span
      className={`pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b border-l transition-colors ${
        active ? 'border-[#38C8E8]' : 'border-[#38C8E8]/40'
      }`}
    />
    <span
      className={`pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b border-r transition-colors ${
        active ? 'border-[#38C8E8]' : 'border-[#38C8E8]/40'
      }`}
    />
  </>
);
