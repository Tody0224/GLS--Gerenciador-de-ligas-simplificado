import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Calculator,
  Check,
  ChevronDown,
  CloudRain,
  Copy,
  Flame,
  History,
  Layers,
  LoaderCircle,
  Radar,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { CompetitiveTeam, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { BaseStats, MoveDetail, PokemonDetail, StatKey } from '../../../domain/models/pokemon';
import {
  STAT_SHORT_LABELS,
} from '../../../domain/constants/natures';
import { NatureSelect } from './NatureSelect';
import { COMPETITIVE_ITEM_SLUGS } from '../../../domain/constants/competitiveItems';
import {
  CHAMPIONS_FALLBACK_VERSION_GROUP,
  CHAMPIONS_VERSION_GROUP,
  NATIONAL_DEX_VERSION_GROUP,
  normalizeVersionGroup,
  resolveLatestMainlineVersionGroup,
} from '../../../domain/constants/versionGroups';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import {
  BattleTerrain,
  BattleWeather,
  calculateBattleDamage,
  DamageCombatantInput,
  DamageFieldConditions,
  NonVolatileStatus,
} from '../../../domain/calculators/damageCalculator';
import { formatPokeApiSlugToShowdown } from '../../../domain/serializers/pokepasteSerializer';
import {
  fetchAllMovesIndex,
  fetchAllPokemonIndex,
  fetchMoveDetail,
  fetchPokemonDetail,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { PokemonStatSortSelect } from '../../../components/pokemon/PokemonStatSortSelect';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import { PokemonStatSort, sortPokemonByStats } from '../../../domain/calculators/pokemonStatSort';
import { usePokemonBaseStats } from '../../../hooks/usePokemonBaseStats';
import { useToastStore } from '../../../store/useToastStore';

interface DamageCalculatorViewProps {
  activeTeam: CompetitiveTeam;
  regulations: Regulation[];
  activeRegulation: Regulation | null;
}

interface CalcHistoryEntry {
  id: string;
  timestamp: string;
  direction: 'team-attacks' | 'team-defends';
  teamSlot: number;
  teamPokemonId: number;
  teamSpeciesName: string;
  opponentPokemonId: number;
  opponentSpeciesName: string;
  moveName: string;
  minPercent: number;
  maxPercent: number;
  koVerdict: string;
}

type SweepTargetScope = 'team' | 'regulation-meta';
type SweepBulkPreset = 'neutral-0' | 'hp-252' | 'phys-wall' | 'spec-wall';

const DEFAULT_IVS: BaseStats = {
  hp: 31,
  attack: 31,
  defense: 31,
  specialAttack: 31,
  specialDefense: 31,
  speed: 31,
};

const ZERO_EVS: BaseStats = {
  hp: 0,
  attack: 0,
  defense: 0,
  specialAttack: 0,
  specialDefense: 0,
  speed: 0,
};

const STAGE_OPTIONS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];

export const DamageCalculatorView: React.FC<DamageCalculatorViewProps> = ({
  activeTeam,
  regulations,
  activeRegulation,
}) => {
  const activeMembers = useMemo(
    () => activeTeam.members.filter((m): m is TeamMember => m !== null),
    [activeTeam.members]
  );

  const [selectedRegulationId, setSelectedRegulationId] = useState<string>('');
  const [direction, setDirection] = useState<'team-attacks' | 'team-defends'>('team-attacks');
  const [selectedTeamSlot, setSelectedTeamSlot] = useState<number>(
    activeMembers[0]?.slot ?? 0
  );

  // Modo de visualização: 1v1 Detalhado vs Varredura Multi-Alvo
  const [viewMode, setViewMode] = useState<'single' | 'sweep'>('single');
  const [sweepScope, setSweepScope] = useState<SweepTargetScope>('regulation-meta');
  const [sweepBulkPreset, setSweepBulkPreset] = useState<SweepBulkPreset>('neutral-0');
  const [sweepMoveSlug, setSweepMoveSlug] = useState<string>('');

  // Histórico rápido da sessão
  const [calcHistory, setCalcHistory] = useState<CalcHistoryEntry[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(true);

  // Dropdown visual customizado do oponente
  const [isOpponentDropdownOpen, setIsOpponentDropdownOpen] = useState(false);
  const opponentDropdownRef = useRef<HTMLDivElement | null>(null);
  const opponentSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        opponentDropdownRef.current &&
        !opponentDropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpponentDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (isOpponentDropdownOpen) {
      requestAnimationFrame(() => opponentSearchInputRef.current?.focus());
    }
  }, [isOpponentDropdownOpen]);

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
    if (!activeMembers.some((m) => m.slot === selectedTeamSlot)) {
      setSelectedTeamSlot(activeMembers[0]?.slot ?? 0);
    }
  }, [activeMembers, selectedTeamSlot]);

  const currentRegulation = useMemo(() => {
    return (
      regulations.find((r) => r.id === selectedRegulationId) ??
      regulations.find((r) => r.id === activeTeam?.regulationId) ??
      activeRegulation ??
      regulations[0] ??
      null
    );
  }, [regulations, selectedRegulationId, activeTeam?.regulationId, activeRegulation]);

  // Estado editável do Pokémon da equipe
  const [teamStageAtk, setTeamStageAtk] = useState(0);
  const [teamStageDef, setTeamStageDef] = useState(0);
  const [teamStageSpA, setTeamStageSpA] = useState(0);
  const [teamStageSpD, setTeamStageSpD] = useState(0);
  const [teamStatus, setTeamStatus] = useState<NonVolatileStatus>('none');
  const [teamFullHp, setTeamFullHp] = useState(true);

  // Estado do oponente / alvo da regulation
  const [opponentPokemonId, setOpponentPokemonId] = useState<number | null>(null);
  const [opponentNature, setOpponentNature] = useState<string>('Serious');
  const [opponentAbility, setOpponentAbility] = useState<string>('');
  const [opponentItem, setOpponentItem] = useState<string>('');
  const [opponentEvs, setOpponentEvs] = useState<BaseStats>({ ...ZERO_EVS });
  const [opponentStages, setOpponentStages] = useState<
    Record<Exclude<StatKey, 'hp'>, number>
  >({
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
  });
  const [opponentStatus, setOpponentStatus] = useState<NonVolatileStatus>('none');
  const [opponentFullHp, setOpponentFullHp] = useState(true);
  const [opponentMoves, setOpponentMoves] = useState<(string | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [opponentSearch, setOpponentSearch] = useState('');
  const [opponentSort, setOpponentSort] = useState<PokemonStatSort>('default');

  // Condições de campo
  const [field, setField] = useState<DamageFieldConditions>({
    isDoubles: (currentRegulation?.battleFormat ?? 'doubles') === 'doubles',
    isSpreadMove: false,
    isCriticalHit: false,
    weather: 'none',
    terrain: 'none',
    reflect: false,
    lightScreen: false,
    auroraVeil: false,
  });

  useEffect(() => {
    const isDoublesFormat = (currentRegulation?.battleFormat ?? 'doubles') === 'doubles';
    setField((prev) => ({
      ...prev,
      isDoubles: isDoublesFormat,
      isSpreadMove: isDoublesFormat ? prev.isSpreadMove : false,
    }));
  }, [currentRegulation?.id, currentRegulation?.battleFormat]);

  // Golpe avulso para teste rápido
  const [customMoveInput, setCustomMoveInput] = useState('');
  const [selectedCustomMove, setSelectedCustomMove] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const pushToast = useToastStore((s) => s.pushToast);

  const selectedMember = useMemo(
    () =>
      activeMembers.find((m) => m.slot === selectedTeamSlot) ?? activeMembers[0] ?? null,
    [activeMembers, selectedTeamSlot]
  );

  const { data: pokemonIndex = [], isLoading: isLoadingPokemonIndex } = useQuery({
    queryKey: ['pokemon-index'],
    queryFn: fetchAllPokemonIndex,
    staleTime: 1000 * 60 * 60,
  });

  const { data: movesIndex = [] } = useQuery({
    queryKey: ['moves-index'],
    queryFn: fetchAllMovesIndex,
    staleTime: 1000 * 60 * 60,
  });

  // Filtra apenas os Pokémon permitidos na regulation selecionada
  const allowedRegulationPokemon = useMemo(() => {
    return pokemonIndex.filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation, p.name));
  }, [pokemonIndex, currentRegulation]);

  // Garante que o oponente selecionado pertence à regulation ativa
  useEffect(() => {
    if (allowedRegulationPokemon.length === 0) {
      setOpponentPokemonId(null);
      return;
    }
    const isCurrentAllowed =
      opponentPokemonId !== null &&
      allowedRegulationPokemon.some((p) => p.id === opponentPokemonId);
    if (!isCurrentAllowed) {
      setOpponentPokemonId(allowedRegulationPokemon[0].id);
    }
  }, [allowedRegulationPokemon, opponentPokemonId]);

  const { data: teamPokemonDetail } = useQuery({
    queryKey: ['pokemon-detail', selectedMember?.pokemonId],
    queryFn: () => fetchPokemonDetail(selectedMember!.pokemonId),
    enabled: Boolean(selectedMember?.pokemonId),
    staleTime: 1000 * 60 * 30,
  });

  const { data: opponentPokemonDetail, isLoading: isLoadingOpponentDetail } = useQuery({
    queryKey: ['pokemon-detail', opponentPokemonId],
    queryFn: () => fetchPokemonDetail(opponentPokemonId!),
    enabled: Boolean(opponentPokemonId),
    staleTime: 1000 * 60 * 30,
  });

  // Golpes aprendíveis pelo oponente dentro da versão/geração da regulation
  const opponentLearnableMoves = useMemo(() => {
    if (!opponentPokemonDetail) return [];
    const versionGroup = currentRegulation?.versionGroup ?? NATIONAL_DEX_VERSION_GROUP;
    const rawMoves = opponentPokemonDetail.moves;

    if (versionGroup === NATIONAL_DEX_VERSION_GROUP) {
      const latestVg = resolveLatestMainlineVersionGroup(rawMoves.map((m) => m.versionGroup));
      if (latestVg) {
        const filtered = Array.from(
          new Set(rawMoves.filter((m) => normalizeVersionGroup(m.versionGroup) === latestVg).map((m) => m.moveName))
        ).sort();
        if (filtered.length > 0) return filtered;
      }
      return [];
    } else {
      const direct = Array.from(
        new Set(rawMoves.filter((m) => normalizeVersionGroup(m.versionGroup) === normalizeVersionGroup(versionGroup)).map((m) => m.moveName))
      ).sort();
      if (direct.length > 0) return direct;

      if (versionGroup === CHAMPIONS_VERSION_GROUP) {
        const fallback = Array.from(
          new Set(
            rawMoves
              .filter((m) => m.versionGroup === CHAMPIONS_FALLBACK_VERSION_GROUP)
              .map((m) => m.moveName)
          )
        ).sort();
        if (fallback.length > 0) return fallback;
      }
    }

    return Array.from(new Set(rawMoves.map((m) => m.moveName))).sort();
  }, [opponentPokemonDetail, currentRegulation?.versionGroup]);

  // Atualiza habilidade e golpes iniciais quando troca o Pokémon oponente
  useEffect(() => {
    if (!opponentPokemonDetail) return;
    setOpponentAbility(opponentPokemonDetail.abilities[0]?.name ?? '');
    setOpponentStages({
      attack: 0,
      defense: 0,
      specialAttack: 0,
      specialDefense: 0,
      speed: 0,
    });
    setOpponentStatus('none');
    setOpponentFullHp(true);
  }, [opponentPokemonDetail?.id]);

  useEffect(() => {
    if (!opponentPokemonDetail) return;
    const pool =
      opponentLearnableMoves.length > 0
        ? opponentLearnableMoves
        : Array.from(new Set(opponentPokemonDetail.moves.map((m) => m.moveName))).sort();

    setOpponentMoves([
      pool[0] ?? null,
      pool[1] ?? null,
      pool[2] ?? null,
      pool[3] ?? null,
    ]);
  }, [opponentPokemonDetail?.id, opponentLearnableMoves]);

  const matchingDropdownPokemon = useMemo(() => {
    const q = opponentSearch.trim().toLowerCase();
    if (!q) return allowedRegulationPokemon;
    return allowedRegulationPokemon
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          formatPokeApiSlugToShowdown(p.name).toLowerCase().includes(q) ||
          String(p.id) === q ||
          (p.dexNumber !== undefined && String(p.dexNumber) === q)
      );
  }, [allowedRegulationPokemon, opponentSearch]);
  const { statsById: opponentStats, isLoading: isLoadingOpponentStats, isError: isOpponentStatsError, refetch: refetchOpponentStats } =
    usePokemonBaseStats(matchingDropdownPokemon, isOpponentDropdownOpen && opponentSort !== 'default');
  const filteredDropdownPokemon = useMemo(() => (
    opponentStats
      ? sortPokemonByStats(matchingDropdownPokemon, (pokemon) => pokemon.id, opponentStats, opponentSort)
      : matchingDropdownPokemon
  ).slice(0, 60), [matchingDropdownPokemon, opponentStats, opponentSort]);

  const filteredMoveSuggestions = useMemo(() => {
    const q = customMoveInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (!q) return [];
    return movesIndex.filter((m) => m.name.includes(q)).slice(0, 8);
  }, [movesIndex, customMoveInput]);

  const candidateMoveSlugs = useMemo(() => {
    const baseMoves =
      direction === 'team-attacks'
        ? (selectedMember?.moves.filter((m): m is string => Boolean(m)) ?? [])
        : opponentMoves.filter((m): m is string => Boolean(m));
    const list = [...baseMoves];
    if (selectedCustomMove && !list.includes(selectedCustomMove)) {
      list.push(selectedCustomMove);
    }
    return list;
  }, [direction, selectedMember, opponentMoves, selectedCustomMove]);

  useEffect(() => {
    if (candidateMoveSlugs.length === 0) {
      setSweepMoveSlug('');
      return;
    }
    if (!sweepMoveSlug || !candidateMoveSlugs.includes(sweepMoveSlug)) {
      setSweepMoveSlug(candidateMoveSlugs[0]);
    }
  }, [candidateMoveSlugs, sweepMoveSlug]);

  const moveQueries = useQueries({
    queries: candidateMoveSlugs.map((slug) => ({
      queryKey: ['move-detail', slug],
      queryFn: () => fetchMoveDetail(slug),
      staleTime: 1000 * 60 * 30,
    })),
  });

  const moveDetailsList = useMemo(
    () =>
      moveQueries
        .map((q) => q.data)
        .filter((m): m is MoveDetail => Boolean(m)),
    [moveQueries]
  );

  const teamCombatant: DamageCombatantInput | null = useMemo(() => {
    if (!selectedMember || !teamPokemonDetail) return null;
    return {
      pokemonId: selectedMember.pokemonId,
      speciesName: formatPokeApiSlugToShowdown(selectedMember.speciesName),
      types: teamPokemonDetail.types,
      baseStats: teamPokemonDetail.baseStats,
      level: selectedMember.level,
      nature: selectedMember.nature,
      evs: selectedMember.evs,
      ivs: selectedMember.ivs,
      ability: selectedMember.ability,
      heldItem: selectedMember.heldItem,
      status: teamStatus,
      statStages: {
        attack: teamStageAtk,
        defense: teamStageDef,
        specialAttack: teamStageSpA,
        specialDefense: teamStageSpD,
      },
      isFullHp: teamFullHp,
    };
  }, [
    selectedMember,
    teamPokemonDetail,
    teamStatus,
    teamStageAtk,
    teamStageDef,
    teamStageSpA,
    teamStageSpD,
    teamFullHp,
  ]);

  const opponentCombatant: DamageCombatantInput | null = useMemo(() => {
    if (!opponentPokemonDetail) return null;
    return {
      pokemonId: opponentPokemonDetail.id,
      speciesName: formatPokeApiSlugToShowdown(opponentPokemonDetail.name),
      types: opponentPokemonDetail.types,
      baseStats: opponentPokemonDetail.baseStats,
      level: selectedMember?.level ?? 50,
      nature: opponentNature,
      evs: opponentEvs,
      ivs: DEFAULT_IVS,
      ability: opponentAbility || opponentPokemonDetail.abilities[0]?.name || '',
      heldItem: opponentItem.trim()
        ? opponentItem.trim().toLowerCase().replace(/\s+/g, '-')
        : null,
      status: opponentStatus,
      statStages: opponentStages,
      isFullHp: opponentFullHp,
    };
  }, [
    opponentPokemonDetail,
    selectedMember?.level,
    opponentNature,
    opponentEvs,
    opponentAbility,
    opponentItem,
    opponentStatus,
    opponentStages,
    opponentFullHp,
  ]);

  const calculatedResults = useMemo(() => {
    if (!teamCombatant || !opponentCombatant) return [];
    const attacker = direction === 'team-attacks' ? teamCombatant : opponentCombatant;
    const defender = direction === 'team-attacks' ? opponentCombatant : teamCombatant;
    return moveDetailsList.map((mv) =>
      calculateBattleDamage({
        attacker,
        defender,
        move: mv,
        field,
      })
    );
  }, [teamCombatant, opponentCombatant, direction, moveDetailsList, field]);

  // Registra automaticamente no histórico rápido da sessão quando há resultado válido
  useEffect(() => {
    if (!selectedMember || !opponentPokemonDetail || calculatedResults.length === 0) return;

    const bestResult = [...calculatedResults].sort((a, b) => b.maxPercent - a.maxPercent)[0];
    if (!bestResult) return;

    const entryKey = `${direction}:${selectedMember.slot}:${selectedMember.pokemonId}:${opponentPokemonDetail.id}:${bestResult.moveName}:${bestResult.minPercent}-${bestResult.maxPercent}`;

    setCalcHistory((prev) => {
      if (prev[0]?.id === entryKey) return prev;
      const now = new Date();
      const timeLabel = now.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const nextEntry: CalcHistoryEntry = {
        id: entryKey,
        timestamp: timeLabel,
        direction,
        teamSlot: selectedMember.slot,
        teamPokemonId: selectedMember.pokemonId,
        teamSpeciesName: selectedMember.speciesName,
        opponentPokemonId: opponentPokemonDetail.id,
        opponentSpeciesName: opponentPokemonDetail.name,
        moveName: bestResult.moveName,
        minPercent: bestResult.minPercent,
        maxPercent: bestResult.maxPercent,
        koVerdict: bestResult.koVerdict,
      };
      const filtered = prev.filter((item) => item.id !== entryKey);
      return [nextEntry, ...filtered].slice(0, 8);
    });
  }, [calculatedResults, direction, opponentPokemonDetail, selectedMember]);

  // ============================================================================
  // Dados para o Modo Varredura Multi-Alvo (Equipe ou Meta da Regulation)
  // ============================================================================
  const metaSweepSample = useMemo(
    () => allowedRegulationPokemon.slice(0, 16),
    [allowedRegulationPokemon]
  );

  const sweepTargetIds = useMemo(() => {
    if (viewMode !== 'sweep') return [];
    if (sweepScope === 'team') {
      return activeMembers.map((m) => m.pokemonId);
    }
    return metaSweepSample.map((p) => p.id);
  }, [viewMode, sweepScope, activeMembers, metaSweepSample]);

  const sweepDetailQueries = useQueries({
    queries: sweepTargetIds.map((id) => ({
      queryKey: ['pokemon-detail', id],
      queryFn: () => fetchPokemonDetail(id),
      enabled: viewMode === 'sweep',
      staleTime: 1000 * 60 * 30,
    })),
  });

  const sweepDetailsById = useMemo(() => {
    const map = new Map<number, PokemonDetail>();
    for (const q of sweepDetailQueries) {
      if (q.data) {
        map.set(q.data.id, q.data);
      }
    }
    return map;
  }, [sweepDetailQueries]);

  const activeSweepMove = useMemo(
    () => moveDetailsList.find((m) => m.name === sweepMoveSlug) ?? moveDetailsList[0] ?? null,
    [moveDetailsList, sweepMoveSlug]
  );

  const sweepRows = useMemo(() => {
    if (viewMode !== 'sweep' || !activeSweepMove) return [];
    const attacker = direction === 'team-attacks' ? teamCombatant : opponentCombatant;
    if (!attacker) return [];

    const bulkSpread: { nature: string; evs: BaseStats; label: string } =
      sweepBulkPreset === 'hp-252'
        ? { nature: 'Serious', evs: { ...ZERO_EVS, hp: 252 }, label: '252 HP' }
        : sweepBulkPreset === 'phys-wall'
        ? {
            nature: 'Impish',
            evs: { ...ZERO_EVS, hp: 252, defense: 252, specialDefense: 4 },
            label: '252+ Def',
          }
        : sweepBulkPreset === 'spec-wall'
        ? {
            nature: 'Careful',
            evs: { ...ZERO_EVS, hp: 252, defense: 4, specialDefense: 252 },
            label: '252+ SpD',
          }
        : { nature: 'Serious', evs: { ...ZERO_EVS }, label: '0 EV Neutro' };

    if (sweepScope === 'team') {
      return activeMembers
        .map((member) => {
          const detail = sweepDetailsById.get(member.pokemonId);
          if (!detail) return null;
          const defender: DamageCombatantInput = {
            pokemonId: member.pokemonId,
            speciesName: formatPokeApiSlugToShowdown(member.speciesName),
            types: detail.types,
            baseStats: detail.baseStats,
            level: member.level,
            nature: member.nature,
            evs: member.evs,
            ivs: member.ivs,
            ability: member.ability,
            heldItem: member.heldItem,
            isFullHp: true,
          };
          const calc = calculateBattleDamage({
            attacker,
            defender,
            move: activeSweepMove,
            field,
          });
          return {
            key: `team-${member.slot}`,
            pokemonId: member.pokemonId,
            speciesName: member.speciesName,
            slot: member.slot,
            types: detail.types,
            spreadLabel: `${member.nature} • Nv.${member.level}`,
            calc,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)
        .sort((a, b) => b.calc.maxPercent - a.calc.maxPercent);
    }

    return metaSweepSample
      .map((item) => {
        const detail = sweepDetailsById.get(item.id);
        if (!detail) return null;
        const defender: DamageCombatantInput = {
          pokemonId: detail.id,
          speciesName: formatPokeApiSlugToShowdown(detail.name),
          types: detail.types,
          baseStats: detail.baseStats,
          level: selectedMember?.level ?? 50,
          nature: bulkSpread.nature,
          evs: bulkSpread.evs,
          ivs: DEFAULT_IVS,
          ability: detail.abilities[0]?.name ?? '',
          heldItem: null,
          isFullHp: true,
        };
        const calc = calculateBattleDamage({
          attacker,
          defender,
          move: activeSweepMove,
          field,
        });
        return {
          key: `meta-${detail.id}`,
          pokemonId: detail.id,
          speciesName: detail.name,
          slot: undefined as number | undefined,
          types: detail.types,
          spreadLabel: bulkSpread.label,
          calc,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.calc.maxPercent - a.calc.maxPercent);
  }, [
    viewMode,
    activeSweepMove,
    direction,
    teamCombatant,
    opponentCombatant,
    sweepBulkPreset,
    sweepScope,
    activeMembers,
    sweepDetailsById,
    field,
    metaSweepSample,
    selectedMember?.level,
  ]);

  if (activeMembers.length === 0) {
    return (
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-8 text-center space-y-2">
        <Calculator className="w-8 h-8 text-[#38C8E8] mx-auto" />
        <h3 className="text-base font-bold text-[#F0F2F5]">Nenhum Pokémon na equipe</h3>
        <p className="text-xs text-[#8793A1] max-w-md mx-auto">
          Adicione pelo menos um Pokémon na aba <strong className="text-[#F0F2F5]">Montar Equipe</strong> para simular cálculos de dano contra os Pokémon da regulation.
        </p>
      </div>
    );
  }

  const selectedOpponentListItem = allowedRegulationPokemon.find(
    (p) => p.id === opponentPokemonId
  );

  return (
    <div className="space-y-4">
      {/* Cabeçalho, Regulation ativa e seletor de direção */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator className="w-5 h-5 text-[#38C8E8]" />
            <h2 className="text-base sm:text-lg font-bold text-[#F0F2F5]">
              Calculadora de Dano Competitivo
            </h2>
            {currentRegulation && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 text-[11px] font-mono font-semibold text-[#38C8E8] tabular-nums">
                <ShieldCheck className="w-3 h-3 text-[#38C8E8]" />
                <span>
                  {currentRegulation.name} ({allowedRegulationPokemon.length} permitidos)
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#8793A1]">
            Simule os 16 <em>damage rolls</em>, chances de KO e varredura multi-alvo contra os Pokémon da regulation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {regulations.length > 0 && (
            <select
              aria-label="Selecionar regulation da calculadora"
              value={currentRegulation?.id ?? ''}
              onChange={(e) => setSelectedRegulationId(e.target.value)}
              className="px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            >
              {regulations.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  Regulation: {reg.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setDirection('team-attacks')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono font-bold border transition-colors ${
              direction === 'team-attacks'
                ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                : 'bg-[#080A0E] text-[#8793A1] border-[#28313C] hover:text-[#F0F2F5] hover:border-[#8793A1]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Minha Equipe Ataca</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setDirection((prev) =>
                prev === 'team-attacks' ? 'team-defends' : 'team-attacks'
              )
            }
            title="Inverter atacante e defensor"
            className="p-2 rounded-sm bg-[#080A0E] border border-[#28313C] hover:border-[#38C8E8] text-[#8793A1] hover:text-[#F0F2F5] transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDirection('team-defends')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono font-bold border transition-colors ${
              direction === 'team-defends'
                ? 'bg-emerald-500 border-emerald-400 text-[#080A0E]'
                : 'bg-[#080A0E] text-[#8793A1] border-[#28313C] hover:text-[#F0F2F5] hover:border-[#8793A1]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Minha Equipe Defende</span>
          </button>
        </div>
      </div>

      {/* Histórico Rápido dos Últimos Cálculos na Sessão */}
      {calcHistory.length > 0 && (
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#8793A1] hover:text-[#F0F2F5]"
            >
              <History className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Histórico Rápido da Sessão ({calcHistory.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#8793A1] transition-transform ${
                  isHistoryOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setCalcHistory([])}
              className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8793A1] hover:text-rose-300"
            >
              <Trash2 className="w-3 h-3" />
              <span>Limpar</span>
            </button>
          </div>

          {isHistoryOpen && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {calcHistory.map((item) => {
                const isActive =
                  item.direction === direction &&
                  item.teamSlot === selectedMember?.slot &&
                  item.opponentPokemonId === opponentPokemonId;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDirection(item.direction);
                      setSelectedTeamSlot(item.teamSlot);
                      setOpponentPokemonId(item.opponentPokemonId);
                      setViewMode('single');
                    }}
                    className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border text-left transition-all ${
                      isActive
                        ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#F0F2F5]'
                        : 'bg-[#080A0E] border-[#28313C] hover:border-[#8793A1] text-[#8793A1]'
                    }`}
                  >
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      <img
                        src={getOfficialSpriteUrl(
                          item.direction === 'team-attacks'
                            ? item.teamPokemonId
                            : item.opponentPokemonId
                        )}
                        alt=""
                        className="w-6 h-6 object-contain"
                      />
                      <img
                        src={getOfficialSpriteUrl(
                          item.direction === 'team-attacks'
                            ? item.opponentPokemonId
                            : item.teamPokemonId
                        )}
                        alt=""
                        className="w-6 h-6 object-contain"
                      />
                    </div>
                    <div className="text-[11px] leading-tight">
                      <div className="font-semibold text-[#F0F2F5] capitalize">
                        {item.moveName.replace(/-/g, ' ')}{' '}
                        <span className="font-mono tabular-nums text-[#38C8E8]">
                          ({item.minPercent}–{item.maxPercent}%)
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[#8793A1]">
                        {formatPokeApiSlugToShowdown(
                          item.direction === 'team-attacks'
                            ? item.teamSpeciesName
                            : item.opponentSpeciesName
                        )}{' '}
                        →{' '}
                        {formatPokeApiSlugToShowdown(
                          item.direction === 'team-attacks'
                            ? item.opponentSpeciesName
                            : item.teamSpeciesName
                        )}{' '}
                        • {item.timestamp}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Barra de condições de campo */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 space-y-2.5">
        <div className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#8793A1]">
          Condições de Campo & Batalha
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-mono font-semibold text-[#8793A1] mb-1">
              Formato
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, isDoubles: true }))}
                className={`py-1.5 px-2 rounded-sm font-mono font-semibold border ${
                  field.isDoubles
                    ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                Doubles (VGC)
              </button>
              <button
                type="button"
                onClick={() =>
                  setField((f) => ({ ...f, isDoubles: false, isSpreadMove: false }))
                }
                className={`py-1.5 px-2 rounded-sm font-mono font-semibold border ${
                  !field.isDoubles
                    ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                Singles
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold text-[#8793A1] mb-1 flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Clima</span>
            </label>
            <select
              value={field.weather}
              onChange={(e) =>
                setField((f) => ({ ...f, weather: e.target.value as BattleWeather }))
              }
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            >
              <option value="none">Sem clima</option>
              <option value="sun">Sol (Harsh Sunlight)</option>
              <option value="rain">Chuva (Rain)</option>
              <option value="sand">Tempestade de Areia (Sand)</option>
              <option value="snow">Neve (Snow)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold text-[#8793A1] mb-1 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Terreno</span>
            </label>
            <select
              value={field.terrain}
              onChange={(e) =>
                setField((f) => ({ ...f, terrain: e.target.value as BattleTerrain }))
              }
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            >
              <option value="none">Sem terreno</option>
              <option value="electric">Electric Terrain (1,3x Elétrico)</option>
              <option value="grassy">Grassy Terrain (1,3x Grama)</option>
              <option value="psychic">Psychic Terrain (1,3x Psíquico)</option>
              <option value="misty">Misty Terrain (0,5x Dragão)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold text-[#8793A1] mb-1">
              Modificadores Táticos
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, isCriticalHit: !f.isCriticalHit }))}
                className={`px-2 py-1 rounded-sm font-mono font-semibold border ${
                  field.isCriticalHit
                    ? 'bg-rose-950/80 border-rose-600 text-rose-200'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
                }`}
              >
                Crítico
              </button>
              {field.isDoubles && (
                <button
                  type="button"
                  onClick={() =>
                    setField((f) => ({ ...f, isSpreadMove: !f.isSpreadMove }))
                  }
                  className={`px-2 py-1 rounded-sm font-mono font-semibold border ${
                    field.isSpreadMove
                      ? 'bg-amber-950/80 border-amber-600 text-amber-200'
                      : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
                  }`}
                >
                  Spread (0,75x)
                </button>
              )}
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, reflect: !f.reflect }))}
                className={`px-2 py-1 rounded-sm font-mono font-semibold border ${
                  field.reflect
                    ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
                }`}
              >
                Reflect
              </button>
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, lightScreen: !f.lightScreen }))}
                className={`px-2 py-1 rounded-sm font-mono font-semibold border ${
                  field.lightScreen
                    ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
                }`}
              >
                Light Screen
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Painéis lado a lado: Pokémon da Equipe vs Pokémon da Regulation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card do Pokémon da Equipe */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span
              className={`px-2.5 py-0.5 rounded-sm text-[11px] font-mono font-bold uppercase tracking-wider border ${
                direction === 'team-attacks'
                  ? 'bg-[#38C8E8]/15 text-[#38C8E8] border-[#38C8E8]/50'
                  : 'bg-emerald-950 text-emerald-300 border-emerald-700/60'
              }`}
            >
              {direction === 'team-attacks' ? 'Atacante • Sua Equipe' : 'Defensor • Sua Equipe'}
            </span>
          </div>

          {/* Seletor rápido dos membros da equipe */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {activeMembers.map((m) => {
              const isSelected = selectedMember?.slot === m.slot;
              return (
                <button
                  key={m.slot}
                  type="button"
                  onClick={() => setSelectedTeamSlot(m.slot)}
                  className={`p-2 rounded-sm border flex flex-col items-center gap-1 transition-all ${
                    isSelected
                      ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#F0F2F5]'
                      : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#8793A1]'
                  }`}
                >
                  <img
                    src={getOfficialSpriteUrl(m.pokemonId)}
                    alt={m.speciesName}
                    className="w-10 h-10 object-contain"
                  />
                  <span className="text-[10px] font-semibold truncate w-full text-center capitalize">
                    {formatPokeApiSlugToShowdown(m.speciesName)}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMember && (
            <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={getOfficialSpriteUrl(selectedMember.pokemonId)}
                    alt={selectedMember.speciesName}
                    className="w-12 h-12 object-contain"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#F0F2F5]">
                      {formatPokeApiSlugToShowdown(selectedMember.speciesName)} (Nv. {selectedMember.level})
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {teamPokemonDetail?.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="text-right text-[11px] font-mono text-[#8793A1] space-y-0.5">
                  <div>
                    Natureza: <strong className="text-[#F0F2F5]">{selectedMember.nature}</strong>
                  </div>
                  <div>
                    Item:{' '}
                    <strong className="text-[#38C8E8] capitalize">
                      {selectedMember.heldItem?.replace(/-/g, ' ') || 'Nenhum'}
                    </strong>
                  </div>
                  <div>
                    Habilidade:{' '}
                    <strong className="text-[#F0F2F5] capitalize">
                      {selectedMember.ability.replace(/-/g, ' ') || '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Estágios e Status do membro */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#28313C] text-xs">
                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Estágio ATQ</label>
                  <select
                    value={teamStageAtk}
                    onChange={(e) => setTeamStageAtk(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Estágio DEF</label>
                  <select
                    value={teamStageDef}
                    onChange={(e) => setTeamStageDef(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Estágio ATQ.ESP</label>
                  <select
                    value={teamStageSpA}
                    onChange={(e) => setTeamStageSpA(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Estágio DEF.ESP</label>
                  <select
                    value={teamStageSpD}
                    onChange={(e) => setTeamStageSpD(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <select
                    value={teamStatus}
                    onChange={(e) => setTeamStatus(e.target.value as NonVolatileStatus)}
                    className="px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5]"
                  >
                    <option value="none">Sem status</option>
                    <option value="burn">Queimadura (Burn)</option>
                    <option value="paralysis">Paralisia</option>
                    <option value="poison">Envenenado</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[#F0F2F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamFullHp}
                    onChange={(e) => setTeamFullHp(e.target.checked)}
                    className="rounded-sm border-[#28313C] bg-[#11151B] accent-[#38C8E8]"
                  />
                  <span>PS Cheio (100% HP / Multiscale)</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Card do Pokémon da Regulation com Seletor Visual Customizado */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-sm text-[11px] font-mono font-bold uppercase tracking-wider border ${
                direction === 'team-attacks'
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-700/60'
                  : 'bg-[#38C8E8]/15 text-[#38C8E8] border-[#38C8E8]/50'
              }`}
            >
              {direction === 'team-attacks'
                ? 'Defensor • Pokémon da Regulation'
                : 'Atacante • Pokémon da Regulation'}
            </span>
            <span className="text-[11px] font-mono text-[#8793A1] tabular-nums">
              {allowedRegulationPokemon.length} permitidos
            </span>
          </div>

          {/* Seletor Visual Customizado (Sprite + Tipos + Busca Instantânea) */}
          <div ref={opponentDropdownRef} className="relative">
            <button
              type="button"
              disabled={isLoadingPokemonIndex || allowedRegulationPokemon.length === 0}
              onClick={() => setIsOpponentDropdownOpen((prev) => !prev)}
              aria-expanded={isOpponentDropdownOpen}
              aria-label="Selecionar Pokémon da regulation"
              className="w-full px-3 py-2 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-50"
            >
              {selectedOpponentListItem ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getOfficialSpriteUrl(selectedOpponentListItem.id)}
                    alt={selectedOpponentListItem.name}
                    className="w-8 h-8 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono text-[#8793A1] tabular-nums">
                        #{String(selectedOpponentListItem.dexNumber ?? selectedOpponentListItem.id).padStart(4, '0')}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#F0F2F5] truncate">
                        {formatPokeApiSlugToShowdown(selectedOpponentListItem.name)}
                      </span>
                    </div>
                  </div>
                  {opponentPokemonDetail && (
                    <div className="hidden sm:flex items-center gap-1 shrink-0">
                      {opponentPokemonDetail.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-xs text-[#8793A1]">
                  {isLoadingPokemonIndex
                    ? 'Carregando catálogo da regulation...'
                    : 'Nenhum Pokémon permitido na regulation'}
                </span>
              )}

              <ChevronDown
                className={`w-4 h-4 text-[#8793A1] shrink-0 transition-transform ${
                  isOpponentDropdownOpen ? 'rotate-180 text-[#38C8E8]' : ''
                }`}
              />
            </button>

            {isOpponentDropdownOpen && (
              <div className="absolute z-30 mt-1.5 w-full rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden">
                <div className="p-2 border-b border-[#28313C] bg-[#080A0E]">
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-sm bg-[#11151B] border border-[#28313C] focus-within:border-[#38C8E8]">
                    <Search className="w-3.5 h-3.5 text-[#38C8E8] shrink-0" />
                    <input
                      ref={opponentSearchInputRef}
                      type="text"
                      value={opponentSearch}
                      onChange={(e) => setOpponentSearch(e.target.value)}
                      placeholder={
                        currentRegulation
                          ? `Buscar entre ${allowedRegulationPokemon.length} Pokémon de ${currentRegulation.name}...`
                          : 'Buscar por nome ou #ID...'
                      }
                      className="w-full bg-transparent text-xs text-[#F0F2F5] placeholder-[#8793A1]/70 focus:outline-none"
                    />
                    {opponentSearch && (
                      <button
                        type="button"
                        onClick={() => setOpponentSearch('')}
                        className="text-[#8793A1] hover:text-[#F0F2F5]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2">
                    <PokemonStatSortSelect value={opponentSort} onChange={setOpponentSort} defaultLabel="Pokédex (#)" />
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-[#28313C]/60">
                  {isOpponentStatsError ? (
                    <AsyncStateNotice state="error" message="Não foi possível carregar os atributos base dos Pokémon." onRetry={() => void refetchOpponentStats()} />
                  ) : isLoadingOpponentStats ? (
                    <AsyncStateNotice state="loading" message="Carregando atributos base para ordenar..." />
                  ) : filteredDropdownPokemon.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[#8793A1]">
                      Nenhum Pokémon permitido nesta regulation corresponde a "{opponentSearch}".
                    </div>
                  ) : (
                    filteredDropdownPokemon.map((item) => {
                      const isCurrent = item.id === opponentPokemonId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setOpponentPokemonId(item.id);
                            setOpponentSearch('');
                            setIsOpponentDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                            isCurrent
                              ? 'bg-[#38C8E8]/15 text-[#F0F2F5]'
                              : 'text-[#F0F2F5] hover:bg-[#1A2029]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={getOfficialSpriteUrl(item.id)}
                              alt={item.name}
                              loading="lazy"
                              className="w-7 h-7 object-contain shrink-0"
                            />
                            <span className="font-semibold truncate">
                              {formatPokeApiSlugToShowdown(item.name)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-mono text-[#8793A1] tabular-nums">
                              #{String(item.dexNumber ?? item.id).padStart(4, '0')}
                            </span>
                            {isCurrent && <Check className="w-3.5 h-3.5 text-[#38C8E8]" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {isLoadingOpponentDetail ? (
            <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 flex items-center gap-2 text-xs text-[#8793A1]">
              <LoaderCircle className="w-4 h-4 animate-spin text-[#38C8E8]" />
              <span>Carregando dados do Pokémon da regulation...</span>
            </div>
          ) : opponentPokemonDetail ? (
            <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={getOfficialSpriteUrl(opponentPokemonDetail.id)}
                    alt={opponentPokemonDetail.name}
                    className="w-12 h-12 object-contain"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#F0F2F5]">
                      {formatPokeApiSlugToShowdown(opponentPokemonDetail.name)} (Nv.{' '}
                      {selectedMember?.level ?? 50})
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {opponentPokemonDetail.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Atalhos rápidos de distribuição de EVs */}
                <div className="flex flex-wrap gap-1 justify-end text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Serious');
                      setOpponentEvs({ ...ZERO_EVS });
                    }}
                    className="px-2 py-1 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]"
                  >
                    0 EV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Adamant');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, attack: 252, speed: 252 });
                    }}
                    className="px-2 py-1 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-[#F0F2F5]"
                  >
                    252+ Atk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Modest');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, specialAttack: 252, speed: 252 });
                    }}
                    className="px-2 py-1 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-[#F0F2F5]"
                  >
                    252+ SpA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Impish');
                      setOpponentEvs({ ...ZERO_EVS, hp: 252, defense: 252, specialDefense: 4 });
                    }}
                    className="px-2 py-1 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-[#F0F2F5]"
                  >
                    252+ Def
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Careful');
                      setOpponentEvs({ ...ZERO_EVS, hp: 252, defense: 4, specialDefense: 252 });
                    }}
                    className="px-2 py-1 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-[#F0F2F5]"
                  >
                    252+ SpD
                  </button>
                </div>
              </div>

              {/* Nature, Habilidade e Item */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Natureza</label>
                  <NatureSelect
                    value={opponentNature}
                    onChange={setOpponentNature}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Habilidade</label>
                  <select
                    value={opponentAbility}
                    onChange={(e) => setOpponentAbility(e.target.value)}
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] capitalize"
                  >
                    {opponentPokemonDetail.abilities.map((ab) => (
                      <option key={ab.name} value={ab.name}>
                        {ab.name.replace(/-/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-[#8793A1] mb-0.5">Item</label>
                  <input
                    type="text"
                    list="gls-competitive-items-list"
                    value={opponentItem}
                    onChange={(e) => setOpponentItem(e.target.value)}
                    placeholder="ex: assault-vest, life-orb"
                    className="w-full px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5]"
                  />
                  <datalist id="gls-competitive-items-list">
                    {Array.from(COMPETITIVE_ITEM_SLUGS).sort().map((slug) => (
                      <option key={slug} value={slug} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* EVs e Estágios */}
              <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                {(['hp', 'attack', 'defense', 'specialAttack', 'specialDefense'] as StatKey[]).map(
                  (key) => (
                    <div key={key} className="bg-[#11151B] p-1.5 rounded-sm border border-[#28313C]">
                      <div className="text-[10px] font-mono font-bold text-[#8793A1]">
                        {STAT_SHORT_LABELS[key]} EV
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={252}
                        step={4}
                        value={opponentEvs[key]}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(252, Number(e.target.value) || 0));
                          setOpponentEvs((prev) => ({ ...prev, [key]: val }));
                        }}
                        className="w-full mt-0.5 bg-[#080A0E] border border-[#28313C] rounded-sm px-1.5 py-0.5 text-[#F0F2F5] font-mono text-xs"
                      />
                      {key !== 'hp' && (
                        <select
                          aria-label={`Estágio ${key}`}
                          value={opponentStages[key]}
                          onChange={(e) =>
                            setOpponentStages((prev) => ({
                              ...prev,
                              [key]: Number(e.target.value),
                            }))
                          }
                          className="w-full mt-1 bg-[#080A0E] border border-[#28313C] rounded-sm px-1 py-0.5 text-[10px] font-mono text-[#8793A1]"
                        >
                          {STAGE_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s > 0 ? `+${s}` : s}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )
                )}
              </div>

              {/* Golpes do Pokémon da regulation */}
              {direction === 'team-defends' && (
                <div className="pt-2 border-t border-[#28313C] space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8793A1]">
                    Golpes de {formatPokeApiSlugToShowdown(opponentPokemonDetail.name)} na Regulation
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {[0, 1, 2, 3].map((slotIdx) => (
                      <select
                        key={slotIdx}
                        aria-label={`Golpe ${slotIdx + 1} do oponente`}
                        value={opponentMoves[slotIdx] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value || null;
                          setOpponentMoves((prev) => {
                            const next = [...prev];
                            next[slotIdx] = val;
                            return next;
                          });
                        }}
                        className="px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5] capitalize"
                      >
                        <option value="">— Vazio —</option>
                        {opponentLearnableMoves.map((mv) => (
                          <option key={mv} value={mv}>
                            {mv.replace(/-/g, ' ')}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <select
                  value={opponentStatus}
                  onChange={(e) => setOpponentStatus(e.target.value as NonVolatileStatus)}
                  className="px-2 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[#F0F2F5]"
                >
                  <option value="none">Sem status</option>
                  <option value="burn">Queimadura (Burn)</option>
                  <option value="paralysis">Paralisia</option>
                  <option value="poison">Envenenado</option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-[#F0F2F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opponentFullHp}
                    onChange={(e) => setOpponentFullHp(e.target.checked)}
                    className="rounded-sm border-[#28313C] bg-[#11151B] accent-[#38C8E8]"
                  />
                  <span>PS Cheio (100% HP)</span>
                </label>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Resultados dos golpes: Modo 1v1 Detalhado vs Modo Varredura Multi-Alvo */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#F0F2F5]">
                {viewMode === 'sweep'
                  ? `Varredura Multi-Alvo • ${
                      direction === 'team-attacks'
                        ? selectedMember
                          ? formatPokeApiSlugToShowdown(selectedMember.speciesName)
                          : 'Atacante'
                        : opponentPokemonDetail
                        ? formatPokeApiSlugToShowdown(opponentPokemonDetail.name)
                        : 'Atacante'
                    }`
                  : direction === 'team-attacks'
                  ? `Golpes de ${
                      selectedMember
                        ? formatPokeApiSlugToShowdown(selectedMember.speciesName)
                        : 'Atacante'
                    } vs. ${
                      opponentPokemonDetail
                        ? formatPokeApiSlugToShowdown(opponentPokemonDetail.name)
                        : 'Alvo'
                    }`
                  : `Golpes de ${
                      opponentPokemonDetail
                        ? formatPokeApiSlugToShowdown(opponentPokemonDetail.name)
                        : 'Atacante'
                    } vs. ${
                      selectedMember
                        ? formatPokeApiSlugToShowdown(selectedMember.speciesName)
                        : 'Defensor'
                    }`}
              </h3>

              {/* Alternador 1v1 vs Varredura Multi-Alvo */}
              <div className="inline-flex rounded-sm bg-[#080A0E] border border-[#28313C] p-0.5 text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => setViewMode('single')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-bold transition-colors ${
                    viewMode === 'single'
                      ? 'bg-[#38C8E8] text-[#080A0E]'
                      : 'text-[#8793A1] hover:text-[#F0F2F5]'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>1v1 Detalhado</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('sweep')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-bold transition-colors ${
                    viewMode === 'sweep'
                      ? 'bg-[#38C8E8] text-[#080A0E]'
                      : 'text-[#8793A1] hover:text-[#F0F2F5]'
                  }`}
                >
                  <Radar className="w-3 h-3" />
                  <span>Varredura Equipe / Meta</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-[#8793A1]">
              {viewMode === 'sweep'
                ? 'Compare o dano de um golpe contra múltiplos alvos simultaneamente e clique em qualquer linha para abrir o 1v1.'
                : 'Inclui os golpes selecionados e qualquer golpe adicional pesquisado abaixo.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {selectedCustomMove && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#38C8E8]/15 border border-[#38C8E8]/50 text-[11px] font-mono font-semibold text-[#38C8E8] capitalize">
                <span>Extra: {selectedCustomMove.replace(/-/g, ' ')}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCustomMove(null)}
                  title="Remover golpe extra"
                  className="text-[#38C8E8] hover:text-[#F0F2F5]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <div className="relative w-full sm:w-64">
              <input
                type="text"
                value={customMoveInput}
                onChange={(e) => setCustomMoveInput(e.target.value)}
                placeholder="Testar golpe extra (ex: icy-wind)..."
                className="w-full px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] placeholder-[#8793A1]/70 focus:outline-none focus:border-[#38C8E8]"
              />
              {filteredMoveSuggestions.length > 0 && (
                <div className="absolute right-0 z-20 mt-1 w-full rounded-sm bg-[#11151B] border border-[#28313C] shadow-xl max-h-44 overflow-y-auto divide-y divide-[#28313C]/60">
                  {filteredMoveSuggestions.map((mv) => (
                    <button
                      key={mv.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomMove(mv.name);
                        setSweepMoveSlug(mv.name);
                        setCustomMoveInput('');
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-[#F0F2F5] hover:bg-[#1A2029] capitalize"
                    >
                      {mv.name.replace(/-/g, ' ')}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {viewMode === 'sweep' ? (
          <div className="space-y-3">
            {/* Controles da Varredura Multi-Alvo */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#8793A1]">Golpe:</span>
                {moveDetailsList.length === 0 ? (
                  <span className="text-[#8793A1]">Selecione um golpe no Pokémon ou no campo extra</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {moveDetailsList.map((mv) => (
                      <button
                        key={mv.name}
                        type="button"
                        onClick={() => setSweepMoveSlug(mv.name)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border font-semibold capitalize transition-colors ${
                          activeSweepMove?.name === mv.name
                            ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#F0F2F5]'
                            : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:border-[#8793A1]'
                        }`}
                      >
                        <span>{mv.name.replace(/-/g, ' ')}</span>
                        <TypeBadge type={mv.type} size="sm" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-sm bg-[#11151B] border border-[#28313C] p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setSweepScope('regulation-meta')}
                    className={`px-2 py-1 rounded-sm font-semibold ${
                      sweepScope === 'regulation-meta'
                        ? 'bg-[#38C8E8] text-[#080A0E]'
                        : 'text-[#8793A1] hover:text-[#F0F2F5]'
                    }`}
                  >
                    Meta da Regulation ({metaSweepSample.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSweepScope('team')}
                    className={`px-2 py-1 rounded-sm font-semibold ${
                      sweepScope === 'team'
                        ? 'bg-[#38C8E8] text-[#080A0E]'
                        : 'text-[#8793A1] hover:text-[#F0F2F5]'
                    }`}
                  >
                    Minha Equipe ({activeMembers.length})
                  </button>
                </div>

                {sweepScope === 'regulation-meta' && (
                  <select
                    aria-label="Spread defensivo dos alvos na varredura"
                    value={sweepBulkPreset}
                    onChange={(e) => setSweepBulkPreset(e.target.value as SweepBulkPreset)}
                    className="px-2.5 py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-[11px] font-mono font-semibold text-[#F0F2F5]"
                  >
                    <option value="neutral-0">Alvos: 0 EV Neutro</option>
                    <option value="hp-252">Alvos: 252 HP</option>
                    <option value="phys-wall">Alvos: 252+ Def (Wall Física)</option>
                    <option value="spec-wall">Alvos: 252+ SpD (Wall Especial)</option>
                  </select>
                )}
              </div>
            </div>

            {sweepDetailQueries.some((q) => q.isLoading) && sweepRows.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-[#8793A1] py-4">
                <LoaderCircle className="w-4 h-4 animate-spin text-[#38C8E8]" />
                <span>Carregando alvos para varredura simultânea...</span>
              </div>
            ) : sweepRows.length === 0 ? (
              <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 text-xs text-[#8793A1]">
                Selecione um golpe ofensivo acima para visualizar a tabela de varredura multi-alvo.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-sm border border-[#28313C]">
                <table className="w-full text-xs">
                  <thead className="bg-[#080A0E] text-[10px] font-mono uppercase tracking-wider text-[#8793A1] border-b border-[#28313C]">
                    <tr>
                      <th className="text-left py-2.5 px-3">Alvo</th>
                      <th className="text-left py-2.5 px-2 hidden sm:table-cell">Tipos</th>
                      <th className="text-left py-2.5 px-2 hidden md:table-cell">Spread</th>
                      <th className="text-center py-2.5 px-2">Efet.</th>
                      <th className="text-right py-2.5 px-3">Dano (%)</th>
                      <th className="text-right py-2.5 px-3">Veredito KO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#28313C]/70 bg-[#080A0E]">
                    {sweepRows.map((row) => {
                      const isGuaranteedOhko =
                        row.calc.koHits === 1 && row.calc.koChancePercent === 100;
                      const isTwoHit = row.calc.maxPercent >= 50;

                      return (
                        <tr
                          key={row.key}
                          onClick={() => {
                            if (row.slot !== undefined) {
                              setSelectedTeamSlot(row.slot);
                            } else {
                              setOpponentPokemonId(row.pokemonId);
                            }
                            setViewMode('single');
                          }}
                          className="cursor-pointer hover:bg-[#1A2029] transition-colors"
                        >
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2">
                              <img
                                src={getOfficialSpriteUrl(row.pokemonId)}
                                alt={row.speciesName}
                                className="w-7 h-7 object-contain shrink-0"
                              />
                              <span className="font-bold text-[#F0F2F5] capitalize">
                                {formatPokeApiSlugToShowdown(row.speciesName)}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 hidden sm:table-cell">
                            <div className="flex items-center gap-1">
                              {row.types.map((t) => (
                                <TypeBadge key={t} type={t} size="sm" />
                              ))}
                            </div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[#8793A1] hidden md:table-cell">
                            {row.spreadLabel}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums font-bold">
                            <span
                              className={
                                row.calc.typeEffectiveness === 0
                                  ? 'text-[#8793A1]/50'
                                  : row.calc.typeEffectiveness > 1
                                  ? 'text-emerald-300'
                                  : row.calc.typeEffectiveness < 1
                                  ? 'text-amber-300'
                                  : 'text-[#F0F2F5]'
                              }
                            >
                              {row.calc.typeEffectiveness}x
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#F0F2F5]">
                            {row.calc.minPercent}% – {row.calc.maxPercent}%
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold ${
                                isGuaranteedOhko
                                  ? 'bg-rose-950 text-rose-300 border border-rose-700/70'
                                  : isTwoHit
                                  ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                                  : 'bg-[#11151B] text-[#8793A1] border border-[#28313C]'
                              }`}
                            >
                              {row.calc.koVerdict}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : moveQueries.some((q) => q.isLoading) ? (
          <div className="flex items-center gap-2 text-xs text-[#8793A1] py-4">
            <LoaderCircle className="w-4 h-4 animate-spin text-[#38C8E8]" />
            <span>Carregando dados dos golpes...</span>
          </div>
        ) : calculatedResults.length === 0 ? (
          <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 text-xs text-[#8793A1]">
            Nenhum golpe equipado neste Pokémon. Selecione golpes acima ou use o campo de golpe extra para simular.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {calculatedResults.map((res, idx) => {
              const remainingMaxHpPct = Math.max(0, 100 - res.minPercent);
              const isGuaranteedOhko = res.koHits === 1 && res.koChancePercent === 100;
              const isDangerous = res.maxPercent >= 50;

              return (
                <div
                  key={`${res.moveName}-${idx}`}
                  className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#F0F2F5] capitalize">
                        {res.moveName.replace(/-/g, ' ')}
                      </span>
                      <TypeBadge type={res.moveType} size="sm" />
                      {res.typeEffectiveness !== 1 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-bold ${
                            res.typeEffectiveness === 0
                              ? 'bg-[#11151B] text-[#8793A1] border border-[#28313C]'
                              : res.typeEffectiveness > 1
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                              : 'bg-amber-950 text-amber-300 border border-amber-700/60'
                          }`}
                        >
                          {res.typeEffectiveness}x
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(res.summaryText);
                        setCopiedIndex(idx);
                        pushToast({
                          variant: 'success',
                          title: 'Cálculo copiado',
                          description: 'Resumo no formato Showdown copiado para a área de transferência.',
                        });
                        window.setTimeout(() => setCopiedIndex(null), 1800);
                      }}
                      title="Copiar linha de resultado no formato Showdown"
                      className="p-1.5 rounded-sm bg-[#11151B] border border-[#28313C] hover:border-[#38C8E8] text-[#8793A1] hover:text-[#F0F2F5]"
                    >
                      {copiedIndex === idx ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Barra visual de HP restante */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-bold text-[#F0F2F5]">
                        {res.minDamage} – {res.maxDamage} / {res.defenderMaxHp} PS ({res.minPercent}% –{' '}
                        {res.maxPercent}%)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold ${
                          isGuaranteedOhko
                            ? 'bg-rose-950 text-rose-300 border border-rose-700/70'
                            : isDangerous
                            ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                            : 'bg-[#11151B] text-[#8793A1] border border-[#28313C]'
                        }`}
                      >
                        {res.koVerdict}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-sm bg-[#11151B] overflow-hidden border border-[#28313C]">
                      <div
                        className={`h-full transition-all ${
                          remainingMaxHpPct <= 20
                            ? 'bg-rose-500'
                            : remainingMaxHpPct <= 50
                            ? 'bg-amber-400'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${remainingMaxHpPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 16 rolls detalhados */}
                  <div className="text-[11px] text-[#8793A1] font-mono bg-[#11151B] border border-[#28313C] px-2.5 py-1.5 rounded-sm overflow-x-auto tabular-nums">
                    Rolls: ({res.rolls.join(', ')})
                  </div>

                  {res.appliedModifiers.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {res.appliedModifiers.map((mod, mIdx) => (
                        <span
                          key={mIdx}
                          className="px-2 py-0.5 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 text-[10px] font-mono text-[#38C8E8]"
                        >
                          {mod}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
