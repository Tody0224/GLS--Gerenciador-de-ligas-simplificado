import { describe, it, expect } from 'vitest';
import {
  EMPTY_UNIFIED_FILTER_STATE,
  normalizeSearchText,
  parseSpeedExpression,
  buildUnifiedFilterSuggestions,
  applyFilterSuggestion,
  matchesPokemonNameTerms,
  createPokemonNameMatcher,
  countActiveUnifiedFilters,
} from './unifiedPokemonFilter';

describe('unifiedPokemonFilter domain logic', () => {
  it('normalizes search text by trimming, lowercasing and removing accents', () => {
    expect(normalizeSearchText('  Água & FOGO!  ')).toBe('agua & fogo!');
    expect(normalizeSearchText('Elétrico')).toBe('eletrico');
  });

  it('parses speed expressions with operators and prefixes correctly', () => {
    expect(parseSpeedExpression('vel>=120')).toEqual({ min: 120 });
    expect(parseSpeedExpression('>100')).toEqual({ min: 101 });
    expect(parseSpeedExpression('<=55')).toEqual({ max: 55 });
    expect(parseSpeedExpression('<50')).toEqual({ max: 49 });
    expect(parseSpeedExpression('spemin:80')).toEqual({ min: 80 });
    expect(parseSpeedExpression('spemax:110')).toEqual({ max: 110 });
    expect(parseSpeedExpression('105')).toEqual({ exactNumericCandidate: 105 });
  });

  it('builds suggestions for types, abilities, moves and speed tiers', () => {
    const suggestions = buildUnifiedFilterSuggestions({
      query: 'fogo',
      state: EMPTY_UNIFIED_FILTER_STATE,
      enableAbilities: true,
      enableMoves: true,
      enableSpeedFilters: true,
    });

    const typeSuggestion = suggestions.find((s) => s.kind === 'type' && s.value === 'fire');
    expect(typeSuggestion).toBeDefined();
    expect(typeSuggestion?.label).toContain('Fogo');

    const abilitySuggestions = buildUnifiedFilterSuggestions({
      query: 'inti',
      state: EMPTY_UNIFIED_FILTER_STATE,
      allAbilities: [{ id: 1, name: 'intimidate' }],
      enableAbilities: true,
    });
    expect(abilitySuggestions.some((s) => s.kind === 'ability' && s.value === 'intimidate')).toBe(true);

    const moveSuggestions = buildUnifiedFilterSuggestions({
      query: 'golpe: trick',
      state: EMPTY_UNIFIED_FILTER_STATE,
      allMoves: [{ id: 1, name: 'trick-room' }],
      enableMoves: true,
    });
    expect(moveSuggestions.some((s) => s.kind === 'move' && s.value === 'trick-room')).toBe(true);
  });

  it('applies suggestions correctly updating unified filter state', () => {
    let state = EMPTY_UNIFIED_FILTER_STATE;

    state = applyFilterSuggestion(state, {
      id: 'type:water',
      kind: 'type',
      value: 'water',
      label: 'Água',
      subtitle: 'Tipo',
      score: 100,
    });
    expect(state.types).toEqual(['water']);

    state = applyFilterSuggestion(state, {
      id: 'type:grass',
      kind: 'type',
      value: 'grass',
      label: 'Planta',
      subtitle: 'Tipo',
      score: 100,
    });
    expect(state.types).toEqual(['water', 'grass']);

    // Max 2 types: third replaces the second
    state = applyFilterSuggestion(state, {
      id: 'type:fire',
      kind: 'type',
      value: 'fire',
      label: 'Fogo',
      subtitle: 'Tipo',
      score: 100,
    });
    expect(state.types).toEqual(['water', 'fire']);

    state = applyFilterSuggestion(state, {
      id: 'ab:drizzle',
      kind: 'ability',
      value: 'drizzle',
      label: 'Drizzle',
      subtitle: 'Hab',
      score: 100,
    });
    expect(state.abilities).toEqual(['drizzle']);

    state = applyFilterSuggestion(state, {
      id: 'mv:scald',
      kind: 'move',
      value: 'scald',
      label: 'Scald',
      subtitle: 'Golpe',
      score: 100,
    });
    expect(state.moves).toEqual(['scald']);

    state = applyFilterSuggestion(state, {
      id: 'speed-min:100',
      kind: 'speed_min',
      value: 100,
      label: 'Vel >= 100',
      subtitle: 'Velocidade',
      score: 100,
    });
    expect(state.minBaseSpeed).toBe(100);

    expect(countActiveUnifiedFilters(state)).toBe(5);
  });

  it('matches pokemon name and id terms', () => {
    const poke = { id: 6, name: 'charizard' };
    const altForm = { id: 10258, dexNumber: 978, name: 'tatsugiri-droopy' };

    expect(matchesPokemonNameTerms(poke, [], 'char')).toBe(true);
    expect(matchesPokemonNameTerms(poke, [], '6')).toBe(true);
    expect(matchesPokemonNameTerms(poke, [], '#6')).toBe(true);
    expect(matchesPokemonNameTerms(poke, ['charizard'], '')).toBe(true);
    expect(matchesPokemonNameTerms(poke, ['blastoise'], '')).toBe(false);
    expect(matchesPokemonNameTerms(altForm, [], '978')).toBe(true);
    expect(matchesPokemonNameTerms(altForm, [], '#978')).toBe(true);
  });

  it('createPokemonNameMatcher creates a reusable matcher for large arrays', () => {
    const matcher = createPokemonNameMatcher(['char'], '');
    expect(matcher({ id: 6, name: 'charizard' })).toBe(true);
    expect(matcher({ id: 4, name: 'charmander' })).toBe(true);
    expect(matcher({ id: 1, name: 'bulbasaur' })).toBe(false);
  });
});
