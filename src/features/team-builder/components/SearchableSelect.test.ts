import { expect, it } from 'vitest';
import { filterSearchableOptions, findSearchableOption } from './SearchableSelect';

const sampleTypes = [
  { value: 'fire', label: 'Fogo', aliases: ['Fire'] },
  { value: 'fighting', label: 'Lutador', aliases: ['Fighting'] },
  { value: 'water', label: 'Água', aliases: ['Water'] },
  { value: 'electric', label: 'Elétrico', aliases: ['Electric'] },
  { value: 'ghost', label: 'Fantasma', aliases: ['Ghost'] },
];

it('reconhece rótulos e aliases sem diferenciar acentos ou maiúsculas', () => {
  expect(findSearchableOption(sampleTypes, 'eleTRICO')?.value).toBe('electric');
  expect(findSearchableOption(sampleTypes, 'ELECTRIC')?.value).toBe('electric');
  expect(findSearchableOption(sampleTypes, 'ele')).toBeUndefined();
  expect(findSearchableOption(sampleTypes, '')).toBeUndefined();
});

it('filtra sugestões de autocompletar em português e inglês', () => {
  expect(filterSearchableOptions(sampleTypes, 'fi').map((o) => o.value)).toEqual([
    'fire',
    'fighting',
  ]);
  expect(filterSearchableOptions(sampleTypes, 'wat').map((o) => o.value)).toEqual(['water']);
  expect(filterSearchableOptions(sampleTypes, 'gho').map((o) => o.value)).toEqual(['ghost']);
  expect(filterSearchableOptions(sampleTypes, 'agu').map((o) => o.value)).toEqual(['water']);
  expect(filterSearchableOptions(sampleTypes, 'ele').map((o) => o.value)).toEqual(['electric']);
});
