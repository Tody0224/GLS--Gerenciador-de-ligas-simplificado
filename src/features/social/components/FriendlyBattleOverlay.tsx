import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Swords,
  ChevronUp,
  Loader2,
  AlertCircle,
  Check,
  Play,
  X,
  Users,
  ShieldCheck,
  SlidersHorizontal,
  Eye,
} from 'lucide-react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useTeamsStore } from '../../../store/useTeamsStore';
import { useSocialStore } from '../../../store/useSocialStore';
import {
  getFriendlyChallengeOfflineError,
  isTrainerOnline,
  sortFriendsByOnlineAndName,
  validateTeamForFriendlyCustomRules,
  validateTeamForFriendlyRegulation,
} from '../../../domain/friendlyBattleRules';
import {
  formatFriendlyBattleLabel,
  useFriendlyBattlesStore,
} from '../../../store/useFriendlyBattlesStore';
import { ShowdownBattleModal } from '../../tournaments/components/ShowdownBattleModal';
import { FriendlyBattleInviteModal } from './FriendlyBattleInviteModal';

export const FriendlyBattleOverlay: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const users = useAuthStore((s) => s.users);
  const onlineUserIds = useAuthStore((s) => s.onlineUserIds);
  const syncUsersFromStorage = useAuthStore((s) => s.syncUsersFromStorage);
  const sendPresenceHeartbeat = useAuthStore((s) => s.sendPresenceHeartbeat);
  const teams = useTeamsStore((s) => s.teams);
  const friendships = useSocialStore((s) => s.friendships);
  const {
    invites,
    spectatableBattles,
    activeArena,
    syncFriendlyBattles,
    openInviteModal,
    acceptFriendlyInvite,
    joinFriendlyBattle,
    spectateFriendlyBattle,
    declineFriendlyInvite,
    closeArena,
    resetForLogout,
  } = useFriendlyBattlesStore();

  const [isDockOpen, setIsDockOpen] = useState(false);
  const [quickNick, setQuickNick] = useState('');
  const [quickChallengeError, setQuickChallengeError] = useState<string | null>(null);
  const [friendFilter, setFriendFilter] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [errorByInviteId, setErrorByInviteId] = useState<Record<string, string>>({});

  const seenIncomingIdsRef = useRef<Set<string>>(new Set());

  const currentUserId = session?.userId ?? '';
  const authToken = session?.token;

  useEffect(() => {
    if (!currentUserId || !authToken) {
      resetForLogout();
      seenIncomingIdsRef.current.clear();
      setIsDockOpen(false);
      return;
    }

    void syncFriendlyBattles();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFriendlyBattles();
      }
    }, 5000);

    return () => window.clearInterval(interval);
  }, [currentUserId, authToken, syncFriendlyBattles, resetForLogout]);

  useEffect(() => {
    if (!isDockOpen) {
      setQuickChallengeError(null);
      return;
    }
    if (!currentUserId) return;
    void useSocialStore.getState().initSocialForUser(currentUserId);
    void sendPresenceHeartbeat();
    void syncUsersFromStorage();

    const presenceInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncUsersFromStorage();
      }
    }, 5000);

    return () => window.clearInterval(presenceInterval);
  }, [isDockOpen, currentUserId, syncUsersFromStorage, sendPresenceHeartbeat]);

  const availableTeams = useMemo(() => {
    return teams
      .filter((t) => !t.ownerUserId || t.ownerUserId === currentUserId)
      .filter((t) => t.members.some(Boolean));
  }, [teams, currentUserId]);

  useEffect(() => {
    if (availableTeams.length > 0 && !availableTeams.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(availableTeams[0].id);
    }
  }, [availableTeams, selectedTeamId]);

  const selectedAcceptTeam = useMemo(
    () => availableTeams.find((t) => t.id === selectedTeamId) ?? null,
    [availableTeams, selectedTeamId]
  );

  const incomingInvites = useMemo(() => {
    if (!currentUserId) return [];
    return invites.filter(
      (inv) => inv.status === 'pending' && inv.targetId === currentUserId
    );
  }, [invites, currentUserId]);

  const ongoingInvites = useMemo(() => {
    if (!currentUserId) return [];
    return invites.filter(
      (inv) =>
        (inv.status === 'pending' && inv.challengerId === currentUserId) ||
        inv.status === 'ready' ||
        inv.status === 'active'
    );
  }, [invites, currentUserId]);

  const friendsList = useMemo(() => {
    if (!currentUserId) return [];
    const byUserId = new Map<string, { userId: string; username: string }>();
    for (const f of friendships) {
      if (
        f.status !== 'accepted' ||
        (f.requesterId !== currentUserId && f.addresseeId !== currentUserId)
      ) {
        continue;
      }
      const friendId = f.requesterId === currentUserId ? f.addresseeId : f.requesterId;
      const friendUsername =
        f.requesterId === currentUserId ? f.addresseeUsername : f.requesterUsername;
      if (!byUserId.has(friendId)) {
        byUserId.set(friendId, { userId: friendId, username: friendUsername });
      }
    }
    return sortFriendsByOnlineAndName(Array.from(byUserId.values()), (userId) =>
      isTrainerOnline(userId, onlineUserIds, users, currentUserId)
    );
  }, [friendships, currentUserId, onlineUserIds, users]);

  const spectatableByFriendId = useMemo(() => {
    const map = new Map<string, (typeof spectatableBattles)[number]>();
    for (const battle of spectatableBattles) {
      if (!map.has(battle.challengerId)) map.set(battle.challengerId, battle);
      if (!map.has(battle.targetId)) map.set(battle.targetId, battle);
    }
    return map;
  }, [spectatableBattles]);

  const filteredFriendsList = useMemo(() => {
    const query = friendFilter.trim().toLowerCase();
    if (!query) return friendsList;
    return friendsList.filter((friend) =>
      friend.username.toLowerCase().includes(query)
    );
  }, [friendsList, friendFilter]);

  // Abre a aba automaticamente apenas quando chega um novo convite recebido
  useEffect(() => {
    let hasNew = false;
    for (const inv of incomingInvites) {
      if (!seenIncomingIdsRef.current.has(inv.id)) {
        seenIncomingIdsRef.current.add(inv.id);
        hasNew = true;
      }
    }
    if (hasNew && !activeArena) {
      setIsDockOpen(true);
    }
  }, [incomingInvites, activeArena]);

  const handleQuickChallengeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickNick.trim();
    if (cleaned) {
      const normalized = cleaned.toLowerCase();
      const matched = users.find(
        (u) =>
          u.id !== currentUserId &&
          (u.normalizedUsername || u.username.toLowerCase()) === normalized
      );
      if (matched && !isTrainerOnline(matched.id, onlineUserIds, users, currentUserId)) {
        setQuickChallengeError(getFriendlyChallengeOfflineError(matched.username));
        return;
      }
    }
    setQuickChallengeError(null);
    openInviteModal(cleaned ? { username: cleaned } : undefined);
    setQuickNick('');
  };

  const handleAcceptIncoming = async (inviteId: string) => {
    const team = selectedAcceptTeam;
    if (!team) {
      setErrorByInviteId((prev) => ({
        ...prev,
        [inviteId]: 'Monte uma equipe no Team Builder antes de aceitar.',
      }));
      return;
    }

    setBusyInviteId(inviteId);
    setErrorByInviteId((prev) => {
      const next = { ...prev };
      delete next[inviteId];
      return next;
    });

    const result = await acceptFriendlyInvite({ inviteId, teamSnapshot: team });
    setBusyInviteId(null);

    if (!result.ok) {
      setErrorByInviteId((prev) => ({
        ...prev,
        [inviteId]: result.error || 'Não foi possível aceitar o convite.',
      }));
    } else {
      setIsDockOpen(false);
    }
  };

  const handleJoinOngoing = async (inviteId: string) => {
    setBusyInviteId(inviteId);
    const result = await joinFriendlyBattle({ inviteId });
    setBusyInviteId(null);
    if (!result.ok) {
      setErrorByInviteId((prev) => ({
        ...prev,
        [inviteId]: result.error || 'Não foi possível abrir a arena.',
      }));
    } else {
      setIsDockOpen(false);
    }
  };

  const handleSpectateBattle = async (inviteId: string) => {
    setBusyInviteId(inviteId);
    const result = await spectateFriendlyBattle(inviteId);
    setBusyInviteId(null);
    if (!result.ok) {
      setErrorByInviteId((prev) => ({
        ...prev,
        [inviteId]: result.error || 'Não foi possível assistir à batalha.',
      }));
    } else {
      setIsDockOpen(false);
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    setBusyInviteId(inviteId);
    await declineFriendlyInvite(inviteId);
    setBusyInviteId(null);
  };

  if (!session) return null;

  const incomingCount = incomingInvites.length;
  const activeCount = ongoingInvites.length;
  const spectatableCount = spectatableBattles.length;

  return (
    <>
      {/* Aba retrátil destacada no canto inferior direito */}
      {!activeArena && (
        <div className="fixed bottom-[4.6rem] right-3 lg:bottom-0 lg:right-4 z-40 flex flex-col items-end">
          <div
            className={`overflow-hidden bg-[#11151B] border border-[#28313C] border-t-2 border-t-[#38C8E8] shadow-2xl transition-[width,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-sm lg:rounded-b-none lg:border-b-0 ${
              isDockOpen
                ? 'w-[calc(100vw-1.5rem)] sm:w-[400px]'
                : 'w-[264px] sm:w-80'
            }`}
          >
            <div className="h-[2px] w-full gls-rainbow-line opacity-80" />
            {/* Barra superior destacada (sempre visível para abrir/recolher) */}
            <button
              type="button"
              onClick={() => setIsDockOpen((prev) => !prev)}
              aria-expanded={isDockOpen}
              className="w-full h-14 px-4 bg-[#080A0E] hover:bg-[#1A2029] flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38C8E8]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex items-center justify-center w-9 h-9 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 shrink-0">
                  <Swords className="w-5 h-5 text-[#38C8E8]" />
                  {incomingCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 ring-2 ring-[#080A0E] animate-pulse" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#F0F2F5] tracking-tight truncate">
                      Batalha Amistosa
                    </span>
                    {incomingCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-sm bg-rose-500 text-white font-mono text-[10px] font-bold tabular-nums">
                        {incomingCount} novo{incomingCount > 1 ? 's' : ''}
                      </span>
                    ) : activeCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-sm bg-[#38C8E8] text-[#080A0E] font-mono text-[10px] font-bold tabular-nums">
                        {activeCount}
                      </span>
                    ) : spectatableCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-sm bg-emerald-500/90 text-white font-mono text-[10px] font-bold tabular-nums">
                        {spectatableCount} ao vivo
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-medium text-[#8793A1] truncate">
                    Desafiar amigo ou por nick
                  </p>
                </div>
              </div>

              <ChevronUp
                className={`w-5 h-5 text-[#38C8E8] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isDockOpen ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>

            {/* Conteúdo retrátil com animação fluida de baixo para cima */}
            <div
              aria-hidden={!isDockOpen}
              className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isDockOpen
                  ? 'grid-rows-[1fr] opacity-100 visible'
                  : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className={`border-t border-[#28313C] bg-[#11151B] max-h-[68vh] sm:max-h-[470px] overflow-y-auto p-4 space-y-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isDockOpen ? 'translate-y-0' : 'translate-y-4'
                  }`}
                >
                <button
                  type="button"
                  onClick={() => openInviteModal()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] font-mono text-xs uppercase tracking-wider font-bold text-[#080A0E] transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  <span>Nova Batalha (Regulamento & Regras)</span>
                </button>

                {/* Desafiar rápido por nick */}
                <form onSubmit={handleQuickChallengeSubmit} className="space-y-1.5">
                  <label
                    htmlFor="dock-friendly-nick"
                    className="block font-mono text-[10px] uppercase tracking-wider font-semibold text-[#8793A1]"
                  >
                    Atalho rápido por nick
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="dock-friendly-nick"
                      type="text"
                      value={quickNick}
                      onChange={(e) => {
                        setQuickNick(e.target.value);
                        if (quickChallengeError) setQuickChallengeError(null);
                      }}
                      placeholder="Nick do treinador..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/60"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#1A2029] hover:bg-[#38C8E8] border border-[#28313C] hover:border-[#38C8E8] font-mono text-[11px] uppercase tracking-wider font-bold text-[#F0F2F5] hover:text-[#080A0E] transition-colors shrink-0"
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>Desafiar</span>
                    </button>
                  </div>
                  {quickChallengeError && (
                    <p className="text-[11px] text-rose-300 flex items-center gap-1 pt-0.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                      <span>{quickChallengeError}</span>
                    </p>
                  )}
                </form>

                {/* Convites recebidos */}
                {incomingInvites.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#28313C]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-rose-300">
                        Convites Recebidos ({incomingInvites.length})
                      </span>
                    </div>

                    {availableTeams.length === 0 ? (
                      <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-800/50 rounded-sm p-2.5">
                        Monte uma equipe para aceitar.{' '}
                        <Link
                          to="/team-builder"
                          onClick={() => setIsDockOpen(false)}
                          className="underline font-bold"
                        >
                          Ir ao Team Builder
                        </Link>
                      </p>
                    ) : (
                      <div className="space-y-1">
                        <label
                          htmlFor="dock-accept-team"
                          className="block font-mono text-[10px] uppercase tracking-wider text-[#8793A1]"
                        >
                          Equipe para aceitar:
                        </label>
                        <select
                          id="dock-accept-team"
                          value={selectedTeamId}
                          onChange={(e) => setSelectedTeamId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                        >
                          {availableTeams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.members.filter(Boolean).length}/6)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-2">
                      {incomingInvites.map((inv) => {
                        const isBusy = busyInviteId === inv.id;
                        const localIssues = selectedAcceptTeam
                          ? [
                              ...validateTeamForFriendlyRegulation(
                                selectedAcceptTeam,
                                inv.regulation
                              ),
                              ...validateTeamForFriendlyCustomRules(
                                selectedAcceptTeam,
                                inv.customRules
                              ),
                            ]
                          : [];

                        return (
                          <div
                            key={inv.id}
                            className="rounded-sm bg-[#080A0E] border border-[#38C8E8]/45 p-3 space-y-2"
                          >
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs font-bold text-[#F0F2F5] truncate">
                                {inv.challengerUsername} te desafiou
                              </p>
                              <p className="font-mono text-[11px] text-[#8793A1]">
                                {formatFriendlyBattleLabel(inv.battleFormat, {
                                  regulationName: inv.regulationName,
                                  customRules: inv.customRules,
                                })}
                              </p>
                              {inv.regulationName && (
                                <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-sm mr-1">
                                  <ShieldCheck className="w-3 h-3 shrink-0" />
                                  <span>{inv.regulationName}</span>
                                </p>
                              )}
                              {inv.customRules?.length > 0 && (
                                <p className="text-[10px] text-[#8793A1] flex items-start gap-1">
                                  <SlidersHorizontal className="w-3 h-3 shrink-0 mt-0.5 text-[#38C8E8]" />
                                  <span className="line-clamp-2">
                                    {inv.customRules.join(', ')}
                                  </span>
                                </p>
                              )}
                            </div>

                            {(errorByInviteId[inv.id] || localIssues[0]) && (
                              <div className="rounded-sm bg-rose-950/70 border border-rose-800/80 px-2 py-1.5 text-[11px] text-rose-200 flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                                <span>{errorByInviteId[inv.id] || localIssues[0]}</span>
                              </div>
                            )}

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy || availableTeams.length === 0 || localIssues.length > 0}
                                onClick={() => void handleAcceptIncoming(inv.id)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-white transition-colors"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                <span>Aceitar</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeclineInvite(inv.id)}
                                className="px-2.5 py-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:bg-rose-950 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1] hover:text-rose-200 transition-colors"
                              >
                                Recusar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Batalhas enviadas / em andamento */}
                {ongoingInvites.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#28313C]">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#38C8E8]">
                      Salas e Convites ({ongoingInvites.length})
                    </span>
                    <div className="space-y-1.5">
                      {ongoingInvites.map((inv) => {
                        const opponentName =
                          inv.challengerId === currentUserId
                            ? inv.targetUsername
                            : inv.challengerUsername;
                        const isBusy = busyInviteId === inv.id;

                        return (
                          <div
                            key={inv.id}
                            className="rounded-sm bg-[#080A0E] border border-[#28313C] p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#F0F2F5] truncate">
                                vs {opponentName}
                              </p>
                              <p className="font-mono text-[11px] text-[#8793A1] truncate">
                                {formatFriendlyBattleLabel(inv.battleFormat, {
                                  regulationName: inv.regulationName,
                                  customRules: inv.customRules,
                                })}{' '}
                                · {inv.status === 'pending' ? 'Aguardando' : 'Arena pronta'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleJoinOngoing(inv.id)}
                                title="Abrir arena"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] disabled:opacity-50 font-mono text-[10px] uppercase tracking-wider font-bold text-[#080A0E]"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Play className="w-3 h-3" />
                                )}
                                <span>Abrir</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeclineInvite(inv.id)}
                                title="Cancelar convite"
                                className="p-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:bg-rose-950 text-[#8793A1] hover:text-rose-200"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Batalhas amistosas de amigos ao vivo para assistir */}
                {spectatableBattles.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#28313C]">
                    <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Amigos ao Vivo ({spectatableBattles.length})</span>
                    </span>
                    <div className="space-y-1.5">
                      {spectatableBattles.map((battle) => {
                        const isBusy = busyInviteId === battle.id;
                        return (
                          <div
                            key={battle.id}
                            className="rounded-sm bg-[#080A0E] border border-emerald-500/35 p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#F0F2F5] truncate">
                                {battle.challengerUsername} vs {battle.targetUsername}
                              </p>
                              <p className="font-mono text-[11px] text-[#8793A1] truncate">
                                {formatFriendlyBattleLabel(battle.battleFormat, {
                                  regulationName: battle.regulationName,
                                  customRules: battle.customRules,
                                })}
                                {(battle.scoreA > 0 || battle.scoreB > 0) && (
                                  <> · Placar {battle.scoreA}×{battle.scoreB}</>
                                )}
                              </p>
                              {errorByInviteId[battle.id] && (
                                <p className="text-[10px] text-rose-300 mt-0.5">
                                  {errorByInviteId[battle.id]}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSpectateBattle(battle.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-mono text-[10px] uppercase tracking-wider font-bold text-white shrink-0"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                              <span>Assistir</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Atalho rápido para desafiar amigos */}
                <div className="space-y-2 pt-2 border-t border-[#28313C]">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#8793A1] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Amigos ({friendsList.length})</span>
                    </span>
                    <Link
                      to="/amigos"
                      onClick={() => setIsDockOpen(false)}
                      className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#38C8E8] hover:underline"
                    >
                      Ver chat
                    </Link>
                  </div>

                  {friendsList.length === 0 ? (
                    <p className="text-[11px] text-[#8793A1]">
                      Use o botão acima para desafiar qualquer treinador pelo nick.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {friendsList.length > 6 && (
                        <input
                          type="text"
                          value={friendFilter}
                          onChange={(e) => setFriendFilter(e.target.value)}
                          placeholder="Filtrar amigo na lista..."
                          aria-label="Filtrar amigos na batalha amistosa"
                          className="w-full px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/60"
                        />
                      )}
                      {filteredFriendsList.length === 0 ? (
                        <p className="text-[11px] text-[#8793A1]">
                          Nenhum amigo encontrado com esse nome.
                        </p>
                      ) : (
                        <div
                          data-testid="friendly-dock-friends-list"
                          className="max-h-60 overflow-y-auto pr-1 space-y-1"
                        >
                          {filteredFriendsList.map((friend) => {
                            const friendIsOnline = isTrainerOnline(
                              friend.userId,
                              onlineUserIds,
                              users,
                              currentUserId
                            );
                            const liveBattle = spectatableByFriendId.get(friend.userId);
                            return (
                              <div
                                key={friend.userId}
                                data-testid="friendly-dock-friend-row"
                                data-online={friendIsOnline ? 'true' : 'false'}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm hover:bg-[#1A2029]/70 transition-colors"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    title={friendIsOnline ? 'Online' : 'Offline'}
                                    aria-label={
                                      friendIsOnline
                                        ? `${friend.username} online`
                                        : `${friend.username} offline`
                                    }
                                    className={`w-2 h-2 shrink-0 ${
                                      friendIsOnline ? 'bg-emerald-400' : 'bg-[#8793A1]/50'
                                    }`}
                                  />
                                  <span
                                    className={`text-xs font-medium truncate ${
                                      friendIsOnline ? 'text-[#F0F2F5]' : 'text-[#8793A1]'
                                    }`}
                                  >
                                    {friend.username}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {liveBattle && (
                                    <button
                                      type="button"
                                      disabled={busyInviteId === liveBattle.id}
                                      title={`Assistir batalha de ${friend.username}`}
                                      onClick={() => void handleSpectateBattle(liveBattle.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-sm font-mono text-[10px] uppercase tracking-wider font-semibold bg-emerald-600/90 hover:bg-emerald-500 text-white transition-colors"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Assistir</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={!friendIsOnline}
                                    title={
                                      friendIsOnline
                                        ? `Desafiar ${friend.username} para batalha amistosa`
                                        : `${friend.username} está offline — só é possível desafiar treinadores online`
                                    }
                                    onClick={() =>
                                      openInviteModal({
                                        username: friend.username,
                                        userId: friend.userId,
                                      })
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-mono text-[10px] uppercase tracking-wider font-semibold transition-colors ${
                                      friendIsOnline
                                        ? 'bg-[#1A2029] border border-[#28313C] hover:bg-[#38C8E8] hover:border-[#38C8E8] text-[#F0F2F5] hover:text-[#080A0E]'
                                        : 'bg-[#1A2029]/40 border border-[#28313C]/50 text-[#8793A1]/60 cursor-not-allowed opacity-60'
                                    }`}
                                  >
                                    <Swords className="w-3 h-3" />
                                    <span>{friendIsOnline ? 'Batalhar' : 'Offline'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de envio de convite (por nick ou amigo) */}
      <FriendlyBattleInviteModal />

      {/* Arena Showdown para batalha amistosa ativa */}
      {activeArena && currentUserId && (
        <ShowdownBattleModal
          isOpen={true}
          tournamentId="friendly"
          matchId={activeArena.inviteId}
          battleUrl={activeArena.battleUrl}
          mode={activeArena.mode ?? 'player'}
          currentUserId={currentUserId}
          playerAName={activeArena.playerAName}
          playerBName={activeArena.playerBName}
          seriesFormat="MD1"
          initialScoreA={activeArena.initialScoreA ?? 0}
          initialScoreB={activeArena.initialScoreB ?? 0}
          isFriendly={true}
          formatLabel={activeArena.formatLabel}
          statusUrl={`/api/friendly-battles/${encodeURIComponent(activeArena.inviteId)}/status`}
          leaveUrl={`/api/friendly-battles/${encodeURIComponent(activeArena.inviteId)}/leave`}
          authToken={authToken}
          onClose={closeArena}
          onSyncRequired={syncFriendlyBattles}
        />
      )}
    </>
  );
};
