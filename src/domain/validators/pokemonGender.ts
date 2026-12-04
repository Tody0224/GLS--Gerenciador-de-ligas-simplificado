import { PokemonDetail } from '../models/pokemon';
import { PokemonGender } from '../models/team';

export function getAvailablePokemonGenders(
  pokemon: Pick<PokemonDetail, 'name' | 'genderRate'>
): PokemonGender[] {
  const rate = pokemon.genderRate;
  if (rate === undefined || !Number.isInteger(rate) || rate < -1 || rate > 8) return [];
  if (rate === -1) return ['N'];
  if (pokemon.name === 'ursaluna-bloodmoon') return ['M'];
  if (pokemon.name.endsWith('-female')) return ['F'];
  if (pokemon.name.endsWith('-male')) return ['M'];
  if (rate === 0) return ['M'];
  if (rate === 8) return ['F'];
  return ['M', 'F'];
}
