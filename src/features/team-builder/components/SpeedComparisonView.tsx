import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Gauge,
  Search,
  ShieldCheck,
  Users,
  ArrowUpDown,
  MapPin,
  Sparkles,
  Filter,
  Loader2,
  Crosshair,
  Wind,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { CompetitiveTeam, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { PokemonDetail } from '../../../domain/models/pokemon';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import {
  calculateEffectiveBattleSpeed,
  calculateOpponentBenchmarkSpeed,
  OPPONENT_SPEED_BENCHMARKS,
  OpponentSpeedBenchmark,
} from '../../../domain/calculators/speedTier';
import {
  fetchAllPokemonIndex,
  fetchPokemonDetail,
  fetchPokemonDetailsBatched,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { PokemonTypeFilter } from './PokemonTypeFilter';

interface SpeedComparisonViewProps {
  teams: CompetitiveTeam[];
  activeTeam: CompetitiveTeam | null;
  onSelectTeam: (teamId: string) => void;
  regulations: Regulation[];
  activeRegulation: Regulation | null;
}

type LevelMode = '50' | '100' | 'team';
type LadderScope = 'all' | 'team-only';
type TeamSpeedCondition = 'normal' | 'tailwind' | 'scarf-boost' | 'paralyzed';
type OpponentSpeedCondition = 'normal' | 'tailwind' | 'paralyzed';

interface LadderEntry {
  key: string;
  isUserTeam: boolean;
  slotIndex?: number;
  member?: TeamMember;
  pokemonId: number;
  speciesName: string;
  displayName: string;
  spriteUrl: string;
  types: string[];
  baseSpeed: number;
  battleSpeed: number;
  spreadLabel: string;
  itemModifierLabel: string | null;
}

function applySpeedCondition(baseBattleSpeed: number, condition: TeamSpeedCondition | OpponentSpeedCondition): number {
  if (condition === 'tailwind') return baseBattleSpeed * 2;
  if (condition === 'scarf-boost') return Math.floor(baseBattleSpeed * 1.5);
  if (condition === 'paralyzed') return Math.floor(baseBattleSpeed * 0.5);
  return baseBattleSpeed;
}

export const SpeedComparisonView: React.FC<SpeedComparisonViewProps> = ({
  teams,
  activeTeam,
  onSelectTeam,
  regulations,
  activeRegulation,
}) => {
  const queryClient = useQueryClient();

  const [selectedRegulationId, setSelectedRegulationId] = useState<string>('');
  const [levelMode, setLevelMode] = useState<LevelMode>('50');
  const [benchmark, setBenchmark] = useState<OpponentSpeedBenchmark>('max-positive');
  const [scope, setScope] = useState<LadderScope>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [reverseOrder, setReverseOrder] = useState(false);
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [focusedSlotIndex, setFocusedSlotIndex] = useState<number | 'all'>('all');

  // Modificadores de batalha em tempo real (Tailwind, Choice Scarf, Trick Room, Paralisia)
  const [teamCondition, setTeamCondition] = useState<TeamSpeedCondition>('normal');
  const [opponentCondition, setOpponentCondition] = useState<OpponentSpeedCondition>('normal');
  const [trickRoomActive, setTrickRoomActive] = useState<boolean>(false);

  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 0,
  });

  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (activeTeam?.regulationId) {
      setSelectedRegulationId(activeTeam.regulationId);
    } else if (activeRegulation?.id) {
      setSelectedRegulationId(activeRegulation.id);
    } else if (regulations[0]?.id) {
      setSelectedRegulationId(regulations[0].id);
    }
  }, [activeTeam?.id, activeTeam?.regulationId, activeRegulation?.id, regulations]);

  useEffect(() => {
    setFocusedSlotIndex('all');
  }, [activeTeam?.id]);

  const currentRegulation = useMemo(() => {
    return (
      regulations.find((r) => r.id === selectedRegulationId) ??
      regulations.find((r) => r.id === activeTeam?.regulationId) ??
      activeRegulation ??
      regulations[0] ??
      null
    );
  }, [regulations, selectedRegulationId, activeTeam?.regulationId, activeRegulation]);

  const { data: pokemonIndex = [], isLoading: isLoadingIndex } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });

  const allowedRegulationPokemon = useMemo(() => {
    if (!currentRegulation) return [];
    return pokemonIndex.filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation, p.name));
  }, [pokemonIndex, currentRegulation]);

  const allowedIdsKey = useMemo(
    () => allowedRegulationPokemon.map((p) => p.id).join(','),
    [allowedRegulationPokemon]
  );

  const { data: regulationDetails = [], isFetching: isFetchingDetails } = useQuery({
    queryKey: ['regulation-speed-details', currentRegulation?.id ?? 'none', allowedIdsKey],
    enabled: allowedRegulationPokemon.length > 0,
    staleTime: 1000 * 60 * 60,
    queryFn: async ({ signal }) => {
      const ids = allowedRegulationPokemon.map((p) => p.id);
      setLoadProgress({ loaded: 0, total: ids.length });
      const details = await fetchPokemonDetailsBatched(
        ids,
        (loaded, total) => setLoadProgress({ loaded, total }),
        signal
      );
      for (const detail of details) {
        queryClient.setQueryData(['pokemon-detail', detail.id], detail);
      }
      return details;
    },
  });

  const detailsById = useMemo(() => {
    const map = new Map<number, PokemonDetail>();
    for (const d of regulationDetails) {
      map.set(d.id, d);
    }
    return map;
  }, [regulationDetails]);

  const memberDetails = useQueries({
    queries: (activeTeam?.members ?? [])
      .filter((member): member is TeamMember => member !== null)
      .map((member) => ({
        queryKey: ['pokemon-detail', member.pokemonId],
        queryFn: () => fetchPokemonDetail(member.pokemonId),
      })),
  });

  const memberDetailsById = useMemo(() => {
    const map = new Map<number, PokemonDetail>();
    for (const query of memberDetails) {
      if (query.data) {
        map.set(query.data.id, query.data);
      }
    }
    return map;
  }, [memberDetails]);

  const statsById = useMemo(() => {
    const stats = new Map<number, PokemonDetail['baseStats']>();
    for (const [id, detail] of detailsById) stats.set(id, detail.baseStats);
    for (const [id, detail] of memberDetailsById) stats.set(id, detail.baseStats);
    return stats;
  }, [detailsById, memberDetailsById]);

  const benchmarkMeta = useMemo(
    () =>
      OPPONENT_SPEED_BENCHMARKS.find((b) => b.id === benchmark) ?? OPPONENT_SPEED_BENCHMARKS[0],
    [benchmark]
  );

  const effectiveLevelForOpponents = levelMode === '100' ? 100 : 50;

  const userTeamEntries: LadderEntry[] = useMemo(() => {
    if (!activeTeam) return [];
    const entries: LadderEntry[] = [];

    activeTeam.members.forEach((member, idx) => {
      if (!member) return;
      const detail = detailsById.get(member.pokemonId) ?? memberDetailsById.get(member.pokemonId);
      if (!detail) return;

      const memberLevel =
        levelMode === 'team' ? member.level : levelMode === '100' ? 100 : 50;

      const speedCalc = calculateEffectiveBattleSpeed({
        baseSpeed: detail.baseStats.speed,
        ev: member.evs.speed,
        iv: member.ivs.speed,
        nature: member.nature,
        level: memberLevel,
        heldItem: member.heldItem,
        pokemonId: member.pokemonId,
        generation: currentRegulation?.generation ?? 9,
      });

      const modifiedSpeed = applySpeedCondition(speedCalc.effectiveSpeed, teamCondition);

      const displayName =
        member.nickname?.trim() || member.speciesName.replace(/-/g, ' ');

      const spreadParts = [
        `${member.nature}`,
        `${member.evs.speed} EV`,
        `${member.ivs.speed} IV`,
        `Nv.${memberLevel}`,
      ];
      if (member.heldItem) {
        spreadParts.push(member.heldItem.replace(/-/g, ' '));
      }

      const conditionTags: string[] = [];
      if (speedCalc.itemModifierLabel) conditionTags.push(speedCalc.itemModifierLabel);
      if (teamCondition === 'tailwind') conditionTags.push('Tailwind (2x)');
      if (teamCondition === 'scarf-boost') conditionTags.push('+1 / Scarf (1.5x)');
      if (teamCondition === 'paralyzed') conditionTags.push('Paralisia (0.5x)');

      entries.push({
        key: `team-${idx}-${member.pokemonId}`,
        isUserTeam: true,
        slotIndex: idx,
        member,
        pokemonId: member.pokemonId,
        speciesName: member.speciesName,
        displayName,
        spriteUrl: detail?.spriteUrl ?? getOfficialSpriteUrl(member.pokemonId),
        types: detail?.types ?? [],
        baseSpeed: detail.baseStats.speed,
        battleSpeed: modifiedSpeed,
        spreadLabel: spreadParts.join(' • '),
        itemModifierLabel: conditionTags.length > 0 ? conditionTags.join(' + ') : null,
      });
    });

    return entries.sort((a, b) =>
      trickRoomActive
        ? a.battleSpeed - b.battleSpeed || a.baseSpeed - b.baseSpeed
        : b.battleSpeed - a.battleSpeed || b.baseSpeed - a.baseSpeed
    );
  }, [
    activeTeam,
    levelMode,
    currentRegulation?.generation,
    detailsById,
    memberDetailsById,
    teamCondition,
    trickRoomActive,
  ]);

  const opponentEntries: LadderEntry[] = useMemo(() => {
    return regulationDetails.map((detail) => {
      const rawBenchmarkSpeed = calculateOpponentBenchmarkSpeed(
        detail.baseStats.speed,
        effectiveLevelForOpponents,
        benchmark
      );
      const modifiedOpponentSpeed = applySpeedCondition(rawBenchmarkSpeed, opponentCondition);

      const tags: string[] = [];
      if (benchmark === 'scarf-positive') tags.push('Choice Scarf (1.5x)');
      if (opponentCondition === 'tailwind') tags.push('Tailwind (2x)');
      if (opponentCondition === 'paralyzed') tags.push('Paralisia (0.5x)');

      return {
        key: `opp-${detail.id}`,
        isUserTeam: false,
        pokemonId: detail.id,
        speciesName: detail.name,
        displayName: detail.name.replace(/-/g, ' '),
        spriteUrl: detail.spriteUrl ?? getOfficialSpriteUrl(detail.id),
        types: detail.types,
        baseSpeed: detail.baseStats.speed,
        battleSpeed: modifiedOpponentSpeed,
        spreadLabel: `${benchmarkMeta.shortLabel} • Nv.${effectiveLevelForOpponents}`,
        itemModifierLabel: tags.length > 0 ? tags.join(' + ') : null,
      };
    });
  }, [
    regulationDetails,
    effectiveLevelForOpponents,
    benchmark,
    benchmarkMeta.shortLabel,
    opponentCondition,
  ]);

  const fullLadder: LadderEntry[] = useMemo(() => {
    const combined = [...userTeamEntries, ...opponentEntries];
    combined.sort((a, b) => {
      if (b.battleSpeed !== a.battleSpeed) return b.battleSpeed - a.battleSpeed;
      if (a.isUserTeam !== b.isUserTeam) return a.isUserTeam ? -1 : 1;
      if (b.baseSpeed !== a.baseSpeed) return b.baseSpeed - a.baseSpeed;
      return a.pokemonId - b.pokemonId;
    });
    return combined;
  }, [userTeamEntries, opponentEntries]);

  const teamStandings = useMemo(() => {
    const totalOpponents = opponentEntries.length;
    const map = new Map<
      string,
      {
        rank: number;
        totalWithSelf: number;
        fasterCount: number;
        tieCount: number;
        slowerCount: number;
        outspeedsPercent: number;
        tieNames: string[];
        plusOneNames: string[];
        minusOneNames: string[];
      }
    >();

    for (const memberEntry of userTeamEntries) {
      let fasterCount = 0;
      let tieCount = 0;
      let slowerCount = 0;
      const tieNames: string[] = [];
      const plusOneNames: string[] = [];
      const minusOneNames: string[] = [];

      for (const opp of opponentEntries) {
        const actsBefore = trickRoomActive
          ? memberEntry.battleSpeed < opp.battleSpeed
          : memberEntry.battleSpeed > opp.battleSpeed;

        if (opp.battleSpeed === memberEntry.battleSpeed) {
          tieCount++;
          if (tieNames.length < 3) tieNames.push(opp.displayName);
        } else if (actsBefore) {
          slowerCount++;
          const margin = Math.abs(memberEntry.battleSpeed - opp.battleSpeed);
          if (margin === 1 && plusOneNames.length < 3) {
            plusOneNames.push(opp.displayName);
          }
        } else {
          fasterCount++;
          const margin = Math.abs(memberEntry.battleSpeed - opp.battleSpeed);
          if (margin === 1 && minusOneNames.length < 3) {
            minusOneNames.push(opp.displayName);
          }
        }
      }

      const rank = fasterCount + 1;
      const totalWithSelf = totalOpponents + 1;
      const outspeedsPercent =
        totalOpponents > 0 ? Math.round((slowerCount / totalOpponents) * 1000) / 10 : 100;

      map.set(memberEntry.key, {
        rank,
        totalWithSelf,
        fasterCount,
        tieCount,
        slowerCount,
        outspeedsPercent,
        tieNames,
        plusOneNames,
        minusOneNames,
      });
    }

    return map;
  }, [userTeamEntries, opponentEntries, trickRoomActive]);

  const anchorEntry: LadderEntry | null = useMemo(() => {
    if (userTeamEntries.length === 0) return null;
    if (focusedSlotIndex !== 'all') {
      return (
        userTeamEntries.find((e) => e.slotIndex === focusedSlotIndex) ?? userTeamEntries[0]
      );
    }
    return userTeamEntries[0];
  }, [userTeamEntries, focusedSlotIndex]);

  const visibleLadder = useMemo(() => {
    const query = searchTerm.trim().toLowerCase().replace(/\s+/g, '-');

    let filtered = fullLadder.filter((entry) => {
      if (entry.isUserTeam) return true;
      if (scope === 'team-only') return false;

      if (typeFilter && !entry.types.includes(typeFilter)) {
        return false;
      }

      if (query) {
        const matchesName =
          entry.speciesName.includes(query) ||
          entry.displayName.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
          String(entry.pokemonId) === searchTerm.trim();
        if (!matchesName) return false;
      }

      return true;
    });

    if (sortBy !== 'default') {
      return sortPokemonByStats(filtered, (entry) => entry.pokemonId, statsById, sortBy);
    }
    if (reverseOrder) {
      filtered = [...filtered].reverse();
    }

    return filtered;
  }, [fullLadder, scope, typeFilter, searchTerm, reverseOrder, sortBy, statsById]);

  const maxSpeedInLadder = useMemo(() => {
    if (fullLadder.length === 0) return 250;
    return Math.max(...fullLadder.map((e) => e.battleSpeed), 1);
  }, [fullLadder]);

  const handleFocusAndScrollToMember = (entry: LadderEntry) => {
    if (entry.slotIndex !== undefined) {
      setFocusedSlotIndex(entry.slotIndex);
    }
    requestAnimationFrame(() => {
      const el = rowRefs.current[entry.key];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gauge className="w-5 h-5 text-[#38C8E8]" />
              <h2 className="text-lg sm:text-xl font-display font-bold text-[#F0F2F5]">
                Comparador de Faixas de Velocidade
              </h2>
            </div>
            <p className="text-xs text-[#8793A1]">
              Visualize na régua horizontal quem ultrapassa quem sob Tailwind, Choice Scarf, Trick Room e Paralisia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-sm bg-[#080A0E] border border-[#28313C] p-1">
              <button
                type="button"
                onClick={() => setLevelMode('50')}
                className={`px-3 py-1.5 rounded-sm text-xs font-mono font-semibold transition-colors ${
                  levelMode === '50'
                    ? 'bg-[#38C8E8] text-[#080A0E]'
                    : 'text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                Nv. 50 (VGC)
              </button>
              <button
                type="button"
                onClick={() => setLevelMode('100')}
                className={`px-3 py-1.5 rounded-sm text-xs font-mono font-semibold transition-colors ${
                  levelMode === '100'
                    ? 'bg-[#38C8E8] text-[#080A0E]'
                    : 'text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                Nv. 100
              </button>
              <button
                type="button"
                onClick={() => setLevelMode('team')}
                className={`px-3 py-1.5 rounded-sm text-xs font-mono font-semibold transition-colors ${
                  levelMode === 'team'
                    ? 'bg-[#38C8E8] text-[#080A0E]'
                    : 'text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                Nível da Equipe
              </button>
            </div>

            <button
              type="button"
              onClick={() => { setSortBy('default'); setReverseOrder((prev) => !prev); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>{reverseOrder ? 'Mais Lento → Mais Rápido' : 'Mais Rápido → Mais Lento'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#28313C]">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#8793A1] mb-1">
              Sua Equipe
            </label>
            {teams.length === 0 ? (
              <Link
                to="/team-builder"
                className="block w-full px-3 py-2 rounded-sm bg-[#1A2029] border border-[#38C8E8]/50 text-xs font-semibold text-[#38C8E8]"
              >
                + Criar uma equipe no Montador de Equipes
              </Link>
            ) : (
              <select
                value={activeTeam?.id ?? ''}
                onChange={(e) => onSelectTeam(e.target.value)}
                className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs sm:text-sm font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.members.filter(Boolean).length}/6)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#8793A1] mb-1">
              Regulação Comparada
            </label>
            {regulations.length === 0 ? (
              <Link
                to="/regulacoes"
                className="block w-full px-3 py-2 rounded-sm bg-amber-950/50 border border-amber-700 text-xs text-amber-200"
              >
                + Criar uma regulação
              </Link>
            ) : (
              <select
                value={currentRegulation?.id ?? ''}
                onChange={(e) => setSelectedRegulationId(e.target.value)}
                className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs sm:text-sm font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              >
                {regulations.map((reg) => (
                  <option key={reg.id} value={reg.id}>
                    {reg.name} ({reg.battleFormat.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#8793A1] mb-1">
              Treino / Spread dos Outros Pokémon
            </label>
            <select
              value={benchmark}
              onChange={(e) => {
                const next = e.target.value as OpponentSpeedBenchmark;
                setBenchmark(next);
                if (next === 'min-trick-room') {
                  setTrickRoomActive(true);
                  setReverseOrder(true);
                } else {
                  if (trickRoomActive) setTrickRoomActive(false);
                  if (reverseOrder) setReverseOrder(false);
                }
              }}
              className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs sm:text-sm font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            >
              {OPPONENT_SPEED_BENCHMARKS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Modificadores de Campo em Tempo Real: Tailwind, Choice Scarf, Trick Room e Paralisia */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 pt-2 border-t border-[#28313C] text-xs">
          <div className="p-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#38C8E8] flex items-center gap-1">
              <Wind className="w-3.5 h-3.5" />
              <span>Condição da Sua Equipe</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'normal', label: 'Normal (1x)' },
                  { id: 'tailwind', label: 'Tailwind (2x)' },
                  { id: 'scarf-boost', label: 'Scarf / +1 (1.5x)' },
                  { id: 'paralyzed', label: 'Paralisia (0.5x)' },
                ] as { id: TeamSpeedCondition; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTeamCondition(opt.id)}
                  className={`px-2 py-1 rounded-sm font-semibold border transition-colors ${
                    teamCondition === opt.id
                      ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                      : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F0F2F5] flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Condição dos Oponentes</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'normal', label: 'Normal (1x)' },
                  { id: 'tailwind', label: 'Tailwind (2x)' },
                  { id: 'paralyzed', label: 'Paralisia (0.5x)' },
                ] as { id: OpponentSpeedCondition; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOpponentCondition(opt.id)}
                  className={`px-2 py-1 rounded-sm font-semibold border transition-colors ${
                    opponentCondition === opt.id
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Trick Room (Espaço Distorcido)</span>
              </div>
              <p className="text-[11px] text-[#8793A1] mt-0.5">
                {trickRoomActive
                  ? 'Ativo: Pokémon com menor velocidade agem primeiro.'
                  : 'Inativo: maior velocidade age primeiro.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTrickRoomActive((prev) => {
                  const next = !prev;
                  setReverseOrder(next);
                  return next;
                });
              }}
              className={`px-3 py-1.5 rounded-sm font-mono font-bold border shrink-0 transition-colors ${
                trickRoomActive
                  ? 'bg-purple-600 border-purple-400 text-white'
                  : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
              }`}
            >
              {trickRoomActive ? 'Trick Room ON' : 'Ativar TR'}
            </button>
          </div>
        </div>

        {currentRegulation && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8793A1]">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>{getVersionLabel(currentRegulation.versionGroup)}</span>
              <span>•</span>
              <span>{benchmarkMeta.description}</span>
            </div>
            <span className="text-emerald-300 font-semibold tabular-nums">
              {allowedRegulationPokemon.length} Pokémon na regulação
            </span>
          </div>
        )}
      </div>

      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#38C8E8]" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#F0F2F5]">
              Sua Equipe — Posição, Speed Ties e Margens de +1
            </h3>
          </div>

          {userTeamEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setFocusedSlotIndex('all')}
              className={`px-2.5 py-1 rounded-sm text-[11px] font-mono font-semibold border transition-colors ${
                focusedSlotIndex === 'all'
                  ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                  : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
              }`}
            >
              Destacar Toda Equipe
            </button>
          )}
        </div>

        {userTeamEntries.length === 0 ? (
          <div className="rounded-sm bg-[#080A0E] border border-dashed border-[#28313C] p-6 text-center space-y-2">
            <Users className="w-8 h-8 text-[#8793A1] mx-auto" />
            <p className="text-sm font-semibold text-[#F0F2F5]">
              Sua equipe ainda não possui Pokémon adicionados
            </p>
            <p className="text-xs text-[#8793A1]">
              Adicione Pokémon no Montador de Equipes para ver exatamente onde ficam na escala de velocidade.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {userTeamEntries.map((entry) => {
              const standing = teamStandings.get(entry.key);
              const isFocused =
                focusedSlotIndex === 'all' || focusedSlotIndex === entry.slotIndex;
              const isPrimaryAnchor = anchorEntry?.key === entry.key;

              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => handleFocusAndScrollToMember(entry)}
                  className={`flex items-start gap-3 p-3 rounded-sm border text-left transition-all ${
                    isPrimaryAnchor
                      ? 'bg-[#38C8E8]/10 border-[#38C8E8] shadow-sm'
                      : isFocused
                      ? 'bg-[#080A0E] border-[#38C8E8]/45 hover:border-[#38C8E8]'
                      : 'bg-[#080A0E]/70 border-[#28313C] opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={entry.spriteUrl}
                      alt={entry.displayName}
                      className="w-14 h-14 object-contain bg-[#11151B] rounded-sm border border-[#28313C] p-1"
                    />
                    <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-sm bg-[#38C8E8] text-[10px] font-mono font-bold text-[#080A0E]">
                      #{(entry.slotIndex ?? 0) + 1}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#F0F2F5] capitalize truncate">
                        {entry.displayName}
                      </span>
                      <span className="text-base font-extrabold font-mono tabular-nums text-[#38C8E8] shrink-0">
                        {entry.battleSpeed} Spe
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-[#8793A1] truncate">
                      {entry.spreadLabel}
                    </div>

                    {standing && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-sm bg-emerald-950/80 border border-emerald-700/60 text-[10px] font-mono font-bold text-emerald-300 tabular-nums">
                            #{standing.rank} de {standing.totalWithSelf} ({standing.outspeedsPercent}% mais rápido)
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#38C8E8] font-semibold">
                            <Crosshair className="w-3 h-3" />
                            <span>Focar</span>
                          </span>
                        </div>

                        {/* Alertas automáticos de Speed Tie e margem de +1 / -1 */}
                        {standing.tieNames.length > 0 && (
                          <div className="text-[10px] font-mono text-amber-300 bg-amber-950/50 border border-amber-700/50 rounded-sm px-1.5 py-0.5 capitalize truncate">
                            Speed Tie (0): {standing.tieNames.join(', ')}
                          </div>
                        )}
                        {standing.plusOneNames.length > 0 && (
                          <div className="text-[10px] font-mono text-[#38C8E8] bg-[#38C8E8]/10 border border-[#38C8E8]/40 rounded-sm px-1.5 py-0.5 capitalize truncate">
                            Margem +1 Spe: {standing.plusOneNames.join(', ')}
                          </div>
                        )}
                        {standing.minusOneNames.length > 0 && (
                          <div className="text-[10px] font-mono text-rose-300 bg-rose-950/40 border border-rose-800/50 rounded-sm px-1.5 py-0.5 capitalize truncate">
                            1 ponto atrás (-1): {standing.minusOneNames.join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {(isLoadingIndex || isFetchingDetails) && (
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-[#38C8E8] font-mono font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Carregando imagens e dados de velocidade da regulação...</span>
            </div>
            {loadProgress.total > 0 && (
              <span className="font-mono text-[#8793A1] tabular-nums">
                {loadProgress.loaded} / {loadProgress.total}
              </span>
            )}
          </div>
          {loadProgress.total > 0 && (
            <div className="h-1.5 w-full rounded-sm bg-[#080A0E] border border-[#28313C] overflow-hidden">
              <div
                className="h-full bg-[#38C8E8] transition-all duration-200"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((loadProgress.loaded / loadProgress.total) * 100)
                  )}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="w-4 h-4 text-[#38C8E8] mr-1" />
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-sm text-xs font-mono font-semibold border transition-colors ${
                scope === 'all'
                  ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                  : 'bg-[#080A0E] text-[#8793A1] border-[#28313C] hover:text-[#F0F2F5] hover:border-[#8793A1]'
              }`}
            >
              Todos da Regulação ({opponentEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('team-only')}
              disabled={userTeamEntries.length === 0}
              className={`px-3 py-1.5 rounded-sm text-xs font-mono font-semibold border transition-colors disabled:opacity-40 ${
                scope === 'team-only'
                  ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                  : 'bg-[#080A0E] text-[#8793A1] border-[#28313C] hover:text-[#F0F2F5] hover:border-[#8793A1]'
              }`}
            >
              Apenas Minha Equipe ({userTeamEntries.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar Pokémon para comparar..."
                className="w-full pl-8 pr-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] placeholder-[#8793A1]/70 focus:outline-none focus:border-[#38C8E8]"
              />
            </div>

            <div className="w-full sm:w-44">
              <PokemonTypeFilter
                value={typeFilter}
                onChange={setTypeFilter}
                label="Todos os tipos"
                className="w-full pl-3 pr-12 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              />
            </div>
            <div className="w-full sm:w-56">
              <PokemonStatSortSelect value={sortBy} onChange={setSortBy} defaultLabel="Velocidade de batalha" />
            </div>
          </div>
        </div>

        {anchorEntry && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8793A1] bg-[#080A0E] border border-[#28313C] rounded-sm px-3 py-2">
            <Sparkles className="w-3.5 h-3.5 text-[#38C8E8] shrink-0" />
            <span>
              Comparando a diferença de velocidade em relação a{' '}
              <strong className="text-[#F0F2F5] capitalize">{anchorEntry.displayName}</strong>{' '}
              (<strong className="text-[#38C8E8] font-mono tabular-nums">{anchorEntry.battleSpeed} Spe</strong>):
            </span>
            <span className="px-2 py-0.5 rounded-sm bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 text-[11px] font-mono font-semibold">
              +N = Você age antes
            </span>
            <span className="px-2 py-0.5 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 text-[#38C8E8] text-[11px] font-mono font-semibold">
              +1 = Margem mínima
            </span>
            <span className="px-2 py-0.5 rounded-sm bg-amber-950/70 border border-amber-700/50 text-amber-300 text-[11px] font-mono font-semibold">
              0 = Speed Tie (50/50)
            </span>
            <span className="px-2 py-0.5 rounded-sm bg-rose-950/70 border border-rose-700/50 text-rose-300 text-[11px] font-mono font-semibold">
              -N = Age antes de você
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2">
        {visibleLadder.length === 0 && !isFetchingDetails ? (
          <div className="rounded-sm border border-dashed border-[#28313C] bg-[#11151B] p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[#F0F2F5]">
              Nenhum Pokémon encontrado com os filtros atuais.
            </p>
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setSearchTerm('');
                setTypeFilter('');
              }}
              className="px-3.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] hover:border-[#38C8E8] text-xs font-mono font-semibold text-[#F0F2F5]"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          visibleLadder.map((entry, index) => {
            const standing = entry.isUserTeam ? teamStandings.get(entry.key) : undefined;
            const barPercent = Math.max(
              6,
              Math.min(100, Math.round((entry.battleSpeed / maxSpeedInLadder) * 100))
            );

            // Diferença positiva significa que a âncora age antes (respeitando Trick Room)
            const diffFromAnchor =
              anchorEntry && !entry.isUserTeam
                ? trickRoomActive
                  ? entry.battleSpeed - anchorEntry.battleSpeed
                  : anchorEntry.battleSpeed - entry.battleSpeed
                : null;

            const isSpeedTie = diffFromAnchor === 0;
            const isPlusOneEdge = diffFromAnchor === 1;
            const isMinusOneEdge = diffFromAnchor === -1;

            return (
              <div
                key={entry.key}
                ref={(el) => {
                  rowRefs.current[entry.key] = el;
                }}
                className={`rounded-sm border px-3.5 py-3 transition-all ${
                  entry.isUserTeam
                    ? 'bg-[#1A2029] border-[#38C8E8] shadow-sm'
                    : isSpeedTie
                    ? 'bg-amber-950/20 border-amber-500/70'
                    : isPlusOneEdge
                    ? 'bg-[#38C8E8]/10 border-[#38C8E8]/60'
                    : isMinusOneEdge
                    ? 'bg-rose-950/20 border-rose-500/50'
                    : 'bg-[#11151B] border-[#28313C] hover:border-[#8793A1]/50'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 text-center shrink-0">
                      {entry.isUserTeam ? (
                        <span className="inline-block px-2 py-0.5 rounded-sm bg-[#38C8E8] text-[#080A0E] text-[10px] font-mono font-extrabold tracking-wide">
                          VOCÊ
                        </span>
                      ) : (
                        <span className="text-xs font-mono font-bold text-[#8793A1] tabular-nums">
                          #{index + 1}
                        </span>
                      )}
                    </div>

                    <div
                      className={`w-16 sm:w-20 shrink-0 rounded-sm px-2.5 py-1.5 text-center border ${
                        entry.isUserTeam
                          ? 'bg-[#38C8E8]/15 border-[#38C8E8]/60'
                          : 'bg-[#080A0E] border-[#28313C]'
                      }`}
                    >
                      <div
                        className={`text-base sm:text-lg font-extrabold font-mono tabular-nums leading-none ${
                          entry.isUserTeam ? 'text-[#F0F2F5]' : 'text-[#38C8E8]'
                        }`}
                      >
                        {entry.battleSpeed}
                      </div>
                      <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#8793A1] mt-0.5">
                        Velocidade
                      </div>
                    </div>

                    <img
                      src={entry.spriteUrl}
                      alt={entry.displayName}
                      loading="lazy"
                      className={`w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-sm p-1 shrink-0 ${
                        entry.isUserTeam
                          ? 'bg-[#080A0E] border border-[#38C8E8]/70'
                          : 'bg-[#080A0E] border border-[#28313C]'
                      }`}
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.isUserTeam && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#38C8E8] text-[#080A0E] text-[10px] font-mono font-extrabold uppercase tracking-wider">
                            <MapPin className="w-3 h-3" />
                            <span>Você está aqui • Aba #{(entry.slotIndex ?? 0) + 1}</span>
                          </span>
                        )}

                        <span className="text-sm sm:text-base font-bold text-[#F0F2F5] capitalize truncate">
                          {entry.displayName}
                        </span>

                        {entry.isUserTeam &&
                          entry.displayName.toLowerCase() !==
                            entry.speciesName.replace(/-/g, ' ').toLowerCase() && (
                            <span className="text-xs text-[#38C8E8]/80 capitalize">
                              ({entry.speciesName.replace(/-/g, ' ')})
                            </span>
                          )}

                        <div className="flex items-center gap-1">
                          {entry.types.map((t) => (
                            <TypeBadge key={t} type={t} />
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#8793A1]">
                        <span className="font-semibold text-[#F0F2F5] tabular-nums">
                          Base {entry.baseSpeed}
                        </span>
                        <span>•</span>
                        <span>{entry.spreadLabel}</span>
                        {entry.itemModifierLabel && (
                          <>
                            <span>•</span>
                            <span className="text-amber-300 font-semibold">
                              {entry.itemModifierLabel}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="h-1.5 w-full max-w-md rounded-sm bg-[#080A0E] border border-[#28313C] overflow-hidden">
                        <div
                          className={`h-full ${
                            entry.isUserTeam ? 'bg-[#38C8E8]' : 'bg-[#8793A1]/60'
                          }`}
                          style={{ width: `${barPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 pl-14 sm:pl-0">
                    {entry.isUserTeam && standing ? (
                      <div className="space-y-0.5 font-mono">
                        <div className="text-xs font-extrabold text-emerald-300 tabular-nums">
                          Posição #{standing.rank} de {standing.totalWithSelf} ({standing.outspeedsPercent}%)
                        </div>
                        <div className="text-[11px] text-[#8793A1] tabular-nums">
                          Age antes de <strong className="text-[#F0F2F5]">{standing.slowerCount}</strong> •{' '}
                          {standing.tieCount > 0 && (
                            <>
                              Empata com <strong className="text-[#F0F2F5]">{standing.tieCount}</strong> •{' '}
                            </>
                          )}
                          <strong className="text-[#F0F2F5]">{standing.fasterCount}</strong> agem antes
                        </div>
                      </div>
                    ) : diffFromAnchor !== null ? (
                      <div>
                        {isPlusOneEdge ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#38C8E8]/15 border border-[#38C8E8] text-xs font-bold text-[#38C8E8] font-mono tabular-nums">
                            +1 • Ultrapassa por 1 ponto!
                          </span>
                        ) : diffFromAnchor > 1 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-emerald-950/70 border border-emerald-700/60 text-xs font-bold text-emerald-300 font-mono tabular-nums">
                            +{diffFromAnchor} • Você age antes
                          </span>
                        ) : isSpeedTie ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-amber-950/90 border border-amber-500/80 text-xs font-bold text-amber-200 font-mono tabular-nums">
                            0 • Speed Tie (Empate)
                          </span>
                        ) : isMinusOneEdge ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-rose-950/90 border border-rose-500/80 text-xs font-bold text-rose-200 font-mono tabular-nums">
                            -1 • 1 ponto atrás!
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-rose-950/70 border border-rose-800/60 text-xs font-bold text-rose-300 font-mono tabular-nums">
                            {diffFromAnchor} • Age antes de você
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
