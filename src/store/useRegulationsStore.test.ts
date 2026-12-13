import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand/middleware', () => ({
  persist: (initializer: unknown) => initializer,
}));

import { Regulation } from '../domain/models/regulation';
import { Tournament, TournamentParticipant } from '../domain/models/tournament';
import { CompetitiveTeam, TeamMember } from '../domain/models/team';
import { validateTeamAgainstRegulation } from '../domain/validators/teamValidator';
import { createSnakeDraftState } from '../domain/calculators/snakeDraft';
import { useAuthStore } from './useAuthStore';
import { useRegulationsStore } from './useRegulationsStore';
import { useTournamentsStore } from './useTournamentsStore';

const regulation: Regulation = {
  id: 'regulation-1',
  name: 'Regulação de teste',
  description: '',
  generation: 9,
  versionGroup: 'scarlet-violet',
  battleFormat: 'doubles',
  ruleType: 'allow_all_except_banned',
  allowedPokemonIds: [],
  bannedPokemonIds: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tournament: Tournament = {
  id: 'tournament-1',
  name: 'Campeonato de teste',
  description: '',
  maxParticipants: 8,
  organizerUserId: 'organizer',
  organizerUsername: 'Organizador',
  status: 'inscricoes_abertas',
  inviteCode: 'PK-TEST01',
  seriesFormat: 'MD1',
  topCutSize: 2,
  totalSwissRounds: 3,
  currentSwissRound: 0,
  regulationSnapshot: { ...regulation },
  participants: [],
  matches: [],
  championUserId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeParticipant(userId: string, username: string): TournamentParticipant {
  return {
    userId,
    username,
    joinedAt: '2026-01-01T00:00:00.000Z',
    teamName: '',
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

function makeTeamMember(pokemonId: number, slot: number): TeamMember {
  const statSpread = {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
  };
  return {
    slot,
    pokemonId,
    speciesName: `pokemon-${pokemonId}`,
    level: 50,
    heldItem: null,
    ability: '',
    isHiddenAbility: false,
    nature: 'hardy',
    evs: statSpread,
    ivs: { ...statSpread, hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
    moves: [null, null, null, null],
  };
}

afterEach(() => {
  useAuthStore.setState({ session: null });
  useRegulationsStore.setState({ regulations: [], activeRegulationId: null, dismissedTournamentRegulations: {} });
  useTournamentsStore.setState({
    tournaments: [],
    isSyncing: false,
    syncError: null,
    pendingTournamentIds: [],
    pendingTournamentDeleteIds: [],
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('regulation synchronization', () => {
  it('preserves local tournament edits made while a Pokémon proposal is in flight', async () => {
    useAuthStore.setState({
      session: { userId: 'player', username: 'Jogador', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const initial = { ...tournament, participants: [makeParticipant('player', 'Jogador')] };
    useTournamentsStore.setState({ tournaments: [initial] });
    const proposal = {
      id: 'proposal', pokemonId: 25, action: 'ban' as const, proposedByUserId: 'player',
      eligibleUserIds: ['player'], votes: {}, status: 'open' as const, createdAt: initial.createdAt,
    };
    let serverTournament = { ...initial, pokemonBanProposals: [proposal] };
    let resolveProposal!: (response: Response) => void;
    const pendingProposal = new Promise<Response>((resolve) => { resolveProposal = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return pendingProposal;
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { tournament: Tournament };
        serverTournament = { ...body.tournament, pokemonBanProposals: [proposal] };
        return new Response(JSON.stringify({ ok: true, tournament: serverTournament }));
      }
      return new Response(JSON.stringify({ ok: true, tournaments: [serverTournament] }));
    }));

    const action = useTournamentsStore.getState().proposePokemonBan(initial.id, 25, 'ban');
    useTournamentsStore.getState().updateTournamentConfig(initial.id, { name: 'Nome atualizado' });
    resolveProposal(new Response(JSON.stringify({ ok: true, tournament: { ...initial, pokemonBanProposals: [proposal] } })));
    expect((await action).ok).toBe(true);
    const current = useTournamentsStore.getState().tournaments[0];
    expect(current.name).toBe('Nome atualizado');
    expect(current.pokemonBanProposals?.[0].id).toBe('proposal');
  });

  it('reflects server-applied bans and pending teams after saving a stale tournament', async () => {
    const player = makeParticipant('player', 'Jogador');
    const initial = { ...tournament, participants: [{ ...player, teamStatus: 'submitted' as const }] };
    const saved = {
      ...initial,
      regulationSnapshot: { ...regulation, bannedPokemonIds: [25] },
      participants: [{ ...player, teamStatus: 'pending' as const }],
      pokemonBanProposals: [],
      pokemonVoteOverrides: { 25: 'ban' as const },
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, tournament: saved }))));
    useTournamentsStore.setState({ tournaments: [initial] });
    useTournamentsStore.getState().updateTournamentConfig(initial.id, { name: 'Alterado' });
    await vi.waitFor(() => expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([]));
    const current = useTournamentsStore.getState().tournaments[0];
    expect(current.regulationSnapshot.bannedPokemonIds).toEqual([25]);
    expect(current.participants[0].teamStatus).toBe('pending');
    expect(current.name).toBe('Alterado');
  });

  it('updates the linked participant regulation without changing an unrelated namesake', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'participant-copy' });
    useAuthStore.setState({
      session: { userId: 'player', username: 'Jogador', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const unrelated = { ...regulation, id: 'unrelated', ownerUserId: 'player' };
    useRegulationsStore.setState({ regulations: [unrelated] });

    const initial = useRegulationsStore.getState().ensureTournamentRegulation(tournament.id, regulation);
    const refreshed = useRegulationsStore.getState().ensureTournamentRegulation(tournament.id, {
      ...regulation,
      bannedPokemonIds: [25],
      updatedAt: '2026-01-02T00:00:00Z',
    });
    expect(refreshed.id).toBe(initial.id);
    expect(refreshed.sourceTournamentId).toBe(tournament.id);
    expect(refreshed.bannedPokemonIds).toEqual([25]);
    expect(useRegulationsStore.getState().regulations.find((r) => r.id === 'unrelated')).toEqual(unrelated);
    const team: CompetitiveTeam = {
      id: 'team',
      name: 'Equipe',
      regulationId: refreshed.id,
      members: [makeTeamMember(25, 1)],
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const result = validateTeamAgainstRegulation(team, refreshed);
    expect(result.some((issue) => issue.severity === 'error' && issue.message.includes('não permitido'))).toBe(true);
    const before = useRegulationsStore.getState().regulations;
    useRegulationsStore.getState().ensureTournamentRegulation(tournament.id, {
      ...regulation,
      bannedPokemonIds: [25],
      updatedAt: '2026-01-02T00:00:00Z',
    });
    expect(useRegulationsStore.getState().regulations).toBe(before);
  });

  it('updates the organizer original for approved bans and unbans without replaying older votes', () => {
    useAuthStore.setState({
      session: { userId: 'organizer', username: 'Organizador', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const original = { ...regulation, ownerUserId: 'organizer', name: 'Minha regulação' };
    const other = { ...original, id: 'other' };
    useRegulationsStore.setState({ regulations: [original, other] });
    const ban = {
      ...tournament,
      regulationSnapshot: { ...regulation, bannedPokemonIds: [25] },
      pokemonVoteOverrides: { '25': 'ban' as const },
      pokemonVoteOverrideVersions: { '25': '2026-01-02T00:00:00.000Z|vote-1' },
    };
    useRegulationsStore.getState().syncTournamentRegulation(ban, 'organizer', true);
    expect(useRegulationsStore.getState().regulations[0].bannedPokemonIds).toEqual([25]);
    expect(useRegulationsStore.getState().regulations[0].name).toBe('Minha regulação');
    expect(useRegulationsStore.getState().regulations[1]).toEqual(other);
    const unban = {
      ...ban,
      pokemonVoteOverrides: { '25': 'unban' as const },
      pokemonVoteOverrideVersions: { '25': '2026-01-03T00:00:00.000Z|vote-2' },
    };
    useRegulationsStore.getState().syncTournamentRegulation(unban, 'organizer', true);
    expect(useRegulationsStore.getState().regulations[0].bannedPokemonIds).toEqual([]);
    useRegulationsStore.getState().syncTournamentRegulation(ban, 'organizer', true);
    expect(useRegulationsStore.getState().regulations[0].bannedPokemonIds).toEqual([]);
  });

  it('creates and refreshes the linked regulation for participants, including whitelist unbans', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'participant-copy' });
    useAuthStore.setState({
      session: { userId: 'player', username: 'Jogador', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const joined = {
      ...tournament,
      participants: [makeParticipant('player', 'Jogador')],
      regulationSnapshot: { ...regulation, ruleType: 'only_selected' as const, allowedPokemonIds: [25] },
    };
    useRegulationsStore.getState().syncTournamentRegulation(joined, 'player', false);
    expect(useRegulationsStore.getState().regulations).toEqual([]);
    useRegulationsStore.getState().syncTournamentRegulation(joined, 'player', true);
    const linked = useRegulationsStore.getState().regulations[0];
    expect(linked.sourceTournamentId).toBe(joined.id);
    expect(linked.ownerUserId).toBe('player');
    const updated = {
      ...joined,
      regulationSnapshot: { ...joined.regulationSnapshot, allowedPokemonIds: [25, 6], updatedAt: '2026-01-02T00:00:00Z' },
    };
    useRegulationsStore.getState().syncTournamentRegulation(updated, 'player', true);
    expect(useRegulationsStore.getState().regulations).toHaveLength(1);
    expect(useRegulationsStore.getState().regulations[0].allowedPokemonIds).toEqual([25, 6]);
    expect(useRegulationsStore.getState().regulations[0].id).toBe(linked.id);
  });

  it('does not recreate a deliberately deleted linked regulation until explicitly imported again', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'participant-copy' });
    useAuthStore.setState({
      session: { userId: 'player', username: 'Jogador', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const joined = { ...tournament, participants: [makeParticipant('player', 'Jogador')] };
    useTournamentsStore.setState({ tournaments: [joined] });
    useRegulationsStore.getState().syncTournamentRegulation(joined, 'player', true);
    useRegulationsStore.getState().deleteRegulation('participant-copy');
    useRegulationsStore.getState().syncTournamentRegulation(joined, 'player', true);
    expect(useRegulationsStore.getState().regulations).toEqual([]);
    useRegulationsStore.getState().ensureTournamentRegulation(joined.id, joined.regulationSnapshot);
    expect(useRegulationsStore.getState().regulations).toHaveLength(1);
    expect(useRegulationsStore.getState().dismissedTournamentRegulations.player).toEqual([]);
  });

  it('refreshes only the requested tournament and reports a failed save', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('unavailable', { status: 503 })));
    const other = { ...tournament, id: 'tournament-2' };
    useTournamentsStore.setState({ tournaments: [tournament, other] });

    const result = await useTournamentsStore.getState().refreshTournamentRegulationSnapshot(
      'tournament-1',
      { ...regulation, bannedPokemonIds: [25] }
    );

    expect(result.ok).toBe(false);
    expect(useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds).toEqual([25]);
    expect(useTournamentsStore.getState().tournaments[1].regulationSnapshot.bannedPokemonIds).toEqual([]);
    expect(useTournamentsStore.getState().pendingTournamentIds).toContain('tournament-1');
  });

  it('updates and sends the tournament snapshot when banned Pokémon change', async () => {
    const storedRequests: Array<{ tournament: Tournament }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/tournaments/tournament-1') {
        storedRequests.push(JSON.parse(String(init?.body)) as { tournament: Tournament });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(
        JSON.stringify({
          ok: true,
          tournaments: [storedRequests[storedRequests.length - 1]?.tournament],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    useRegulationsStore.setState({ regulations: [regulation] });
    useTournamentsStore.setState({ tournaments: [tournament] });

    useRegulationsStore.getState().updateRegulation('regulation-1', {
      bannedPokemonIds: [25, 26],
    });

    await vi.waitFor(() => expect(storedRequests).toHaveLength(1));
    expect(storedRequests[0].tournament.regulationSnapshot.bannedPokemonIds).toEqual([
      25, 26,
    ]);

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(
      useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds
    ).toEqual([25, 26]);
  });

  it('keeps unsynced local regulation changes and retries them after an API failure', async () => {
    let updateRequests = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/tournaments/tournament-1') {
        updateRequests += 1;
        if (updateRequests === 1) {
          return new Response('unavailable', { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(JSON.stringify({ ok: true, tournaments: [tournament] }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    useRegulationsStore.setState({ regulations: [regulation] });
    useTournamentsStore.setState({ tournaments: [tournament] });

    useRegulationsStore.getState().updateRegulation('regulation-1', {
      bannedPokemonIds: [25],
    });
    await vi.waitFor(() => expect(useTournamentsStore.getState().syncError).not.toBeNull());

    expect(useTournamentsStore.getState().pendingTournamentIds).toContain('tournament-1');
    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(updateRequests).toBe(2);
    expect(
      useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds
    ).toEqual([25]);
    expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([]);
    expect(useTournamentsStore.getState().syncError).toBeNull();
  });

  it('sends the latest tournament snapshot when regulation changes happen during a request', async () => {
    let resolveFirstRequest!: (response: Response) => void;
    const firstRequest = new Promise<Response>((resolve) => {
      resolveFirstRequest = resolve;
    });
    const sentSnapshots: number[][] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/tournaments/tournament-1') {
        const body = JSON.parse(String(init?.body)) as { tournament: Tournament };
        sentSnapshots.push(body.tournament.regulationSnapshot.bannedPokemonIds);
        if (sentSnapshots.length === 1) return firstRequest;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(JSON.stringify({ ok: true, tournaments: [tournament] }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    useRegulationsStore.setState({ regulations: [regulation] });
    useTournamentsStore.setState({ tournaments: [tournament] });

    useRegulationsStore.getState().updateRegulation('regulation-1', {
      bannedPokemonIds: [25],
    });
    await vi.waitFor(() => expect(sentSnapshots).toHaveLength(1));

    useRegulationsStore.getState().updateRegulation('regulation-1', {
      bannedPokemonIds: [25, 26],
    });
    resolveFirstRequest(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await vi.waitFor(() =>
      expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([])
    );

    expect(sentSnapshots).toEqual([[25], [25, 26]]);
    expect(
      useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds
    ).toEqual([25, 26]);
  });

  it('reports a failed server read and clears the error after a successful retry', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response('unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ ok: true, tournaments: [tournament] }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    useTournamentsStore.setState({ tournaments: [tournament] });

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(useTournamentsStore.getState().syncError).toContain(
      'Não foi possível sincronizar os campeonatos'
    );
    expect(useTournamentsStore.getState().tournaments).toEqual([tournament]);

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(useTournamentsStore.getState().syncError).toBeNull();
    expect(useTournamentsStore.getState().tournaments).toEqual([tournament]);
  });

  it('keeps a failed tournament deletion pending and retries it on the next sync', async () => {
    let deleteRequests = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (
        String(input) === '/api/tournaments/tournament-1' &&
        init?.method === 'DELETE'
      ) {
        deleteRequests += 1;
        if (deleteRequests === 1) return new Response('unavailable', { status: 503 });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(JSON.stringify({ ok: true, tournaments: [tournament] }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    useTournamentsStore.setState({ tournaments: [tournament] });

    useTournamentsStore.getState().deleteTournament('tournament-1');
    await vi.waitFor(() =>
      expect(useTournamentsStore.getState().pendingTournamentDeleteIds).toContain(
        'tournament-1'
      )
    );

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(deleteRequests).toBe(2);
    expect(useTournamentsStore.getState().pendingTournamentDeleteIds).toEqual([]);
    expect(useTournamentsStore.getState().syncError).toBeNull();
    expect(useTournamentsStore.getState().tournaments).toEqual([]);
  });

  it('drops non-pending tournaments missing from the server instead of re-uploading them', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        throw new Error('Should not re-upload a deleted tournament');
      }
      return new Response(JSON.stringify({ ok: true, tournaments: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    useTournamentsStore.setState({
      tournaments: [tournament],
      pendingTournamentIds: [],
      pendingTournamentDeleteIds: [],
    });

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('removes a locally pending tournament when the server returns 410 tombstoned', async () => {
    useAuthStore.setState({
      session: { userId: 'organizer', username: 'Organizador', token: 'tok', loggedInAt: '2026-01-01T00:00:00Z' },
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/tournaments/tournament-1' && init?.method === 'PUT') {
        return new Response(JSON.stringify({ ok: false, deleted: true }), { status: 410 });
      }
      return new Response(JSON.stringify({ ok: true, tournaments: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    useTournamentsStore.setState({
      tournaments: [tournament],
      pendingTournamentIds: ['tournament-1'],
      pendingTournamentDeleteIds: [],
    });

    await useTournamentsStore.getState().syncTournamentsFromServer();

    expect(useTournamentsStore.getState().tournaments).toEqual([]);
    expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([]);
    expect(useTournamentsStore.getState().syncError).toBeNull();
  });

  it('starts a snake draft through the server and adopts its randomized order', async () => {
    const participants = [
      makeParticipant('player-a', 'Jogador A'),
      makeParticipant('player-b', 'Jogador B'),
    ];
    const eligiblePokemonIds = Array.from({ length: 12 }, (_, index) => index + 1);
    const draftTournament: Tournament = {
      ...tournament,
      format: 'snake_draft',
      regulationSnapshot: {
        ...regulation,
        ruleType: 'only_selected',
        allowedPokemonIds: eligiblePokemonIds,
      },
      participants,
      draft: {
        status: 'not_started',
        pickCount: 6,
        currentRound: 1,
        participantOrder: [],
        eligiblePokemonIds: [],
        picksByParticipant: {},
        currentRoundAcceptedUserIds: [],
        currentRoundSubmittedUserIds: [],
        currentRoundSubmissions: {},
      },
    };
    const startedTournament: Tournament = {
      ...draftTournament,
      draft: createSnakeDraftState(['player-b', 'player-a'], eligiblePokemonIds),
    };
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      new Response(JSON.stringify({ ok: true, tournament: startedTournament }), {
        status: 200,
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore.setState({
      session: {
        userId: 'organizer',
        username: 'Organizador',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useTournamentsStore.setState({ tournaments: [draftTournament] });

    const result = await useTournamentsStore
      .getState()
      .startSnakeDraft(tournament.id, eligiblePokemonIds);

    expect(result.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      '/api/tournaments/tournament-1/start-draft'
    );
    expect(useTournamentsStore.getState().tournaments[0].draft?.participantOrder).toEqual([
      'player-b',
      'player-a',
    ]);
  });

  it('sends a participant draft pick to the atomic API action', async () => {
    const eligiblePokemonIds = Array.from({ length: 12 }, (_, index) => index + 1);
    const draftTournament: Tournament = {
      ...tournament,
      format: 'snake_draft',
      participants: [
        makeParticipant('player-a', 'Jogador A'),
        makeParticipant('player-b', 'Jogador B'),
      ],
      draft: createSnakeDraftState(['player-a', 'player-b'], eligiblePokemonIds),
    };
    const updatedTournament: Tournament = {
      ...draftTournament,
      draft: {
        ...draftTournament.draft!,
        currentRoundSubmittedUserIds: ['player-a'],
        currentRoundSubmissions: { 'player-a': 1 },
      },
    };
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ ok: true, tournament: updatedTournament }), {
        status: 200,
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore.setState({
      session: {
        userId: 'player-a',
        username: 'Jogador A',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useTournamentsStore.setState({ tournaments: [draftTournament] });

    const result = await useTournamentsStore
      .getState()
      .submitSnakeDraftPick(tournament.id, 1);

    expect(result.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      '/api/tournaments/tournament-1/draft-pick'
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      userId: 'player-a',
      pokemonId: 1,
    });
    expect(
      useTournamentsStore.getState().tournaments[0].draft?.currentRoundSubmissions
    ).toEqual({ 'player-a': 1 });
  });

  it('only accepts a full team made from that participant’s six drafted Pokémon', () => {
    const draftedPokemonIds = [1, 2, 3, 4, 5, 6];
    const draftTournament: Tournament = {
      ...tournament,
      format: 'snake_draft',
      regulationSnapshot: {
        ...regulation,
        ruleType: 'only_selected',
        allowedPokemonIds: [...draftedPokemonIds, 7],
      },
      participants: [makeParticipant('player-a', 'Jogador A')],
      draft: {
        ...createSnakeDraftState(['player-a'], [...draftedPokemonIds, 7]),
        status: 'completed',
        picksByParticipant: { 'player-a': draftedPokemonIds },
      },
    };
    const team: CompetitiveTeam = {
      id: 'team-draft',
      name: 'Equipe do draft',
      regulationId: regulation.id,
      members: [
        ...draftedPokemonIds.slice(0, 5).map((id, index) => makeTeamMember(id, index + 1)),
        makeTeamMember(7, 6),
      ],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    useAuthStore.setState({
      session: {
        userId: 'player-a',
        username: 'Jogador A',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useTournamentsStore.setState({ tournaments: [draftTournament] });

    expect(
      useTournamentsStore
        .getState()
        .submitParticipantTeam(tournament.id, team)
    ).toMatchObject({
      ok: false,
      error: 'Use somente Pokémon que você conquistou no draft.',
    });
  });

  it('permite ao organizador editar e banir Pokémon em regulação importada vinculada via sourceTournamentId', async () => {
    const importedReg: Regulation = {
      ...regulation,
      id: 'imported-reg-1',
      name: 'Regulação Importada',
      sourceTournamentId: tournament.id,
    };
    const serverTournament: Tournament = {
      ...tournament,
      regulationSnapshot: {
        ...tournament.regulationSnapshot,
        bannedPokemonIds: [25],
      },
      participants: [{ ...makeParticipant('player-a', 'Jogador A'), teamStatus: 'pending' }],
    };

    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ ok: true, tournament: serverTournament }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    useAuthStore.setState({
      session: {
        userId: 'organizer',
        username: 'Organizador',
        token: 'jwt-organizer',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useRegulationsStore.setState({ regulations: [importedReg], activeRegulationId: importedReg.id });
    useTournamentsStore.setState({
      tournaments: [
        {
          ...tournament,
          participants: [{ ...makeParticipant('player-a', 'Jogador A'), teamStatus: 'submitted' }],
        },
      ],
    });

    useRegulationsStore.getState().togglePokemonInRegulation(importedReg.id, 25);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(useTournamentsStore.getState().tournaments[0].participants[0].teamStatus).toBe(
        'pending'
      );
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/tournaments/tournament-1/regulation');
    const requestInit = fetchMock.mock.calls[0][1];
    expect(requestInit?.method).toBe('POST');
    expect((requestInit?.headers as Record<string, string>)?.Authorization).toBe(
      'Bearer jwt-organizer'
    );
    expect(
      useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds
    ).toEqual([25]);
  });

  it('impede que participante não organizador sincronize regulação importada de volta para o campeonato', () => {
    const importedReg: Regulation = {
      ...regulation,
      id: 'imported-reg-2',
      sourceTournamentId: tournament.id,
    };
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    useAuthStore.setState({
      session: {
        userId: 'player-a',
        username: 'Jogador A',
        token: 'jwt-player',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useRegulationsStore.setState({ regulations: [importedReg], activeRegulationId: importedReg.id });
    useTournamentsStore.setState({ tournaments: [tournament] });

    useRegulationsStore.getState().togglePokemonInRegulation(importedReg.id, 25);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useTournamentsStore.getState().tournaments[0].regulationSnapshot.bannedPokemonIds).toEqual(
      []
    );
  });

  it('permite criar campeonato com o mesmo nome da liga/regulação mesmo com torneio legado sem inviteCode', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { tournament: Tournament };
        return new Response(JSON.stringify({ ok: true, tournament: body.tournament }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true, tournaments: [] }), { status: 200 });
    }));

    const leagueReg: Regulation = {
      ...regulation,
      id: 'league-reg-1',
      name: 'Liga Lixão',
      ownerUserId: 'organizer',
    };
    const legacyTournamentWithoutInvite = {
      ...tournament,
      id: 'legacy-no-invite',
      inviteCode: undefined as unknown as string,
    };

    useAuthStore.setState({
      session: {
        userId: 'organizer',
        username: 'Organizador',
        token: 'tok-org',
        loggedInAt: '2026-01-01T00:00:00.000Z',
      },
    });
    useRegulationsStore.setState({ regulations: [leagueReg], activeRegulationId: leagueReg.id });
    useTournamentsStore.setState({ tournaments: [legacyTournamentWithoutInvite] });

    const created = useTournamentsStore.getState().createTournament({
      name: 'Liga Lixão',
      description: 'Campeonato com o mesmo nome da liga',
      maxParticipants: 8,
      regulation: leagueReg,
      seriesFormat: 'MD3',
      topCutSize: 4,
      totalSwissRounds: 3,
    });

    expect(created.id).toBeTruthy();
    expect(created.name).toBe('Liga Lixão');
    expect(created.regulationSnapshot.name).toBe('Liga Lixão');
    expect(created.inviteCode).toMatch(/^PK-[A-Z0-9]{6}$/);

    useRegulationsStore.getState().syncTournamentRegulation(created, 'organizer', true);
    expect(useRegulationsStore.getState().regulations[0].id).toBe(leagueReg.id);
    await vi.waitFor(() =>
      expect(useTournamentsStore.getState().pendingTournamentIds).toEqual([])
    );
  });
});
