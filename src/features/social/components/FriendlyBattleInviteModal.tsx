import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Swords,
  X,
  Users,
  Loader2,
  AlertCircle,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useTeamsStore } from '../../../store/useTeamsStore';
import { useSocialStore } from '../../../store/useSocialStore';
import { useRegulationsStore } from '../../../store/useRegulationsStore';
import {
  DEFAULT_DOUBLES_CUSTOM_RULES,
  FRIENDLY_CUSTOM_RULE_OPTIONS,
  FriendlyBattleFormat,
  getDefaultRulesForFormat,
  getFriendlyChallengeOfflineError,
  isDefaultDoublesRules,
  isTrainerOnline,
  mergePresetAndExtraRules,
  sortFriendsByOnlineAndName,
  validateTeamForFriendlyCustomRules,
  validateTeamForFriendlyRegulation,
} from '../../../domain/friendlyBattleRules';
import { useFriendlyBattlesStore } from '../../../store/useFriendlyBattlesStore';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

export const FriendlyBattleInviteModal: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const users = useAuthStore((s) => s.users);
  const onlineUserIds = useAuthStore((s) => s.onlineUserIds);
  const teams = useTeamsStore((s) => s.teams);
  const friendships = useSocialStore((s) => s.friendships);
  const regulations = useRegulationsStore((s) => s.regulations);
  const { inviteModal, closeInviteModal, sendFriendlyInvite } = useFriendlyBattlesStore();

  const [targetNick, setTargetNick] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRegulationId, setSelectedRegulationId] = useState('');
  const [battleFormat, setBattleFormat] = useState<FriendlyBattleFormat>('doubles');
  const [presetRules, setPresetRules] = useState<string[]>([...DEFAULT_DOUBLES_CUSTOM_RULES]);
  const [extraRulesText, setExtraRulesText] = useState('');
  const [showCustomRulesPanel, setShowCustomRulesPanel] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentUserId = session?.userId ?? '';

  useEscapeKey(inviteModal.isOpen, closeInviteModal);

  const availableTeams = useMemo(() => {
    return teams
      .filter((t) => !t.ownerUserId || t.ownerUserId === currentUserId)
      .filter((t) => t.members.some(Boolean));
  }, [teams, currentUserId]);

  const userRegulations = useMemo(() => {
    return regulations.filter((r) => !r.ownerUserId || r.ownerUserId === currentUserId);
  }, [regulations, currentUserId]);

  const selectedRegulation = useMemo(
    () => userRegulations.find((r) => r.id === selectedRegulationId) ?? null,
    [userRegulations, selectedRegulationId]
  );

  const activeCustomRules = useMemo(
    () => mergePresetAndExtraRules(presetRules, extraRulesText),
    [presetRules, extraRulesText]
  );

  const friendIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of friendships) {
      if (f.status !== 'accepted') continue;
      if (f.requesterId === currentUserId) ids.add(f.addresseeId);
      if (f.addresseeId === currentUserId) ids.add(f.requesterId);
    }
    return ids;
  }, [friendships, currentUserId]);

  const trainerSuggestions = useMemo(() => {
    const q = targetNick.trim().toLowerCase();
    if (!q || selectedUserId) return [];
    return users
      .filter((u) => u.id !== currentUserId && u.normalizedUsername.includes(q))
      .sort((a, b) => {
        const aOnline = isTrainerOnline(a.id, onlineUserIds, users, currentUserId) ? 0 : 1;
        const bOnline = isTrainerOnline(b.id, onlineUserIds, users, currentUserId) ? 0 : 1;
        if (aOnline !== bOnline) return aOnline - bOnline;
        const aFriend = friendIds.has(a.id) ? 0 : 1;
        const bFriend = friendIds.has(b.id) ? 0 : 1;
        if (aFriend !== bFriend) return aFriend - bFriend;
        return a.username.localeCompare(b.username);
      })
      .slice(0, 20);
  }, [targetNick, selectedUserId, users, currentUserId, friendIds, onlineUserIds]);

  const quickFriends = useMemo(() => {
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

  const matchedTargetUser = useMemo(() => {
    if (selectedUserId) {
      return users.find((u) => u.id === selectedUserId) ?? null;
    }
    const normalizedNick = targetNick.trim().toLowerCase();
    if (!normalizedNick) return null;
    return (
      users.find(
        (u) =>
          u.id !== currentUserId &&
          (u.normalizedUsername || u.username.toLowerCase()) === normalizedNick
      ) ?? null
    );
  }, [selectedUserId, targetNick, users, currentUserId]);

  const isTargetOffline = Boolean(
    matchedTargetUser &&
      matchedTargetUser.id !== currentUserId &&
      !isTrainerOnline(matchedTargetUser.id, onlineUserIds, users, currentUserId)
  );
  const offlineTargetMessage =
    isTargetOffline && matchedTargetUser
      ? getFriendlyChallengeOfflineError(matchedTargetUser.username)
      : null;

  // Inicializa o modal mantendo Doubles + regras padrão selecionadas por default
  useEffect(() => {
    if (!inviteModal.isOpen) return;
    void useAuthStore.getState().syncUsersFromStorage();
    if (currentUserId) {
      void useSocialStore.getState().initSocialForUser(currentUserId);
    }
    setTargetNick(inviteModal.prefilledUsername);
    setSelectedUserId(inviteModal.prefilledUserId);
    setSelectedRegulationId('');
    setBattleFormat('doubles');
    setPresetRules([...DEFAULT_DOUBLES_CUSTOM_RULES]);
    setExtraRulesText('');
    setShowCustomRulesPanel(false);
    setErrorMessage(null);
    setIsSubmitting(false);
  }, [
    inviteModal.isOpen,
    inviteModal.prefilledUsername,
    inviteModal.prefilledUserId,
    currentUserId,
  ]);

  useEffect(() => {
    if (!inviteModal.isOpen) return;
    if (availableTeams.length > 0 && !availableTeams.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(availableTeams[0].id);
    }
  }, [inviteModal.isOpen, availableTeams, selectedTeamId]);

  const chosenTeam = availableTeams.find((t) => t.id === selectedTeamId) ?? null;

  const liveCompatibilityIssues = useMemo(() => {
    if (!chosenTeam) return [];
    return [
      ...validateTeamForFriendlyRegulation(chosenTeam, selectedRegulation),
      ...validateTeamForFriendlyCustomRules(chosenTeam, activeCustomRules),
    ];
  }, [chosenTeam, selectedRegulation, activeCustomRules]);

  if (!inviteModal.isOpen) return null;

  const handleRegulationChange = (regId: string) => {
    setSelectedRegulationId(regId);
    setErrorMessage(null);
    const reg = userRegulations.find((r) => r.id === regId);
    if (reg) {
      setBattleFormat(reg.battleFormat);
      setPresetRules(getDefaultRulesForFormat(reg.battleFormat));
      setExtraRulesText('');
    }
  };

  const handleFormatSelect = (nextFormat: FriendlyBattleFormat) => {
    setBattleFormat(nextFormat);
    setPresetRules(getDefaultRulesForFormat(nextFormat));
    setExtraRulesText('');
    if (errorMessage) setErrorMessage(null);
  };

  const handleTogglePresetRule = (rule: string) => {
    setPresetRules((prev) =>
      prev.includes(rule) ? prev.filter((item) => item !== rule) : [...prev, rule]
    );
    if (errorMessage) setErrorMessage(null);
  };

  const handleRestoreDoublesDefaults = () => {
    setBattleFormat('doubles');
    setPresetRules([...DEFAULT_DOUBLES_CUSTOM_RULES]);
    setExtraRulesText('');
    if (errorMessage) setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanedNick = targetNick.trim();
    if (!cleanedNick && !selectedUserId) {
      setErrorMessage('Informe o nick do treinador ou selecione um amigo.');
      return;
    }

    if (offlineTargetMessage) {
      setErrorMessage(offlineTargetMessage);
      return;
    }

    if (!chosenTeam) {
      setErrorMessage('Crie e selecione uma equipe com Pokémon antes de desafiar.');
      return;
    }

    if (liveCompatibilityIssues.length > 0) {
      setErrorMessage(liveCompatibilityIssues[0]);
      return;
    }

    setIsSubmitting(true);
    const result = await sendFriendlyInvite({
      targetUserId: selectedUserId || undefined,
      targetUsername: cleanedNick || undefined,
      battleFormat,
      generation: selectedRegulation?.generation ?? 9,
      customRules: activeCustomRules,
      regulationSnapshot: selectedRegulation
        ? {
            id: selectedRegulation.id,
            name: selectedRegulation.name,
            generation: selectedRegulation.generation,
            versionGroup: selectedRegulation.versionGroup,
            battleFormat: selectedRegulation.battleFormat,
            ruleType: selectedRegulation.ruleType,
            allowedPokemonIds: [...selectedRegulation.allowedPokemonIds],
            bannedPokemonIds: [...selectedRegulation.bannedPokemonIds],
          }
        : null,
      teamSnapshot: chosenTeam,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setErrorMessage(result.error || 'Não foi possível enviar o convite.');
    }
  };

  const usingDefaultDoubles = isDefaultDoublesRules(battleFormat, activeCustomRules);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Convidar para Batalha Amistosa"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/30">
              <Swords className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                Convidar para Batalha Amistosa
              </h3>
              <p className="text-xs text-slate-400">
                Escolha o oponente, regulação opcional e regras customizadas da partida.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeInviteModal}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* Oponente por nick ou amigo */}
          <div className="space-y-2">
            <label
              htmlFor="friendly-target-nick"
              className="block text-xs font-semibold text-slate-200"
            >
              Nick do Oponente
            </label>
            <div className="relative">
              <input
                id="friendly-target-nick"
                type="text"
                value={targetNick}
                onChange={(e) => {
                  setTargetNick(e.target.value);
                  setSelectedUserId('');
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Digite o nick do treinador (ex.: cynthia, red)"
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />

              {trainerSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-20 max-h-48 overflow-y-auto rounded-xl bg-slate-950 border border-slate-700 shadow-2xl">
                  {trainerSuggestions.map((u) => {
                    const userOnline = isTrainerOnline(u.id, onlineUserIds, users, currentUserId);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={!userOnline}
                        title={
                          userOnline
                            ? `Selecionar ${u.username}`
                            : `${u.username} está offline — só é possível desafiar treinadores online`
                        }
                        onClick={() => {
                          setTargetNick(u.username);
                          setSelectedUserId(u.id);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                          userOnline
                            ? 'text-slate-200 hover:bg-indigo-600/20'
                            : 'text-slate-500 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              userOnline ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                          <span className="font-semibold truncate">{u.username}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {friendIds.has(u.id) ? (
                            <span className="text-[10px] font-semibold text-emerald-400">Amigo</span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Treinador</span>
                          )}
                          {!userOnline && (
                            <span className="text-[10px] font-semibold text-slate-500">Offline</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {quickFriends.length > 0 && (
              <div className="space-y-1.5 pt-0.5">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  Amigos ({quickFriends.length}):
                </span>
                <div
                  data-testid="friendly-modal-quick-friends"
                  className="max-h-32 overflow-y-auto pr-1 flex flex-wrap items-center gap-1.5"
                >
                  {quickFriends.map((f) => {
                    const friendOnline = isTrainerOnline(
                      f.userId,
                      onlineUserIds,
                      users,
                      currentUserId
                    );
                    const isChosen =
                      selectedUserId === f.userId ||
                      targetNick.trim().toLowerCase() === f.username.toLowerCase();
                    return (
                      <button
                        key={f.userId}
                        type="button"
                        disabled={!friendOnline}
                        data-testid="friendly-modal-quick-friend"
                        data-online={friendOnline ? 'true' : 'false'}
                        title={
                          friendOnline
                            ? `Desafiar ${f.username}`
                            : `${f.username} está offline — só é possível desafiar treinadores online`
                        }
                        onClick={() => {
                          setTargetNick(f.username);
                          setSelectedUserId(f.userId);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          !friendOnline
                            ? 'bg-slate-950/60 border-slate-800/80 text-slate-500 opacity-60 cursor-not-allowed'
                            : isChosen
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            friendOnline ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                        <span>{f.username}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Regulamento opcional */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="friendly-regulation-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Regulamento (Opcional)</span>
              </label>
              {selectedRegulation && (
                <span className="text-[11px] text-emerald-300 font-medium">
                  Gen {selectedRegulation.generation} •{' '}
                  {selectedRegulation.ruleType === 'only_selected'
                    ? `${selectedRegulation.allowedPokemonIds.length} permitidos`
                    : `${selectedRegulation.bannedPokemonIds.length} banidos`}
                </span>
              )}
            </div>
            <select
              id="friendly-regulation-select"
              value={selectedRegulationId}
              onChange={(e) => handleRegulationChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs sm:text-sm text-white"
            >
              <option value="">Livre (sem restrição de regulamento)</option>
              {userRegulations.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  {reg.name} ({reg.battleFormat === 'doubles' ? 'Doubles' : 'Singles'} • Gen{' '}
                  {reg.generation})
                </option>
              ))}
            </select>
          </div>

          {/* Formato */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-200">
              Formato da Batalha
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleFormatSelect('doubles')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  battleFormat === 'doubles'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Doubles Custom</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-200">
                    Padrão
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Lv. 50 • 4 de 6 • Sem Tera • Species & Item Clause
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleFormatSelect('singles')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  battleFormat === 'singles'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Singles Custom</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  1v1 • Equipe livre ou regras customizadas
                </div>
              </button>
            </div>
          </div>

          {/* Regras Customizadas (Custom Rules) */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 overflow-hidden">
            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Regras Customizadas (Custom Rules)</span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {usingDefaultDoubles
                    ? 'Padrão Doubles ativo (Lv. 50, 4 de 6, Sem Tera, Species & Item Clause)'
                    : activeCustomRules.length === 0
                    ? 'Nenhuma regra extra aplicada'
                    : `${activeCustomRules.length} regra(s): ${activeCustomRules.slice(0, 3).join(', ')}${
                        activeCustomRules.length > 3 ? '...' : ''
                      }`}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!usingDefaultDoubles && (
                  <button
                    type="button"
                    onClick={handleRestoreDoublesDefaults}
                    title="Restaurar Doubles com regras padrão"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-indigo-300 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Padrão Doubles</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={showCustomRulesPanel}
                  onClick={() => setShowCustomRulesPanel((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white transition-colors"
                >
                  <span>{showCustomRulesPanel ? 'Ocultar' : 'Personalizar'}</span>
                  {showCustomRulesPanel ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showCustomRulesPanel && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {FRIENDLY_CUSTOM_RULE_OPTIONS.map((opt) => {
                    const checked = presetRules.includes(opt.rule);
                    return (
                      <label
                        key={opt.rule}
                        className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-indigo-600/15 border-indigo-500/60 text-white'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleTogglePresetRule(opt.rule)}
                          className="mt-0.5 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                          <div className="text-[10px] text-slate-400 leading-snug">
                            {opt.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="friendly-extra-custom-rules"
                    className="block text-[11px] font-semibold text-slate-300"
                  >
                    Regras adicionais no padrão Showdown (separadas por vírgula)
                  </label>
                  <input
                    id="friendly-extra-custom-rules"
                    type="text"
                    value={extraRulesText}
                    onChange={(e) => {
                      setExtraRulesText(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Ex.: Max Team Size = 4, Cancel Mod"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Seleção da equipe */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="friendly-team-select"
                className="block text-xs font-semibold text-slate-200"
              >
                Sua Equipe
              </label>
              <Link
                to="/team-builder"
                onClick={closeInviteModal}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300"
              >
                Editar equipes
              </Link>
            </div>

            {availableTeams.length === 0 ? (
              <div className="rounded-xl bg-amber-950/40 border border-amber-800/60 p-3 text-xs text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  Você ainda não possui equipes com Pokémon.{' '}
                  <Link
                    to="/team-builder"
                    onClick={closeInviteModal}
                    className="underline font-bold text-amber-100"
                  >
                    Monte uma equipe no Team Builder
                  </Link>{' '}
                  para batalhar.
                </div>
              </div>
            ) : (
              <select
                id="friendly-team-select"
                value={selectedTeamId}
                onChange={(e) => {
                  setSelectedTeamId(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-sm text-white"
              >
                {availableTeams.map((team) => {
                  const count = team.members.filter(Boolean).length;
                  return (
                    <option key={team.id} value={team.id}>
                      {team.name} ({count}/6 Pokémon)
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {(errorMessage || offlineTargetMessage || liveCompatibilityIssues.length > 0) && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMessage || offlineTargetMessage || liveCompatibilityIssues[0]}</span>
            </div>
          )}
          </div>

          <div className="shrink-0 px-5 py-3.5 bg-slate-950/95 border-t border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeInviteModal}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                availableTeams.length === 0 ||
                liveCompatibilityIssues.length > 0 ||
                isTargetOffline
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-white shadow transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <Swords className="w-4 h-4" />
                  <span>Enviar Convite e Abrir Arena</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
