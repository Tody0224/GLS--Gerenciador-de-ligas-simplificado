import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  BookOpen,
  Users,
  Trophy,
  MessageSquare,
  UserCircle2,
  LogOut,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import { useRegulationsStore } from '../store/useRegulationsStore';
import { useTeamsStore } from '../store/useTeamsStore';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';
import { useTournamentsStore } from '../store/useTournamentsStore';
import { useFriendlyBattlesStore } from '../store/useFriendlyBattlesStore';
import { useToastStore } from '../store/useToastStore';
import { ChangePasswordModal } from '../features/auth/ChangePasswordModal';
import { FriendlyBattleOverlay } from '../features/social/components/FriendlyBattleOverlay';
import { AsyncStateNotice } from '../components/feedback/AsyncStateNotice';
import { startAccountSync, useAccountSyncStatus } from '../services/storage/accountSync';

export const Layout: React.FC = () => {
  const { session, logout, syncUsersFromStorage, sendPresenceHeartbeat } = useAuthStore();
  const { regulations, activeRegulationId, claimLegacyRegulations, syncTournamentRegulation } = useRegulationsStore();
  const { claimLegacyTeams } = useTeamsStore();
  const { friendships, messages, initSocialForUser } = useSocialStore();
  const {
    syncTournamentsFromServer,
    tournaments,
    syncError,
    pendingTournamentIds,
    pendingTournamentDeleteIds,
  } = useTournamentsStore();
  const friendlyInvites = useFriendlyBattlesStore((s) => s.invites);
  const pushToast = useToastStore((s) => s.pushToast);
  const accountSyncError = useAccountSyncStatus((s) => s.error);
  const isAccountSyncing = useAccountSyncStatus((s) => s.isSyncing);
  const accountHasLoaded = useAccountSyncStatus((s) => s.hasLoaded);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isTeamBuilder = pathname === '/team-builder';
  const isTournaments = pathname === '/campeonatos' || pathname.startsWith('/campeonatos/');

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [showSyncLoading, setShowSyncLoading] = useState(false);
  const hasPendingTournamentSync =
    pendingTournamentIds.length > 0 || pendingTournamentDeleteIds.length > 0;

  useEffect(() => {
    if (!hasPendingTournamentSync) {
      setShowSyncLoading(false);
      return;
    }

    const timeoutId = window.setTimeout(() => setShowSyncLoading(true), 600);
    return () => window.clearTimeout(timeoutId);
  }, [hasPendingTournamentSync]);

  useEffect(() => {
    if (!session?.userId) return;

    claimLegacyRegulations(session.userId);
    claimLegacyTeams(session.userId);
    const stopAccountSync = startAccountSync(session.userId, session.token);
    void sendPresenceHeartbeat();
    void initSocialForUser(session.userId);
    void syncUsersFromStorage();
    void syncTournamentsFromServer();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat();
        void syncUsersFromStorage();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat();
        void initSocialForUser(session.userId);
        void syncUsersFromStorage();
        void syncTournamentsFromServer();
      }
    }, 15000);

    return () => {
      stopAccountSync();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(interval);
    };
  }, [
    session?.userId,
    session?.token,
    claimLegacyRegulations,
    claimLegacyTeams,
    initSocialForUser,
    syncUsersFromStorage,
    sendPresenceHeartbeat,
    syncTournamentsFromServer,
  ]);

  useEffect(() => {
    if (!session?.userId) return;
    for (const tournament of tournaments) {
      syncTournamentRegulation(tournament, session.userId, accountHasLoaded);
    }
  }, [session?.userId, regulations, tournaments, syncTournamentRegulation, accountHasLoaded]);

  const socialBadgeCount = useMemo(() => {
    if (!session?.userId) return 0;
    const unreadMessages = messages.filter(
      (m) => m.recipientId === session.userId && !m.readAt
    ).length;
    const pendingRequests = friendships.filter(
      (f) => f.status === 'pending' && f.addresseeId === session.userId
    ).length;
    const pendingFriendlyInvites = friendlyInvites.filter(
      (inv) => inv.status === 'pending' && inv.targetId === session.userId
    ).length;
    return unreadMessages + pendingRequests + pendingFriendlyInvites;
  }, [session?.userId, messages, friendships, friendlyInvites]);

  const userRegulations = regulations.filter(
    (r) => !r.ownerUserId || r.ownerUserId === session?.userId
  );
  const activeRegulation =
    userRegulations.find((r) => r.id === activeRegulationId) ?? userRegulations[0];

  const handleLogout = () => {
    logout();
    pushToast({
      variant: 'info',
      title: 'Sessão encerrada',
      description: 'Você saiu da sua conta com segurança.',
    });
    navigate('/', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
      isActive
        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;
  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${
      isActive ? 'bg-indigo-600/20 text-indigo-200' : 'text-slate-400 hover:text-white'
    }`;

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#060913] text-slate-100">
      <header className="shrink-0 z-30 border-b border-slate-800/90 bg-[#0B1120]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="shrink-0">
            <NavLink
              to="/regulacoes"
              aria-label="Ir para a página inicial"
              className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center font-display font-extrabold text-white shadow-md shadow-indigo-600/25 group-hover:scale-105 transition-transform">
                GLS
              </div>
              <div className="hidden md:block">
                <h1 className="font-display font-extrabold text-base leading-tight text-white">
                  GLS
                </h1>
                <p className="text-[11px] text-slate-400">Gerenciador de Ligas Simplificado</p>
              </div>
            </NavLink>
          </div>

          <nav
            className="hidden sm:flex items-center gap-1 sm:gap-1.5 overflow-x-auto"
            aria-label="Navegação principal"
          >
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
            <NavLink to="/campeonatos" className={linkClass}>
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Campeonatos</span>
            </NavLink>
            <NavLink to="/amigos" className={linkClass}>
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Amigos</span>
              {socialBadgeCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-4 tabular-nums">
                  {socialBadgeCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-2 text-xs bg-[#060913]/90 border border-slate-800 px-3 py-1.5 rounded-full max-w-[200px] truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-semibold text-white truncate">
                {activeRegulation ? activeRegulation.name : 'Sem regulação'}
              </span>
            </div>

            {session && (
              <div className="flex items-center gap-1.5 bg-[#060913]/90 border border-slate-800 pl-2.5 pr-1.5 py-1 rounded-xl">
                <UserCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-100 max-w-[100px] truncate">
                  {session.username}
                </span>

                <NavLink
                  to="/sobre"
                  title="Apresentação da plataforma"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-slate-800 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </NavLink>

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
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/90 hover:bg-rose-950 text-xs font-medium text-slate-200 hover:text-rose-200 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className={`flex-1 min-h-0 w-full mx-auto pt-3 pb-20 sm:pb-3 flex flex-col overflow-hidden ${
        isTeamBuilder || isTournaments ? '' : 'max-w-7xl px-4 sm:px-6'
      }`}>
        <Outlet />
      </main>

      <nav
        aria-label="Navegação principal mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-1 border-t border-slate-800 bg-[#0B1120]/95 px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-2 shadow-2xl backdrop-blur-md sm:hidden"
      >
        <NavLink to="/regulacoes" className={mobileLinkClass}>
          <ShieldCheck className="h-5 w-5" />
          <span>Regras</span>
        </NavLink>
        <NavLink to="/pokedex" className={mobileLinkClass}>
          <BookOpen className="h-5 w-5" />
          <span>Pokédex</span>
        </NavLink>
        <NavLink to="/team-builder" className={mobileLinkClass}>
          <Users className="h-5 w-5" />
          <span>Equipes</span>
        </NavLink>
        <NavLink to="/campeonatos" className={mobileLinkClass}>
          <Trophy className="h-5 w-5" />
          <span>Torneios</span>
        </NavLink>
        <NavLink to="/amigos" className={mobileLinkClass}>
          <MessageSquare className="h-5 w-5" />
          <span>Amigos</span>
          {socialBadgeCount > 0 && (
            <span className="absolute right-2 top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-4 text-white">
              {socialBadgeCount}
            </span>
          )}
        </NavLink>
      </nav>

      {(accountSyncError || isAccountSyncing || syncError || showSyncLoading) && (
        <div className="fixed bottom-32 right-4 z-40 flex max-w-sm flex-col gap-2 shadow-2xl sm:bottom-14">
          {accountSyncError && <AsyncStateNotice state="error" message={accountSyncError} />}
          {!accountSyncError && isAccountSyncing && <AsyncStateNotice state="loading" message="Sincronizando equipes e regulações..." />}
          {syncError ? (
            <AsyncStateNotice
              state="error"
              message={syncError}
              onRetry={syncTournamentsFromServer}
            />
          ) : showSyncLoading ? (
            <AsyncStateNotice state="loading" message="Salvando alterações..." />
          ) : null}
        </div>
      )}

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      <FriendlyBattleOverlay />
    </div>
  );
};
