import {
  SeriesFormat,
  TopCutSize,
  TournamentMatch,
  TournamentParticipant,
} from '../models/tournament';

export interface SwissStandingRow {
  rank: number;
  participant: TournamentParticipant;
  matchPoints: number;
  wins: number;
  losses: number;
  ties: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;
  matchWinPercentage: number;
  omwPercentage: number;
}

/**
 * Sugere o número ideal de rodadas da Fase Suíça conforme a quantidade de inscritos:
 * - 4 a 8 jogadores -> 3 rodadas
 * - 9 a 16 jogadores -> 4 rodadas
 * - 17+ jogadores -> 5 rodadas
 */
export function suggestSwissRounds(participantCount: number): number {
  if (participantCount <= 2) return 1;
  if (participantCount <= 4) return 2;
  if (participantCount <= 8) return 3;
  if (participantCount <= 16) return 4;
  if (participantCount <= 32) return 5;
  return 6;
}

/**
 * Calcula automaticamente o tamanho ideal do chaveamento final (Top Cut)
 * a partir da quantidade de jogadores no campeonato:
 * - 2 a 3 jogadores -> Top 2 (Final direta)
 * - 4 a 11 jogadores -> Top 4 (Semifinais + Final)
 * - 12 a 24 jogadores -> Top 8 (Quartas + Semifinais + Final)
 * - 25+ jogadores -> Top 16 (Oitavas + Quartas + Semifinais + Final)
 */
export function suggestTopCutSize(participantCount: number): TopCutSize {
  if (participantCount <= 3) return 2;
  if (participantCount <= 11) return 4;
  if (participantCount <= 24) return 8;
  return 16;
}

export function validateSeriesScore(
  scoreA: number,
  scoreB: number,
  seriesFormat: SeriesFormat,
  allowTie: boolean
): { valid: boolean; error?: string; winnerSlot: 'A' | 'B' | 'TIE' | null } {
  if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0) {
    return { valid: false, error: 'Os placares devem ser números inteiros não negativos.', winnerSlot: null };
  }

  const maxGamesToWin = seriesFormat === 'MD3' ? 2 : 1;

  if (scoreA > maxGamesToWin || scoreB > maxGamesToWin) {
    return {
      valid: false,
      error: `No formato ${seriesFormat}, o máximo de vitórias por série é ${maxGamesToWin}.`,
      winnerSlot: null,
    };
  }

  if (scoreA === scoreB) {
    if (!allowTie) {
      return {
        valid: false,
        error: 'Não é permitido empate nas partidas das eliminatórias finais.',
        winnerSlot: null,
      };
    }
    if (seriesFormat === 'MD3' && scoreA > 1) {
      return { valid: false, error: 'Placar inválido para empate em MD3.', winnerSlot: null };
    }
    return { valid: true, winnerSlot: 'TIE' };
  }

  if (scoreA > scoreB) {
    if (scoreA !== maxGamesToWin) {
      return {
        valid: false,
        error: `Para vencer uma série ${seriesFormat}, o vencedor precisa fechar ${maxGamesToWin} game(s).`,
        winnerSlot: null,
      };
    }
    return { valid: true, winnerSlot: 'A' };
  }

  if (scoreB !== maxGamesToWin) {
    return {
      valid: false,
      error: `Para vencer uma série ${seriesFormat}, o vencedor precisa fechar ${maxGamesToWin} game(s).`,
      winnerSlot: null,
    };
  }
  return { valid: true, winnerSlot: 'B' };
}

/**
 * Recalcula as estatísticas da Fase Suíça de cada participante a partir das partidas concluídas.
 */
export function recalculateParticipantsSwissStats(
  participants: TournamentParticipant[],
  matches: TournamentMatch[]
): TournamentParticipant[] {
  const swissMatches = matches.filter((m) => m.phase === 'swiss' && m.isCompleted);

  const statsMap = new Map<
    string,
    {
      matchPoints: number;
      wins: number;
      losses: number;
      ties: number;
      gamesWon: number;
      gamesLost: number;
      opponentIds: string[];
      hadBye: boolean;
    }
  >();

  for (const p of participants) {
    statsMap.set(p.userId, {
      matchPoints: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      gamesWon: 0,
      gamesLost: 0,
      opponentIds: [],
      hadBye: false,
    });
  }

  for (const match of swissMatches) {
    if (match.isBye && match.playerAId) {
      const sA = statsMap.get(match.playerAId);
      if (sA) {
        sA.matchPoints += 3;
        sA.wins += 1;
        sA.gamesWon += Math.max(1, match.scoreA);
        sA.hadBye = true;
      }
      continue;
    }

    if (!match.playerAId || !match.playerBId) continue;

    const sA = statsMap.get(match.playerAId);
    const sB = statsMap.get(match.playerBId);
    if (!sA || !sB) continue;

    sA.opponentIds.push(match.playerBId);
    sB.opponentIds.push(match.playerAId);

    sA.gamesWon += match.scoreA;
    sA.gamesLost += match.scoreB;
    sB.gamesWon += match.scoreB;
    sB.gamesLost += match.scoreA;

    if (match.winnerId === match.playerAId) {
      sA.matchPoints += 3;
      sA.wins += 1;
      sB.losses += 1;
    } else if (match.winnerId === match.playerBId) {
      sB.matchPoints += 3;
      sB.wins += 1;
      sA.losses += 1;
    } else if (match.winnerId === 'TIE') {
      sA.matchPoints += 1;
      sB.matchPoints += 1;
      sA.ties += 1;
      sB.ties += 1;
    }
  }

  return participants.map((p) => {
    const updated = statsMap.get(p.userId);
    if (!updated) return p;
    return {
      ...p,
      ...updated,
    };
  });
}

/**
 * Calcula a classificação oficial da Fase Suíça ordenada por:
 * 1. Pontos de Partida (Vitória = 3, Empate = 1, Derrota = 0)
 * 2. OMW% (Opponents' Match-Win Percentage, com piso mínimo oficial de 25%)
 * 3. Saldo de Games (gamesWon - gamesLost)
 */
export function computeSwissStandings(
  participants: TournamentParticipant[],
  matches: TournamentMatch[]
): SwissStandingRow[] {
  const updatedParticipants = recalculateParticipantsSwissStats(participants, matches);

  const mwMap = new Map<string, number>();
  for (const p of updatedParticipants) {
    const totalMatches = p.wins + p.losses + p.ties;
    if (totalMatches === 0) {
      mwMap.set(p.userId, 0.25);
    } else {
      const rawMw = p.matchPoints / (totalMatches * 3);
      mwMap.set(p.userId, Math.max(0.25, rawMw));
    }
  }

  const rows: SwissStandingRow[] = updatedParticipants
    .filter((p) => !p.isKicked)
    .map((p) => {
    const totalMatches = p.wins + p.losses + p.ties;
    const rawMw = totalMatches === 0 ? 0 : p.matchPoints / (totalMatches * 3);

    let omwPercentage = 0.25;
    if (p.opponentIds.length > 0) {
      const sumOpponentsMw = p.opponentIds.reduce(
        (acc, oppId) => acc + (mwMap.get(oppId) ?? 0.25),
        0
      );
      omwPercentage = sumOpponentsMw / p.opponentIds.length;
    }

    return {
      rank: 0,
      participant: p,
      matchPoints: p.matchPoints,
      wins: p.wins,
      losses: p.losses,
      ties: p.ties,
      gamesWon: p.gamesWon,
      gamesLost: p.gamesLost,
      gameDiff: p.gamesWon - p.gamesLost,
      matchWinPercentage: rawMw,
      omwPercentage,
    };
  });

  rows.sort((a, b) => {
    if (b.matchPoints !== a.matchPoints) return b.matchPoints - a.matchPoints;
    if (Math.abs(b.omwPercentage - a.omwPercentage) > 1e-6) {
      return b.omwPercentage - a.omwPercentage;
    }
    if (b.gameDiff !== a.gameDiff) return b.gameDiff - a.gameDiff;
    if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
    return a.participant.joinedAt.localeCompare(b.participant.joinedAt);
  });

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Encontra emparelhamento sem rematches respeitando a proximidade na tabela de pontos.
 */
function findSwissPairsWithoutRematch(
  orderedPlayers: TournamentParticipant[],
  allowRematchFallback: boolean
): [TournamentParticipant, TournamentParticipant][] | null {
  if (orderedPlayers.length === 0) return [];
  if (orderedPlayers.length % 2 !== 0) return null;

  const first = orderedPlayers[0];
  const rest = orderedPlayers.slice(1);

  for (let i = 0; i < rest.length; i++) {
    const candidate = rest[i];
    const alreadyPlayed = first.opponentIds.includes(candidate.userId);
    if (alreadyPlayed && !allowRematchFallback) continue;

    const remaining = [...rest.slice(0, i), ...rest.slice(i + 1)];
    const subPairs = findSwissPairsWithoutRematch(remaining, allowRematchFallback);
    if (subPairs !== null) {
      return [[first, candidate], ...subPairs];
    }
  }

  return null;
}

/**
 * Gera os confrontos da rodada Suíça:
 * - Rodada 1: sorteio aleatório.
 * - Rodadas 2+: pareamento por pontuação igual ou mais próxima, evitando rematches.
 * - Número ímpar de jogadores: atribui BYE automaticamente (priorizando quem ainda não teve BYE).
 */
export function generateSwissRoundPairings(
  participants: TournamentParticipant[],
  existingMatches: TournamentMatch[],
  roundNumber: number,
  seriesFormat: SeriesFormat
): TournamentMatch[] {
  const refreshedParticipants = recalculateParticipantsSwissStats(participants, existingMatches);
  const activeRefreshed = refreshedParticipants.filter((p) => !p.isKicked);
  const byeWinGames = seriesFormat === 'MD3' ? 2 : 1;

  let orderedPool: TournamentParticipant[];
  if (roundNumber === 1) {
    orderedPool = shuffleArray(activeRefreshed);
  } else {
    orderedPool = computeSwissStandings(refreshedParticipants, existingMatches).map(
      (r) => r.participant
    );
  }

  const generatedMatches: TournamentMatch[] = [];
  let byePlayer: TournamentParticipant | null = null;

  if (orderedPool.length % 2 === 1) {
    if (roundNumber === 1) {
      byePlayer = orderedPool[orderedPool.length - 1];
    } else {
      // Escolhe o jogador de menor pontuação que ainda não recebeu BYE
      const eligibleForBye = [...orderedPool].reverse().find((p) => !p.hadBye);
      byePlayer = eligibleForBye ?? orderedPool[orderedPool.length - 1];
    }
    orderedPool = orderedPool.filter((p) => p.userId !== byePlayer!.userId);
  }

  let pairs = findSwissPairsWithoutRematch(orderedPool, false);
  if (!pairs) {
    pairs = findSwissPairsWithoutRematch(orderedPool, true) ?? [];
  }

  pairs.forEach(([playerA, playerB], idx) => {
    generatedMatches.push({
      id: crypto.randomUUID(),
      phase: 'swiss',
      round: roundNumber,
      roundLabel: `Rodada ${roundNumber}`,
      matchIndex: idx,
      playerAId: playerA.userId,
      playerBId: playerB.userId,
      scoreA: 0,
      scoreB: 0,
      winnerId: null,
      isBye: false,
      isCompleted: false,
    });
  });

  if (byePlayer) {
    generatedMatches.push({
      id: crypto.randomUUID(),
      phase: 'swiss',
      round: roundNumber,
      roundLabel: `Rodada ${roundNumber}`,
      matchIndex: generatedMatches.length,
      playerAId: byePlayer.userId,
      playerBId: null,
      scoreA: byeWinGames,
      scoreB: 0,
      winnerId: byePlayer.userId,
      isBye: true,
      isCompleted: true,
    });
  }

  return generatedMatches;
}
