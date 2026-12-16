import React, { useEffect, useMemo, useRef, useState, useDeferredValue } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Filter,
  X,
  Plus,
  Swords,
  RotateCcw,
} from 'lucide-react';
import {
  fetchAllAbilitiesIndex,
  fetchAllMovesIndex,
  fetchAllPokemonIndex,
  fetchPokemonIdsByAbility,
  fetchPokemonIdsByMove,
  fetchPokemonIdsByType,
} from '../../services/pokeapi/endpoints';
import {
  buildFilterNarrowingKey,
  intersectCandidateIdSets,
} from '../../domain/calculators/pokemonFilterFusion';
import { getPokemonTypeLabel, POKEMON_TYPES } from '../../domain/constants/types';
import {
  GAME_VERSION_OPTIONS,
  NATIONAL_DEX_VERSION_GROUP,
  getVersionLabel,
} from '../../domain/constants/versionGroups';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { AsyncStateNotice } from '../../components/feedback/AsyncStateNotice';
import { PokemonDetailModal } from '../../components/pokemon/PokemonDetailModal';
import { PokemonStatSortSelect } from '../../components/pokemon/PokemonStatSortSelect';
import { PokemonStatSort, sortPokemonByStats } from '../../domain/calculators/pokemonStatSort';
import { usePokemonBaseStats } from '../../hooks/usePokemonBaseStats';
import { UnifiedPokemonFilterBar } from '../../components/pokemon/UnifiedPokemonFilterBar';
import {
  EMPTY_UNIFIED_FILTER_STATE,
  UnifiedPokemonFilterState,
  countActiveUnifiedFilters,
  createPokemonNameMatcher,
} from '../../domain/calculators/unifiedPokemonFilter';

export const PokedexPage: React.FC = () => {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const { regulations, activeRegulationId } = useRegulationsStore();

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const activeRegulation =
    userRegulations.find((r) => r.id === activeRegulationId) ?? userRegulations[0] ?? null;

  const [unifiedFilter, setUnifiedFilter] =
    useState<UnifiedPokemonFilterState>(EMPTY_UNIFIED_FILTER_STATE);
  const [liveSearchText, setLiveSearchText] = useState('');
  const deferredLiveSearchText = useDeferredValue(liveSearchText);
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [referenceVersionGroup, setReferenceVersionGroup] = useState<string>(
    activeRegulation?.versionGroup ?? NATIONAL_DEX_VERSION_GROUP
  );
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(48);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const primaryType = unifiedFilter.types[0] ?? '';
  const secondaryType = unifiedFilter.types[1] ?? '';
  const abilityFilter = unifiedFilter.abilities[0] ?? '';
  const selectedMoveFilters = unifiedFilter.moves;

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);
      if (!isEditing && event.key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  useEffect(() => {
    if (activeRegulation?.versionGroup) {
      setReferenceVersionGroup(activeRegulation.versionGroup);
    }
  }, [activeRegulation?.versionGroup]);

  const {
    data: allPokemon = [],
    isLoading: isLoadingIndex,
    isError: isIndexError,
    refetch: refetchPokemonIndex,
  } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });

  const {
    data: allAbilities = [],
    isError: isAbilitiesIndexError,
    refetch: refetchAbilitiesIndex,
  } = useQuery({
    queryKey: ['abilities-index'],
    queryFn: fetchAllAbilitiesIndex,
  });

  const {
    data: allMoves = [],
    isError: isMovesIndexError,
    refetch: refetchMovesIndex,
  } = useQuery({
    queryKey: ['moves-index'],
    queryFn: fetchAllMovesIndex,
  });

  const {
    data: primaryTypeIds,
    isLoading: isLoadingType1,
    isError: isPrimaryTypeError,
    refetch: refetchPrimaryType,
  } = useQuery({
    queryKey: ['pokemon-type-ids', primaryType],
    queryFn: () => fetchPokemonIdsByType(primaryType),
    enabled: Boolean(primaryType),
  });

  const {
    data: secondaryTypeIds,
    isLoading: isLoadingType2,
    isError: isSecondaryTypeError,
    refetch: refetchSecondaryType,
  } = useQuery({
    queryKey: ['pokemon-type-ids', secondaryType],
    queryFn: () => fetchPokemonIdsByType(secondaryType),
    enabled: Boolean(secondaryType),
  });

  const normalizedAbility = abilityFilter.trim().toLowerCase().replace(/\s+/g, '-');
  const isAbilityValid = useMemo(
    () => Boolean(normalizedAbility && allAbilities.some((a) => a.name === normalizedAbility)),
    [normalizedAbility, allAbilities]
  );

  const {
    data: abilityIds,
    isLoading: isLoadingAbility,
    isError: isAbilityFilterError,
    refetch: refetchAbilityFilter,
  } = useQuery({
    queryKey: ['pokemon-ability-ids', normalizedAbility],
    queryFn: () => fetchPokemonIdsByAbility(normalizedAbility),
    enabled: isAbilityValid,
  });

  const isPendingFastFilters = Boolean(
    (primaryType && isLoadingType1) ||
      (secondaryType && isLoadingType2) ||
      (isAbilityValid && isLoadingAbility)
  );

  const fastFilterCandidateIds = useMemo(
    () => intersectCandidateIdSets([primaryTypeIds, secondaryTypeIds, abilityIds]),
    [primaryTypeIds, secondaryTypeIds, abilityIds]
  );

  const narrowingKey = useMemo(
    () =>
      buildFilterNarrowingKey({
        primaryType,
        secondaryType,
        ability: isAbilityValid ? normalizedAbility : '',
      }),
    [primaryType, secondaryType, isAbilityValid, normalizedAbility]
  );

  const moveQueries = useQueries({
    queries: selectedMoveFilters.map((moveName: string) => {
      const vgKey = referenceVersionGroup || 'all';
      const hasUnfilteredCache = Boolean(
        queryClient.getQueryData(['pokemon-move-ids', moveName, vgKey, ''])
      );
      const effectiveNarrowingKey = hasUnfilteredCache ? '' : narrowingKey;
      const effectiveCandidates = hasUnfilteredCache ? undefined : fastFilterCandidateIds;

      return {
        queryKey: ['pokemon-move-ids', moveName, vgKey, effectiveNarrowingKey],
        queryFn: () =>
          fetchPokemonIdsByMove(
            moveName,
            referenceVersionGroup || undefined,
            effectiveCandidates
          ),
        enabled: hasUnfilteredCache || !isPendingFastFilters,
      };
    }),
  });
  const isMoveFilterError = moveQueries.some((query) => query.isError);
  const hasSearchError =
    isIndexError ||
    isAbilitiesIndexError ||
    isMovesIndexError ||
    isPrimaryTypeError ||
    isSecondaryTypeError ||
    isAbilityFilterError ||
    isMoveFilterError;

  const retryFailedSearches = async () => {
    const refetches: Promise<unknown>[] = [];
    if (isIndexError) refetches.push(refetchPokemonIndex());
    if (isAbilitiesIndexError) refetches.push(refetchAbilitiesIndex());
    if (isMovesIndexError) refetches.push(refetchMovesIndex());
    if (isPrimaryTypeError) refetches.push(refetchPrimaryType());
    if (isSecondaryTypeError) refetches.push(refetchSecondaryType());
    if (isAbilityFilterError) refetches.push(refetchAbilityFilter());
    if (isStatsError) refetches.push(refetchStats());
    moveQueries.forEach((query) => {
      if (query.isError) refetches.push(query.refetch());
    });
    await Promise.allSettled(refetches);
  };

  const isLoadingMoves = moveQueries.some((q) => q.isLoading);

  const clearAllFilters = () => {
    setUnifiedFilter(EMPTY_UNIFIED_FILTER_STATE);
    setLiveSearchText('');
    setSortBy('default');
  };

  useEffect(() => {
    setVisibleLimit(48);
  }, [
    unifiedFilter,
    liveSearchText,
    referenceVersionGroup,
    sortBy,
  ]);

  const moveDataSignature = moveQueries
    .map((q) => {
      const dataSet = q.data as Set<number> | undefined;
      return `${q.dataUpdatedAt}:${dataSet?.size ?? -1}`;
    })
    .join('|');
  const activeMoveSets = useMemo(
    () => moveQueries.map((q) => q.data).filter((set): set is Set<number> => set instanceof Set),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moveDataSignature]
  );

  const filteredPokemon = useMemo(() => {
    const matchesName = createPokemonNameMatcher(unifiedFilter.nameTerms, deferredLiveSearchText);

    return allPokemon.filter((p) => {
      if (primaryTypeIds && !primaryTypeIds.has(p.id)) return false;
      if (secondaryTypeIds && !secondaryTypeIds.has(p.id)) return false;
      if (abilityIds && !abilityIds.has(p.id)) return false;

      for (let i = 0; i < activeMoveSets.length; i++) {
        if (!activeMoveSets[i].has(p.id)) return false;
      }

      return matchesName(p);
    });
  }, [
    allPokemon,
    primaryTypeIds,
    secondaryTypeIds,
    abilityIds,
    activeMoveSets,
    unifiedFilter.nameTerms,
    deferredLiveSearchText,
  ]);

  const { statsById, isLoading: isLoadingStats, isError: isStatsError, refetch: refetchStats } =
    usePokemonBaseStats(filteredPokemon, sortBy !== 'default' && !isLoadingIndex &&
      !isLoadingType1 && !isLoadingType2 && !isLoadingAbility && !isLoadingMoves);
  const orderedPokemon = useMemo(
    () => statsById ? sortPokemonByStats(filteredPokemon, (pokemon) => pokemon.id, statsById, sortBy) : filteredPokemon,
    [filteredPokemon, statsById, sortBy]
  );
  const displayedPokemon = orderedPokemon.slice(0, visibleLimit);

  const isFiltering =
    isLoadingIndex ||
    isLoadingType1 ||
    isLoadingType2 ||
    isLoadingAbility ||
    isLoadingMoves ||
    isLoadingStats;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      isFiltering ||
      displayedPokemon.length >= filteredPokemon.length
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleLimit((prev) => prev + 48);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [displayedPokemon.length, filteredPokemon.length, isFiltering]);

  const hasActiveFilters = Boolean(
    countActiveUnifiedFilters(unifiedFilter, liveSearchText) > 0 || sortBy !== 'default'
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Cabeçalho */}
      <div className="shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Pokédex Competitiva</h2>
          <p className="text-sm text-slate-400">
            Barra única com tags para <strong>nome, nº, tipos, habilidades e golpes</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase text-slate-400">
              Lista de golpes:
            </span>
            <select
              value={referenceVersionGroup}
              onChange={(e) => setReferenceVersionGroup(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">Todas as Gerações (Qualquer jogo)</option>
              {GAME_VERSION_OPTIONS.map((opt) => (
                <option key={opt.versionGroup} value={opt.versionGroup}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar Filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra de pesquisa única com tags */}
      <div className="shrink-0 rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-3">
        <UnifiedPokemonFilterBar
          value={unifiedFilter}
          onChange={setUnifiedFilter}
          liveText={liveSearchText}
          onLiveTextChange={setLiveSearchText}
          allAbilities={allAbilities}
          allMoves={allMoves}
          enableAbilities
          enableMoves
          enableSpeedFilters={false}
          enableStatusFilter={false}
          inputRef={searchRef}
          onClearAll={clearAllFilters}
          hasExternalFilters={sortBy !== 'default'}
          placeholder="Buscar tudo aqui: nome, nº, tipo (fogo), golpe (trick room), habilidade..."
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="w-full sm:w-64">
            <PokemonStatSortSelect value={sortBy} onChange={setSortBy} defaultLabel="Pokédex (#)" />
          </div>
          <div className="text-xs text-slate-400">
            Dica: digite <code className="text-slate-300">fogo</code>, <code className="text-slate-300">trick room</code> ou clique em <strong className="text-slate-300">Tags</strong> para escolher visualmente.
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
      {hasSearchError || isStatsError ? (
        <AsyncStateNotice
          state="error"
          message="Não foi possível carregar os dados da pesquisa na PokéAPI. Confira a conexão e tente novamente."
          onRetry={retryFailedSearches}
        />
      ) : isFiltering ? (
        <div className="space-y-4">
          <AsyncStateNotice
            state="loading"
            message={
              isLoadingMoves
                ? `Verificando Pokémon que aprendem os golpes selecionados (${
                    referenceVersionGroup
                      ? getVersionLabel(referenceVersionGroup)
                      : 'Todas as Gerações'
                  })...`
                : 'Filtrando Pokémon na PokéAPI...'
            }
          />
          <LoadingSkeleton count={12} />
        </div>
      ) : filteredPokemon.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl space-y-2">
          <p className="text-sm font-medium text-slate-300">
            Nenhum Pokémon encontrado com esses filtros.
          </p>
          <p className="text-xs text-slate-500">
            Tente remover algum golpe, habilidade ou tipo selecionado.
          </p>
        </div>
      ) : (
        <>
          <div className="text-xs text-slate-400">
            Exibindo <strong className="text-slate-200">{displayedPokemon.length}</strong> de{' '}
            <strong className="text-slate-200">{filteredPokemon.length}</strong> Pokémon encontrados
          </div>

          <div className="flex flex-wrap justify-center gap-3.5">
            {displayedPokemon.map((pokemon) => (
              <button
                key={pokemon.id}
                onClick={() => setSelectedPokemonId(pokemon.id)}
                className="w-36 sm:w-40 group flex flex-col items-center p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500 hover:bg-slate-900 transition-all text-center"
              >
                <span className="self-start text-[11px] font-mono text-slate-500">
                  #{String(pokemon.id).padStart(4, '0')}
                </span>
                <img
                  src={pokemon.spriteUrl}
                  alt={pokemon.name}
                  loading="lazy"
                  className="w-20 h-20 object-contain group-hover:scale-110 transition-transform"
                />
                <span className="mt-2 text-sm font-semibold capitalize text-slate-100 truncate w-full">
                  {pokemon.name.replace(/-/g, ' ')}
                </span>
              </button>
            ))}
          </div>

          {displayedPokemon.length < filteredPokemon.length && (
            <div ref={loadMoreRef} className="flex justify-center pt-4">
              <button
                onClick={() => setVisibleLimit((prev) => prev + 48)}
                className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white transition-colors"
              >
                Carregar mais Pokémon
              </button>
            </div>
          )}
        </>
      )}
      </div>

      <PokemonDetailModal
        pokemonId={selectedPokemonId}
        onClose={() => setSelectedPokemonId(null)}
        initialVersionGroup={referenceVersionGroup}
      />
    </div>
  );
};
