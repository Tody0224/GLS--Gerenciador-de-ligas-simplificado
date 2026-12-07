import { create } from 'zustand';
import { CompetitiveTeam } from '../../domain/models/team';
import { Regulation } from '../../domain/models/regulation';
import { useTeamsStore } from '../../store/useTeamsStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';

type Item = CompetitiveTeam | Regulation;
type Kind = 'teams' | 'regulations';
type Entries<T> = Record<string, T | null>;
interface AccountData {
  teams: Entries<CompetitiveTeam>;
  regulations: Entries<Regulation>;
}
interface PendingEntry {
  value: Item | null;
  legacy: boolean;
}
interface Pending {
  migrated: boolean;
  teams: Record<string, PendingEntry>;
  regulations: Record<string, PendingEntry>;
}

export const useAccountSyncStatus = create<{ error: string | null; isSyncing: boolean; hasLoaded: boolean }>(
  () => ({ error: null, isSyncing: false, hasLoaded: false })
);

export function mergePending(data: AccountData, pending: Pending): AccountData {
  const result: AccountData = { teams: { ...data.teams }, regulations: { ...data.regulations } };
  for (const kind of ['teams', 'regulations'] as const) {
    const target: Entries<Item> = result[kind];
    for (const [id, entry] of Object.entries(pending[kind])) {
      const current = target[id];
      if (entry.legacy && (current === null ||
          (current && entry.value && current.updatedAt >= entry.value.updatedAt))) continue;
      target[id] = entry.value;
    }
  }
  return result;
}

export function startAccountSync(userId: string, token?: string): () => void {
  useAccountSyncStatus.setState({ hasLoaded: false });
  const key = `gls-account-sync-v1-${userId}`;
  let stopped = false;
  let applying = false;
  let running = false;
  let pending: Pending;
  try {
    const raw = localStorage.getItem(key);
    pending = raw ? JSON.parse(raw) as Pending : { migrated: false, teams: {}, regulations: {} };
    if (!pending || typeof pending.migrated !== 'boolean' || !pending.teams || !pending.regulations) {
      throw new Error('Fila de sincronização inválida.');
    }
  } catch (error) {
    console.error('Falha ao carregar fila de sincronização:', error);
    useAccountSyncStatus.setState({ error: 'Não foi possível acessar a fila de sincronização local. Seus dados não serão sincronizados.' });
    return () => {};
  }

  const savePending = () => {
    try {
      localStorage.setItem(key, JSON.stringify(pending));
      return true;
    } catch (error) {
      console.error('Falha ao salvar fila de sincronização:', error);
      useAccountSyncStatus.setState({ error: 'Não foi possível salvar alterações para sincronização. Verifique o armazenamento do navegador.' });
      return false;
    }
  };

  if (!pending.migrated) {
    for (const team of useTeamsStore.getState().teams.filter((item) => item.ownerUserId === userId)) {
      pending.teams[team.id] = { value: team, legacy: true };
    }
    for (const regulation of useRegulationsStore.getState().regulations.filter((item) => item.ownerUserId === userId)) {
      pending.regulations[regulation.id] = { value: regulation, legacy: true };
    }
    pending.migrated = true;
    if (!savePending()) return () => {};
  }

  const track = (kind: Kind, current: Item[], previous: Item[]) => {
    if (applying || stopped) return;
    const before = new Map(previous.filter((item) => item.ownerUserId === userId).map((item) => [item.id, item]));
    const after = new Map(current.filter((item) => item.ownerUserId === userId).map((item) => [item.id, item]));
    let changed = false;
    for (const [id, item] of after) {
      if (JSON.stringify(item) !== JSON.stringify(before.get(id))) {
        pending[kind][id] = { value: item, legacy: false };
        changed = true;
      }
    }
    for (const id of before.keys()) {
      if (!after.has(id)) {
        pending[kind][id] = { value: null, legacy: false };
        changed = true;
      }
    }
    if (changed && savePending()) void sync();
  };

  const unsubscribeTeams = useTeamsStore.subscribe((state, previous) => track('teams', state.teams, previous.teams));
  const unsubscribeRegulations = useRegulationsStore.subscribe((state, previous) => track('regulations', state.regulations, previous.regulations));

  async function sync() {
    if (running || stopped) return;
    if (!token) {
      useAccountSyncStatus.setState({ error: 'Entre novamente na conta para sincronizar equipes e regulações.' });
      return;
    }
    running = true;
    useAccountSyncStatus.setState({ isSyncing: true });
    try {
      for (let attempt = 0; attempt < 5 && !stopped; attempt++) {
        const headers = { Authorization: `Bearer ${token}` };
        const response = await fetch('/api/account-data', { headers, cache: 'no-store' });
        if (!response.ok) throw new Error(response.status === 401 ? 'Entre novamente na conta para sincronizar equipes e regulações.' : `Erro ao carregar dados da conta (HTTP ${response.status}).`);
        const payload = await response.json() as { revision: number; data: AccountData };
        if (!Number.isSafeInteger(payload.revision) || !payload.data?.teams || !payload.data?.regulations) {
          throw new Error('O servidor retornou dados da conta inválidos.');
        }
        const sent = JSON.parse(JSON.stringify(pending)) as Pending;
        const merged = mergePending(payload.data, sent);
        if (stopped) break;
        if (Object.keys(sent.teams).length || Object.keys(sent.regulations).length) {
          const saved = await fetch('/api/account-data', {
            method: 'PUT',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ revision: payload.revision, data: merged }),
          });
          if (saved.status === 409) continue;
          if (!saved.ok) throw new Error(`Erro ao salvar dados da conta (HTTP ${saved.status}).`);
          if (stopped) break;
          for (const kind of ['teams', 'regulations'] as const) {
            for (const [id, entry] of Object.entries(sent[kind])) {
              if (JSON.stringify(pending[kind][id]) === JSON.stringify(entry)) delete pending[kind][id];
            }
          }
          if (!savePending()) break;
        }
        const visible = mergePending(merged, pending);
        applying = true;
        try {
          useTeamsStore.setState((state) => ({
            teams: [...state.teams.filter((item) => item.ownerUserId !== userId), ...Object.values(visible.teams).filter((item): item is CompetitiveTeam => item !== null)],
          }));
          useRegulationsStore.setState((state) => ({
            regulations: [...state.regulations.filter((item) => item.ownerUserId !== userId), ...Object.values(visible.regulations).filter((item): item is Regulation => item !== null)],
          }));
        } finally {
          applying = false;
        }
        useAccountSyncStatus.setState({ error: null, hasLoaded: true });
        if (!Object.keys(pending.teams).length && !Object.keys(pending.regulations).length) return;
      }
      if (!stopped) throw new Error('Não foi possível sincronizar alterações concorrentes. Tente novamente.');
    } catch (error) {
      if (!stopped) {
        console.error('Falha na sincronização da conta:', error);
        useAccountSyncStatus.setState({ error: error instanceof Error ? error.message : 'Não foi possível sincronizar equipes e regulações.' });
      }
    } finally {
      running = false;
      if (!stopped) useAccountSyncStatus.setState({ isSyncing: false });
    }
  }

  void sync();
  const interval = window.setInterval(() => {
    if (document.visibilityState === 'visible') void sync();
  }, 15000);
  return () => {
    stopped = true;
    useAccountSyncStatus.setState({ isSyncing: false, hasLoaded: false });
    window.clearInterval(interval);
    unsubscribeTeams();
    unsubscribeRegulations();
  };
}
