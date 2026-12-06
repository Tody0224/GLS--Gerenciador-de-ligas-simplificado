import { describe, expect, it } from 'vitest';
import { NATIONAL_DEX_VERSION_GROUP } from '../constants/versionGroups';
import { PokemonDetail, PokemonMoveLearnDetail } from '../models/pokemon';
import { Regulation } from '../models/regulation';
import { CompetitiveTeam } from '../models/team';
import { validateTeamAgainstRegulation } from './teamValidator';

const stats = { hp: 0, attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 };
const regulation: Regulation = {
  id: 'national',
  name: 'National Dex',
  description: '',
  generation: 9,
  versionGroup: NATIONAL_DEX_VERSION_GROUP,
  battleFormat: 'singles',
  ruleType: 'allow_all_except_banned',
  allowedPokemonIds: [],
  bannedPokemonIds: [],
  updatedAt: '',
};
const team: CompetitiveTeam = {
  id: 'team',
  name: 'Team',
  regulationId: regulation.id,
  updatedAt: '',
  members: [{
    slot: 1,
    pokemonId: 208,
    speciesName: 'steelix',
    level: 50,
    heldItem: null,
    ability: '',
    isHiddenAbility: false,
    nature: '',
    evs: stats,
    ivs: stats,
    moves: ['iron-tail'],
  }],
};

function validateMoves(moves: PokemonMoveLearnDetail[]) {
  const steelix: PokemonDetail = {
    id: 208,
    name: 'steelix',
    types: [],
    abilities: [],
    baseStats: stats,
    spriteUrl: '',
    artworkUrl: '',
    moves,
  };
  return validateTeamAgainstRegulation(team, regulation, { 208: steelix });
}

function move(moveName: string, versionGroup: string): PokemonMoveLearnDetail {
  return { moveName, versionGroup, learnMethod: 'level-up', levelLearnedAt: 1 };
}

describe('validação de golpes da Pokédex Nacional', () => {
  it('usa BDSP em vez de Legends e reconhece a grafia alternativa do grupo', () => {
    expect(validateMoves([
      move('iron-tail', 'brilliant-diamond-and-shining-pearl'),
      move('other-move', 'legends-arceus'),
      move('other-move', 'legends-za'),
    ])).toEqual([]);
  });

  it('prioriza Champions, sem aceitar golpes exclusivos de jogos anteriores', () => {
    const issues = validateMoves([
      move('iron-tail', 'scarlet-violet'),
      move('other-move', 'champions'),
    ]);
    expect(issues).toEqual([
      expect.objectContaining({ severity: 'error', message: expect.stringContaining('champions') }),
    ]);
  });

  it('avisa quando há golpes apenas em jogos Legends', () => {
    const issues = validateMoves([move('iron-tail', 'legends-arceus')]);
    expect(issues).toEqual([
      expect.objectContaining({ severity: 'warning', message: expect.stringContaining('indisponível') }),
    ]);
  });
});
