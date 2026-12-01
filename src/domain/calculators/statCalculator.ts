import { BaseStats, StatKey } from '../models/pokemon';
import { StatSpread } from '../models/team';
import { NATURES } from '../constants/natures';

export const MAX_TOTAL_EVS = 510;
export const MAX_SINGLE_STAT_EV = 252;

export function getNatureMultiplier(natureName: string, stat: Exclude<StatKey, 'hp'>): number {
  const nature = NATURES.find((n) => n.name.toLowerCase() === natureName.toLowerCase());
  if (!nature) return 1;
  if (nature.increased === stat) return 1.1;
  if (nature.decreased === stat) return 0.9;
  return 1;
}

export function calculateFinalStats(params: {
  pokemonId: number;
  baseStats: BaseStats;
  evs: StatSpread;
  ivs: StatSpread;
  nature: string;
  level: number;
  generation?: number;
}): BaseStats {
  const { pokemonId, baseStats, evs, ivs, nature, level, generation = 9 } = params;
  const safeLevel = Math.max(1, Math.min(100, level));

  // Shedinja sempre possui 1 de HP
  const hp =
    pokemonId === 292
      ? 1
      : generation <= 2
      ? Math.floor(
          (((baseStats.hp + ivs.hp) * 2 + Math.floor(Math.ceil(Math.sqrt(evs.hp * 256)) / 4)) *
            safeLevel) /
            100
        ) +
        safeLevel +
        10
      : Math.floor(
          ((2 * baseStats.hp + ivs.hp + Math.floor(evs.hp / 4)) * safeLevel) / 100
        ) +
        safeLevel +
        10;

  const calcOther = (stat: Exclude<StatKey, 'hp'>): number => {
    const base = baseStats[stat];
    const iv = ivs[stat];
    const ev = evs[stat];

    if (generation <= 2) {
      return (
        Math.floor(
          (((base + iv) * 2 + Math.floor(Math.ceil(Math.sqrt(ev * 256)) / 4)) * safeLevel) / 100
        ) + 5
      );
    }

    const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * safeLevel) / 100) + 5;
    return Math.floor(raw * getNatureMultiplier(nature, stat));
  };

  return {
    hp,
    attack: calcOther('attack'),
    defense: calcOther('defense'),
    specialAttack: calcOther('specialAttack'),
    specialDefense: calcOther('specialDefense'),
    speed: calcOther('speed'),
  };
}

export function getTotalEvs(evs: StatSpread): number {
  return (
    evs.hp +
    evs.attack +
    evs.defense +
    evs.specialAttack +
    evs.specialDefense +
    evs.speed
  );
}
