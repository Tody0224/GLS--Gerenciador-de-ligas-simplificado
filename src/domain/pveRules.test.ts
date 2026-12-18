import { describe, expect, it } from 'vitest';
import {
  evaluateTeamForPvEFormat,
  formatDailyDatePtBr,
  formatScoreNumber,
} from './pveRules';
import type { CompetitiveTeam, TeamMember } from './models/team';

function makeMember(
  partial: Partial<TeamMember> & { pokemonId: number; speciesName: string; slot?: number }
): TeamMember {
  return {
    slot: partial.slot ?? 0,
    pokemonId: partial.pokemonId,
    speciesName: partial.speciesName,
    ability: partial.ability ?? 'intimidate',
    isHiddenAbility: partial.isHiddenAbility ?? false,
    heldItem: partial.heldItem ?? null,
    nature: partial.nature ?? 'Adamant',
    level: partial.level ?? 50,
    evs: partial.evs ?? { hp: 0, attack: 252, defense: 0, specialAttack: 0, specialDefense: 4, speed: 252 },
    ivs: partial.ivs ?? { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
    moves: partial.moves ?? ['protect', 'tackle'],
  };
}

function makeTeam(members: (TeamMember | null)[]): CompetitiveTeam {
  return {
    id: 'team-1',
    name: 'Equipe Teste',
    regulationId: 'reg-1',
    members,
    updatedAt: '2026-12-17T00:00:00.000Z',
  };
}

describe('pveRules', () => {
  it('valida tamanho mínimo, Species Clause e Item Clause em VGC', () => {
    const validDoubles = makeTeam([
      makeMember({ slot: 0, pokemonId: 727, speciesName: 'Incineroar', heldItem: 'Sitrus Berry' }),
      makeMember({ slot: 1, pokemonId: 812, speciesName: 'Rillaboom', heldItem: 'Assault Vest' }),
      makeMember({ slot: 2, pokemonId: 987, speciesName: 'Flutter Mane', heldItem: 'Booster Energy' }),
      makeMember({ slot: 3, pokemonId: 641, speciesName: 'Tornadus', heldItem: 'Covert Cloak' }),
      null,
      null,
    ]);
    expect(evaluateTeamForPvEFormat(validDoubles, 'doubles').eligible).toBe(true);

    const dupItemDoubles = makeTeam([
      makeMember({ slot: 0, pokemonId: 727, speciesName: 'Incineroar', heldItem: 'Leftovers' }),
      makeMember({ slot: 1, pokemonId: 812, speciesName: 'Rillaboom', heldItem: 'Leftovers' }),
      makeMember({ slot: 2, pokemonId: 987, speciesName: 'Flutter Mane', heldItem: 'Focus Sash' }),
      makeMember({ slot: 3, pokemonId: 641, speciesName: 'Tornadus', heldItem: 'Covert Cloak' }),
      null,
      null,
    ]);
    const dupItemRes = evaluateTeamForPvEFormat(dupItemDoubles, 'doubles');
    expect(dupItemRes.eligible).toBe(false);
    expect(dupItemRes.issues.some((i) => i.includes('Item Clause'))).toBe(true);

    const tooSmallDoubles = makeTeam([
      makeMember({ slot: 0, pokemonId: 727, speciesName: 'Incineroar', heldItem: 'Leftovers' }),
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(evaluateTeamForPvEFormat(tooSmallDoubles, 'doubles').eligible).toBe(false);
    expect(evaluateTeamForPvEFormat(tooSmallDoubles, 'singles').eligible).toBe(true);
  });

  it('formata data pt-BR e pontuação corretamente', () => {
    expect(formatDailyDatePtBr('2026-12-17')).toBe('17/12/2026');
    expect(formatScoreNumber(2140)).toBe('2.140');
  });
});
