import { MoveDetail } from '../../../domain/models/pokemon';

export type MovePriorityFilter = 'all' | 'positive' | 'neutral' | 'negative';
export type MoveSort = 'name' | 'type' | 'power-asc' | 'power-desc' | 'accuracy-asc' | 'accuracy-desc';

export function filterAndSortMoves(
  moves: MoveDetail[],
  priority: MovePriorityFilter,
  order: MoveSort
): MoveDetail[] {
  const filtered = moves.filter((move) =>
    priority === 'all' ||
    (priority === 'positive' && move.priority > 0) ||
    (priority === 'neutral' && move.priority === 0) ||
    (priority === 'negative' && move.priority < 0)
  );

  if (order === 'name') return filtered;
  if (order === 'type') {
    return filtered.sort((a, b) =>
      a.type.localeCompare(b.type) || a.name.localeCompare(b.name)
    );
  }
  const field = order.startsWith('power') ? 'power' : 'accuracy';
  const direction = order.endsWith('asc') ? 1 : -1;
  return filtered.sort((a, b) => {
    const first = a[field];
    const second = b[field];
    if (first === null) return second === null ? a.name.localeCompare(b.name) : 1;
    if (second === null) return -1;
    return (first - second) * direction || a.name.localeCompare(b.name);
  });
}
