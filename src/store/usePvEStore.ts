import { create } from 'zustand';
import {
  PvEActiveSession,
  PvEFormat,
  PvEMode,
  PvEOverviewResponse,
  PvERoguelikeRun,
} from '../domain/models/pve';
import { useAuthStore } from './useAuthStore';

interface StartPvEParams {
  mode: PvEMode;
  format?: PvEFormat;
  rentalOptionIndex?: number;
}

interface PickTowerChoiceParams {
  choiceId?: string;
  choiceIds?: string[];
  replaceIndex?: number;
  skip?: boolean;
}

interface PvEState {
  overview: PvEOverviewResponse | null;
  loading: boolean;
  starting: boolean;
  mutatingRun: boolean;
  error: string | null;
  activeTab: PvEMode;
  dailyFormat: PvEFormat;
  activeSession: PvEActiveSession | null;

  setActiveTab: (tab: PvEMode) => void;
  setDailyFormat: (format: PvEFormat) => void;
  clearError: () => void;
  fetchOverview: (silent?: boolean) => Promise<void>;
  startBattle: (params: StartPvEParams) => Promise<{ ok: boolean; error?: string }>;
  startTowerRun: (format: PvEFormat) => Promise<{ ok: boolean; error?: string }>;
  pickTowerChoice: (params: PickTowerChoiceParams) => Promise<{ ok: boolean; error?: string }>;
  abandonTowerRun: () => Promise<{ ok: boolean; error?: string }>;
  closeArena: (forfeitIfActive?: boolean) => Promise<void>;
}

function getAuthHeaders(): Record<string, string> {
  const token = useAuthStore.getState().session?.token;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export const usePvEStore = create<PvEState>((set, get) => ({
  overview: null,
  loading: false,
  starting: false,
  mutatingRun: false,
  error: null,
  activeTab: 'daily',
  dailyFormat: 'singles',
  activeSession: null,

  setActiveTab: (tab) => set({ activeTab: tab, error: null }),

  setDailyFormat: (dailyFormat) => set({ dailyFormat, error: null }),

  clearError: () => set({ error: null }),

  fetchOverview: async (silent = false) => {
    const token = useAuthStore.getState().session?.token;
    if (!token) {
      set({ error: 'Faça login para acessar a Arena PvE.', loading: false });
      return;
    }

    if (!silent) {
      set({ loading: true, error: null });
    }

    try {
      const res = await fetch('/api/pve/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        set({
          loading: false,
          error: data?.error || 'Não foi possível carregar o modo PvE.',
        });
        return;
      }

      const isInitialLoad = get().overview === null;
      const nextDailyFormat: PvEFormat = isInitialLoad
        ? data.dailyChallenge?.format === 'doubles'
          ? 'doubles'
          : 'singles'
        : get().dailyFormat;

      set({
        overview: data as PvEOverviewResponse,
        dailyFormat: nextDailyFormat,
        loading: false,
        error: null,
      });
    } catch {
      set({
        loading: false,
        error: 'Erro de conexão ao carregar o modo PvE.',
      });
    }
  },

  startBattle: async (params) => {
    const token = useAuthStore.getState().session?.token;
    if (!token) {
      const msg = 'Sessão expirada. Entre novamente para jogar.';
      set({ error: msg });
      return { ok: false, error: msg };
    }

    set({ starting: true, error: null });
    try {
      const res = await fetch('/api/pve/start', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.session) {
        const msg = data?.error || 'Não foi possível iniciar a batalha PvE.';
        set({ starting: false, error: msg });
        return { ok: false, error: msg };
      }

      set({
        activeSession: data.session as PvEActiveSession,
        starting: false,
        error: null,
      });
      return { ok: true };
    } catch {
      const msg = 'Falha de rede ao iniciar a sala de batalha PvE.';
      set({ starting: false, error: msg });
      return { ok: false, error: msg };
    }
  },

  startTowerRun: async (format) => {
    const token = useAuthStore.getState().session?.token;
    if (!token) {
      const msg = 'Sessão expirada. Entre novamente para jogar.';
      set({ error: msg });
      return { ok: false, error: msg };
    }

    set({ mutatingRun: true, error: null });
    try {
      const res = await fetch('/api/pve/tower/run/start', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ format }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.towerRun) {
        const msg = data?.error || 'Não foi possível iniciar a Torre Roguelike.';
        set({ mutatingRun: false, error: msg });
        return { ok: false, error: msg };
      }

      const prevOverview = get().overview;
      if (prevOverview) {
        set({
          overview: {
            ...prevOverview,
            tower: {
              ...prevOverview.tower,
              activeRun: data.towerRun as PvERoguelikeRun,
            },
          },
          mutatingRun: false,
          error: null,
        });
      } else {
        set({ mutatingRun: false, error: null });
        await get().fetchOverview(true);
      }
      return { ok: true };
    } catch {
      const msg = 'Falha de rede ao iniciar a Torre Roguelike.';
      set({ mutatingRun: false, error: msg });
      return { ok: false, error: msg };
    }
  },

  pickTowerChoice: async (params) => {
    const token = useAuthStore.getState().session?.token;
    if (!token) {
      const msg = 'Sessão expirada. Entre novamente para jogar.';
      set({ error: msg });
      return { ok: false, error: msg };
    }

    set({ mutatingRun: true, error: null });
    try {
      const res = await fetch('/api/pve/tower/run/pick', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.towerRun) {
        const msg = data?.error || 'Não foi possível registrar sua escolha.';
        set({ mutatingRun: false, error: msg });
        return { ok: false, error: msg };
      }

      const prevOverview = get().overview;
      if (prevOverview) {
        set({
          overview: {
            ...prevOverview,
            tower: {
              ...prevOverview.tower,
              activeRun: data.towerRun as PvERoguelikeRun,
            },
          },
          mutatingRun: false,
          error: null,
        });
      } else {
        set({ mutatingRun: false, error: null });
        await get().fetchOverview(true);
      }
      return { ok: true };
    } catch {
      const msg = 'Falha de rede ao confirmar Pokémon escolhido.';
      set({ mutatingRun: false, error: msg });
      return { ok: false, error: msg };
    }
  },

  abandonTowerRun: async () => {
    const token = useAuthStore.getState().session?.token;
    if (!token) {
      const msg = 'Sessão expirada.';
      set({ error: msg });
      return { ok: false, error: msg };
    }

    set({ mutatingRun: true, error: null });
    try {
      const res = await fetch('/api/pve/tower/run/abandon', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        const msg = data?.error || 'Não foi possível reiniciar a escalada.';
        set({ mutatingRun: false, error: msg });
        return { ok: false, error: msg };
      }

      const prevOverview = get().overview;
      if (prevOverview) {
        set({
          overview: {
            ...prevOverview,
            tower: {
              ...prevOverview.tower,
              activeRun: null,
            },
          },
          mutatingRun: false,
          error: null,
        });
      } else {
        set({ mutatingRun: false, error: null });
      }
      return { ok: true };
    } catch {
      const msg = 'Falha de rede ao reiniciar a escalada.';
      set({ mutatingRun: false, error: msg });
      return { ok: false, error: msg };
    }
  },

  closeArena: async (forfeitIfActive = false) => {
    const session = get().activeSession;
    const token = useAuthStore.getState().session?.token;

    if (session && forfeitIfActive && token) {
      try {
        await fetch(`/api/pve/sessions/${encodeURIComponent(session.sessionId)}/leave`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignora erro de saída ao fechar o modal
      }
    }

    set({ activeSession: null });
    await get().fetchOverview(true);
  },
}));
