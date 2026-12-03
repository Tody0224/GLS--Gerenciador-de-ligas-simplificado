import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  BookOpen,
  Users,
  Trophy,
  MessageSquare,
  UserCircle2,
  LogOut,
  KeyRound,
  Gauge,
} from 'lucide-react';
import { useRegulationsStore } from '../store/useRegulationsStore';
import { useTeamsStore } from '../store/useTeamsStore';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';
import { useTournamentsStore } from '../store/useTournamentsStore';
import { ChangePasswordModal } from '../features/auth/ChangePasswordModal';
import { AsyncStateNotice } from '../components/feedback/AsyncStateNotice';

export const Layout: React.FC = () => {
  const { session, logout, syncUsersFromStorage } = useAuthStore();
  const { regulations, activeRegulationId, claimLegacyRegulations } = useRegulationsStore();
  const { claimLegacyTeams } = useTeamsStore();
  const { friendships, messages, initSocialForUser } = useSocialStore();
  const {
    syncTournamentsFromServer,
    syncError,
    isSyncing,
    pendingTournamentIds,
    pendingTournamentDeleteIds,
  } = useTournamentsStore();
  const navigate = useNavigate();

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [showSyncLoading, setShowSyncLoading] = useState(false);
  const hasPendingTournamentSync =
    pendingTournamentIds.length > 0 || pendingTournamentDeleteIds.length > 0;
  const isTournamentSyncActive = isSyncing || hasPendingTournamentSync;

  useEffect(() => {
    if (!isTournamentSyncActive) {
      setShowSyncLoading(false);
      return;
    }

    const timeoutId = window.setTimeout(() => setShowSyncLoading(true), 500);
    return () => window.clearTimeout(timeoutId);
  }, [isTournamentSyncActive]);

  useEffect(() => {
    if (!session?.userId) return;

    claimLegacyRegulations(session.userId);
    claimLegacyTeams(session.userId);
    void initSocialForUser(session.userId);
    void syncUsersFromStorage();
    void syncTournamentsFromServer();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void initSocialForUser(session.userId);
        void syncUsersFromStorage();
        void syncTournamentsFromServer();
      }
    }, 5000);

    return () => window.clearInterval(interval);
  }, [
    session?.userId,
    claimLegacyRegulations,
    claimLegacyTeams,
    initSocialForUser,
    syncUsersFromStorage,
    syncTournamentsFromServer,
  ]);

  const socialBadgeCount = useMemo(() => {
    if (!session?.userId) return 0;
    const unreadMessages = messages.filter(
      (m) => m.recipientId === session.userId && !m.readAt
    ).length;
    const pendingRequests = friendships.filter(
      (f) => f.status === 'pending' && f.addresseeId === session.userId
    ).length;
    return unreadMessages + pendingRequests;
  }, [session?.userId, messages, friendships]);

  const userRegulations = regulations.filter(
    (r) => !r.ownerUserId || r.ownerUserId === session?.userId
  );
  const activeRegulation =
    userRegulations.find((r) => r.id === activeRegulationId) ?? userRegulations[0];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="shrink-0">
            <NavLink
              to="/regulacoes"
              aria-label="Ir para a página inicial"
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow">
                GLS
              </div>
              <div className="hidden md:block">
                <h1 className="font-bold text-base leading-tight text-white">GLS</h1>
                <p className="text-[11px] text-slate-400">Gerenciador de Ligas Simplificado</p>
              </div>
            </NavLink>
          </div>

          <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto" aria-label="Navegação principal">
            <NavLink to="/regulacoes" className={linkClass}>
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Regulações</span>
            </NavLink>
            <NavLink to="/pokedex" className={linkClass}>
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Pokédex</span>
            </NavLink>
            <NavLink to="/team-builder" className={linkClass}>
              <Users className="w-4 h-4 shrink-0" />
              <span>Equipes</span>
            </NavLink>
            <NavLink to="/speed-tiers" className={linkClass}>
              <Gauge className="w-4 h-4 shrink-0" />
              <span>Faixas de Velocidade</span>
            </NavLink>
            <NavLink to="/campeonatos" className={linkClass}>
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Campeonatos</span>
            </NavLink>
            <NavLink to="/amigos" className={linkClass}>
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Amigos</span>
              {socialBadgeCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-4">
                  {socialBadgeCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-2 text-xs bg-slate-800/80 border border-slate-700 px-3 py-1.5 rounded-full max-w-[200px] truncate">
              <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
              <span className="font-semibold text-white truncate">
                {activeRegulation ? activeRegulation.name : 'Sem regulação'}
              </span>
            </div>

            {session && (
              <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 pl-2.5 pr-1.5 py-1 rounded-xl">
                <UserCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-100 max-w-[100px] truncate">
                  {session.username}
                </span>

                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(true)}
                  title="Alterar senha"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sair da conta"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-950 text-xs font-medium text-slate-200 hover:text-rose-200 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {syncError ? (
          <div className="mb-5">
            <AsyncStateNotice
              state="error"
              message={syncError}
              onRetry={syncTournamentsFromServer}
            />
          </div>
        ) : showSyncLoading ? (
          <div className="mb-5">
            <AsyncStateNotice state="loading" message="Sincronizando campeonatos..." />
          </div>
        ) : null}
        <Outlet />
      </main>

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
};
