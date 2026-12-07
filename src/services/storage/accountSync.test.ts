import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand/middleware', () => ({ persist: (initializer: unknown) => initializer }));

import { CompetitiveTeam } from '../../domain/models/team';
import { useTeamsStore } from '../../store/useTeamsStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { startAccountSync, useAccountSyncStatus } from './accountSync';

const team: CompetitiveTeam = {
  id: 'team-1',
  ownerUserId: 'user-1',
  name: 'Equipe',
  regulationId: 'reg-1',
  members: [null, null, null, null, null, null],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

async function waitForSync() {
  await vi.waitFor(() => expect(useAccountSyncStatus.getState().error).toBeNull());
}

afterEach(() => {
  useTeamsStore.setState({ teams: [], activeTeamId: null });
  useRegulationsStore.setState({ regulations: [], activeRegulationId: null });
  useAccountSyncStatus.setState({ error: null, isSyncing: false, hasLoaded: false });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('account synchronization', () => {
  it('restores server data when browser storage is empty', async () => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { visibilityState: 'visible' });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      revision: 1, data: { teams: { [team.id]: team }, regulations: {} },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const stop = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(useTeamsStore.getState().teams).toEqual([team]));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it('keeps edits made during an in-flight save and sends them afterwards', async () => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { visibilityState: 'visible' });
    useTeamsStore.setState({ teams: [team] });
    let release!: (response: Response) => void;
    let savedData = { teams: {} as Record<string, CompetitiveTeam | null>, regulations: {} };
    let revision = 0;
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === 'PUT') {
        const body = JSON.parse(String(options.body)) as { data: typeof savedData };
        savedData = body.data;
        revision++;
        if (revision === 1) return new Promise<Response>((resolve) => { release = resolve; });
        return new Response(JSON.stringify({ revision }));
      }
      return new Response(JSON.stringify({ revision, data: savedData }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const stop = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(release).toBeDefined());
    useTeamsStore.getState().updateTeamMeta(team.id, { name: 'Editada' });
    release(new Response(JSON.stringify({ revision: 1 })));
    await vi.waitFor(() => expect(savedData.teams[team.id]?.name).toBe('Editada'));
    await waitForSync();
    expect(useTeamsStore.getState().teams[0].name).toBe('Editada');
    stop();
  });

  it('does not resurrect a deleted server item when migrating old local data', async () => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { visibilityState: 'visible' });
    useTeamsStore.setState({ teams: [team] });
    let saved: { teams: Record<string, CompetitiveTeam | null> } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === 'PUT') {
        saved = (JSON.parse(String(options.body)) as { data: typeof saved }).data;
        return new Response('{}');
      }
      return new Response(JSON.stringify({ revision: 1, data: { teams: { [team.id]: null }, regulations: {} } }));
    }));
    const stop = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(useTeamsStore.getState().teams).toEqual([]));
    expect(saved?.teams[team.id]).toBeNull();
    stop();
  });

  it('retains offline changes across a reload and uploads them on reconnection', async () => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { visibilityState: 'visible' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const stopOffline = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(useAccountSyncStatus.getState().error).toBe('offline'));
    useTeamsStore.setState({ teams: [team] });
    stopOffline();
    useTeamsStore.setState({ teams: [] });
    let saved: { teams: Record<string, CompetitiveTeam | null> } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === 'PUT') {
        saved = (JSON.parse(String(options.body)) as { data: typeof saved }).data;
        return new Response('{}');
      }
      return new Response(JSON.stringify({ revision: 0, data: { teams: {}, regulations: {} } }));
    }));
    const stopOnline = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(useTeamsStore.getState().teams).toEqual([team]));
    expect(saved?.teams[team.id]).toEqual(team);
    stopOnline();
  });

  it('retries a conflict without losing changes made on another device', async () => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { visibilityState: 'visible' });
    useTeamsStore.setState({ teams: [team] });
    const otherTeam = { ...team, id: 'team-2', name: 'Outra equipe' };
    let puts = 0;
    let saved: { teams: Record<string, CompetitiveTeam | null> } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === 'PUT') {
        puts++;
        if (puts === 1) return new Response('{}', { status: 409 });
        saved = (JSON.parse(String(options.body)) as { data: typeof saved }).data;
        return new Response('{}');
      }
      return new Response(JSON.stringify({
        revision: puts, data: { teams: puts ? { [otherTeam.id]: otherTeam } : {}, regulations: {} },
      }));
    }));
    const stop = startAccountSync('user-1', 'token');
    await vi.waitFor(() => expect(saved?.teams[team.id]).toEqual(team));
    expect(saved?.teams[otherTeam.id]).toEqual(otherTeam);
    expect(useTeamsStore.getState().teams).toHaveLength(2);
    stop();
  });
});
