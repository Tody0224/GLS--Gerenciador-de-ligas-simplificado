import React, { useEffect, useMemo, useRef, useState, useDeferredValue } from 'react';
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
import { PokemonDetailModal } from '../../components/pokemon/PokemonDetailModal';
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
import { UnifiedPokemonFilterBar } from '../../components/pokemon/UnifiedPokemonFilterBar';
import {
  EMPTY_UNIFIED_FILTER_STATE,
  UnifiedPokemonFilterState,
  countActiveUnifiedFilters,
  createPokemonNameMatcher,
} from '../../domain/calculators/unifiedPokemonFilter';
import {
  GlsCornerTicks,
  GlsGlyphTeams,
  GlsSectionHeader,
} from '../../components/gls';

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
  const [detailModalPokemonId, setDetailModalPokemonId] = useState<number | null>(null);
  const [copiedPasteMode, setCopiedPasteMode] = useState<'full' | 'ots' | null>(null);
  const catalogSectionRef = useRef<HTMLDivElement | null>(null);
  const catalogSearchRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [unifiedFilter, setUnifiedFilter] =
    useState<UnifiedPokemonFilterState>(EMPTY_UNIFIED_FILTER_STATE);
  const [liveSearchText, setLiveSearchText] = useState('');
  const deferredLiveSearchText = useDeferredValue(liveSearchText);
  const [sortBy, setSortBy] = useState<PokemonStatSort>('default');
  const [visibleLimit, setVisibleLimit] = useState(18);

  const primaryType = unifiedFilter.types[0] ?? '';
  const secondaryType = unifiedFilter.types[1] ?? '';
  const abilityFilter = unifiedFilter.abilities[0] ?? '';
  const selectedMoveFilters = unifiedFilter.moves;

  const hasSpeedFilter =
    unifiedFilter.speedTiers.length > 0 ||
    unifiedFilter.minBaseSpeed !== null ||
    unifiedFilter.maxBaseSpeed !== null;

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
    queries: selectedMoveFilters.map((moveName: string) => {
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

  const clearAllFilters = () => {
    setUnifiedFilter(EMPTY_UNIFIED_FILTER_STATE);
    setLiveSearchText('');
    setSortBy('default');
  };

  const needsCatalogStats = sortBy !== 'default' || hasSpeedFilter;

  useEffect(() => {
    setVisibleLimit(18);
  }, [
    currentRegulation?.id,
    unifiedFilter,
    liveSearchText,
    sortBy,
  ]);

  const allowedInRegulation = useMemo(() => {
    if (!currentRegulation) return [];
    return allPokemon.filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation, p.name));
  }, [allPokemon, currentRegulation]);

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

  const baseFilteredPokemon = useMemo(() => {
    const matchesName = createPokemonNameMatcher(unifiedFilter.nameTerms, deferredLiveSearchText);

    return allowedInRegulation.filter((p) => {
      if (primaryTypeIds && !primaryTypeIds.has(p.id)) return false;
      if (secondaryTypeIds && !secondaryTypeIds.has(p.id)) return false;
      if (abilityIds && !abilityIds.has(p.id)) return false;

      for (let i = 0; i < activeMoveSets.length; i++) {
        if (!activeMoveSets[i].has(p.id)) return false;
      }

      return matchesName(p);
    });
  }, [
    allowedInRegulation,
    primaryTypeIds,
    secondaryTypeIds,
    abilityIds,
    activeMoveSets,
    unifiedFilter.nameTerms,
    deferredLiveSearchText,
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

    if (hasSpeedFilter) {
      list = list.filter((p) => {
        const stats = catalogStats?.get(p.id);
        if (!stats) return false;
        const baseSpe = stats.speed;
        if (unifiedFilter.speedTiers.length > 0) {
          const tier = getBaseSpeedTier(baseSpe).id;
          if (!unifiedFilter.speedTiers.includes(tier)) return false;
        }
        if (unifiedFilter.minBaseSpeed !== null && baseSpe < unifiedFilter.minBaseSpeed) {
          return false;
        }
        if (unifiedFilter.maxBaseSpeed !== null && baseSpe > unifiedFilter.maxBaseSpeed) {
          return false;
        }
        return true;
      });
    }

    return catalogStats
      ? sortPokemonByStats(list, (pokemon) => pokemon.id, catalogStats, sortBy)
      : list;
  }, [
    baseFilteredPokemon,
    catalogStats,
    hasSpeedFilter,
    unifiedFilter.speedTiers,
    unifiedFilter.minBaseSpeed,
    unifiedFilter.maxBaseSpeed,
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

  const isFiltering =
    isLoadingPokemon ||
    isLoadingType1 ||
    isLoadingType2 ||
    isLoadingAbility ||
    isLoadingMoves ||
    isLoadingCatalogStats;

  const hasActiveFilters = Boolean(
    countActiveUnifiedFilters(unifiedFilter, liveSearchText) > 0 || sortBy !== 'default'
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
          <div className="rounded-sm bg-[#11151B] border border-[#38C8E8]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[#F0F2F5]">
              <Trophy className="w-4 h-4 text-[#38C8E8] shrink-0" />
              <span>
                Montando equipe para o campeonato <strong>{targetTournament.name}</strong> (Regulação:{' '}
                <strong>{targetTournament.regulationSnapshot.name}</strong>).
              </span>
            </div>
            <Link
              to={`/campeonatos/${targetTournament.id}`}
              className="text-xs font-mono font-semibold text-[#38C8E8] hover:text-[#F0F2F5] shrink-0"
            >
              Voltar ao Campeonato
            </Link>
          </div>
        )}

        <GlsSectionHeader
          code="GLS / 003"
          title="Equipes"
          subtitle="Monte equipes competitivas completas com abas individuais para cada Pokémon."
          glyph={<GlsGlyphTeams className="w-5 h-5" />}
        />

        <div className="relative rounded-sm border border-[#28313C] bg-[#11151B] p-12 text-center space-y-4">
          <GlsCornerTicks />
          <div className="w-12 h-12 mx-auto rounded-sm bg-[#1A2029] border border-[#28313C] flex items-center justify-center">
            <GlsGlyphTeams className="w-6 h-6 text-[#38C8E8]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-display font-semibold text-[#F0F2F5]">Nenhuma equipe criada ainda</h3>
            <p className="text-sm text-[#8793A1] max-w-md mx-auto">
              Crie sua primeira equipe para configurar golpes, habilidades, itens segurados, EVs, IVs e status finais de cada Pokémon.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleQuickStart}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-sm bg-[#38C8E8] hover:bg-[#5bd4ef] text-sm font-semibold text-[#080A0E] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeira Equipe</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImportPokePasteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] text-sm font-semibold text-[#F0F2F5] border border-[#28313C] transition-colors"
            >
              <Upload className="w-4 h-4 text-[#38C8E8]" />
              <span>Importar PokéPaste</span>
            </button>
            {userRegulations.length === 0 && (
              <Link
                to="/regulacoes"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-sm font-medium text-[#F0F2F5] transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#38C8E8]" />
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
    <div className="team-builder showdown-team-builder h-full min-h-0 flex flex-col gap-3.5 overflow-y-auto overscroll-y-contain [overflow-anchor:none]">
      {targetTournament && (
        <div className="shrink-0 rounded-sm bg-[#11151B] border border-[#38C8E8]/50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[#F0F2F5]">
            <Trophy className="w-4 h-4 text-[#38C8E8] shrink-0" />
            <span>
              Campeonato: <strong>{targetTournament.name}</strong> • Regulação:{' '}
              <strong>{targetTournament.regulationSnapshot.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSubmitTeamToTargetTournament}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar "{activeTeam.name}"</span>
            </button>
            <Link
              to={`/campeonatos/${targetTournament.id}`}
              className="px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-semibold text-[#F0F2F5]"
            >
              Voltar
            </Link>
          </div>
          {tournamentSubmitError && (
            <div className="w-full p-2 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {tournamentSubmitError}
            </div>
          )}
        </div>
      )}

      {/* Barra Superior Compacta: Equipe, Regulação, Ações e Abas */}
      <div className="showdown-command-bar relative shrink-0 rounded-sm bg-[#11151B] border border-[#28313C] overflow-hidden">
        <div className="gls-rainbow-line w-full" />
        <div className="px-3.5 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <GlsGlyphTeams className="hidden xl:block w-4 h-4 text-[#38C8E8] mr-1 shrink-0" />

              <select
                value={activeTeam.id}
                onChange={(e) => setActiveTeamId(e.target.value)}
                className="px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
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
                className="px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8] w-32 sm:w-40"
              />

              {userRegulations.length === 0 ? (
                <Link
                  to="/regulacoes"
                  className="px-2.5 py-1.5 rounded-sm bg-amber-950/50 border border-amber-700/70 text-xs text-amber-200"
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
                  className="px-2.5 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8] max-w-[210px]"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5bd4ef] text-xs font-semibold text-[#080A0E] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova</span>
              </button>

              <button
                type="button"
                onClick={() => duplicateTeam(activeTeam.id)}
                title="Duplicar equipe"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-medium text-[#F0F2F5] transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-[#8793A1]" />
                <span>Duplicar</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImportPokePasteOpen(true)}
                title="Importar equipe do Pokémon Showdown / PokéPaste"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-medium text-[#38C8E8] transition-colors"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-[#F0F2F5] transition-colors"
              >
                {copiedPasteMode === 'full' ? (
                  <>
                    <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copiado!</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5 text-[#38C8E8]" />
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-[#F0F2F5] transition-colors"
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
                className="p-1.5 rounded-sm bg-[#1A2029] border border-[#28313C] hover:border-rose-500/60 hover:bg-rose-950/60 text-rose-300 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-[#28313C] flex flex-wrap items-center gap-3 text-[11px] font-mono">
            {currentRegulation && (
              <span className="text-[#8793A1]">
                {getVersionLabel(currentRegulation.versionGroup)} •{' '}
                <strong className="text-[#38C8E8] tabular-nums">{allowedInRegulation.length}</strong> permitidos
              </span>
            )}
            {validationIssues.length > 0 ? (
              <span
                title={validationIssues.map((i) => i.message).join(' | ')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-amber-950/40 border border-amber-700/60 text-amber-200 font-medium"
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
      </div>

      <div className="showdown-view-tabs flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveViewTab('builder')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-mono uppercase tracking-wider transition-colors ${
            activeViewTab === 'builder'
              ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E] font-bold'
              : 'bg-[#11151B] text-[#8793A1] border-[#28313C] hover:border-[#38C8E8]/60 hover:text-[#F0F2F5]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Montar Equipe</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveViewTab('speed')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-mono uppercase tracking-wider transition-colors ${
            activeViewTab === 'speed'
              ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E] font-bold'
              : 'bg-[#11151B] text-[#8793A1] border-[#28313C] hover:border-[#38C8E8]/60 hover:text-[#F0F2F5]'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>Comparação de Velocidade</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveViewTab('synergy')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-mono uppercase tracking-wider transition-colors ${
            activeViewTab === 'synergy'
              ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E] font-bold'
              : 'bg-[#11151B] text-[#8793A1] border-[#28313C] hover:border-[#38C8E8]/60 hover:text-[#F0F2F5]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Cobertura & Sinergias</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveViewTab('damage')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-mono uppercase tracking-wider transition-colors ${
            activeViewTab === 'damage'
              ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E] font-bold'
              : 'bg-[#11151B] text-[#8793A1] border-[#28313C] hover:border-[#38C8E8]/60 hover:text-[#F0F2F5]'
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
                    onOpenDetail={(pokemonId) => setDetailModalPokemonId(pokemonId)}
                  />
                </div>
              ) : (
                <div className="relative rounded-sm bg-[#11151B] border border-[#28313C] p-8 text-center space-y-3 lg:h-full lg:flex lg:flex-col lg:justify-center">
                  <GlsCornerTicks />
                  <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#38C8E8]">
                    SLOT 0{selectedSlot + 1} / LIVRE
                  </p>
                  <p className="text-base font-display font-semibold text-[#F0F2F5]">
                    Aba #{selectedSlot + 1} está vazia
                  </p>
                  <p className="text-sm text-[#8793A1]">
                    Escolha um Pokémon permitido na lista abaixo para adicioná-lo diretamente nesta aba.
                  </p>
                </div>
              )}
            </div>
          </div>
      <div
        ref={catalogSectionRef}
        className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-5 min-h-[calc(100vh-5.5rem)]"
      >
        <div className="-mx-5 px-5 pt-4 pb-4 bg-[#11151B] border-b border-[#28313C] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-display font-bold text-[#F0F2F5]">
                Pokémon Permitidos na Regulação
              </h3>
              <p className="text-sm text-[#8793A1]">
                Barra única com tags para <strong className="text-[#F0F2F5]">nome, nº, tipos, habilidades, golpes e velocidade</strong>.
              </p>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-medium text-[#F0F2F5] self-start transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Limpar Filtros</span>
              </button>
            )}
          </div>

          <UnifiedPokemonFilterBar
            value={unifiedFilter}
            onChange={setUnifiedFilter}
            liveText={liveSearchText}
            onLiveTextChange={setLiveSearchText}
            allAbilities={allAbilities}
            allMoves={allMoves}
            enableAbilities
            enableMoves
            enableSpeedFilters
            enableStatusFilter={false}
            inputRef={catalogSearchRef}
            onClearAll={clearAllFilters}
            hasExternalFilters={sortBy !== 'default'}
            rightSlot={
              <PokemonStatSortSelect
                value={sortBy}
                onChange={setSortBy}
                defaultLabel="Pokédex (#)"
                includeBst
                className="w-full px-3 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              />
            }
            placeholder="Buscar tudo aqui: nome, nº, tipo (fogo), golpe (trick room), habilidade ou vel<=55..."
          />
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
          <div className="py-10 text-center border border-dashed border-[#28313C] rounded-sm space-y-2">
            <p className="text-sm font-medium text-[#F0F2F5]">
              Nenhum Pokémon permitido encontrado com esses filtros.
            </p>
            <p className="text-xs text-[#8793A1]">
              Tente remover algum golpe, ajustar a faixa de velocidade ou liberar mais espécies na aba Regulações.
            </p>
          </div>
        ) : (
          <div
            role="region"
            aria-label="Lista de Pokémon permitidos"
            className="showdown-catalog-results"
          >
            <div className="flex flex-wrap justify-center gap-4 py-2 px-1">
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
                    onOpenDetail={(pokemonId) => setDetailModalPokemonId(pokemonId)}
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
                  className="px-5 py-2.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] transition-colors"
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

      <PokemonDetailModal
        pokemonId={detailModalPokemonId}
        onClose={() => setDetailModalPokemonId(null)}
        initialVersionGroup={currentRegulation?.versionGroup}
      />
    </div>
  );
};
