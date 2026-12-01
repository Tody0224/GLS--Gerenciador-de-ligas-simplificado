import React from 'react';

export const LoadingSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-36 rounded-xl bg-slate-900 border border-slate-800 animate-pulse p-4" />
      ))}
    </div>
  );
};
