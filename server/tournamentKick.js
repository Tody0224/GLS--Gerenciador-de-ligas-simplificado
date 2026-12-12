import { cancelOpenPokemonVotes } from './tournamentPokemonVotes.js';

function recalculateSwissParticipantStats(participants, matches) {
  const swissMatches = (matches || []).filter((m) => m.phase === 'swiss' && m.isCompleted);
  const statsMap = new Map();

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
        sA.gamesWon += Math.max(1, match.scoreA || 0);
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

    sA.gamesWon += match.scoreA || 0;
    sA.gamesLost += match.scoreB || 0;
    sB.gamesWon += match.scoreB || 0;
    sB.gamesLost += match.scoreA || 0;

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
    return updated ? { ...p, ...updated } : p;
  });
}

export function kickTournamentParticipant(
  tournament,
  organizerUserId,
  targetUserId,
  { propagateTopCutBracket = null } = {}
) {
  if (!tournament) {
    return { ok: false, status: 404, error: 'Campeonato não encontrado.' };
  }
  if (!organizerUserId || tournament.organizerUserId !== organizerUserId) {
    return {
      ok: false,
      status: 403,
      error: 'Somente o dono do campeonato pode expulsar participantes.',
    };
  }
  if (typeof targetUserId !== 'string' || !targetUserId.trim()) {
    return { ok: false, status: 400, error: 'Participante inválido.' };
  }
  if (targetUserId === tournament.organizerUserId) {
    return {
      ok: false,
      status: 400,
      error: 'O dono do campeonato não pode expulsar a si mesmo.',
    };
  }

  const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
  const targetParticipant = participants.find((p) => p.userId === targetUserId);
  if (!targetParticipant) {
    return { ok: false, status: 404, error: 'Participante não encontrado neste campeonato.' };
  }
  if (targetParticipant.isKicked) {
    return { ok: false, status: 409, error: 'Este participante já foi expulso.' };
  }
  if (tournament.status === 'finalizado') {
    return {
      ok: false,
      status: 409,
      error: 'Não é possível expulsar participantes de um campeonato já finalizado.',
    };
  }
  if (
    (tournament.format === 'snake_draft' && tournament.draft?.status === 'in_progress') ||
    (tournament.format === 'pokemon_auction' && tournament.pokemonAuction?.status === 'in_progress')
  ) {
    return {
      ok: false,
      status: 409,
      error: 'Não é possível expulsar participantes enquanto o Draft ou Leilão está em andamento.',
    };
  }

  const nowIso = new Date().toISOString();

  if (tournament.status === 'inscricoes_abertas') {
    tournament.participants = participants.filter((p) => p.userId !== targetUserId);
    if (tournament.draft && Array.isArray(tournament.draft.participantOrder)) {
      tournament.draft.participantOrder = tournament.draft.participantOrder.filter(
        (id) => id !== targetUserId
      );
    }
    if (tournament.pokemonAuction && Array.isArray(tournament.pokemonAuction.participantOrder)) {
      tournament.pokemonAuction.participantOrder =
        tournament.pokemonAuction.participantOrder.filter((id) => id !== targetUserId);
    }
    cancelOpenPokemonVotes(tournament, 'participants_changed');
    tournament.updatedAt = nowIso;
    return { ok: true, tournament, mode: 'removed' };
  }

  const remainingActive = participants.filter(
    (p) => !p.isKicked && p.userId !== targetUserId
  );
  if (remainingActive.length < 2) {
    return {
      ok: false,
      status: 409,
      error: 'É necessário manter pelo menos 2 participantes ativos em um campeonato em andamento.',
    };
  }

  tournament.participants = participants.map((p) =>
    p.userId === targetUserId ? { ...p, isKicked: true, kickedAt: nowIso } : p
  );

  const winScore = tournament.seriesFormat === 'MD3' ? 2 : 1;
  let nextMatches = Array.isArray(tournament.matches)
    ? tournament.matches.map((m) => ({ ...m }))
    : [];

  for (const match of nextMatches) {
    if (match.isCompleted || match.isBye) continue;
    const isPlayerA = match.playerAId === targetUserId;
    const isPlayerB = match.playerBId === targetUserId;
    if (!isPlayerA && !isPlayerB) continue;

    const opponentId = isPlayerA ? match.playerBId : match.playerAId;
    if (!opponentId) continue;

    const scoreA = opponentId === match.playerAId ? winScore : 0;
    const scoreB = opponentId === match.playerBId ? winScore : 0;

    if (match.phase === 'top_cut' && typeof propagateTopCutBracket === 'function') {
      const propagated = propagateTopCutBracket(
        nextMatches,
        match.id,
        scoreA,
        scoreB,
        opponentId
      );
      nextMatches = propagated.updatedMatches;
      if (propagated.championUserId) {
        tournament.championUserId = propagated.championUserId;
        tournament.status = 'finalizado';
      }
    } else {
      match.scoreA = scoreA;
      match.scoreB = scoreB;
      match.winnerId = opponentId;
      match.isCompleted = true;
    }
  }

  tournament.matches = nextMatches;
  tournament.participants = recalculateSwissParticipantStats(
    tournament.participants,
    tournament.matches
  );
  tournament.updatedAt = nowIso;

  return { ok: true, tournament, mode: 'kicked_forfeit' };
}
