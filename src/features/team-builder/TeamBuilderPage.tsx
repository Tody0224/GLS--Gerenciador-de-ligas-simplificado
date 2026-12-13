import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Users,
  Plus,
  Copy,
  Trash2,
  ShieldCheck,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Swords,
  X,
  Trophy,
  Send,
  Gauge,
  ArrowUpDown,
  FileText,
  ClipboardCheck,
  Upload,
  Sparkles,
  Calculator,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useTeamsStore } from '../../store/useTeamsStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTournamentsStore } from '../../store/useTournamentsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { getPokemonTypeLabel, POKEMON_TYPES, TYPE_COLORS } from '../../domain/constants/types';
import { AsyncStateNotice } from '../../components/feedback/AsyncStateNotice';
import {
  fetchAllAbilitiesIndex,
  fetchAllMovesIndex,
  fetchAllPokemonIndex,
  fetchPokemonDetail,
  fetchPokemonIdsByAbility,
  fetchPokemonIdsByMove,
  fetchPokemonIdsByType,
  getOfficialSpriteUrl,
} from '../../services/pokeapi/endpoints';
import { PokemonDetail } from '../../domain/models/pokemon';
import {
  getRuleTypeLabel,
  isPokemonAllowedInRegulation,
} from '../../domain/validators/regulationValidator';
import { validateTeamAgainstRegulation } from '../../domain/validators/teamValidator';
import {
  calculateEffectiveBattleSpeed,
  getBaseSpeedTier,
  getSpeedTierInfo,
  SPEED_TIER_ORDER,
  SpeedTierId,
} from '../../domain/calculators/speedTier';
import { TeamPokemonTabs } from './components/TeamPokemonTabs';
import { PokemonCompetitiveEditor } from './components/PokemonCompetitiveEditor';
import { AllowedPokemonResultCard } from './components/AllowedPokemonResultCard';
import { SpeedComparisonView } from './components/SpeedComparisonView';
import { ImportPokePasteModal } from './components/ImportPokePasteModal';
import { TeamCoverageAndSynergyView } from './components/TeamCoverageAndSynergyView';
import { DamageCalculatorView } from './components/DamageCalculatorView';
import { exportTeamToPokePaste } from '../../domain/serializers/pokepasteSerializer';
import { PokemonStatSort, sortPokemonByStats } from '../../domain/calculators/pokemonStatSort';
import { PokemonStatSortSelect } from '../../components/pokemon/PokemonStatSortSelect';
import { usePokemonBaseStats } from '../../hooks/usePokemonBaseStats';
import { nextSelectedSlot } from './nextSelectedSlot';
import { PokemonTypeFilter } from './components/PokemonTypeFilter';
import {
  buildFilterNarrowingKey,
  intersectCandidateIdSets,
} from '../../domain/calculators/pokemonFilterFusion';
import { getRequiredMegaStoneForSpecies } from '../../domain/constants/megaStones';

export const TeamBuilderPage: React.FC = () => {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetTournamentId = searchParams.get('tournamentId');

  const {
    teams,
    activeTeamId,
    createTeam,
    updateTeamMeta,
    duplicateTeam,
    deleteTeam,
    setActiveTeamId,
    setTeamSlotMember,
    replaceTeamMembers,
    updateTeamSlotMember,
  } = useTeamsStore();

  const { regulations, activeRegulationId, addRegulation, ensureTournamentRegulation, setActiveRegulationId } =
    useRegulationsStore();
  const { tournaments, submitParticipantTeam } = useTournamentsStore();

  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [activeViewTab, setActiveViewTab] = useState<'builder' | 'speed' | 'synergy' | 'damage'>('builder');
  const [tournamentSubmitError, setTournamentSubmitError] = useState('');
  const [isImportPokePasteOpen, setIsImportPokePasteOpen] = useState(false);
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(false);
  const [copiedPasteMode, setCopiedPasteMode] = useState<'full' | 'ots' | null>(null);
  const catalogSectionRef = useRef<HTMLDivElement | null>(null);
  const catalogSearchRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [primaryType, setPrimaryType] = useState('');
  const [secondaryType, setSecondaryType] = useState('');
  const [abilityFilter, setAbilityFilter] = useState('');
  const [moveInput, setMoveInput] = useState('');
  const [selectedMoveFilters, setSelectedMoveFilters] = useState<string[]>([]);

  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [speedTierFilter, setSpeedTierFilter] = useState<SpeedTierId | 'all'>('all');
  const [minBaseSpeed, setMinBaseSpeed] = useState<string>('');
  const [maxBaseSpeed, setMaxBaseSpeed] = useState<string>('');

  const [visibleLimit, setVisibleLimit] = useState(18);

  const userTeams = useMemo(
    () => teams.filter((t) => !t.ownerUserId || t.ownerUserId === session?.userId),
    [teams, session?.userId]
  );

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const targetTournament = useMemo(() => {
    if (!targetTournamentId) return null;
    const found = tournaments.find((t) => t.id === targetTournamentId) ?? null;
    if (!found || found.status !== 'inscricoes_abertas') return null;
    const isJoined = found.participants.some((p) => p.userId === session?.userId);
    return isJoined ? found : null;
  }, [targetTournamentId, tournaments, session?.userId]);

  const tournamentRegulationInAccount = useMemo(() => {
    if (!targetTournament) return null;
    const snap = targetTournament.regulationSnapshot;
    return userRegulations.find((r) => r.sourceTournamentId === targetTournament.id) ??
      userRegulations.find((r) => r.id === snap.id) ?? null;
  }, [targetTournament, userRegulations]);

  useEffect(() => {
    if (!targetTournament) return;
    const imported = ensureTournamentRegulation(targetTournament.id, targetTournament.regulationSnapshot);
    if (activeRegulationId !== imported.id) setActiveRegulationId(imported.id);
  }, [
    targetTournament,
    activeRegulationId,
    ensureTournamentRegulation,
    setActiveRegulationId,
  ]);

  const activeTeam = userTeams.find((t) => t.id === activeTeamId) ?? userTeams[0] ?? null;
  const currentRegulation = targetTournament
    ? { ...targetTournament.regulationSnapshot, id: tournamentRegulationInAccount?.id ?? targetTournament.regulationSnapshot.id }
    : userRegulations.find((r) => r.id === activeTeam?.regulationId) ??
    tournamentRegulationInAccount ??
    userRegulations.find((r) => r.id === activeRegulationId) ??
    userRegulations[0] ??
    null;

  const {
    data: allPokemon = [],
    isLoading: isLoadingPokemon,
    isError: isPokemonIndexError,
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

  const activeVersionGroup = currentRegulation?.versionGroup;

  const allowedRegulationIdSet = useMemo(() => {
    if (!currentRegulation || allPokemon.length === 0) return undefined;
    const allowed = allPokemon
      .filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation))
      .map((p) => p.id);
    return new Set(allowed);
  }, [allPokemon, currentRegulation]);

  const isPendingFastFilters = Boolean(
    (primaryType && isLoadingType1) ||
      (secondaryType && isLoadingType2) ||
      (isAbilityValid && isLoadingAbility)
  );

  const fastFilterCandidateIds = useMemo(
    () =>
      intersectCandidateIdSets([
        allowedRegulationIdSet,
        primaryTypeIds,
        secondaryTypeIds,
        abilityIds,
      ]),
    [allowedRegulationIdSet, primaryTypeIds, secondaryTypeIds, abilityIds]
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
    queries: selectedMoveFilters.map((moveName) => {
      const vgKey = activeVersionGroup ?? 'all';
      const regIdKey = currentRegulation?.id ?? 'all';
      const regUpdatedKey = currentRegulation?.updatedAt ?? '';
      const regBannedKey = currentRegulation?.bannedPokemonIds.join(',') ?? '';
      const regAllowedKey = currentRegulation?.allowedPokemonIds.join(',') ?? '';
      const hasRegulationWideCache = Boolean(
        queryClient.getQueryData([
          'pokemon-move-ids',
          moveName,
          vgKey,
          regIdKey,
          regUpdatedKey,
          regBannedKey,
          regAllowedKey,
          '',
        ])
      );
      const effectiveNarrowingKey = hasRegulationWideCache ? '' : narrowingKey;
      const effectiveCandidates = hasRegulationWideCache
        ? allowedRegulationIdSet
        : fastFilterCandidateIds;

      return {
        queryKey: [
          'pokemon-move-ids',
          moveName,
          vgKey,
          regIdKey,
          regUpdatedKey,
          regBannedKey,
          regAllowedKey,
          effectiveNarrowingKey,
        ],
        queryFn: () =>
          fetchPokemonIdsByMove(
            moveName,
            activeVersionGroup,
            effectiveCandidates
          ),
        enabled: hasRegulationWideCache || (!isLoadingPokemon && !isPendingFastFilters),
      };
    }),
  });
  const isMoveFilterError = moveQueries.some((query) => query.isError);

  const activeMemberIds = useMemo(
    () =>
      Array.from(
        new Set(
          (activeTeam?.members ?? [])
            .filter((m): m is NonNullable<typeof m> => m !== null)
            .map((m) => m.pokemonId)
        )
      ),
    [activeTeam]
  );

  const memberDetailQueries = useQueries({
    queries: activeMemberIds.map((id) => ({
      queryKey: ['pokemon-detail', id],
      queryFn: () => fetchPokemonDetail(id),
    })),
  });

  const pokemonDetailsById = useMemo(() => {
    const map: Record<number, PokemonDetail> = {};
    memberDetailQueries.forEach((q) => {
      if (q.data) {
        map[q.data.id] = q.data;
      }
    });
    return map;
  }, [memberDetailQueries]);

  const teamSpeedOrder = useMemo(() => {
    if (!activeTeam) return [];
    const generation = currentRegulation?.generation ?? 9;

    return activeTeam.members
      .map((member, slotIndex) => {
        if (!member) return null;
        const detail = pokemonDetailsById[member.pokemonId];
        if (!detail) return null;
        const speedInfo = calculateEffectiveBattleSpeed({
          baseSpeed: detail.baseStats.speed,
          ev: member.evs.speed,
          iv: member.ivs.speed,
          nature: member.nature,
          level: member.level,
          heldItem: member.heldItem,
          pokemonId: member.pokemonId,
          generation,
        });
        return {
          slotIndex,
          member,
          detail,
          speedInfo,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .sort((a, b) => b.speedInfo.effectiveSpeed - a.speedInfo.effectiveSpeed);
  }, [activeTeam, pokemonDetailsById, currentRegulation?.generation]);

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

  const parsedMinSpeed = useMemo(() => {
    const trimmed = minBaseSpeed.trim();
    if (!trimmed) return null;
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : null;
  }, [minBaseSpeed]);

  const parsedMaxSpeed = useMemo(() => {
    const trimmed = maxBaseSpeed.trim();
    if (!trimmed) return null;
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : null;
  }, [maxBaseSpeed]);

  const needsCatalogStats =
    sortBy !== 'default' ||
    speedTierFilter !== 'all' ||
    parsedMinSpeed !== null ||
    parsedMaxSpeed !== null;

  useEffect(() => {
    setVisibleLimit(18);
  }, [
    currentRegulation?.id,
    searchTerm,
    primaryType,
    secondaryType,
    normalizedAbility,
    selectedMoveFilters,
    sortBy,
    speedTierFilter,
    parsedMinSpeed,
    parsedMaxSpeed,
  ]);

  const allowedInRegulation = useMemo(() => {
    if (!currentRegulation) return [];
    return allPokemon.filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation));
  }, [allPokemon, currentRegulation]);

  const moveDataSignature = moveQueries
    .map((q) => `${q.dataUpdatedAt}:${q.data?.size ?? -1}`)
    .join('|');
  const activeMoveSets = useMemo(
    () => moveQueries.map((q) => q.data).filter((set): set is Set<number> => set instanceof Set),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moveDataSignature]
  );

  const baseFilteredPokemon = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return allowedInRegulation.filter((p) => {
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
    allowedInRegulation,
    primaryTypeIds,
    secondaryTypeIds,
    abilityIds,
    activeMoveSets,
    searchTerm,
  ]);

  const {
    statsById: catalogStats,
    isLoading: isLoadingCatalogStats,
    isError: isCatalogStatsError,
    refetch: refetchCatalogStats,
  } = usePokemonBaseStats(baseFilteredPokemon, needsCatalogStats && !isLoadingPokemon &&
    !isLoadingType1 && !isLoadingType2 && !isLoadingAbility && !isLoadingMoves);
  const hasSearchError =
    isPokemonIndexError ||
    isAbilitiesIndexError ||
    isMovesIndexError ||
    isPrimaryTypeError ||
    isSecondaryTypeError ||
    isAbilityFilterError ||
    isMoveFilterError ||
    isCatalogStatsError;

  const retryFailedSearches = async () => {
    const refetches: Promise<unknown>[] = [];
    if (isPokemonIndexError) refetches.push(refetchPokemonIndex());
    if (isAbilitiesIndexError) refetches.push(refetchAbilitiesIndex());
    if (isMovesIndexError) refetches.push(refetchMovesIndex());
    if (isPrimaryTypeError) refetches.push(refetchPrimaryType());
    if (isSecondaryTypeError) refetches.push(refetchSecondaryType());
    if (isAbilityFilterError) refetches.push(refetchAbilityFilter());
    moveQueries.forEach((query) => {
      if (query.isError) refetches.push(query.refetch());
    });
    if (isCatalogStatsError) refetches.push(refetchCatalogStats());
    await Promise.allSettled(refetches);
  };

  const filteredAllowedPokemon = useMemo(() => {
    let list = baseFilteredPokemon;

    if (
      speedTierFilter !== 'all' ||
      parsedMinSpeed !== null ||
      parsedMaxSpeed !== null
    ) {
      list = list.filter((p) => {
        const stats = catalogStats?.get(p.id);
        if (!stats) return false;
        const baseSpe = stats.speed;
        if (speedTierFilter !== 'all' && getBaseSpeedTier(baseSpe).id !== speedTierFilter) {
          return false;
        }
        if (parsedMinSpeed !== null && baseSpe < parsedMinSpeed) return false;
        if (parsedMaxSpeed !== null && baseSpe > parsedMaxSpeed) return false;
        return true;
      });
    }

    return catalogStats ? sortPokemonByStats(list, (pokemon) => pokemon.id, catalogStats, sortBy) : list;
  }, [
    baseFilteredPokemon,
    catalogStats,
    speedTierFilter,
    parsedMinSpeed,
    parsedMaxSpeed,
    sortBy,
  ]);

  const displayedPokemon = filteredAllowedPokemon.slice(0, visibleLimit);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      isLoadingPokemon ||
      isLoadingCatalogStats ||
      displayedPokemon.length >= filteredAllowedPokemon.length
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleLimit((prev) => prev + 18);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    displayedPokemon.length,
    filteredAllowedPokemon.length,
    isLoadingCatalogStats,
    isLoadingPokemon,
    isLoadingType1,
    isLoadingType2,
    isLoadingAbility,
    isLoadingMoves,
    hasSearchError,
    activeViewTab,
    activeTeam?.id,
  ]);

  const validationIssues = useMemo(() => {
    if (!activeTeam) return [];
    return validateTeamAgainstRegulation(activeTeam, currentRegulation, pokemonDetailsById);
  }, [activeTeam, currentRegulation, pokemonDetailsById]);

  const handleQuickStart = () => {
    let reg = tournamentRegulationInAccount ?? currentRegulation;
    if (!reg) {
      reg = addRegulation({
        name: 'Regulação Livre (Geração 9)',
        description: 'Todos os Pokémon liberados para montagem rápida de equipes.',
        generation: 9,
        versionGroup: 'scarlet-violet',
        battleFormat: 'doubles',
        ruleType: 'allow_all_except_banned',
        allowedPokemonIds: [],
        bannedPokemonIds: [],
      });
    }
    createTeam(`Equipe #${userTeams.length + 1}`, reg.id);
  };

  const handleSubmitTeamToTargetTournament = () => {
    if (!targetTournament || !activeTeam) return;
    setTournamentSubmitError('');
    const res = submitParticipantTeam(targetTournament.id, activeTeam);
    if (!res.ok) {
      setTournamentSubmitError(res.error ?? 'Não foi possível enviar a equipe ao campeonato.');
      return;
    }
    navigate(`/campeonatos/${targetTournament.id}`);
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setPrimaryType('');
    setSecondaryType('');
    setAbilityFilter('');
    setMoveInput('');
    setSelectedMoveFilters([]);
    setSortBy('default');
    setSpeedTierFilter('all');
    setMinBaseSpeed('');
    setMaxBaseSpeed('');
  };

  const isFiltering =
    isLoadingPokemon ||
    isLoadingType1 ||
    isLoadingType2 ||
    isLoadingAbility ||
    isLoadingMoves ||
    isLoadingCatalogStats;

  const hasActiveFilters = Boolean(
    searchTerm ||
      primaryType ||
      secondaryType ||
      abilityFilter ||
      selectedMoveFilters.length > 0 ||
      sortBy !== 'default' ||
      speedTierFilter !== 'all' ||
      minBaseSpeed.trim() !== '' ||
      maxBaseSpeed.trim() !== ''
  );

  useEffect(() => {
    const handleKeyboardShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);

      if (!isEditing && event.key === '/' && activeTeam) {
        event.preventDefault();
        setActiveViewTab('builder');
        window.setTimeout(() => {
          catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          catalogSearchRef.current?.focus();
        }, 0);
        return;
      }

      if (!isEditing && /^[1-6]$/.test(event.key) && activeTeam) {
        event.preventDefault();
        setActiveViewTab('builder');
        setSelectedSlot(Number(event.key) - 1);
      }
    };

    window.addEventListener('keydown', handleKeyboardShortcut);
    return () => window.removeEventListener('keydown', handleKeyboardShortcut);
  }, [activeTeam]);

  if (!activeTeam) {
    return (
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 space-y-6">
        {targetTournament && (
          <div className="rounded-2xl bg-indigo-950/40 border border-indigo-500/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-indigo-100">
              <Trophy className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                Montando equipe para o campeonato <strong>{targetTournament.name}</strong> (Regulação:{' '}
                <strong>{targetTournament.regulationSnapshot.name}</strong>).
              </span>
            </div>
            <Link
              to={`/campeonatos/${targetTournament.id}`}
              className="text-xs font-semibold text-indigo-300 hover:text-white shrink-0"
            >
              Voltar ao Campeonato
            </Link>
          </div>
        )}

        <div>
          <h2 className="text-2xl font-bold text-white">Equipes</h2>
          <p className="text-sm text-slate-400">
            Monte equipes competitivas completas com abas individuais para cada Pokémon.
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-4">
          <Users className="w-12 h-12 text-indigo-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-white">Nenhuma equipe criada ainda</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Crie sua primeira equipe para configurar golpes, habilidades, itens segurados, EVs, IVs e status finais de cada Pokémon.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleQuickStart}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeira Equipe</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImportPokePasteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-indigo-300 border border-slate-700"
            >
              <Upload className="w-4 h-4" />
              <span>Importar PokéPaste</span>
            </button>
            {userRegulations.length === 0 && (
              <Link
                to="/regulacoes"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Configurar Regulações Primeiro</span>
              </Link>
            )}
          </div>
        </div>

        <ImportPokePasteModal
          isOpen={isImportPokePasteOpen}
          activeTeamName={null}
          regulation={currentRegulation}
          onClose={() => setIsImportPokePasteOpen(false)}
          onImportReplaceCurrent={() => {}}
          onImportCreateNewTeam={(teamName, importedMembers) => {
            let regId =
              tournamentRegulationInAccount?.id ??
              currentRegulation?.id ??
              userRegulations[0]?.id;
            if (!regId) {
              const createdReg = addRegulation({
                name: 'Regulação Livre (Geração 9)',
                description: 'Todos os Pokémon liberados para montagem rápida de equipes.',
                generation: 9,
                versionGroup: 'scarlet-violet',
                battleFormat: 'doubles',
                ruleType: 'allow_all_except_banned',
                allowedPokemonIds: [],
                bannedPokemonIds: [],
              });
              setActiveRegulationId(createdReg.id);
              regId = createdReg.id;
            }
            const createdTeam = createTeam(teamName, regId);
            replaceTeamMembers(createdTeam.id, importedMembers);
            setSelectedSlot(0);
          }}
        />
      </div>
    );
  }

  const selectedMember = activeTeam.members[selectedSlot] ?? null;
  const targetSlotIndex = selectedSlot;

  return (
    <div className="team-builder showdown-team-builder h-full min-h-0 flex flex-col gap-4 overflow-y-auto overscroll-y-contain [overflow-anchor:none]">
      {targetTournament && (
        <div className="shrink-0 rounded-xl bg-indigo-950/40 border border-indigo-500/50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-indigo-100">
            <Trophy className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>
              Campeonato: <strong>{targetTournament.name}</strong> • Regulação:{' '}
              <strong>{targetTournament.regulationSnapshot.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSubmitTeamToTargetTournament}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar "{activeTeam.name}"</span>
            </button>
            <Link
              to={`/campeonatos/${targetTournament.id}`}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Voltar
            </Link>
          </div>
          {tournamentSubmitError && (
            <div className="w-full p-2 rounded-lg bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {tournamentSubmitError}
            </div>
          )}
        </div>
      )}

      {/* Barra Superior Compacta: Equipe, Regulação, Ações e Abas */}
      <div className="showdown-command-bar shrink-0 rounded-2xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeTeam.id}
              onChange={(e) => setActiveTeamId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-indigo-500"
            >
              {userTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={activeTeam.name}
              onChange={(e) => updateTeamMeta(activeTeam.id, { name: e.target.value })}
              placeholder="Nome da equipe..."
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 w-32 sm:w-40"
            />

            {userRegulations.length === 0 ? (
              <Link
                to="/regulacoes"
                className="px-2.5 py-1.5 rounded-lg bg-amber-950/60 border border-amber-700 text-xs text-amber-200"
              >
                + Regulação
              </Link>
            ) : (
              <select
                value={currentRegulation?.id ?? ''}
                disabled={Boolean(targetTournament)}
                onChange={(e) =>
                  updateTeamMeta(activeTeam.id, { regulationId: e.target.value })
                }
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500 max-w-[210px]"
              >
                {userRegulations.map((reg) => (
                  <option key={reg.id} value={reg.id}>
                    {reg.name} ({reg.battleFormat.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const baseRegId =
                  tournamentRegulationInAccount?.id ??
                  currentRegulation?.id ??
                  userRegulations[0]?.id;
                if (!baseRegId) {
                  handleQuickStart();
                  return;
                }
                createTeam(`Equipe #${userTeams.length + 1}`, baseRegId);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova</span>
            </button>

            <button
              type="button"
              onClick={() => duplicateTeam(activeTeam.id)}
              title="Duplicar equipe"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicar</span>
            </button>

            <button
              type="button"
              onClick={() => setIsImportPokePasteOpen(true)}
              title="Importar equipe do Pokémon Showdown / PokéPaste"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-indigo-300"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const paste = exportTeamToPokePaste(activeTeam, { includePrivateStats: true });
                if (!paste) return;
                await navigator.clipboard.writeText(paste);
                setCopiedPasteMode('full');
                window.setTimeout(() => setCopiedPasteMode(null), 2200);
              }}
              disabled={activeTeam.members.every((m) => m === null)}
              title="Copiar equipe completa no formato Pokémon Showdown"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-200"
            >
              {copiedPasteMode === 'full' ? (
                <>
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copiado!</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5 text-indigo-400" />
                  <span>PokéPaste</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={async () => {
                const ots = exportTeamToPokePaste(activeTeam, { includePrivateStats: false });
                if (!ots) return;
                await navigator.clipboard.writeText(ots);
                setCopiedPasteMode('ots');
                window.setTimeout(() => setCopiedPasteMode(null), 2200);
              }}
              disabled={activeTeam.members.every((m) => m === null)}
              title="Copiar Open Team Sheet (sem EVs, IVs, Nature ou apelidos)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-200"
            >
              {copiedPasteMode === 'ots' ? (
                <>
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">OTS!</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>OTS</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => deleteTeam(activeTeam.id)}
              title="Excluir equipe"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-rose-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-[11px]">
          {currentRegulation && (
            <span className="text-slate-400">
              {getVersionLabel(currentRegulation.versionGroup)} •{' '}
              <strong className="text-emerald-300">{allowedInRegulation.length}</strong> permitidos
            </span>
          )}
          {validationIssues.length > 0 ? (
            <span
              title={validationIssues.map((i) => i.message).join(' | ')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/60 text-amber-200 font-medium"
            >
              <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate max-w-[240px]">{validationIssues[0].message}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Em conformidade</span>
            </span>
          )}
        </div>
      </div>

          <div className="showdown-view-tabs flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveViewTab('builder')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeViewTab === 'builder'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Montar Equipe</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveViewTab('speed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeViewTab === 'speed'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Comparação de Velocidade</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveViewTab('synergy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeViewTab === 'synergy'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Cobertura & Sinergias</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveViewTab('damage')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeViewTab === 'damage'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Calculadora de Dano</span>
            </button>
          </div>

      {activeViewTab === 'speed' ? (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <SpeedComparisonView
            teams={userTeams}
            activeTeam={activeTeam}
            onSelectTeam={setActiveTeamId}
            regulations={userRegulations}
            activeRegulation={currentRegulation}
          />
        </div>
      ) : activeViewTab === 'synergy' ? (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <TeamCoverageAndSynergyView
            activeTeam={activeTeam}
            activeRegulation={currentRegulation}
          />
        </div>
      ) : activeViewTab === 'damage' ? (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <DamageCalculatorView
            activeTeam={activeTeam}
            regulations={userRegulations}
            activeRegulation={currentRegulation}
          />
        </div>
      ) : (
        <div className="shrink-0 space-y-6">
          <div className="grid grid-cols-1 lg:h-[41rem] lg:grid-cols-[minmax(190px,22%)_minmax(0,1fr)] items-stretch gap-2">
            <TeamPokemonTabs
              members={activeTeam.members}
              activeSlot={selectedSlot}
              regulation={currentRegulation}
              onSelectSlot={(idx) => {
                setSelectedSlot(idx);
                if (!activeTeam.members[idx]) {
                  window.setTimeout(() => {
                    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 0);
                }
              }}
              onRemoveSlot={(idx) => setTeamSlotMember(activeTeam.id, idx, null)}
              onSwapSlots={(from, to) => {
                const nextMembers = [...activeTeam.members];
                [nextMembers[from], nextMembers[to]] = [nextMembers[to] ?? null, nextMembers[from] ?? null];
                replaceTeamMembers(activeTeam.id, nextMembers);
                if (selectedSlot === from) setSelectedSlot(to);
                else if (selectedSlot === to) setSelectedSlot(from);
              }}
            />
            <div className="min-w-0 lg:min-h-0">
              {selectedMember ? (
                <div className="pt-2 lg:pt-0 lg:h-full">
                  <PokemonCompetitiveEditor
                    slotIndex={selectedSlot}
                    member={selectedMember}
                    regulation={currentRegulation}
                    onUpdate={(patch) => updateTeamSlotMember(activeTeam.id, selectedSlot, patch)}
                    onRemove={() => setTeamSlotMember(activeTeam.id, selectedSlot, null)}
                    onRequestReplacePokemon={() =>
                      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-900 border border-indigo-500/40 p-8 text-center space-y-3 lg:h-full lg:flex lg:flex-col lg:justify-center">
                  <p className="text-base font-semibold text-white">
                    Aba #{selectedSlot + 1} está vazia
                  </p>
                  <p className="text-sm text-slate-400">
                    Escolha um Pokémon permitido na lista abaixo para adicioná-lo diretamente nesta aba.
                  </p>
                </div>
              )}
            </div>
          </div>
      <div
        ref={catalogSectionRef}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-5 min-h-[calc(100vh-5.5rem)]"
      >
        <div className="-mx-5 px-5 pt-5 pb-4 rounded-t-2xl bg-slate-900 space-y-5 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white">
              Pokémon Permitidos na Regulação
            </h3>
            <p className="text-sm text-slate-400">
              Combine filtros de tipos, habilidade, <strong>múltiplos golpes</strong> e{' '}
              <strong>Faixa de Velocidade</strong>, e ordene por velocidade ou total de atributos base.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setIsTypePickerOpen((prev) => !prev)}
              aria-expanded={isTypePickerOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                isTypePickerOpen || primaryType || secondaryType
                  ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-200 hover:bg-indigo-600/30'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>
                Escolher Tipos
                {primaryType || secondaryType
                  ? ` (${[primaryType, secondaryType].filter(Boolean).length})`
                  : ''}
              </span>
              {isTypePickerOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpar Todos os Filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Aba retrátil visual para escolher tipos sem digitar */}
        {isTypePickerOpen && (
          <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-300">
                <span className="font-semibold text-white">Seleção rápida de tipos</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400">
                  Clique em até 2 tipos para filtrar sem digitar
                </span>
              </div>
              {(primaryType || secondaryType) && (
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryType('');
                    setSecondaryType('');
                  }}
                  className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200"
                >
                  Limpar tipos
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-9 gap-1.5">
              {POKEMON_TYPES.map((type) => {
                const isPrimary = primaryType === type;
                const isSecondary = secondaryType === type;
                const isSelected = isPrimary || isSecondary;
                const labelPt = getPokemonTypeLabel(type);
                const labelEn = type.charAt(0).toUpperCase() + type.slice(1);

                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      if (isPrimary) {
                        setPrimaryType(secondaryType);
                        setSecondaryType('');
                      } else if (isSecondary) {
                        setSecondaryType('');
                      } else if (!primaryType) {
                        setPrimaryType(type);
                      } else {
                        setSecondaryType(type);
                      }
                    }}
                    className={`relative px-2 py-1.5 rounded-lg text-left transition-all border ${
                      isSelected
                        ? `${TYPE_COLORS[type]} border-white ring-2 ring-indigo-400/70 shadow-md`
                        : 'bg-slate-900 border-slate-800 hover:border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {!isSelected && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${TYPE_COLORS[type]}`}
                        />
                      )}
                      <span className="text-[11px] font-bold truncate">{labelPt}</span>
                    </div>
                    <div
                      className={`text-[10px] truncate ${
                        isSelected ? 'opacity-90' : 'text-slate-400'
                      }`}
                    >
                      {labelEn}
                    </div>
                    {isSelected && (
                      <span className="absolute top-1 right-1 text-[9px] font-extrabold leading-none opacity-90">
                        {isPrimary ? '1' : '2'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Linha 1 de Filtros: Nome, Tipo 1, Tipo 2, Habilidade, Golpes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={catalogSearchRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Nome ou nº Pokédex..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="relative flex items-center">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 z-10 pointer-events-none" />
            <PokemonTypeFilter
              value={primaryType}
              onChange={setPrimaryType}
              label="Tipo 1 (Todos)"
              className="w-full pl-8 pr-12 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="relative flex items-center">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 z-10 pointer-events-none" />
            <PokemonTypeFilter
              value={secondaryType}
              onChange={setSecondaryType}
              label="Tipo 2 (Opcional)"
              className="w-full pl-8 pr-12 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <input
              type="text"
              list="abilities-datalist"
              value={abilityFilter}
              onChange={(e) => setAbilityFilter(e.target.value)}
              placeholder="Filtrar por Habilidade..."
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <datalist id="abilities-datalist">
              {allAbilities.map((ab) => (
                <option key={ab.id} value={ab.name} />
              ))}
            </datalist>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              list="moves-datalist"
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
            <datalist id="moves-datalist">
              {allMoves.map((mv) => (
                <option key={mv.id} value={mv.name} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Linha 2 de filtros: ordenação por velocidade/atributos, faixa de velocidade e velocidade base */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <ArrowUpDown className="w-3.5 h-3.5 text-indigo-400" />
              <span>Ordenar Catálogo</span>
            </label>
            <PokemonStatSortSelect value={sortBy} onChange={setSortBy} defaultLabel="Pokédex (#)" includeBst />
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Gauge className="w-3.5 h-3.5 text-indigo-400" />
              <span>Filtrar por faixa de velocidade</span>
            </label>
            <select
              value={speedTierFilter}
              onChange={(e) => setSpeedTierFilter(e.target.value as SpeedTierId | 'all')}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">Todas as faixas de velocidade</option>
              {SPEED_TIER_ORDER.map((tierId) => {
                const info = getSpeedTierInfo(tierId);
                return (
                  <option key={tierId} value={tierId}>
                    {info.label}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Velocidade Base Mínima
            </label>
            <input
              type="number"
              min={1}
              max={255}
              value={minBaseSpeed}
              onChange={(e) => setMinBaseSpeed(e.target.value)}
              placeholder="Ex: 100"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Velocidade Base Máxima
            </label>
            <input
              type="number"
              min={1}
              max={255}
              value={maxBaseSpeed}
              onChange={(e) => setMaxBaseSpeed(e.target.value)}
              placeholder="Ex: 55 (Trick Room)"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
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

        {!hasSearchError && !isFiltering && filteredAllowedPokemon.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Mostrando <strong className="text-slate-200">{displayedPokemon.length}</strong> de{' '}
              <strong className="text-slate-200">{filteredAllowedPokemon.length}</strong> Pokémon permitidos encontrados
            </span>
            <span>
              Destino ao adicionar:{' '}
              <strong className="text-indigo-300">Aba #{targetSlotIndex + 1}</strong>
            </span>
          </div>
        )}
        </div>

        <div className="min-h-[52vh]">
        {hasSearchError ? (
          <AsyncStateNotice
            state="error"
            message="Não foi possível carregar os dados da pesquisa na PokéAPI. Confira a conexão e tente novamente."
            onRetry={retryFailedSearches}
          />
        ) : isFiltering ? (
          <AsyncStateNotice
            state="loading"
            message={
              isLoadingMoves && currentRegulation
                ? `Verificando Pokémon que aprendem os golpes selecionados em ${getVersionLabel(
                    currentRegulation.versionGroup
                  )}...`
                : isLoadingCatalogStats
                ? 'Carregando dados de velocidade dos Pokémon permitidos para ordenar/filtrar...'
                : 'Filtrando Pokémon permitidos na PokéAPI...'
            }
          />
        ) : filteredAllowedPokemon.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-800 rounded-xl space-y-2">
            <p className="text-sm font-medium text-slate-300">
              Nenhum Pokémon permitido encontrado com esses filtros.
            </p>
            <p className="text-xs text-slate-500">
              Tente remover algum golpe, ajustar a faixa de velocidade ou liberar mais espécies na aba Regulações.
            </p>
          </div>
        ) : (
          <div
            role="region"
            aria-label="Lista de Pokémon permitidos"
            className="showdown-catalog-results"
          >
            <div className="flex flex-wrap justify-center gap-4">
              {displayedPokemon.map((pokemon) => {
                const alreadyInTeam = activeTeam.members.some(
                  (m) => m?.pokemonId === pokemon.id
                );
                const targetLabel =
                  activeTeam.members[selectedSlot] !== null
                    ? `Substituir Aba #${selectedSlot + 1}`
                    : `Aba #${targetSlotIndex + 1}`;

                return (
                  <AllowedPokemonResultCard
                    key={pokemon.id}
                    pokemon={pokemon}
                    isAlreadyInTeam={alreadyInTeam}
                    targetSlotLabel={targetLabel}
                    onAddToTeam={(detail) => {
                      const defaultAbility =
                        detail.abilities.find((a) => !a.isHidden) ?? detail.abilities[0];
                      const maxIv =
                        currentRegulation && currentRegulation.generation <= 2 ? 15 : 31;

                      const destinationSlot = selectedSlot;

                      setTeamSlotMember(activeTeam.id, destinationSlot, {
                        slot: destinationSlot + 1,
                        pokemonId: detail.id,
                        speciesName: detail.name,
                        level: 50,
                        heldItem: getRequiredMegaStoneForSpecies(detail.name),
                        ability: defaultAbility?.name ?? '',
                        isHiddenAbility: Boolean(defaultAbility?.isHidden),
                        nature: 'Hardy',
                        evs: {
                          hp: 0,
                          attack: 0,
                          defense: 0,
                          specialAttack: 0,
                          specialDefense: 0,
                          speed: 0,
                        },
                        ivs: {
                          hp: maxIv,
                          attack: maxIv,
                          defense: maxIv,
                          specialAttack: maxIv,
                          specialDefense: maxIv,
                          speed: maxIv,
                        },
                        moves: [null, null, null, null],
                      });
                      setSelectedSlot(nextSelectedSlot(activeTeam.members, destinationSlot));
                    }}
                  />
                );
              })}
            </div>

            {displayedPokemon.length < filteredAllowedPokemon.length && (
              <div ref={loadMoreRef} className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 18)}
                  className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors"
                >
                  Carregar mais Pokémon permitidos
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
        </div>
      )}

      <ImportPokePasteModal
        isOpen={isImportPokePasteOpen}
        activeTeamName={activeTeam.name}
        regulation={currentRegulation}
        onClose={() => setIsImportPokePasteOpen(false)}
        onImportReplaceCurrent={(importedMembers) => {
          replaceTeamMembers(activeTeam.id, importedMembers);
          setSelectedSlot(0);
        }}
        onImportCreateNewTeam={(teamName, importedMembers) => {
          const baseRegId =
            tournamentRegulationInAccount?.id ??
            currentRegulation?.id ??
            userRegulations[0]?.id ??
            activeTeam.regulationId;
          const createdTeam = createTeam(teamName, baseRegId);
          replaceTeamMembers(createdTeam.id, importedMembers);
          setSelectedSlot(0);
        }}
      />
    </div>
  );
};
