import React, { useState } from 'react';
import { GlsGeoLoader } from '../gls';

interface AsyncStateNoticeProps {
  state: 'loading' | 'error';
  message: string;
  onRetry?: () => void | Promise<void>;
}

export const AsyncStateNotice: React.FC<AsyncStateNoticeProps> = ({
  state,
  message,
  onRetry,
}) => {
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = async () => {
    if (!onRetry || isRetrying) return;
    setIsRetrying(true);
    try {
      await onRetry();
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div
      role={state === 'error' ? 'alert' : 'status'}
      aria-live={state === 'error' ? 'assertive' : 'polite'}
      className={`flex flex-wrap items-center justify-center gap-3 rounded-sm border p-3.5 text-xs sm:text-sm ${
        state === 'error'
          ? 'border-rose-700/70 bg-rose-950/60 text-rose-200'
          : 'border-[#28313C] bg-[#11151B] text-[#F0F2F5]'
      }`}
    >
      {state === 'loading' && <GlsGeoLoader className="w-4 h-4 shrink-0" />}
      <span>{message}</span>
      {state === 'error' && onRetry && (
        <button
          type="button"
          onClick={() => void handleRetry()}
          disabled={isRetrying}
          className="rounded-sm border border-rose-700/80 px-3 py-1.5 text-xs font-mono font-semibold text-rose-100 transition-colors hover:bg-rose-900/50 disabled:cursor-wait disabled:opacity-60"
        >
          {isRetrying ? 'Tentando novamente...' : 'Tentar novamente'}
        </button>
      )}
    </div>
  );
};
