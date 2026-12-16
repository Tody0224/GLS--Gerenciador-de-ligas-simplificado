import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  UserPlus,
  Users,
  Check,
  X,
  Send,
  Search,
  Trash2,
  UserMinus,
  ShieldCheck,
  Trophy,
  Paperclip,
  ArrowLeft,
  CheckCheck,
  Download,
  ExternalLink,
  Clock,
  Swords,
  Play,
  Loader2,
  Eye,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import {
  buildConversationId,
  useSocialStore,
} from '../../store/useSocialStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTournamentsStore } from '../../store/useTournamentsStore';
import { useTeamsStore } from '../../store/useTeamsStore';
import {
  formatFriendlyBattleLabel,
  useFriendlyBattlesStore,
} from '../../store/useFriendlyBattlesStore';
import {
  ChatAttachment,
  FriendContactView,
} from '../../domain/models/social';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { isTrainerOnline } from '../../domain/friendlyBattleRules';
import { GlsCornerTicks, GlsGlyphSocial, GlsSectionHeader } from '../../components/gls';

function formatMessageTime(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatMessageDateLabel(iso: string): string {
  try {
    const date = new Date(iso);
    const today = new Date();
    const isToday =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();

    if (isToday) return 'Hoje';
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function getInitials(username: string): string {
  return username.slice(0, 2).toUpperCase();
}

export const AmigosPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const users = useAuthStore((s) => s.users);
  const onlineUserIds = useAuthStore((s) => s.onlineUserIds);

  const {
    friendships,
    messages,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
    sendMessage,
    markConversationAsRead,
    clearConversation,
  } = useSocialStore();

  const { regulations, addRegulation, setActiveRegulationId } = useRegulationsStore();
  const { tournaments } = useTournamentsStore();
  const teams = useTeamsStore((s) => s.teams);
  const {
    invites: friendlyInvites,
    spectatableBattles,
    openInviteModal: openFriendlyInviteModal,
    acceptFriendlyInvite,
    joinFriendlyBattle,
    spectateFriendlyBattle,
    declineFriendlyInvite,
  } = useFriendlyBattlesStore();

  const [sidebarTab, setSidebarTab] = useState<'friends' | 'requests'>('friends');
  const [addFriendInput, setAddFriendInput] = useState('');
  const [friendFilter, setFriendFilter] = useState('');
  const [requestFeedback, setRequestFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [friendlyFeedback, setFriendlyFeedback] = useState<string | null>(null);
  const [busyFriendlyId, setBusyFriendlyId] = useState<string | null>(null);
  const [quickAcceptTeamId, setQuickAcceptTeamId] = useState('');

  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [draftMessage, setDraftMessage] = useState('');
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [importedMsgIds, setImportedMsgIds] = useState<Record<string, boolean>>({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const currentUserId = session?.userId ?? '';

  useEffect(() => {
    useAuthStore.getState().syncUsersFromStorage();
  }, []);

  // Lista de amigos aceitos enriquecida com última mensagem e contagem de não lidas
  const friendsList = useMemo<FriendContactView[]>(() => {
    if (!currentUserId) return [];

    const accepted = friendships.filter(
      (f) =>
        f.status === 'accepted' &&
        (f.requesterId === currentUserId || f.addresseeId === currentUserId)
    );

    const views: FriendContactView[] = accepted.map((f) => {
      const isRequester = f.requesterId === currentUserId;
      const friendUserId = isRequester ? f.addresseeId : f.requesterId;
      const friendUsername = isRequester ? f.addresseeUsername : f.requesterUsername;

      const convId = buildConversationId(currentUserId, friendUserId);
      const convMessages = messages.filter((m) => m.conversationId === convId);
      const lastMessage =
        convMessages.length > 0 ? convMessages[convMessages.length - 1] : null;
      const unreadCount = convMessages.filter(
        (m) => m.recipientId === currentUserId && !m.readAt
      ).length;

      return {
        friendshipId: f.id,
        friendUserId,
        friendUsername,
        since: f.updatedAt,
        lastMessage,
        unreadCount,
      };
    });

    return views.sort((a, b) => {
      const timeA = a.lastMessage ? Date.parse(a.lastMessage.createdAt) : Date.parse(a.since);
      const timeB = b.lastMessage ? Date.parse(b.lastMessage.createdAt) : Date.parse(b.since);
      return timeB - timeA;
    });
  }, [friendships, messages, currentUserId]);

  const filteredFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase();
    if (!q) return friendsList;
    return friendsList.filter((f) => f.friendUsername.toLowerCase().includes(q));
  }, [friendsList, friendFilter]);

  // Solicitações recebidas e enviadas
  const incomingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.addresseeId === currentUserId
      ),
    [friendships, currentUserId]
  );

  const outgoingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.requesterId === currentUserId
      ),
    [friendships, currentUserId]
  );

  // Sugestões de treinadores cadastrados que ainda não são amigos
  const trainerSuggestions = useMemo(() => {
    const q = addFriendInput.trim().toLowerCase();
    if (!q) return [];

    const relatedIds = new Set<string>([currentUserId]);
    for (const f of friendships) {
      if (f.requesterId === currentUserId) relatedIds.add(f.addresseeId);
      if (f.addresseeId === currentUserId) relatedIds.add(f.requesterId);
    }

    return users
      .filter(
        (u) =>
          !relatedIds.has(u.id) && u.normalizedUsername.includes(q)
      )
      .slice(0, 5);
  }, [addFriendInput, users, friendships, currentUserId]);

  // Seleciona automaticamente o primeiro amigo se nenhum estiver selecionado
  useEffect(() => {
    if (friendsList.length === 0) {
      setSelectedFriendId(null);
      return;
    }
    const stillExists = friendsList.some((f) => f.friendUserId === selectedFriendId);
    if (!stillExists) {
      setSelectedFriendId(friendsList[0].friendUserId);
    }
  }, [friendsList, selectedFriendId]);

  const activeFriend = useMemo(
    () => friendsList.find((f) => f.friendUserId === selectedFriendId) ?? null,
    [friendsList, selectedFriendId]
  );
  const activeFriendOnline = activeFriend
    ? isTrainerOnline(activeFriend.friendUserId, onlineUserIds, users, currentUserId)
    : false;

  const activeConversationMessages = useMemo(() => {
    if (!currentUserId || !activeFriend) return [];
    const convId = buildConversationId(currentUserId, activeFriend.friendUserId);
    return messages.filter((m) => m.conversationId === convId);
  }, [messages, currentUserId, activeFriend]);

  // Marca mensagens recebidas como lidas ao abrir a conversa
  useEffect(() => {
    if (activeFriend && activeFriend.unreadCount > 0) {
      markConversationAsRead(activeFriend.friendUserId);
    }
  }, [activeFriend, activeConversationMessages.length, markConversationAsRead]);

  // Scroll automático para o fim do chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversationMessages.length, activeFriend?.friendUserId]);

  const handleSendFriendRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendFriendRequest(addFriendInput);
    if (res.ok) {
      setRequestFeedback({
        type: 'success',
        text: res.message ?? 'Solicitação enviada!',
      });
      setAddFriendInput('');
    } else {
      setRequestFeedback({
        type: 'error',
        text: res.error ?? 'Não foi possível enviar a solicitação.',
      });
    }
  };

  const handleSelectFriend = (friendUserId: string) => {
    setSelectedFriendId(friendUserId);
    setMobileShowChat(true);
    setIsShareMenuOpen(false);
    markConversationAsRead(friendUserId);
  };

  const handleSendTextMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeFriend) return;
    if (!draftMessage.trim()) return;

    const res = await sendMessage(activeFriend.friendUserId, draftMessage);
    if (res.ok) {
      setDraftMessage('');
    }
  };

  const handleKeyDownInput = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendTextMessage();
    }
  };

  const handleSendAttachment = async (attachment: ChatAttachment, labelText: string) => {
    if (!activeFriend) return;
    const res = await sendMessage(activeFriend.friendUserId, labelText, attachment);
    if (res.ok) {
      setIsShareMenuOpen(false);
    }
  };

  const handleImportSharedRegulation = (
    messageId: string,
    attachment: Extract<ChatAttachment, { type: 'regulation' }>
  ) => {
    const reg = attachment.regulation;
    const created = addRegulation({
      name: reg.name,
      description: reg.description,
      generation: reg.generation,
      versionGroup: reg.versionGroup,
      battleFormat: reg.battleFormat,
      ruleType: reg.ruleType,
      allowedPokemonIds: [...reg.allowedPokemonIds],
      bannedPokemonIds: [...reg.bannedPokemonIds],
    });
    setActiveRegulationId(created.id);
    setImportedMsgIds((prev) => ({ ...prev, [messageId]: true }));
  };

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === currentUserId),
    [regulations, currentUserId]
  );

  const userTournaments = useMemo(
    () =>
      tournaments.filter(
        (t) =>
          t.organizerUserId === currentUserId ||
          t.participants.some((p) => p.userId === currentUserId)
      ),
    [tournaments, currentUserId]
  );

  const availableTeams = useMemo(
    () =>
      teams
        .filter((t) => !t.ownerUserId || t.ownerUserId === currentUserId)
        .filter((t) => t.members.some(Boolean)),
    [teams, currentUserId]
  );

  useEffect(() => {
    if (availableTeams.length > 0 && !availableTeams.some((t) => t.id === quickAcceptTeamId)) {
      setQuickAcceptTeamId(availableTeams[0].id);
    }
  }, [availableTeams, quickAcceptTeamId]);

  const activeFriendlyInvites = useMemo(
    () =>
      friendlyInvites.filter(
        (inv) => inv.status === 'pending' || inv.status === 'ready' || inv.status === 'active'
      ),
    [friendlyInvites]
  );

  const handleAcceptFriendlyFromList = async (inviteId: string) => {
    const team = availableTeams.find((t) => t.id === quickAcceptTeamId);
    if (!team) {
      setFriendlyFeedback('Monte uma equipe no Team Builder antes de aceitar a batalha.');
      return;
    }
    setBusyFriendlyId(inviteId);
    setFriendlyFeedback(null);
    const res = await acceptFriendlyInvite({ inviteId, teamSnapshot: team });
    setBusyFriendlyId(null);
    if (!res.ok) {
      setFriendlyFeedback(res.error || 'Não foi possível aceitar o convite.');
    }
  };

  const handleJoinFriendlyFromList = async (inviteId: string) => {
    setBusyFriendlyId(inviteId);
    setFriendlyFeedback(null);
    const res = await joinFriendlyBattle({ inviteId });
    setBusyFriendlyId(null);
    if (!res.ok) {
      setFriendlyFeedback(res.error || 'Não foi possível abrir a arena.');
    }
  };

  const spectatableByFriendId = useMemo(() => {
    const map = new Map<string, (typeof spectatableBattles)[number]>();
    for (const battle of spectatableBattles) {
      if (!map.has(battle.challengerId)) map.set(battle.challengerId, battle);
      if (!map.has(battle.targetId)) map.set(battle.targetId, battle);
    }
    return map;
  }, [spectatableBattles]);

  const activeFriendLiveBattle = activeFriend
    ? spectatableByFriendId.get(activeFriend.friendUserId) ?? null
    : null;

  const handleSpectateFriendlyFromList = async (inviteId: string) => {
    setBusyFriendlyId(inviteId);
    setFriendlyFeedback(null);
    const res = await spectateFriendlyBattle(inviteId);
    setBusyFriendlyId(null);
    if (!res.ok) {
      setFriendlyFeedback(res.error || 'Não foi possível assistir à batalha.');
    }
  };

  const handleDeclineFriendlyFromList = async (inviteId: string) => {
    setBusyFriendlyId(inviteId);
    setFriendlyFeedback(null);
    const res = await declineFriendlyInvite(inviteId);
    setBusyFriendlyId(null);
    if (!res.ok) {
      setFriendlyFeedback(res.error || 'Não foi possível cancelar o convite.');
    }
  };

  const totalPendingRequests = incomingRequests.length + outgoingRequests.length;

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <GlsSectionHeader
        code="GLS / 005"
        title="Amigos & Chat"
        subtitle="Adicione treinadores, converse, compartilhe regulações e convide amigos ou qualquer nick para batalhas amistosas."
        glyph={<GlsGlyphSocial className="w-4 h-4" />}
        rightSlot={
          <button
            type="button"
            onClick={() => openFriendlyInviteModal()}
            className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] font-mono text-xs uppercase tracking-wider font-bold text-[#080A0E] transition-colors shrink-0"
          >
            <Swords className="w-4 h-4" />
            <span>Batalha Amistosa</span>
          </button>
        }
      />

      {/* Faixa de Batalhas Amistosas Pendentes ou Ativas */}
      {activeFriendlyInvites.length > 0 && (
        <div className="shrink-0 rounded-sm bg-[#11151B] border border-[#38C8E8]/45 px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider font-bold text-[#38C8E8]">
              <Swords className="w-4 h-4 text-[#38C8E8]" />
              <span>Batalhas Amistosas ({activeFriendlyInvites.length})</span>
            </div>

            {availableTeams.length > 0 &&
              activeFriendlyInvites.some(
                (inv) => inv.status === 'pending' && inv.targetId === currentUserId
              ) && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#8793A1]">Equipe p/ aceitar:</span>
                  <select
                    value={quickAcceptTeamId}
                    onChange={(e) => setQuickAcceptTeamId(e.target.value)}
                    className="px-2.5 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                  >
                    {availableTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
          </div>

          {friendlyFeedback && (
            <div className="px-3 py-1.5 rounded-sm bg-rose-950/70 border border-rose-800/80 text-xs text-rose-200">
              {friendlyFeedback}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {activeFriendlyInvites.map((inv) => {
              const isIncomingPending = inv.status === 'pending' && inv.targetId === currentUserId;
              const opponentName =
                inv.challengerId === currentUserId ? inv.targetUsername : inv.challengerUsername;
              const isBusy = busyFriendlyId === inv.id;

              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs flex-1 min-w-[260px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#F0F2F5] truncate">
                      {isIncomingPending
                        ? `${opponentName} te desafiou`
                        : `Amistoso contra ${opponentName}`}
                    </div>
                    <div className="font-mono text-[11px] text-[#8793A1] truncate">
                      {formatFriendlyBattleLabel(inv.battleFormat, {
                        regulationName: inv.regulationName,
                        customRules: inv.customRules,
                      })}{' '}
                      •{' '}
                      {inv.status === 'pending'
                        ? isIncomingPending
                          ? 'Aguardando sua resposta'
                          : 'Aguardando oponente aceitar'
                        : 'Arena pronta'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isIncomingPending ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAcceptFriendlyFromList(inv.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-white"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        <span>Aceitar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleJoinFriendlyFromList(inv.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E]"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        <span>Abrir Arena</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeclineFriendlyFromList(inv.id)}
                      className="px-2.5 py-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:border-rose-700/70 hover:bg-rose-950 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1] hover:text-rose-200"
                    >
                      {isIncomingPending ? 'Recusar' : 'Cancelar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Faixa de Batalhas Amistosas de Amigos ao Vivo para Assistir */}
      {spectatableBattles.length > 0 && (
        <div className="shrink-0 rounded-sm bg-[#11151B] border border-emerald-500/45 px-4 py-3 space-y-2">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider font-bold text-emerald-300">
            <Eye className="w-4 h-4 text-emerald-400" />
            <span>Amigos em Batalha ao Vivo ({spectatableBattles.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {spectatableBattles.map((battle) => {
              const isBusy = busyFriendlyId === battle.id;
              return (
                <div
                  key={battle.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs flex-1 min-w-[260px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#F0F2F5] truncate">
                      {battle.challengerUsername} vs {battle.targetUsername}
                    </div>
                    <div className="font-mono text-[11px] text-[#8793A1] truncate">
                      {formatFriendlyBattleLabel(battle.battleFormat, {
                        regulationName: battle.regulationName,
                        customRules: battle.customRules,
                      })}
                      {(battle.scoreA > 0 || battle.scoreB > 0) && (
                        <> • Placar {battle.scoreA}×{battle.scoreB}</>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSpectateFriendlyFromList(battle.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-white shrink-0"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>Assistir</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Container Principal Split-Pane */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* COLUNA ESQUERDA: Adicionar Amigo + Lista de Amigos / Solicitações */}
        <aside
          className={`relative lg:col-span-4 rounded-sm bg-[#11151B] border border-[#28313C] flex flex-col overflow-hidden ${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <GlsCornerTicks />
          {/* Formulário Adicionar Amigo */}
          <div className="p-4 border-b border-[#28313C] space-y-2.5 bg-[#11151B]">
            <form onSubmit={handleSendFriendRequestSubmit} className="relative">
              <label
                htmlFor="add-friend-username"
                className="block font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[#8793A1] mb-1.5"
              >
                Adicionar Treinador
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="add-friend-username"
                    type="text"
                    value={addFriendInput}
                    onChange={(e) => {
                      setAddFriendInput(e.target.value);
                      if (requestFeedback) setRequestFeedback(null);
                    }}
                    placeholder="Nome de usuário (ex.: cynthia, red)"
                    className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/60"
                  />

                  {/* Autocomplete de treinadores cadastrados */}
                  {trainerSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-sm bg-[#080A0E] border border-[#28313C] shadow-xl overflow-hidden">
                      {trainerSuggestions.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={async () => {
                            setAddFriendInput(u.username);
                            const res = await sendFriendRequest(u.username);
                            if (res.ok) {
                              setRequestFeedback({
                                type: 'success',
                                text: res.message ?? 'Solicitação enviada!',
                              });
                              setAddFriendInput('');
                            } else {
                              setRequestFeedback({
                                type: 'error',
                                text: res.error ?? 'Erro ao adicionar.',
                              });
                            }
                          }}
                          className="w-full px-3 py-2 text-left text-xs text-[#F0F2F5] hover:bg-[#38C8E8]/15 flex items-center justify-between"
                        >
                          <span className="font-semibold">{u.username}</span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#38C8E8]">+ Adicionar</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  title="Enviar solicitação de amizade"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] shrink-0 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Adicionar</span>
                </button>
              </div>
            </form>

            {requestFeedback && (
              <div
                className={`px-3 py-2 rounded-sm text-xs flex items-center justify-between gap-2 ${
                  requestFeedback.type === 'success'
                    ? 'bg-emerald-950/60 border border-emerald-800/70 text-emerald-200'
                    : 'bg-rose-950/60 border border-rose-800/70 text-rose-200'
                }`}
              >
                <span>{requestFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setRequestFeedback(null)}
                  className="p-0.5 opacity-75 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Abas Amigos vs Solicitações */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setSidebarTab('friends')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-sm font-mono text-[11px] uppercase tracking-wider font-semibold transition-colors border ${
                  sidebarTab === 'friends'
                    ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Amigos ({friendsList.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setSidebarTab('requests')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-sm font-mono text-[11px] uppercase tracking-wider font-semibold transition-colors border ${
                  sidebarTab === 'requests'
                    ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Solicitações</span>
                {incomingRequests.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-sm bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                    {incomingRequests.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Conteúdo da Barra Lateral */}
          {sidebarTab === 'friends' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              {friendsList.length > 3 && (
                <div className="p-3 border-b border-[#28313C]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={friendFilter}
                      onChange={(e) => setFriendFilter(e.target.value)}
                      placeholder="Filtrar amigos..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                    />
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto divide-y divide-[#28313C]/60">
                {filteredFriends.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Users className="w-9 h-9 text-[#8793A1]/50 mx-auto" />
                    <p className="text-xs font-semibold text-[#F0F2F5]/85">
                      {friendsList.length === 0
                        ? 'Nenhum amigo na lista ainda'
                        : 'Nenhum amigo encontrado'}
                    </p>
                    <p className="text-[11px] text-[#8793A1]">
                      Use o campo acima para enviar uma solicitação pelo nome de usuário.
                    </p>
                  </div>
                ) : (
                  filteredFriends.map((friend) => {
                    const isSelected = activeFriend?.friendUserId === friend.friendUserId;
                    const friendIsOnline = isTrainerOnline(
                      friend.friendUserId,
                      onlineUserIds,
                      users,
                      currentUserId
                    );
                    const lastPreview = friend.lastMessage
                      ? friend.lastMessage.text ||
                        (friend.lastMessage.attachment?.type === 'regulation'
                          ? `📋 Regulação: ${friend.lastMessage.attachment.regulation.name}`
                          : `🏆 Convite: ${friend.lastMessage.attachment?.tournamentName ?? ''}`)
                      : 'Clique para iniciar uma conversa';

                    return (
                      <button
                        key={friend.friendshipId}
                        type="button"
                        onClick={() => handleSelectFriend(friend.friendUserId)}
                        className={`w-full p-3.5 text-left transition-colors flex items-center gap-3 ${
                          isSelected
                            ? 'bg-[#38C8E8]/10 border-l-2 border-[#38C8E8]'
                            : 'hover:bg-[#1A2029]/70'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="w-10 h-10 rounded-sm bg-[#1A2029] border border-[#38C8E8]/40 flex items-center justify-center font-mono font-bold text-xs text-[#38C8E8]">
                            {getInitials(friend.friendUsername)}
                          </div>
                          <span
                            title={friendIsOnline ? 'Online' : 'Offline'}
                            aria-label={
                              friendIsOnline
                                ? `${friend.friendUsername} online`
                                : `${friend.friendUsername} offline`
                            }
                            className={`w-2.5 h-2.5 ring-2 ring-[#11151B] absolute -bottom-0.5 -right-0.5 ${
                              friendIsOnline ? 'bg-emerald-400' : 'bg-[#8793A1]/60'
                            }`}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-sm text-[#F0F2F5] truncate">
                                {friend.friendUsername}
                              </span>
                              {spectatableByFriendId.has(friend.friendUserId) && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-emerald-500/15 border border-emerald-500/40 font-mono text-[10px] uppercase font-bold text-emerald-300 shrink-0">
                                  <Eye className="w-2.5 h-2.5" />
                                  Ao vivo
                                </span>
                              )}
                            </div>
                            {friend.lastMessage && (
                              <span className="font-mono text-[10px] text-[#8793A1] shrink-0 tabular-nums">
                                {formatMessageTime(friend.lastMessage.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-xs text-[#8793A1] truncate">{lastPreview}</p>
                            {friend.unreadCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-[#38C8E8] font-mono text-[10px] font-bold text-[#080A0E] shrink-0 tabular-nums">
                                {friend.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Aba de Solicitações */
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="space-y-2.5">
                <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#8793A1]">
                  Recebidas ({incomingRequests.length})
                </h4>

                {incomingRequests.length === 0 ? (
                  <p className="text-xs text-[#8793A1] bg-[#080A0E] border border-[#28313C] rounded-sm p-3">
                    Nenhuma solicitação pendente recebida.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-sm bg-[#38C8E8]/15 border border-[#38C8E8]/40 flex items-center justify-center font-mono text-xs font-bold text-[#38C8E8] shrink-0">
                            {getInitials(req.requesterUsername)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#F0F2F5] truncate">
                              {req.requesterUsername}
                            </p>
                            <p className="text-[11px] text-[#8793A1]">Quer ser seu amigo</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              acceptFriendRequest(req.id);
                              setSelectedFriendId(req.requesterId);
                              setSidebarTab('friends');
                            }}
                            title="Aceitar"
                            className="p-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => declineFriendRequest(req.id)}
                            title="Recusar"
                            className="p-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:bg-rose-950 text-[#8793A1] hover:text-rose-300 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#8793A1]">
                  Enviadas ({outgoingRequests.length})
                </h4>

                {outgoingRequests.length === 0 ? (
                  <p className="text-xs text-[#8793A1] bg-[#080A0E] border border-[#28313C] rounded-sm p-3">
                    Você não possui solicitações enviadas aguardando resposta.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {outgoingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F0F2F5] truncate">
                            {req.addresseeUsername}
                          </p>
                          <p className="font-mono text-[10px] text-amber-400">Aguardando aceitação</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => cancelFriendRequest(req.id)}
                          className="px-2.5 py-1 rounded-sm bg-[#1A2029] border border-[#28313C] hover:bg-rose-950 font-mono text-[11px] font-medium text-[#8793A1] hover:text-rose-300"
                        >
                          Cancelar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {totalPendingRequests === 0 && (
                <p className="text-[11px] text-[#8793A1] text-center pt-2">
                  Dica: crie uma segunda conta na tela de login para testar o envio e resposta de solicitações entre abas!
                </p>
              )}
            </div>
          )}
        </aside>

        {/* COLUNA DIREITA: Janela de Chat Direto */}
        <section
          className={`relative lg:col-span-8 rounded-sm bg-[#11151B] border border-[#28313C] flex flex-col overflow-hidden ${
            !mobileShowChat ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <GlsCornerTicks />
          {!activeFriend ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/35 flex items-center justify-center">
                <MessageSquare className="w-7 h-7 text-[#38C8E8]" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F0F2F5]">Selecione um amigo para conversar</h3>
              <p className="text-xs text-[#8793A1] max-w-md">
                Escolha um treinador na sua lista de amigos ao lado, envie uma solicitação de amizade ou convide qualquer treinador pelo nick para uma batalha amistosa.
              </p>
              <button
                type="button"
                onClick={() => openFriendlyInviteModal()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] font-mono text-xs uppercase tracking-wider font-bold text-[#080A0E] transition-colors"
              >
                <Swords className="w-4 h-4" />
                <span>Desafiar Treinador por Nick</span>
              </button>
            </div>
          ) : (
            <>
              {/* Cabeçalho do Chat */}
              <div className="px-4 py-3 border-b border-[#28313C] bg-[#11151B] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="lg:hidden p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
                    aria-label="Voltar para lista de amigos"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="w-9 h-9 rounded-sm bg-[#1A2029] border border-[#38C8E8]/40 flex items-center justify-center font-mono font-bold text-xs text-[#38C8E8] shrink-0">
                    {getInitials(activeFriend.friendUsername)}
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm text-[#F0F2F5] truncate">
                      {activeFriend.friendUsername}
                    </h3>
                    <p
                      className={`font-mono text-[10px] uppercase tracking-wider flex items-center gap-1.5 ${
                        activeFriendOnline ? 'text-emerald-400' : 'text-[#8793A1]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 ${
                          activeFriendOnline ? 'bg-emerald-400' : 'bg-[#8793A1]/60'
                        }`}
                      />
                      <span>{activeFriendOnline ? 'Online agora' : 'Offline'}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeFriendLiveBattle && (
                    <button
                      type="button"
                      disabled={busyFriendlyId === activeFriendLiveBattle.id}
                      onClick={() => void handleSpectateFriendlyFromList(activeFriendLiveBattle.id)}
                      title={`Assistir batalha amistosa de ${activeFriend.friendUsername}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-white transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Assistir</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!activeFriendOnline}
                    onClick={() =>
                      openFriendlyInviteModal({
                        username: activeFriend.friendUsername,
                        userId: activeFriend.friendUserId,
                      })
                    }
                    title={
                      activeFriendOnline
                        ? `Convidar ${activeFriend.friendUsername} para uma batalha amistosa`
                        : `${activeFriend.friendUsername} está offline — só é possível desafiar treinadores online`
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] disabled:bg-[#1A2029] disabled:text-[#8793A1] disabled:border disabled:border-[#28313C] disabled:cursor-not-allowed disabled:opacity-60 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] transition-colors"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{activeFriendOnline ? 'Batalhar' : 'Offline'}</span>
                  </button>

                  {activeConversationMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearConversation(activeFriend.friendUserId)}
                      title="Limpar histórico desta conversa"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8]/50 text-xs font-medium text-[#8793A1] hover:text-[#F0F2F5] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Limpar chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFriend(activeFriend.friendshipId)}
                    title="Remover amigo"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:bg-rose-950 hover:border-rose-800/70 text-xs font-medium text-[#8793A1] hover:text-rose-200 transition-colors"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Remover</span>
                  </button>
                </div>
              </div>

              {/* Área de Mensagens */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#080A0E]/65">
                {activeConversationMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                    <MessageSquare className="w-8 h-8 text-[#8793A1]/40" />
                    <p className="text-xs font-medium text-[#8793A1]">
                      Nenhuma mensagem com <strong className="text-[#F0F2F5]">{activeFriend.friendUsername}</strong> ainda.
                    </p>
                    <p className="text-[11px] text-[#8793A1]/80">
                      Diga oi ou use o botão de anexo para enviar uma regulação ou convite de campeonato!
                    </p>
                  </div>
                ) : (
                  activeConversationMessages.map((msg, idx) => {
                    const isMine = msg.senderId === currentUserId;
                    const prevMsg = idx > 0 ? activeConversationMessages[idx - 1] : null;
                    const showDateBadge =
                      !prevMsg ||
                      formatMessageDateLabel(prevMsg.createdAt) !==
                        formatMessageDateLabel(msg.createdAt);

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateBadge && (
                          <div className="flex justify-center my-2">
                            <span className="px-3 py-0.5 rounded-sm bg-[#1A2029] border border-[#28313C] font-mono text-[10px] uppercase tracking-wider font-medium text-[#8793A1]">
                              {formatMessageDateLabel(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex flex-col ${
                            isMine ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[72%] rounded-sm px-3.5 py-2.5 space-y-2 border ${
                              isMine
                                ? 'bg-[#38C8E8]/15 border-[#38C8E8]/45 text-[#F0F2F5]'
                                : 'bg-[#11151B] border-[#28313C] text-[#F0F2F5]'
                            }`}
                          >
                            {msg.text && (
                              <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                                {msg.text}
                              </p>
                            )}

                            {/* Card de Anexo: Regulação */}
                            {msg.attachment?.type === 'regulation' && (
                              <div
                                className={`rounded-sm p-3 border space-y-2 ${
                                  isMine
                                    ? 'bg-[#080A0E]/80 border-[#38C8E8]/35'
                                    : 'bg-[#080A0E] border-[#28313C]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                                  <span className="truncate">
                                    {msg.attachment.regulation.name}
                                  </span>
                                </div>
                                <p className="font-mono text-[11px] text-[#8793A1]">
                                  {getVersionLabel(msg.attachment.regulation.versionGroup)} •{' '}
                                  <span className="uppercase font-semibold">
                                    {msg.attachment.regulation.battleFormat}
                                  </span>
                                </p>
                                {!isMine && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleImportSharedRegulation(
                                        msg.id,
                                        msg.attachment as Extract<
                                          ChatAttachment,
                                          { type: 'regulation' }
                                        >
                                      )
                                    }
                                    disabled={Boolean(importedMsgIds[msg.id])}
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900/60 font-mono text-[11px] uppercase tracking-wider font-semibold text-white transition-colors"
                                  >
                                    {importedMsgIds[msg.id] ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Regulação Importada</span>
                                      </>
                                    ) : (
                                      <>
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Importar Regulação</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Card de Anexo: Convite de Campeonato */}
                            {msg.attachment?.type === 'tournament_invite' && (
                              <div
                                className={`rounded-sm p-3 border space-y-2 ${
                                  isMine
                                    ? 'bg-[#080A0E]/80 border-[#38C8E8]/35'
                                    : 'bg-[#080A0E] border-[#28313C]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                                  <span className="truncate">
                                    {msg.attachment.tournamentName}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#8793A1]">
                                  Código: <span className="font-mono font-semibold text-[#38C8E8]">{msg.attachment.inviteCode}</span> •{' '}
                                  <span className="font-mono">{msg.attachment.seriesFormat}</span>
                                </p>
                                <Link
                                  to={`/campeonatos/convite/${msg.attachment.inviteCode}`}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Abrir Convite</span>
                                </Link>
                              </div>
                            )}

                            <div
                              className={`flex items-center justify-end gap-1 font-mono text-[10px] tabular-nums ${
                                isMine ? 'text-[#38C8E8]' : 'text-[#8793A1]'
                              }`}
                            >
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              {isMine && (
                                <CheckCheck
                                  className={`w-3.5 h-3.5 ${
                                    msg.readAt ? 'text-emerald-300' : 'opacity-65'
                                  }`}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Gaveta de Compartilhamento Rápido (Regulações / Campeonatos) */}
              {isShareMenuOpen && (
                <div className="px-4 py-3 border-t border-[#28313C] bg-[#11151B] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider font-bold text-[#F0F2F5]">
                      Compartilhar no chat com {activeFriend.friendUsername}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsShareMenuOpen(false)}
                      className="p-1 rounded-sm text-[#8793A1] hover:text-[#F0F2F5]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-44 overflow-y-auto">
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#38C8E8] flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Suas Regulações</span>
                      </p>
                      {userRegulations.length === 0 ? (
                        <p className="text-[11px] text-[#8793A1]">Nenhuma regulação criada.</p>
                      ) : (
                        userRegulations.map((reg) => (
                          <button
                            key={reg.id}
                            type="button"
                            onClick={() =>
                              handleSendAttachment(
                                {
                                  type: 'regulation',
                                  regulation: {
                                    name: reg.name,
                                    description: reg.description,
                                    generation: reg.generation,
                                    versionGroup: reg.versionGroup,
                                    battleFormat: reg.battleFormat,
                                    ruleType: reg.ruleType,
                                    allowedPokemonIds: [...reg.allowedPokemonIds],
                                    bannedPokemonIds: [...reg.bannedPokemonIds],
                                  },
                                },
                                `Compartilhei a regulação "${reg.name}" com você!`
                              )
                            }
                            className="w-full text-left px-2.5 py-1.5 rounded-sm bg-[#080A0E] hover:bg-[#38C8E8]/15 border border-[#28313C] text-xs text-[#F0F2F5] truncate"
                          >
                            {reg.name}
                          </button>
                        ))
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-amber-300 flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" />
                        <span>Convites de Campeonato</span>
                      </p>
                      {userTournaments.length === 0 ? (
                        <p className="text-[11px] text-[#8793A1]">Nenhum campeonato disponível.</p>
                      ) : (
                        userTournaments.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              handleSendAttachment(
                                {
                                  type: 'tournament_invite',
                                  tournamentId: t.id,
                                  tournamentName: t.name,
                                  inviteCode: t.inviteCode,
                                  seriesFormat: t.seriesFormat,
                                  battleFormat: t.regulationSnapshot.battleFormat,
                                },
                                `Vem participar do campeonato "${t.name}"!`
                              )
                            }
                            className="w-full text-left px-2.5 py-1.5 rounded-sm bg-[#080A0E] hover:bg-amber-600/20 border border-[#28313C] text-xs text-[#F0F2F5] truncate"
                          >
                            {t.name} ({t.inviteCode})
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Campo de Envio de Mensagem */}
              <form
                onSubmit={handleSendTextMessage}
                className="p-3 border-t border-[#28313C] bg-[#11151B] flex items-end gap-2"
              >
                <button
                  type="button"
                  onClick={() => setIsShareMenuOpen((prev) => !prev)}
                  title="Compartilhar regulação ou convite de campeonato"
                  className={`p-2.5 rounded-sm border transition-colors shrink-0 ${
                    isShareMenuOpen
                      ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                      : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5] hover:border-[#38C8E8]/50'
                  }`}
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <textarea
                  rows={1}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  onKeyDown={handleKeyDownInput}
                  placeholder={`Enviar mensagem para ${activeFriend.friendUsername}...`}
                  className="flex-1 max-h-28 resize-none rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none px-3.5 py-2.5 text-xs sm:text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60"
                />

                <button
                  type="submit"
                  disabled={!draftMessage.trim()}
                  title="Enviar mensagem"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] disabled:opacity-40 disabled:cursor-not-allowed font-mono text-xs uppercase tracking-wider font-bold text-[#080A0E] transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
