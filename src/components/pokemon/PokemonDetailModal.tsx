import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Filter, Search, Swords, X } from 'lucide-react';
import {
  fetchAbilityDetail,
  fetchMoveDetail,
  fetchPokemonDetail,
} from '../../services/pokeapi/endpoints';
import { TypeBadge } from './TypeBadge';
import { StatBar } from './StatBar';
import { STAT_SHORT_LABELS } from '../../domain/constants/natures';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  CHAMPIONS_FALLBACK_VERSION_GROUP,
  CHAMPIONS_VERSION_GROUP,
  GAME_VERSION_OPTIONS,
  NATIONAL_DEX_VERSION_GROUP,
  getVersionLabel,
  normalizeVersionGroup,
  resolveLatestMainlineVersionGroup,
} from '../../domain/constants/versionGroups';
import { getPokemonTypeLabel, POKEMON_TYPES } from '../../domain/constants/types';
import { MoveDetail } from '../../domain/models/pokemon';
import {
  filterAndSortMoves,
  MovePriorityFilter,
  MoveSort,
} from '../../features/team-builder/components/moveSelectorFilters';
import { GlsCornerTicks, GlsGeoLoader } from '../gls';

interface PokemonDetailModalProps {
  pokemonId: number | null;
  onClose: () => void;
  initialVersionGroup?: string;
}

export const PokemonDetailModal: React.FC<PokemonDetailModalProps> = ({
  pokemonId,
  onClose,
  initialVersionGroup = NATIONAL_DEX_VERSION_GROUP,
}) => {
  const [selectedAbility, setSelectedAbility] = useState<string | null>(null);
  const [versionGroup, setVersionGroup] = useState(initialVersionGroup);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    '' | 'physical' | 'special' | 'status'
  >('');
  const [minPower, setMinPower] = useState('');
  const [minAccuracy, setMinAccuracy] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<MovePriorityFilter>('all');
  const [sortOrder, setSortOrder] = useState<MoveSort>('name');

  useEscapeKey(pokemonId !== null, onClose);

  useEffect(() => {
    setSelectedAbility(null);
    setVersionGroup(initialVersionGroup);
  }, [pokemonId, initialVersionGroup]);

  useEffect(() => {
    setSearchTerm('');
    setTypeFilter('');
    setCategoryFilter('');
    setMinPower('');
    setMinAccuracy('');
    setPriorityFilter('all');
    setSortOrder('name');
  }, [versionGroup, pokemonId]);

  const {
    data: selectedDetail,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['pokemon-detail', pokemonId],
    queryFn: () => fetchPokemonDetail(pokemonId!),
    enabled: pokemonId !== null,
  });

  const {
    data: selectedAbilityDetail,
    isLoading: isLoadingAbility,
    isError: isAbilityError,
    refetch: refetchAbility,
  } = useQuery({
    queryKey: ['ability-detail', selectedAbility],
    queryFn: () => fetchAbilityDetail(selectedAbility!),
    enabled: Boolean(selectedAbility),
  });

  const resolvedMoves = useMemo(() => {
    if (!selectedDetail) {
      return { names: [] as string[], effectiveVersionGroup: versionGroup };
    }

    const availableGroups = selectedDetail.moves.map((move) => move.versionGroup);
    let effectiveVersionGroup = normalizeVersionGroup(versionGroup);

    if (!versionGroup) {
      return {
        names: Array.from(
          new Set(selectedDetail.moves.map((move) => move.moveName))
        ).sort(),
        effectiveVersionGroup: '',
      };
    }

    if (versionGroup === NATIONAL_DEX_VERSION_GROUP) {
      effectiveVersionGroup =
        resolveLatestMainlineVersionGroup(availableGroups) ?? versionGroup;
    } else if (versionGroup === CHAMPIONS_VERSION_GROUP) {
      const hasChampionsMoves = availableGroups.some(
        (group) => normalizeVersionGroup(group) === CHAMPIONS_VERSION_GROUP
      );
      if (!hasChampionsMoves) {
        effectiveVersionGroup = CHAMPIONS_FALLBACK_VERSION_GROUP;
      }
    }

    const names = Array.from(
      new Set(
        selectedDetail.moves
          .filter(
            (move) =>
              normalizeVersionGroup(move.versionGroup) === effectiveVersionGroup
          )
          .map((move) => move.moveName)
      )
    ).sort();

    return { names, effectiveVersionGroup };
  }, [selectedDetail, versionGroup]);

  const {
    data: moveDetails = {},
    isLoading: isLoadingMoves,
    isError: isMovesError,
    refetch: refetchMoves,
  } = useQuery({
    queryKey: [
      'pokemon-learnset-details',
      selectedDetail?.name,
      resolvedMoves.effectiveVersionGroup,
      resolvedMoves.names.join(','),
    ],
    queryFn: async () => {
      const result: Record<string, MoveDetail> = {};
      const chunkSize = 20;

      for (let index = 0; index < resolvedMoves.names.length; index += chunkSize) {
        const batch = resolvedMoves.names.slice(index, index + chunkSize);
        const details = await Promise.all(batch.map((name) => fetchMoveDetail(name)));
        details.forEach((move) => {
          result[move.name] = move;
        });
      }

      return result;
    },
    enabled: Boolean(selectedDetail && resolvedMoves.names.length),
  });

  const filteredMoves = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const minimumPower = minPower ? Number(minPower) : null;
    const minimumAccuracy = minAccuracy ? Number(minAccuracy) : null;

    const baseFiltered = resolvedMoves.names
      .map((name) => moveDetails[name])
      .filter((move): move is MoveDetail => {
        if (!move) return false;
        if (
          query &&
          !move.name.replace(/-/g, ' ').includes(query) &&
          !move.name.includes(query)
        ) {
          return false;
        }
        if (typeFilter && move.type !== typeFilter) return false;
        if (categoryFilter && move.damageClass !== categoryFilter) return false;
        if (
          minimumPower !== null &&
          (move.power === null || move.power < minimumPower)
        ) {
          return false;
        }
        if (
          minimumAccuracy !== null &&
          (move.accuracy === null || move.accuracy < minimumAccuracy)
        ) {
          return false;
        }
        return true;
      });

    return filterAndSortMoves(baseFiltered, priorityFilter, sortOrder);
  }, [
    categoryFilter,
    minAccuracy,
    minPower,
    moveDetails,
    priorityFilter,
    resolvedMoves.names,
    searchTerm,
    sortOrder,
    typeFilter,
  ]);

  if (pokemonId === null) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl h-[92vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <GlsCornerTicks active />
        <div className="h-[2px] w-full gls-rainbow-line opacity-80 shrink-0" />
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#28313C] shrink-0">
          <div>
            <span className="text-xs font-mono text-[#38C8E8] tracking-wider">
              DEX // #{String(pokemonId).padStart(4, '0')}
            </span>
            <h3 className="font-display text-xl font-bold capitalize text-[#F0F2F5]">
              {selectedDetail?.name.replace(/-/g, ' ') ?? 'Carregando...'}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar detalhes do Pokémon"
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isDetailError ? (
          <div className="m-5 flex flex-col items-center gap-3 rounded-sm border border-rose-800 bg-rose-950/50 p-6 text-sm text-rose-200">
            <span>Não foi possível carregar os dados deste Pokémon.</span>
            <button
              type="button"
              onClick={() => void refetchDetail()}
              className="rounded-sm bg-rose-800/70 px-3 py-1.5 text-xs font-mono font-semibold hover:bg-rose-700/70"
            >
              Tentar novamente
            </button>
          </div>
        ) : isLoadingDetail || !selectedDetail ? (
          <div className="h-72 flex items-center justify-center gap-3 text-sm text-[#8793A1]">
            <GlsGeoLoader className="w-5 h-5" />
            <span>Buscando Pokémon, estatísticas e golpes...</span>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:overflow-hidden lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.7fr)]">
            <div className="overflow-y-auto border-b border-[#28313C] p-5 space-y-5 lg:border-b-0 lg:border-r">
              <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col">
                <div className="relative w-40 h-40 bg-[#080A0E] rounded-sm p-2 border border-[#28313C] flex items-center justify-center">
                  <GlsCornerTicks />
                  <img
                    src={selectedDetail.artworkUrl}
                    alt={selectedDetail.name}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-3 flex-1 w-full">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#8793A1] mb-1.5">Tipos</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedDetail.types.map((type) => (
                        <TypeBadge key={type} type={type} />
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#8793A1] mb-1.5">
                      Habilidades — ver descrição
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {selectedDetail.abilities.map((ability) => {
                        const isSelected = selectedAbility === ability.name;
                        return (
                          <button
                            key={ability.name}
                            type="button"
                            aria-expanded={isSelected}
                            onClick={() =>
                              setSelectedAbility((current) =>
                                current === ability.name ? null : ability.name
                              )
                            }
                            className={`w-full text-left text-xs px-2.5 py-2 rounded-sm capitalize border flex items-center justify-between gap-2 transition-colors ${
                              ability.isHidden
                                ? 'bg-amber-950/40 border-amber-700/60 text-amber-300'
                                : isSelected
                                  ? 'bg-[#1A2029] border-[#38C8E8] text-[#F0F2F5]'
                                  : 'bg-[#080A0E] border-[#28313C] text-[#F0F2F5] hover:border-[#38C8E8]/50'
                            }`}
                          >
                            <span>
                              {ability.name.replace(/-/g, ' ')}
                              {ability.isHidden && ' (Oculta)'}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                                isSelected ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedAbility && (
                    <div className="rounded-sm border border-[#38C8E8]/40 bg-[#080A0E] p-3 text-xs leading-relaxed text-[#F0F2F5]">
                      {isLoadingAbility ? (
                        <span className="text-[#8793A1]">Carregando descrição...</span>
                      ) : isAbilityError ? (
                        <div className="space-y-2 text-rose-200">
                          <p>Não foi possível carregar esta habilidade.</p>
                          <button
                            type="button"
                            onClick={() => void refetchAbility()}
                            className="font-semibold text-rose-100 underline underline-offset-2"
                          >
                            Tentar novamente
                          </button>
                        </div>
                      ) : (
                        selectedAbilityDetail?.description
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#28313C]">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
                  Atributos Base (BST:{' '}
                  <span className="text-[#38C8E8]">
                    {Object.values(selectedDetail.baseStats).reduce(
                      (total, value) => total + value,
                      0
                    )}
                  </span>
                  )
                </p>
                <StatBar label={STAT_SHORT_LABELS.hp} value={selectedDetail.baseStats.hp} />
                <StatBar
                  label={STAT_SHORT_LABELS.attack}
                  value={selectedDetail.baseStats.attack}
                />
                <StatBar
                  label={STAT_SHORT_LABELS.defense}
                  value={selectedDetail.baseStats.defense}
                />
                <StatBar
                  label={STAT_SHORT_LABELS.specialAttack}
                  value={selectedDetail.baseStats.specialAttack}
                />
                <StatBar
                  label={STAT_SHORT_LABELS.specialDefense}
                  value={selectedDetail.baseStats.specialDefense}
                />
                <StatBar
                  label={STAT_SHORT_LABELS.speed}
                  value={selectedDetail.baseStats.speed}
                />
              </div>
            </div>

            <div className="min-h-0 flex flex-col lg:overflow-y-auto">
              <div className="p-4 bg-[#080A0E]/80 border-b border-[#28313C] space-y-3 shrink-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Swords className="w-4 h-4 text-[#38C8E8]" />
                    <div>
                      <h4 className="font-display text-sm font-bold text-[#F0F2F5]">Golpes aprendidos</h4>
                      <p className="font-mono text-[11px] text-[#8793A1]">
                        {resolvedMoves.names.length} golpes encontrados
                      </p>
                    </div>
                  </div>
                  <label className="text-[11px] text-[#8793A1] sm:max-w-xs">
                    <span className="block mb-1 font-mono font-semibold uppercase tracking-wider">
                      Jogo de referência
                    </span>
                    <select
                      value={versionGroup}
                      onChange={(event) => setVersionGroup(event.target.value)}
                      className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                    >
                      <option value="">Todas as gerações</option>
                      {GAME_VERSION_OPTIONS.map((option) => (
                        <option key={option.versionGroup} value={option.versionGroup}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {versionGroup === NATIONAL_DEX_VERSION_GROUP &&
                  resolvedMoves.effectiveVersionGroup !==
                    NATIONAL_DEX_VERSION_GROUP && (
                    <p className="rounded-sm border border-emerald-700/60 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
                      Lista mais recente disponível em{' '}
                      <strong>
                        {getVersionLabel(resolvedMoves.effectiveVersionGroup)}
                      </strong>
                      .
                    </p>
                  )}

                {versionGroup === CHAMPIONS_VERSION_GROUP &&
                  resolvedMoves.effectiveVersionGroup ===
                    CHAMPIONS_FALLBACK_VERSION_GROUP && (
                    <p className="rounded-sm border border-[#38C8E8]/40 bg-[#1A2029] px-3 py-2 text-xs text-[#F0F2F5]">
                      Sem lista própria de Pokémon Champions na PokéAPI; exibindo a
                      lista de Scarlet & Violet.
                    </p>
                  )}

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                  <div className="relative sm:col-span-2">
                    <Search className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Pesquisar golpe..."
                      className="w-full rounded-sm border border-[#28313C] bg-[#11151B] py-2 pl-8 pr-2.5 text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/70 focus:border-[#38C8E8] focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Filter className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={typeFilter}
                      onChange={(event) => setTypeFilter(event.target.value)}
                      className="w-full rounded-sm border border-[#28313C] bg-[#11151B] py-2 pl-8 pr-2 text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                    >
                      <option value="">Todos os tipos</option>
                      {POKEMON_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {getPokemonTypeLabel(type)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(event) =>
                      setCategoryFilter(event.target.value as typeof categoryFilter)
                    }
                    className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                  >
                    <option value="">Todas categorias</option>
                    <option value="physical">Físico</option>
                    <option value="special">Especial</option>
                    <option value="status">Estado</option>
                  </select>
                  <select
                    aria-label="Filtrar por prioridade"
                    value={priorityFilter}
                    onChange={(event) =>
                      setPriorityFilter(event.target.value as MovePriorityFilter)
                    }
                    className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                  >
                    <option value="all">Todas as prioridades</option>
                    <option value="positive">Prioridade positiva</option>
                    <option value="neutral">Prioridade normal (0)</option>
                    <option value="negative">Prioridade negativa</option>
                  </select>
                  <select
                    aria-label="Ordenar golpes"
                    value={sortOrder}
                    onChange={(event) =>
                      setSortOrder(event.target.value as MoveSort)
                    }
                    className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] focus:border-[#38C8E8] focus:outline-none"
                  >
                    <option value="name">Ordenar por nome</option>
                    <option value="type">Separar por tipo</option>
                    <option value="power-desc">Poder: maior primeiro</option>
                    <option value="power-asc">Poder: menor primeiro</option>
                    <option value="accuracy-desc">Precisão: maior primeiro</option>
                    <option value="accuracy-asc">Precisão: menor primeiro</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={250}
                    step={5}
                    value={minPower}
                    onChange={(event) => setMinPower(event.target.value)}
                    placeholder="Poder mínimo"
                    className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/70 focus:border-[#38C8E8] focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={minAccuracy}
                    onChange={(event) => setMinAccuracy(event.target.value)}
                    placeholder="Precisão mínima"
                    className="w-full rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs text-[#F0F2F5] placeholder:text-[#8793A1]/70 focus:border-[#38C8E8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 min-h-64 max-h-80 lg:min-h-0 lg:max-h-none overflow-y-auto p-4 space-y-2">
                {isMovesError ? (
                  <div className="flex flex-col items-center gap-3 py-14 text-center text-sm text-rose-200">
                    <span>Não foi possível carregar os detalhes dos golpes.</span>
                    <button
                      type="button"
                      onClick={() => void refetchMoves()}
                      className="rounded-sm border border-rose-700 bg-rose-950/60 px-3 py-1.5 text-xs font-mono hover:bg-rose-900/60"
                    >
                      Tentar novamente
                    </button>
                  </div>
                ) : isLoadingMoves ? (
                  <div className="py-16 flex items-center justify-center gap-2.5 text-sm text-[#8793A1]">
                    <GlsGeoLoader className="w-4 h-4" />
                    <span>
                      Carregando golpes de{' '}
                      {resolvedMoves.effectiveVersionGroup
                        ? getVersionLabel(resolvedMoves.effectiveVersionGroup)
                        : 'todas as gerações'}
                      ...
                    </span>
                  </div>
                ) : resolvedMoves.names.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#8793A1]">
                    Nenhum golpe registrado para este Pokémon em{' '}
                    <strong>{getVersionLabel(versionGroup)}</strong>.
                  </div>
                ) : filteredMoves.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#8793A1]">
                    Nenhum golpe encontrado com esses filtros.
                  </div>
                ) : (
                  filteredMoves.map((move, index) => {
                    const startsTypeGroup =
                      sortOrder === 'type' &&
                      (index === 0 || filteredMoves[index - 1].type !== move.type);

                    return (
                      <React.Fragment key={move.name}>
                        {startsTypeGroup && (
                          <div className="flex items-center gap-2 pb-1 pt-3 first:pt-0">
                            <TypeBadge type={move.type} size="sm" />
                            <span className="text-xs font-mono font-bold uppercase tracking-wide text-[#8793A1]">
                              Golpes do tipo {getPokemonTypeLabel(move.type)}
                            </span>
                            <div className="h-px flex-1 bg-[#28313C]" />
                          </div>
                        )}
                        <article className="w-full p-3 rounded-sm border border-[#28313C] bg-[#080A0E]/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display font-bold text-sm text-[#F0F2F5] capitalize">
                                {move.name.replace(/-/g, ' ')}
                              </span>
                              <TypeBadge type={move.type} size="sm" />
                              <span
                                className={`font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded-sm border ${
                                  move.damageClass === 'physical'
                                    ? 'bg-orange-950/50 text-orange-300 border-orange-700/60'
                                    : move.damageClass === 'special'
                                      ? 'bg-[#38C8E8]/10 text-[#38C8E8] border-[#38C8E8]/40'
                                      : 'bg-[#1A2029] text-[#8793A1] border-[#28313C]'
                                }`}
                              >
                                {move.damageClass === 'physical'
                                  ? 'Físico'
                                  : move.damageClass === 'special'
                                    ? 'Especial'
                                    : 'Estado'}
                              </span>
                            </div>
                            <p className="text-xs text-[#8793A1] leading-relaxed">
                              {move.description}
                            </p>
                          </div>

                          <div className="grid grid-cols-4 gap-3 shrink-0 rounded-sm border border-[#28313C] bg-[#11151B] px-3 py-2 text-xs font-mono tabular-nums sm:min-w-56">
                            <div>
                              <span className="text-[#8793A1] block text-[9px]">PODER</span>
                              <span className="font-bold text-[#F0F2F5]">
                                {move.power ?? '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8793A1] block text-[9px]">PREC.</span>
                              <span className="font-bold text-[#F0F2F5]">
                                {move.accuracy !== null ? `${move.accuracy}%` : '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8793A1] block text-[9px]">PP</span>
                              <span className="font-bold text-[#F0F2F5]">
                                {move.pp ?? '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8793A1] block text-[9px]">PRIOR.</span>
                              <span className="font-bold text-[#F0F2F5]">
                                {move.priority > 0 ? '+' : ''}
                                {move.priority}
                              </span>
                            </div>
                          </div>
                        </article>
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
