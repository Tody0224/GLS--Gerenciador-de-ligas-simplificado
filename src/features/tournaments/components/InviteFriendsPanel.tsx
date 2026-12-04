import React, { useMemo, useState } from 'react';
import { Check, Search, Send, UserPlus, Users } from 'lucide-react';
import { Tournament } from '../../../domain/models/tournament';
import { ChatAttachment } from '../../../domain/models/social';
import { useSocialStore } from '../../../store/useSocialStore';
import { useToastStore } from '../../../store/useToastStore';

interface InviteFriendsPanelProps {
  tournament: Tournament;
  currentUserId: string;
}

export const InviteFriendsPanel: React.FC<InviteFriendsPanelProps> = ({
  tournament,
  currentUserId,
}) => {
  const { friendships, messages, sendMessage } = useSocialStore();
  const pushToast = useToastStore((state) => state.pushToast);
  const [search, setSearch] = useState('');
  const [sendingUserId, setSendingUserId] = useState<string | null>(null);

  const friends = useMemo(() => {
    const acceptedFriendships = friendships.filter(
      (friendship) =>
        friendship.status === 'accepted' &&
        (friendship.requesterId === currentUserId ||
          friendship.addresseeId === currentUserId)
    );

    return acceptedFriendships
      .map((friendship) => {
        const isRequester = friendship.requesterId === currentUserId;
        return {
          friendshipId: friendship.id,
          userId: isRequester ? friendship.addresseeId : friendship.requesterId,
          username: isRequester
            ? friendship.addresseeUsername
            : friendship.requesterUsername,
        };
      })
      .sort((a, b) => a.username.localeCompare(b.username, 'pt-BR'));
  }, [friendships, currentUserId]);

  const participantIds = useMemo(
    () => new Set(tournament.participants.map((participant) => participant.userId)),
    [tournament.participants]
  );

  const invitedUserIds = useMemo(
    () =>
      new Set(
        messages
          .filter(
            (message) =>
              message.senderId === currentUserId &&
              message.attachment?.type === 'tournament_invite' &&
              message.attachment.tournamentId === tournament.id
          )
          .map((message) => message.recipientId)
      ),
    [messages, currentUserId, tournament.id]
  );

  const filteredFriends = friends.filter((friend) =>
    friend.username.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleInvite = async (friendUserId: string, friendUsername: string) => {
    const attachment: ChatAttachment = {
      type: 'tournament_invite',
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      inviteCode: tournament.inviteCode,
      seriesFormat: tournament.seriesFormat,
      battleFormat: tournament.regulationSnapshot.battleFormat,
    };

    setSendingUserId(friendUserId);
    const result = await sendMessage(
      friendUserId,
      `Vem participar do campeonato "${tournament.name}"!`,
      attachment
    );
    setSendingUserId(null);

    if (!result.ok) {
      pushToast({
        variant: 'error',
        title: 'Não foi possível enviar o convite',
        description: result.error,
      });
      return;
    }

    pushToast({
      variant: 'success',
      title: 'Convite enviado',
      description: `${friendUsername} recebeu o convite no chat.`,
    });
  };

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-indigo-600/15 border border-indigo-500/30">
          <UserPlus className="w-5 h-5 text-indigo-300" />
        </div>
        <div>
          <h3 className="text-base font-bold text-white">Convidar Amigos</h3>
          <p className="text-xs text-slate-400">
            Envie o convite do campeonato diretamente pelo chat dos amigos.
          </p>
        </div>
      </div>

      {friends.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center space-y-2">
          <Users className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">
            Você ainda não possui amigos adicionados
          </p>
          <p className="text-xs text-slate-500">
            Adicione treinadores na aba Amigos para convidá-los para campeonatos.
          </p>
        </div>
      ) : (
        <>
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar amigo..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredFriends.map((friend) => {
              const isParticipant = participantIds.has(friend.userId);
              const wasInvited = invitedUserIds.has(friend.userId);
              const isSending = sendingUserId === friend.userId;
              const isDisabled = isParticipant || wasInvited || isSending;

              return (
                <div
                  key={friend.friendshipId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-bold text-white">
                      {friend.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {friend.username}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {isParticipant
                          ? 'Já está no campeonato'
                          : wasInvited
                          ? 'Convite enviado'
                          : 'Disponível para convidar'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleInvite(friend.userId, friend.username)}
                    disabled={isDisabled}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/50 bg-indigo-600/20 px-3 py-2 text-xs font-semibold text-indigo-200 transition-colors hover:bg-indigo-600 hover:text-white disabled:cursor-not-allowed disabled:border-emerald-800/50 disabled:bg-emerald-950/40 disabled:text-emerald-300"
                  >
                    {isParticipant || wasInvited ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isParticipant ? 'Inscrito' : wasInvited ? 'Enviado' : isSending ? 'Enviando...' : 'Convidar'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {filteredFriends.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">
              Nenhum amigo encontrado para esta busca.
            </p>
          )}
        </>
      )}
    </div>
  );
};
