import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CompetitiveTeam, TeamMember } from '../domain/models/team';
import { enforceMegaStoneOnMember } from '../domain/constants/megaStones';
import { useAuthStore } from './useAuthStore';

interface TeamsState {
  teams: CompetitiveTeam[];
  activeTeamId: string | null;
  claimLegacyTeams: (userId: string) => void;
  createTeam: (name: string, regulationId: string) => CompetitiveTeam;
  updateTeamMeta: (id: string, patch: { name?: string; regulationId?: string }) => void;
  duplicateTeam: (id: string) => CompetitiveTeam | null;
  deleteTeam: (id: string) => void;
  setActiveTeamId: (id: string | null) => void;
  setTeamSlotMember: (teamId: string, slotIndex: number, member: TeamMember | null) => void;
  replaceTeamMembers: (teamId: string, members: (TeamMember | null)[]) => void;
  updateTeamSlotMember: (
    teamId: string,
    slotIndex: number,
    patch: Partial<TeamMember>
  ) => void;
}

export const useTeamsStore = create<TeamsState>()(
  persist(
    (set, get) => ({
      teams: [],
      activeTeamId: null,

      claimLegacyTeams: (userId) => {
        set((state) => {
          const hasLegacy = state.teams.some((t) => !t.ownerUserId);
          if (!hasLegacy) return state;
          return {
            teams: state.teams.map((t) => (t.ownerUserId ? t : { ...t, ownerUserId: userId })),
          };
        });
      },

      createTeam: (name, regulationId) => {
        const currentUserId = useAuthStore.getState().session?.userId;
        const newTeam: CompetitiveTeam = {
          id: crypto.randomUUID(),
          ownerUserId: currentUserId,
          name,
          regulationId,
          members: [null, null, null, null, null, null],
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          teams: [newTeam, ...state.teams],
          activeTeamId: newTeam.id,
        }));
        return newTeam;
      },

      updateTeamMeta: (id, patch) => {
        set((state) => ({
          teams: state.teams.map((t) =>
            t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
          ),
        }));
      },

      duplicateTeam: (id) => {
        const source = get().teams.find((t) => t.id === id);
        if (!source) return null;
        const currentUserId = useAuthStore.getState().session?.userId ?? source.ownerUserId;
        const copy: CompetitiveTeam = {
          ...source,
          ownerUserId: currentUserId,
          id: crypto.randomUUID(),
          name: `${source.name} (Cópia)`,
          members: source.members.map((m) =>
            m
              ? {
                  ...m,
                  evs: { ...m.evs },
                  ivs: { ...m.ivs },
                  moves: [...m.moves],
                }
              : null
          ),
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          teams: [copy, ...state.teams],
          activeTeamId: copy.id,
        }));
        return copy;
      },

      deleteTeam: (id) => {
        set((state) => {
          const remaining = state.teams.filter((t) => t.id !== id);
          return {
            teams: remaining,
            activeTeamId:
              state.activeTeamId === id ? (remaining[0]?.id ?? null) : state.activeTeamId,
          };
        });
      },

      setActiveTeamId: (id) => set({ activeTeamId: id }),

      setTeamSlotMember: (teamId, slotIndex, member) => {
        set((state) => ({
          teams: state.teams.map((team) => {
            if (team.id !== teamId) return team;
            const nextMembers = [...team.members];
            nextMembers[slotIndex] = member
              ? enforceMegaStoneOnMember({ ...member, slot: slotIndex + 1 })
              : null;
            return {
              ...team,
              members: nextMembers,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },

      replaceTeamMembers: (teamId, members) => {
        set((state) => ({
          teams: state.teams.map((team) => {
            if (team.id !== teamId) return team;
            const normalizedMembers: (TeamMember | null)[] = Array.from(
              { length: 6 },
              (_, idx) => {
                const candidate = members[idx] ?? null;
                return candidate
                  ? enforceMegaStoneOnMember({ ...candidate, slot: idx + 1 })
                  : null;
              }
            );
            return {
              ...team,
              members: normalizedMembers,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },

      updateTeamSlotMember: (teamId, slotIndex, patch) => {
        set((state) => ({
          teams: state.teams.map((team) => {
            if (team.id !== teamId) return team;
            const current = team.members[slotIndex];
            if (!current) return team;
            const nextMembers = [...team.members];
            nextMembers[slotIndex] = enforceMegaStoneOnMember({ ...current, ...patch });
            return {
              ...team,
              members: nextMembers,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },
    }),
    {
      name: 'poke-builder-teams-v2',
    }
  )
);
