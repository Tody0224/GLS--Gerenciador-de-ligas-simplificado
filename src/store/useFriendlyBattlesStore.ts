import { create } from 'zustand';
import {
  formatFriendlyBattleSummaryLabel,
  FriendlyBattleFormat,
  FriendlyRegulationLike,
} from '../domain/friendlyBattleRules';
import { CompetitiveTeam } from '../domain/models/team';
import { useAuthStore } from './useAuthStore';

export type { FriendlyBattleFormat, FriendlyRegulationLike };

export interface FriendlyBattleInvite {
  id: string;
  status: 'pending' | 'ready' | 'active' | 'completed' | 'declined' | 'cancelled';
  battleFormat: FriendlyBattleFormat;
  generation: number;
  format: string;
  customRules: string[];
  regulation: FriendlyRegulationLike | null;
  regulationName: string | null;
  challengerId: string;
  challengerUsername: string;
  targetId: string;
  targetUsername: string;
  playerAReady: boolean;
  playerBReady: boolean;
  bothPlayersReady: boolean;
  battleRoomId: string | null;
  winnerId: string | null;
  winnerName: string | null;
  scoreA: number;
  scoreB: number;
  gameNumber?: number;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveFriendlyArena {
  inviteId: string;
  battleUrl: string;
  playerAName: string;
  playerBName: string;
  formatLabel: string;
  mode: 'player' | 'spectator';
  initialScoreA?: number;
  initialScoreB?: number;
}

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface FriendlyBattlesState {
  invites: FriendlyBattleInvite[];
  spectatableBattles: FriendlyBattleInvite[];
  isSyncing: boolean;
  activeArena: ActiveFriendlyArena | null;
  inviteModal: {
    isOpen: boolean;
    prefilledUsername: string;
    prefilledUserId: string;
  };
  openInviteModal: (options?: { username?: string; userId?: string }) => void;
  closeInviteModal: () => void;
  closeArena: () => void;
  resetForLogout: () => void;
  syncFriendlyBattles: () => Promise<void>;
  sendFriendlyInvite: (params: {
    targetUserId?: string;
    targetUsername?: string;
    battleFormat: FriendlyBattleFormat;
    generation?: number;
    customRules?: string[];
    regulationSnapshot?: FriendlyRegulationLike | null;
    teamSnapshot: CompetitiveTeam;
  }) => Promise<ActionResult>;
  acceptFriendlyInvite: (params: {
    inviteId: string;
    teamSnapshot: CompetitiveTeam;
  }) => Promise<ActionResult>;
  joinFriendlyBattle: (params: {
    inviteId: string;
    teamSnapshot?: CompetitiveTeam | null;
  }) => Promise<ActionResult>;
  spectateFriendlyBattle: (inviteId: string) => Promise<ActionResult>;
  declineFriendlyInvite: (inviteId: string) => Promise<ActionResult>;
}

function getAuthHeaders(): { token: string | null; headers: Record<string, string> } {
  const token = useAuthStore.getState().session?.token ?? null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return { token, headers };
}

export function formatFriendlyBattleLabel(
  battleFormat: FriendlyBattleFormat,
  options?: { regulationName?: string | null; customRules?: string[] | null }
): string {
  return formatFriendlyBattleSummaryLabel({
    battleFormat,
    regulationName: options?.regulationName ?? null,
    customRules: options?.customRules ?? null,
  });
}

export const useFriendlyBattlesStore = create<FriendlyBattlesState>((set, get) => ({
  invites: [],
  spectatableBattles: [],
  isSyncing: false,
  activeArena: null,
  inviteModal: {
    isOpen: false,
    prefilledUsername: '',
    prefilledUserId: '',
  },

  openInviteModal: (options) => {
    set({
      inviteModal: {
        isOpen: true,
        prefilledUsername: options?.username?.trim() ?? '',
        prefilledUserId: options?.userId?.trim() ?? '',
      },
    });
  },

  closeInviteModal: () => {
    set({
      inviteModal: {
        isOpen: false,
        prefilledUsername: '',
        prefilledUserId: '',
      },
    });
  },

  closeArena: () => {
    set({ activeArena: null });
    void get().syncFriendlyBattles();
  },

  resetForLogout: () => {
    set({
      invites: [],
      spectatableBattles: [],
      isSyncing: false,
      activeArena: null,
      inviteModal: { isOpen: false, prefilledUsername: '', prefilledUserId: '' },
    });
  },

  syncFriendlyBattles: async () => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      set({ invites: [], spectatableBattles: [] });
      return;
    }

    set({ isSyncing: true });
    try {
      const res = await fetch('/api/friendly-battles', {
        headers: { Authorization: headers.Authorization },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        invites?: FriendlyBattleInvite[];
        spectatableBattles?: FriendlyBattleInvite[];
      };
      if (data.ok && Array.isArray(data.invites)) {
        set({
          invites: data.invites,
          spectatableBattles: Array.isArray(data.spectatableBattles)
            ? data.spectatableBattles
            : [],
        });
      }
    } catch {
      // Ignora falhas momentâneas de rede durante sincronização periódica
    } finally {
      set({ isSyncing: false });
    }
  },

  sendFriendlyInvite: async ({
    targetUserId,
    targetUsername,
    battleFormat,
    generation = 9,
    customRules,
    regulationSnapshot = null,
    teamSnapshot,
  }) => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      return {
        ok: false,
        error: 'Sua sessão expirou. Faça login novamente para enviar convites de batalha.',
      };
    }

    try {
      const res = await fetch('/api/friendly-battles/invite', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetUserId: targetUserId?.trim() || undefined,
          targetUsername: targetUsername?.trim() || undefined,
          battleFormat,
          generation,
          customRules,
          regulationSnapshot,
          teamSnapshot,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        battleUrl?: string;
        invite?: FriendlyBattleInvite;
      };

      if (!res.ok || !data.ok || !data.battleUrl || !data.invite) {
        return {
          ok: false,
          error: data.error || 'Não foi possível enviar o convite de batalha.',
        };
      }

      set({
        inviteModal: { isOpen: false, prefilledUsername: '', prefilledUserId: '' },
        activeArena: {
          inviteId: data.invite.id,
          battleUrl: data.battleUrl,
          playerAName: data.invite.challengerUsername,
          playerBName: data.invite.targetUsername,
          formatLabel: formatFriendlyBattleLabel(data.invite.battleFormat, {
            regulationName: data.invite.regulationName,
            customRules: data.invite.customRules,
          }),
          mode: 'player',
          initialScoreA: data.invite.scoreA ?? 0,
          initialScoreB: data.invite.scoreB ?? 0,
        },
      });
      void get().syncFriendlyBattles();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao enviar o convite de batalha.' };
    }
  },

  acceptFriendlyInvite: async ({ inviteId, teamSnapshot }) => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      return {
        ok: false,
        error: 'Sua sessão expirou. Faça login novamente para aceitar a batalha.',
      };
    }

    try {
      const res = await fetch(`/api/friendly-battles/${encodeURIComponent(inviteId)}/accept`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ teamSnapshot }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        battleUrl?: string;
        invite?: FriendlyBattleInvite;
      };

      if (!res.ok || !data.ok || !data.battleUrl || !data.invite) {
        return {
          ok: false,
          error: data.error || 'Não foi possível aceitar o convite de batalha.',
        };
      }

      set({
        activeArena: {
          inviteId: data.invite.id,
          battleUrl: data.battleUrl,
          playerAName: data.invite.challengerUsername,
          playerBName: data.invite.targetUsername,
          formatLabel: formatFriendlyBattleLabel(data.invite.battleFormat, {
            regulationName: data.invite.regulationName,
            customRules: data.invite.customRules,
          }),
          mode: 'player',
          initialScoreA: data.invite.scoreA ?? 0,
          initialScoreB: data.invite.scoreB ?? 0,
        },
      });
      void get().syncFriendlyBattles();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao aceitar o convite de batalha.' };
    }
  },

  joinFriendlyBattle: async ({ inviteId, teamSnapshot = null }) => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      return {
        ok: false,
        error: 'Sua sessão expirou. Faça login novamente para abrir a arena.',
      };
    }

    try {
      const res = await fetch(`/api/friendly-battles/${encodeURIComponent(inviteId)}/join`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ teamSnapshot }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        battleUrl?: string;
        invite?: FriendlyBattleInvite;
      };

      if (!res.ok || !data.ok || !data.battleUrl || !data.invite) {
        return {
          ok: false,
          error: data.error || 'Não foi possível reabrir a arena amistosa.',
        };
      }

      set({
        activeArena: {
          inviteId: data.invite.id,
          battleUrl: data.battleUrl,
          playerAName: data.invite.challengerUsername,
          playerBName: data.invite.targetUsername,
          formatLabel: formatFriendlyBattleLabel(data.invite.battleFormat, {
            regulationName: data.invite.regulationName,
            customRules: data.invite.customRules,
          }),
          mode: 'player',
          initialScoreA: data.invite.scoreA ?? 0,
          initialScoreB: data.invite.scoreB ?? 0,
        },
      });
      void get().syncFriendlyBattles();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao abrir a arena amistosa.' };
    }
  },

  spectateFriendlyBattle: async (inviteId) => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      return {
        ok: false,
        error: 'Sua sessão expirou. Faça login novamente para assistir à batalha.',
      };
    }

    try {
      const res = await fetch(`/api/friendly-battles/${encodeURIComponent(inviteId)}/spectate`, {
        method: 'POST',
        headers,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        battleUrl?: string;
        invite?: FriendlyBattleInvite;
      };

      if (!res.ok || !data.ok || !data.battleUrl || !data.invite) {
        return {
          ok: false,
          error: data.error || 'Não foi possível entrar como espectador.',
        };
      }

      set({
        activeArena: {
          inviteId: data.invite.id,
          battleUrl: data.battleUrl,
          playerAName: data.invite.challengerUsername,
          playerBName: data.invite.targetUsername,
          formatLabel: formatFriendlyBattleLabel(data.invite.battleFormat, {
            regulationName: data.invite.regulationName,
            customRules: data.invite.customRules,
          }),
          mode: 'spectator',
          initialScoreA: data.invite.scoreA ?? 0,
          initialScoreB: data.invite.scoreB ?? 0,
        },
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao abrir o modo espectador.' };
    }
  },

  declineFriendlyInvite: async (inviteId) => {
    const { token, headers } = getAuthHeaders();
    if (!token) {
      return { ok: false, error: 'Sessão expirada. Faça login novamente.' };
    }

    try {
      const res = await fetch(`/api/friendly-battles/${encodeURIComponent(inviteId)}/decline`, {
        method: 'POST',
        headers,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error || 'Não foi possível cancelar o convite.',
        };
      }
      void get().syncFriendlyBattles();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao cancelar o convite.' };
    }
  },
}));
