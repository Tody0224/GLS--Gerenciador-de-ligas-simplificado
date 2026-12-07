import { expect, it } from 'vitest';
import { applyNatureSign, formatNatureEffectLabel, NATURES } from './natures';

it('altera a natureza por sinais preservando o outro lado quando possível', () => {
  expect(applyNatureSign('Adamant', 'speed', '+')).toBe('Jolly');
  expect(applyNatureSign('Adamant', 'specialAttack', '+')).toBe('Modest');
  expect(applyNatureSign('Timid', 'attack', '+')).toBe('Adamant');
  expect(applyNatureSign('Hardy', 'attack', '+')).toBe('Adamant');
  expect(applyNatureSign('Adamant', 'defense', '-')).toBe('Lonely');
  expect(applyNatureSign('Hardy', 'speed', '-')).toBe('Brave');
  expect(applyNatureSign('Jolly', 'hp', '+')).toBeNull();
});

it('ordena as naturezas pelos nomes em inglês', () => {
  const names = NATURES.map((nature) => nature.name);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  expect(names[0]).toBe('Adamant');
});

it('sinaliza os atributos modificados e as naturezas neutras', () => {
  expect(formatNatureEffectLabel(NATURES.find((nature) => nature.name === 'Adamant')!))
    .toBe('Adamant (+ATQ, -ATQ.ESP)');
  expect(formatNatureEffectLabel(NATURES.find((nature) => nature.name === 'Hardy')!))
    .toBe('Hardy (Neutra)');
});
