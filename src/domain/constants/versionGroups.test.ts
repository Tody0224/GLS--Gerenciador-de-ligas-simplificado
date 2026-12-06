import { expect, it } from 'vitest';
import { normalizeVersionGroup, resolveLatestMainlineVersionGroup } from './versionGroups';

it('prioriza Champions quando há golpes disponíveis', () => {
  expect(resolveLatestMainlineVersionGroup(['scarlet-violet', 'legends-za', 'champions']))
    .toBe('champions');
  expect(resolveLatestMainlineVersionGroup(['champions'])).toBe('champions');
  expect(resolveLatestMainlineVersionGroup(['scarlet-violet', 'legends-za']))
    .toBe('scarlet-violet');
});

it('ignora Legends e remakes, mantendo a normalização de BDSP', () => {
  expect(resolveLatestMainlineVersionGroup([
    'sword-shield', 'brilliant-diamond-and-shining-pearl', 'legends-arceus', 'legends-za',
  ])).toBe('sword-shield');
  expect(resolveLatestMainlineVersionGroup(['legends-arceus', 'sword-shield']))
    .toBe('sword-shield');
  expect(resolveLatestMainlineVersionGroup([
    'brilliant-diamond-shining-pearl', 'omega-ruby-alpha-sapphire',
    'heartgold-soulsilver', 'firered-leafgreen', 'legends-arceus', 'legends-za',
  ])).toBeNull();
  expect(resolveLatestMainlineVersionGroup(['omega-ruby-alpha-sapphire', 'x-y'])).toBe('x-y');
  expect(resolveLatestMainlineVersionGroup(['heartgold-soulsilver', 'platinum'])).toBe('platinum');
  expect(resolveLatestMainlineVersionGroup(['firered-leafgreen', 'emerald'])).toBe('emerald');
  expect(normalizeVersionGroup('brilliant-diamond-and-shining-pearl')).toBe('brilliant-diamond-shining-pearl');
});
