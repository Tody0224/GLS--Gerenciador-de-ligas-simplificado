import React, { useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Calculator,
  Check,
  CloudRain,
  Copy,
  Flame,
  LoaderCircle,
  Search,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { CompetitiveTeam, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { BaseStats, MoveDetail, PokemonDetail, StatKey } from '../../../domain/models/pokemon';
import { NATURES, STAT_SHORT_LABELS } from '../../../domain/constants/natures';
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

interface DamageCalculatorViewProps {
  activeTeam: CompetitiveTeam;
  activeRegulation: Regulation | null;
}

interface MetaBenchmarkPreset {
  id: string;
  label: string;
  pokemonId: number;
  speciesName: string;
  nature: string;
  ability: string;
  heldItem: string | null;
  evs: BaseStats;
  sampleMoves: string[];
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

const META_BENCHMARKS: MetaBenchmarkPreset[] = [
  {
    id: 'incineroar-bulky',
    label: 'Incineroar (252 HP / 188+ Def)',
    pokemonId: 727,
    speciesName: 'Incineroar',
    nature: 'Impish',
    ability: 'intimidate',
    heldItem: 'sitrus-berry',
    evs: { hp: 252, attack: 0, defense: 188, specialAttack: 0, specialDefense: 68, speed: 0 },
    sampleMoves: ['flare-blitz', 'knock-off', 'fake-out', 'u-turn'],
  },
  {
    id: 'urshifu-rapid',
    label: 'Urshifu-Rapid-Strike (252+ Atk)',
    pokemonId: 892,
    speciesName: 'Urshifu-Rapid-Strike',
    nature: 'Adamant',
    ability: 'unseen-fist',
    heldItem: 'mystic-water',
    evs: { hp: 4, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
    sampleMoves: ['surging-strikes', 'close-combat', 'aqua-jet', 'u-turn'],
  },
  {
    id: 'flutter-mane',
    label: 'Flutter Mane (252 SpA / 252+ Spe)',
    pokemonId: 987,
    speciesName: 'Flutter Mane',
    nature: 'Timid',
    ability: 'protosynthesis',
    heldItem: 'booster-energy',
    evs: { hp: 4, attack: 0, defense: 0, specialAttack: 252, specialDefense: 0, speed: 252 },
    sampleMoves: ['moonblast', 'shadow-ball', 'dazzling-gleam', 'icy-wind'],
  },
  {
    id: 'rillaboom-av',
    label: 'Rillaboom (252 HP / 116+ Atk AV)',
    pokemonId: 812,
    speciesName: 'Rillaboom',
    nature: 'Adamant',
    ability: 'grassy-surge',
    heldItem: 'assault-vest',
    evs: { hp: 252, attack: 116, defense: 4, specialAttack: 0, specialDefense: 132, speed: 4 },
    sampleMoves: ['grassy-glide', 'wood-hammer', 'high-horsepower', 'fake-out'],
  },
  {
    id: 'amoonguss',
    label: 'Amoonguss (244 HP / 156+ Def)',
    pokemonId: 591,
    speciesName: 'Amoonguss',
    nature: 'Bold',
    ability: 'regenerator',
    heldItem: 'rocky-helmet',
    evs: { hp: 244, attack: 0, defense: 156, specialAttack: 0, specialDefense: 108, speed: 0 },
    sampleMoves: ['pollen-puff', 'clear-smog', 'foul-play', 'sludge-bomb'],
  },
  {
    id: 'gholdengo',
    label: 'Gholdengo (252+ SpA Specs)',
    pokemonId: 1000,
    speciesName: 'Gholdengo',
    nature: 'Modest',
    ability: 'good-as-gold',
    heldItem: 'choice-specs',
    evs: { hp: 4, attack: 0, defense: 0, specialAttack: 252, specialDefense: 0, speed: 252 },
    sampleMoves: ['make-it-rain', 'shadow-ball', 'thunderbolt', 'power-gem'],
  },
  {
    id: 'heatran',
    label: 'Heatran (252 HP / 252+ SpA)',
    pokemonId: 485,
    speciesName: 'Heatran',
    nature: 'Modest',
    ability: 'flash-fire',
    heldItem: 'leftovers',
    evs: { hp: 252, attack: 0, defense: 0, specialAttack: 252, specialDefense: 4, speed: 0 },
    sampleMoves: ['heat-wave', 'earth-power', 'flash-cannon', 'tera-blast'],
  },
  {
    id: 'dondozo',
    label: 'Dondozo (252 HP / 252+ Def)',
    pokemonId: 977,
    speciesName: 'Dondozo',
    nature: 'Impish',
    ability: 'unaware',
    heldItem: 'leftovers',
    evs: { hp: 252, attack: 4, defense: 252, specialAttack: 0, specialDefense: 0, speed: 0 },
    sampleMoves: ['wave-crash', 'order-up', 'body-press', 'earthquake'],
  },
];

const STAGE_OPTIONS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];

export const DamageCalculatorView: React.FC<DamageCalculatorViewProps> = ({
  activeTeam,
  activeRegulation,
}) => {
  const activeMembers = useMemo(
    () => activeTeam.members.filter((m): m is TeamMember => m !== null),
    [activeTeam.members]
  );

  const [direction, setDirection] = useState<'team-attacks' | 'team-defends'>('team-attacks');
  const [selectedTeamSlot, setSelectedTeamSlot] = useState<number>(
    activeMembers[0]?.slot ?? 0
  );

  // Estado editável do Pokémon da equipe
  const [teamStageAtk, setTeamStageAtk] = useState(0);
  const [teamStageDef, setTeamStageDef] = useState(0);
  const [teamStageSpA, setTeamStageSpA] = useState(0);
  const [teamStageSpD, setTeamStageSpD] = useState(0);
  const [teamStatus, setTeamStatus] = useState<NonVolatileStatus>('none');
  const [teamFullHp, setTeamFullHp] = useState(true);

  // Estado do oponente / alvo
  const [opponentPokemonId, setOpponentPokemonId] = useState<number>(META_BENCHMARKS[0].pokemonId);
  const [opponentNature, setOpponentNature] = useState<string>(META_BENCHMARKS[0].nature);
  const [opponentAbility, setOpponentAbility] = useState<string>(META_BENCHMARKS[0].ability);
  const [opponentItem, setOpponentItem] = useState<string>(META_BENCHMARKS[0].heldItem ?? '');
  const [opponentEvs, setOpponentEvs] = useState<BaseStats>(META_BENCHMARKS[0].evs);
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
  const [opponentMoves, setOpponentMoves] = useState<string[]>(META_BENCHMARKS[0].sampleMoves);
  const [opponentSearch, setOpponentSearch] = useState('');

  // Condições de campo
  const [field, setField] = useState<DamageFieldConditions>({
    isDoubles: (activeRegulation?.battleFormat ?? 'doubles') === 'doubles',
    isSpreadMove: false,
    isCriticalHit: false,
    weather: 'none',
    terrain: 'none',
    reflect: false,
    lightScreen: false,
    auroraVeil: false,
  });

  // Golpe avulso para teste rápido
  const [customMoveInput, setCustomMoveInput] = useState('');
  const [selectedCustomMove, setSelectedCustomMove] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const selectedMember = useMemo(
    () =>
      activeMembers.find((m) => m.slot === selectedTeamSlot) ?? activeMembers[0] ?? null,
    [activeMembers, selectedTeamSlot]
  );

  const { data: pokemonIndex = [] } = useQuery({
    queryKey: ['pokemon-index'],
    queryFn: fetchAllPokemonIndex,
    staleTime: 1000 * 60 * 60,
  });

  const { data: movesIndex = [] } = useQuery({
    queryKey: ['moves-index'],
    queryFn: fetchAllMovesIndex,
    staleTime: 1000 * 60 * 60,
  });

  const { data: teamPokemonDetail } = useQuery({
    queryKey: ['pokemon-detail', selectedMember?.pokemonId],
    queryFn: () => fetchPokemonDetail(selectedMember!.pokemonId),
    enabled: Boolean(selectedMember?.pokemonId),
    staleTime: 1000 * 60 * 30,
  });

  const { data: opponentPokemonDetail } = useQuery({
    queryKey: ['pokemon-detail', opponentPokemonId],
    queryFn: () => fetchPokemonDetail(opponentPokemonId),
    enabled: Boolean(opponentPokemonId),
    staleTime: 1000 * 60 * 30,
  });

  const filteredOpponentSuggestions = useMemo(() => {
    const q = opponentSearch.trim().toLowerCase();
    if (!q) return [];
    return pokemonIndex
      .filter((p) => p.name.includes(q) || String(p.id) === q)
      .slice(0, 8);
  }, [pokemonIndex, opponentSearch]);

  const filteredMoveSuggestions = useMemo(() => {
    const q = customMoveInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (!q) return [];
    return movesIndex.filter((m) => m.name.includes(q)).slice(0, 8);
  }, [movesIndex, customMoveInput]);

  const candidateMoveSlugs = useMemo(() => {
    const baseMoves =
      direction === 'team-attacks'
        ? (selectedMember?.moves.filter((m): m is string => Boolean(m)) ?? [])
        : opponentMoves;
    const list = [...baseMoves];
    if (selectedCustomMove && !list.includes(selectedCustomMove)) {
      list.push(selectedCustomMove);
    }
    return list;
  }, [direction, selectedMember, opponentMoves, selectedCustomMove]);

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

  const applyMetaBenchmark = (preset: MetaBenchmarkPreset) => {
    setOpponentPokemonId(preset.pokemonId);
    setOpponentNature(preset.nature);
    setOpponentAbility(preset.ability);
    setOpponentItem(preset.heldItem ?? '');
    setOpponentEvs({ ...preset.evs });
    setOpponentStages({
      attack: 0,
      defense: 0,
      specialAttack: 0,
      specialDefense: 0,
      speed: 0,
    });
    setOpponentStatus('none');
    setOpponentFullHp(true);
    setOpponentMoves(preset.sampleMoves);
    setOpponentSearch('');
  };

  const selectCustomOpponent = async (pokemonId: number) => {
    setOpponentPokemonId(pokemonId);
    setOpponentSearch('');
    const detail: PokemonDetail = await fetchPokemonDetail(pokemonId);
    setOpponentAbility(detail.abilities[0]?.name ?? '');
    const defaultMoves = detail.moves
      .slice(0, 4)
      .map((m) => m.moveName);
    if (defaultMoves.length > 0) {
      setOpponentMoves(defaultMoves);
    }
  };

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
      heldItem: opponentItem.trim() ? opponentItem.trim().toLowerCase().replace(/\s+/g, '-') : null,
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

  if (activeMembers.length === 0) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center space-y-2">
        <Calculator className="w-8 h-8 text-indigo-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Nenhum Pokémon na equipe</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Adicione pelo menos um Pokémon na aba <strong>Montar Equipe</strong> para simular cálculos de dano ofensivos e defensivos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho e seletor de direção */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base sm:text-lg font-bold text-white">
              Calculadora de Dano Competitivo
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Simule os 16 <em>damage rolls</em>, chances de KO e modificadores de campo usando os EVs reais da sua equipe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDirection('team-attacks')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              direction === 'team-attacks'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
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
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDirection('team-defends')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              direction === 'team-defends'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Minha Equipe Defende</span>
          </button>
        </div>
      </div>

      {/* Barra de condições de campo */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Condições de Campo & Batalha
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Formato
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, isDoubles: true }))}
                className={`py-1.5 px-2 rounded-lg font-semibold border ${
                  field.isDoubles
                    ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Doubles (VGC)
              </button>
              <button
                type="button"
                onClick={() =>
                  setField((f) => ({ ...f, isDoubles: false, isSpreadMove: false }))
                }
                className={`py-1.5 px-2 rounded-lg font-semibold border ${
                  !field.isDoubles
                    ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Singles
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
              <span>Clima</span>
            </label>
            <select
              value={field.weather}
              onChange={(e) =>
                setField((f) => ({ ...f, weather: e.target.value as BattleWeather }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            >
              <option value="none">Sem clima</option>
              <option value="sun">Sol (Harsh Sunlight)</option>
              <option value="rain">Chuva (Rain)</option>
              <option value="sand">Tempestade de Areia (Sand)</option>
              <option value="snow">Neve (Snow)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Terreno</span>
            </label>
            <select
              value={field.terrain}
              onChange={(e) =>
                setField((f) => ({ ...f, terrain: e.target.value as BattleTerrain }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            >
              <option value="none">Sem terreno</option>
              <option value="electric">Electric Terrain (1,3x Elétrico)</option>
              <option value="grassy">Grassy Terrain (1,3x Grama)</option>
              <option value="psychic">Psychic Terrain (1,3x Psíquico)</option>
              <option value="misty">Misty Terrain (0,5x Dragão)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Modificadores Táticos
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, isCriticalHit: !f.isCriticalHit }))}
                className={`px-2 py-1 rounded-md font-semibold border ${
                  field.isCriticalHit
                    ? 'bg-rose-950/80 border-rose-600 text-rose-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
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
                  className={`px-2 py-1 rounded-md font-semibold border ${
                    field.isSpreadMove
                      ? 'bg-amber-950/80 border-amber-600 text-amber-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Spread (0,75x)
                </button>
              )}
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, reflect: !f.reflect }))}
                className={`px-2 py-1 rounded-md font-semibold border ${
                  field.reflect
                    ? 'bg-sky-950/80 border-sky-600 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Reflect
              </button>
              <button
                type="button"
                onClick={() => setField((f) => ({ ...f, lightScreen: !f.lightScreen }))}
                className={`px-2 py-1 rounded-md font-semibold border ${
                  field.lightScreen
                    ? 'bg-sky-950/80 border-sky-600 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Light Screen
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Painéis lado a lado: Pokémon da Equipe vs Oponente */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card do Pokémon da Equipe */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                direction === 'team-attacks'
                  ? 'bg-indigo-950 text-indigo-300 border border-indigo-700/60'
                  : 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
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
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                    isSelected
                      ? 'bg-indigo-600/20 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <img
                    src={getOfficialSpriteUrl(m.pokemonId)}
                    alt={m.speciesName}
                    className="w-10 h-10 object-contain"
                  />
                  <span className="text-[10px] font-semibold truncate w-full text-center capitalize">
                    {m.speciesName}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMember && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={getOfficialSpriteUrl(selectedMember.pokemonId)}
                    alt={selectedMember.speciesName}
                    className="w-12 h-12 object-contain"
                  />
                  <div>
                    <div className="text-sm font-bold text-white capitalize">
                      {selectedMember.speciesName} (Nv. {selectedMember.level})
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {teamPokemonDetail?.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="text-right text-[11px] text-slate-400 space-y-0.5">
                  <div>
                    Nature: <strong className="text-slate-200">{selectedMember.nature}</strong>
                  </div>
                  <div>
                    Item:{' '}
                    <strong className="text-indigo-300 capitalize">
                      {selectedMember.heldItem?.replace(/-/g, ' ') || 'Nenhum'}
                    </strong>
                  </div>
                  <div>
                    Habilidade:{' '}
                    <strong className="text-slate-200 capitalize">
                      {selectedMember.ability.replace(/-/g, ' ') || '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Estágios e Status do membro */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Estágio ATQ</label>
                  <select
                    value={teamStageAtk}
                    onChange={(e) => setTeamStageAtk(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Estágio DEF</label>
                  <select
                    value={teamStageDef}
                    onChange={(e) => setTeamStageDef(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Estágio ATQ.ESP</label>
                  <select
                    value={teamStageSpA}
                    onChange={(e) => setTeamStageSpA(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Estágio DEF.ESP</label>
                  <select
                    value={teamStageSpD}
                    onChange={(e) => setTeamStageSpD(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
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
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="none">Sem status</option>
                    <option value="burn">Queimadura (Burn)</option>
                    <option value="paralysis">Paralisia</option>
                    <option value="poison">Envenenado</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamFullHp}
                    onChange={(e) => setTeamFullHp(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                  />
                  <span>PS Cheio (100% HP / Multiscale)</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Card do Oponente / Benchmark */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                direction === 'team-attacks'
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                  : 'bg-indigo-950 text-indigo-300 border border-indigo-700/60'
              }`}
            >
              {direction === 'team-attacks' ? 'Defensor • Alvo / Meta' : 'Atacante • Ameaça / Meta'}
            </span>

            <select
              aria-label="Selecionar benchmark competitivo"
              onChange={(e) => {
                const found = META_BENCHMARKS.find((b) => b.id === e.target.value);
                if (found) applyMetaBenchmark(found);
              }}
              defaultValue={META_BENCHMARKS[0].id}
              className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-indigo-300 font-semibold"
            >
              {META_BENCHMARKS.map((b) => (
                <option key={b.id} value={b.id}>
                  Preset: {b.label}
                </option>
              ))}
            </select>
          </div>

          {/* Busca livre de qualquer Pokémon */}
          <div className="relative">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 focus-within:border-indigo-500">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={opponentSearch}
                onChange={(e) => setOpponentSearch(e.target.value)}
                placeholder="Buscar outro oponente na Pokédex (ex: miraidon, pelipper)..."
                className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
              />
            </div>

            {filteredOpponentSuggestions.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 shadow-xl max-h-48 overflow-y-auto">
                {filteredOpponentSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void selectCustomOpponent(item.id)}
                    className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-800 text-left text-xs text-slate-200"
                  >
                    <img
                      src={getOfficialSpriteUrl(item.id)}
                      alt={item.name}
                      className="w-6 h-6 object-contain"
                    />
                    <span className="capitalize font-medium">{item.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {opponentPokemonDetail && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={getOfficialSpriteUrl(opponentPokemonDetail.id)}
                    alt={opponentPokemonDetail.name}
                    className="w-12 h-12 object-contain"
                  />
                  <div>
                    <div className="text-sm font-bold text-white capitalize">
                      {opponentPokemonDetail.name} (Nv. {selectedMember?.level ?? 50})
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {opponentPokemonDetail.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Atalhos rápidos de spread para o oponente */}
                <div className="flex flex-wrap gap-1 justify-end text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Adamant');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, attack: 252, speed: 252 });
                    }}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    252+ Atk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Modest');
                      setOpponentEvs({ ...ZERO_EVS, hp: 4, specialAttack: 252, speed: 252 });
                    }}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    252+ SpA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Impish');
                      setOpponentEvs({ ...ZERO_EVS, hp: 252, defense: 252, specialDefense: 4 });
                    }}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    252+ Def
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpponentNature('Careful');
                      setOpponentEvs({ ...ZERO_EVS, hp: 252, defense: 4, specialDefense: 252 });
                    }}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    252+ SpD
                  </button>
                </div>
              </div>

              {/* Nature, Habilidade e Item do Oponente */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Nature</label>
                  <select
                    value={opponentNature}
                    onChange={(e) => setOpponentNature(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    {NATURES.map((n) => (
                      <option key={n.name} value={n.name}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Habilidade</label>
                  <select
                    value={opponentAbility}
                    onChange={(e) => setOpponentAbility(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white capitalize"
                  >
                    {opponentPokemonDetail.abilities.map((ab) => (
                      <option key={ab.name} value={ab.name}>
                        {ab.name.replace(/-/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Item</label>
                  <input
                    type="text"
                    value={opponentItem}
                    onChange={(e) => setOpponentItem(e.target.value)}
                    placeholder="ex: assault-vest, life-orb"
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
              </div>

              {/* EVs e Estágios do Oponente */}
              <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                {(['hp', 'attack', 'defense', 'specialAttack', 'specialDefense'] as StatKey[]).map(
                  (key) => (
                    <div key={key} className="bg-slate-900/90 p-1.5 rounded border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400">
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
                        className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white text-xs"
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
                          className="w-full mt-1 bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[10px] text-slate-300"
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <select
                  value={opponentStatus}
                  onChange={(e) => setOpponentStatus(e.target.value as NonVolatileStatus)}
                  className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                >
                  <option value="none">Sem status</option>
                  <option value="burn">Queimadura (Burn)</option>
                  <option value="paralysis">Paralisia</option>
                  <option value="poison">Envenenado</option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opponentFullHp}
                    onChange={(e) => setOpponentFullHp(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                  />
                  <span>PS Cheio (100% HP)</span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Resultados dos golpes e teste de golpe extra */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              {direction === 'team-attacks'
                ? `Golpes de ${selectedMember?.speciesName ?? 'Atacante'} vs. ${opponentPokemonDetail?.name ?? 'Alvo'}`
                : `Golpes de ${opponentPokemonDetail?.name ?? 'Ameaça'} vs. ${selectedMember?.speciesName ?? 'Defensor'}`}
            </h3>
            <p className="text-xs text-slate-400">
              Inclui os 4 golpes equipados e qualquer golpe adicional pesquisado abaixo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {selectedCustomMove && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-950/70 border border-indigo-700/60 text-[11px] font-semibold text-indigo-200 capitalize">
                <span>Extra: {selectedCustomMove.replace(/-/g, ' ')}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCustomMove(null)}
                  title="Remover golpe extra"
                  className="text-indigo-300 hover:text-white"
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
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              {filteredMoveSuggestions.length > 0 && (
                <div className="absolute right-0 z-20 mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 shadow-xl max-h-44 overflow-y-auto">
                  {filteredMoveSuggestions.map((mv) => (
                    <button
                      key={mv.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomMove(mv.name);
                        setCustomMoveInput('');
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 capitalize"
                    >
                      {mv.name.replace(/-/g, ' ')}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {moveQueries.some((q) => q.isLoading) ? (
          <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
            <LoaderCircle className="w-4 h-4 animate-spin text-indigo-400" />
            <span>Carregando dados dos golpes...</span>
          </div>
        ) : calculatedResults.length === 0 ? (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs text-slate-400">
            Nenhum golpe equipado neste Pokémon. Adicione golpes no editor ou use o campo acima para simular.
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
                  className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white capitalize">
                        {res.moveName.replace(/-/g, ' ')}
                      </span>
                      <TypeBadge type={res.moveType} size="sm" />
                      {res.typeEffectiveness !== 1 && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            res.typeEffectiveness === 0
                              ? 'bg-slate-800 text-slate-400'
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
                        window.setTimeout(() => setCopiedIndex(null), 1800);
                      }}
                      title="Copiar linha de resultado no formato Showdown"
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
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
                      <span className="font-mono font-bold text-slate-100">
                        {res.minDamage} – {res.maxDamage} / {res.defenderMaxHp} PS ({res.minPercent}% –{' '}
                        {res.maxPercent}%)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isGuaranteedOhko
                            ? 'bg-rose-950 text-rose-300 border border-rose-700/70'
                            : isDangerous
                            ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                            : 'bg-slate-900 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {res.koVerdict}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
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
                  <div className="text-[11px] text-slate-400 font-mono bg-slate-900/70 px-2.5 py-1.5 rounded-lg overflow-x-auto">
                    Rolls: ({res.rolls.join(', ')})
                  </div>

                  {res.appliedModifiers.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {res.appliedModifiers.map((mod, mIdx) => (
                        <span
                          key={mIdx}
                          className="px-2 py-0.5 rounded bg-indigo-950/50 border border-indigo-800/50 text-[10px] text-indigo-200"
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
