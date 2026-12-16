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
    container: 'bg-[#11151B]/95 border-emerald-500/45 text-[#F0F2F5]',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-emerald-500',
  },
  error: {
    container: 'bg-[#11151B]/95 border-rose-500/45 text-[#F0F2F5]',
    icon: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-rose-500',
  },
  warning: {
    container: 'bg-[#11151B]/95 border-amber-500/45 text-[#F0F2F5]',
    icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
    accentBar: 'bg-amber-500',
  },
  info: {
    container: 'bg-[#11151B]/95 border-[#38C8E8]/50 text-[#F0F2F5]',
    icon: <Info className="w-4 h-4 text-[#38C8E8] shrink-0 mt-0.5" />,
    accentBar: 'bg-[#38C8E8]',
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notificações do sistema"
      className="fixed top-20 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-sm border shadow-2xl backdrop-blur-md p-3.5 pr-9 animate-toast-in ${style.container}`}
          >
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.accentBar}`} />
            <div className="flex items-start gap-2.5">
              {style.icon}
              <div className="space-y-0.5 min-w-0">
                <p className="font-display text-xs font-bold text-[#F0F2F5] leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[11px] text-[#8793A1] leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fechar notificação"
              className="absolute top-2.5 right-2.5 p-1 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
