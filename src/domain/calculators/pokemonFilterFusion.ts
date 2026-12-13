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
  return moveLearnerCount > 180 && candidatePoolSize <= 240;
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
