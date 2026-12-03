import { BaseStats, MoveDetail, StatKey } from '../models/pokemon';
import { StatSpread } from '../models/team';
import { POKEMON_TYPES, PokemonType } from '../constants/types';
import { NATURES } from '../constants/natures';
import { calculateFinalStats } from './statCalculator';

export type BattleWeather = 'none' | 'sun' | 'rain' | 'sand' | 'snow';
export type BattleTerrain = 'none' | 'electric' | 'grassy' | 'psychic' | 'misty';
export type NonVolatileStatus = 'none' | 'burn' | 'paralysis' | 'poison';

export interface DamageCombatantInput {
  pokemonId: number;
  speciesName: string;
  types: string[];
  baseStats: BaseStats;
  level: number;
  nature: string;
  evs: StatSpread;
  ivs: StatSpread;
  ability: string;
  heldItem: string | null;
  status?: NonVolatileStatus;
  statStages?: Partial<Record<Exclude<StatKey, 'hp'>, number>>;
  isFullHp?: boolean;
}

export interface DamageFieldConditions {
  isDoubles: boolean;
  isSpreadMove: boolean;
  isCriticalHit: boolean;
  weather: BattleWeather;
  terrain: BattleTerrain;
  reflect: boolean;
  lightScreen: boolean;
  auroraVeil: boolean;
}

export interface DamageCalculationResult {
  moveName: string;
  moveType: string;
  damageClass: 'physical' | 'special' | 'status';
  effectivePower: number;
  rolls: number[];
  minDamage: number;
  maxDamage: number;
  defenderMaxHp: number;
  minPercent: number;
  maxPercent: number;
  typeEffectiveness: number;
  hits: number;
  koVerdict: string;
  koHits: number | null;
  koChancePercent: number;
  summaryText: string;
  appliedModifiers: string[];
}

const TYPE_EFFECTIVENESS_TABLE: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: {
    fire: 0.5,
    water: 2,
    grass: 0.5,
    poison: 0.5,
    ground: 2,
    flying: 0.5,
    bug: 0.5,
    rock: 2,
    dragon: 0.5,
    steel: 0.5,
  },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: {
    normal: 2,
    ice: 2,
    poison: 0.5,
    flying: 0.5,
    psychic: 0.5,
    bug: 0.5,
    rock: 2,
    ghost: 0,
    dark: 2,
    steel: 2,
    fairy: 0.5,
  },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: {
    fire: 0.5,
    grass: 2,
    fighting: 0.5,
    poison: 0.5,
    flying: 0.5,
    psychic: 2,
    ghost: 0.5,
    dark: 2,
    steel: 0.5,
    fairy: 0.5,
  },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

const TYPE_BOOST_ITEMS: Record<string, PokemonType> = {
  charcoal: 'fire',
  'flame-plate': 'fire',
  'mystic-water': 'water',
  'splash-plate': 'water',
  'sea-incense': 'water',
  'wave-incense': 'water',
  'miracle-seed': 'grass',
  'meadow-plate': 'grass',
  'rose-incense': 'grass',
  magnet: 'electric',
  'zap-plate': 'electric',
  'never-melt-ice': 'ice',
  'icicle-plate': 'ice',
  'black-belt': 'fighting',
  'fist-plate': 'fighting',
  'poison-barb': 'poison',
  'toxic-plate': 'poison',
  'soft-sand': 'ground',
  'earth-plate': 'ground',
  'sharp-beak': 'flying',
  'sky-plate': 'flying',
  'twisted-spoon': 'psychic',
  'mind-plate': 'psychic',
  'odd-incense': 'psychic',
  'silver-powder': 'bug',
  'insect-plate': 'bug',
  'hard-stone': 'rock',
  'stone-plate': 'rock',
  'rock-incense': 'rock',
  'spell-tag': 'ghost',
  'spooky-plate': 'ghost',
  'dragon-fang': 'dragon',
  'draco-plate': 'dragon',
  'black-glasses': 'dark',
  'dread-plate': 'dark',
  'metal-coat': 'steel',
  'iron-plate': 'steel',
  'silk-scarf': 'normal',
  'fairy-feather': 'fairy',
  'pixie-plate': 'fairy',
};

const PUNCH_MOVES = new Set([
  'bullet-punch',
  'drain-punch',
  'dynamic-punch',
  'fire-punch',
  'focus-punch',
  'hammer-arm',
  'ice-hammer',
  'ice-punch',
  'jet-punch',
  'mach-punch',
  'mega-punch',
  'meteor-mash',
  'plasma-fists',
  'power-up-punch',
  'rage-fist',
  'shadow-punch',
  'sky-uppercut',
  'surging-strikes',
  'thunder-punch',
  'wicked-blow',
]);

const BITE_MOVES = new Set([
  'bite',
  'crunch',
  'fire-fang',
  'fishious-rend',
  'hyper-fang',
  'ice-fang',
  'jaw-lock',
  'poison-fang',
  'psychic-fangs',
  'thunder-fang',
]);

const PULSE_MOVES = new Set([
  'aura-sphere',
  'dark-pulse',
  'dragon-pulse',
  'origin-pulse',
  'terrain-pulse',
  'water-pulse',
]);

const SLICING_MOVES = new Set([
  'aerial-ace',
  'air-cutter',
  'air-slash',
  'aqua-cutter',
  'behemoth-blade',
  'bitter-blade',
  'ceaseless-edge',
  'cross-poison',
  'fury-cutter',
  'kowtow-cleave',
  'leaf-blade',
  'night-slash',
  'population-bomb',
  'psyblade',
  'psycho-cutter',
  'razor-leaf',
  'razor-shell',
  'sacred-sword',
  'secret-sword',
  'slash',
  'solar-blade',
  'stone-axe',
  'x-scissor',
]);

const RECOIL_MOVES = new Set([
  'brave-bird',
  'double-edge',
  'flare-blitz',
  'head-charge',
  'head-smash',
  'high-jump-kick',
  'jump-kick',
  'light-of-ruin',
  'submission',
  'take-down',
  'volt-tackle',
  'wave-crash',
  'wild-charge',
  'wood-hammer',
]);

const FIXED_MULTI_HITS: Record<string, { hits: number; alwaysCrit?: boolean }> = {
  'surging-strikes': { hits: 3, alwaysCrit: true },
  'wicked-blow': { hits: 1, alwaysCrit: true },
  'flower-trick': { hits: 1, alwaysCrit: true },
  'frost-breath': { hits: 1, alwaysCrit: true },
  'storm-throw': { hits: 1, alwaysCrit: true },
  'dual-wingbeat': { hits: 2 },
  'dragon-darts': { hits: 2 },
  'tachyon-cutter': { hits: 2 },
  'twin-beam': { hits: 2 },
  'double-hit': { hits: 2 },
  'double-kick': { hits: 2 },
  'gear-grind': { hits: 2 },
  bonemerang: { hits: 2 },
  'triple-axel': { hits: 3 },
  'triple-kick': { hits: 3 },
  'population-bomb': { hits: 10 },
};

const VARIABLE_MULTI_HITS = new Set([
  'bullet-seed',
  'icicle-spear',
  'rock-blast',
  'scale-shot',
  'water-shuriken',
  'pin-missile',
  'bone-rush',
  'tail-slap',
  'arm-thrust',
  'fury-attack',
]);

function normalizeSlug(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, '-');
}

function clampStage(stage: number | undefined): number {
  if (typeof stage !== 'number' || Number.isNaN(stage)) return 0;
  return Math.max(-6, Math.min(6, Math.trunc(stage)));
}

function applyStatStage(statValue: number, stage: number): number {
  if (stage === 0) return statValue;
  if (stage > 0) return Math.floor((statValue * (2 + stage)) / 2);
  return Math.floor((statValue * 2) / (2 - stage));
}

function isGrounded(combatant: DamageCombatantInput): boolean {
  const types = combatant.types.map((t) => normalizeSlug(t));
  const ability = normalizeSlug(combatant.ability);
  const item = normalizeSlug(combatant.heldItem);
  if (item === 'iron-ball') return true;
  if (types.includes('flying')) return false;
  if (ability === 'levitate') return false;
  if (item === 'air-balloon') return false;
  return true;
}

function getMoveEffectiveness(
  moveSlug: string,
  moveType: PokemonType,
  defenderTypes: string[],
  defenderAbility: string,
  attackerAbility: string
): { multiplier: number; immunityReason?: string } {
  const normalizedDefTypes = defenderTypes
    .map((t) => normalizeSlug(t) as PokemonType)
    .filter((t) => POKEMON_TYPES.includes(t));

  const ignoresDefenderAbility =
    attackerAbility === 'mold-breaker' ||
    attackerAbility === 'teravolt' ||
    attackerAbility === 'turboblaze' ||
    moveSlug === 'sunsteel-strike' ||
    moveSlug === 'moongeist-beam' ||
    moveSlug === 'photon-geyser';

  if (!ignoresDefenderAbility) {
    if (moveType === 'ground' && (defenderAbility === 'levitate' || defenderAbility === 'earth-eater')) {
      return { multiplier: 0, immunityReason: defenderAbility };
    }
    if (moveType === 'fire' && (defenderAbility === 'flash-fire' || defenderAbility === 'well-baked-body')) {
      return { multiplier: 0, immunityReason: defenderAbility };
    }
    if (
      moveType === 'water' &&
      (defenderAbility === 'water-absorb' ||
        defenderAbility === 'storm-drain' ||
        defenderAbility === 'dry-skin')
    ) {
      return { multiplier: 0, immunityReason: defenderAbility };
    }
    if (
      moveType === 'electric' &&
      (defenderAbility === 'volt-absorb' ||
        defenderAbility === 'lightning-rod' ||
        defenderAbility === 'motor-drive')
    ) {
      return { multiplier: 0, immunityReason: defenderAbility };
    }
    if (moveType === 'grass' && defenderAbility === 'sap-sipper') {
      return { multiplier: 0, immunityReason: defenderAbility };
    }
  }

  let multiplier = 1;
  for (const defType of normalizedDefTypes) {
    if (moveSlug === 'freeze-dry' && defType === 'water') {
      multiplier *= 2;
      continue;
    }
    if (moveSlug === 'thousand-arrows' && defType === 'flying') {
      multiplier *= 1;
      continue;
    }
    let factor = TYPE_EFFECTIVENESS_TABLE[moveType]?.[defType] ?? 1;
    if (moveSlug === 'flying-press') {
      const flyingFactor = TYPE_EFFECTIVENESS_TABLE.flying?.[defType] ?? 1;
      factor *= flyingFactor;
    }
    multiplier *= factor;
  }

  if (!ignoresDefenderAbility && defenderAbility === 'wonder-guard' && multiplier < 2) {
    return { multiplier: 0, immunityReason: 'wonder-guard' };
  }

  return { multiplier };
}

function getHighestStatKey(stats: BaseStats): Exclude<StatKey, 'hp'> {
  const order: Exclude<StatKey, 'hp'>[] = [
    'attack',
    'defense',
    'specialAttack',
    'specialDefense',
    'speed',
  ];
  let best: Exclude<StatKey, 'hp'> = 'attack';
  for (const key of order) {
    if (stats[key] > stats[best]) {
      best = key;
    }
  }
  return best;
}

function computeKoProbability(rolls: number[], targetHp: number): {
  koHits: number | null;
  koChancePercent: number;
  koVerdict: string;
} {
  const maxRoll = Math.max(...rolls);
  if (maxRoll <= 0 || targetHp <= 0) {
    return {
      koHits: null,
      koChancePercent: 0,
      koVerdict: 'Sem dano (Imune / Status)',
    };
  }

  const totalRolls = rolls.length;
  const oneHitKOs = rolls.filter((d) => d >= targetHp).length;
  if (oneHitKOs > 0) {
    const pct = Math.round((oneHitKOs / totalRolls) * 1000) / 10;
    return {
      koHits: 1,
      koChancePercent: pct,
      koVerdict:
        oneHitKOs === totalRolls
          ? 'OHKO garantido (100%)'
          : `Chance de OHKO (${pct}%)`,
    };
  }

  let twoHitKOs = 0;
  for (const r1 of rolls) {
    for (const r2 of rolls) {
      if (r1 + r2 >= targetHp) twoHitKOs++;
    }
  }
  if (twoHitKOs > 0) {
    const total2 = totalRolls * totalRolls;
    const pct = Math.round((twoHitKOs / total2) * 1000) / 10;
    return {
      koHits: 2,
      koChancePercent: pct,
      koVerdict:
        twoHitKOs === total2
          ? '2HKO garantido (100%)'
          : `Chance de 2HKO (${pct}%)`,
    };
  }

  let threeHitKOs = 0;
  for (const r1 of rolls) {
    for (const r2 of rolls) {
      for (const r3 of rolls) {
        if (r1 + r2 + r3 >= targetHp) threeHitKOs++;
      }
    }
  }
  if (threeHitKOs > 0) {
    const total3 = totalRolls * totalRolls * totalRolls;
    const pct = Math.round((threeHitKOs / total3) * 1000) / 10;
    return {
      koHits: 3,
      koChancePercent: pct,
      koVerdict:
        threeHitKOs === total3
          ? '3HKO garantido (100%)'
          : `Chance de 3HKO (${pct}%)`,
    };
  }

  const minRoll = Math.min(...rolls);
  const minHits = Math.ceil(targetHp / maxRoll);
  const maxHits = Math.ceil(targetHp / Math.max(1, minRoll));
  return {
    koHits: minHits,
    koChancePercent: 0,
    koVerdict: minHits === maxHits ? `${minHits}HKO garantido` : `${minHits}-${maxHits}HKO`,
  };
}

function formatSpreadSummary(
  evs: StatSpread,
  natureName: string,
  statKey: StatKey
): string {
  const ev = evs[statKey];
  if (statKey === 'hp') return `${ev} HP`;
  const nature = NATURES.find((n) => n.name.toLowerCase() === natureName.toLowerCase());
  const sign =
    nature?.increased === statKey ? '+' : nature?.decreased === statKey ? '-' : '';
  const labelMap: Record<Exclude<StatKey, 'hp'>, string> = {
    attack: 'Atk',
    defense: 'Def',
    specialAttack: 'SpA',
    specialDefense: 'SpD',
    speed: 'Spe',
  };
  return `${ev}${sign} ${labelMap[statKey]}`;
}

export function calculateBattleDamage(params: {
  attacker: DamageCombatantInput;
  defender: DamageCombatantInput;
  move: MoveDetail;
  field: DamageFieldConditions;
}): DamageCalculationResult {
  const { attacker, defender, move, field } = params;

  const moveSlug = normalizeSlug(move.name);
  const attackerAbility = normalizeSlug(attacker.ability);
  const defenderAbility = normalizeSlug(defender.ability);
  const attackerItem = normalizeSlug(attacker.heldItem);
  const defenderItem = normalizeSlug(defender.heldItem);
  const attackerStatus = attacker.status ?? 'none';

  const attackerStats = calculateFinalStats({
    pokemonId: attacker.pokemonId,
    baseStats: attacker.baseStats,
    evs: attacker.evs,
    ivs: attacker.ivs,
    nature: attacker.nature,
    level: attacker.level,
  });

  const defenderStats = calculateFinalStats({
    pokemonId: defender.pokemonId,
    baseStats: defender.baseStats,
    evs: defender.evs,
    ivs: defender.ivs,
    nature: defender.nature,
    level: defender.level,
  });

  if (move.damageClass === 'status' || !move.power || move.power <= 0) {
    return {
      moveName: move.name,
      moveType: move.type,
      damageClass: move.damageClass,
      effectivePower: 0,
      rolls: Array(16).fill(0),
      minDamage: 0,
      maxDamage: 0,
      defenderMaxHp: defenderStats.hp,
      minPercent: 0,
      maxPercent: 0,
      typeEffectiveness: 1,
      hits: 1,
      koVerdict: 'Golpe de Status (0%)',
      koHits: null,
      koChancePercent: 0,
      summaryText: `${attacker.speciesName} ${move.name} vs. ${defender.speciesName}: 0 (0%)`,
      appliedModifiers: ['Golpe de status'],
    };
  }

  const appliedModifiers: string[] = [];
  let moveType = normalizeSlug(move.type) as PokemonType;
  if (!POKEMON_TYPES.includes(moveType)) {
    moveType = 'normal';
  }

  // Conversões de tipo por habilidade
  if (moveType === 'normal') {
    if (attackerAbility === 'pixilate') {
      moveType = 'fairy';
      appliedModifiers.push('Pixilate (1,2x)');
    } else if (attackerAbility === 'aerilate') {
      moveType = 'flying';
      appliedModifiers.push('Aerilate (1,2x)');
    } else if (attackerAbility === 'refrigerate') {
      moveType = 'ice';
      appliedModifiers.push('Refrigerate (1,2x)');
    } else if (attackerAbility === 'galvanize') {
      moveType = 'electric';
      appliedModifiers.push('Galvanize (1,2x)');
    }
  } else if (attackerAbility === 'normalize') {
    moveType = 'normal';
    appliedModifiers.push('Normalize (1,2x)');
  }

  const { multiplier: typeEffectiveness, immunityReason } = getMoveEffectiveness(
    moveSlug,
    moveType,
    defender.types,
    defenderAbility,
    attackerAbility
  );

  if (typeEffectiveness === 0) {
    const reasonText = immunityReason ? `Imune (${immunityReason})` : 'Imunidade de tipo (0x)';
    return {
      moveName: move.name,
      moveType,
      damageClass: move.damageClass,
      effectivePower: move.power,
      rolls: Array(16).fill(0),
      minDamage: 0,
      maxDamage: 0,
      defenderMaxHp: defenderStats.hp,
      minPercent: 0,
      maxPercent: 0,
      typeEffectiveness: 0,
      hits: 1,
      koVerdict: 'Imune (0%)',
      koHits: null,
      koChancePercent: 0,
      summaryText: `${attacker.speciesName} ${move.name} vs. ${defender.speciesName}: 0 - 0 (0 - 0%) -- Imune`,
      appliedModifiers: [reasonText],
    };
  }

  // Poder Base Efetivo
  let effectivePower = move.power;
  if (moveSlug === 'facade' && attackerStatus !== 'none') {
    effectivePower *= 2;
    appliedModifiers.push('Facade dobrado (140 BP)');
  } else if (moveSlug === 'knock-off' && defenderItem) {
    effectivePower = Math.floor(effectivePower * 1.5);
    appliedModifiers.push('Knock Off c/ item (1,5x)');
  } else if (moveSlug === 'acrobatics' && !attackerItem) {
    effectivePower *= 2;
    appliedModifiers.push('Acrobatics sem item (110 BP)');
  }

  if (
    ['pixilate', 'aerilate', 'refrigerate', 'galvanize', 'normalize'].includes(attackerAbility) &&
    normalizeSlug(move.type) === 'normal'
  ) {
    effectivePower = Math.floor(effectivePower * 1.2);
  }

  if (attackerAbility === 'technician' && effectivePower <= 60) {
    effectivePower = Math.floor(effectivePower * 1.5);
    appliedModifiers.push('Technician (1,5x)');
  }
  if (attackerAbility === 'iron-fist' && PUNCH_MOVES.has(moveSlug)) {
    effectivePower = Math.floor(effectivePower * 1.2);
    appliedModifiers.push('Iron Fist (1,2x)');
  }
  if (attackerAbility === 'strong-jaw' && BITE_MOVES.has(moveSlug)) {
    effectivePower = Math.floor(effectivePower * 1.5);
    appliedModifiers.push('Strong Jaw (1,5x)');
  }
  if (attackerAbility === 'mega-launcher' && PULSE_MOVES.has(moveSlug)) {
    effectivePower = Math.floor(effectivePower * 1.5);
    appliedModifiers.push('Mega Launcher (1,5x)');
  }
  if (attackerAbility === 'sharpness' && SLICING_MOVES.has(moveSlug)) {
    effectivePower = Math.floor(effectivePower * 1.5);
    appliedModifiers.push('Sharpness (1,5x)');
  }
  if (attackerAbility === 'reckless' && RECOIL_MOVES.has(moveSlug)) {
    effectivePower = Math.floor(effectivePower * 1.2);
    appliedModifiers.push('Reckless (1,2x)');
  }
  if (attackerAbility === 'tough-claws' && move.damageClass === 'physical') {
    effectivePower = Math.floor(effectivePower * 1.3);
    appliedModifiers.push('Tough Claws (1,3x)');
  }
  if (attackerAbility === 'sheer-force') {
    effectivePower = Math.floor(effectivePower * 1.3);
    appliedModifiers.push('Sheer Force (1,3x)');
  }

  // Terrenos que alteram o poder do golpe
  const attackerGrounded = isGrounded(attacker);
  const defenderGrounded = isGrounded(defender);
  if (field.terrain === 'electric' && attackerGrounded && moveType === 'electric') {
    effectivePower = Math.floor(effectivePower * 1.3);
    appliedModifiers.push('Electric Terrain (1,3x)');
  } else if (field.terrain === 'grassy' && attackerGrounded && moveType === 'grass') {
    effectivePower = Math.floor(effectivePower * 1.3);
    appliedModifiers.push('Grassy Terrain (1,3x)');
  } else if (field.terrain === 'psychic' && attackerGrounded && moveType === 'psychic') {
    effectivePower = Math.floor(effectivePower * 1.3);
    appliedModifiers.push('Psychic Terrain (1,3x)');
  } else if (
    field.terrain === 'grassy' &&
    defenderGrounded &&
    ['earthquake', 'bulldoze', 'magnitude'].includes(moveSlug)
  ) {
    effectivePower = Math.floor(effectivePower * 0.5);
    appliedModifiers.push('Grassy Terrain (0,5x)');
  } else if (field.terrain === 'misty' && defenderGrounded && moveType === 'dragon') {
    effectivePower = Math.floor(effectivePower * 0.5);
    appliedModifiers.push('Misty Terrain (0,5x)');
  }

  // Golpes especiais que trocam o atributo ofensivo ou defensivo
  const usesDefenseAsAttack = moveSlug === 'body-press';
  const usesTargetAttack = moveSlug === 'foul-play';
  const isPhysicalDamage = move.damageClass === 'physical';
  const hitsPhysicalDefense =
    isPhysicalDamage ||
    moveSlug === 'psyshock' ||
    moveSlug === 'psystrike' ||
    moveSlug === 'secret-sword';

  const fixedMulti = FIXED_MULTI_HITS[moveSlug];
  const isCritical = Boolean(field.isCriticalHit || fixedMulti?.alwaysCrit);
  if (isCritical) {
    appliedModifiers.push('Acerto Crítico (1,5x)');
  }

  // Atributo Ofensivo (A)
  let offensiveStatKey: Exclude<StatKey, 'hp'> = usesDefenseAsAttack
    ? 'defense'
    : isPhysicalDamage
    ? 'attack'
    : 'specialAttack';

  let rawAtk = usesTargetAttack
    ? defenderStats.attack
    : usesDefenseAsAttack
    ? attackerStats.defense
    : isPhysicalDamage
    ? attackerStats.attack
    : attackerStats.specialAttack;

  if (usesDefenseAsAttack) appliedModifiers.push('Body Press (usa Def)');
  if (usesTargetAttack) appliedModifiers.push('Foul Play (usa Atk alvo)');

  let atkStage = usesTargetAttack
    ? clampStage(defender.statStages?.attack)
    : clampStage(attacker.statStages?.[offensiveStatKey]);

  if (defenderAbility === 'unaware') {
    atkStage = 0;
  } else if (isCritical && atkStage < 0) {
    atkStage = 0;
  }
  rawAtk = applyStatStage(rawAtk, atkStage);

  // Multiplicadores de ataque
  if (
    isPhysicalDamage &&
    !usesDefenseAsAttack &&
    (attackerAbility === 'huge-power' || attackerAbility === 'pure-power')
  ) {
    rawAtk *= 2;
    appliedModifiers.push('Huge/Pure Power (2,0x)');
  }
  if (isPhysicalDamage && attackerAbility === 'guts' && attackerStatus !== 'none') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Guts (1,5x)');
  }
  if (isPhysicalDamage && attackerAbility === 'toxic-boost' && attackerStatus === 'poison') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Toxic Boost (1,5x)');
  }
  if (!isPhysicalDamage && attackerAbility === 'flare-boost' && attackerStatus === 'burn') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Flare Boost (1,5x)');
  }
  if (attackerAbility === 'transistor' && moveType === 'electric') {
    rawAtk = Math.floor(rawAtk * 1.3);
    appliedModifiers.push('Transistor (1,3x)');
  }
  if (attackerAbility === 'dragons-maw' && moveType === 'dragon') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push("Dragon's Maw (1,5x)");
  }
  if (attackerAbility === 'rocky-payload' && moveType === 'rock') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Rocky Payload (1,5x)');
  }
  if (attackerAbility === 'steelworker' && moveType === 'steel') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Steelworker (1,5x)');
  }
  if (attackerAbility === 'water-bubble' && moveType === 'water') {
    rawAtk *= 2;
    appliedModifiers.push('Water Bubble (2,0x)');
  }
  if (attackerAbility === 'orichalcum-pulse' && isPhysicalDamage && field.weather === 'sun') {
    rawAtk = Math.floor(rawAtk * 1.3333);
    appliedModifiers.push('Orichalcum Pulse (1,33x)');
  }
  if (attackerAbility === 'hadron-engine' && !isPhysicalDamage && field.terrain === 'electric') {
    rawAtk = Math.floor(rawAtk * 1.3333);
    appliedModifiers.push('Hadron Engine (1,33x)');
  }

  // Protosynthesis / Quark Drive
  const protoActive =
    attackerAbility === 'protosynthesis' &&
    (attackerItem === 'booster-energy' || field.weather === 'sun');
  const quarkActive =
    attackerAbility === 'quark-drive' &&
    (attackerItem === 'booster-energy' || field.terrain === 'electric');
  if (protoActive || quarkActive) {
    const highestKey = getHighestStatKey(attackerStats);
    if (highestKey === offensiveStatKey) {
      rawAtk = Math.floor(rawAtk * 1.3);
      appliedModifiers.push(
        protoActive ? 'Protosynthesis Atk/SpA (1,3x)' : 'Quark Drive Atk/SpA (1,3x)'
      );
    }
  }

  // Habilidades Ruin que reduzem ataque
  if (isPhysicalDamage && defenderAbility === 'tablets-of-ruin' && attackerAbility !== 'tablets-of-ruin') {
    rawAtk = Math.floor(rawAtk * 0.75);
    appliedModifiers.push('Tablets of Ruin (0,75x Atk)');
  }
  if (!isPhysicalDamage && defenderAbility === 'vessel-of-ruin' && attackerAbility !== 'vessel-of-ruin') {
    rawAtk = Math.floor(rawAtk * 0.75);
    appliedModifiers.push('Vessel of Ruin (0,75x SpA)');
  }

  // Itens de escolha ofensivos
  if (isPhysicalDamage && attackerItem === 'choice-band') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Choice Band (1,5x)');
  } else if (!isPhysicalDamage && attackerItem === 'choice-specs') {
    rawAtk = Math.floor(rawAtk * 1.5);
    appliedModifiers.push('Choice Specs (1,5x)');
  }

  // Atributo Defensivo (D)
  const defensiveStatKey: Exclude<StatKey, 'hp'> = hitsPhysicalDefense
    ? 'defense'
    : 'specialDefense';
  let rawDef = defenderStats[defensiveStatKey];

  let defStage = clampStage(defender.statStages?.[defensiveStatKey]);
  if (attackerAbility === 'unaware' || moveSlug === 'sacred-sword' || moveSlug === 'darkest-lariat') {
    defStage = 0;
  } else if (isCritical && defStage > 0) {
    defStage = 0;
  }
  rawDef = applyStatStage(rawDef, defStage);

  const defTypes = defender.types.map((t) => normalizeSlug(t));
  if (!hitsPhysicalDefense && field.weather === 'sand' && defTypes.includes('rock')) {
    rawDef = Math.floor(rawDef * 1.5);
    appliedModifiers.push('Sandstorm SpD Rock (1,5x)');
  }
  if (hitsPhysicalDefense && field.weather === 'snow' && defTypes.includes('ice')) {
    rawDef = Math.floor(rawDef * 1.5);
    appliedModifiers.push('Snow Def Ice (1,5x)');
  }

  if (hitsPhysicalDefense && defenderAbility === 'fur-coat') {
    rawDef *= 2;
    appliedModifiers.push('Fur Coat (2,0x Def)');
  }
  if (
    hitsPhysicalDefense &&
    defenderAbility === 'marvel-scale' &&
    (defender.status ?? 'none') !== 'none'
  ) {
    rawDef = Math.floor(rawDef * 1.5);
    appliedModifiers.push('Marvel Scale (1,5x Def)');
  }
  if (hitsPhysicalDefense && attackerAbility === 'sword-of-ruin' && defenderAbility !== 'sword-of-ruin') {
    rawDef = Math.floor(rawDef * 0.75);
    appliedModifiers.push('Sword of Ruin (0,75x Def)');
  }
  if (!hitsPhysicalDefense && attackerAbility === 'beads-of-ruin' && defenderAbility !== 'beads-of-ruin') {
    rawDef = Math.floor(rawDef * 0.75);
    appliedModifiers.push('Beads of Ruin (0,75x SpD)');
  }

  if (!hitsPhysicalDefense && defenderItem === 'assault-vest') {
    rawDef = Math.floor(rawDef * 1.5);
    appliedModifiers.push('Assault Vest (1,5x SpD)');
  } else if (defenderItem === 'eviolite') {
    rawDef = Math.floor(rawDef * 1.5);
    appliedModifiers.push('Eviolite (1,5x)');
  }

  const levelFactor = Math.floor((2 * Math.max(1, Math.min(100, attacker.level))) / 5) + 2;
  let baseDamage =
    Math.floor(
      Math.floor((levelFactor * effectivePower * Math.max(1, rawAtk)) / Math.max(1, rawDef)) / 50
    ) + 2;

  // Golpe em área (Doubles)
  if (field.isDoubles && field.isSpreadMove) {
    baseDamage = Math.floor((baseDamage * 3072) / 4096);
    appliedModifiers.push('Golpe em Área Doubles (0,75x)');
  }

  // Clima
  if (field.weather === 'sun') {
    if (moveType === 'fire' || moveSlug === 'hydro-steam') {
      baseDamage = Math.floor(baseDamage * 1.5);
      appliedModifiers.push(
        moveSlug === 'hydro-steam' ? 'Hydro Steam no Sol (1,5x)' : 'Sol Fogo (1,5x)'
      );
    } else if (moveType === 'water') {
      baseDamage = Math.floor(baseDamage * 0.5);
      appliedModifiers.push('Sol Água (0,5x)');
    }
  } else if (field.weather === 'rain') {
    if (moveType === 'water') {
      baseDamage = Math.floor(baseDamage * 1.5);
      appliedModifiers.push('Chuva Água (1,5x)');
    } else if (moveType === 'fire') {
      baseDamage = Math.floor(baseDamage * 0.5);
      appliedModifiers.push('Chuva Fogo (0,5x)');
    }
  }

  // Crítico
  if (isCritical) {
    baseDamage = Math.floor(baseDamage * 1.5);
  }

  // STAB
  const attackerTypes = attacker.types.map((t) => normalizeSlug(t));
  const hasStab = attackerTypes.includes(moveType);
  const stabMultiplier = hasStab ? (attackerAbility === 'adaptability' ? 2.0 : 1.5) : 1.0;
  if (hasStab) {
    appliedModifiers.push(
      attackerAbility === 'adaptability' ? 'STAB Adaptability (2,0x)' : 'STAB (1,5x)'
    );
  }

  // Mitigações defensivas especiais
  let defensiveMultiplier = 1;
  if (
    defenderAbility === 'thick-fat' &&
    (moveType === 'fire' || moveType === 'ice')
  ) {
    defensiveMultiplier *= 0.5;
    appliedModifiers.push('Thick Fat (0,5x)');
  }
  if (defenderAbility === 'purifying-salt' && moveType === 'ghost') {
    defensiveMultiplier *= 0.5;
    appliedModifiers.push('Purifying Salt (0,5x)');
  }
  if (defenderAbility === 'water-bubble' && moveType === 'fire') {
    defensiveMultiplier *= 0.5;
    appliedModifiers.push('Water Bubble Def (0,5x)');
  }
  if (!hitsPhysicalDefense && defenderAbility === 'ice-scales') {
    defensiveMultiplier *= 0.5;
    appliedModifiers.push('Ice Scales (0,5x)');
  }
  if (
    (defender.isFullHp ?? true) &&
    (defenderAbility === 'multiscale' || defenderAbility === 'shadow-shield')
  ) {
    defensiveMultiplier *= 0.5;
    appliedModifiers.push('Multiscale/Shadow Shield (0,5x)');
  }
  if (
    typeEffectiveness > 1 &&
    (defenderAbility === 'filter' ||
      defenderAbility === 'solid-rock' ||
      defenderAbility === 'prism-armor')
  ) {
    defensiveMultiplier *= 0.75;
    appliedModifiers.push('Filter/Solid Rock (0,75x)');
  }
  if (typeEffectiveness < 1 && attackerAbility === 'tinted-lens') {
    defensiveMultiplier *= 2;
    appliedModifiers.push('Tinted Lens (2,0x)');
  }

  // Screens (Reflect / Light Screen / Aurora Veil)
  const screenActive =
    field.auroraVeil ||
    (hitsPhysicalDefense ? field.reflect : field.lightScreen);
  if (screenActive && !isCritical && attackerAbility !== 'infiltrator') {
    const screenFactor = field.isDoubles ? 2732 / 4096 : 0.5;
    defensiveMultiplier *= screenFactor;
    appliedModifiers.push(field.isDoubles ? 'Screen Doubles (0,67x)' : 'Screen Singles (0,5x)');
  }

  // Queimadura (Burn)
  const isBurnedPenalty =
    isPhysicalDamage &&
    attackerStatus === 'burn' &&
    attackerAbility !== 'guts' &&
    moveSlug !== 'facade';
  if (isBurnedPenalty) {
    appliedModifiers.push('Queimadura (0,5x físico)');
  }

  // Itens multiplicadores finais
  let itemMultiplier = 1;
  if (attackerItem === 'life-orb') {
    itemMultiplier *= 1.3;
    appliedModifiers.push('Life Orb (1,3x)');
  } else if (attackerItem === 'expert-belt' && typeEffectiveness > 1) {
    itemMultiplier *= 1.2;
    appliedModifiers.push('Expert Belt (1,2x)');
  } else if (attackerItem === 'muscle-band' && isPhysicalDamage) {
    itemMultiplier *= 1.1;
    appliedModifiers.push('Muscle Band (1,1x)');
  } else if (attackerItem === 'wise-glasses' && !isPhysicalDamage) {
    itemMultiplier *= 1.1;
    appliedModifiers.push('Wise Glasses (1,1x)');
  } else if (TYPE_BOOST_ITEMS[attackerItem] === moveType) {
    itemMultiplier *= 1.2;
    appliedModifiers.push(`Item de tipo (${moveType} 1,2x)`);
  }

  const hits = fixedMulti
    ? fixedMulti.hits
    : VARIABLE_MULTI_HITS.has(moveSlug)
    ? attackerItem === 'loaded-dice'
      ? 4
      : 3
    : 1;

  if (hits > 1) {
    appliedModifiers.push(`${hits} acertos`);
  }

  const rolls: number[] = [];
  for (let randomFactor = 85; randomFactor <= 100; randomFactor++) {
    let dmg = Math.floor((baseDamage * randomFactor) / 100);
    dmg = Math.floor(dmg * stabMultiplier);
    dmg = Math.floor(dmg * typeEffectiveness);
    if (isBurnedPenalty) {
      dmg = Math.floor(dmg * 0.5);
    }
    dmg = Math.floor(dmg * defensiveMultiplier);
    dmg = Math.floor(dmg * itemMultiplier);
    const singleHitDamage = Math.max(1, dmg);
    rolls.push(singleHitDamage * hits);
  }

  const minDamage = Math.min(...rolls);
  const maxDamage = Math.max(...rolls);
  const minPercent = Math.round((minDamage / defenderStats.hp) * 1000) / 10;
  const maxPercent = Math.round((maxDamage / defenderStats.hp) * 1000) / 10;
  const { koHits, koChancePercent, koVerdict } = computeKoProbability(rolls, defenderStats.hp);

  const atkSummary = formatSpreadSummary(attacker.evs, attacker.nature, offensiveStatKey);
  const defHpSummary = formatSpreadSummary(defender.evs, defender.nature, 'hp');
  const defDefSummary = formatSpreadSummary(defender.evs, defender.nature, defensiveStatKey);
  const hitsLabel = hits > 1 ? ` (${hits} hits)` : '';

  const summaryText = `${atkSummary} ${attacker.speciesName} ${move.name}${hitsLabel} vs. ${defHpSummary} / ${defDefSummary} ${defender.speciesName}: ${minDamage}-${maxDamage} (${minPercent}% - ${maxPercent}%) -- ${koVerdict}`;

  return {
    moveName: move.name,
    moveType,
    damageClass: move.damageClass,
    effectivePower,
    rolls,
    minDamage,
    maxDamage,
    defenderMaxHp: defenderStats.hp,
    minPercent,
    maxPercent,
    typeEffectiveness,
    hits,
    koVerdict,
    koHits,
    koChancePercent,
    summaryText,
    appliedModifiers,
  };
}
