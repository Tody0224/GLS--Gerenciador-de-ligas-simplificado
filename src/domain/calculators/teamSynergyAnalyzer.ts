import { POKEMON_TYPES, PokemonType, getPokemonTypeLabel } from '../constants/types';
import { MoveDetail, PokemonDetail } from '../models/pokemon';
import { Regulation } from '../models/regulation';
import { TeamMember } from '../models/team';
import { formatPokeApiSlugToShowdown } from '../serializers/pokepasteSerializer';

const DEFENDING_CHART: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  normal: { fighting: 2, ghost: 0 },
  fire: {
    fire: 0.5,
    water: 2,
    grass: 0.5,
    ice: 0.5,
    ground: 2,
    bug: 0.5,
    rock: 2,
    steel: 0.5,
    fairy: 0.5,
  },
  water: { fire: 0.5, water: 0.5, electric: 2, grass: 2, ice: 0.5, steel: 0.5 },
  electric: { electric: 0.5, ground: 2, flying: 0.5, steel: 0.5 },
  grass: {
    fire: 2,
    water: 0.5,
    electric: 0.5,
    grass: 0.5,
    ice: 2,
    poison: 2,
    ground: 0.5,
    flying: 2,
    bug: 2,
  },
  ice: { fire: 2, ice: 0.5, fighting: 2, rock: 2, steel: 2 },
  fighting: { flying: 2, psychic: 2, bug: 0.5, rock: 0.5, dark: 0.5, fairy: 2 },
  poison: { grass: 0.5, fighting: 0.5, poison: 0.5, ground: 2, psychic: 2, bug: 0.5, fairy: 0.5 },
  ground: { water: 2, electric: 0, grass: 2, ice: 2, poison: 0.5, rock: 0.5 },
  flying: { electric: 2, grass: 0.5, ice: 2, fighting: 0.5, ground: 0, bug: 0.5, rock: 2 },
  psychic: { fighting: 0.5, psychic: 0.5, bug: 2, ghost: 2, dark: 2 },
  bug: { fire: 2, grass: 0.5, fighting: 0.5, ground: 0.5, flying: 2, rock: 2 },
  rock: {
    normal: 0.5,
    fire: 0.5,
    water: 2,
    grass: 2,
    fighting: 2,
    poison: 0.5,
    ground: 2,
    flying: 0.5,
    steel: 2,
  },
  ghost: { normal: 0, fighting: 0, poison: 0.5, bug: 0.5, ghost: 2, dark: 2 },
  dragon: { fire: 0.5, water: 0.5, electric: 0.5, grass: 0.5, ice: 2, dragon: 2, fairy: 2 },
  dark: { fighting: 2, psychic: 0, bug: 2, ghost: 0.5, dark: 0.5, fairy: 2 },
  steel: {
    normal: 0.5,
    fire: 2,
    grass: 0.5,
    ice: 0.5,
    fighting: 2,
    poison: 0,
    ground: 2,
    flying: 0.5,
    psychic: 0.5,
    bug: 0.5,
    rock: 0.5,
    dragon: 0.5,
    steel: 0.5,
    fairy: 0.5,
  },
  fairy: { fighting: 0.5, poison: 2, bug: 0.5, dragon: 0, dark: 0.5, steel: 2 },
};

export interface AnalyzedTeamEntry {
  slotIndex: number;
  member: TeamMember;
  detail?: PokemonDetail;
  types: PokemonType[];
  displayName: string;
}

export interface MemberDefensiveCell {
  slotIndex: number;
  pokemonId: number;
  displayName: string;
  multiplier: number;
}

export interface DefensiveTypeRow {
  attackingType: PokemonType;
  memberMultipliers: MemberDefensiveCell[];
  weakCount: number;
  quadWeakCount: number;
  totalWeakCount: number;
  resistCount: number;
  quadResistCount: number;
  immuneCount: number;
  totalResistOrImmuneCount: number;
  neutralCount: number;
  netBalance: number;
  isCriticalWeakness: boolean;
}

export interface OffensiveMoveHitSource {
  slotIndex: number;
  pokemonId: number;
  displayName: string;
  moveName: string;
  moveType: PokemonType;
  isStab: boolean;
  multiplier: number;
}

export interface OffensiveTypeCoverageRow {
  defendingType: PokemonType;
  superEffectiveSources: OffensiveMoveHitSource[];
  neutralSourcesCount: number;
  resistedSourcesCount: number;
  immuneSourcesCount: number;
  hasSuperEffective: boolean;
  isCompletelyWalled: boolean;
}

export type SynergyInsightKind = 'synergy' | 'warning' | 'critical';

export interface TeamSynergyInsight {
  id: string;
  kind: SynergyInsightKind;
  category:
    | 'weather'
    | 'terrain'
    | 'speed-control'
    | 'support-core'
    | 'type-core'
    | 'defensive-risk'
    | 'redundancy'
    | 'offense-balance';
  title: string;
  description: string;
  involvedMembers: {
    slotIndex: number;
    pokemonId: number;
    displayName: string;
  }[];
}

export interface TeamCoverageAndSynergyReport {
  entries: AnalyzedTeamEntry[];
  defensiveMatrix: DefensiveTypeRow[];
  criticalWeaknesses: DefensiveTypeRow[];
  offensiveCoverage: OffensiveTypeCoverageRow[];
  uncoveredOffensiveTypes: PokemonType[];
  walledOffensiveTypes: PokemonType[];
  physicalAttackerCount: number;
  specialAttackerCount: number;
  insights: TeamSynergyInsight[];
  synergies: TeamSynergyInsight[];
  warnings: TeamSynergyInsight[];
}

export function getTypeEffectivenessMultiplier(
  attackingType: PokemonType,
  defendingTypes: string[]
): number {
  const normalizedDef = defendingTypes
    .map((t) => t.toLowerCase() as PokemonType)
    .filter((t) => POKEMON_TYPES.includes(t));

  let multiplier = 1;
  for (const defType of normalizedDef) {
    const factor = DEFENDING_CHART[defType]?.[attackingType] ?? 1;
    multiplier *= factor;
  }
  return multiplier;
}

export function getMemberDefensiveMultiplier(
  attackingType: PokemonType,
  defendingTypes: string[],
  abilitySlug?: string | null
): number {
  let multiplier = getTypeEffectivenessMultiplier(attackingType, defendingTypes);
  const ability = (abilitySlug ?? '').trim().toLowerCase();

  if (!ability) return multiplier;

  if (ability === 'wonder-guard') {
    return multiplier >= 2 ? multiplier : 0;
  }

  if (
    attackingType === 'ground' &&
    (ability === 'levitate' || ability === 'earth-eater')
  ) {
    return 0;
  }

  if (
    attackingType === 'fire' &&
    (ability === 'flash-fire' || ability === 'well-baked-body')
  ) {
    return 0;
  }

  if (
    attackingType === 'water' &&
    (ability === 'water-absorb' || ability === 'storm-drain' || ability === 'dry-skin')
  ) {
    return 0;
  }

  if (
    attackingType === 'electric' &&
    (ability === 'volt-absorb' || ability === 'lightning-rod' || ability === 'motor-drive')
  ) {
    return 0;
  }

  if (attackingType === 'grass' && ability === 'sap-sipper') {
    return 0;
  }

  if (
    (attackingType === 'fire' || attackingType === 'ice') &&
    ability === 'thick-fat'
  ) {
    multiplier *= 0.5;
  }

  if (attackingType === 'fire' && ability === 'water-bubble') {
    multiplier *= 0.5;
  }

  if (attackingType === 'ghost' && ability === 'purifying-salt') {
    multiplier *= 0.5;
  }

  return multiplier;
}

export function analyzeTeamDefensiveCoverage(
  entries: AnalyzedTeamEntry[]
): DefensiveTypeRow[] {
  return POKEMON_TYPES.map((attackingType) => {
    const memberMultipliers: MemberDefensiveCell[] = entries.map((entry) => ({
      slotIndex: entry.slotIndex,
      pokemonId: entry.member.pokemonId,
      displayName: entry.displayName,
      multiplier:
        entry.types.length > 0
          ? getMemberDefensiveMultiplier(
              attackingType,
              entry.types,
              entry.member.ability
            )
          : 1,
    }));

    let weakCount = 0;
    let quadWeakCount = 0;
    let resistCount = 0;
    let quadResistCount = 0;
    let immuneCount = 0;
    let neutralCount = 0;

    for (const cell of memberMultipliers) {
      if (cell.multiplier === 0) {
        immuneCount += 1;
      } else if (cell.multiplier === 4) {
        quadWeakCount += 1;
      } else if (cell.multiplier === 2) {
        weakCount += 1;
      } else if (cell.multiplier === 0.25) {
        quadResistCount += 1;
      } else if (cell.multiplier === 0.5) {
        resistCount += 1;
      } else {
        neutralCount += 1;
      }
    }

    const totalWeakCount = weakCount + quadWeakCount;
    const totalResistOrImmuneCount = resistCount + quadResistCount + immuneCount;
    const netBalance = totalResistOrImmuneCount - totalWeakCount;

    const isCriticalWeakness =
      entries.length >= 2 &&
      ((totalWeakCount >= 3 && totalResistOrImmuneCount <= 1) ||
        (totalWeakCount >= 2 && totalResistOrImmuneCount === 0));

    return {
      attackingType,
      memberMultipliers,
      weakCount,
      quadWeakCount,
      totalWeakCount,
      resistCount,
      quadResistCount,
      immuneCount,
      totalResistOrImmuneCount,
      neutralCount,
      netBalance,
      isCriticalWeakness,
    };
  });
}

export function analyzeTeamOffensiveCoverage(
  entries: AnalyzedTeamEntry[],
  moveDetailsByName: Record<string, MoveDetail | undefined>
): OffensiveTypeCoverageRow[] {
  interface EquippedDamagingMove {
    entry: AnalyzedTeamEntry;
    moveName: string;
    moveType: PokemonType;
    isFlyingPress: boolean;
    isStab: boolean;
  }

  const equippedMoves: EquippedDamagingMove[] = [];

  for (const entry of entries) {
    for (const moveSlug of entry.member.moves) {
      if (!moveSlug) continue;
      const detail = moveDetailsByName[moveSlug.toLowerCase()];
      if (!detail || detail.damageClass === 'status') continue;

      const moveType = detail.type.toLowerCase() as PokemonType;
      if (!POKEMON_TYPES.includes(moveType)) continue;

      equippedMoves.push({
        entry,
        moveName: detail.name,
        moveType,
        isFlyingPress: detail.name === 'flying-press',
        isStab: entry.types.includes(moveType),
      });
    }
  }

  return POKEMON_TYPES.map((defendingType) => {
    const superEffectiveSources: OffensiveMoveHitSource[] = [];
    let neutralSourcesCount = 0;
    let resistedSourcesCount = 0;
    let immuneSourcesCount = 0;

    for (const item of equippedMoves) {
      let mult = getTypeEffectivenessMultiplier(item.moveType, [defendingType]);
      if (item.isFlyingPress) {
        mult *= getTypeEffectivenessMultiplier('flying', [defendingType]);
      }

      if (mult >= 2) {
        superEffectiveSources.push({
          slotIndex: item.entry.slotIndex,
          pokemonId: item.entry.member.pokemonId,
          displayName: item.entry.displayName,
          moveName: item.moveName,
          moveType: item.moveType,
          isStab: item.isStab,
          multiplier: mult,
        });
      } else if (mult === 0) {
        immuneSourcesCount += 1;
      } else if (mult < 1) {
        resistedSourcesCount += 1;
      } else {
        neutralSourcesCount += 1;
      }
    }

    const totalDamaging = equippedMoves.length;
    const isCompletelyWalled =
      totalDamaging > 0 &&
      superEffectiveSources.length === 0 &&
      neutralSourcesCount === 0;

    return {
      defendingType,
      superEffectiveSources,
      neutralSourcesCount,
      resistedSourcesCount,
      immuneSourcesCount,
      hasSuperEffective: superEffectiveSources.length > 0,
      isCompletelyWalled,
    };
  });
}

function toInvolvedRef(entry: AnalyzedTeamEntry) {
  return {
    slotIndex: entry.slotIndex,
    pokemonId: entry.member.pokemonId,
    displayName: entry.displayName,
  };
}

function uniqueInvolved(entries: AnalyzedTeamEntry[]) {
  const seen = new Set<number>();
  return entries
    .filter((e) => {
      if (seen.has(e.slotIndex)) return false;
      seen.add(e.slotIndex);
      return true;
    })
    .map(toInvolvedRef);
}

const PROTECT_MOVES = new Set([
  'protect',
  'detect',
  'spiky-shield',
  'baneful-bunker',
  'silk-trap',
  'burning-bulwark',
  'kings-shield',
  'obstruct',
]);

const REDIRECT_MOVES = new Set(['follow-me', 'rage-powder', 'spotlight']);

const SETUP_MOVES = new Set([
  'swords-dance',
  'nasty-plot',
  'calm-mind',
  'quiver-dance',
  'dragon-dance',
  'bulk-up',
  'shell-smash',
  'belly-drum',
  'tail-glow',
  'coil',
  'iron-defense',
  'curse',
  'geomancy',
]);

const PIVOT_MOVES = new Set([
  'u-turn',
  'volt-switch',
  'parting-shot',
  'flip-turn',
  'chilly-reception',
  'teleport',
  'baton-pass',
  'shed-tail',
]);

const SPEED_REDUCTION_MOVES = new Set([
  'icy-wind',
  'electroweb',
  'thunder-wave',
  'scary-face',
  'string-shot',
  'bulldoze',
  'rock-tomb',
  'glare',
]);

export function analyzeTeamCoverageAndSynergy(params: {
  members: (TeamMember | null)[];
  pokemonDetailsById: Record<number, PokemonDetail | undefined>;
  moveDetailsByName: Record<string, MoveDetail | undefined>;
  regulation?: Regulation | null;
}): TeamCoverageAndSynergyReport {
  const { members, pokemonDetailsById, moveDetailsByName, regulation } = params;

  const entries: AnalyzedTeamEntry[] = members
    .map((member, slotIndex): AnalyzedTeamEntry | null => {
      if (!member) return null;
      const detail = pokemonDetailsById[member.pokemonId];
      const types = (detail?.types ?? [])
        .map((t) => t.toLowerCase() as PokemonType)
        .filter((t) => POKEMON_TYPES.includes(t));
      return {
        slotIndex,
        member,
        detail,
        types,
        displayName: formatPokeApiSlugToShowdown(member.speciesName),
      };
    })
    .filter((entry): entry is AnalyzedTeamEntry => entry !== null);

  const defensiveMatrix = analyzeTeamDefensiveCoverage(entries);
  const criticalWeaknesses = defensiveMatrix.filter((row) => row.isCriticalWeakness);

  const offensiveCoverage = analyzeTeamOffensiveCoverage(entries, moveDetailsByName);
  const uncoveredOffensiveTypes = offensiveCoverage
    .filter((row) => !row.hasSuperEffective)
    .map((row) => row.defendingType);
  const walledOffensiveTypes = offensiveCoverage
    .filter((row) => row.isCompletelyWalled)
    .map((row) => row.defendingType);

  const insights: TeamSynergyInsight[] = [];

  // Helper queries on entries
  const hasMove = (entry: AnalyzedTeamEntry, moveSlug: string) =>
    entry.member.moves.some((m) => m?.toLowerCase() === moveSlug);

  const hasAnyMove = (entry: AnalyzedTeamEntry, set: Set<string>) =>
    entry.member.moves.some((m) => (m ? set.has(m.toLowerCase()) : false));

  // 1. Weather cores
  const rainSetters = entries.filter((e) => e.member.ability === 'drizzle');
  const rainBeneficiaries = entries.filter(
    (e) =>
      !rainSetters.includes(e) &&
      (['swift-swim', 'rain-dish', 'dry-skin', 'hydration'].includes(e.member.ability) ||
        e.types.includes('water') ||
        hasMove(e, 'hurricane') ||
        hasMove(e, 'thunder') ||
        hasMove(e, 'weather-ball'))
  );
  if (rainSetters.length > 0 && rainBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-rain',
      kind: 'synergy',
      category: 'weather',
      title: 'Núcleo de Chuva (Rain Core)',
      description: `${rainSetters
        .map((s) => s.displayName)
        .join(', ')} ativa Drizzle para potencializar ${rainBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...rainSetters, ...rainBeneficiaries]),
    });
  }

  const sunSetters = entries.filter((e) =>
    ['drought', 'orichalcum-pulse'].includes(e.member.ability)
  );
  const sunBeneficiaries = entries.filter(
    (e) =>
      !sunSetters.includes(e) &&
      (['chlorophyll', 'protosynthesis', 'solar-power', 'leaf-guard'].includes(
        e.member.ability
      ) ||
        e.types.includes('fire') ||
        hasMove(e, 'solar-beam') ||
        hasMove(e, 'weather-ball'))
  );
  if (sunSetters.length > 0 && sunBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-sun',
      kind: 'synergy',
      category: 'weather',
      title: 'Núcleo de Sol (Sun Core)',
      description: `${sunSetters
        .map((s) => s.displayName)
        .join(', ')} estabelece clima ensolarado para ativar habilidades e golpes de ${sunBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...sunSetters, ...sunBeneficiaries]),
    });
  }

  const snowSetters = entries.filter((e) => e.member.ability === 'snow-warning');
  const snowBeneficiaries = entries.filter(
    (e) =>
      !snowSetters.includes(e) &&
      (['slush-rush', 'ice-body', 'snow-cloak'].includes(e.member.ability) ||
        e.types.includes('ice') ||
        hasMove(e, 'aurora-veil') ||
        hasMove(e, 'blizzard'))
  );
  if (snowSetters.length > 0 && (snowBeneficiaries.length > 0 || snowSetters.some((s) => hasMove(s, 'aurora-veil')))) {
    insights.push({
      id: 'synergy-snow',
      kind: 'synergy',
      category: 'weather',
      title: 'Núcleo de Neve / Aurora Veil',
      description: `${snowSetters
        .map((s) => s.displayName)
        .join(', ')} invoca neve para aumentar Defesa de tipos Gelo e habilitar telas defensivas.`,
      involvedMembers: uniqueInvolved([...snowSetters, ...snowBeneficiaries]),
    });
  }

  const sandSetters = entries.filter((e) => e.member.ability === 'sand-stream');
  const sandBeneficiaries = entries.filter(
    (e) =>
      !sandSetters.includes(e) &&
      (['sand-rush', 'sand-force', 'sand-veil'].includes(e.member.ability) ||
        e.types.includes('rock'))
  );
  if (sandSetters.length > 0 && sandBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-sand',
      kind: 'synergy',
      category: 'weather',
      title: 'Núcleo de Tempestade de Areia',
      description: `${sandSetters
        .map((s) => s.displayName)
        .join(', ')} ativa Sand Stream em conjunto com ${sandBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...sandSetters, ...sandBeneficiaries]),
    });
  }

  // 2. Terrain cores
  const psychicSurge = entries.filter((e) => e.member.ability === 'psychic-surge');
  const psychicBeneficiaries = entries.filter(
    (e) =>
      !psychicSurge.includes(e) &&
      (hasMove(e, 'expanding-force') ||
        e.member.heldItem === 'psychic-seed' ||
        e.types.includes('psychic'))
  );
  if (psychicSurge.length > 0 && psychicBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-psychic-terrain',
      kind: 'synergy',
      category: 'terrain',
      title: 'Campo Psíquico (Psychic Terrain Core)',
      description: `${psychicSurge
        .map((s) => s.displayName)
        .join(', ')} bloqueia golpes de prioridade contra aliados no solo e potencializa ${psychicBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...psychicSurge, ...psychicBeneficiaries]),
    });
  }

  const electricSurge = entries.filter((e) =>
    ['electric-surge', 'hadron-engine'].includes(e.member.ability)
  );
  const electricBeneficiaries = entries.filter(
    (e) =>
      !electricSurge.includes(e) &&
      (e.member.ability === 'quark-drive' ||
        e.member.heldItem === 'electric-seed' ||
        e.types.includes('electric'))
  );
  if (electricSurge.length > 0 && electricBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-electric-terrain',
      kind: 'synergy',
      category: 'terrain',
      title: 'Campo Elétrico (Electric Terrain / Quark Drive)',
      description: `${electricSurge
        .map((s) => s.displayName)
        .join(', ')} ativa Campo Elétrico e ativa sinergias com ${electricBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...electricSurge, ...electricBeneficiaries]),
    });
  }

  const grassySurge = entries.filter((e) => e.member.ability === 'grassy-surge');
  const grassyBeneficiaries = entries.filter(
    (e) =>
      !grassySurge.includes(e) &&
      (hasMove(e, 'grassy-glide') ||
        e.member.heldItem === 'grassy-seed' ||
        e.types.includes('grass') ||
        e.types.includes('fire') ||
        e.types.includes('steel'))
  );
  if (grassySurge.length > 0 && grassyBeneficiaries.length > 0) {
    insights.push({
      id: 'synergy-grassy-terrain',
      kind: 'synergy',
      category: 'terrain',
      title: 'Campo de Grama (Grassy Terrain Core)',
      description: `${grassySurge
        .map((s) => s.displayName)
        .join(', ')} oferece cura passiva, enfraquece Earthquake e habilita prioridade para ${grassyBeneficiaries
        .map((b) => b.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...grassySurge, ...grassyBeneficiaries]),
    });
  }

  // 3. Speed control synergies
  const tailwindUsers = entries.filter((e) => hasMove(e, 'tailwind'));
  const trickRoomUsers = entries.filter((e) => hasMove(e, 'trick-room'));
  const slowSweepers = entries.filter(
    (e) =>
      !trickRoomUsers.includes(e) &&
      ((e.detail?.baseStats.speed ?? 100) <= 60 || e.member.ivs.speed === 0)
  );
  const speedReductionUsers = entries.filter((e) => hasAnyMove(e, SPEED_REDUCTION_MOVES));

  if (tailwindUsers.length > 0) {
    insights.push({
      id: 'synergy-tailwind',
      kind: 'synergy',
      category: 'speed-control',
      title: 'Controle de Velocidade via Tailwind',
      description: `${tailwindUsers
        .map((u) => u.displayName)
        .join(', ')} dobra a velocidade da equipe por 4 turnos para pressionar ofensivamente.`,
      involvedMembers: uniqueInvolved(tailwindUsers),
    });
  }

  if (trickRoomUsers.length > 0 && slowSweepers.length > 0) {
    insights.push({
      id: 'synergy-trick-room',
      kind: 'synergy',
      category: 'speed-control',
      title: 'Modo Trick Room Estruturado',
      description: `${trickRoomUsers
        .map((u) => u.displayName)
        .join(', ')} inverte a ordem de turno para beneficiar ${slowSweepers
        .map((s) => s.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...trickRoomUsers, ...slowSweepers]),
    });
  } else if (trickRoomUsers.length > 0 && tailwindUsers.length > 0) {
    insights.push({
      id: 'synergy-tailroom',
      kind: 'synergy',
      category: 'speed-control',
      title: 'Flexibilidade TailRoom (Tailwind + Trick Room)',
      description:
        'A equipe conta tanto com aceleração (Tailwind) quanto inversão de velocidade (Trick Room) para adaptar o ritmo da partida.',
      involvedMembers: uniqueInvolved([...tailwindUsers, ...trickRoomUsers]),
    });
  }

  // 4. Support & Positioning cores
  const redirectors = entries.filter((e) => hasAnyMove(e, REDIRECT_MOVES));
  const setupSweepers = entries.filter((e) => hasAnyMove(e, SETUP_MOVES));
  if (redirectors.length > 0 && setupSweepers.length > 0) {
    insights.push({
      id: 'synergy-redirection-setup',
      kind: 'synergy',
      category: 'support-core',
      title: 'Redirecionamento + Setup',
      description: `${redirectors
        .map((r) => r.displayName)
        .join(', ')} protege turnos de fortalecimento para ${setupSweepers
        .map((s) => s.displayName)
        .join(', ')}.`,
      involvedMembers: uniqueInvolved([...redirectors, ...setupSweepers]),
    });
  }

  const fakeOutUsers = entries.filter((e) => hasMove(e, 'fake-out'));
  const intimidateUsers = entries.filter((e) => e.member.ability === 'intimidate');
  const pivotUsers = entries.filter((e) => hasAnyMove(e, PIVOT_MOVES));

  if (fakeOutUsers.length > 0 && intimidateUsers.length > 0) {
    insights.push({
      id: 'synergy-fakeout-intimidate',
      kind: 'synergy',
      category: 'support-core',
      title: 'Ciclo de Pressão Fake Out + Intimidate',
      description: `Combinação de ${fakeOutUsers
        .map((f) => f.displayName)
        .join(', ')} (Fake Out) e ${intimidateUsers
        .map((i) => i.displayName)
        .join(', ')} (Intimidate) para neutralizar atacantes físicos adversários.`,
      involvedMembers: uniqueInvolved([...fakeOutUsers, ...intimidateUsers]),
    });
  } else if (pivotUsers.length >= 2) {
    insights.push({
      id: 'synergy-volt-turn',
      kind: 'synergy',
      category: 'support-core',
      title: 'Núcleo de Rotação (Pivot Core)',
      description: `${pivotUsers
        .map((p) => p.displayName)
        .join(', ')} possuem golpes de troca para manter vantagem de posicionamento.`,
      involvedMembers: uniqueInvolved(pivotUsers),
    });
  }

  // 5. Fantasy / FWG Type Cores
  const fireMembers = entries.filter((e) => e.types.includes('fire'));
  const waterMembers = entries.filter((e) => e.types.includes('water'));
  const grassMembers = entries.filter((e) => e.types.includes('grass'));
  if (fireMembers.length > 0 && waterMembers.length > 0 && grassMembers.length > 0) {
    insights.push({
      id: 'synergy-fwg',
      kind: 'synergy',
      category: 'type-core',
      title: 'Núcleo Clássico Fogo / Água / Planta (FWG)',
      description:
        'Equilíbrio defensivo e ofensivo clássico cobrindo resistências mútuas entre Fogo, Água e Planta.',
      involvedMembers: uniqueInvolved([
        fireMembers[0],
        waterMembers[0],
        grassMembers[0],
      ]),
    });
  }

  const dragonMembers = entries.filter((e) => e.types.includes('dragon'));
  const fairyMembers = entries.filter((e) => e.types.includes('fairy'));
  const steelMembers = entries.filter((e) => e.types.includes('steel'));
  if (dragonMembers.length > 0 && fairyMembers.length > 0 && steelMembers.length > 0) {
    insights.push({
      id: 'synergy-dfs',
      kind: 'synergy',
      category: 'type-core',
      title: 'Núcleo Fantasy Dragão / Fada / Aço (DFS)',
      description:
        'Excelente cobertura de imunidades e resistências combinando Dragão, Fada e Aço.',
      involvedMembers: uniqueInvolved([
        dragonMembers[0],
        fairyMembers[0],
        steelMembers[0],
      ]),
    });
  }

  // --- REDUNDANCIES & RISKS ---

  // R1: Critical defensive weaknesses
  for (const row of criticalWeaknesses) {
    const weakEntries = entries.filter((e) => {
      const cell = row.memberMultipliers.find((c) => c.slotIndex === e.slotIndex);
      return (cell?.multiplier ?? 1) >= 2;
    });
    const label = getPokemonTypeLabel(row.attackingType);
    insights.push({
      id: `risk-weak-${row.attackingType}`,
      kind: row.totalWeakCount >= 4 || row.quadWeakCount >= 2 ? 'critical' : 'warning',
      category: 'defensive-risk',
      title: `Vulnerabilidade Coletiva ao Tipo ${label}`,
      description: `${row.totalWeakCount} Pokémon sofrem dano super-efetivo de ${label} (${
        row.totalResistOrImmuneCount === 0
          ? 'nenhum aliado resiste ou é imune'
          : `apenas ${row.totalResistOrImmuneCount} resiste/é imune`
      }).`,
      involvedMembers: uniqueInvolved(weakEntries),
    });
  }

  // R2: Type stacking (3+ Pokémon sharing the same type)
  for (const type of POKEMON_TYPES) {
    const sameTypeEntries = entries.filter((e) => e.types.includes(type));
    if (sameTypeEntries.length >= 3) {
      insights.push({
        id: `redundancy-type-${type}`,
        kind: 'warning',
        category: 'redundancy',
        title: `Redundância de Tipagem: ${sameTypeEntries.length}x ${getPokemonTypeLabel(type)}`,
        description: `Ter ${sameTypeEntries.length} Pokémon do tipo ${getPokemonTypeLabel(
          type
        )} concentra fraquezas em comum e pode limitar respostas defensivas.`,
        involvedMembers: uniqueInvolved(sameTypeEntries),
      });
    }
  }

  // R3: Duplicate held items
  const itemsMap = new Map<string, AnalyzedTeamEntry[]>();
  for (const entry of entries) {
    if (!entry.member.heldItem) continue;
    const key = entry.member.heldItem.toLowerCase();
    const list = itemsMap.get(key) ?? [];
    list.push(entry);
    itemsMap.set(key, list);
  }
  const isDoublesFormat = !regulation || regulation.battleFormat === 'doubles';
  for (const [itemSlug, holders] of itemsMap.entries()) {
    if (holders.length >= 2) {
      insights.push({
        id: `redundancy-item-${itemSlug}`,
        kind: isDoublesFormat ? 'critical' : 'warning',
        category: 'redundancy',
        title: `Item Repetido: ${formatPokeApiSlugToShowdown(itemSlug)} (${holders.length}x)`,
        description: isDoublesFormat
          ? 'Em batalhas em Duplas (VGC), a Item Clause proíbe repetir itens segurados na equipe.'
          : 'Múltiplos Pokémon equipados com o mesmo item reduzem a versatilidade de respostas.',
        involvedMembers: uniqueInvolved(holders),
      });
    }
  }

  // R4: Physical vs Special attacker skew
  let physicalAttackerCount = 0;
  let specialAttackerCount = 0;
  const physicalEntries: AnalyzedTeamEntry[] = [];
  const specialEntries: AnalyzedTeamEntry[] = [];

  for (const entry of entries) {
    let physMoves = 0;
    let specMoves = 0;
    for (const moveSlug of entry.member.moves) {
      if (!moveSlug) continue;
      const md = moveDetailsByName[moveSlug.toLowerCase()];
      if (!md) continue;
      if (md.damageClass === 'physical') physMoves += 1;
      if (md.damageClass === 'special') specMoves += 1;
    }
    if (physMoves > 0 && specMoves === 0) {
      physicalAttackerCount += 1;
      physicalEntries.push(entry);
    } else if (specMoves > 0 && physMoves === 0) {
      specialAttackerCount += 1;
      specialEntries.push(entry);
    }
  }

  if (entries.length >= 4 && physicalAttackerCount >= 4 && specialAttackerCount === 0) {
    insights.push({
      id: 'risk-all-physical',
      kind: 'warning',
      category: 'offense-balance',
      title: 'Equipe 100% Focada em Dano Físico',
      description: `${physicalAttackerCount} Pokémon usam apenas golpes físicos — alto risco contra Intimidate, Will-O-Wisp e paredes físicas.`,
      involvedMembers: uniqueInvolved(physicalEntries),
    });
  } else if (entries.length >= 4 && specialAttackerCount >= 4 && physicalAttackerCount === 0) {
    insights.push({
      id: 'risk-all-special',
      kind: 'warning',
      category: 'offense-balance',
      title: 'Equipe 100% Focada em Dano Especial',
      description: `${specialAttackerCount} Pokémon usam apenas golpes especiais — vulnerável a Assault Vest, Snarl e muros especiais.`,
      involvedMembers: uniqueInvolved(specialEntries),
    });
  }

  // R5: Missing Speed Control or Protect in Doubles
  const hasAnySpeedControl =
    tailwindUsers.length > 0 ||
    trickRoomUsers.length > 0 ||
    speedReductionUsers.length > 0;

  if (entries.length >= 3 && !hasAnySpeedControl) {
    insights.push({
      id: 'risk-no-speed-control',
      kind: 'warning',
      category: 'speed-control',
      title: 'Sem Controle de Velocidade Detectado',
      description:
        'Nenhum membro possui Tailwind, Trick Room, Icy Wind, Electroweb ou Thunder Wave para disputar controle de turno.',
      involvedMembers: [],
    });
  }

  const isDoubles = !regulation || regulation.battleFormat === 'doubles';
  const protectUsers = entries.filter((e) => hasAnyMove(e, PROTECT_MOVES));
  if (isDoubles && entries.length >= 3 && protectUsers.length === 0) {
    insights.push({
      id: 'risk-no-protect-doubles',
      kind: 'warning',
      category: 'support-core',
      title: 'Nenhum Golpe de Proteção (Protect / Detect)',
      description:
        'Em batalhas em Duplas (VGC), Protect é essencial para ganhar turnos de Tailwind/Trick Room e evitar ataques focados.',
      involvedMembers: [],
    });
  }

  const synergies = insights.filter((i) => i.kind === 'synergy');
  const warnings = insights.filter((i) => i.kind !== 'synergy');

  return {
    entries,
    defensiveMatrix,
    criticalWeaknesses,
    offensiveCoverage,
    uncoveredOffensiveTypes,
    walledOffensiveTypes,
    physicalAttackerCount,
    specialAttackerCount,
    insights,
    synergies,
    warnings,
  };
}
