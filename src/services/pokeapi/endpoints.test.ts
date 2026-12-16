import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({
  fetchPokeApi: vi.fn(),
}));

import { fetchPokeApi } from './client';
import { getCompetitiveItemCategory, isCompetitiveItem } from '../../domain/constants/competitiveItems';
import { resolveLatestMainlineVersionGroup } from '../../domain/constants/versionGroups';
import {
  fetchAllPokemonIndex,
  fetchHoldableItemsIndex,
  fetchItemDetail,
  getItemSpriteUrl,
  fetchPokemonDetail,
  fetchPokemonBaseStats,
  fetchPokemonIdsByAbility,
  fetchPokemonIdsByMove,
} from './endpoints';

interface TestMove {
  name: string;
  versionGroups: string[];
  method?: string;
}

const fetchPokeApiMock = vi.mocked(fetchPokeApi);

function pokemonResponse(
  id: number,
  name: string,
  moves: TestMove[],
  speciesName = name
) {
  return {
    id,
    name,
    species: {
      name: speciesName,
      url: `https://pokeapi.co/api/v2/pokemon-species/${speciesName}/`,
    },
    types: [],
    abilities: [],
    stats: [],
    sprites: { front_default: null },
    moves: moves.map((move) => ({
      move: { name: move.name },
      version_group_details: move.versionGroups.map((versionGroup) => ({
        level_learned_at: 0,
        move_learn_method: { name: move.method ?? 'egg' },
        version_group: { name: versionGroup },
      })),
    })),
  };
}

function speciesResponse(parent: string | null, chainId: number) {
  return {
    evolves_from_species: parent
      ? {
          name: parent,
          url: `https://pokeapi.co/api/v2/pokemon-species/${parent}/`,
        }
      : null,
    evolution_chain: {
      url: `https://pokeapi.co/api/v2/evolution-chain/${chainId}/`,
    },
  };
}

function mockApi(responses: Record<string, unknown>) {
  fetchPokeApiMock.mockImplementation(async (endpoint) => {
    if (!(endpoint in responses)) {
      throw new Error(`Unexpected PokéAPI request: ${endpoint}`);
    }
    return responses[endpoint] as never;
  });
}

afterEach(() => {
  fetchPokeApiMock.mockReset();
});

describe('PokéAPI learnset and filters', () => {
  it('organiza formas alternativas junto da espécie base e mantém apenas o Minior vermelho (com e sem shell)', async () => {
    mockApi({
      '/pokemon?limit=1500': {
        results: [
          { name: 'minior-red-meteor', url: 'https://pokeapi.co/api/v2/pokemon/774/' },
          { name: 'dondozo', url: 'https://pokeapi.co/api/v2/pokemon/977/' },
          { name: 'tatsugiri-curly', url: 'https://pokeapi.co/api/v2/pokemon/978/' },
          { name: 'annihilape', url: 'https://pokeapi.co/api/v2/pokemon/979/' },
          { name: 'minior-blue-meteor', url: 'https://pokeapi.co/api/v2/pokemon/10133/' },
          { name: 'minior-red', url: 'https://pokeapi.co/api/v2/pokemon/10136/' },
          { name: 'minior-violet', url: 'https://pokeapi.co/api/v2/pokemon/10142/' },
          { name: 'tatsugiri-droopy', url: 'https://pokeapi.co/api/v2/pokemon/10258/' },
          { name: 'tatsugiri-stretchy', url: 'https://pokeapi.co/api/v2/pokemon/10259/' },
        ],
      },
      '/pokemon-species?limit=1500': {
        results: [
          { name: 'minior', url: 'https://pokeapi.co/api/v2/pokemon-species/774/' },
          { name: 'dondozo', url: 'https://pokeapi.co/api/v2/pokemon-species/977/' },
          { name: 'tatsugiri', url: 'https://pokeapi.co/api/v2/pokemon-species/978/' },
          { name: 'annihilape', url: 'https://pokeapi.co/api/v2/pokemon-species/979/' },
        ],
      },
    });

    const catalog = await fetchAllPokemonIndex();
    expect(catalog.map((p) => p.name)).toEqual([
      'minior-red-meteor',
      'minior-red',
      'dondozo',
      'tatsugiri-curly',
      'tatsugiri-droopy',
      'tatsugiri-stretchy',
      'annihilape',
    ]);
    expect(catalog.find((p) => p.name === 'tatsugiri-droopy')?.dexNumber).toBe(978);
    expect(catalog.find((p) => p.name === 'minior-red')?.dexNumber).toBe(774);
  });

  it('inclui Mega Stones recentes no catálogo mesmo com o índice da API desatualizado', async () => {
    mockApi({
      '/item?limit=2500': {
        results: [
          { name: 'meowsticite', url: 'https://pokeapi.co/api/v2/item/2270/' },
          { name: 'potion', url: 'https://pokeapi.co/api/v2/item/17/' },
        ],
      },
      '/item-attribute/holdable': { items: [] },
      '/item-attribute/holdable-active': { items: [] },
    });

    const items = await fetchHoldableItemsIndex();
    expect(items.filter((item) => item.name === 'meowsticite')).toEqual([
      { id: 2270, name: 'meowsticite' },
    ]);
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'absolite-z' }),
      expect.objectContaining({ name: 'tatsugirinite' }),
      expect.objectContaining({ name: 'gengarite' }),
    ]));
    expect(items).not.toEqual(expect.arrayContaining([expect.objectContaining({ name: 'potion' })]));
    expect(isCompetitiveItem('Meowsticite')).toBe(true);
    expect(getCompetitiveItemCategory('Meowsticite')).toBe('species_mega');

    mockApi({
      '/item?limit=2500': { results: [] },
      '/item-attribute/holdable': { items: [] },
      '/item-attribute/holdable-active': { items: [] },
    });
    await expect(fetchHoldableItemsIndex()).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'meowsticite' })])
    );
  });

  it('inclui itens de combate e cristais Z equipados, sem itens de uso do treinador', async () => {
    mockApi({
      '/item?limit=2500': {
        results: [
          { name: 'normalium-z--held', url: 'https://pokeapi.co/api/v2/item/817/' },
          { name: 'normalium-z--bag', url: 'https://pokeapi.co/api/v2/item/938/' },
          { name: 'potion', url: 'https://pokeapi.co/api/v2/item/17/' },
          { name: 'x-attack', url: 'https://pokeapi.co/api/v2/item/57/' },
        ],
      },
      '/item-attribute/holdable': { items: [] },
      '/item-attribute/holdable-active': { items: [] },
    });
    const items = await fetchHoldableItemsIndex();
    expect(items.filter((item) => item.name === 'normalium-z')).toEqual([
      { id: 817, name: 'normalium-z' },
    ]);
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'cheri-berry' }),
      expect.objectContaining({ name: 'leppa-berry' }),
      expect.objectContaining({ name: 'pomeg-berry' }),
      expect.objectContaining({ name: 'full-incense' }),
      expect.objectContaining({ name: 'power-bracer' }),
      expect.objectContaining({ name: 'kommonium-z' }),
      expect.objectContaining({ name: 'gold-berry' }),
    ]));
    for (const name of ['potion', 'x-attack', 'normalium-z--bag']) {
      expect(items.some((item) => item.name === name)).toBe(false);
    }
    expect(getCompetitiveItemCategory('cheri-berry')).toBe('berries');
    expect(getCompetitiveItemCategory('normalium-z--held')).toBe('species_mega');
  });

  it('carrega o cristal Z equipado e apresenta dados locais dos itens antigos', async () => {
    mockApi({
      '/item/normalium-z--held': {
        id: 817, name: 'normalium-z--held', sprites: { default: null },
        effect_entries: [{ language: { name: 'en' }, short_effect: 'Z-Move' }],
        flavor_text_entries: [],
      },
    });
    await expect(fetchItemDetail('normalium-z')).resolves.toMatchObject({
      id: 817, name: 'normalium-z', description: 'Z-Move',
      spriteUrl: expect.stringContaining('normalium-z--held.png'),
    });
    await expect(fetchItemDetail('gold-berry')).resolves.toMatchObject({
      name: 'gold-berry', spriteUrl: null, description: expect.stringContaining('30 PS'),
    });
    expect(getItemSpriteUrl('gold-berry')).toBeNull();
  });

  it('carrega os seis atributos base e rejeita dados incompletos', async () => {
    const names = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
    const raw = {
      stats: names.map((name, index) => ({ stat: { name }, base_stat: (index + 1) * 10 })),
    };
    mockApi({ '/pokemon/208': raw });
    await expect(fetchPokemonBaseStats(208)).resolves.toEqual({
      hp: 10, attack: 20, defense: 30, specialAttack: 40, specialDefense: 50, speed: 60,
    });
    mockApi({ '/pokemon/208': { stats: raw.stats.slice(0, 5) } });
    await expect(fetchPokemonBaseStats(208)).rejects.toThrow('speed');
  });

  it('uses the available shiny artwork or sprite and reports when neither exists', async () => {
    const raw = pokemonResponse(25, 'pikachu', []);
    mockApi({
      '/pokemon/pikachu': {
        ...raw,
        sprites: {
          front_default: 'normal.png',
          front_shiny: 'shiny-sprite.png',
          other: { 'official-artwork': { front_default: 'art.png', front_shiny: 'shiny-art.png' } },
        },
      },
      '/pokemon-species/pikachu': speciesResponse(null, 10),
    });
    expect((await fetchPokemonDetail('pikachu')).shinyArtworkUrl).toBe('shiny-art.png');

    mockApi({
      '/pokemon/pikachu': { ...raw, sprites: { front_default: 'normal.png', front_shiny: 'shiny-sprite.png' } },
      '/pokemon-species/pikachu': speciesResponse(null, 10),
    });
    expect((await fetchPokemonDetail('pikachu')).shinyArtworkUrl).toBe('shiny-sprite.png');

    mockApi({
      '/pokemon/pikachu': raw,
      '/pokemon-species/pikachu': speciesResponse(null, 10),
    });
    expect((await fetchPokemonDetail('pikachu')).shinyArtworkUrl).toBeNull();
  });

  it('retains Dachsbun Body Press and inherited Yawn for Scarlet and Violet', async () => {
    mockApi({
      '/pokemon/dachsbun': pokemonResponse(927, 'dachsbun', [
        { name: 'body-press', versionGroups: ['scarlet-violet'], method: 'machine' },
        { name: 'tackle', versionGroups: ['scarlet-violet', 'legends-za'], method: 'level-up' },
      ]),
      '/pokemon-species/dachsbun': speciesResponse('fidough', 305),
      '/pokemon/fidough': pokemonResponse(926, 'fidough', [
        { name: 'yawn', versionGroups: ['scarlet-violet'], method: 'egg' },
      ]),
      '/pokemon-species/fidough': speciesResponse(null, 305),
      '/evolution-chain/305': {
        chain: {
          species: { name: 'fidough', url: 'https://pokeapi.co/api/v2/pokemon-species/926/' },
          evolves_to: [{
            species: { name: 'dachsbun', url: 'https://pokeapi.co/api/v2/pokemon-species/927/' },
            evolves_to: [],
          }],
        },
      },
    });

    const detail = await fetchPokemonDetail('dachsbun');
    const scarletVioletMoves = detail.moves.filter((move) => move.versionGroup === 'scarlet-violet');
    expect(scarletVioletMoves).toEqual(expect.arrayContaining([
      expect.objectContaining({ moveName: 'body-press', learnMethod: 'machine' }),
      expect.objectContaining({ moveName: 'yawn', learnMethod: 'egg' }),
    ]));
    expect(resolveLatestMainlineVersionGroup(detail.moves.map((move) => move.versionGroup))).toBe('scarlet-violet');
  });

  it('includes Sewaddle Sticky Web, tutor and reminder moves for Leavanny in its latest mainline game', async () => {
    mockApi({
      '/pokemon/leavanny': pokemonResponse(542, 'leavanny', [
        { name: 'leaf-blade', versionGroups: ['scarlet-violet'], method: 'level-up' },
        { name: 'bug-bite', versionGroups: ['scarlet-violet'], method: 'reminder' },
        { name: 'tutor-move', versionGroups: ['scarlet-violet'], method: 'tutor' },
      ]),
      '/pokemon-species/leavanny': speciesResponse('swadloon', 304),
      '/pokemon/swadloon': pokemonResponse(541, 'swadloon', [
        { name: 'tackle', versionGroups: ['scarlet-violet'], method: 'level-up' },
      ]),
      '/pokemon-species/swadloon': speciesResponse('sewaddle', 304),
      '/pokemon/sewaddle': pokemonResponse(540, 'sewaddle', [
        { name: 'sticky-web', versionGroups: ['scarlet-violet'], method: 'level-up' },
        { name: 'old-move', versionGroups: ['black-white'], method: 'tutor' },
      ]),
      '/pokemon-species/sewaddle': speciesResponse(null, 304),
      '/evolution-chain/304': {
        chain: {
          species: { name: 'sewaddle', url: 'https://pokeapi.co/api/v2/pokemon-species/540/' },
          evolves_to: [{
            species: { name: 'swadloon', url: 'https://pokeapi.co/api/v2/pokemon-species/541/' },
            evolves_to: [{
              species: { name: 'leavanny', url: 'https://pokeapi.co/api/v2/pokemon-species/542/' },
              evolves_to: [],
            }],
          }],
        },
      },
    });

    const detail = await fetchPokemonDetail('leavanny');
    const latest = resolveLatestMainlineVersionGroup(detail.moves.map((move) => move.versionGroup));
    const latestMoves = detail.moves.filter((move) => move.versionGroup === latest);
    expect(latest).toBe('scarlet-violet');
    expect(latestMoves).toEqual(expect.arrayContaining([
      expect.objectContaining({ moveName: 'sticky-web', learnMethod: 'level-up' }),
      expect.objectContaining({ moveName: 'bug-bite', learnMethod: 'reminder' }),
      expect.objectContaining({ moveName: 'tutor-move', learnMethod: 'tutor' }),
    ]));
    expect(detail.moves.some((move) => move.moveName === 'old-move')).toBe(false);
  });

  it('inherits an ancestor move only for version groups supported by the Pokémon', async () => {
    mockApi({
      '/pokemon/swellow': pokemonResponse(
        277,
        'swellow',
        [{ name: 'aerial-ace', versionGroups: ['scarlet-violet'] }]
      ),
      '/pokemon-species/swellow': speciesResponse('taillow', 101),
      '/evolution-chain/101': {
        chain: {
          species: { name: 'taillow', url: 'https://pokeapi.co/api/v2/pokemon-species/276/' },
          evolves_to: [{
            species: { name: 'swellow', url: 'https://pokeapi.co/api/v2/pokemon-species/277/' },
            evolves_to: [],
          }],
        },
      },
      '/pokemon/taillow': pokemonResponse(276, 'taillow', [
        {
          name: 'boomburst',
          versionGroups: ['scarlet-violet', 'omega-ruby-alpha-sapphire'],
        },
      ]),
      '/pokemon-species/taillow': speciesResponse(null, 101),
    });

    const swellow = await fetchPokemonDetail('swellow');

    expect(swellow.moves).toContainEqual(
      expect.objectContaining({
        moveName: 'boomburst',
        versionGroup: 'scarlet-violet',
        learnMethod: 'egg',
      })
    );
    expect(
      swellow.moves.some(
        (move) =>
          move.moveName === 'boomburst' &&
          move.versionGroup === 'omega-ruby-alpha-sapphire'
      )
    ).toBe(false);
  });

  it('preserves tutor and reminder moves in the selected version', async () => {
    mockApi({
      '/pokemon/example': pokemonResponse(999, 'example', [
        { name: 'tutor-move', versionGroups: ['scarlet-violet'], method: 'tutor' },
        { name: 'remembered-move', versionGroups: ['scarlet-violet'], method: 'reminder' },
      ]),
      '/pokemon-species/example': speciesResponse(null, 404),
    });

    const detail = await fetchPokemonDetail('example');
    expect(detail.moves).toEqual(expect.arrayContaining([
      expect.objectContaining({ moveName: 'tutor-move', learnMethod: 'tutor', versionGroup: 'scarlet-violet' }),
      expect.objectContaining({ moveName: 'remembered-move', learnMethod: 'reminder', versionGroup: 'scarlet-violet' }),
    ]));
  });

  it('inherits from the required regional form rather than an incompatible ancestor', async () => {
      mockApi({
        '/pokemon/obstagoon': pokemonResponse(862, 'obstagoon', [
          { name: 'obstruct', versionGroups: ['sword-shield'], method: 'level-up' },
        ]),
        '/pokemon-species/obstagoon': speciesResponse('linoone', 505),
        '/evolution-chain/505': {
          chain: {
            species: { name: 'linoone', url: 'https://pokeapi.co/api/v2/pokemon-species/264/' },
            evolves_to: [{
              species: { name: 'obstagoon', url: 'https://pokeapi.co/api/v2/pokemon-species/862/' },
              evolution_details: [{
                required_pokemon_form: { name: 'linoone-galar' },
                evolved_pokemon_form: null,
              }],
              evolves_to: [],
            }],
          },
        },
        '/pokemon-form/linoone-galar': { pokemon: { name: 'linoone-galar' } },
        '/pokemon/linoone-galar': pokemonResponse(10175, 'linoone-galar', [
          { name: 'parting-shot', versionGroups: ['sword-shield'], method: 'level-up' },
        ], 'linoone'),
        '/pokemon-species/linoone': speciesResponse(null, 505),
      });

      const detail = await fetchPokemonDetail('obstagoon');
      expect(detail.moves).toContainEqual(expect.objectContaining({ moveName: 'parting-shot' }));
      expect(fetchPokeApiMock).not.toHaveBeenCalledWith('/pokemon/linoone');
    });

  it('includes an evolution in move results when its ancestor learns the move', async () => {
    mockApi({
      '/move/fake-out': {
        learned_by_pokemon: [
          { name: 'aipom', url: 'https://pokeapi.co/api/v2/pokemon/190/' },
        ],
      },
      '/pokemon/190': pokemonResponse(190, 'aipom', [
        { name: 'fake-out', versionGroups: ['scarlet-violet'], method: 'egg' },
      ]),
      '/pokemon-species/aipom': speciesResponse(null, 202),
      '/evolution-chain/202': {
        chain: {
          species: {
            name: 'aipom',
            url: 'https://pokeapi.co/api/v2/pokemon-species/190/',
          },
          evolves_to: [
            {
              species: {
                name: 'ambipom',
                url: 'https://pokeapi.co/api/v2/pokemon-species/424/',
              },
              evolves_to: [],
            },
          ],
        },
      },
      '/pokemon/424': pokemonResponse(424, 'ambipom', [
        { name: 'double-hit', versionGroups: ['scarlet-violet'], method: 'level-up' },
      ]),
      '/pokemon-species/ambipom': speciesResponse('aipom', 202),
      '/pokemon/aipom': pokemonResponse(190, 'aipom', [
        { name: 'fake-out', versionGroups: ['scarlet-violet'], method: 'egg' },
      ]),
    });

    const matchingIds = await fetchPokemonIdsByMove('fake out', 'scarlet-violet');

    expect(matchingIds).toEqual(new Set([190, 424]));
  });

  it('finds Sticky Web on Leavanny through Swadloon when candidates are restricted', async () => {
      mockApi({
        '/move/sticky-web': {
          learned_by_pokemon: [{ name: 'swadloon', url: 'https://pokeapi.co/api/v2/pokemon/541/' }],
        },
        '/pokemon/541': pokemonResponse(541, 'swadloon', [
          { name: 'sticky-web', versionGroups: ['scarlet-violet'], method: 'level-up' },
        ]),
        '/pokemon-species/swadloon': speciesResponse(null, 303),
        '/evolution-chain/303': {
          chain: {
            species: { name: 'swadloon', url: 'https://pokeapi.co/api/v2/pokemon-species/541/' },
            evolves_to: [{
              species: { name: 'leavanny', url: 'https://pokeapi.co/api/v2/pokemon-species/542/' },
              evolves_to: [],
            }],
          },
        },
        '/pokemon/542': pokemonResponse(542, 'leavanny', [
          { name: 'leaf-blade', versionGroups: ['scarlet-violet'], method: 'level-up' },
        ]),
        '/pokemon/swadloon': pokemonResponse(541, 'swadloon', [
          { name: 'sticky-web', versionGroups: ['scarlet-violet'], method: 'level-up' },
        ]),
        '/pokemon-species/leavanny': speciesResponse('swadloon', 303),
      });

      await expect(fetchPokemonIdsByMove('sticky web', 'scarlet-violet', new Set([542])))
        .resolves.toEqual(new Set([542]));
    });

  it('returns Pokémon indexed under a matching ability', async () => {
    mockApi({
      '/ability/technician': {
        pokemon: [
          {
            is_hidden: false,
            pokemon: {
              name: 'ambipom',
              url: 'https://pokeapi.co/api/v2/pokemon/424/',
            },
          },
        ],
      },
    });

    await expect(fetchPokemonIdsByAbility('Technician')).resolves.toEqual(
      new Set([424])
    );
  });

  it('skips scanning unrelated learned_by_pokemon entries when candidates are narrowed by type', async () => {
    mockApi({
      '/move/protect': {
        learned_by_pokemon: [
          { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
          { name: 'squirtle', url: 'https://pokeapi.co/api/v2/pokemon/7/' },
          { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon/25/' },
        ],
      },
      '/pokemon/6': pokemonResponse(6, 'charizard', [
        { name: 'flamethrower', versionGroups: ['scarlet-violet'], method: 'level-up' },
      ]),
      '/pokemon-species/charizard': speciesResponse('charmeleon', 2),
      '/evolution-chain/2': {
        chain: {
          species: { name: 'charmander', url: 'https://pokeapi.co/api/v2/pokemon-species/4/' },
          evolves_to: [
            {
              species: { name: 'charmeleon', url: 'https://pokeapi.co/api/v2/pokemon-species/5/' },
              evolves_to: [
                {
                  species: { name: 'charizard', url: 'https://pokeapi.co/api/v2/pokemon-species/6/' },
                  evolves_to: [],
                },
              ],
            },
          ],
        },
      },
      '/pokemon/charmeleon': pokemonResponse(5, 'charmeleon', [
        { name: 'protect', versionGroups: ['scarlet-violet'], method: 'machine' },
      ]),
      '/pokemon-species/charmeleon': speciesResponse('charmander', 2),
      '/pokemon/charmander': pokemonResponse(4, 'charmander', []),
      '/pokemon-species/charmander': speciesResponse(null, 2),
      '/pokemon/37': pokemonResponse(37, 'vulpix', [
        { name: 'ember', versionGroups: ['scarlet-violet'], method: 'level-up' },
      ]),
      '/pokemon-species/vulpix': speciesResponse(null, 15),
    });

    const result = await fetchPokemonIdsByMove('protect', 'scarlet-violet', new Set([6, 37]));

    expect(result).toEqual(new Set([6]));
    expect(fetchPokeApiMock).not.toHaveBeenCalledWith('/pokemon/1');
    expect(fetchPokeApiMock).not.toHaveBeenCalledWith('/pokemon/7');
    expect(fetchPokeApiMock).not.toHaveBeenCalledWith('/pokemon/25');
  });
});
