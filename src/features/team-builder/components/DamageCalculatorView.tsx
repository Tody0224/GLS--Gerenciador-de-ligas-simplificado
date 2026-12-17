import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  Calculator,
  Check,
  ChevronDown,
  CloudRain,
  Copy,
  Flame,
  Layers,
  LoaderCircle,
  Radar,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Upload,
  X,
} from 'lucide-react';
import { CompetitiveTeam, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { BaseStats, MoveDetail, PokemonDetail, StatKey } from '../../../domain/models/pokemon';
import { STAT_SHORT_LABELS } from '../../../domain/constants/natures';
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
  DamageCalculationResult,
  DamageCombatantInput,
  DamageFieldConditions,
  NonVolatileStatus,
} from '../../../domain/calculators/damageCalculator';
import {
  formatPokeApiSlugToShowdown,
  parsePokePasteText,
  resolvePokePasteToTeamMembers,
} from '../../../domain/serializers/pokepasteSerializer';
import {
  fetchAllAbilitiesIndex,
  fetchAllMovesIndex,
  fetchAllPokemonIndex,
  fetchHoldableItemsIndex,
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
import { useTeamsStore } from '../../../store/useTeamsStore';

interface DamageCalculatorViewProps {
  activeTeam: CompetitiveTeam;
  regulations: Regulation[];
  activeRegulation: Regulation | null;
}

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
  const [selectedTeamSlot, setSelectedTeamSlot] = useState<number>(
    activeMembers[0]?.slot ?? 0
  );

  // Oponente da regulation selecionado
  const [opponentPokemonId, setOpponentPokemonId] = useState<number | null>(null);
  const [isOpponentDropdownOpen, setIsOpponentDropdownOpen] = useState(false);
  const opponentDropdownRef = useRef<HTMLDivElement | null>(null);
  const opponentSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Modal de importação PokéPaste (para lado 'team' ou 'opponent')
  const [importSide, setImportSide] = useState<'team' | 'opponent' | null>(null);
  const [importText, setImportText] = useState('');
  const [isImporting, setIsImporting] = useState(false);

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

  // Estado editável do Pokémon 1 (Equipe)
  const [teamStageAtk, setTeamStageAtk] = useState(0);
  const [teamStageDef, setTeamStageDef] = useState(0);
  const [teamStageSpA, setTeamStageSpA] = useState(0);
  const [teamStageSpD, setTeamStageSpD] = useState(0);
  const [teamStatus, setTeamStatus] = useState<NonVolatileStatus>('none');
  const [teamFullHp, setTeamFullHp] = useState(true);

  // Estado editável do Pokémon 2 (Oponente)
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

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const pushToast = useToastStore((s) => s.pushToast);
  const setTeamSlotMember = useTeamsStore((s) => s.setTeamSlotMember);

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

  const { data: abilitiesIndex = [] } = useQuery({
    queryKey: ['abilities-index'],
    queryFn: fetchAllAbilitiesIndex,
    staleTime: 1000 * 60 * 60,
  });

  const { data: itemsIndex = [] } = useQuery({
    queryKey: ['holdable-items-index'],
    queryFn: fetchHoldableItemsIndex,
    staleTime: 1000 * 60 * 60,
  });

  const allowedRegulationPokemon = useMemo(() => {
    return pokemonIndex.filter((p) => isPokemonAllowedInRegulation(p.id, currentRegulation, p.name));
  }, [pokemonIndex, currentRegulation]);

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

  const { statsById: opponentStats } = usePokemonBaseStats(
    matchingDropdownPokemon,
    isOpponentDropdownOpen && opponentSort !== 'default'
  );
  const filteredDropdownPokemon = useMemo(() => (
    opponentStats
      ? sortPokemonByStats(matchingDropdownPokemon, (pokemon) => pokemon.id, opponentStats, opponentSort)
      : matchingDropdownPokemon
  ).slice(0, 60), [matchingDropdownPokemon, opponentStats, opponentSort]);

  // Combate combatants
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

  const teamMoveSlugs = useMemo(
    () => selectedMember?.moves.filter((m): m is string => Boolean(m)) ?? [],
    [selectedMember]
  );
  const opponentMoveSlugs = useMemo(
    () => opponentMoves.filter((m): m is string => Boolean(m)),
    [opponentMoves]
  );

  const teamMoveQueries = useQueries({
    queries: teamMoveSlugs.map((slug) => ({
      queryKey: ['move-detail', slug],
      queryFn: () => fetchMoveDetail(slug),
      staleTime: 1000 * 60 * 30,
    })),
  });

  const opponentMoveQueries = useQueries({
    queries: opponentMoveSlugs.map((slug) => ({
      queryKey: ['move-detail', slug],
      queryFn: () => fetchMoveDetail(slug),
      staleTime: 1000 * 60 * 30,
    })),
  });

  const teamMoveDetails = useMemo(
    () => teamMoveQueries.map((q) => q.data).filter((m): m is MoveDetail => Boolean(m)),
    [teamMoveQueries]
  );

  const opponentMoveDetails = useMemo(
    () => opponentMoveQueries.map((q) => q.data).filter((m): m is MoveDetail => Boolean(m)),
    [opponentMoveQueries]
  );

  const damageTeamAttacks = useMemo(() => {
    if (!teamCombatant || !opponentCombatant) return [];
    return teamMoveDetails.map((mv) =>
      calculateBattleDamage({
        attacker: teamCombatant,
        defender: opponentCombatant,
        move: mv,
        field,
      })
    );
  }, [teamCombatant, opponentCombatant, teamMoveDetails, field]);

  const damageOpponentAttacks = useMemo(() => {
    if (!teamCombatant || !opponentCombatant) return [];
    return opponentMoveDetails.map((mv) =>
      calculateBattleDamage({
        attacker: opponentCombatant,
        defender: teamCombatant,
        move: mv,
        field,
      })
    );
  }, [teamCombatant, opponentCombatant, opponentMoveDetails, field]);

  // Função para executar a importação do PokéPaste em qualquer um dos lados
  const handleExecuteImport = async () => {
    if (!importText.trim() || !importSide) return;
    setIsImporting(true);
    try {
      const parsed = parsePokePasteText(importText);
      const res = await resolvePokePasteToTeamMembers({
        parsed,
        catalog: { pokemonIndex, abilitiesIndex, movesIndex, itemsIndex },
        fetchPokemonDetailFn: fetchPokemonDetail,
        generation: currentRegulation?.generation ?? 9,
      });

      if (res.members.length === 0) {
        pushToast({
          variant: 'error',
          title: 'Erro na importação',
          description: 'Nenhum Pokémon válido encontrado no texto.',
        });
        return;
      }

      const imported = res.members[0];

      if (importSide === 'team') {
        setTeamSlotMember(activeTeam.id, selectedTeamSlot - 1, imported);
        pushToast({
          variant: 'success',
          title: 'Pokémon 1 importado',
          description: `${formatPokeApiSlugToShowdown(imported.speciesName)} importado com sucesso na sua equipe.`,
        });
      } else {
        setOpponentPokemonId(imported.pokemonId);
        setOpponentNature(imported.nature);
        setOpponentAbility(imported.ability);
        setOpponentItem(imported.heldItem ?? '');
        setOpponentEvs(imported.evs);
        setOpponentMoves(imported.moves);
        pushToast({
          variant: 'success',
          title: 'Pokémon 2 importado',
          description: `${formatPokeApiSlugToShowdown(imported.speciesName)} importado com sucesso no oponente.`,
        });
      }

      setImportSide(null);
      setImportText('');
    } catch (err) {
      console.error(err);
      pushToast({
        variant: 'error',
        title: 'Falha na importação',
        description: 'Não foi possível processar o texto do PokéPaste.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  if (activeMembers.length === 0) {
    return (
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-8 text-center space-y-2">
        <Calculator className="w-8 h-8 text-[#38C8E8] mx-auto" />
        <h3 className="text-base font-bold text-[#F0F2F5]">Nenhum Pokémon na equipe</h3>
        <p className="text-xs text-[#8793A1] max-w-md mx-auto">
          Adicione pelo menos um Pokémon na aba <strong className="text-[#F0F2F5]">Montar Equipe</strong> para simular cálculos de dano.
        </p>
      </div>
    );
  }

  const selectedOpponentListItem = allowedRegulationPokemon.find(
    (p) => p.id === opponentPokemonId
  );

  return (
    <div className="space-y-4">
      {/* Cabeçalho compactado */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calculator className="w-5 h-5 text-[#38C8E8]" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#F0F2F5]">
              Calculadora de Dano (Showdown Style)
            </h2>
            <p className="text-[11px] text-[#8793A1]">
              Simulação bidirecional com importação PokéPaste em ambos os lados.
            </p>
          </div>
        </div>

        {regulations.length > 0 && (
          <select
            aria-label="Selecionar regulation"
            value={currentRegulation?.id ?? ''}
            onChange={(e) => setSelectedRegulationId(e.target.value)}
            className="px-3 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
          >
            {regulations.map((reg) => (
              <option key={reg.id} value={reg.id}>
                {reg.name} ({allowedRegulationPokemon.length} Pokémon)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Condições de Campo Compactas */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3 space-y-2">
        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8793A1]">
          Condições de Campo
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div>
            <select
              value={field.isDoubles ? 'doubles' : 'singles'}
              onChange={(e) =>
                setField((f) => ({
                  ...f,
                  isDoubles: e.target.value === 'doubles',
                  isSpreadMove: e.target.value === 'doubles' ? f.isSpreadMove : false,
                }))
              }
              className="w-full px-2 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#F0F2F5]"
            >
              <option value="doubles">Doubles (VGC)</option>
              <option value="singles">Singles</option>
            </select>
          </div>

          <div>
            <select
              value={field.weather}
              onChange={(e) =>
                setField((f) => ({ ...f, weather: e.target.value as BattleWeather }))
              }
              className="w-full px-2 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#F0F2F5]"
            >
              <option value="none">Sem Clima</option>
              <option value="sun">Sol (Sun)</option>
              <option value="rain">Chuva (Rain)</option>
              <option value="sand">Areia (Sand)</option>
              <option value="snow">Neve (Snow)</option>
            </select>
          </div>

          <div>
            <select
              value={field.terrain}
              onChange={(e) =>
                setField((f) => ({ ...f, terrain: e.target.value as BattleTerrain }))
              }
              className="w-full px-2 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#F0F2F5]"
            >
              <option value="none">Sem Terreno</option>
              <option value="electric">Electric Terrain</option>
              <option value="grassy">Grassy Terrain</option>
              <option value="psychic">Psychic Terrain</option>
              <option value="misty">Misty Terrain</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1 items-center justify-end">
            <button
              type="button"
              onClick={() => setField((f) => ({ ...f, isCriticalHit: !f.isCriticalHit }))}
              className={`px-2 py-1 rounded-sm font-mono text-[11px] border ${
                field.isCriticalHit
                  ? 'bg-rose-950 border-rose-600 text-rose-200'
                  : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
              }`}
            >
              Crítico
            </button>
            <button
              type="button"
              onClick={() => setField((f) => ({ ...f, reflect: !f.reflect }))}
              className={`px-2 py-1 rounded-sm font-mono text-[11px] border ${
                field.reflect
                  ? 'bg-[#38C8E8]/20 border-[#38C8E8] text-[#38C8E8]'
                  : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
              }`}
            >
              Reflect
            </button>
            <button
              type="button"
              onClick={() => setField((f) => ({ ...f, lightScreen: !f.lightScreen }))}
              className={`px-2 py-1 rounded-sm font-mono text-[11px] border ${
                field.lightScreen
                  ? 'bg-[#38C8E8]/20 border-[#38C8E8] text-[#38C8E8]'
                  : 'bg-[#080A0E] border-[#28313C] text-[#8793A1]'
              }`}
            >
              Screen
            </button>
          </div>
        </div>
      </div>

      {/* Lado a Lado: Pokémon 1 (Sua Equipe) & Pokémon 2 (Regulation) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pokémon 1 */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider bg-[#38C8E8]/15 text-[#38C8E8] border border-[#38C8E8]/40">
              Pokémon 1 • Sua Equipe
            </span>
            <button
              type="button"
              onClick={() => {
                setImportSide('team');
                setImportText('');
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] text-[10px] font-mono text-[#38C8E8]"
            >
              <Upload className="w-3 h-3" />
              <span>Importar Paste</span>
            </button>
          </div>

          {/* Seletor de membros */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {activeMembers.map((m) => {
              const isSelected = selectedMember?.slot === m.slot;
              return (
                <button
                  key={m.slot}
                  type="button"
                  onClick={() => setSelectedTeamSlot(m.slot)}
                  className={`p-1.5 rounded-sm border flex flex-col items-center gap-1 transition-all ${
                    isSelected
                      ? 'bg-[#38C8E8]/20 border-[#38C8E8] text-[#F0F2F5]'
                      : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#8793A1]'
                  }`}
                >
                  <img
                    src={getOfficialSpriteUrl(m.pokemonId)}
                    alt=""
                    className="w-8 h-8 object-contain"
                  />
                  <span className="text-[9px] font-semibold truncate w-full text-center capitalize">
                    {formatPokeApiSlugToShowdown(m.speciesName)}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMember && teamPokemonDetail && (
            <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src={getOfficialSpriteUrl(selectedMember.pokemonId)}
                    alt=""
                    className="w-10 h-10 object-contain"
                  />
                  <div>
                    <div className="font-bold text-[#F0F2F5] capitalize">
                      {formatPokeApiSlugToShowdown(selectedMember.speciesName)} (Nv. {selectedMember.level})
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {teamPokemonDetail.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="text-right text-[11px] font-mono text-[#8793A1]">
                  <div>Nature: <strong className="text-[#F0F2F5]">{selectedMember.nature}</strong></div>
                  <div>Item: <strong className="text-[#38C8E8] capitalize">{selectedMember.heldItem?.replace(/-/g, ' ') || 'Nenhum'}</strong></div>
                  <div>Ability: <strong className="text-[#F0F2F5] capitalize">{selectedMember.ability.replace(/-/g, ' ')}</strong></div>
                </div>
              </div>

              {/* Estágios Atq/Def/SpA/SpD */}
              <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[#28313C]">
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">Atq Stage</label>
                  <select
                    value={teamStageAtk}
                    onChange={(e) => setTeamStageAtk(Number(e.target.value))}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">Def Stage</label>
                  <select
                    value={teamStageDef}
                    onChange={(e) => setTeamStageDef(Number(e.target.value))}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">SpA Stage</label>
                  <select
                    value={teamStageSpA}
                    onChange={(e) => setTeamStageSpA(Number(e.target.value))}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">SpD Stage</label>
                  <select
                    value={teamStageSpD}
                    onChange={(e) => setTeamStageSpD(Number(e.target.value))}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5] font-mono"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s > 0 ? `+${s}` : s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <select
                  value={teamStatus}
                  onChange={(e) => setTeamStatus(e.target.value as NonVolatileStatus)}
                  className="bg-[#11151B] border border-[#28313C] rounded px-2 py-0.5 text-xs text-[#F0F2F5]"
                >
                  <option value="none">Sem status</option>
                  <option value="burn">Queimadura (Burn)</option>
                  <option value="paralysis">Paralisia</option>
                  <option value="poison">Envenenado</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs text-[#F0F2F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamFullHp}
                    onChange={(e) => setTeamFullHp(e.target.checked)}
                    className="accent-[#38C8E8]"
                  />
                  <span>100% HP</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Pokémon 2 (Regulation Oponente) */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-950 text-amber-300 border border-amber-700/60">
              Pokémon 2 • Regulation ({allowedRegulationPokemon.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setImportSide('opponent');
                setImportText('');
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] text-[10px] font-mono text-amber-300"
            >
              <Upload className="w-3 h-3" />
              <span>Importar Paste</span>
            </button>
          </div>

          {/* Seletor visual do oponente */}
          <div ref={opponentDropdownRef} className="relative">
            <button
              type="button"
              disabled={isLoadingPokemonIndex || allowedRegulationPokemon.length === 0}
              onClick={() => setIsOpponentDropdownOpen((prev) => !prev)}
              className="w-full px-3 py-2 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-50 text-xs"
            >
              {selectedOpponentListItem ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getOfficialSpriteUrl(selectedOpponentListItem.id)}
                    alt=""
                    className="w-7 h-7 object-contain shrink-0"
                  />
                  <span className="font-bold text-[#F0F2F5] truncate capitalize">
                    {formatPokeApiSlugToShowdown(selectedOpponentListItem.name)}
                  </span>
                </div>
              ) : (
                <span className="text-[#8793A1]">Selecionar Pokémon da regulation...</span>
              )}
              <ChevronDown className="w-4 h-4 text-[#8793A1]" />
            </button>

            {isOpponentDropdownOpen && (
              <div className="absolute z-30 mt-1 w-full rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden">
                <div className="p-2 border-b border-[#28313C] bg-[#080A0E]">
                  <div className="flex items-center gap-2 px-2.5 py-1 rounded-sm bg-[#11151B] border border-[#28313C]">
                    <Search className="w-3.5 h-3.5 text-[#38C8E8]" />
                    <input
                      ref={opponentSearchInputRef}
                      type="text"
                      value={opponentSearch}
                      onChange={(e) => setOpponentSearch(e.target.value)}
                      placeholder="Buscar Pokémon..."
                      className="w-full bg-transparent text-xs text-[#F0F2F5] focus:outline-none"
                    />
                  </div>
                  <div className="mt-1.5">
                    <PokemonStatSortSelect value={opponentSort} onChange={setOpponentSort} />
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-[#28313C]/60">
                  {filteredDropdownPokemon.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOpponentPokemonId(item.id);
                        setOpponentSearch('');
                        setIsOpponentDropdownOpen(false);
                      }}
                      className="w-full px-3 py-1.5 flex items-center justify-between text-left text-xs text-[#F0F2F5] hover:bg-[#1A2029] capitalize"
                    >
                      <div className="flex items-center gap-2">
                        <img src={getOfficialSpriteUrl(item.id)} alt="" className="w-6 h-6 object-contain" />
                        <span>{formatPokeApiSlugToShowdown(item.name)}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[#8793A1]">#{item.id}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {opponentPokemonDetail && (
            <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src={getOfficialSpriteUrl(opponentPokemonDetail.id)}
                    alt=""
                    className="w-10 h-10 object-contain"
                  />
                  <div>
                    <div className="font-bold text-[#F0F2F5] capitalize">
                      {formatPokeApiSlugToShowdown(opponentPokemonDetail.name)} (Nv. {selectedMember?.level ?? 50})
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {opponentPokemonDetail.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Atalhos rápidos de EV */}
                <div className="flex gap-1 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Adamant');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, attack: 252, speed: 252 });
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#11151B] border border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]"
                  >
                    252 Atk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Modest');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, specialAttack: 252, speed: 252 });
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#11151B] border border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]"
                  >
                    252 SpA
                  </button>
                </div>
              </div>

              {/* Nature, Ability, Item */}
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">Nature</label>
                  <NatureSelect
                    value={opponentNature}
                    onChange={setOpponentNature}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5]"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">Ability</label>
                  <select
                    value={opponentAbility}
                    onChange={(e) => setOpponentAbility(e.target.value)}
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1 py-0.5 text-xs text-[#F0F2F5] capitalize"
                  >
                    {opponentPokemonDetail.abilities.map((ab) => (
                      <option key={ab.name} value={ab.name}>{ab.name.replace(/-/g, ' ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-mono text-[#8793A1]">Item (ex: life-orb)</label>
                  <input
                    type="text"
                    list="gls-competitive-items-list-2"
                    value={opponentItem}
                    onChange={(e) => setOpponentItem(e.target.value)}
                    placeholder="life-orb..."
                    className="w-full bg-[#11151B] border border-[#28313C] rounded px-1.5 py-0.5 text-xs text-[#F0F2F5]"
                  />
                  <datalist id="gls-competitive-items-list-2">
                    {Array.from(COMPETITIVE_ITEM_SLUGS).sort().map((slug) => (
                      <option key={slug} value={slug} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Golpes do Oponente */}
              <div className="pt-2 border-t border-[#28313C] space-y-1">
                <div className="text-[9px] font-mono uppercase text-[#8793A1]">Golpes do Oponente</div>
                <div className="grid grid-cols-2 gap-1">
                  {[0, 1, 2, 3].map((idx) => (
                    <select
                      key={idx}
                      value={opponentMoves[idx] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        setOpponentMoves((prev) => {
                          const next = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      className="bg-[#11151B] border border-[#28313C] rounded px-1.5 py-0.5 text-xs text-[#F0F2F5] capitalize"
                    >
                      <option value="">— Vazio —</option>
                      {opponentLearnableMoves.map((mv) => (
                        <option key={mv} value={mv}>{mv.replace(/-/g, ' ')}</option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Resultados de Dano Bidirecional (Ambos os Lados) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Lado 1: Pokémon 1 ataca Pokémon 2 */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-[#38C8E8]" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#F0F2F5]">
              {selectedMember ? formatPokeApiSlugToShowdown(selectedMember.speciesName) : 'Pokémon 1'} ataca{' '}
              {opponentPokemonDetail ? formatPokeApiSlugToShowdown(opponentPokemonDetail.name) : 'Pokémon 2'}
            </h3>
          </div>

          {damageTeamAttacks.length === 0 ? (
            <p className="text-xs text-[#8793A1] py-4 text-center">Nenhum golpe equipado no Pokémon 1.</p>
          ) : (
            <div className="space-y-2.5">
              {damageTeamAttacks.map((res, idx) => {
                const remainingHp = Math.max(0, 100 - res.minPercent);
                const cardKey = `team-atk-${idx}`;

                return (
                  <div key={cardKey} className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-[#F0F2F5] capitalize">
                          {res.moveName.replace(/-/g, ' ')}
                        </span>
                        <TypeBadge type={res.moveType} size="sm" />
                        {res.typeEffectiveness !== 1 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#11151B] text-[#38C8E8]">
                            {res.typeEffectiveness}x
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(res.summaryText);
                          setCopiedKey(cardKey);
                          pushToast({
                            variant: 'success',
                            title: 'Copiado',
                            description: 'Resumo Showdown copiado.',
                          });
                          window.setTimeout(() => setCopiedKey(null), 1500);
                        }}
                        className="p-1 rounded bg-[#11151B] border border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]"
                      >
                        {copiedKey === cardKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="font-bold text-[#F0F2F5]">
                          {res.minPercent}% – {res.maxPercent}% ({res.koVerdict})
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-[#11151B] overflow-hidden border border-[#28313C]">
                        <div
                          className={`h-full ${remainingHp <= 20 ? 'bg-rose-500' : remainingHp <= 50 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                          style={{ width: `${remainingHp}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-[#8793A1] bg-[#11151B] p-1.5 rounded overflow-x-auto">
                      Rolls: ({res.rolls.join(', ')})
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Lado 2: Pokémon 2 ataca Pokémon 1 */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#F0F2F5]">
              {opponentPokemonDetail ? formatPokeApiSlugToShowdown(opponentPokemonDetail.name) : 'Pokémon 2'} ataca{' '}
              {selectedMember ? formatPokeApiSlugToShowdown(selectedMember.speciesName) : 'Pokémon 1'}
            </h3>
          </div>

          {damageOpponentAttacks.length === 0 ? (
            <p className="text-xs text-[#8793A1] py-4 text-center">Nenhum golpe selecionado no Pokémon 2.</p>
          ) : (
            <div className="space-y-2.5">
              {damageOpponentAttacks.map((res, idx) => {
                const remainingHp = Math.max(0, 100 - res.minPercent);
                const cardKey = `opp-atk-${idx}`;

                return (
                  <div key={cardKey} className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-[#F0F2F5] capitalize">
                          {res.moveName.replace(/-/g, ' ')}
                        </span>
                        <TypeBadge type={res.moveType} size="sm" />
                        {res.typeEffectiveness !== 1 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#11151B] text-emerald-400">
                            {res.typeEffectiveness}x
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(res.summaryText);
                          setCopiedKey(cardKey);
                          pushToast({
                            variant: 'success',
                            title: 'Copiado',
                            description: 'Resumo Showdown copiado.',
                          });
                          window.setTimeout(() => setCopiedKey(null), 1500);
                        }}
                        className="p-1 rounded bg-[#11151B] border border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]"
                      >
                        {copiedKey === cardKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="font-bold text-[#F0F2F5]">
                          {res.minPercent}% – {res.maxPercent}% ({res.koVerdict})
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-[#11151B] overflow-hidden border border-[#28313C]">
                        <div
                          className={`h-full ${remainingHp <= 20 ? 'bg-rose-500' : remainingHp <= 50 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                          style={{ width: `${remainingHp}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-[#8793A1] bg-[#11151B] p-1.5 rounded overflow-x-auto">
                      Rolls: ({res.rolls.join(', ')})
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Importação de PokéPaste (para o lado selecionado) */}
      {importSide && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setImportSide(null)}
        >
          <div
            className="w-full max-w-lg rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F0F2F5]">
                Importar PokéPaste para {importSide === 'team' ? 'Pokémon 1 (Sua Equipe)' : 'Pokémon 2 (Oponente)'}
              </h3>
              <button
                type="button"
                onClick={() => setImportSide(null)}
                className="text-[#8793A1] hover:text-[#F0F2F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#8793A1]">
              Cole o set no formato Showdown (ex: <code>Pikachu @ Light Ball ...</code>).
            </p>

            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`Flutter Mane @ Choice Specs\nAbility: Protosynthesis\nEVs: 252 SpA / 4 SpD / 252 Spe\nTimid Nature\n- Moonblast\n- Shadow Ball\n- Thunderbolt\n- Psyshock`}
              className="w-full rounded-sm bg-[#080A0E] border border-[#28313C] p-3 text-xs font-mono text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImportSide(null)}
                className="px-3 py-1.5 rounded-sm border border-[#28313C] text-xs text-[#8793A1] hover:text-[#F0F2F5]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isImporting || !importText.trim()}
                onClick={() => void handleExecuteImport()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5bd4ef] disabled:opacity-40 text-xs font-semibold text-[#080A0E]"
              >
                {isImporting ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Importar Set</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
