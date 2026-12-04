import { expect, it } from 'vitest';
import { formatNatureEffectLabel, formatNatureLabel, NATURES } from './natures';

it('ordena pelos nomes portugueses sem alterar os identificadores Showdown', () => {
  const labels = NATURES.map(formatNatureLabel);
  expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  expect(labels).toContain('Alegre (Jolly)');
});

it('sinaliza os atributos modificados e as naturezas neutras', () => {
  expect(formatNatureEffectLabel(NATURES.find((nature) => nature.name === 'Adamant')!))
    .toBe('Adamant (+ATQ, -ATQ.ESP)');
  expect(formatNatureEffectLabel(NATURES.find((nature) => nature.name === 'Hardy')!))
    .toBe('Hardy (Neutra)');
});
