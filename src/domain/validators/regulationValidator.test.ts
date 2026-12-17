import { describe, it, expect } from 'vitest';
import { isPokemonAllowedInRegulation, isPokemonEligibleByMechanics } from './regulationValidator';
import { Regulation } from '../models/regulation';

describe('regulationValidator mechanics and rules', () => {
  const baseRegulation: Regulation = {
    id: 'reg-1',
    name: 'VGC Standard',
    description: 'VGC rules',
    generation: 9,
    versionGroup: 'scarlet-violet',
    battleFormat: 'doubles',
    ruleType: 'allow_all_except_banned',
    allowedPokemonIds: [],
    bannedPokemonIds: [25], // Pikachu banned
    allowedMechanics: ['mega'], // Only Mega allowed, G-Max disallowed
    updatedAt: new Date().toISOString(),
  };

  it('correctly validates mechanic eligibility for Mega and G-Max', () => {
    // Mega evolution allowed
    expect(isPokemonEligibleByMechanics('charizard-mega-x', baseRegulation)).toBe(true);
    // G-Max disallowed
    expect(isPokemonEligibleByMechanics('charizard-gmax', baseRegulation)).toBe(false);
    // Normal pokemon allowed
    expect(isPokemonEligibleByMechanics('bulbasaur', baseRegulation)).toBe(true);
  });

  it('respects allowedMechanics and banned list in isPokemonAllowedInRegulation', () => {
    // Pikachu is manually banned
    expect(isPokemonAllowedInRegulation(25, baseRegulation, 'pikachu')).toBe(false);
    // Charizard G-Max is disallowed by mechanics
    expect(isPokemonAllowedInRegulation(6, baseRegulation, 'charizard-gmax')).toBe(false);
    // Bulbasaur is allowed
    expect(isPokemonAllowedInRegulation(1, baseRegulation, 'bulbasaur')).toBe(true);
  });
});
