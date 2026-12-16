import React, { useEffect, useMemo, useRef, useState, useDeferredValue } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Ban,
  Trash2,
} from 'lucide-react';
import { Regulation } from '../../../domain/models/regulation';
import {
  fetchAllPokemonIndex,
  fetchPokemonIdsByType,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation, isPokemonEligibleByMechanics } from '../../../domain/validators/regulationValidator';
import { useRegulationsStore } from '../../../store/useRegulationsStore';
import { useTournamentsStore } from '../../../store/useTournamentsStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { PokemonDetailModal } from '../../../components/pokemon/PokemonDetailModal';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { usePokemonBaseStats } from '../../../hooks/usePokemonBaseStats';
import { UnifiedPokemonFilterBar } from '../../../components/pokemon/UnifiedPokemonFilterBar';
import {
  EMPTY_UNIFIED_FILTER_STATE,
  UnifiedPokemonFilterState,
  createPokemonNameMatcher,
} from '../../../domain/calculators/unifiedPokemonFilter';
import { GlsGeoLoader } from '../../../components/gls';

interface RegulationPokemonManagerProps {
  regulation: Regulation;
  canEditOverride?: boolean;
  onTogglePokemon?: (pokemonId: number) => void;
}

export const RegulationPokemonManager: React.FC<RegulationPokemonManagerProps> = ({
  regulation,
  canEditOverride,
  onTogglePokemon,
}) => {
  const { togglePokemonInRegulation } = useRegulationsStore();
  const tournaments = useTournamentsStore((s) => s.tournaments);
  const session = useAuthStore((s) => s.session);

  const linkedTournament = useMemo(
    () =>
      regulation.sourceTournamentId
        ? tournaments.find((t) => t.id === regulation.sourceTournamentId) ?? null
        : null,
    [tournaments, regulation.sourceTournamentId]
  );

  const isLinkedTournamentOrganizer = Boolean(
    linkedTournament &&
      session?.userId &&
      linkedTournament.organizerUserId === session.userId
  );
  const isLinkedTournamentEditablePhase =
    !linkedTournament ||
    (linkedTournament.status === 'inscricoes_abertas' &&
      (linkedTournament.format !== 'snake_draft' ||
        linkedTournament.draft?.status === 'not_started') &&
      (linkedTournament.format !== 'pokemon_auction' ||
        linkedTournament.pokemonAuction?.status === 'not_started'));

  const canEdit =
    canEditOverride ??
    (!regulation.sourceTournamentId ||
      (isLinkedTournamentOrganizer && isLinkedTournamentEditablePhase));

  const handleToggle = (pokemonId: number) => {
    if (!canEdit) return;
    if (onTogglePokemon) {
      onTogglePokemon(pokemonId);
    } else {
      togglePokemonInRegulation(regulation.id, pokemonId);
    }
  };

  const [unifiedFilter, setUnifiedFilter] =
    useState<UnifiedPokemonFilterState>(EMPTY_UNIFIED_FILTER_STATE);
  const [liveSearchText, setLiveSearchText] = useState('');
  const deferredLiveSearchText = useDeferredValue(liveSearchText);
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [visibleLimit, setVisibleLimit] = useState(36);
  const [detailPokemonId, setDetailPokemonId] = useState<number | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const selectedType = unifiedFilter.types[0] ?? '';
  const statusFilter = unifiedFilter.statusFilter ?? 'all';

  const isOnlySelectedMode = regulation.ruleType === 'only_selected';
  const activeIdList = isOnlySelectedMode
    ? regulation.allowedPokemonIds
    : regulation.bannedPokemonIds;

  const { data: allPokemon = [], isLoading: isLoadingIndex } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });

  const { data: typeIdSet, isLoading: isLoadingType } = useQuery({
    queryKey: ['pokemon-type-ids', selectedType],
    queryFn: () => fetchPokemonIdsByType(selectedType),
    enabled: Boolean(selectedType),
  });

  const pokemonById = useMemo(() => {
    const map = new Map<number, { id: number; dexNumber?: number; name: string; spriteUrl: string }>();
    for (const p of allPokemon) {
      map.set(p.id, p);
    }
    return map;
  }, [allPokemon]);

  const filteredCatalog = useMemo(() => {
    const matchesName = createPokemonNameMatcher(unifiedFilter.nameTerms, deferredLiveSearchText);

    return allPokemon.filter((p) => {
      if (typeIdSet && !typeIdSet.has(p.id)) return false;
      if (!isPokemonEligibleByMechanics(p.name, regulation)) return false;

      const allowed = isPokemonAllowedInRegulation(p.id, regulation, p.name);
      if (statusFilter === 'allowed' && !allowed) return false;
      if (statusFilter === 'banned' && allowed) return false;

      return matchesName(p);
    });
  }, [allPokemon, unifiedFilter.nameTerms, deferredLiveSearchText, typeIdSet, statusFilter, regulation]);

  const { statsById, isLoading: isLoadingStats, isError: isStatsError, refetch: refetchStats } =
    usePokemonBaseStats(filteredCatalog, sortBy !== 'default' && !isLoadingIndex && !isLoadingType);
  const orderedCatalog = useMemo(
    () => statsById ? sortPokemonByStats(filteredCatalog, (pokemon) => pokemon.id, statsById, sortBy) : filteredCatalog,
    [filteredCatalog, statsById, sortBy]
  );
  const displayedCatalog = orderedCatalog.slice(0, visibleLimit);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      isLoadingIndex ||
      isLoadingType ||
      isLoadingStats ||
      isStatsError ||
      displayedCatalog.length >= filteredCatalog.length
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleLimit((prev) => prev + 36);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    displayedCatalog.length,
    filteredCatalog.length,
    isLoadingIndex,
    isLoadingType,
    isLoadingStats,
    isStatsError,
  ]);

  const markedPokemonList = useMemo(
    () =>
      activeIdList.map(
        (id) =>
          pokemonById.get(id) ?? {
            id,
            name: `pokemon-${id}`,
            spriteUrl: getOfficialSpriteUrl(id),
          }
      ),
    [activeIdList, pokemonById]
  );

  return (
    <div className="space-y-6">
      <div
        className={`rounded-sm border p-4 space-y-3 ${
          isOnlySelectedMode
            ? 'bg-[#11151B] border-emerald-600/60'
            : 'bg-[#11151B] border-rose-600/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isOnlySelectedMode ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <Ban className="w-4 h-4 text-rose-400" />
            )}
            <h4 className="font-display font-bold text-sm text-[#F0F2F5]">
              {isOnlySelectedMode
                ? `Pokémon Permitidos nesta Regulação (${markedPokemonList.length})`
                : `Pokémon Banidos nesta Regulação (${markedPokemonList.length})`}
            </h4>
          </div>
          <span className="text-xs text-[#8793A1]">
            {isOnlySelectedMode
              ? 'Apenas os Pokémon listados abaixo estarão disponíveis no Montador de Equipes.'
              : 'Todos os outros Pokémon estão liberados no Montador de Equipes.'}
          </span>
        </div>

        {markedPokemonList.length === 0 ? (
          <p className="text-xs text-[#8793A1] py-5 text-center border border-dashed border-[#28313C] rounded-sm">
            {isOnlySelectedMode
              ? 'Nenhum Pokémon permitido ainda. Use o catálogo abaixo para liberar os Pokémon desejados.'
              : 'Nenhum Pokémon banido. Todos os Pokémon estão liberados por enquanto.'}
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto px-1 py-1.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {markedPokemonList.map((poke) => (
              <div
                key={poke.id}
                onClick={() => setDetailPokemonId(poke.id)}
                title="Clique para ver os status base"
                className={`gls-pokedex-card cursor-pointer hover:border-[#38C8E8]/70 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-sm border transition-colors ${
                  isOnlySelectedMode
                    ? '[--gls-card-bg:#0B1E1A] [--gls-card-hover-bg:#0F2822] border-emerald-800/60'
                    : '[--gls-card-bg:#1B0B11] [--gls-card-hover-bg:#240F17] border-rose-800/60'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <img src={poke.spriteUrl} alt={poke.name} className="w-8 h-8 object-contain shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#F0F2F5] capitalize truncate">
                      {poke.name.replace(/-/g, ' ')}
                    </p>
                    <p className="text-[10px] font-mono text-[#8793A1]">#{poke.dexNumber ?? poke.id}</p>
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle(poke.id);
                    }}
                    title="Remover da lista"
                    className="p-1 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
        <div className="space-y-3">
          <div>
            <h4 className="font-display font-bold text-base text-[#F0F2F5]">Catálogo de Pokémon</h4>
            <p className="text-xs text-[#8793A1]">
              {!canEdit
                ? isLinkedTournamentOrganizer
                  ? 'O campeonato já iniciou; duplique a regulação para editar uma cópia independente.'
                  : 'Esta lista é sincronizada com o campeonato. Duplique a regulação para editar.'
                : isOnlySelectedMode
                ? 'Clique em "Permitir" para liberar um Pokémon nesta regulação.'
                : 'Clique em "Banir" para impedir que um Pokémon seja usado nesta regulação.'}
            </p>
          </div>

          <UnifiedPokemonFilterBar
            value={unifiedFilter}
            onChange={setUnifiedFilter}
            liveText={liveSearchText}
            onLiveTextChange={setLiveSearchText}
            enableStatusFilter
            enableMoves={false}
            enableAbilities={false}
            enableSpeedFilters={false}
            onClearAll={() => {
              setUnifiedFilter(EMPTY_UNIFIED_FILTER_STATE);
              setLiveSearchText('');
              setSortBy('default');
            }}
            hasExternalFilters={sortBy !== 'default'}
            rightSlot={
              <PokemonStatSortSelect
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val);
                  setVisibleLimit(36);
                }}
                defaultLabel="Pokédex (#)"
                className="w-full px-3 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              />
            }
            placeholder="Buscar por nome, nº, tipo (fogo) ou status (permitidos/banidos)..."
          />
        </div>

        {isStatsError ? (
          <AsyncStateNotice state="error" message="Não foi possível carregar os atributos base dos Pokémon." onRetry={() => void refetchStats()} />
        ) : isLoadingIndex || isLoadingType || isLoadingStats ? (
          <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-[#8793A1]">
            <GlsGeoLoader className="w-4 h-4" />
            <span>Carregando catálogo de Pokémon...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 py-2 px-1">
              {displayedCatalog.map((pokemon) => {
                const allowed = isPokemonAllowedInRegulation(pokemon.id, regulation, pokemon.name);

                return (
                  <div
                    key={pokemon.id}
                    className={`gls-pokedex-card p-3 rounded-sm border flex flex-col justify-between gap-3 transition-colors ${
                      allowed
                        ? '[--gls-card-bg:#080A0E] [--gls-card-hover-bg:#0E131B] border-[#28313C] hover:border-[#38C8E8]/60'
                        : '[--gls-card-bg:#190A10] [--gls-card-hover-bg:#220E16] border-rose-800/60'
                    }`}
                  >
                    <div
                      onClick={() => setDetailPokemonId(pokemon.id)}
                      title="Clique para ver os status base"
                      className="flex items-center gap-3 cursor-pointer group"
                    >
                      <img
                        src={pokemon.spriteUrl}
                        alt={pokemon.name}
                        loading="lazy"
                        className="w-14 h-14 object-contain shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-mono text-[#8793A1] tabular-nums">
                            #{String(pokemon.dexNumber ?? pokemon.id).padStart(4, '0')}
                          </span>
                          {allowed ? (
                            <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-sm bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              Permitido
                            </span>
                          ) : (
                            <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-sm bg-rose-500/15 text-rose-300 border border-rose-500/30">
                              Banido
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-display font-semibold capitalize text-[#F0F2F5] group-hover:text-[#38C8E8] transition-colors truncate">
                          {pokemon.name.replace(/-/g, ' ')}
                        </p>
                      </div>
                    </div>

                    {canEdit && (isOnlySelectedMode ? (
                      <button
                        type="button"
                        onClick={() => handleToggle(pokemon.id)}
                        className={`w-full py-1.5 px-2.5 rounded-sm text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-colors border ${
                          allowed
                            ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-500'
                            : 'bg-[#1A2029] border-[#28313C] hover:bg-emerald-900/50 text-[#F0F2F5] hover:text-emerald-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{allowed ? 'Permitido (Clique para remover)' : 'Permitir Pokémon'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggle(pokemon.id)}
                        className={`w-full py-1.5 px-2.5 rounded-sm text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-colors border ${
                          !allowed
                            ? 'bg-rose-600 border-rose-500 text-white hover:bg-rose-500'
                            : 'bg-[#1A2029] border-[#28313C] hover:bg-rose-900/50 text-[#F0F2F5] hover:text-rose-200'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{!allowed ? 'Banido (Clique para liberar)' : 'Banir Pokémon'}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>

            {displayedCatalog.length < filteredCatalog.length && (
              <div ref={loadMoreRef} className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 36)}
                  className="px-4 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-mono font-medium text-[#F0F2F5]"
                >
                  Carregar mais Pokémon
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <PokemonDetailModal
        pokemonId={detailPokemonId}
        onClose={() => setDetailPokemonId(null)}
      />
    </div>
  );
};
