import React, { useEffect, useState } from 'react';
import { X, KeyRound, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { GlsCornerTicks } from '../../components/gls';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const { session, changePassword } = useAuthStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswords(false);
      setError('');
      setSuccess(false);
    }
  }, [isOpen]);

  if (!isOpen || !session) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    setIsSubmitting(true);

    const res = await changePassword(currentPassword, newPassword, confirmNewPassword);
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? 'Erro ao alterar senha.');
      return;
    }

    setSuccess(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md h-[570px] max-h-[92vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <GlsCornerTicks active />
        <div className="h-[2px] w-full gls-rainbow-line opacity-80" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#38C8E8]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#F0F2F5]">Alterar Senha</h3>
              <p className="font-mono text-[11px] text-[#8793A1]">Conta: {session.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 rounded-sm bg-emerald-950/70 border border-emerald-800 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Senha alterada com sucesso!</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]">
              Senha Atual
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]">
              Nova Senha
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]">
              Confirmar Nova Senha
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-[#8793A1] hover:text-[#F0F2F5]"
          >
            {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}</span>
          </button>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#28313C]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-sm text-xs font-medium text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] disabled:opacity-50 text-xs font-semibold text-[#080A0E]"
            >
              {isSubmitting ? 'Salvando...' : 'Atualizar Senha'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
