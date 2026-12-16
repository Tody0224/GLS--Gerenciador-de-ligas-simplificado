import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, Coins, Gavel, LoaderCircle, Search } from 'lucide-react';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { Tournament } from '../../../domain/models/tournament';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { usePokemonBaseStats } from '../../../hooks/usePokemonBaseStats';

interface AuctionActionResult {
  ok: boolean;
  error?: string;
}

interface PokemonAuctionPanelProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onStartAuction: (eligiblePokemonIds: number[]) => Promise<AuctionActionResult>;
  onNominate: (pokemonId: number, openingBid: number) => Promise<AuctionActionResult>;
  onBid: (amount: number) => Promise<AuctionActionResult>;
  onResolve: () => Promise<AuctionActionResult>;
}

export const PokemonAuctionPanel: React.FC<PokemonAuctionPanelProps> = ({
  tournament,
  currentUserId,
  isOrganizer,
  onStartAuction,
  onNominate,
  onBid,
  onResolve,
}) => {
  const auction = tournament.pokemonAuction;
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [openingBid, setOpeningBid] = useState(1);
  const [bidAmount, setBidAmount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const onResolveRef = useRef(onResolve);

  useEffect(() => {
    onResolveRef.current = onResolve;
  }, [onResolve]);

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
  const eligiblePokemonIds = useMemo(
    () =>
      pokemonIndex
        .filter((pokemon) =>
          isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot, pokemon.name)
        )
        .map((pokemon) => pokemon.id),
    [pokemonIndex, tournament.regulationSnapshot]
  );
  const activeLot = auction?.lots.find((lot) => lot.id === auction.activeLotId);
  const currentParticipant = tournament.participants.find(
    (participant) => participant.userId === currentUserId
  );
  const currentRoster = auction?.rosters[currentUserId] ?? [];
  const availablePokemon = useMemo(() => {
    if (!auction) return [];
    const alreadyNominated = new Set(auction.lots.map((lot) => lot.pokemonId));
    return pokemonIndex.filter(
      (pokemon) =>
        auction.eligiblePokemonIds.includes(pokemon.id) &&
        !alreadyNominated.has(pokemon.id) &&
        isPokemonAllowedInRegulation(pokemon.id, tournament.regulationSnapshot, pokemon.name)
    );
  }, [auction, pokemonIndex, tournament.regulationSnapshot]);
  const matchingPokemon = useMemo(() => {
    const normalized = search.trim().toLowerCase().replace(/\s+/g, '-');
    return availablePokemon
      .filter(
        (pokemon) =>
          !normalized ||
          pokemon.name.toLowerCase().includes(normalized) ||
          String(pokemon.id) === normalized ||
          (pokemon.dexNumber !== undefined && String(pokemon.dexNumber) === normalized)
      );
  }, [availablePokemon, search]);
  const { statsById, isLoading: isLoadingStats, isError: isStatsError, refetch: refetchStats } =
    usePokemonBaseStats(matchingPokemon, sortBy !== 'default' && auction?.status === 'in_progress');
  const searchResults = useMemo(() => (
    statsById ? sortPokemonByStats(matchingPokemon, (pokemon) => pokemon.id, statsById, sortBy) : matchingPokemon
  ).slice(0, 60), [matchingPokemon, statsById, sortBy]);
  const remainingSeconds = activeLot
    ? Math.max(0, Math.ceil((Date.parse(activeLot.closesAt) - now) / 1000))
    : 0;
  const isCurrentNominator = auction?.currentNominatorUserId === currentUserId;
  const isHighestBidder = activeLot?.highestBidderUserId === currentUserId;
  const canBid = Boolean(
    auction &&
      activeLot &&
      currentParticipant &&
      !isHighestBidder &&
      currentRoster.length < auction.rosterSize &&
      auction.status === 'in_progress'
  );
  const minimumBid = activeLot && auction
    ? activeLot.highestBid + auction.minBidIncrement
    : 0;
  const recentLots = auction?.lots
    .filter((lot) => lot.status === 'sold')
    .slice(-4)
    .reverse() ?? [];
  const currentNominator = tournament.participants.find(
    (participant) => participant.userId === auction?.currentNominatorUserId
  );

  useEffect(() => {
    if (!activeLot) return;
    setNow(Date.now());
    const intervalId = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (currentTime >= Date.parse(activeLot.closesAt)) {
        window.clearInterval(intervalId);
        void onResolveRef.current();
      }
    }, 500);
    return () => window.clearInterval(intervalId);
  }, [activeLot?.id, activeLot?.closesAt]);

  useEffect(() => {
    if (activeLot) setBidAmount(activeLot.highestBid + (auction?.minBidIncrement ?? 1));
  }, [activeLot?.id, activeLot?.highestBid, auction?.minBidIncrement]);

  const runAction = async (action: () => Promise<AuctionActionResult>) => {
    setError('');
    setWorking(true);
    try {
      const result = await action();
      if (!result.ok) setError(result.error ?? 'Não foi possível concluir a ação.');
    } finally {
      setWorking(false);
    }
  };

  const submitNomination = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedPokemonId === null) {
      setError('Selecione um Pokémon para indicar.');
      return;
    }
    void runAction(() => onNominate(selectedPokemonId, openingBid));
  };

  const submitBid = (event: React.FormEvent) => {
    event.preventDefault();
    void runAction(() => onBid(bidAmount));
  };

  if (!auction) {
    return (
      <div className="rounded-sm border border-rose-800/80 bg-rose-950/40 p-5 text-sm text-rose-200">
        O estado do leilão está ausente. Sincronize o campeonato ou contate o organizador.
      </div>
    );
  }

  if (isLoading) {
    return (
      <AsyncStateNotice
        state="loading"
        message="Carregando Pokémon disponíveis para o leilão..."
      />
    );
  }
  if (isError) {
    return (
      <AsyncStateNotice
        state="error"
        onRetry={() => void refetch()}
        message="Não foi possível carregar a lista de Pokémon."
      />
    );
  }

  if (auction.status === 'not_started') {
    const requiredPokemonCount = tournament.participants.length * auction.rosterSize;
    return (
      <section className="rounded-sm border border-[#28313C] bg-[#11151B] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Gavel className="h-6 w-6 text-amber-400" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#F0F2F5]">Leilão Pokémon</h2>
            <p className="text-xs text-[#8793A1]">
              Cada participante indica um Pokémon na sua vez; o organizador não escolhe os lotes.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 text-[#8793A1]">
            Saldo inicial: <strong className="font-mono text-[#F0F2F5] tabular-nums">{auction.initialBudget} créditos</strong>
          </div>
          <div className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 text-[#8793A1]">
            Incremento: <strong className="font-mono text-[#F0F2F5] tabular-nums">{auction.minBidIncrement} créditos</strong>
          </div>
          <div className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 text-[#8793A1]">
            Tempo por lance: <strong className="font-mono text-[#F0F2F5] tabular-nums">{auction.durationSeconds} segundos</strong>
          </div>
        </div>
        {isOrganizer && (
          <button
            type="button"
            disabled={working || tournament.participants.length < 2 || eligiblePokemonIds.length < requiredPokemonCount}
            onClick={() =>
              void runAction(() => onStartAuction(eligiblePokemonIds))
            }
            className="rounded-sm bg-amber-500 hover:bg-amber-400 px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
          >
            {working ? 'Iniciando...' : 'Iniciar leilão'}
          </button>
        )}
        {eligiblePokemonIds.length < requiredPokemonCount && (
          <p className="text-xs text-rose-300">
            A regulação tem {eligiblePokemonIds.length} Pokémon permitidos; são necessários ao menos{' '}
            {requiredPokemonCount} para os elencos.
          </p>
        )}
        {tournament.participants.length < 2 && (
          <p className="text-xs text-amber-300">São necessários pelo menos dois participantes.</p>
        )}
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="rounded-sm border border-rose-800/80 bg-rose-950/70 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <section className="rounded-sm border border-[#28313C] bg-[#11151B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gavel className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base font-bold text-[#F0F2F5]">
              {auction.status === 'completed' ? 'Leilão concluído' : `Rodada ${auction.currentRound}`}
            </h2>
          </div>
          {activeLot && (
            <div className="inline-flex items-center gap-1.5 rounded-sm border border-amber-500/40 bg-amber-950/50 px-3 py-1.5 font-mono text-xs font-bold text-amber-200 tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {remainingSeconds}s
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {tournament.participants.map((participant) => (
            <div key={participant.userId} className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 text-xs">
              <strong className="block truncate text-[#F0F2F5]">{participant.username}</strong>
              <span className="font-mono text-[11px] text-[#8793A1] tabular-nums">
                {auction.rosters[participant.userId]?.length ?? 0}/{auction.rosterSize} Pokémon
              </span>
              <span className="mt-1 flex items-center gap-1 font-mono text-amber-300 tabular-nums">
                <Coins className="h-3 w-3" />
                {auction.balances[participant.userId] ?? auction.initialBudget}
              </span>
              {auction.currentNominatorUserId === participant.userId && (
                <span className="mt-2 inline-flex rounded-sm border border-[#38C8E8]/40 bg-[#38C8E8]/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider font-bold text-[#38C8E8]">
                  Próxima indicação
                </span>
              )}
            </div>
          ))}
        </div>

        {auction.status === 'completed' ? (
          <p className="rounded-sm border border-emerald-700/60 bg-emerald-950/25 p-4 text-sm text-emerald-200">
            Todos os elencos de 10 Pokémon estão completos. Em cada partida, selecione 6 do seu elenco
            e escolha 4 para entrar em campo.
          </p>
        ) : activeLot ? (
          <div className="space-y-4 rounded-sm border border-amber-500/40 bg-amber-950/15 p-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-300">
                Pokémon em leilão
              </p>
              <h3 className="font-display text-lg font-bold capitalize text-[#F0F2F5]">
                {pokemonById.get(activeLot.pokemonId)?.name.replace(/-/g, ' ') ?? `Pokémon #${activeLot.pokemonId}`}
              </h3>
              <p className="text-xs text-[#8793A1]">
                Indicado por{' '}
                {tournament.participants.find((p) => p.userId === activeLot.nominatorUserId)?.username ??
                  activeLot.nominatorUserId}
                {' · '}lance atual <span className="font-mono text-amber-300 tabular-nums">{activeLot.highestBid}</span> créditos por{' '}
                {tournament.participants.find((p) => p.userId === activeLot.highestBidderUserId)?.username ??
                  activeLot.highestBidderUserId}
              </p>
            </div>

            <ol className="max-h-28 space-y-1 overflow-y-auto text-xs text-[#F0F2F5]/85">
              {activeLot.bids.map((bid, index) => (
                <li key={`${bid.userId}-${bid.createdAt}-${index}`} className="flex justify-between gap-2 border-b border-[#28313C]/60 pb-1 last:border-b-0">
                  <span>{tournament.participants.find((p) => p.userId === bid.userId)?.username ?? bid.userId}</span>
                  <strong className="font-mono text-amber-300 tabular-nums">{bid.amount} créditos</strong>
                </li>
              ))}
            </ol>

            {canBid && (
              <form onSubmit={submitBid} className="flex flex-wrap items-end gap-2">
                <label className="min-w-36 flex-1 space-y-1">
                  <span className="block font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1]">
                    Seu lance (mínimo {minimumBid})
                  </span>
                  <input
                    type="number"
                    min={minimumBid}
                    step={1}
                    value={bidAmount}
                    onChange={(event) => setBidAmount(Number(event.target.value))}
                    className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 font-mono text-sm text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={working || remainingSeconds <= 0}
                  className="rounded-sm bg-amber-500 hover:bg-amber-400 px-4 py-2 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] disabled:opacity-40 transition-colors"
                >
                  {working ? 'Enviando...' : 'Dar lance'}
                </button>
              </form>
            )}
            {isHighestBidder && (
              <p className="text-xs text-emerald-300">
                Você já possui o maior lance atual neste Pokémon.
              </p>
            )}
            {currentRoster.length >= auction.rosterSize && (
              <p className="text-xs text-[#8793A1]">Seu elenco está completo; você não pode dar mais lances.</p>
            )}
          </div>
        ) : auction.currentNominatorUserId ? (
          <div className="rounded-sm border border-[#38C8E8]/40 bg-[#38C8E8]/5 p-4 space-y-3">
            {currentNominator && (
              <div className="flex items-center justify-between gap-3 rounded-sm border border-[#38C8E8]/40 bg-[#38C8E8]/10 px-3 py-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#38C8E8]">
                  Vez de indicar
                </span>
                <strong className="font-display text-sm text-[#F0F2F5]">{currentNominator.username}</strong>
              </div>
            )}
            <p className="text-sm text-[#F0F2F5]/85">
              Próxima indicação:{' '}
              <strong className="text-[#F0F2F5]">
                {tournament.participants.find((p) => p.userId === auction.currentNominatorUserId)?.username ??
                  auction.currentNominatorUserId}
              </strong>
            </p>
            {isCurrentNominator && (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#8793A1]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar Pokémon para indicar..."
                    className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] py-2 pl-9 pr-3 text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:border-[#38C8E8] focus:outline-none"
                  />
                </div>
                <PokemonStatSortSelect value={sortBy} onChange={setSortBy} />
                {isStatsError ? (
                  <AsyncStateNotice state="error" message="Não foi possível carregar os atributos base dos Pokémon." onRetry={() => void refetchStats()} />
                ) : isLoadingStats ? (
                  <AsyncStateNotice state="loading" message="Carregando atributos base para ordenar..." />
                ) : (
                <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                  {searchResults.map((pokemon) => (
                    <button
                      type="button"
                      key={pokemon.id}
                      onClick={() => setSelectedPokemonId(pokemon.id)}
                      aria-pressed={selectedPokemonId === pokemon.id}
                      className={`rounded-sm border px-3 py-2 text-left text-xs capitalize transition-colors ${
                        selectedPokemonId === pokemon.id
                          ? 'border-amber-400 bg-amber-950/60 text-amber-100'
                          : 'border-[#28313C] bg-[#080A0E] text-[#8793A1] hover:border-[#38C8E8]/40 hover:text-[#F0F2F5]'
                      }`}
                    >
                      {pokemon.name}
                    </button>
                  ))}
                </div>
                )}
                <form onSubmit={submitNomination} className="flex flex-wrap items-end gap-2">
                  <label className="min-w-36 flex-1 space-y-1">
                    <span className="block font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1]">Lance inicial</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={openingBid}
                      onChange={(event) => setOpeningBid(Number(event.target.value))}
                      className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 font-mono text-sm text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={working || selectedPokemonId === null}
                    className="rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] px-4 py-2 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] disabled:opacity-40 transition-colors"
                  >
                    {working ? 'Abrindo...' : 'Indicar Pokémon'}
                  </button>
                </form>
                <p className="text-[11px] text-[#8793A1]">
                  Sua indicação já é seu lance inicial. Se ninguém cobrir, você arremata pelo valor informado.
                </p>
              </>
            )}
          </div>
        ) : null}
      </section>

      {recentLots.length > 0 && (
        <section className="rounded-sm border border-[#28313C] bg-[#11151B] p-4">
          <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-[#F0F2F5]">
            <Clock className="h-4 w-4 text-amber-400" />
            Últimos arremates
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {recentLots.map((lot) => (
              <div key={lot.id} className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3 text-xs">
                <p className="truncate font-bold capitalize text-[#F0F2F5]">
                  {pokemonById.get(lot.pokemonId)?.name.replace(/-/g, ' ') ?? `#${lot.pokemonId}`}
                </p>
                <p className="mt-1 truncate text-[#8793A1]">
                  {tournament.participants.find((participant) => participant.userId === lot.winnerUserId)?.username ??
                    lot.winnerUserId}
                </p>
                <p className="mt-2 font-mono font-bold text-amber-300 tabular-nums">{lot.finalPrice ?? lot.highestBid} créditos</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {auction.status === 'completed' && (
        <section className="rounded-sm border border-[#28313C] bg-[#11151B] p-5">
          <h3 className="mb-3 font-display text-sm font-bold text-[#F0F2F5]">Elencos conquistados</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {tournament.participants.map((participant) => (
              <div key={participant.userId} className="rounded-sm border border-[#28313C] bg-[#080A0E] p-3">
                <p className="mb-2 text-xs font-semibold text-[#F0F2F5]">{participant.username}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(auction.rosters[participant.userId] ?? []).map((pokemonId) => (
                    <span key={pokemonId} className="rounded-sm border border-[#28313C] bg-[#11151B] px-2 py-1 text-[11px] text-[#8793A1]">
                      {pokemonById.get(pokemonId)?.name ?? `#${pokemonId}`}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {working && (
        <p className="flex items-center gap-2 font-mono text-xs text-[#8793A1]">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#38C8E8]" />
          Sincronizando leilão...
        </p>
      )}
    </div>
  );
};
