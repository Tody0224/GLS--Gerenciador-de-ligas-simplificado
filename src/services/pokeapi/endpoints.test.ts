import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({
  fetchPokeApi: vi.fn(),
}));

import { fetchPokeApi } from './client';
import {
  fetchPokemonDetail,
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
  it('inherits an ancestor move only for version groups supported by the Pokémon', async () => {
    mockApi({
      '/pokemon/swellow': pokemonResponse(
        277,
        'swellow',
        [{ name: 'aerial-ace', versionGroups: ['scarlet-violet'] }]
      ),
      '/pokemon-species/swellow': speciesResponse('taillow', 101),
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
});
