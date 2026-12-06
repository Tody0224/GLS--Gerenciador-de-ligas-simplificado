import { describe, expect, it } from 'vitest';
import { BaseStats, StatKey } from '../models/pokemon';
import { sortPokemonByStats } from './pokemonStatSort';

const pokemon = [{ id: 2 }, { id: 1 }, { id: 3 }];
const first: BaseStats = { hp: 100, attack: 90, defense: 80, specialAttack: 70, specialDefense: 60, speed: 50 };
const second: BaseStats = { hp: 50, attack: 60, defense: 70, specialAttack: 80, specialDefense: 90, speed: 100 };
const stats = new Map<number, BaseStats>([[1, first], [2, second], [3, first]]);
const getId = (item: { id: number }) => item.id;

describe('ordenação por atributos base', () => {
  it.each<StatKey>(['hp', 'attack', 'defense', 'specialAttack', 'specialDefense', 'speed'])(
    'ordena %s nos dois sentidos e desempata pelo número da Pokédex',
    (stat) => {
      const expectedAsc = first[stat] < second[stat] ? [1, 3, 2] : [2, 1, 3];
      const expectedDesc = first[stat] > second[stat] ? [1, 3, 2] : [2, 1, 3];
      expect(sortPokemonByStats(pokemon, getId, stats, `${stat}-asc`).map(getId)).toEqual(expectedAsc);
      expect(sortPokemonByStats(pokemon, getId, stats, `${stat}-desc`).map(getId)).toEqual(expectedDesc);
    }
  );

  it('mantém a ordem original sem ordenação e coloca dados ausentes no fim', () => {
    expect(sortPokemonByStats(pokemon, getId, stats, 'default').map(getId)).toEqual([2, 1, 3]);
    expect(sortPokemonByStats(pokemon, getId, new Map([[2, second]]), 'hp-asc').map(getId))
      .toEqual([2, 1, 3]);
    expect(pokemon.map(getId)).toEqual([2, 1, 3]);
  });
});
