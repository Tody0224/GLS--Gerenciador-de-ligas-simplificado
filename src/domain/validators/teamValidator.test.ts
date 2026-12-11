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

function validateMoves(moves: PokemonMoveLearnDetail[], versionGroup = NATIONAL_DEX_VERSION_GROUP) {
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
  return validateTeamAgainstRegulation(team, { ...regulation, versionGroup }, { 208: steelix });
}

function move(moveName: string, versionGroup: string): PokemonMoveLearnDetail {
  return { moveName, versionGroup, learnMethod: 'level-up', levelLearnedAt: 1 };
}

describe('validação de golpes da Pokédex Nacional', () => {
  it('ignora BDSP na National Dex, mas mantém a seleção direta e sua grafia alternativa', () => {
    expect(validateMoves([
      move('iron-tail', 'brilliant-diamond-and-shining-pearl'),
      move('other-move', 'sword-shield'),
      move('other-move', 'legends-arceus'),
    ])).toEqual([expect.objectContaining({ severity: 'error', message: expect.stringContaining('sword-shield') })]);
    expect(validateMoves([
      move('iron-tail', 'brilliant-diamond-and-shining-pearl'),
    ], 'brilliant-diamond-shining-pearl')).toEqual([]);
    expect(validateMoves([move('iron-tail', 'brilliant-diamond-shining-pearl')]))
      .toEqual([expect.objectContaining({ severity: 'warning', message: expect.stringContaining('indisponível') })]);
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

  it('bloqueia Pokémon e itens duplicados em regulações Doubles (Species Clause e Item Clause)', () => {
    const doublesReg: Regulation = { ...regulation, battleFormat: 'doubles' };
    const dupTeam: CompetitiveTeam = {
      ...team,
      members: [
        { ...team.members[0]!, slot: 1, pokemonId: 25, speciesName: 'pikachu', heldItem: 'leftovers' },
        { ...team.members[0]!, slot: 2, pokemonId: 25, speciesName: 'pikachu', heldItem: 'leftovers' },
      ],
    };
    const issues = validateTeamAgainstRegulation(dupTeam, doublesReg);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ severity: 'error', message: expect.stringContaining('Species Clause') }),
        expect.objectContaining({ severity: 'error', message: expect.stringContaining('Item Clause') }),
      ])
    );
  });
});
