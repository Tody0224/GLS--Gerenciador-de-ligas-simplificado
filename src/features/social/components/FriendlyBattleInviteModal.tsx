import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Swords, X, Users, Loader2, AlertCircle, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useTeamsStore } from '../../../store/useTeamsStore';
import { useSocialStore } from '../../../store/useSocialStore';
import {
  FriendlyBattleFormat,
  useFriendlyBattlesStore,
} from '../../../store/useFriendlyBattlesStore';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

export const FriendlyBattleInviteModal: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const users = useAuthStore((s) => s.users);
  const teams = useTeamsStore((s) => s.teams);
  const friendships = useSocialStore((s) => s.friendships);
  const { inviteModal, closeInviteModal, sendFriendlyInvite } = useFriendlyBattlesStore();

  const [targetNick, setTargetNick] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [battleFormat, setBattleFormat] = useState<FriendlyBattleFormat>('doubles');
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
        const aFriend = friendIds.has(a.id) ? 0 : 1;
        const bFriend = friendIds.has(b.id) ? 0 : 1;
        if (aFriend !== bFriend) return aFriend - bFriend;
        return a.username.localeCompare(b.username);
      })
      .slice(0, 6);
  }, [targetNick, selectedUserId, users, currentUserId, friendIds]);

  const quickFriends = useMemo(() => {
    if (!currentUserId) return [];
    return friendships
      .filter(
        (f) =>
          f.status === 'accepted' &&
          (f.requesterId === currentUserId || f.addresseeId === currentUserId)
      )
      .map((f) => ({
        userId: f.requesterId === currentUserId ? f.addresseeId : f.requesterId,
        username: f.requesterId === currentUserId ? f.addresseeUsername : f.requesterUsername,
      }))
      .slice(0, 6);
  }, [friendships, currentUserId]);

  useEffect(() => {
    if (!inviteModal.isOpen) return;
    void useAuthStore.getState().syncUsersFromStorage();
    setTargetNick(inviteModal.prefilledUsername);
    setSelectedUserId(inviteModal.prefilledUserId);
    setErrorMessage(null);
    setIsSubmitting(false);
    if (availableTeams.length > 0 && !availableTeams.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(availableTeams[0].id);
    }
  }, [
    inviteModal.isOpen,
    inviteModal.prefilledUsername,
    inviteModal.prefilledUserId,
    availableTeams,
    selectedTeamId,
  ]);

  if (!inviteModal.isOpen) return null;

  const chosenTeam = availableTeams.find((t) => t.id === selectedTeamId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanedNick = targetNick.trim();
    if (!cleanedNick && !selectedUserId) {
      setErrorMessage('Informe o nick do treinador ou selecione um amigo.');
      return;
    }

    if (!chosenTeam) {
      setErrorMessage('Crie e selecione uma equipe com Pokémon antes de desafiar.');
      return;
    }

    setIsSubmitting(true);
    const result = await sendFriendlyInvite({
      targetUserId: selectedUserId || undefined,
      targetUsername: cleanedNick || undefined,
      battleFormat,
      teamSnapshot: chosenTeam,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setErrorMessage(result.error || 'Não foi possível enviar o convite.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Convidar para Batalha Amistosa"
    >
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
              <Swords className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                Convidar para Batalha Amistosa
              </h3>
              <p className="text-xs text-slate-400">
                Desafie um amigo ou qualquer treinador pelo nick no Showdown integrado.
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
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
                <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-xl bg-slate-950 border border-slate-700 shadow-2xl overflow-hidden">
                  {trainerSuggestions.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setTargetNick(u.username);
                        setSelectedUserId(u.id);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-indigo-600/20 flex items-center justify-between"
                    >
                      <span className="font-semibold">{u.username}</span>
                      {friendIds.has(u.id) ? (
                        <span className="text-[10px] font-semibold text-emerald-400">Amigo</span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Treinador</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {quickFriends.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
                  <Users className="w-3 h-3" />
                  Amigos:
                </span>
                {quickFriends.map((f) => {
                  const isChosen =
                    selectedUserId === f.userId ||
                    targetNick.trim().toLowerCase() === f.username.toLowerCase();
                  return (
                    <button
                      key={f.userId}
                      type="button"
                      onClick={() => {
                        setTargetNick(f.username);
                        setSelectedUserId(f.userId);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        isChosen
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      {f.username}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Formato */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-200">
              Formato da Batalha
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBattleFormat('doubles');
                  if (errorMessage) setErrorMessage(null);
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  battleFormat === 'doubles'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Doubles Custom</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Lv. 50 • 4 de 6 • Sem Tera • Species & Item Clause
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBattleFormat('singles');
                  if (errorMessage) setErrorMessage(null);
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  battleFormat === 'singles'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Singles Custom</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  1v1 • Equipe livre até 6 Pokémon
                </div>
              </button>
            </div>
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

          {errorMessage && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={closeInviteModal}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || availableTeams.length === 0}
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
