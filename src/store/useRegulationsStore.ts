import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Regulation } from '../domain/models/regulation';
import { Tournament } from '../domain/models/tournament';
import { PortableRegulationInput } from '../domain/serializers/regulationSerializer';
import { useAuthStore } from './useAuthStore';
import { useTournamentsStore } from './useTournamentsStore';

interface RegulationsState {
  regulations: Regulation[];
  activeRegulationId: string | null;
  dismissedTournamentRegulations: Record<string, string[]>;
  claimLegacyRegulations: (userId: string) => void;
  addRegulation: (regulation: Omit<Regulation, 'id' | 'updatedAt'>) => Regulation;
  ensureTournamentRegulation: (tournamentId: string, snapshot: Regulation) => Regulation;
  syncTournamentRegulation: (tournament: Tournament, userId: string, createIfMissing: boolean) => void;
  importRegulations: (items: PortableRegulationInput[]) => Regulation[];
  updateRegulation: (id: string, patch: Partial<Omit<Regulation, 'id'>>) => void;
  deleteRegulation: (id: string) => void;
  duplicateRegulation: (id: string) => Regulation | null;
  setActiveRegulationId: (id: string | null) => void;
  togglePokemonInRegulation: (regulationId: string, pokemonId: number) => void;
}

export const useRegulationsStore = create<RegulationsState>()(
  persist(
    (set, get) => ({
      regulations: [],
      activeRegulationId: null,
      dismissedTournamentRegulations: {},

      claimLegacyRegulations: (userId) => {
        set((state) => {
          const updated = state.regulations.map((r) =>
            r.ownerUserId ? r : { ...r, ownerUserId: userId }
          );
          const userRegs = updated.filter((r) => r.ownerUserId === userId);

          return {
            regulations: updated,
            activeRegulationId: state.activeRegulationId ?? userRegs[0]?.id ?? null,
          };
        });
      },

      addRegulation: (data) => {
        const currentUserId = useAuthStore.getState().session?.userId;
        const newReg: Regulation = {
          ...data,
          ownerUserId: data.ownerUserId ?? currentUserId,
          id: crypto.randomUUID(),
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          regulations: [newReg, ...state.regulations],
          activeRegulationId: newReg.id,
        }));
        return newReg;
      },

      ensureTournamentRegulation: (tournamentId, snapshot) => {
        const userId = useAuthStore.getState().session?.userId;
        if (userId && get().dismissedTournamentRegulations[userId]?.includes(tournamentId)) {
          set((state) => ({
            dismissedTournamentRegulations: {
              ...state.dismissedTournamentRegulations,
              [userId]: state.dismissedTournamentRegulations[userId].filter((id) => id !== tournamentId),
            },
          }));
        }
        const belongsToUser = (reg: Regulation) => !reg.ownerUserId || reg.ownerUserId === userId;
        const existing = get().regulations.find(
          (reg) => reg.sourceTournamentId === tournamentId && belongsToUser(reg)
        );
        const original = get().regulations.find((reg) => reg.id === snapshot.id && belongsToUser(reg));
        if (!existing && original) return original;
        const data = {
          name: snapshot.name,
          description: snapshot.description,
          generation: snapshot.generation,
          versionGroup: snapshot.versionGroup,
          battleFormat: snapshot.battleFormat,
          ruleType: snapshot.ruleType,
          allowedPokemonIds: [...snapshot.allowedPokemonIds],
          bannedPokemonIds: [...snapshot.bannedPokemonIds],
          sourceTournamentId: tournamentId,
        };
        if (!existing) return get().addRegulation(data);

        const updated: Regulation = {
          ...existing,
          ...data,
          updatedAt: snapshot.updatedAt,
        };
        if (JSON.stringify(existing) !== JSON.stringify(updated)) {
          set((state) => ({
            regulations: state.regulations.map((reg) => reg.id === existing.id ? updated : reg),
          }));
        }
        return updated;
      },

      syncTournamentRegulation: (tournament, userId, createIfMissing) => {
        const isOrganizer = tournament.organizerUserId === userId;
        const isParticipant = tournament.participants.some((participant) => participant.userId === userId);
        const hasLinkedRegulation = get().regulations.some((reg) =>
          reg.sourceTournamentId === tournament.id && (!reg.ownerUserId || reg.ownerUserId === userId)
        );
        if (!isOrganizer && !isParticipant && !hasLinkedRegulation) return;
        if (!hasLinkedRegulation && get().dismissedTournamentRegulations[userId]?.includes(tournament.id)) return;

        if (tournament.pokemonVoteOverrides) {
          set((state) => {
            const original = state.regulations.find(
              (reg) => reg.id === tournament.regulationSnapshot.id &&
                (!reg.ownerUserId || reg.ownerUserId === userId) && !reg.sourceTournamentId
            );
            if (!original) return state;
            const applied = { ...original.appliedTournamentVotes?.[tournament.id] };
            let allowed = [...original.allowedPokemonIds];
            let banned = [...original.bannedPokemonIds];
            let changed = false;
            for (const [id, action] of Object.entries(tournament.pokemonVoteOverrides ?? {})) {
              const version = tournament.pokemonVoteOverrideVersions?.[id] ?? `legacy:${action}`;
              const previous = applied[id];
              if (previous === version || (previous && !previous.startsWith('legacy:') &&
                  (version.startsWith('legacy:') || previous >= version))) continue;
              const pokemonId = Number(id);
              if (original.ruleType === 'only_selected') {
                allowed = allowed.filter((value) => value !== pokemonId);
                if (action === 'unban') allowed.push(pokemonId);
              } else {
                banned = banned.filter((value) => value !== pokemonId);
                if (action === 'ban') banned.push(pokemonId);
              }
              applied[id] = version;
              changed = true;
            }
            if (!changed) return state;
            return {
              regulations: state.regulations.map((reg) => reg === original ? {
                ...reg,
                allowedPokemonIds: allowed,
                bannedPokemonIds: banned,
                appliedTournamentVotes: { ...reg.appliedTournamentVotes, [tournament.id]: applied },
                updatedAt: new Date().toISOString(),
              } : reg),
            };
          });
        }
        const hasRegulation = get().regulations.some((reg) =>
          (!reg.ownerUserId || reg.ownerUserId === userId) &&
          (reg.sourceTournamentId === tournament.id || reg.id === tournament.regulationSnapshot.id)
        );
        if (hasRegulation || (createIfMissing && (isOrganizer || isParticipant))) {
          get().ensureTournamentRegulation(tournament.id, tournament.regulationSnapshot);
        }
      },

      importRegulations: (items) => {
        if (items.length === 0) return [];
        const currentUserId = useAuthStore.getState().session?.userId;
        const now = new Date().toISOString();

        const created: Regulation[] = items.map((item) => ({
          ...item,
          ownerUserId: currentUserId,
          id: crypto.randomUUID(),
          allowedPokemonIds: [...item.allowedPokemonIds],
          bannedPokemonIds: [...item.bannedPokemonIds],
          updatedAt: now,
        }));

        set((state) => ({
          regulations: [...created, ...state.regulations],
          activeRegulationId: created[0]?.id ?? state.activeRegulationId,
        }));

        return created;
      },

      updateRegulation: (id, patch) => {
        set((state) => ({
          regulations: state.regulations.map((reg) =>
            reg.id === id ? { ...reg, ...patch, updatedAt: new Date().toISOString() } : reg
          ),
        }));
        const updatedRegulation = get().regulations.find((reg) => reg.id === id);
        if (updatedRegulation) {
          useTournamentsStore.getState().updateTournamentRegulation(updatedRegulation);
        }
      },

      deleteRegulation: (id) => {
        set((state) => {
          const removed = state.regulations.find((regulation) => regulation.id === id);
          const userId = useAuthStore.getState().session?.userId;
          const tournamentIds = userId && removed && (!removed.ownerUserId || removed.ownerUserId === userId)
            ? useTournamentsStore.getState().tournaments
                .filter((tournament) => tournament.id === removed.sourceTournamentId ||
                  (tournament.regulationSnapshot.id === id &&
                    (tournament.organizerUserId === userId || tournament.participants.some((participant) => participant.userId === userId))))
                .map((tournament) => tournament.id)
            : [];
          if (removed?.sourceTournamentId && userId && (!removed.ownerUserId || removed.ownerUserId === userId) &&
              !tournamentIds.includes(removed.sourceTournamentId)) {
            tournamentIds.push(removed.sourceTournamentId);
          }
          const remaining = state.regulations.filter((r) => r.id !== id);
          return {
            regulations: remaining,
            dismissedTournamentRegulations: userId && tournamentIds.length
              ? {
                  ...state.dismissedTournamentRegulations,
                  [userId]: Array.from(new Set([...(state.dismissedTournamentRegulations[userId] ?? []), ...tournamentIds])),
                }
              : state.dismissedTournamentRegulations,
            activeRegulationId:
              state.activeRegulationId === id ? (remaining[0]?.id ?? null) : state.activeRegulationId,
          };
        });
      },

      duplicateRegulation: (id) => {
        const source = get().regulations.find((r) => r.id === id);
        if (!source) return null;
        const currentUserId = useAuthStore.getState().session?.userId ?? source.ownerUserId;
        const { sourceTournamentId: _sourceTournamentId, appliedTournamentVotes: _appliedTournamentVotes, ...independentSource } = source;
        const copy: Regulation = {
          ...independentSource,
          ownerUserId: currentUserId,
          id: crypto.randomUUID(),
          name: `${source.name} (Cópia)`,
          allowedPokemonIds: [...source.allowedPokemonIds],
          bannedPokemonIds: [...source.bannedPokemonIds],
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          regulations: [copy, ...state.regulations],
          activeRegulationId: copy.id,
        }));
        return copy;
      },

      setActiveRegulationId: (id) => set({ activeRegulationId: id }),

      togglePokemonInRegulation: (regulationId, pokemonId) => {
        set((state) => ({
          regulations: state.regulations.map((reg) => {
            if (reg.id !== regulationId) return reg;

            if (reg.ruleType === 'only_selected') {
              const exists = reg.allowedPokemonIds.includes(pokemonId);
              const nextAllowed = exists
                ? reg.allowedPokemonIds.filter((id) => id !== pokemonId)
                : [...reg.allowedPokemonIds, pokemonId];
              return {
                ...reg,
                allowedPokemonIds: nextAllowed,
                bannedPokemonIds: reg.bannedPokemonIds.filter((id) => id !== pokemonId),
                updatedAt: new Date().toISOString(),
              };
            }

            const exists = reg.bannedPokemonIds.includes(pokemonId);
            const nextBanned = exists
              ? reg.bannedPokemonIds.filter((id) => id !== pokemonId)
              : [...reg.bannedPokemonIds, pokemonId];
            return {
              ...reg,
              bannedPokemonIds: nextBanned,
              allowedPokemonIds: reg.allowedPokemonIds.filter((id) => id !== pokemonId),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        const updatedRegulation = get().regulations.find((reg) => reg.id === regulationId);
        if (updatedRegulation) {
          useTournamentsStore.getState().updateTournamentRegulation(updatedRegulation);
        }
      },
    }),
    {
      name: 'poke-builder-regulations-v2',
    }
  )
);
