import { expect, it } from 'vitest';
import { formatNatureLabel, NATURES } from './natures';

it('ordena pelos nomes portugueses sem alterar os identificadores Showdown', () => {
  const labels = NATURES.map(formatNatureLabel);
  expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  expect(labels).toContain('Alegre (Jolly)');
});
