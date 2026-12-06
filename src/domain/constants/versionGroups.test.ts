import { expect, it } from 'vitest';
import { normalizeVersionGroup, resolveLatestMainlineVersionGroup } from './versionGroups';

it('prioriza Champions quando há golpes disponíveis', () => {
  expect(resolveLatestMainlineVersionGroup(['scarlet-violet', 'legends-za', 'champions']))
    .toBe('champions');
  expect(resolveLatestMainlineVersionGroup(['champions'])).toBe('champions');
  expect(resolveLatestMainlineVersionGroup(['scarlet-violet', 'legends-za']))
    .toBe('scarlet-violet');
});

it('ignora ambos os Legends e aceita a grafia antiga de BDSP', () => {
  expect(resolveLatestMainlineVersionGroup([
    'sword-shield', 'brilliant-diamond-and-shining-pearl', 'legends-arceus', 'legends-za',
  ])).toBe('brilliant-diamond-shining-pearl');
  expect(resolveLatestMainlineVersionGroup(['legends-arceus', 'sword-shield']))
    .toBe('sword-shield');
  expect(resolveLatestMainlineVersionGroup(['legends-arceus', 'legends-za'])).toBeNull();
  expect(normalizeVersionGroup('brilliant-diamond-and-shining-pearl')).toBe('brilliant-diamond-shining-pearl');
});
