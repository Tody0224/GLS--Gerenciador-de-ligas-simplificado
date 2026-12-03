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
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col justify-center items-center px-4 py-10 arena-grid-bg">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao início</span>
          </Link>
        </div>

        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center font-display font-extrabold text-xl text-white shadow-lg shadow-indigo-600/30 mx-auto">
            GLS
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white tracking-tight">
            GLS
          </h1>
          <p className="text-xs text-slate-400">
            Gerenciador de Ligas Simplificado
          </p>
        </div>

        <div className="gls-panel shadow-2xl overflow-hidden">
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#060913]/60">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-3.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                mode === 'login'
                  ? 'bg-[#0B1120] text-indigo-400 border-b-2 border-indigo-500'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-3.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                mode === 'register'
                  ? 'bg-[#0B1120] text-indigo-400 border-b-2 border-indigo-500'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Criar Conta</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-username"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Nome de Usuário
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite seu nome de usuário"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#060913] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Mostrar ou ocultar senha"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Confirmar Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita sua senha"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-700 bg-[#060913] text-indigo-600 focus:ring-indigo-500"
                />
                <span>Manter conectado</span>
              </label>

              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                SHA-256 Local
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition-colors flex items-center justify-center gap-2"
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
            <p className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Acesso rápido de demonstração</span>
            </p>
            <p className="text-slate-400">
              Usuário: <strong className="text-indigo-300 font-mono">treinador</strong> • Senha:{' '}
              <strong className="text-indigo-300 font-mono">1234</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillDemoAccount}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-indigo-300 shrink-0 transition-colors"
          >
            Preencher
          </button>
        </div>
      </div>
    </div>
  );
};
