import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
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
  fetchPokemonDetail,
  fetchPokemonIdsByAbility,
  fetchPokemonIdsByMove,
  fetchPokemonIdsByType,
} from '../../services/pokeapi/endpoints';
import { getPokemonTypeLabel, POKEMON_TYPES } from '../../domain/constants/types';
import {
  GAME_VERSION_OPTIONS,
  NATIONAL_DEX_VERSION_GROUP,
  getVersionLabel,
} from '../../domain/constants/versionGroups';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { TypeBadge } from '../../components/pokemon/TypeBadge';
import { StatBar } from '../../components/pokemon/StatBar';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { STAT_SHORT_LABELS } from '../../domain/constants/natures';
import { AsyncStateNotice } from '../../components/feedback/AsyncStateNotice';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export const PokedexPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const { regulations, activeRegulationId } = useRegulationsStore();

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const activeRegulation =
    userRegulations.find((r) => r.id === activeRegulationId) ?? userRegulations[0] ?? null;

  const [searchTerm, setSearchTerm] = useState('');
  const [primaryType, setPrimaryType] = useState('');
  const [secondaryType, setSecondaryType] = useState('');
  const [abilityFilter, setAbilityFilter] = useState('');
  const [moveInput, setMoveInput] = useState('');
  const [selectedMoveFilters, setSelectedMoveFilters] = useState<string[]>([]);
  const [referenceVersionGroup, setReferenceVersionGroup] = useState<string>(
    activeRegulation?.versionGroup ?? NATIONAL_DEX_VERSION_GROUP
  );
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(48);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  useEscapeKey(selectedPokemonId !== null, () => setSelectedPokemonId(null));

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

  const moveQueries = useQueries({
    queries: selectedMoveFilters.map((moveName) => ({
      queryKey: ['pokemon-move-ids', moveName, referenceVersionGroup || 'all'],
      queryFn: () => fetchPokemonIdsByMove(moveName, referenceVersionGroup || undefined),
    })),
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
    moveQueries.forEach((query) => {
      if (query.isError) refetches.push(query.refetch());
    });
    await Promise.allSettled(refetches);
  };

  const { data: selectedDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['pokemon-detail', selectedPokemonId],
    queryFn: () => fetchPokemonDetail(selectedPokemonId!),
    enabled: selectedPokemonId !== null,
  });

  const isLoadingMoves = moveQueries.some((q) => q.isLoading);

  const handleAddMoveFilter = (rawMoveValue: string) => {
    const normalized = rawMoveValue.trim().toLowerCase().replace(/\s+/g, '-');
    if (!normalized) return;

    if (allMoves.length > 0) {
      const existsInApi = allMoves.some((m) => m.name === normalized);
      if (!existsInApi) return;
    }

    if (!selectedMoveFilters.includes(normalized)) {
      setSelectedMoveFilters((prev) => [...prev, normalized]);
    }
    setMoveInput('');
  };

  const handleRemoveMoveFilter = (moveName: string) => {
    setSelectedMoveFilters((prev) => prev.filter((m) => m !== moveName));
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setPrimaryType('');
    setSecondaryType('');
    setAbilityFilter('');
    setMoveInput('');
    setSelectedMoveFilters([]);
  };

  useEffect(() => {
    setVisibleLimit(48);
  }, [
    searchTerm,
    primaryType,
    secondaryType,
    normalizedAbility,
    selectedMoveFilters,
    referenceVersionGroup,
  ]);

  const filteredPokemon = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const activeMoveSets = moveQueries
      .map((q) => q.data)
      .filter((set): set is Set<number> => set instanceof Set);

    return allPokemon.filter((p) => {
      if (primaryTypeIds && !primaryTypeIds.has(p.id)) return false;
      if (secondaryTypeIds && !secondaryTypeIds.has(p.id)) return false;
      if (abilityIds && !abilityIds.has(p.id)) return false;

      for (const moveSet of activeMoveSets) {
        if (!moveSet.has(p.id)) return false;
      }

      if (!query) return true;
      return p.name.toLowerCase().includes(query) || String(p.id) === query;
    });
  }, [
    allPokemon,
    primaryTypeIds,
    secondaryTypeIds,
    abilityIds,
    moveQueries,
    searchTerm,
  ]);

  const displayedPokemon = filteredPokemon.slice(0, visibleLimit);

  const isFiltering =
    isLoadingIndex ||
    isLoadingType1 ||
    isLoadingType2 ||
    isLoadingAbility ||
    isLoadingMoves;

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
    searchTerm ||
      primaryType ||
      secondaryType ||
      abilityFilter ||
      selectedMoveFilters.length > 0
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Cabeçalho */}
      <div className="shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Pokédex Competitiva</h2>
          <p className="text-sm text-slate-400">
            Pesquise por nome, número, <strong>tipos</strong>, <strong>habilidade</strong> e <strong>múltiplos golpes</strong> simultaneamente.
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

      {/* Barra de filtros avançados */}
      <div className="shrink-0 rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Nome ou nº Pokédex..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="relative flex items-center">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <select
              value={primaryType}
              onChange={(e) => setPrimaryType(e.target.value)}
              className="w-full pl-8 pr-6 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white capitalize focus:outline-none focus:border-indigo-500"
            >
              <option value="">Tipo 1 (Todos)</option>
              {POKEMON_TYPES.map((type) => (
                <option key={type} value={type}>
                  {getPokemonTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <select
              value={secondaryType}
              onChange={(e) => setSecondaryType(e.target.value)}
              className="w-full pl-8 pr-6 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white capitalize focus:outline-none focus:border-indigo-500"
            >
              <option value="">Tipo 2 (Opcional)</option>
              {POKEMON_TYPES.map((type) => (
                <option key={type} value={type}>
                  {getPokemonTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              type="text"
              list="pokedex-abilities-datalist"
              value={abilityFilter}
              onChange={(e) => setAbilityFilter(e.target.value)}
              placeholder="Filtrar por Habilidade..."
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <datalist id="pokedex-abilities-datalist">
              {allAbilities.map((ab) => (
                <option key={ab.id} value={ab.name} />
              ))}
            </datalist>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              list="pokedex-moves-datalist"
              value={moveInput}
              onChange={(e) => {
                setMoveInput(e.target.value);
              }}
              onInput={(e) => {
                const nativeEvt = e.nativeEvent as InputEvent | undefined;
                const val = (e.target as HTMLInputElement).value;
                if (nativeEvt?.inputType === 'insertReplacementText') {
                  handleAddMoveFilter(val);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddMoveFilter(moveInput);
                }
              }}
              placeholder="Adicionar Golpe (ex: Trick Room, Imprison)..."
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => handleAddMoveFilter(moveInput)}
              title="Adicionar golpe ao filtro"
              className="px-2.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
            <datalist id="pokedex-moves-datalist">
              {allMoves.map((mv) => (
                <option key={mv.id} value={mv.name} />
              ))}
            </datalist>
          </div>
        </div>

        {selectedMoveFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Swords className="w-3.5 h-3.5 text-indigo-400" />
              <span>Golpes exigidos ({selectedMoveFilters.length}):</span>
            </span>
            {selectedMoveFilters.map((mv) => (
              <span
                key={mv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-950/80 border border-indigo-600/60 text-xs font-medium text-indigo-200 capitalize"
              >
                <span>{mv.replace(/-/g, ' ')}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveMoveFilter(mv)}
                  className="text-indigo-300 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
      {hasSearchError ? (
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

      {selectedPokemonId !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPokemonId(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-mono text-indigo-400">
                  #{String(selectedPokemonId).padStart(4, '0')}
                </span>
                <h3 className="text-xl font-bold capitalize text-white">
                  {selectedDetail?.name.replace(/-/g, ' ') ?? 'Carregando...'}
                </h3>
              </div>
              <button
                onClick={() => setSelectedPokemonId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLoadingDetail || !selectedDetail ? (
              <div className="h-56 flex items-center justify-center text-sm text-slate-400">
                Buscando estatísticas e habilidades...
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <img
                    src={selectedDetail.artworkUrl}
                    alt={selectedDetail.name}
                    className="w-32 h-32 object-contain bg-slate-950/60 rounded-xl p-2 border border-slate-800"
                  />
                  <div className="space-y-3 flex-1 w-full">
                    <div>
                      <p className="text-xs text-slate-400 mb-1">Tipos</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedDetail.types.map((t) => (
                          <TypeBadge key={t} type={t} />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400 mb-1">Habilidades</p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDetail.abilities.map((ab) => (
                          <span
                            key={ab.name}
                            className={`text-xs px-2.5 py-1 rounded-md capitalize border ${
                              ab.isHidden
                                ? 'bg-amber-950/50 border-amber-700/60 text-amber-300'
                                : 'bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            {ab.name.replace(/-/g, ' ')} {ab.isHidden && '(Oculta)'}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Atributos Base (Total:{' '}
                    {Object.values(selectedDetail.baseStats).reduce((a, b) => a + b, 0)})
                  </p>
                  <StatBar label={STAT_SHORT_LABELS.hp} value={selectedDetail.baseStats.hp} />
                  <StatBar label={STAT_SHORT_LABELS.attack} value={selectedDetail.baseStats.attack} />
                  <StatBar label={STAT_SHORT_LABELS.defense} value={selectedDetail.baseStats.defense} />
                  <StatBar label={STAT_SHORT_LABELS.specialAttack} value={selectedDetail.baseStats.specialAttack} />
                  <StatBar label={STAT_SHORT_LABELS.specialDefense} value={selectedDetail.baseStats.specialDefense} />
                  <StatBar label={STAT_SHORT_LABELS.speed} value={selectedDetail.baseStats.speed} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
