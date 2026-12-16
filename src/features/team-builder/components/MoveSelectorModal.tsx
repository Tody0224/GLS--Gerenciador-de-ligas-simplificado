import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, Search, Filter, Swords, Check, Info } from 'lucide-react';
import { MoveDetail, PokemonMoveLearnDetail } from '../../../domain/models/pokemon';
import { getPokemonTypeLabel } from '../../../domain/constants/types';
import {
  CHAMPIONS_FALLBACK_VERSION_GROUP,
  CHAMPIONS_VERSION_GROUP,
  NATIONAL_DEX_VERSION_GROUP,
  getVersionLabel,
  normalizeVersionGroup,
  resolveLatestMainlineVersionGroup,
} from '../../../domain/constants/versionGroups';
import { fetchMoveDetail } from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { filterAndSortMoves, MovePriorityFilter, MoveSort } from './moveSelectorFilters';
import { PokemonTypeFilter } from './PokemonTypeFilter';

interface MoveSelectorModalProps {
  isOpen: boolean;
  speciesName: string;
  versionGroup: string;
  learnableMoves: PokemonMoveLearnDetail[];
  currentMoves: (string | null)[];
  targetMoveIndex: number;
  onClose: () => void;
  onSelectMove: (moveName: string) => void;
}

export const MoveSelectorModal: React.FC<MoveSelectorModalProps> = ({
  isOpen,
  speciesName,
  versionGroup,
  learnableMoves,
  currentMoves,
  targetMoveIndex,
  onClose,
  onSelectMove,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'' | 'physical' | 'special' | 'status'>('');
  const [minPower, setMinPower] = useState<string>('');
  const [minAccuracy, setMinAccuracy] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<MovePriorityFilter>('all');
  const [sortOrder, setSortOrder] = useState<MoveSort>('name');
  const [includeAllGames, setIncludeAllGames] = useState(false);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setTypeFilter('');
      setCategoryFilter('');
      setMinPower('');
      setMinAccuracy('');
      setPriorityFilter('all');
      setSortOrder('name');
      setIncludeAllGames(false);
    }
  }, [isOpen, speciesName, versionGroup]);

  const latestMainlineVersionGroup = useMemo(() => {
    if (versionGroup !== NATIONAL_DEX_VERSION_GROUP) return null;
    return resolveLatestMainlineVersionGroup(learnableMoves.map((m) => m.versionGroup));
  }, [learnableMoves, versionGroup]);

  const nationalDexLatestMoveNames = useMemo(() => {
    if (!latestMainlineVersionGroup) return [];
    const filtered = learnableMoves.filter((m) => normalizeVersionGroup(m.versionGroup) === latestMainlineVersionGroup);
    return Array.from(new Set(filtered.map((m) => m.moveName))).sort();
  }, [learnableMoves, latestMainlineVersionGroup]);

  const directVersionMoveNames = useMemo(() => {
    if (versionGroup === NATIONAL_DEX_VERSION_GROUP) return [];
    const filtered = learnableMoves.filter((m) => normalizeVersionGroup(m.versionGroup) === normalizeVersionGroup(versionGroup));
    return Array.from(new Set(filtered.map((m) => m.moveName))).sort();
  }, [learnableMoves, versionGroup]);

  const championsSvFallbackMoveNames = useMemo(() => {
    if (versionGroup !== CHAMPIONS_VERSION_GROUP) return [];
    const filtered = learnableMoves.filter(
      (m) => m.versionGroup === CHAMPIONS_FALLBACK_VERSION_GROUP
    );
    return Array.from(new Set(filtered.map((m) => m.moveName))).sort();
  }, [learnableMoves, versionGroup]);

  const allVersionsMoveNames = useMemo(() => {
    return Array.from(new Set(learnableMoves.map((m) => m.moveName))).sort();
  }, [learnableMoves]);

  const { activeMoveNames, fallbackMode } = useMemo(() => {
    if (includeAllGames) {
      return { activeMoveNames: [], fallbackMode: 'unavailable' as const };
    }
    if (versionGroup === NATIONAL_DEX_VERSION_GROUP) {
      return {
        activeMoveNames: nationalDexLatestMoveNames,
        fallbackMode: nationalDexLatestMoveNames.length > 0
          ? 'national_dex_latest' as const
          : 'national_dex_unavailable' as const,
      };
    }
    if (directVersionMoveNames.length > 0) {
      return { activeMoveNames: directVersionMoveNames, fallbackMode: 'exact' as const };
    }
    if (
      versionGroup === CHAMPIONS_VERSION_GROUP &&
      championsSvFallbackMoveNames.length > 0
    ) {
      return {
        activeMoveNames: championsSvFallbackMoveNames,
        fallbackMode: 'champions_to_sv' as const,
      };
    }
    return { activeMoveNames: allVersionsMoveNames, fallbackMode: 'all_games' as const };
  }, [
    includeAllGames,
    allVersionsMoveNames,
    versionGroup,
    nationalDexLatestMoveNames,
    directVersionMoveNames,
    championsSvFallbackMoveNames,
  ]);

  const { data: moveDetailsMap = {}, isLoading: isLoadingMoves } = useQuery({
    queryKey: ['pokemon-learnset-details', speciesName, activeMoveNames.join(',')],
    queryFn: async () => {
      const result: Record<string, MoveDetail> = {};
      const chunkSize = 20;
      for (let i = 0; i < activeMoveNames.length; i += chunkSize) {
        const batch = activeMoveNames.slice(i, i + chunkSize);
        const settled = await Promise.allSettled(batch.map((name) => fetchMoveDetail(name)));
        settled.forEach((res) => {
          if (res.status === 'fulfilled') {
            result[res.value.name] = res.value;
          }
        });
      }
      return result;
    },
    enabled: isOpen && activeMoveNames.length > 0,
  });

  const filteredMoves = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const minPowNum = minPower ? Number(minPower) : null;
    const minAccNum = minAccuracy ? Number(minAccuracy) : null;

    const moves = activeMoveNames
      .map((name) => moveDetailsMap[name] ?? null)
      .filter((move): move is MoveDetail => {
        if (!move) return false;
        if (query && !move.name.replace(/-/g, ' ').includes(query) && !move.name.includes(query)) {
          return false;
        }
        if (typeFilter && move.type !== typeFilter) return false;
        if (categoryFilter && move.damageClass !== categoryFilter) return false;
        if (minPowNum !== null && (move.power === null || move.power < minPowNum)) return false;
        if (minAccNum !== null && move.accuracy !== null && move.accuracy < minAccNum) return false;
        return true;
      });
    return filterAndSortMoves(moves, priorityFilter, sortOrder);
  }, [activeMoveNames, moveDetailsMap, searchTerm, typeFilter, categoryFilter, minPower, minAccuracy, priorityFilter, sortOrder]);

  if (!isOpen) return null;

  const canRestoreFilteredView = includeAllGames;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[90vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gls-rainbow-line w-full shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Swords className="w-5 h-5 text-[#38C8E8] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-display font-bold text-[#F0F2F5] capitalize truncate">
                Selecionar Golpe {targetMoveIndex + 1} — {speciesName.replace(/-/g, ' ')}
              </h3>
              <p className="text-xs font-mono text-[#8793A1]">
                Jogo de referência:{' '}
                <strong className="text-[#38C8E8]">{getVersionLabel(versionGroup)}</strong> (
                {activeMoveNames.length} golpes disponíveis)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {allVersionsMoveNames.length > activeMoveNames.length && (
              <button
                type="button"
                onClick={() => setIncludeAllGames(true)}
                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-[11px] font-medium text-[#F0F2F5]"
              >
                Mostrar todas as gerações ({allVersionsMoveNames.length})
              </button>
            )}
            {canRestoreFilteredView && (
              <button
                type="button"
                onClick={() => setIncludeAllGames(false)}
                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#38C8E8]/50 text-[11px] font-medium text-[#38C8E8]"
              >
                Voltar ao filtro da regulação
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {fallbackMode === 'national_dex_latest' && latestMainlineVersionGroup && (
          <div className="px-6 py-2.5 bg-emerald-950/40 border-b border-emerald-800/60 text-xs text-emerald-200 flex items-center gap-2">
            <Info className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Pokédex Nacional (lista de golpes mais recente):</strong> carregada a partir do jogo elegível mais recente com golpes cadastrados para este Pokémon (
              <strong>{getVersionLabel(latestMainlineVersionGroup)}</strong>).
            </span>
          </div>
        )}

        {fallbackMode === 'national_dex_unavailable' && (
          <div className="px-6 py-2.5 bg-amber-950/40 border-b border-amber-800/60 text-xs text-amber-200">
            Nenhuma lista de golpes de um jogo elegível está disponível para este Pokémon na PokéAPI.
          </div>
        )}

        {fallbackMode === 'champions_to_sv' && (
          <div className="px-6 py-2.5 bg-[#1A2029] border-b border-[#38C8E8]/30 text-xs text-[#F0F2F5] flex items-center gap-2">
            <Info className="w-4 h-4 text-[#38C8E8] shrink-0" />
            <span>
              <strong>Alternativa de Pokémon Champions ativa:</strong> exibindo a lista completa de golpes da 9ª geração (<strong>Scarlet & Violet</strong>) para este Pokémon.
            </span>
          </div>
        )}

        {fallbackMode === 'unavailable' && (
            <div className="px-6 py-2.5 bg-amber-950/40 border-b border-amber-800/60 text-xs text-amber-200">
              Este Pokémon não possui uma lista exclusiva de golpes registrada em{' '}
              <strong>{getVersionLabel(versionGroup)}</strong> na PokéAPI. A legalidade dos golpes não pode ser verificada.
            </div>
          )}

        <div className="p-4 bg-[#080A0E]/80 border-b border-[#28313C] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar golpe..."
              className="w-full pl-8 pr-2.5 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] placeholder:text-[#8793A1] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="relative flex items-center">
            <Filter className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 z-10 pointer-events-none" />
            <PokemonTypeFilter
              value={typeFilter}
              onChange={setTypeFilter}
              label="Todos os tipos"
              className="w-full pl-8 pr-12 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
            className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
          >
            <option value="">Todas Categorias</option>
            <option value="physical">Físico</option>
            <option value="special">Especial</option>
            <option value="status">Estado</option>
          </select>

          <input
            type="number"
            min={0}
            max={250}
            step={5}
            value={minPower}
            onChange={(e) => setMinPower(e.target.value)}
            placeholder="Poder mín. (ex: 80)"
            className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] placeholder:text-[#8793A1] focus:outline-none focus:border-[#38C8E8]"
          />

          <input
            type="number"
            min={0}
            max={100}
            step={5}
            value={minAccuracy}
            onChange={(e) => setMinAccuracy(e.target.value)}
            placeholder="Precisão mín. (ex: 90)"
            className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] placeholder:text-[#8793A1] focus:outline-none focus:border-[#38C8E8]"
          />
          <select
            aria-label="Filtrar por prioridade"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as MovePriorityFilter)}
            className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
          >
            <option value="all">Todas as prioridades</option>
            <option value="positive">Prioridade positiva</option>
            <option value="neutral">Prioridade normal (0)</option>
            <option value="negative">Prioridade negativa</option>
          </select>

          <select
            aria-label="Ordenar golpes"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as MoveSort)}
            className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
          >
            <option value="name">Ordenar por nome</option>
            <option value="type">Separar por tipo</option>
            <option value="power-desc">Poder: maior primeiro</option>
            <option value="power-asc">Poder: menor primeiro</option>
            <option value="accuracy-desc">Precisão: maior primeiro</option>
            <option value="accuracy-asc">Precisão: menor primeiro</option>
          </select>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2">
          {isLoadingMoves ? (
            <div className="py-16 text-center text-sm text-[#8793A1]">
              Carregando golpes compatíveis com {getVersionLabel(versionGroup)}...
            </div>
          ) : filteredMoves.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#8793A1]">
              Nenhum golpe encontrado com esses filtros.
            </div>
          ) : (
            filteredMoves.map((move, index) => {
              const isAlreadyEquipped = currentMoves.includes(move.name);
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
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMove(move.name);
                      onClose();
                    }}
                    className={`w-full text-left p-3 rounded-sm border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isAlreadyEquipped
                        ? 'bg-[#1A2029] border-[#38C8E8]'
                        : 'bg-[#080A0E] border-[#28313C] hover:border-[#38C8E8]/70 hover:bg-[#1A2029]/40'
                    }`}
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#F0F2F5] capitalize">
                          {move.name.replace(/-/g, ' ')}
                        </span>
                        <TypeBadge type={move.type} size="sm" />
                        <span
                          className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded-sm border ${
                            move.damageClass === 'physical'
                              ? 'bg-orange-950/60 text-orange-300 border-orange-700/60'
                              : move.damageClass === 'special'
                              ? 'bg-sky-950/60 text-sky-300 border-sky-700/60'
                              : 'bg-[#1A2029] text-[#8793A1] border-[#28313C]'
                          }`}
                        >
                          {move.damageClass}
                        </span>
                        {isAlreadyEquipped && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[#38C8E8]">
                            <Check className="w-3 h-3" /> Equipado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#8793A1] line-clamp-2">{move.description}</p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-xs font-mono tabular-nums bg-[#11151B] px-3 py-2 rounded-sm border border-[#28313C]">
                      <div>
                        <span className="text-[#8793A1] block text-[10px]">PODER</span>
                        <span className="font-bold text-[#F0F2F5]">{move.power ?? '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#8793A1] block text-[10px]">PREC.</span>
                        <span className="font-bold text-[#F0F2F5]">
                          {move.accuracy !== null ? `${move.accuracy}%` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#8793A1] block text-[10px]">PRIOR.</span>
                        <span className="font-bold text-[#F0F2F5]">{move.priority > 0 ? `+${move.priority}` : move.priority}</span>
                      </div>
                      <div>
                        <span className="text-[#8793A1] block text-[10px]">PP</span>
                        <span className="font-bold text-[#F0F2F5]">{move.pp ?? '—'}</span>
                      </div>
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
