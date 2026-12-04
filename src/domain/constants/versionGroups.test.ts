import { expect, it } from 'vitest';
import { normalizeVersionGroup, resolveLatestMainlineVersionGroup } from './versionGroups';

it('ignora Legends Z-A e aceita a grafia antiga de BDSP na Pokédex Nacional', () => {
  expect(resolveLatestMainlineVersionGroup(['sword-shield', 'legends-arceus', 'scarlet-violet', 'legends-za']))
    .toBe('scarlet-violet');
  expect(resolveLatestMainlineVersionGroup(['legends-za', 'sword-shield']))
    .toBe('sword-shield');
  expect(resolveLatestMainlineVersionGroup(['legends-za'])).toBeNull();
  expect(resolveLatestMainlineVersionGroup(['sword-shield', 'brilliant-diamond-and-shining-pearl']))
    .toBe('brilliant-diamond-shining-pearl');
  expect(normalizeVersionGroup('brilliant-diamond-and-shining-pearl')).toBe('brilliant-diamond-shining-pearl');
  expect(resolveLatestMainlineVersionGroup(['champions'])).toBeNull();
});
