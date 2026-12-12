import { describe, expect, it } from 'vitest';
import { kickTournamentParticipant } from './tournamentKick.js';

function makeParticipant(userId, username) {
  return {
    userId,
    username,
    joinedAt: '2026-01-01T00:00:00.000Z',
    teamStatus: 'submitted',
    teamName: `Time ${username}`,
    teamSnapshot: null,
    teamPreview: [],
    matchPoints: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    gamesWon: 0,
    gamesLost: 0,
    opponentIds: [],
    hadBye: false,
  };
}

describe('kickTournamentParticipant', () => {
  it('rejects non-organizers and self-kick', () => {
    const tournament = {
      id: 't1',
      organizerUserId: 'org-1',
      status: 'inscricoes_abertas',
      format: 'standard',
      seriesFormat: 'MD1',
      participants: [makeParticipant('org-1', 'Dono'), makeParticipant('p-2', 'Rival')],
      matches: [],
    };

    const nonOrg = kickTournamentParticipant(structuredClone(tournament), 'p-2', 'p-2');
    expect(nonOrg.ok).toBe(false);
    expect(nonOrg.status).toBe(403);

    const selfKick = kickTournamentParticipant(structuredClone(tournament), 'org-1', 'org-1');
    expect(selfKick.ok).toBe(false);
    expect(selfKick.status).toBe(400);
  });

  it('removes participant and cancels open proposals during registration', () => {
    const tournament = {
      id: 't1',
      organizerUserId: 'org-1',
      status: 'inscricoes_abertas',
      format: 'standard',
      seriesFormat: 'MD1',
      participants: [
        makeParticipant('org-1', 'Dono'),
        makeParticipant('p-2', 'Ash'),
        makeParticipant('p-3', 'Red'),
      ],
      pokemonBanProposals: [
        { id: 'prop-1', pokemonId: 150, status: 'open', votes: { 'p-2': 'yes' } },
      ],
      matches: [],
    };

    const result = kickTournamentParticipant(tournament, 'org-1', 'p-2');
    expect(result.ok).toBe(true);
    expect(result.mode).toBe('removed');
    expect(result.tournament.participants.map((p) => p.userId)).toEqual(['org-1', 'p-3']);
    expect(result.tournament.pokemonBanProposals[0].status).toBe('cancelled');
    expect(result.tournament.pokemonBanProposals[0].cancellationReason).toBe(
      'participants_changed'
    );
  });

  it('forfeits active Swiss match and blocks going below 2 active players', () => {
    const tournament = {
      id: 't2',
      organizerUserId: 'org-1',
      status: 'suico_em_andamento',
      format: 'standard',
      seriesFormat: 'MD3',
      participants: [
        makeParticipant('org-1', 'Dono'),
        makeParticipant('p-2', 'Ash'),
        makeParticipant('p-3', 'Cynthia'),
      ],
      matches: [
        {
          id: 'm1',
          phase: 'swiss',
          round: 1,
          playerAId: 'p-2',
          playerBId: 'p-3',
          scoreA: 0,
          scoreB: 0,
          winnerId: null,
          isBye: false,
          isCompleted: false,
        },
      ],
    };

    const result = kickTournamentParticipant(tournament, 'org-1', 'p-2');
    expect(result.ok).toBe(true);
    expect(result.mode).toBe('kicked_forfeit');
    const kicked = result.tournament.participants.find((p) => p.userId === 'p-2');
    const cynthia = result.tournament.participants.find((p) => p.userId === 'p-3');
    expect(kicked.isKicked).toBe(true);
    expect(result.tournament.matches[0].isCompleted).toBe(true);
    expect(result.tournament.matches[0].winnerId).toBe('p-3');
    expect(result.tournament.matches[0].scoreB).toBe(2);
    expect(cynthia.matchPoints).toBe(3);
    expect(cynthia.wins).toBe(1);

    const tooFew = kickTournamentParticipant(result.tournament, 'org-1', 'p-3');
    expect(tooFew.ok).toBe(false);
    expect(tooFew.status).toBe(409);
  });
});
