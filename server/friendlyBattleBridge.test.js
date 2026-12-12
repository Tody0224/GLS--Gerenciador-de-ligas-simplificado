import { describe, expect, it } from 'vitest';
import { DEFAULT_DOUBLES_CUSTOM_RULES_LIST, ShowdownBridge } from './showdownBridge.js';

function makeValidDoublesTeam(membersOverride = null) {
  const base = membersOverride || [
    { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
    { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
    { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
    { pokemonId: 445, speciesName: 'garchomp', heldItem: 'focus-sash' },
  ];
  return {
    id: 't-1',
    name: 'Equipe Teste',
    members: base.map((m, idx) => ({
      slot: idx + 1,
      pokemonId: m.pokemonId,
      speciesName: m.speciesName,
      heldItem: m.heldItem,
      ability: null,
      nature: 'adamant',
      level: 50,
      moves: ['protect', 'tackle'],
      ivs: { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
      evs: { hp: 4, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
    })),
  };
}

describe('ShowdownBridge friendly battle rules and regulations', () => {
  it('defaults to Doubles with existing default custom rules', () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });

    const session = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      teamSnapshot: makeValidDoublesTeam(),
    });

    expect(session.battleFormat).toBe('doubles');
    expect(session.customRules).toEqual(DEFAULT_DOUBLES_CUSTOM_RULES_LIST);
    expect(session.format).toMatch(/^gen9doublescustomgame@@@/);
    expect(session.regulationName).toBeNull();
  });

  it('enforces regulation bans on both challenger and accepter and validates custom rules', () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });

    const regulationSnapshot = {
      id: 'reg-no-mewtwo',
      name: 'Sem Mewtwo',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'allow_all_except_banned',
      allowedPokemonIds: [],
      bannedPokemonIds: [150],
    };

    expect(() =>
      bridge.createFriendlyBattle({
        challenger: { id: 'u1', username: 'Ash' },
        target: { id: 'u2', username: 'Gary' },
        battleFormat: 'doubles',
        customRules: ['Species Clause', 'Invalid Showdown Rule XYZ'],
        teamSnapshot: makeValidDoublesTeam(),
      })
    ).toThrow(/Regra customizada inválida/i);

    expect(() =>
      bridge.createFriendlyBattle({
        challenger: { id: 'u1', username: 'Ash' },
        target: { id: 'u2', username: 'Gary' },
        battleFormat: 'doubles',
        regulationSnapshot,
        teamSnapshot: makeValidDoublesTeam([
          { pokemonId: 150, speciesName: 'mewtwo', heldItem: 'life-orb' },
          { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
          { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
          { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
        ]),
      })
    ).toThrow(/mewtwo/i);

    const invite = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      battleFormat: 'doubles',
      customRules: ['Species Clause', 'Item Clause = 1', 'Sleep Clause Mod', 'Picked Team Size = 4'],
      regulationSnapshot,
      teamSnapshot: makeValidDoublesTeam(),
    });

    expect(invite.regulationName).toBe('Sem Mewtwo');
    expect(invite.customRules).toContain('Sleep Clause Mod');

    expect(() =>
      bridge.acceptFriendlyBattle({
        inviteId: invite.id,
        userId: 'u2',
        teamSnapshot: makeValidDoublesTeam([
          { pokemonId: 150, speciesName: 'mewtwo', heldItem: 'life-orb' },
          { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
          { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
          { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
        ]),
      })
    ).toThrow(/mewtwo/i);

    const accepted = bridge.acceptFriendlyBattle({
      inviteId: invite.id,
      userId: 'u2',
      teamSnapshot: makeValidDoublesTeam(),
    });
    expect(accepted.status).toBe('ready');
  });
});
