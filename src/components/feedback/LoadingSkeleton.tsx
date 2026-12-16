import React from 'react';

export type SkeletonVariant = 'grid' | 'panel' | 'table' | 'page';

interface LoadingSkeletonProps {
  count?: number;
  variant?: SkeletonVariant;
}

const ShimmerBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative overflow-hidden rounded-sm bg-[#1A2029] ${className}`}>
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-[#38C8E8]/10 to-transparent" />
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
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5 w-full max-w-md">
            <ShimmerBlock className="h-5 w-48" />
            <ShimmerBlock className="h-3.5 w-72 max-w-full" />
          </div>
          <div className="flex gap-2">
            <ShimmerBlock className="h-9 w-28" />
            <ShimmerBlock className="h-9 w-28" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <ShimmerBlock className="h-11 w-11 shrink-0" />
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
        className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <ShimmerBlock className="h-4 w-44" />
          <ShimmerBlock className="h-6 w-24" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: Math.min(count, 6) }).map((_, i) => (
            <ShimmerBlock key={i} className="h-10 w-full" />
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
        className="rounded-sm bg-[#11151B] border border-[#28313C] overflow-hidden"
      >
        <div className="p-4 border-b border-[#28313C] flex items-center justify-between">
          <ShimmerBlock className="h-4 w-40" />
          <ShimmerBlock className="h-8 w-36" />
        </div>
        <div className="divide-y divide-[#28313C]">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="p-3.5 flex items-center gap-3">
              <ShimmerBlock className="h-9 w-9 shrink-0" />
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
          className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <ShimmerBlock className="h-3 w-12" />
            <ShimmerBlock className="h-4 w-14" />
          </div>
          <ShimmerBlock className="h-16 w-16 mx-auto" />
          <ShimmerBlock className="h-4 w-24 mx-auto" />
          <div className="flex justify-center gap-1.5">
            <ShimmerBlock className="h-4 w-12" />
            <ShimmerBlock className="h-4 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
};
