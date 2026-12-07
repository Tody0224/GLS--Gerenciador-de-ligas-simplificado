import { expect, it } from 'vitest';
import { findSearchableOption } from './SearchableSelect';

it('reconhece rótulos e aliases sem diferenciar acentos ou maiúsculas', () => {
  const options = [{ value: 'electric', label: 'Elétrico', aliases: ['electric'] }];
  expect(findSearchableOption(options, 'eleTRICO')?.value).toBe('electric');
  expect(findSearchableOption(options, 'ELECTRIC')?.value).toBe('electric');
  expect(findSearchableOption(options, 'ele')).toBeUndefined();
  expect(findSearchableOption(options, '')).toBeUndefined();
});
