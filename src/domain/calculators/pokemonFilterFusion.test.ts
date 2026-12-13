import { describe, expect, it } from 'vitest';
import {
  buildFilterNarrowingKey,
  intersectCandidateIdSets,
  shouldCheckCandidatesDirectly,
} from './pokemonFilterFusion';

describe('pokemonFilterFusion', () => {
  it('intersects candidate sets starting from the smallest set', () => {
    const typeA = new Set([1, 4, 7, 25, 150]);
    const typeB = new Set([4, 25, 150, 448]);
    const ability = new Set([25, 448]);

    const result = intersectCandidateIdSets([typeA, undefined, typeB, ability]);
    expect(result).toEqual(new Set([25]));
  });

  it('returns undefined when no candidate sets are active', () => {
    expect(intersectCandidateIdSets([undefined, null])).toBeUndefined();
  });

  it('returns an empty set immediately if any active filter set is empty', () => {
    const nonEmpty = new Set([1, 2, 3]);
    const empty = new Set<number>();
    expect(intersectCandidateIdSets([nonEmpty, empty])).toEqual(new Set());
  });

  it('chooses direct candidate inspection when narrowed pool is smaller or bounded vs move learners', () => {
    expect(shouldCheckCandidatesDirectly(undefined, 900)).toBe(false);
    expect(shouldCheckCandidatesDirectly(0, 900)).toBe(true);
    expect(shouldCheckCandidatesDirectly(90, 950)).toBe(true);
    expect(shouldCheckCandidatesDirectly(220, 950)).toBe(true);
    expect(shouldCheckCandidatesDirectly(800, 18)).toBe(false);
  });

  it('builds a deterministic narrowing cache key regardless of empty values', () => {
    expect(
      buildFilterNarrowingKey({ primaryType: 'Fire', secondaryType: '', ability: 'Blaze' })
    ).toBe('t1:fire|ab:blaze');
    expect(buildFilterNarrowingKey({})).toBe('');
  });
});
