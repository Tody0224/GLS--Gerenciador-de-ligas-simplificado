import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Filter,
  CheckCircle2,
  Ban,
  Trash2,
  Layers,
} from 'lucide-react';
import { Regulation } from '../../../domain/models/regulation';
import { getPokemonTypeLabel, POKEMON_TYPES } from '../../../domain/constants/types';
import {
  fetchAllPokemonIndex,
  fetchPokemonIdsByType,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import { useRegulationsStore } from '../../../store/useRegulationsStore';
import { useTournamentsStore } from '../../../store/useTournamentsStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { PokemonDetailModal } from '../../../components/pokemon/PokemonDetailModal';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { usePokemonBaseStats } from '../../../hooks/usePokemonBaseStats';

interface RegulationPokemonManagerProps {
  regulation: Regulation;
  canEditOverride?: boolean;
  onTogglePokemon?: (pokemonId: number) => void;
}

type CatalogFilter = 'all' | 'allowed' | 'banned';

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

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [statusFilter, setStatusFilter] = useState<CatalogFilter>('all');
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [visibleLimit, setVisibleLimit] = useState(36);
  const [detailPokemonId, setDetailPokemonId] = useState<number | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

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
    const map = new Map<number, { id: number; name: string; spriteUrl: string }>();
    for (const p of allPokemon) {
      map.set(p.id, p);
    }
    return map;
  }, [allPokemon]);

  const filteredCatalog = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return allPokemon.filter((p) => {
      if (typeIdSet && !typeIdSet.has(p.id)) return false;

      const allowed = isPokemonAllowedInRegulation(p.id, regulation);
      if (statusFilter === 'allowed' && !allowed) return false;
      if (statusFilter === 'banned' && allowed) return false;

      if (!query) return true;
      return p.name.toLowerCase().includes(query) || String(p.id) === query;
    });
  }, [allPokemon, searchTerm, typeIdSet, statusFilter, regulation]);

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
        className={`rounded-2xl border p-4 space-y-3 ${
          isOnlySelectedMode
            ? 'bg-slate-900 border-emerald-600/60'
            : 'bg-slate-900 border-rose-600/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isOnlySelectedMode ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <Ban className="w-4 h-4 text-rose-400" />
            )}
            <h4 className="font-bold text-sm text-white">
              {isOnlySelectedMode
                ? `Pokémon Permitidos nesta Regulação (${markedPokemonList.length})`
                : `Pokémon Banidos nesta Regulação (${markedPokemonList.length})`}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {isOnlySelectedMode
              ? 'Apenas os Pokémon listados abaixo estarão disponíveis no Montador de Equipes.'
              : 'Todos os outros Pokémon estão liberados no Montador de Equipes.'}
          </span>
        </div>

        {markedPokemonList.length === 0 ? (
          <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-800 rounded-xl">
            {isOnlySelectedMode
              ? 'Nenhum Pokémon permitido ainda. Use o catálogo abaixo para liberar os Pokémon desejados.'
              : 'Nenhum Pokémon banido. Todos os Pokémon estão liberados por enquanto.'}
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {markedPokemonList.map((poke) => (
              <div
                key={poke.id}
                onClick={() => setDetailPokemonId(poke.id)}
                title="Clique para ver os status base"
                className={`cursor-pointer hover:border-indigo-500/70 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                  isOnlySelectedMode
                    ? 'bg-emerald-950/30 border-emerald-800/50'
                    : 'bg-rose-950/30 border-rose-800/50'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <img src={poke.spriteUrl} alt={poke.name} className="w-8 h-8 object-contain shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-100 capitalize truncate">
                      {poke.name.replace(/-/g, ' ')}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">#{poke.id}</p>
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
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="font-bold text-base text-white">Catálogo de Pokémon</h4>
            <p className="text-xs text-slate-400">
              {!canEdit
                ? isLinkedTournamentOrganizer
                  ? 'O campeonato já iniciou; duplique a regulação para editar uma cópia independente.'
                  : 'Esta lista é sincronizada com o campeonato. Duplique a regulação para editar.'
                : isOnlySelectedMode
                ? 'Clique em "Permitir" para liberar um Pokémon nesta regulação.'
                : 'Clique em "Banir" para impedir que um Pokémon seja usado nesta regulação.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setVisibleLimit(36);
                }}
                placeholder="Nome ou nº Pokédex..."
                className="w-full sm:w-56 pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="relative flex items-center">
              <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={selectedType}
                onChange={(e) => {
                  setSelectedType(e.target.value);
                  setVisibleLimit(36);
                }}
                className="pl-8 pr-7 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white capitalize focus:outline-none focus:border-indigo-500"
              >
                <option value="">Todos os Tipos</option>
                {POKEMON_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {getPokemonTypeLabel(t)}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex items-center">
              <Layers className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as CatalogFilter);
                  setVisibleLimit(36);
                }}
                className="pl-8 pr-7 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="all">Todos</option>
                <option value="allowed">Apenas Permitidos</option>
                <option value="banned">Apenas Banidos</option>
              </select>
            </div>
            <div className="w-full sm:w-56">
              <PokemonStatSortSelect
                value={sortBy}
                onChange={(value) => { setSortBy(value); setVisibleLimit(36); }}
                defaultLabel="Pokédex (#)"
              />
            </div>
          </div>
        </div>

        {isStatsError ? (
          <AsyncStateNotice state="error" message="Não foi possível carregar os atributos base dos Pokémon." onRetry={() => void refetchStats()} />
        ) : isLoadingIndex || isLoadingType || isLoadingStats ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Carregando catálogo de Pokémon...
          </div>
        ) : (
          <>
            <div className="text-xs text-slate-400">
              Mostrando <strong className="text-slate-200">{displayedCatalog.length}</strong> de{' '}
              <strong className="text-slate-200">{filteredCatalog.length}</strong> Pokémon
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {displayedCatalog.map((pokemon) => {
                const allowed = isPokemonAllowedInRegulation(pokemon.id, regulation);

                return (
                  <div
                    key={pokemon.id}
                    className={`p-3 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                      allowed
                        ? 'bg-slate-950/90 border-slate-800'
                        : 'bg-rose-950/20 border-rose-800/60'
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
                          <span className="text-[11px] font-mono text-slate-500">
                            #{String(pokemon.id).padStart(4, '0')}
                          </span>
                          {allowed ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                              Permitido
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                              Banido
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold capitalize text-white group-hover:text-indigo-300 transition-colors truncate">
                          {pokemon.name.replace(/-/g, ' ')}
                        </p>
                      </div>
                    </div>

                    {canEdit && (isOnlySelectedMode ? (
                      <button
                        type="button"
                        onClick={() => handleToggle(pokemon.id)}
                        className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                          allowed
                            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                            : 'bg-slate-800 hover:bg-emerald-900/60 text-slate-200 hover:text-emerald-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{allowed ? 'Permitido (Clique para remover)' : 'Permitir Pokémon'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggle(pokemon.id)}
                        className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                          !allowed
                            ? 'bg-rose-600 text-white hover:bg-rose-500'
                            : 'bg-slate-800 hover:bg-rose-900/60 text-slate-200 hover:text-rose-200'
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
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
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
