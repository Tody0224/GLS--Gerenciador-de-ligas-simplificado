import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Regulation } from '../domain/models/regulation';
import { PortableRegulationInput } from '../domain/serializers/regulationSerializer';
import { useAuthStore } from './useAuthStore';
import { useTournamentsStore } from './useTournamentsStore';

interface RegulationsState {
  regulations: Regulation[];
  activeRegulationId: string | null;
  claimLegacyRegulations: (userId: string) => void;
  addRegulation: (regulation: Omit<Regulation, 'id' | 'updatedAt'>) => Regulation;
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
          const remaining = state.regulations.filter((r) => r.id !== id);
          return {
            regulations: remaining,
            activeRegulationId:
              state.activeRegulationId === id ? (remaining[0]?.id ?? null) : state.activeRegulationId,
          };
        });
      },

      duplicateRegulation: (id) => {
        const source = get().regulations.find((r) => r.id === id);
        if (!source) return null;
        const currentUserId = useAuthStore.getState().session?.userId ?? source.ownerUserId;
        const copy: Regulation = {
          ...source,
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
