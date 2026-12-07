import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { PokemonBanProposal, Tournament } from '../../../domain/models/tournament';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';

interface PokemonBanVotingPanelProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onPropose: (pokemonId: number, action: 'ban' | 'unban') => Promise<{ ok: boolean; error?: string }>;
  onVote: (proposalId: string, choice: 'yes' | 'no') => Promise<{ ok: boolean; error?: string }>;
  onClearHistory: () => Promise<{ ok: boolean; error?: string }>;
}

export const PokemonBanVotingPanel: React.FC<PokemonBanVotingPanelProps> = ({
  tournament, currentUserId, isOrganizer, onPropose, onVote, onClearHistory,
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
        pokemon.name.includes(normalizedSearch) || String(pokemon.id) === normalizedSearch
      ).slice(0, 12)
    : [], [pokemonIndex, normalizedSearch]);
  const proposals = tournament.pokemonBanProposals ?? [];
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
        }[proposal.cancellationReason]
      : undefined;

    return (
      <div key={proposal.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            {pokemon?.spriteUrl && (
              <img src={pokemon.spriteUrl} alt="" className="h-10 w-10 object-contain" loading="lazy" />
            )}
            <span>
              {proposal.action === 'ban' ? 'Banir' : 'Desbanir'}{' '}
              <span className="capitalize">{pokemon?.name.replace(/-/g, ' ') ?? `Pokémon #${proposal.pokemonId}`}</span>
            </span>
          </div>
          <span className="text-xs font-semibold text-indigo-300">{status}</span>
        </div>
        <p className="text-xs text-slate-400">
          Proposta por {proposer?.username ?? 'participante'} • A favor: {yes} • Contra: {no} • Necessários: {majority} de {proposal.eligibleUserIds.length}
        </p>
        {proposal.status === 'cancelled' && (
          <p className="text-xs text-amber-300">
            {cancellationMessage ?? 'Motivo não registrado: esta proposta foi cancelada antes do sistema guardar explicações.'}
          </p>
        )}
        {myVote && <p className="text-xs text-slate-300">Seu voto: {myVote === 'yes' ? 'a favor' : 'contra'}</p>}
        {proposal.status === 'open' && canVote && proposal.eligibleUserIds.includes(currentUserId) && isParticipant && !myVote && (
          <div className="flex gap-2">
            <button type="button" disabled={working} onClick={() => void run(() => onVote(proposal.id, 'yes'))} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">A favor</button>
            <button type="button" disabled={working} onClick={() => void run(() => onVote(proposal.id, 'no'))} className="rounded-lg bg-rose-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Contra</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
      <div>
        <h3 className="text-base font-bold text-white">Votação de Pokémon</h3>
        <p className="mt-1 text-xs text-slate-400">
          Participantes podem propor banimento ou desbanimento antes do início do campeonato, draft ou leilão.
          A aprovação exige maioria dos participantes atuais; cada participante vota uma vez.
          Se alguém entrar no campeonato, os votos necessários são recalculados sem cancelar votações abertas.
          O início do campeonato cancela as votações abertas.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Um banimento aprovado pode exigir que os participantes reenviem suas equipes.
        </p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-800 bg-rose-950/60 p-3 text-xs text-rose-200">{error}</div>}
      {isParticipant && canVote && (
        isLoading ? (
          <AsyncStateNotice state="loading" message="Carregando Pokémon..." />
        ) : isError ? (
          <AsyncStateNotice state="error" message="Não foi possível carregar os Pokémon." onRetry={async () => { await refetch(); }} />
        ) : (
            <div className="space-y-2">
              <label htmlFor="ban-vote-search" className="block text-xs font-semibold text-slate-300">Propor votação</label>
              <input
                id="ban-vote-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pesquisar Pokémon por nome ou número"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              {tournament.participants.length < 2 && (
                <p className="text-xs text-amber-300">São necessários pelo menos dois participantes.</p>
              )}
              {normalizedSearch && results.length === 0 && (
                <p className="text-xs text-slate-400">Nenhum Pokémon encontrado.</p>
              )}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((pokemon) => {
                  const allowed = isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot);
                  const hasOpenProposal = proposals.some((proposal) => proposal.pokemonId === pokemon.id && proposal.status === 'open');
                  return (
                    <div key={pokemon.id} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2">
                      <img src={pokemon.spriteUrl} alt="" className="h-10 w-10 object-contain" loading="lazy" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold capitalize text-white">
                        {pokemon.name.replace(/-/g, ' ')} <span className="text-slate-500">#{pokemon.id}</span>
                      </span>
                      <button
                        type="button"
                        disabled={working || hasOpenProposal || tournament.participants.length < 2}
                        onClick={() => void run(async () => {
                          const result = await onPropose(pokemon.id, allowed ? 'ban' : 'unban');
                          if (result.ok) setSearch('');
                          return result;
                        })}
                        className="rounded-lg bg-indigo-600 px-2 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        {hasOpenProposal ? 'Em votação' : allowed ? 'Propor banir' : 'Propor desbanir'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
        )
      )}
          {!isParticipant && <p className="text-xs text-slate-400">Somente participantes inscritos podem propor e votar.</p>}
          {!canVote && <p className="text-xs text-amber-300">As votações estão encerradas nesta fase.</p>}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-white">Votações abertas</h4>
            {openProposals.length === 0 && (
              <p className="text-xs text-slate-400">Nenhuma votação aberta.</p>
            )}
            {openProposals.map(renderProposal)}
          </div>
          {proposalHistory.length > 0 && (
            <details className="rounded-lg border border-slate-800 bg-slate-950/60">
              <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold text-slate-300">
                Histórico de propostas ({proposalHistory.length})
              </summary>
              <div className="space-y-2 border-t border-slate-800 p-3">
                {isOrganizer && (
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => {
                      if (window.confirm('Apagar o histórico de propostas? Votações abertas serão mantidas.')) {
                        void run(onClearHistory);
                      }
                    }}
                    className="rounded-lg border border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/60 disabled:opacity-40"
                  >
                    Apagar histórico
                  </button>
                )}
                {proposalHistory.map(renderProposal)}
              </div>
            </details>
          )}
    </section>
  );
};
