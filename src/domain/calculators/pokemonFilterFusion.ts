export function intersectCandidateIdSets(
  sets: ReadonlyArray<Set<number> | undefined | null>
): Set<number> | undefined {
  const activeSets = sets.filter((set): set is Set<number> => set instanceof Set);
  if (activeSets.length === 0) return undefined;

  const sortedBySize = [...activeSets].sort((a, b) => a.size - b.size);
  const [smallest, ...rest] = sortedBySize;
  const intersection = new Set<number>();

  if (smallest.size === 0) return intersection;

  for (const id of smallest) {
    if (rest.every((other) => other.has(id))) {
      intersection.add(id);
    }
  }

  return intersection;
}

export function shouldCheckCandidatesDirectly(
  candidatePoolSize: number | undefined,
  moveLearnerCount: number
): boolean {
  if (candidatePoolSize === undefined) return false;
  if (candidatePoolSize === 0) return true;
  if (candidatePoolSize <= moveLearnerCount) return true;
  return (
    candidatePoolSize <= 260 &&
    candidatePoolSize <= Math.max(Math.round(moveLearnerCount * 2.5), 150)
  );
}

export function buildFilterNarrowingKey(params: {
  primaryType?: string;
  secondaryType?: string;
  ability?: string;
}): string {
  const parts: string[] = [];
  if (params.primaryType) parts.push(`t1:${params.primaryType.toLowerCase()}`);
  if (params.secondaryType) parts.push(`t2:${params.secondaryType.toLowerCase()}`);
  if (params.ability) parts.push(`ab:${params.ability.toLowerCase()}`);
  return parts.join('|');
}

export function buildNarrowingSupersetKeys(params: {
  primaryType?: string;
  secondaryType?: string;
  ability?: string;
}): string[] {
  const t1 = params.primaryType ? `t1:${params.primaryType.toLowerCase()}` : '';
  const t2 = params.secondaryType ? `t2:${params.secondaryType.toLowerCase()}` : '';
  const ab = params.ability ? `ab:${params.ability.toLowerCase()}` : '';
  const candidates = [
    '',
    t1,
    t2,
    ab,
    t1 && t2 ? `${t1}|${t2}` : '',
    t1 && ab ? `${t1}|${ab}` : '',
    t2 && ab ? `${t2}|${ab}` : '',
    [t1, t2, ab].filter(Boolean).join('|'),
  ];
  return Array.from(new Set(candidates.filter((key, idx) => idx === 0 || Boolean(key))));
}
