import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DOUBLES_CUSTOM_RULES,
  formatFriendlyBattleSummaryLabel,
  getDefaultRulesForFormat,
  getFriendlyChallengeOfflineError,
  isDefaultDoublesRules,
  isTrainerOnline,
  mergePresetAndExtraRules,
  parseCustomRulesList,
  sortFriendsByOnlineAndName,
  splitCustomRulesByPreset,
  validateTeamForFriendlyCustomRules,
  validateTeamForFriendlyRegulation,
} from './friendlyBattleRules';
import { CompetitiveTeam } from './models/team';

function makeTeam(
  members: Array<{ pokemonId: number; speciesName: string; heldItem: string | null }>
): CompetitiveTeam {
  return {
    id: 'team-1',
    name: 'Minha Equipe',
    regulationId: 'reg-1',
    members: members.map((m, idx) => ({
      slot: idx + 1,
      pokemonId: m.pokemonId,
      speciesName: m.speciesName,
      spriteUrl: '',
      types: ['normal'],
      ability: 'static',
      isHiddenAbility: false,
      heldItem: m.heldItem,
      nature: 'adamant',
      level: 50,
      gender: undefined,
      shiny: false,
      teraType: null,
      moves: ['protect'],
      ivs: { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
      evs: { hp: 0, attack: 252, defense: 0, specialAttack: 0, specialDefense: 4, speed: 252 },
    })),
    updatedAt: '',
  };
}

describe('friendlyBattleRules', () => {
  it('preserves and recognizes default Doubles rules', () => {
    const defaults = getDefaultRulesForFormat('doubles');
    expect(defaults).toEqual([...DEFAULT_DOUBLES_CUSTOM_RULES]);
    expect(isDefaultDoublesRules('doubles', defaults)).toBe(true);
    expect(isDefaultDoublesRules('singles', defaults)).toBe(false);
    expect(
      formatFriendlyBattleSummaryLabel({ battleFormat: 'doubles', customRules: defaults })
    ).toBe('Doubles Custom');
  });

  it('parses, deduplicates, splits presets, and merges extra rules', () => {
    const parsed = parseCustomRulesList(
      'Species Clause, sleep clause mod\nSpecies Clause, Cancel Mod'
    );
    expect(parsed).toEqual(['Species Clause', 'sleep clause mod', 'Cancel Mod']);

    const { presetRules, extraRulesText } = splitCustomRulesByPreset(parsed);
    expect(presetRules).toEqual(['Species Clause', 'Sleep Clause Mod']);
    expect(extraRulesText).toBe('Cancel Mod');

    const merged = mergePresetAndExtraRules(presetRules, 'Cancel Mod, OHKO Clause');
    expect(merged).toEqual([
      'Species Clause',
      'Sleep Clause Mod',
      'Cancel Mod',
      'OHKO Clause',
    ]);
  });

  it('rejects banned or unlisted Pokemon against regulation', () => {
    const team = makeTeam([
      { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
      { pokemonId: 150, speciesName: 'mewtwo', heldItem: 'life-orb' },
    ]);

    const banListErrors = validateTeamForFriendlyRegulation(team, {
      name: 'Sem Lendários',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'allow_all_except_banned',
      allowedPokemonIds: [],
      bannedPokemonIds: [150],
    });
    expect(banListErrors).toHaveLength(1);
    expect(banListErrors[0]).toMatch(/mewtwo/i);

    const onlySelectedErrors = validateTeamForFriendlyRegulation(team, {
      name: 'Só Pikachu',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'only_selected',
      allowedPokemonIds: [25],
      bannedPokemonIds: [],
    });
    expect(onlySelectedErrors).toHaveLength(1);
    expect(onlySelectedErrors[0]).toMatch(/mewtwo/i);
  });

  it('detects species/item duplicates and picked team size for custom rules', () => {
    const team = makeTeam([
      { pokemonId: 25, speciesName: 'pikachu', heldItem: 'focus-sash' },
      { pokemonId: 25, speciesName: 'pikachu', heldItem: 'focus-sash' },
    ]);

    const errors = validateTeamForFriendlyCustomRules(team, [...DEFAULT_DOUBLES_CUSTOM_RULES]);
    expect(errors).toHaveLength(3);
  });

  it('resolves online status and sorts online friends first while keeping offline friends listed', () => {
    const users = [
      { id: 'u1', isOnline: true },
      { id: 'u2', isOnline: false },
      { id: 'u3' },
    ];
    const onlineIds = ['u1', 'u3'];

    expect(isTrainerOnline('u1', onlineIds, users, 'me')).toBe(true);
    expect(isTrainerOnline('u2', onlineIds, users, 'me')).toBe(false);
    expect(isTrainerOnline('u3', onlineIds, users, 'me')).toBe(true);
    expect(isTrainerOnline('me', [], users, 'me')).toBe(true);

    const friends = [
      { userId: 'u2', username: 'ana' },
      { userId: 'u3', username: 'carlos' },
      { userId: 'u4', username: 'bruno' },
      { userId: 'u1', username: 'zeca' },
    ];

    const sorted = sortFriendsByOnlineAndName(friends, (id) =>
      isTrainerOnline(id, onlineIds, users, 'me')
    );

    expect(sorted.map((f) => f.username)).toEqual(['carlos', 'zeca', 'ana', 'bruno']);
    expect(getFriendlyChallengeOfflineError('cynthia')).toBe(
      'cynthia está offline no momento. Só é possível desafiar treinadores online.'
    );
  });
});
