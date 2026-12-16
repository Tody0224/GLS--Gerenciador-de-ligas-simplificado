import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { PokemonBanProposal, Tournament } from '../../../domain/models/tournament';
import { isPokemonAllowedInRegulation, isPokemonEligibleByMechanics } from '../../../domain/validators/regulationValidator';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';

interface PokemonBanVotingPanelProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onPropose: (pokemonId: number, action: 'ban' | 'unban') => Promise<{ ok: boolean; error?: string }>;
  onVote: (proposalId: string, choice: 'yes' | 'no') => Promise<{ ok: boolean; error?: string }>;
  onDelete: (proposalId: string) => Promise<{ ok: boolean; error?: string }>;
  onCancel: (proposalId: string) => Promise<{ ok: boolean; error?: string }>;
  onClearHistory: () => Promise<{ ok: boolean; error?: string }>;
}

export const PokemonBanVotingPanel: React.FC<PokemonBanVotingPanelProps> = ({
  tournament, currentUserId, isOrganizer, onPropose, onVote, onDelete, onCancel, onClearHistory,
}) => {
  const [search, setSearch] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const { data: pokemonIndex = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });
  const pokemonById = useMemo(
    () => new Map(pokemonIndex.map((pokemon) => [pokemon.id, pokemon])),
    [pokemonIndex]
  );
  const normalizedSearch = search.trim().toLowerCase().replace(/\s+/g, '-');
  const results = useMemo(() => normalizedSearch
    ? pokemonIndex.filter((pokemon) =>
        pokemon.name.includes(normalizedSearch) ||
        String(pokemon.id) === normalizedSearch ||
        (pokemon.dexNumber !== undefined && String(pokemon.dexNumber) === normalizedSearch)
      ).slice(0, 12)
    : [], [pokemonIndex, normalizedSearch]);
  const proposals = tournament.pokemonBanProposals ?? [];
  const banResults = results.filter((pokemon) => isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot, pokemon.name));
  const unbanResults = results.filter((pokemon) => !isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot, pokemon.name) && isPokemonEligibleByMechanics(pokemon.name, tournament.regulationSnapshot));
  const openProposals = proposals.filter((proposal) => proposal.status === 'open');
  const proposalHistory = proposals.filter((proposal) => proposal.status !== 'open');
  const isParticipant = tournament.participants.some((participant) => participant.userId === currentUserId);
  const canVote = tournament.status === 'inscricoes_abertas' &&
    (tournament.format !== 'snake_draft' || tournament.draft?.status === 'not_started') &&
    (tournament.format !== 'pokemon_auction' || tournament.pokemonAuction?.status === 'not_started');

  const run = async (action: () => Promise<{ ok: boolean; error?: string }>) => {
    setWorking(true);
    setError('');
    try {
      const result = await action();
      if (!result.ok) setError(result.error ?? 'Não foi possível concluir a operação.');
    } finally {
      setWorking(false);
    }
  };

  const renderProposal = (proposal: PokemonBanProposal) => {
    const pokemon = pokemonById.get(proposal.pokemonId);
    const yes = Object.values(proposal.votes).filter((vote) => vote === 'yes').length;
    const no = Object.values(proposal.votes).filter((vote) => vote === 'no').length;
    const majority = Math.floor(proposal.eligibleUserIds.length / 2) + 1;
    const proposer = tournament.participants.find((participant) => participant.userId === proposal.proposedByUserId);
    const myVote = proposal.votes[currentUserId];
    const status = {
      open: 'Aberta',
      approved: 'Aprovada',
      rejected: 'Rejeitada',
      cancelled: 'Cancelada',
    }[proposal.status];
    const cancellationMessage = proposal.cancellationReason
      ? {
          tournament_started: 'O campeonato, draft ou leilão foi iniciado.',
          participants_changed: 'A lista de participantes mudou após a criação da proposta.',
          regulation_changed: 'A situação do Pokémon mudou na regulação.',
          proposer_cancelled: 'O autor cancelou a sugestão.',
        }[proposal.cancellationReason]
      : undefined;

    return (
      <div key={proposal.id} className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F0F2F5]">
            {pokemon?.spriteUrl && (
              <img src={pokemon.spriteUrl} alt="" className="h-10 w-10 object-contain" loading="lazy" />
            )}
            <span>
              <span className={proposal.action === 'ban' ? 'text-rose-400 font-mono uppercase text-xs' : 'text-emerald-400 font-mono uppercase text-xs'}>
                {proposal.action === 'ban' ? 'Banir' : 'Desbanir'}
              </span>{' '}
              <span className="capitalize font-display">{pokemon?.name.replace(/-/g, ' ') ?? `Pokémon #${proposal.pokemonId}`}</span>
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#38C8E8]">{status}</span>
        </div>
        <p className="font-mono text-[11px] text-[#8793A1] tabular-nums">
          Proposta por {proposer?.username ?? 'participante'} • A favor: {yes} • Contra: {no} • Necessários: {majority} de {proposal.eligibleUserIds.length}
        </p>
        {proposal.status === 'cancelled' && (
          <p className="text-xs text-amber-300">
            {cancellationMessage ?? 'Motivo não registrado: esta proposta foi cancelada antes do sistema guardar explicações.'}
          </p>
        )}
        {myVote && <p className="font-mono text-[11px] text-[#F0F2F5]/80">Seu voto: {myVote === 'yes' ? 'a favor' : 'contra'}</p>}
        <div className="flex flex-wrap gap-2">
          {proposal.status === 'open' && proposal.proposedByUserId === currentUserId && (
            <button
              type="button"
              disabled={working}
              onClick={() => {
                if (window.confirm('Cancelar sua sugestão? A votação será encerrada.')) {
                  void run(() => onCancel(proposal.id));
                }
              }}
              className="rounded-sm border border-amber-700/70 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-amber-300 hover:bg-amber-950/60 disabled:opacity-40 transition-colors"
            >
              Cancelar minha sugestão
            </button>
          )}
          {isOrganizer && (
            <button
              type="button"
              disabled={working}
              onClick={() => {
                if (window.confirm('Excluir esta sugestão? Uma decisão já aprovada será mantida na regulação.')) {
                  void run(() => onDelete(proposal.id));
                }
              }}
              className="rounded-sm border border-rose-800/80 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-rose-300 hover:bg-rose-950/60 disabled:opacity-40 transition-colors"
            >
              Excluir sugestão
            </button>
          )}
        </div>
        {proposal.status === 'open' && canVote && proposal.eligibleUserIds.includes(currentUserId) && isParticipant && (
          <div className="flex gap-2">
            <button type="button" disabled={working || myVote === 'yes'} aria-pressed={myVote === 'yes'} onClick={() => void run(() => onVote(proposal.id, 'yes'))} className="rounded-sm bg-emerald-600/20 border border-emerald-600/60 hover:bg-emerald-600 hover:text-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-emerald-300 disabled:opacity-40 transition-colors">A favor</button>
            <button type="button" disabled={working || myVote === 'no'} aria-pressed={myVote === 'no'} onClick={() => void run(() => onVote(proposal.id, 'no'))} className="rounded-sm bg-rose-600/20 border border-rose-700/60 hover:bg-rose-700 hover:text-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-rose-300 disabled:opacity-40 transition-colors">Contra</button>
          </div>
        )}
      </div>
    );
  };

  const renderProposalColumns = (items: PokemonBanProposal[]) => (
    <div className="grid gap-3 sm:grid-cols-2">
      {([
        { action: 'ban' as const, title: 'Banimentos' },
        { action: 'unban' as const, title: 'Desbanimentos' },
      ]).map(({ action, title }) => {
        const matching = items.filter((proposal) => proposal.action === action);
        return (
          <div key={action} className={`space-y-2 rounded-sm border p-3 ${action === 'ban' ? 'border-rose-900/60 bg-rose-950/15' : 'border-emerald-900/60 bg-emerald-950/15'}`}>
            <h5 className={`font-mono text-[11px] uppercase tracking-wider font-bold ${action === 'ban' ? 'text-rose-300' : 'text-emerald-300'}`}>{title}</h5>
            {matching.length ? matching.map(renderProposal) : <p className="text-xs text-[#8793A1]">Nenhuma sugestão nesta coluna.</p>}
          </div>
        );
      })}
    </div>
  );

  return (
    <section className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
      <div>
        <h3 className="font-display text-base font-bold text-[#F0F2F5]">Votação de Pokémon</h3>
        <p className="mt-1 text-xs text-[#8793A1] leading-relaxed">
          Participantes podem propor banimento ou desbanimento antes do início do campeonato, draft ou leilão.
          A aprovação exige maioria dos participantes atuais; é possível mudar o voto enquanto a votação estiver aberta.
          Se alguém entrar no campeonato, os votos necessários são recalculados sem cancelar votações abertas.
          O início do campeonato cancela as votações abertas.
        </p>
        <p className="mt-1 text-xs text-[#8793A1]">
          Um banimento aprovado pode exigir que os participantes reenviem suas equipes.
        </p>
      </div>
      {error && <div role="alert" className="rounded-sm border border-rose-800/80 bg-rose-950/60 p-3 text-xs text-rose-200">{error}</div>}
      {isParticipant && canVote && (
        isLoading ? (
          <AsyncStateNotice state="loading" message="Carregando Pokémon..." />
        ) : isError ? (
          <AsyncStateNotice state="error" message="Não foi possível carregar os Pokémon." onRetry={async () => { await refetch(); }} />
        ) : (
            <div className="space-y-2">
              <label htmlFor="ban-vote-search" className="block font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1]">Propor votação</label>
              <input
                id="ban-vote-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pesquisar Pokémon por nome ou número"
                className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:border-[#38C8E8] focus:outline-none"
              />
              {tournament.participants.length < 2 && (
                <p className="text-xs text-amber-300">São necessários pelo menos dois participantes.</p>
              )}
              {normalizedSearch && results.length === 0 && (
                <p className="text-xs text-[#8793A1]">Nenhum Pokémon encontrado.</p>
              )}
              {normalizedSearch && results.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    { action: 'ban' as const, title: 'Banir Pokémon permitidos', items: banResults },
                    { action: 'unban' as const, title: 'Desbanir Pokémon banidos', items: unbanResults },
                  ]).map(({ action, title, items }) => (
                    <div key={action} className={`space-y-2 rounded-sm border p-3 ${action === 'ban' ? 'border-rose-900/60 bg-rose-950/15' : 'border-emerald-900/60 bg-emerald-950/15'}`}>
                      <h4 className={`font-mono text-[11px] uppercase tracking-wider font-bold ${action === 'ban' ? 'text-rose-300' : 'text-emerald-300'}`}>{title}</h4>
                      {items.length === 0 && <p className="text-xs text-[#8793A1]">Nenhum Pokémon encontrado nesta coluna.</p>}
                      {items.map((pokemon) => {
                        const hasOpenProposal = proposals.some((proposal) => proposal.pokemonId === pokemon.id && proposal.status === 'open');
                        return (
                          <div key={pokemon.id} className="flex items-center gap-2 rounded-sm border border-[#28313C] bg-[#080A0E] p-2">
                            <img src={pokemon.spriteUrl} alt="" className="h-10 w-10 object-contain" loading="lazy" />
                            <span className="min-w-0 flex-1 truncate text-xs font-semibold capitalize text-[#F0F2F5]">
                              {pokemon.name.replace(/-/g, ' ')} <span className="font-mono text-[#8793A1]">#{pokemon.id}</span>
                            </span>
                            <button
                              type="button"
                              disabled={working || hasOpenProposal || tournament.participants.length < 2}
                              onClick={() => void run(async () => {
                                const result = await onPropose(pokemon.id, action);
                                if (result.ok) setSearch('');
                                return result;
                              })}
                              className={`rounded-sm px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider font-semibold text-white disabled:opacity-40 transition-colors ${action === 'ban' ? 'bg-rose-700 hover:bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-600'}`}
                            >
                              {hasOpenProposal ? 'Em votação' : action === 'ban' ? 'Propor banir' : 'Propor desbanir'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
        )
      )}
          {!isParticipant && <p className="text-xs text-[#8793A1]">Somente participantes inscritos podem propor e votar.</p>}
          {!canVote && <p className="text-xs text-amber-300">As votações estão encerradas nesta fase.</p>}
          <div className="space-y-2">
            <h4 className="font-display text-sm font-bold text-[#F0F2F5]">Votações abertas</h4>
            {renderProposalColumns(openProposals)}
          </div>
          {proposalHistory.length > 0 && (
            <details className="rounded-sm border border-[#28313C] bg-[#080A0E]/80">
              <summary className="cursor-pointer px-3 py-2.5 font-mono text-xs uppercase tracking-wider font-semibold text-[#8793A1] hover:text-[#F0F2F5]">
                Histórico de propostas ({proposalHistory.length})
              </summary>
              <div className="space-y-2 border-t border-[#28313C] p-3">
                {isOrganizer && (
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => {
                      if (window.confirm('Apagar o histórico de propostas? Votações abertas serão mantidas.')) {
                        void run(onClearHistory);
                      }
                    }}
                    className="rounded-sm border border-rose-800/80 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-rose-300 hover:bg-rose-950/60 disabled:opacity-40"
                  >
                    Apagar histórico
                  </button>
                )}
                {renderProposalColumns(proposalHistory)}
              </div>
            </details>
          )}
    </section>
  );
};
