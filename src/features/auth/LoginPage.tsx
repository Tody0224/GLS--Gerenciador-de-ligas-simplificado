import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  ShieldCheck,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';
import { GlsBrandMark, GlsCornerTicks, GlsGlyphAuth } from '../../components/gls';

type AuthMode = 'login' | 'register';

export const LoginPage: React.FC = () => {
  const { session, login, register } = useAuthStore();
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialMode: AuthMode =
    searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const requested = searchParams.get('mode');
    if (requested === 'register' || requested === 'login') {
      setMode(requested);
    }
  }, [searchParams]);

  const fromLocation = (
    location.state as { from?: { pathname?: string; search?: string } } | null
  )?.from;
  const destination = fromLocation?.pathname
    ? `${fromLocation.pathname}${fromLocation.search ?? ''}`
    : '/regulacoes';

  if (session) {
    return <Navigate to={destination} replace />;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setConfirmPassword('');
  };

  const handleFillDemoAccount = () => {
    setMode('login');
    setUsername('treinador');
    setPassword('1234');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const result =
      mode === 'login'
        ? await login(username, password, rememberMe)
        : await register(username, password, confirmPassword, rememberMe);

    setIsLoading(false);

    if (!result.ok) {
      setError(result.error ?? 'Não foi possível autenticar.');
      return;
    }

    pushToast({
      variant: 'success',
      title: mode === 'login' ? 'Bem-vindo de volta!' : 'Conta criada com sucesso!',
      description: `Conectado como ${username.trim()}.`,
    });

    navigate(destination, { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#080A0E] text-[#F0F2F5] flex flex-col justify-center items-center px-4 py-10 arena-grid-bg">
      <div className="w-full max-w-md space-y-6 animate-gls-fade">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[#8793A1] hover:text-[#F0F2F5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#38C8E8]" />
            <span>Voltar ao início</span>
          </Link>
          <span className="font-mono text-[10px] tracking-[0.16em] text-[#8793A1] uppercase inline-flex items-center gap-1.5">
            <GlsGlyphAuth className="w-3.5 h-3.5 text-[#38C8E8]" />
            AUTH / 001
          </span>
        </div>

        <div className="flex flex-col items-center text-center space-y-1.5">
          <GlsBrandMark size="lg" showText={false} />
          <h1 className="sr-only">GLS</h1>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#8793A1]">
            Gerenciador de Ligas Simplificado
          </p>
        </div>

        <div className="relative gls-panel shadow-2xl overflow-hidden">
          <GlsCornerTicks active />
          <div className="h-[2px] w-full gls-rainbow-line opacity-85" />
          <div className="grid grid-cols-2 border-b border-[#28313C] bg-[#080A0E]/70">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-3.5 text-xs font-mono font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors border-b-2 ${
                mode === 'login'
                  ? 'bg-[#11151B] text-[#38C8E8] border-[#38C8E8]'
                  : 'border-transparent text-[#8793A1] hover:text-[#F0F2F5]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-3.5 text-xs font-mono font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors border-b-2 ${
                mode === 'register'
                  ? 'bg-[#11151B] text-[#38C8E8] border-[#38C8E8]'
                  : 'border-transparent text-[#8793A1] hover:text-[#F0F2F5]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Criar Conta</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-700/70 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-username"
                className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]"
              >
                Nome de Usuário
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#8793A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite seu nome de usuário"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8793A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-10 pr-10 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Mostrar ou ocultar senha"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8793A1] hover:text-[#F0F2F5]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8793A1]"
                >
                  Confirmar Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8793A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita sua senha"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[#8793A1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded-sm border-[#28313C] bg-[#080A0E] text-[#38C8E8] focus:ring-[#38C8E8]"
                />
                <span>Manter conectado</span>
              </label>

              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8793A1]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                SHA-256 Local
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] disabled:opacity-50 text-sm font-semibold text-[#080A0E] transition-colors flex items-center justify-center gap-2"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{isLoading ? 'Entrando...' : 'Entrar no Sistema'}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{isLoading ? 'Criando conta...' : 'Cadastrar e Entrar'}</span>
                </>
              )}
            </button>
          </form>
        </div>

        <div className="gls-panel p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-[#F0F2F5] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Acesso rápido de demonstração</span>
            </p>
            <p className="text-[#8793A1]">
              Usuário: <strong className="text-[#38C8E8] font-mono">treinador</strong> • Senha:{' '}
              <strong className="text-[#38C8E8] font-mono">1234</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillDemoAccount}
            className="px-3 py-1.5 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-mono font-medium text-[#38C8E8] shrink-0 transition-colors"
          >
            Preencher
          </button>
        </div>
      </div>
    </div>
  );
};
