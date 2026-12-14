import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTournamentsStore } from './useTournamentsStore';
import { useAuthStore } from './useAuthStore';
import { Tournament } from '../domain/models/tournament';

function makeTournament(id: string): Tournament {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    name: `Torneio ${id}`,
    description: '',
    format: 'standard',
    logoUrl: null,
    maxParticipants: 8,
    organizerUserId: 'user-1',
    organizerUsername: 'treinador',
    status: 'inscricoes_abertas',
    inviteCode: `PK-${id.slice(0, 6).toUpperCase()}`,
    seriesFormat: 'MD3',
    topCutSize: 4,
    totalSwissRounds: 3,
    currentSwissRound: 0,
    regulationSnapshot: {
      id: 'reg-1',
      name: 'Reg H',
      description: '',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'allow_all_except_banned',
      allowedPokemonIds: [],
      bannedPokemonIds: [],
      updatedAt: now,
    },
    participants: [],
    matches: [],
    championUserId: null,
    createdAt: now,
    updatedAt: now,
  };
}

describe('useTournamentsStore deleteTournament persistence & race guard', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const now = '2026-01-01T00:00:00.000Z';
    useAuthStore.setState({
      session: {
        userId: 'user-1',
        username: 'treinador',
        token: 'tok-123',
        loggedInAt: now,
      },
    });
    useTournamentsStore.setState({
      tournaments: [],
      isSyncing: false,
      syncError: null,
      pendingTournamentIds: [],
      pendingTournamentDeleteIds: [],
      deletedTournamentIds: [],
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('never resurrects a tournament deleted while an older GET /api/tournaments is in-flight', async () => {
    const staleTournament = makeTournament('tour-race-1');
    useTournamentsStore.setState({ tournaments: [staleTournament] });

    let resolveGet!: (response: Response) => void;
    const getPromise = new Promise<Response>((resolve) => {
      resolveGet = resolve;
    });

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/tournaments') && (!init?.method || init.method === 'GET')) {
        return getPromise;
      }
      if (url === '/api/tournaments/tour-race-1' && init?.method === 'DELETE') {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true, tournaments: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const syncRun = useTournamentsStore.getState().syncTournamentsFromServer();

    useTournamentsStore.getState().deleteTournament('tour-race-1');
    await Promise.resolve();
    await Promise.resolve();

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    expect(useTournamentsStore.getState().deletedTournamentIds).toContain('tour-race-1');

    resolveGet(
      new Response(
        JSON.stringify({ ok: true, tournaments: [staleTournament] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    await syncRun;

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    expect(useTournamentsStore.getState().deletedTournamentIds).toContain('tour-race-1');

    // Subsequent clean GET without the deleted tournament clears the tombstone list
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ ok: true, tournaments: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    ) as unknown as typeof fetch;

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    expect(useTournamentsStore.getState().deletedTournamentIds).toEqual([]);
  });
});
