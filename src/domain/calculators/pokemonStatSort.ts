import { BaseStats, StatKey } from '../models/pokemon';

export type PokemonStatSort = 'default' | `${StatKey}-${'asc' | 'desc'}` | 'bst-desc';

const STAT_KEYS: StatKey[] = ['hp', 'attack', 'defense', 'specialAttack', 'specialDefense', 'speed'];

export function sortPokemonByStats<T>(
  pokemon: readonly T[],
  getId: (item: T) => number,
  statsById: ReadonlyMap<number, BaseStats>,
  sort: PokemonStatSort
): T[] {
  if (sort === 'default') return [...pokemon];

  const stat = STAT_KEYS.find((key) => sort === `${key}-asc` || sort === `${key}-desc`);
  if (!stat && sort !== 'bst-desc') throw new Error(`Ordenação de atributos inválida: ${sort}`);
  const ascending = sort.endsWith('-asc');
  const value = (stats: BaseStats) =>
    stat ? stats[stat] : Object.values(stats).reduce((sum, current) => sum + current, 0);

  return [...pokemon].sort((a, b) => {
    const idA = getId(a);
    const idB = getId(b);
    const statsA = statsById.get(idA);
    const statsB = statsById.get(idB);
    if (!statsA || !statsB) {
      if (!statsA && !statsB) return idA - idB;
      return statsA ? -1 : 1;
    }
    const difference = ascending ? value(statsA) - value(statsB) : value(statsB) - value(statsA);
    return difference || idA - idB;
  });
}
