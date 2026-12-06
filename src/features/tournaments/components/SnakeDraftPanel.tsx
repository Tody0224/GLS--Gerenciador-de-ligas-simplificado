import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Dices, LoaderCircle, Search } from 'lucide-react';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { getSnakeDraftPriority } from '../../../domain/calculators/snakeDraft';
import { Tournament } from '../../../domain/models/tournament';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { usePokemonBaseStats } from '../../../hooks/usePokemonBaseStats';

interface SnakeDraftPanelProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onStartDraft: (
    eligiblePokemonIds: number[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onSubmitPick: (pokemonId: number) => Promise<{ ok: boolean; error?: string }>;
}

export const SnakeDraftPanel: React.FC<SnakeDraftPanelProps> = ({
  tournament,
  currentUserId,
  isOrganizer,
  onStartDraft,
  onSubmitPick,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const draft = tournament.draft;

  const {
    data: pokemonIndex = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });

  const pokemonById = useMemo(
    () => new Map(pokemonIndex.map((pokemon) => [pokemon.id, pokemon])),
    [pokemonIndex]
  );
  const regulationPokemon = useMemo(
    () =>
      pokemonIndex.filter((pokemon) =>
        isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot)
      ),
    [pokemonIndex, tournament.regulationSnapshot]
  );
  const availablePokemon = useMemo(() => {
    if (!draft) return [];
    if (draft.status === 'not_started') return regulationPokemon;
    const takenPokemonIds = new Set(
      Object.values(draft.picksByParticipant).flat()
    );
    return pokemonIndex.filter(
      (pokemon) =>
        draft.eligiblePokemonIds.includes(pokemon.id) &&
        !takenPokemonIds.has(pokemon.id) &&
        isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot)
    );
  }, [draft, pokemonIndex, regulationPokemon, tournament.regulationSnapshot]);
  const matchingPokemon = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase().replace(/\s+/g, '-');
    return availablePokemon
      .filter((pokemon) => !normalizedSearch || pokemon.name.includes(normalizedSearch));
  }, [availablePokemon, search]);
  const { statsById, isLoading: isLoadingStats, isError: isStatsError, refetch: refetchStats } =
    usePokemonBaseStats(matchingPokemon, sortBy !== 'default' && draft?.status === 'in_progress');
  const searchResults = useMemo(() => (
    statsById ? sortPokemonByStats(matchingPokemon, (pokemon) => pokemon.id, statsById, sortBy) : matchingPokemon
  ).slice(0, 12), [matchingPokemon, statsById, sortBy]);

  if (!draft || tournament.format !== 'snake_draft') return null;

  const startDraft = async () => {
    setIsStarting(true);
    setError('');
    const eligiblePokemonIds = regulationPokemon.map((pokemon) => pokemon.id);
    try {
      const result = await onStartDraft(eligiblePokemonIds);
      if (!result.ok) setError(result.error ?? 'Não foi possível iniciar o draft.');
    } finally {
      setIsStarting(false);
    }
  };

  const submitPick = async () => {
    if (selectedPokemonId === null) return;
    setIsSubmitting(true);
    setError('');
    try {
      const result = await onSubmitPick(selectedPokemonId);
      if (!result.ok) {
        setError(result.error ?? 'Não foi possível enviar o pick.');
      } else {
        setSelectedPokemonId(null);
        setSearch('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isParticipant = draft.participantOrder.includes(currentUserId);
  const isPickAccepted = draft.currentRoundAcceptedUserIds.includes(currentUserId);
  const isPickSubmitted =
    draft.currentRoundSubmittedUserIds.includes(currentUserId);
  const activeParticipantIds = draft.participantOrder.filter(
    (userId) =>
      (draft.picksByParticipant[userId]?.length ?? 0) < draft.pickCount &&
      !draft.currentRoundAcceptedUserIds.includes(userId)
  );
  const submittedCount = activeParticipantIds.filter(
    (userId) => draft.currentRoundSubmittedUserIds.includes(userId)
  ).length;
  const priorityOrder = getSnakeDraftPriority(
    draft.participantOrder,
    draft.currentRound
  );
  const leadingParticipant = tournament.participants.find(
    (participant) => participant.userId === priorityOrder[0]
  );
  const latestRoundLabel = draft.currentRound > 1 ? draft.currentRound - 1 : draft.currentRound;

  return (
    <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-indigo-300">
            <Dices className="w-5 h-5" />
            <h3 className="text-base font-bold text-white">Draft Snake simultâneo</h3>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Todos enviam um pick por rodada. Picks repetidos são resolvidos pela prioridade
            snake; quem perder a disputa escolhe novamente.
          </p>
        </div>
        {draft.status === 'in_progress' && (
          <span className="rounded-lg bg-indigo-950 px-3 py-1.5 text-xs font-bold text-indigo-200">
            Rodada {draft.currentRound} de {draft.pickCount}
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-800 bg-rose-950/60 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {draft.status === 'not_started' && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
          <p className="text-sm text-slate-300">
            O organizador inicia o draft quando as inscrições estiverem prontas. A ordem
            inicial será sorteada e alternará a cada rodada.
          </p>
          {isError ? (
            <AsyncStateNotice
              state="error"
              message="Não foi possível carregar a lista de Pokémon necessária para iniciar o draft."
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <AsyncStateNotice state="loading" message="Carregando Pokémon disponíveis..." />
          ) : (
            <p className="text-xs text-slate-400">
              Pokémon permitidos pela regulação: {regulationPokemon.length}
              {' • '}Necessários: {tournament.participants.length * draft.pickCount}
            </p>
          )}
          {isOrganizer && (
            <button
              type="button"
              onClick={() => void startDraft()}
              disabled={
                isStarting ||
                isLoading ||
                isError ||
                tournament.participants.length < 2 ||
                regulationPokemon.length <
                  tournament.participants.length * draft.pickCount
              }
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isStarting ? 'Iniciando draft...' : 'Iniciar Draft'}
            </button>
          )}
          {tournament.participants.length < 2 && (
            <p className="text-xs text-amber-300">
              São necessários pelo menos dois participantes para iniciar.
            </p>
          )}
        </div>
      )}

      {draft.status === 'in_progress' && (
        <>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              {leadingParticipant && (
                <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-indigo-700/50 bg-indigo-950/45 px-3 py-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                      Prioridade inicial da rodada
                    </p>
                    <p className="text-sm font-bold text-white">{leadingParticipant.username}</p>
                  </div>
                  <Dices className="h-5 w-5 text-indigo-400" />
                </div>
              )}
            <p className="text-xs font-semibold text-slate-200">
              Prioridade desta rodada
              <span className="ml-2 font-normal text-slate-400">
                {priorityOrder
                  .map((userId) =>
                    tournament.participants.find((participant) => participant.userId === userId)
                      ?.username ?? userId
                  )
                  .join(' → ')}
              </span>
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Picks enviados: {submittedCount}/{activeParticipantIds.length}. As escolhas só
              são reveladas quando todos enviarem.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {draft.participantOrder.map((userId) => {
                const participant = tournament.participants.find((item) => item.userId === userId);
                const picks = draft.picksByParticipant[userId]?.length ?? 0;
                const accepted = draft.currentRoundAcceptedUserIds.includes(userId);
                const submitted = draft.currentRoundSubmittedUserIds.includes(userId);
                return (
                  <div
                    key={userId}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                      userId === priorityOrder[0]
                        ? 'border-indigo-500/60 bg-indigo-950/40'
                        : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <p className="truncate font-semibold text-slate-200">
                      {participant?.username ?? userId}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      {picks}/{draft.pickCount} escolhas
                      {' · '}
                      {accepted ? 'confirmado' : submitted ? 'enviado' : 'pendente'}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[10px] text-slate-500">
              Rodada de referência: {latestRoundLabel}
            </p>
          </div>

          {!isParticipant ? (
            <p className="text-sm text-amber-300">
              Somente participantes inscritos podem fazer picks neste draft.
            </p>
          ) : isPickAccepted ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-800 bg-emerald-950/30 p-4 text-sm text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              Seu pick da rodada foi confirmado. Aguarde os demais participantes.
            </div>
          ) : isPickSubmitted ? (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-800 bg-indigo-950/30 p-4 text-sm text-indigo-200">
              <LoaderCircle className="h-5 w-5 shrink-0 animate-spin" />
              Escolha enviada. Ela será revelada após todos enviarem o pick.
            </div>
          ) : isError ? (
            <AsyncStateNotice
              state="error"
              message="Não foi possível carregar os Pokémon para o draft."
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <AsyncStateNotice state="loading" message="Carregando Pokémon disponíveis..." />
          ) : (
            <div className="space-y-3">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar Pokémon disponível"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <PokemonStatSortSelect value={sortBy} onChange={setSortBy} />

              {isStatsError ? (
                <AsyncStateNotice state="error" message="Não foi possível carregar os atributos base dos Pokémon." onRetry={() => void refetchStats()} />
              ) : isLoadingStats ? (
                <AsyncStateNotice state="loading" message="Carregando atributos base para ordenar..." />
              ) : searchResults.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {searchResults.map((pokemon) => (
                    <button
                      type="button"
                      key={pokemon.id}
                      onClick={() => setSelectedPokemonId(pokemon.id)}
                      aria-pressed={selectedPokemonId === pokemon.id}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-xs font-semibold capitalize transition-colors ${
                        selectedPokemonId === pokemon.id
                          ? 'border-indigo-500 bg-indigo-600/20 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <img src={pokemon.spriteUrl} alt="" className="h-8 w-8 object-contain" />
                      <span className="truncate">{pokemon.name.replace(/-/g, ' ')}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Nenhum Pokémon disponível encontrado.</p>
              )}

              <button
                type="button"
                onClick={() => void submitPick()}
                disabled={selectedPokemonId === null || isSubmitting}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? 'Enviando pick...' : 'Confirmar pick desta rodada'}
              </button>
            </div>
          )}
        </>
      )}

      {draft.status === 'completed' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-emerald-800 bg-emerald-950/30 p-4 text-sm text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            Draft concluído. Monte uma equipe com os seis Pokémon que você conquistou.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {draft.participantOrder.map((userId, index) => {
              const participant = tournament.participants.find((item) => item.userId === userId);
              return (
                <div
                  key={userId}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                >
                  <p className="mb-2 text-xs font-bold text-slate-200">
                    #{index + 1} {participant?.username ?? userId}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(draft.picksByParticipant[userId] ?? []).map((pokemonId) => {
                      const pokemon = pokemonById.get(pokemonId);
                      return (
                        <span
                          key={pokemonId}
                          title={pokemon?.name ?? `Pokémon ${pokemonId}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] capitalize text-slate-300"
                        >
                          {pokemon && <img src={pokemon.spriteUrl} alt="" className="h-5 w-5" />}
                          {pokemon?.name.replace(/-/g, ' ') ?? `#${pokemonId}`}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
