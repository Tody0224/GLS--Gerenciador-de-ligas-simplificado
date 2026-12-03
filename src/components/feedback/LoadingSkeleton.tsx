import React from 'react';

export type SkeletonVariant = 'grid' | 'panel' | 'table' | 'page';

interface LoadingSkeletonProps {
  count?: number;
  variant?: SkeletonVariant;
}

const ShimmerBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative overflow-hidden rounded-lg bg-slate-800/70 ${className}`}>
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-slate-700/30 to-transparent" />
  </div>
);

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  count = 8,
  variant = 'grid',
}) => {
  if (variant === 'page') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Carregando conteúdo"
        className="space-y-5 py-2"
      >
        <div className="rounded-2xl bg-[#0B1120] border border-slate-800/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5 w-full max-w-md">
            <ShimmerBlock className="h-5 w-48" />
            <ShimmerBlock className="h-3.5 w-72 max-w-full" />
          </div>
          <div className="flex gap-2">
            <ShimmerBlock className="h-9 w-28 rounded-xl" />
            <ShimmerBlock className="h-9 w-28 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-[#0B1120] border border-slate-800/80 p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <ShimmerBlock className="h-11 w-11 rounded-xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <ShimmerBlock className="h-4 w-32" />
                  <ShimmerBlock className="h-3 w-20" />
                </div>
              </div>
              <ShimmerBlock className="h-2.5 w-full" />
              <ShimmerBlock className="h-2.5 w-4/5" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'panel') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl bg-[#0B1120] border border-slate-800/80 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <ShimmerBlock className="h-4 w-44" />
          <ShimmerBlock className="h-6 w-24 rounded-full" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: Math.min(count, 6) }).map((_, i) => (
            <ShimmerBlock key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl bg-[#0B1120] border border-slate-800/80 overflow-hidden"
      >
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
          <ShimmerBlock className="h-4 w-40" />
          <ShimmerBlock className="h-8 w-36 rounded-xl" />
        </div>
        <div className="divide-y divide-slate-800/70">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="p-3.5 flex items-center gap-3">
              <ShimmerBlock className="h-9 w-9 rounded-full shrink-0" />
              <ShimmerBlock className="h-4 w-36" />
              <ShimmerBlock className="h-4 w-20 ml-auto" />
              <ShimmerBlock className="h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-[#0B1120] border border-slate-800/80 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <ShimmerBlock className="h-3 w-12" />
            <ShimmerBlock className="h-4 w-14 rounded-full" />
          </div>
          <ShimmerBlock className="h-16 w-16 rounded-2xl mx-auto" />
          <ShimmerBlock className="h-4 w-24 mx-auto" />
          <div className="flex justify-center gap-1.5">
            <ShimmerBlock className="h-4 w-12 rounded-full" />
            <ShimmerBlock className="h-4 w-12 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
};
