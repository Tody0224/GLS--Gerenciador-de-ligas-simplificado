import { describe, expect, it } from 'vitest';
import {
  organizePokemonCatalog,
  resolvePokemonDexNumber,
  shouldIncludeCatalogPokemon,
} from './pokemonCatalogOrder';

describe('pokemonCatalogOrder', () => {
  it('mantém apenas o Minior vermelho com shell e sem shell, removendo outras cores', () => {
    expect(shouldIncludeCatalogPokemon('minior-red-meteor')).toBe(true);
    expect(shouldIncludeCatalogPokemon('minior-red')).toBe(true);

    const excludedMiniors = [
      'minior-orange-meteor',
      'minior-yellow-meteor',
      'minior-green-meteor',
      'minior-blue-meteor',
      'minior-indigo-meteor',
      'minior-violet-meteor',
      'minior-orange',
      'minior-yellow',
      'minior-green',
      'minior-blue',
      'minior-indigo',
      'minior-violet',
    ];
    for (const name of excludedMiniors) {
      expect(shouldIncludeCatalogPokemon(name)).toBe(false);
    }

    expect(shouldIncludeCatalogPokemon('pikachu')).toBe(true);
    expect(shouldIncludeCatalogPokemon('pikachu-rock-star')).toBe(false);
    expect(shouldIncludeCatalogPokemon('koraidon-limited-build')).toBe(false);
    expect(shouldIncludeCatalogPokemon('tatsugiri-droopy')).toBe(true);
  });

  it('agrupa formas alternativas (como Tatsugiri, Charizard e Minior) logo após a forma base na Pokédex', () => {
    const species = [
      { id: 6, name: 'charizard' },
      { id: 137, name: 'porygon' },
      { id: 474, name: 'porygon-z' },
      { id: 774, name: 'minior' },
      { id: 977, name: 'dondozo' },
      { id: 978, name: 'tatsugiri' },
      { id: 979, name: 'annihilape' },
    ];

    const rawPokemon = [
      { id: 6, name: 'charizard' },
      { id: 137, name: 'porygon' },
      { id: 474, name: 'porygon-z' },
      { id: 774, name: 'minior-red-meteor' },
      { id: 977, name: 'dondozo' },
      { id: 978, name: 'tatsugiri-curly' },
      { id: 979, name: 'annihilape' },
      { id: 10034, name: 'charizard-mega-x' },
      { id: 10035, name: 'charizard-mega-y' },
      { id: 10130, name: 'minior-orange-meteor' },
      { id: 10136, name: 'minior-red' },
      { id: 10140, name: 'minior-blue' },
      { id: 10258, name: 'tatsugiri-droopy' },
      { id: 10259, name: 'tatsugiri-stretchy' },
      { id: 10322, name: 'tatsugiri-curly-mega' },
    ];

    const organized = organizePokemonCatalog(rawPokemon, species);

    expect(organized.map((p) => p.name)).toEqual([
      'charizard',
      'charizard-mega-x',
      'charizard-mega-y',
      'porygon',
      'porygon-z',
      'minior-red-meteor',
      'minior-red',
      'dondozo',
      'tatsugiri-curly',
      'tatsugiri-droopy',
      'tatsugiri-stretchy',
      'tatsugiri-curly-mega',
      'annihilape',
    ]);

    expect(
      organized
        .filter((p) => p.name.startsWith('tatsugiri'))
        .every((p) => p.dexNumber === 978)
    ).toBe(true);
    expect(
      organized
        .filter((p) => p.name.startsWith('minior'))
        .every((p) => p.dexNumber === 774)
    ).toBe(true);
  });

  it('resolve prefixo mais longo corretamente quando há espécies com prefixo compartilhado', () => {
    const speciesMap = new Map([
      ['porygon', 137],
      ['porygon-z', 474],
      ['mr-mime', 122],
      ['tauros', 128],
    ]);

    expect(resolvePokemonDexNumber({ id: 474, name: 'porygon-z' }, speciesMap)).toBe(474);
    expect(resolvePokemonDexNumber({ id: 10168, name: 'mr-mime-galar' }, speciesMap)).toBe(122);
    expect(
      resolvePokemonDexNumber({ id: 10250, name: 'tauros-paldea-combat-breed' }, speciesMap)
    ).toBe(128);
  });
});
