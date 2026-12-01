import { TopCutSize, TournamentMatch } from '../models/tournament';
import { SwissStandingRow } from './swissEngine';

/**
 * Gera a ordem padrão de confrontos por seed para qualquer potência de 2 (2, 4, 8, 16):
 * - Top 2:  [1 vs 2]
 * - Top 4:  [1 vs 4, 2 vs 3]
 * - Top 8:  [1 vs 8, 4 vs 5, 2 vs 7, 3 vs 6]
 * - Top 16: [1 vs 16, 8 vs 9, 4 vs 13, 5 vs 12, 2 vs 15, 7 vs 10, 3 vs 14, 6 vs 11]
 */
function buildSeedOrder(size: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < size) {
    const nextSum = seeds.length * 2 + 1;
    const expanded: number[] = [];
    for (const s of seeds) {
      expanded.push(s, nextSum - s);
    }
    seeds = expanded;
  }
  return seeds;
}

function getRoundLabel(matchesInRound: number): string {
  if (matchesInRound === 1) return 'Final';
  if (matchesInRound === 2) return 'Semifinal';
  if (matchesInRound === 4) return 'Quartas de Final';
  if (matchesInRound === 8) return 'Oitavas de Final';
  return `Fase Eliminatória (${matchesInRound * 2})`;
}

/**
 * Monta a árvore eliminatória do Top Cut (Top 2, Top 4, Top 8 ou Top 16)
 * com cruzamento oficial por seed da Fase Suíça.
 */
export function generateTopCutBracket(
  standings: SwissStandingRow[],
  topCutSize: TopCutSize
): TournamentMatch[] {
  const effectiveSize: TopCutSize =
    standings.length < 4 ? 2 : topCutSize;

  const qualifiers = standings.slice(0, effectiveSize);
  const seedOrder = buildSeedOrder(effectiveSize);
  const totalRounds = Math.log2(effectiveSize);

  const roundsMatrix: TournamentMatch[][] = [];

  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = effectiveSize / Math.pow(2, r);
    const label = getRoundLabel(matchCount);
    const roundMatches: TournamentMatch[] = [];

    for (let idx = 0; idx < matchCount; idx++) {
      let playerAId: string | null = null;
      let playerBId: string | null = null;

      if (r === 1) {
        const seedA = seedOrder[idx * 2];
        const seedB = seedOrder[idx * 2 + 1];
        playerAId = qualifiers[seedA - 1]?.participant.userId ?? null;
        playerBId = qualifiers[seedB - 1]?.participant.userId ?? null;
      }

      roundMatches.push({
        id: crypto.randomUUID(),
        phase: 'top_cut',
        round: r,
        roundLabel: label,
        matchIndex: idx,
        playerAId,
        playerBId,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        isBye: false,
        isCompleted: false,
        nextMatchId: null,
        nextMatchSlot: null,
      });
    }

    roundsMatrix.push(roundMatches);
  }

  // Conecta cada partida ao confronto da rodada seguinte
  for (let r = 0; r < roundsMatrix.length - 1; r++) {
    const currentRound = roundsMatrix[r];
    const nextRound = roundsMatrix[r + 1];

    currentRound.forEach((match, idx) => {
      const targetNext = nextRound[Math.floor(idx / 2)];
      if (targetNext) {
        match.nextMatchId = targetNext.id;
        match.nextMatchSlot = idx % 2 === 0 ? 'A' : 'B';
      }
    });
  }

  return roundsMatrix.flat();
}

/**
 * Registra o resultado de uma partida do Top Cut e propaga o vencedor
 * automaticamente para toda a árvore eliminatória subsequente.
 */
export function propagateTopCutMatchResult(
  allMatches: TournamentMatch[],
  matchId: string,
  scoreA: number,
  scoreB: number,
  winnerId: string
): { updatedMatches: TournamentMatch[]; championUserId: string | null } {
  const nextMatches = allMatches.map((m) => ({ ...m }));
  const target = nextMatches.find((m) => m.id === matchId);
  if (!target) {
    return { updatedMatches: allMatches, championUserId: null };
  }

  target.scoreA = scoreA;
  target.scoreB = scoreB;
  target.winnerId = winnerId;
  target.isCompleted = true;

  // Propaga para a próxima partida e limpa resultados dependentes em cascata caso haja correção
  let cursor: TournamentMatch = target;
  let isFirstStep = true;

  while (cursor.nextMatchId && cursor.nextMatchSlot) {
    const nextMatch = nextMatches.find((m) => m.id === cursor.nextMatchId);
    if (!nextMatch) break;

    if (isFirstStep) {
      if (cursor.nextMatchSlot === 'A') {
        nextMatch.playerAId = winnerId;
      } else {
        nextMatch.playerBId = winnerId;
      }
      isFirstStep = false;
    } else {
      if (cursor.nextMatchSlot === 'A') {
        nextMatch.playerAId = null;
      } else {
        nextMatch.playerBId = null;
      }
    }

    if (nextMatch.isCompleted) {
      nextMatch.isCompleted = false;
      nextMatch.winnerId = null;
      nextMatch.scoreA = 0;
      nextMatch.scoreB = 0;
    }

    cursor = nextMatch;
  }

  if (!target.nextMatchId) {
    return { updatedMatches: nextMatches, championUserId: winnerId };
  }

  return { updatedMatches: nextMatches, championUserId: null };
}
