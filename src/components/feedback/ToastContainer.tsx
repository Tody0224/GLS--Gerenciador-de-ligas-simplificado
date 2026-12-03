import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Info,
  AlertTriangle,
  X,
} from 'lucide-react';
import { ToastVariant, useToastStore } from '../../store/useToastStore';

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    container: string;
    icon: React.ReactNode;
    accentBar: string;
  }
> = {
  success: {
    container: 'bg-[#0B1120]/95 border-emerald-500/40 text-slate-100',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-emerald-500',
  },
  error: {
    container: 'bg-[#0B1120]/95 border-rose-500/40 text-slate-100',
    icon: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-rose-500',
  },
  warning: {
    container: 'bg-[#0B1120]/95 border-amber-500/40 text-slate-100',
    icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-amber-500',
  },
  info: {
    container: 'bg-[#0B1120]/95 border-indigo-500/40 text-slate-100',
    icon: <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-indigo-500',
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notificações do sistema"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md p-3.5 pr-9 animate-toast-in ${style.container}`}
          >
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.accentBar}`} />
            <div className="flex items-start gap-2.5">
              {style.icon}
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-white leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fechar notificação"
              className="absolute top-2.5 right-2.5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
