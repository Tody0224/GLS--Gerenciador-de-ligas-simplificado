import { describe, expect, it } from 'vitest';
import { getAvailablePokemonGenders } from './pokemonGender';

describe('gêneros por espécie e forma', () => {
  it('restringe gêneros únicos, sem gênero e formas específicas', () => {
    expect(getAvailablePokemonGenders({ name: 'tauros', genderRate: 0 })).toEqual(['M']);
    expect(getAvailablePokemonGenders({ name: 'chansey', genderRate: 8 })).toEqual(['F']);
    expect(getAvailablePokemonGenders({ name: 'magnemite', genderRate: -1 })).toEqual(['N']);
    expect(getAvailablePokemonGenders({ name: 'pikachu', genderRate: 4 })).toEqual(['M', 'F']);
    expect(getAvailablePokemonGenders({ name: 'indeedee-female', genderRate: 4 })).toEqual(['F']);
    expect(getAvailablePokemonGenders({ name: 'ursaluna-bloodmoon', genderRate: 4 })).toEqual(['M']);
    expect(getAvailablePokemonGenders({ name: 'pikachu' })).toEqual([]);
  });
});
