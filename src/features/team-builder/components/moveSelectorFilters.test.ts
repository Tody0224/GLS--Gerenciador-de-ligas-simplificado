import { describe, expect, it } from 'vitest';
import { MoveDetail } from '../../../domain/models/pokemon';
import { filterAndSortMoves } from './moveSelectorFilters';

function move(
  name: string,
  priority: number,
  power: number | null,
  accuracy: number | null,
  type = 'normal'
): MoveDetail {
  return { id: 1, name, priority, power, accuracy, type, damageClass: 'physical', pp: 10, description: '' };
}

const moves = [
  move('alpha', 1, 40, 100),
  move('beta', 0, 100, 70),
  move('gamma', -6, null, null),
  move('zeta', 2, 40, null),
];

describe('filtros da seleção de golpes', () => {
  it('filtra prioridades positivas, normais e negativas', () => {
    expect(filterAndSortMoves(moves, 'positive', 'name').map((item) => item.name)).toEqual(['alpha', 'zeta']);
    expect(filterAndSortMoves(moves, 'neutral', 'name').map((item) => item.name)).toEqual(['beta']);
    expect(filterAndSortMoves(moves, 'negative', 'name').map((item) => item.name)).toEqual(['gamma']);
  });

  it('ordena poder e precisão nas duas direções, mantendo valores ausentes no fim', () => {
    expect(filterAndSortMoves(moves, 'all', 'power-asc').map((item) => item.name)).toEqual(['alpha', 'zeta', 'beta', 'gamma']);
    expect(filterAndSortMoves(moves, 'all', 'power-desc').map((item) => item.name)).toEqual(['beta', 'alpha', 'zeta', 'gamma']);
    expect(filterAndSortMoves(moves, 'all', 'accuracy-asc').map((item) => item.name)).toEqual(['beta', 'alpha', 'gamma', 'zeta']);
    expect(filterAndSortMoves(moves, 'all', 'accuracy-desc').map((item) => item.name)).toEqual(['alpha', 'beta', 'gamma', 'zeta']);
    expect(filterAndSortMoves(moves, 'positive', 'power-desc').map((item) => item.name)).toEqual(['alpha', 'zeta']);
    expect(moves.map((item) => item.name)).toEqual(['alpha', 'beta', 'gamma', 'zeta']);
  });

  it('agrupa golpes por tipo e os ordena por nome dentro de cada grupo', () => {
    const groupedMoves = [
      move('surf', 0, 90, 100, 'water'),
      move('tackle', 0, 40, 100, 'normal'),
      move('waterfall', 0, 80, 100, 'water'),
      move('slash', 0, 70, 100, 'normal'),
    ];

    expect(filterAndSortMoves(groupedMoves, 'all', 'type').map((item) => item.name))
      .toEqual(['slash', 'tackle', 'surf', 'waterfall']);
  });
});
