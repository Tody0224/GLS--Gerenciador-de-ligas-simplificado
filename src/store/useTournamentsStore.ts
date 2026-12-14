import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Regulation } from '../domain/models/regulation';
import { CompetitiveTeam } from '../domain/models/team';
import {
  hasParticipantSubmittedTeam,
  SeriesFormat,
  TopCutSize,
  Tournament,
  TournamentParticipant,
  TournamentFormat,
} from '../domain/models/tournament';
import { SNAKE_DRAFT_PICK_COUNT } from '../domain/calculators/snakeDraft';
import {
  createPokemonAuctionState,
  nominatePokemon as nominateAuctionPokemon,
  placePokemonAuctionBid as placeAuctionBid,
  resolvePokemonAuctionLot as resolveAuctionLot,
  startPokemonAuction as initializePokemonAuction,
  validateMatchPokemonLineup,
} from '../domain/calculators/pokemonAuction';
import {
  buildTeamPreview,
  cloneRegulationSnapshot,
  cloneTeamSnapshot,
} from '../domain/calculators/teamPreview';
import {
  computeSwissStandings,
  generateSwissRoundPairings,
  recalculateParticipantsSwissStats,
  suggestSwissRounds,
  suggestTopCutSize,
  validateSeriesScore,
} from '../domain/calculators/swissEngine';
import {
  generateTopCutBracket,
  propagateTopCutMatchResult,
} from '../domain/calculators/topCutBracket';
import { validateTeamAgainstRegulation } from '../domain/validators/teamValidator';
import { isPokemonAllowedInRegulation } from '../domain/validators/regulationValidator';
import { useAuthStore } from './useAuthStore';

function generateInviteCode(existingCodes: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    code = `PK-${suffix}`;
  } while (existingCodes.has(code));
  return code;
}

export function sanitizeTournament(tournament: Tournament): Tournament {
  if (!tournament) return tournament;
  const safeId = tournament.id || crypto.randomUUID();
  const safeInvite =
    tournament.inviteCode && typeof tournament.inviteCode === 'string'
      ? tournament.inviteCode.trim().toUpperCase()
      : `PK-${safeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'ABCDEF'}`;

  return {
    ...tournament,
    id: safeId,
    inviteCode: safeInvite,
    topCutSize: tournament.topCutSize ?? 4,
    totalSwissRounds: tournament.totalSwissRounds ?? 3,
    participants: Array.isArray(tournament.participants) ? tournament.participants : [],
    matches: Array.isArray(tournament.matches) ? tournament.matches : [],
  };
}

export function extractInviteCode(rawInput: string): string {
  if (!rawInput || typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/campeonatos\/convite\/([^/?#\s]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

class TournamentDeletedOnServerError extends Error {
  constructor() {
    super('Este campeonato foi excluído permanentemente no servidor.');
  }
}

async function pushTournamentToServer(tournament: Tournament): Promise<Tournament | undefined> {
  const token = useAuthStore.getState().session?.token;
  const response = await fetch(`/api/tournaments/${tournament.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ tournament }),
  });
  if (!response.ok) {
    if (response.status === 410) {
      throw new TournamentDeletedOnServerError();
    }
    if (response.status === 409) {
      const data = (await response.json()) as { error?: string };
      throw new Error(data.error ?? 'O servidor recusou a atualização do campeonato.');
    }
    throw new Error(`HTTP ${response.status}`);
  }
  const data = (await response.json()) as { tournament?: Tournament };
  return data.tournament;
}

async function deleteTournamentFromServer(tournamentId: string): Promise<void> {
  const token = useAuthStore.getState().session?.token;
  const response = await fetch(`/api/tournaments/${tournamentId}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (response.status === 404 || response.status === 410) {
    return;
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
}

async function postTournamentAction(
  url: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; error?: string; tournament?: Tournament }> {
  const token = useAuthStore.getState().session?.token;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    tournament?: Tournament;
  };
  if (!response.ok || !data.ok || !data.tournament) {
    return {
      ok: false,
      error: data.error ?? `Não foi possível concluir a operação (HTTP ${response.status}).`,
    };
  }
  return { ok: true, tournament: data.tournament };
}

const tournamentSyncVersions = new Map<string, number>();
const tournamentSyncWorkers = new Map<string, Promise<void>>();
let syncMutationEpoch = 0;

interface ActionResult {
  ok: boolean;
  error?: string;
  tournamentId?: string;
  pendingCount?: number;
  readyCount?: number;
}

interface CreateTournamentParams {
  name: string;
  description: string;
  logoUrl?: string | null;
  maxParticipants: number;
  regulation: Regulation;
  format?: TournamentFormat;
  seriesFormat: SeriesFormat;
  topCutSize?: TopCutSize;
  totalSwissRounds?: number;
  pokemonAuctionSettings?: {
    initialBudget: number;
    minBidIncrement: number;
    durationSeconds: number;
  };
}

interface TournamentsState {
  tournaments: Tournament[];
  isSyncing: boolean;
  syncError: string | null;
  pendingTournamentIds: string[];
  pendingTournamentDeleteIds: string[];
  deletedTournamentIds: string[];
  syncTournamentsFromServer: () => Promise<void>;
  startSnakeDraft: (
    tournamentId: string,
    eligiblePokemonIds: number[]
  ) => Promise<ActionResult>;
  submitSnakeDraftPick: (
    tournamentId: string,
    pokemonId: number
  ) => Promise<ActionResult>;
  startPokemonAuction: (
    tournamentId: string,
    eligiblePokemonIds: number[]
  ) => Promise<ActionResult>;
  nominateAuctionPokemon: (
    tournamentId: string,
    pokemonId: number,
    openingBid: number
  ) => Promise<ActionResult>;
  submitAuctionBid: (tournamentId: string, amount: number) => Promise<ActionResult>;
  resolveAuctionLot: (tournamentId: string) => Promise<ActionResult>;
  submitMatchPokemonLineup: (
    tournamentId: string,
    matchId: string,
    selectedPokemonIds: number[],
    activePokemonIds: number[]
  ) => Promise<ActionResult>;
  proposePokemonBan: (
    tournamentId: string, pokemonId: number, action: 'ban' | 'unban'
  ) => Promise<ActionResult>;
  voteOnPokemonBan: (
    tournamentId: string, proposalId: string, choice: 'yes' | 'no'
  ) => Promise<ActionResult>;
  clearPokemonBanHistory: (tournamentId: string) => Promise<ActionResult>;
  deletePokemonBanProposal: (tournamentId: string, proposalId: string) => Promise<ActionResult>;
  cancelPokemonBanProposal: (tournamentId: string, proposalId: string) => Promise<ActionResult>;
  updateTournamentRegulation: (regulation: Regulation) => void;
  updateTournamentRegulationSnapshot: (
    tournamentId: string,
    regulation: Regulation
  ) => Promise<ActionResult & { tournament?: Tournament }>;
  refreshTournamentRegulationSnapshot: (tournamentId: string, regulation: Regulation) => Promise<ActionResult>;
  createTournament: (params: CreateTournamentParams) => Tournament;
  updateTournamentConfig: (
    tournamentId: string,
    patch: {
      name?: string;
      description?: string;
      logoUrl?: string | null;
      maxParticipants?: number;
      seriesFormat?: SeriesFormat;
      topCutSize?: TopCutSize;
      totalSwissRounds?: number;
    }
  ) => void;
  resetTournament: (tournamentId: string) => ActionResult;
  deleteTournament: (tournamentId: string) => void;
  joinTournament: (inviteCode: string, optionalTeam?: CompetitiveTeam | null) => ActionResult;
  joinTournamentWithTeam: (inviteCode: string, team: CompetitiveTeam) => ActionResult;
  submitParticipantTeam: (tournamentId: string, team: CompetitiveTeam) => ActionResult;
  leaveTournament: (tournamentId: string) => void;
  kickParticipant: (tournamentId: string, targetUserId: string) => Promise<ActionResult & { mode?: string }>;
  startSwissPhase: (
    tournamentId: string,
    options?: { dropPendingParticipants?: boolean }
  ) => ActionResult;
  submitSwissMatchResult: (
    tournamentId: string,
    matchId: string,
    scoreA: number,
    scoreB: number
  ) => ActionResult;
  advanceSwissOrStartTopCut: (tournamentId: string) => ActionResult;
  submitTopCutMatchResult: (
    tournamentId: string,
    matchId: string,
    scoreA: number,
    scoreB: number
  ) => ActionResult;
}

export const useTournamentsStore = create<TournamentsState>()(
  persist(
    (set, get) => ({
      tournaments: [],
      isSyncing: false,
      syncError: null,
      pendingTournamentIds: [],
      pendingTournamentDeleteIds: [],
      deletedTournamentIds: [],

      proposePokemonBan: async (tournamentId, pokemonId, action) =>
        sendPokemonVoteAction(tournamentId, 'pokemon-proposals', { pokemonId, action }),

      voteOnPokemonBan: async (tournamentId, proposalId, choice) =>
        sendPokemonVoteAction(tournamentId, `pokemon-proposals/${encodeURIComponent(proposalId)}/vote`, { choice }),

      clearPokemonBanHistory: async (tournamentId) =>
        sendPokemonVoteAction(tournamentId, 'pokemon-proposals/clear-history', {}),

      deletePokemonBanProposal: async (tournamentId, proposalId) =>
        sendPokemonVoteAction(tournamentId, `pokemon-proposals/${encodeURIComponent(proposalId)}/delete`, {}),

      cancelPokemonBanProposal: async (tournamentId, proposalId) =>
        sendPokemonVoteAction(tournamentId, `pokemon-proposals/${encodeURIComponent(proposalId)}/cancel`, {}),

      syncTournamentsFromServer: async () => {
        if (get().isSyncing) return;
        const fetchStartEpoch = syncMutationEpoch;
        set({ isSyncing: true });
        try {
          const viewerUserId = useAuthStore.getState().session?.userId;
          const query = viewerUserId
            ? `?viewerUserId=${encodeURIComponent(viewerUserId)}`
            : '';
          const res = await fetch(`/api/tournaments${query}`, { cache: 'no-store' });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }

          const data = (await res.json()) as {
            ok?: boolean;
            tournaments?: Tournament[];
          };
          if (!data.ok || !Array.isArray(data.tournaments)) {
            throw new Error('Resposta inválida do servidor.');
          }

          const current = get();
          const serverTournaments = data.tournaments;
          const serverIds = new Set(serverTournaments.map((tournament) => tournament.id));
          const localById = new Map(current.tournaments.map((tournament) => [tournament.id, tournament]));
          const pendingIds = new Set(current.pendingTournamentIds);
          const pendingDeleteIds = new Set(current.pendingTournamentDeleteIds);
          const blockedDeleteIds = new Set([
            ...current.pendingTournamentDeleteIds,
            ...current.deletedTournamentIds,
          ]);
          const localOnly = current.tournaments.filter(
            (tournament) =>
              !serverIds.has(tournament.id) &&
              pendingIds.has(tournament.id) &&
              !blockedDeleteIds.has(tournament.id)
          );
          const mergedTournaments = [
            ...serverTournaments
              .filter((tournament) => !blockedDeleteIds.has(tournament.id))
              .map((tournament) =>
                pendingIds.has(tournament.id)
                  ? localById.get(tournament.id) ?? tournament
                  : tournament
              ),
            ...localOnly,
          ].map(sanitizeTournament);

          const hasChanged =
            JSON.stringify(current.tournaments) !== JSON.stringify(mergedTournaments);

          if (hasChanged) {
            set({ tournaments: mergedTournaments });
          }

          const latest = get();
          const pendingSyncIds = new Set([
            ...latest.pendingTournamentIds,
            ...latest.pendingTournamentDeleteIds,
          ]);
          await Promise.all(Array.from(pendingSyncIds, syncQueuedTournament));

          const settled = get();
          const canGarbageCollectDeleted = fetchStartEpoch === syncMutationEpoch;
          const nextDeletedTournamentIds = canGarbageCollectDeleted
            ? settled.deletedTournamentIds.filter(
                (id) => pendingDeleteIds.has(id) || settled.pendingTournamentDeleteIds.includes(id) || serverIds.has(id)
              )
            : settled.deletedTournamentIds;

          set({
            isSyncing: false,
            deletedTournamentIds: nextDeletedTournamentIds,
            syncError:
              settled.pendingTournamentIds.length || settled.pendingTournamentDeleteIds.length
                ? settled.syncError
                : null,
          });
        } catch {
          set({
            isSyncing: false,
            syncError:
              'Não foi possível sincronizar os campeonatos. Os dados locais foram mantidos; tente novamente.',
          });
        }
      },

      updateTournamentRegulation: (regulation) => {
        const session = useAuthStore.getState().session;
        const currentUserId = session?.userId;
        const canRefresh = (tournament: Tournament) =>
          (tournament.regulationSnapshot.id === regulation.id ||
            (Boolean(currentUserId) &&
              regulation.sourceTournamentId === tournament.id &&
              tournament.organizerUserId === currentUserId)) &&
          tournament.status === 'inscricoes_abertas' &&
          (tournament.format !== 'snake_draft' ||
            tournament.draft?.status === 'not_started') &&
          (tournament.format !== 'pokemon_auction' ||
            tournament.pokemonAuction?.status === 'not_started');

        const matchingTournaments = get().tournaments.filter(canRefresh);
        if (matchingTournaments.length === 0) return;

        set((state) => ({
          tournaments: state.tournaments.map((tournament) =>
            canRefresh(tournament)
              ? {
                  ...tournament,
                  regulationSnapshot: {
                    ...cloneRegulationSnapshot(regulation),
                    id: tournament.regulationSnapshot.id,
                  },
                  updatedAt: new Date().toISOString(),
                }
              : tournament
          ),
        }));

        get()
          .tournaments.filter(canRefresh)
          .forEach((tournament) => {
            if (session?.token && tournament.organizerUserId === session.userId) {
              void get().updateTournamentRegulationSnapshot(
                tournament.id,
                tournament.regulationSnapshot
              );
            } else {
              queueTournamentUpsert(tournament);
            }
          });
      },

      updateTournamentRegulationSnapshot: async (tournamentId, regulation) => {
        const existing = get().tournaments.find((t) => t.id === tournamentId);
        if (!existing) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }
        const session = useAuthStore.getState().session;
        const nextSnapshot: Regulation = {
          ...cloneRegulationSnapshot(regulation),
          id: existing.regulationSnapshot.id,
        };

        if (session?.token) {
          if (get().pendingTournamentIds.includes(tournamentId)) {
            await syncQueuedTournament(tournamentId);
          }
          const requestVersion = tournamentSyncVersions.get(tournamentId) ?? 0;
          try {
            const result = await postTournamentAction(
              `/api/tournaments/${encodeURIComponent(tournamentId)}/regulation`,
              { regulation: nextSnapshot }
            );
            if (!result.ok || !result.tournament) {
              return { ok: false, error: result.error };
            }
            const serverTournament = result.tournament;
            if ((tournamentSyncVersions.get(tournamentId) ?? 0) === requestVersion) {
              set((state) => ({
                tournaments: state.tournaments.map((tournament) =>
                  tournament.id === tournamentId ? serverTournament : tournament
                ),
              }));
            }
            return { ok: true, tournamentId, tournament: serverTournament };
          } catch {
            return {
              ok: false,
              error:
                'Não foi possível salvar a regulação no servidor. Verifique a conexão e tente novamente.',
            };
          }
        }

        set((state) => ({
          tournaments: state.tournaments.map((tournament) =>
            tournament.id === tournamentId
              ? {
                  ...tournament,
                  regulationSnapshot: nextSnapshot,
                  updatedAt: new Date().toISOString(),
                }
              : tournament
          ),
        }));

        const updated = get().tournaments.find((t) => t.id === tournamentId);
        if (updated) {
          queueTournamentUpsert(updated);
          await syncQueuedTournament(tournamentId);
          if (get().pendingTournamentIds.includes(tournamentId)) {
            return {
              ok: false,
              error: get().syncError ?? 'Não foi possível sincronizar o campeonato.',
            };
          }
          return { ok: true, tournamentId, tournament: updated };
        }
        return { ok: false, error: 'Campeonato não encontrado.' };
      },

      refreshTournamentRegulationSnapshot: async (tournamentId, regulation) => {
        const currentUserId = useAuthStore.getState().session?.userId;
        const existing = get().tournaments.find((t) => t.id === tournamentId);
        const matchesSnapshot =
          existing &&
          (existing.regulationSnapshot.id === regulation.id ||
            (Boolean(currentUserId) &&
              regulation.sourceTournamentId === tournamentId &&
              existing.organizerUserId === currentUserId));
        if (!existing || !matchesSnapshot) {
          return { ok: false, error: 'Regulação do campeonato não encontrada.' };
        }
        return get().updateTournamentRegulationSnapshot(tournamentId, regulation);
      },

      createTournament: ({
        name,
        description,
        logoUrl,
        maxParticipants,
        regulation,
        format = 'standard',
        seriesFormat,
        topCutSize,
        totalSwissRounds,
        pokemonAuctionSettings,
      }) => {
        const session = useAuthStore.getState().session;
        const existingCodes = new Set(
          get().tournaments
            .map((t) => (t && t.inviteCode ? t.inviteCode.toUpperCase() : ''))
            .filter(Boolean)
        );
        const inviteCode = generateInviteCode(existingCodes);
        const now = new Date().toISOString();

        const safeMaxPlayers = Math.max(2, Math.min(128, Math.floor(maxParticipants || 8)));
        const resolvedTopCut = topCutSize ?? suggestTopCutSize(safeMaxPlayers);
        const resolvedSwissRounds = totalSwissRounds ?? suggestSwissRounds(safeMaxPlayers);

        const safeRegulation =
          regulation ??
          get().tournaments[0]?.regulationSnapshot ?? {
            id: crypto.randomUUID(),
            name: 'Regulação Padrão',
            description: 'Regulação padrão',
            generation: 9,
            versionGroup: 'scarlet-violet',
            battleFormat: 'doubles',
            ruleType: 'allow_all_except_banned',
            allowedPokemonIds: [],
            bannedPokemonIds: [],
            updatedAt: now,
          };

        const newTournament: Tournament = {
          id: crypto.randomUUID(),
          name: name.trim(),
          description: description.trim(),
          format,
          draft:
            format === 'snake_draft'
              ? {
                  status: 'not_started',
                  pickCount: SNAKE_DRAFT_PICK_COUNT,
                  currentRound: 1,
                  participantOrder: [],
                  eligiblePokemonIds: [],
                  picksByParticipant: {},
                  currentRoundAcceptedUserIds: [],
                  currentRoundSubmittedUserIds: [],
                  currentRoundSubmissions: {},
                }
              : undefined,
          pokemonAuction:
            format === 'pokemon_auction'
              ? createPokemonAuctionState(
                  pokemonAuctionSettings?.initialBudget,
                  pokemonAuctionSettings?.minBidIncrement,
                  pokemonAuctionSettings?.durationSeconds
                )
              : undefined,
          logoUrl: logoUrl ?? null,
          maxParticipants: safeMaxPlayers,
          organizerUserId: session?.userId ?? 'unknown',
          organizerUsername: session?.username ?? 'Organizador',
          status: 'inscricoes_abertas',
          inviteCode,
          seriesFormat,
          topCutSize: resolvedTopCut,
          totalSwissRounds: resolvedSwissRounds,
          currentSwissRound: 0,
          regulationSnapshot: cloneRegulationSnapshot(safeRegulation),
          participants: [],
          matches: [],
          championUserId: null,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => ({
          tournaments: [newTournament, ...state.tournaments],
        }));
        queueTournamentUpsert(newTournament);

        return newTournament;
      },

      updateTournamentConfig: (tournamentId, patch) => {
        set((state) => ({
          tournaments: state.tournaments.map((t) => {
            if (
              t.id !== tournamentId ||
              t.status !== 'inscricoes_abertas' ||
              (t.format === 'snake_draft' && t.draft?.status !== 'not_started')
            ) {
              return t;
            }
            return {
              ...t,
              ...patch,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        const latest = get().tournaments.find((t) => t.id === tournamentId);
        if (latest) queueTournamentUpsert(latest);
      },

      resetTournament: (tournamentId) => {
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        const session = useAuthStore.getState().session;
        if (!session || tournament.organizerUserId !== session.userId) {
          return { ok: false, error: 'Somente o organizador pode reiniciar o campeonato.' };
        }

        if (tournament.status === 'inscricoes_abertas') {
          const draftHasStarted =
            tournament.format === 'snake_draft' &&
            tournament.draft?.status !== 'not_started';
          const auctionHasStarted =
            tournament.format === 'pokemon_auction' &&
            tournament.pokemonAuction?.status !== 'not_started';
          if (!draftHasStarted && !auctionHasStarted) {
            return { ok: false, error: 'O campeonato já está na fase de inscrições.' };
          }
        }

        const resetParticipants = tournament.participants.map((participant) => ({
          ...participant,
          teamStatus: hasParticipantSubmittedTeam(participant)
            ? tournament.format === 'standard'
              ? 'submitted' as const
              : 'pending' as const
            : 'pending' as const,
          teamName:
            tournament.format === 'standard' ? participant.teamName : '',
          teamSnapshot:
            tournament.format === 'standard' ? participant.teamSnapshot : null,
          teamPreview:
            tournament.format === 'standard' ? participant.teamPreview : [],
          matchPoints: 0,
          wins: 0,
          losses: 0,
          ties: 0,
          gamesWon: 0,
          gamesLost: 0,
          opponentIds: [],
          hadBye: false,
        }));

        const resetDraft =
          tournament.format === 'snake_draft'
            ? {
                status: 'not_started' as const,
                pickCount: SNAKE_DRAFT_PICK_COUNT,
                currentRound: 1,
                participantOrder: [],
                eligiblePokemonIds: [],
                picksByParticipant: {},
                currentRoundAcceptedUserIds: [],
                currentRoundSubmittedUserIds: [],
                currentRoundSubmissions: {},
              }
            : tournament.draft;
        const resetAuction =
          tournament.format === 'pokemon_auction' && tournament.pokemonAuction
            ? createPokemonAuctionState(
                tournament.pokemonAuction.initialBudget,
                tournament.pokemonAuction.minBidIncrement,
                tournament.pokemonAuction.durationSeconds
              )
            : tournament.pokemonAuction;

        set((state) => ({
          tournaments: state.tournaments.map((item) =>
            item.id === tournamentId
              ? {
                  ...item,
                  status: 'inscricoes_abertas',
                  draft: resetDraft,
                  pokemonAuction: resetAuction,
                  currentSwissRound: 0,
                  participants: resetParticipants,
                  matches: [],
                  championUserId: null,
                  updatedAt: new Date().toISOString(),
                }
              : item
          ),
        }));

        const latest = get().tournaments.find((item) => item.id === tournamentId);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true };
      },

      deleteTournament: (tournamentId) => {
        syncMutationEpoch += 1;
        set((state) => ({
          tournaments: state.tournaments.filter((t) => t.id !== tournamentId),
          deletedTournamentIds: Array.from(
            new Set([...state.deletedTournamentIds, tournamentId])
          ),
        }));
        queueTournamentDelete(tournamentId);
      },

      joinTournament: (rawInviteCode, optionalTeam = null) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Você precisa estar logado para entrar em um campeonato.' };
        }

        const normalizedCode = extractInviteCode(rawInviteCode);
        const tournament = get().tournaments.find(
          (t) => (t.inviteCode || '').toUpperCase() === normalizedCode
        );

        if (!tournament) {
          return { ok: false, error: 'Código ou link de convite não encontrado.' };
        }

        if (
          tournament.status !== 'inscricoes_abertas' ||
          (tournament.format === 'snake_draft' &&
            tournament.draft?.status !== 'not_started')
        ) {
          return {
            ok: false,
            error: 'As inscrições para este campeonato já foram encerradas.',
          };
        }

        const maxAllowed = tournament.maxParticipants ?? 64;
        if (tournament.participants.length >= maxAllowed) {
          return {
            ok: false,
            error: `Este campeonato já atingiu o limite máximo de ${maxAllowed} participantes.`,
          };
        }

        if (tournament.participants.some((p) => p.userId === session.userId)) {
          return {
            ok: true,
            tournamentId: tournament.id,
          };
        }

        if (tournament.format === 'snake_draft' && optionalTeam) {
          return {
            ok: false,
            error: 'Neste campeonato, a equipe é montada após a conclusão do draft.',
          };
        }
        if (tournament.format === 'pokemon_auction' && optionalTeam) {
          return {
            ok: false,
            error: 'Neste campeonato, o elenco é conquistado durante os leilões.',
          };
        }

        let hasValidTeam = false;
        if (optionalTeam) {
          const activeMembersCount = optionalTeam.members.filter(Boolean).length;
          if (activeMembersCount === 0) {
            return {
              ok: false,
              error: 'A equipe selecionada não possui nenhum Pokémon cadastrado.',
            };
          }

          const issues = validateTeamAgainstRegulation(
            optionalTeam,
            tournament.regulationSnapshot
          );
          const blockingErrors = issues.filter((i) => i.severity === 'error');
          if (blockingErrors.length > 0) {
            return {
              ok: false,
              error: `Equipe incompatível com a regulação do campeonato: ${blockingErrors[0].message}`,
            };
          }
          hasValidTeam = true;
        }

        const participant: TournamentParticipant = {
          userId: session.userId,
          username: session.username,
          joinedAt: new Date().toISOString(),
          teamStatus: hasValidTeam ? 'submitted' : 'pending',
          teamName: hasValidTeam && optionalTeam ? optionalTeam.name : '',
          teamSnapshot: hasValidTeam && optionalTeam ? cloneTeamSnapshot(optionalTeam) : null,
          teamPreview: hasValidTeam && optionalTeam ? buildTeamPreview(optionalTeam) : [],
          matchPoints: 0,
          wins: 0,
          losses: 0,
          ties: 0,
          gamesWon: 0,
          gamesLost: 0,
          opponentIds: [],
          hadBye: false,
        };

        set((state) => ({
          tournaments: state.tournaments.map((t) =>
            t.id === tournament.id
              ? {
                  ...t,
                  participants: [...t.participants, participant],
                  updatedAt: new Date().toISOString(),
                }
              : t
          ),
        }));

        const latest = get().tournaments.find((t) => t.id === tournament.id);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true, tournamentId: tournament.id };
      },

      joinTournamentWithTeam: (rawInviteCode, team) => {
        return get().joinTournament(rawInviteCode, team);
      },

      submitParticipantTeam: (tournamentId, team) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Você precisa estar logado para enviar sua equipe.' };
        }

        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        if (tournament.status !== 'inscricoes_abertas') {
          return {
            ok: false,
            error: 'Não é mais possível alterar equipes após o início do campeonato.',
          };
        }

        if (
          tournament.format === 'snake_draft' &&
          tournament.draft?.status !== 'completed'
        ) {
          return {
            ok: false,
            error: 'A equipe só pode ser enviada após a conclusão do draft.',
          };
        }
        if (tournament.format === 'pokemon_auction') {
          return {
            ok: false,
            error: 'O elenco deste campeonato é formado pelos Pokémon arrematados no leilão.',
          };
        }

        const participantExists = tournament.participants.some(
          (p) => p.userId === session.userId
        );
        if (!participantExists) {
          return {
            ok: false,
            error: 'Você precisa entrar no campeonato antes de enviar uma equipe.',
          };
        }

        const activeMembersCount = team.members.filter(Boolean).length;
        if (activeMembersCount === 0) {
          return {
            ok: false,
            error: 'Selecione uma equipe com pelo menos 1 Pokémon cadastrado.',
          };
        }

        if (tournament.format === 'snake_draft') {
          const draftedPokemonIds =
            tournament.draft?.picksByParticipant[session.userId] ?? [];
          if (activeMembersCount !== tournament.draft?.pickCount) {
            return {
              ok: false,
              error: `A equipe do draft deve conter ${tournament.draft?.pickCount ?? SNAKE_DRAFT_PICK_COUNT} Pokémon.`,
            };
          }
          if (
            team.members.some(
              (member) => member && !draftedPokemonIds.includes(member.pokemonId)
            )
          ) {
            return {
              ok: false,
              error: 'Use somente Pokémon que você conquistou no draft.',
            };
          }
        }

        const issues = validateTeamAgainstRegulation(team, tournament.regulationSnapshot);
        const blockingErrors = issues.filter((i) => i.severity === 'error');
        if (blockingErrors.length > 0) {
          return {
            ok: false,
            error: `Equipe incompatível com a regulação "${tournament.regulationSnapshot.name}": ${blockingErrors[0].message}`,
          };
        }

        set((state) => ({
          tournaments: state.tournaments.map((t) => {
            if (t.id !== tournamentId) return t;
            return {
              ...t,
              participants: t.participants.map((p) =>
                p.userId === session.userId
                  ? {
                      ...p,
                      teamStatus: 'submitted',
                      teamName: team.name,
                      teamSnapshot: cloneTeamSnapshot(team),
                      teamPreview: buildTeamPreview(team),
                    }
                  : p
              ),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));

        const latest = get().tournaments.find((t) => t.id === tournamentId);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true, tournamentId };
      },

      leaveTournament: (tournamentId) => {
        const session = useAuthStore.getState().session;
        if (!session) return;

        set((state) => ({
          tournaments: state.tournaments.map((t) => {
            if (
              t.id !== tournamentId ||
              t.status !== 'inscricoes_abertas' ||
              (t.format === 'snake_draft' && t.draft?.status !== 'not_started') ||
              (t.format === 'pokemon_auction' &&
                t.pokemonAuction?.status !== 'not_started')
            ) {
              return t;
            }
            return {
              ...t,
              participants: t.participants.filter((p) => p.userId !== session.userId),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        const latest = get().tournaments.find((t) => t.id === tournamentId);
        if (latest) queueTournamentUpsert(latest);
      },

      kickParticipant: async (tournamentId, targetUserId) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Entre na sua conta para gerenciar participantes.' };
        }
        if (get().pendingTournamentIds.includes(tournamentId)) {
          await syncQueuedTournament(tournamentId);
        }
        try {
          const token = session.token;
          const response = await fetch(
            `/api/tournaments/${encodeURIComponent(tournamentId)}/kick`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ targetUserId }),
            }
          );
          const data = (await response.json()) as {
            ok?: boolean;
            error?: string;
            mode?: string;
            tournament?: Tournament;
          };
          if (!response.ok || !data.ok || !data.tournament) {
            return {
              ok: false,
              error: data.error ?? 'Não foi possível expulsar o participante.',
            };
          }
          const updatedTournament = data.tournament;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? updatedTournament : item
            ),
          }));
          return { ok: true, tournamentId, mode: data.mode };
        } catch {
          return {
            ok: false,
            error: 'Não foi possível expulsar o participante. Verifique a conexão e tente novamente.',
          };
        }
      },

      startSwissPhase: (tournamentId, options) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        if (tournament.status !== 'inscricoes_abertas') {
          return { ok: false, error: 'Este campeonato já foi iniciado.' };
        }

        if (
          tournament.format === 'snake_draft' &&
          tournament.draft?.status !== 'completed'
        ) {
          return {
            ok: false,
            error: 'Conclua o draft antes de iniciar a fase suíça.',
          };
        }
        if (
          tournament.format === 'pokemon_auction' &&
          tournament.pokemonAuction?.status !== 'completed'
        ) {
          return {
            ok: false,
            error: 'Conclua todos os lotes e complete os elencos antes da fase suíça.',
          };
        }

        const readyParticipants =
          tournament.format === 'pokemon_auction'
            ? tournament.participants.filter(
                (participant) =>
                  (tournament.pokemonAuction?.rosters[participant.userId]?.length ?? 0) ===
                  tournament.pokemonAuction?.rosterSize
              )
            : tournament.participants.filter(hasParticipantSubmittedTeam);
        const pendingCount = tournament.participants.length - readyParticipants.length;

        if (readyParticipants.length < 2) {
          return {
            ok: false,
            error:
              pendingCount > 0
                ? `São necessários pelo menos 2 treinadores com equipe enviada para iniciar (${readyParticipants.length} pronta(s), ${pendingCount} pendente(s)).`
                : 'São necessários pelo menos 2 treinadores inscritos com equipe para iniciar o campeonato.',
            pendingCount,
            readyCount: readyParticipants.length,
          };
        }

        if (pendingCount > 0 && !options?.dropPendingParticipants) {
          return {
            ok: false,
            error: `Existem ${pendingCount} treinador(es) inscrito(s) que ainda não enviaram equipe.`,
            pendingCount,
            readyCount: readyParticipants.length,
          };
        }

        const activeParticipants = readyParticipants;
        const count = activeParticipants.length;

        // Ajusta automaticamente o Top Cut e as rodadas caso o número real de inscritos prontos seja menor que o previsto
        let effectiveTopCut: TopCutSize = tournament.topCutSize;
        while (effectiveTopCut > 2 && count < effectiveTopCut) {
          effectiveTopCut = (effectiveTopCut / 2) as TopCutSize;
        }

        const maxReasonableSwissRounds = Math.max(1, count - 1);
        const effectiveSwissRounds = Math.min(tournament.totalSwissRounds, maxReasonableSwissRounds);

        const round1Matches = generateSwissRoundPairings(
          activeParticipants,
          [],
          1,
          tournament.seriesFormat
        );

        const updatedParticipants = recalculateParticipantsSwissStats(
          activeParticipants,
          round1Matches
        );

        set((state) => ({
          tournaments: state.tournaments.map((t) =>
            t.id === tournamentId
              ? {
                  ...t,
                  status: 'suico_em_andamento',
                  topCutSize: effectiveTopCut,
                  totalSwissRounds: effectiveSwissRounds,
                  currentSwissRound: 1,
                  participants: updatedParticipants,
                  matches: round1Matches,
                  updatedAt: new Date().toISOString(),
                }
              : t
          ),
        }));

        const latest = get().tournaments.find((t) => t.id === tournament.id);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true };
      },

      startSnakeDraft: async (tournamentId, eligiblePokemonIds) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }
        if (!session || session.userId !== tournament.organizerUserId) {
          return { ok: false, error: 'Somente o organizador pode iniciar o draft.' };
        }
        if (tournament.format !== 'snake_draft' || !tournament.draft) {
          return { ok: false, error: 'Este campeonato não usa o formato Draft Snake.' };
        }
        if (
          tournament.status !== 'inscricoes_abertas' ||
          tournament.draft.status !== 'not_started'
        ) {
          return { ok: false, error: 'O draft já foi iniciado ou não pode ser iniciado.' };
        }
        if (tournament.participants.length < 2) {
          return {
            ok: false,
            error: 'São necessários pelo menos 2 participantes para iniciar o draft.',
          };
        }

        const allowedPokemonIds = Array.from(
          new Set(
            eligiblePokemonIds.filter((pokemonId) =>
              isPokemonAllowedInRegulation(pokemonId, tournament.regulationSnapshot)
            )
          )
        );
        if (allowedPokemonIds.length < tournament.participants.length * SNAKE_DRAFT_PICK_COUNT) {
          return {
            ok: false,
            error: 'A regulação não possui Pokémon suficientes para todos os picks.',
          };
        }

        try {
          const response = await fetch(`/api/tournaments/${tournamentId}/start-draft`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organizerUserId: session.userId,
              eligiblePokemonIds: allowedPokemonIds,
            }),
          });
          const data = (await response.json()) as {
            ok?: boolean;
            error?: string;
            tournament?: Tournament;
          };
          if (!response.ok || !data.ok || !data.tournament) {
            return {
              ok: false,
              error: data.error ?? 'Não foi possível iniciar o Draft Snake.',
            };
          }
          const updatedTournament = data.tournament;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? updatedTournament : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return {
            ok: false,
            error: 'Não foi possível iniciar o draft. Verifique a conexão e tente novamente.',
          };
        }
      },

      submitSnakeDraftPick: async (tournamentId, pokemonId) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        if (!session) {
          return { ok: false, error: 'Entre na sua conta para enviar um pick.' };
        }
        if (!tournament || tournament.format !== 'snake_draft') {
          return { ok: false, error: 'Campeonato Draft Snake não encontrado.' };
        }
        if (!tournament.participants.some((participant) => participant.userId === session.userId)) {
          return { ok: false, error: 'Você não está inscrito neste draft.' };
        }

        try {
          const response = await fetch(`/api/tournaments/${tournamentId}/draft-pick`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: session.userId, pokemonId }),
          });
          const data = (await response.json()) as {
            ok?: boolean;
            error?: string;
            tournament?: Tournament;
          };
          if (!response.ok || !data.ok || !data.tournament) {
            return {
              ok: false,
              error: data.error ?? 'Não foi possível registrar seu pick do draft.',
            };
          }
          const updatedTournament = data.tournament;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? updatedTournament : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return {
            ok: false,
            error:
              'Não foi possível enviar seu pick. Verifique a conexão e tente novamente.',
          };
        }
      },

      startPokemonAuction: async (tournamentId, eligiblePokemonIds) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        if (!tournament || tournament.format !== 'pokemon_auction' || !tournament.pokemonAuction) {
          return { ok: false, error: 'Campeonato de Leilão não encontrado.' };
        }
        if (!session || session.userId !== tournament.organizerUserId) {
          return { ok: false, error: 'Somente o organizador pode iniciar o leilão.' };
        }
        if (tournament.status !== 'inscricoes_abertas') {
          return { ok: false, error: 'As inscrições já foram encerradas.' };
        }
        const eligiblePokemon = Array.from(
          new Set(
            eligiblePokemonIds.filter((pokemonId) =>
              isPokemonAllowedInRegulation(pokemonId, tournament.regulationSnapshot)
            )
          )
        );
        const validation = initializePokemonAuction(
          tournament.pokemonAuction,
          tournament.participants.map((participant) => participant.userId),
          eligiblePokemon
        );
        if (!validation.ok) return validation;

        try {
          const result = await postTournamentAction(
            `/api/tournaments/${tournamentId}/start-auction`,
            {
              organizerUserId: session.userId,
              eligiblePokemonIds: eligiblePokemon,
            }
          );
          if (!result.ok || !result.tournament) return result;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? result.tournament! : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return {
            ok: false,
            error: 'Não foi possível iniciar o leilão. Verifique a conexão e tente novamente.',
          };
        }
      },

      nominateAuctionPokemon: async (tournamentId, pokemonId, openingBid) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        const auction = tournament?.pokemonAuction;
        if (!session || !tournament || tournament.format !== 'pokemon_auction' || !auction) {
          return { ok: false, error: 'Participe do campeonato para indicar um Pokémon.' };
        }
        const validation = nominateAuctionPokemon(
          auction,
          tournament.regulationSnapshot,
          session.userId,
          pokemonId,
          openingBid
        );
        if (!validation.ok) return validation;

        try {
          const result = await postTournamentAction(
            `/api/tournaments/${tournamentId}/auction-nomination`,
            { userId: session.userId, pokemonId, openingBid }
          );
          if (!result.ok || !result.tournament) return result;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? result.tournament! : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return { ok: false, error: 'Não foi possível registrar a indicação. Tente novamente.' };
        }
      },

      submitAuctionBid: async (tournamentId, amount) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        const auction = tournament?.pokemonAuction;
        if (!session || !tournament || tournament.format !== 'pokemon_auction' || !auction) {
          return { ok: false, error: 'Entre na sua conta para dar um lance.' };
        }
        const validation = placeAuctionBid(
          auction,
          tournament.regulationSnapshot,
          session.userId,
          amount
        );
        if (!validation.ok) return validation;

        try {
          const result = await postTournamentAction(
            `/api/tournaments/${tournamentId}/auction-bid`,
            { userId: session.userId, amount }
          );
          if (!result.ok || !result.tournament) return result;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? result.tournament! : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return { ok: false, error: 'Não foi possível registrar o lance. Tente novamente.' };
        }
      },

      resolveAuctionLot: async (tournamentId) => {
        try {
          const result = await postTournamentAction(
            `/api/tournaments/${tournamentId}/resolve-auction`,
            {}
          );
          if (!result.ok || !result.tournament) return result;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? result.tournament! : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return { ok: false, error: 'Não foi possível sincronizar o encerramento do lote.' };
        }
      },

      submitMatchPokemonLineup: async (
        tournamentId,
        matchId,
        selectedPokemonIds,
        activePokemonIds
      ) => {
        const session = useAuthStore.getState().session;
        const tournament = get().tournaments.find((item) => item.id === tournamentId);
        const match = tournament?.matches.find((item) => item.id === matchId);
        const auction = tournament?.pokemonAuction;
        if (!session || !tournament || tournament.format !== 'pokemon_auction' || !auction) {
          return { ok: false, error: 'Este campeonato não usa a modalidade Leilão.' };
        }
        if (
          !match ||
          (match.playerAId !== session.userId && match.playerBId !== session.userId)
        ) {
          return { ok: false, error: 'Você não está inscrito nesta partida.' };
        }
        const lineupResult = validateMatchPokemonLineup(
          auction.rosters[session.userId] ?? [],
          selectedPokemonIds,
          activePokemonIds
        );
        if (!lineupResult.ok) return lineupResult;

        try {
          const result = await postTournamentAction(
            `/api/tournaments/${tournamentId}/auction-lineup`,
            {
              userId: session.userId,
              matchId,
              selectedPokemonIds: lineupResult.lineup.selectedPokemonIds,
              activePokemonIds: lineupResult.lineup.activePokemonIds,
            }
          );
          if (!result.ok || !result.tournament) return result;
          set((state) => ({
            tournaments: state.tournaments.map((item) =>
              item.id === tournamentId ? result.tournament! : item
            ),
          }));
          return { ok: true, tournamentId };
        } catch {
          return { ok: false, error: 'Não foi possível salvar a seleção da partida.' };
        }
      },

      submitSwissMatchResult: (tournamentId, matchId, scoreA, scoreB) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        const session = useAuthStore.getState().session;
        if (!session || tournament.organizerUserId !== session.userId) {
          return { ok: false, error: 'Somente o organizador pode registrar resultados das partidas.' };
        }

        const targetMatch = tournament.matches.find((m) => m.id === matchId);
        if (!targetMatch || targetMatch.phase !== 'swiss') {
          return { ok: false, error: 'Partida da Fase Suíça não encontrada.' };
        }

        if (targetMatch.isBye) {
          return { ok: false, error: 'Partidas com BYE já são contabilizadas automaticamente.' };
        }

        const validation = validateSeriesScore(
          scoreA,
          scoreB,
          tournament.seriesFormat,
          true
        );

        if (!validation.valid || !validation.winnerSlot) {
          return { ok: false, error: validation.error ?? 'Placar inválido.' };
        }

        const winnerId =
          validation.winnerSlot === 'A'
            ? targetMatch.playerAId
            : validation.winnerSlot === 'B'
            ? targetMatch.playerBId
            : 'TIE';

        const nextMatches = tournament.matches.map((m) =>
          m.id === matchId
            ? {
                ...m,
                scoreA,
                scoreB,
                winnerId,
                isCompleted: true,
              }
            : m
        );

        const nextParticipants = recalculateParticipantsSwissStats(
          tournament.participants,
          nextMatches
        );

        set((state) => ({
          tournaments: state.tournaments.map((t) =>
            t.id === tournamentId
              ? {
                  ...t,
                  participants: nextParticipants,
                  matches: nextMatches,
                  updatedAt: new Date().toISOString(),
                }
              : t
          ),
        }));

        const latest = get().tournaments.find((t) => t.id === tournament.id);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true };
      },

      advanceSwissOrStartTopCut: (tournamentId) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        if (tournament.status !== 'suico_em_andamento') {
          return { ok: false, error: 'O torneio não está na Fase Suíça.' };
        }

        const currentRoundMatches = tournament.matches.filter(
          (m) => m.phase === 'swiss' && m.round === tournament.currentSwissRound
        );

        const hasPending = currentRoundMatches.some((m) => !m.isCompleted);
        if (hasPending) {
          return {
            ok: false,
            error: 'Finalize todas as partidas da rodada atual antes de avançar.',
          };
        }

        if (tournament.currentSwissRound < tournament.totalSwissRounds) {
          const nextRoundNumber = tournament.currentSwissRound + 1;
          const nextRoundMatches = generateSwissRoundPairings(
            tournament.participants,
            tournament.matches,
            nextRoundNumber,
            tournament.seriesFormat
          );
          const allMatches = [...tournament.matches, ...nextRoundMatches];
          const nextParticipants = recalculateParticipantsSwissStats(
            tournament.participants,
            allMatches
          );

          set((state) => ({
            tournaments: state.tournaments.map((t) =>
              t.id === tournamentId
                ? {
                    ...t,
                    currentSwissRound: nextRoundNumber,
                    participants: nextParticipants,
                    matches: allMatches,
                    updatedAt: new Date().toISOString(),
                  }
                : t
            ),
          }));

          const latest = get().tournaments.find((t) => t.id === tournament.id);
          if (latest) queueTournamentUpsert(latest);
          return { ok: true };
        }

        // Fase Suíça encerrada -> Gera chaveamento Top Cut dimensionado para os participantes reais
        const standings = computeSwissStandings(tournament.participants, tournament.matches);
        let finalTopCutSize: TopCutSize = tournament.topCutSize;
        while (finalTopCutSize > 2 && standings.length < finalTopCutSize) {
          finalTopCutSize = (finalTopCutSize / 2) as TopCutSize;
        }

        const topCutMatches = generateTopCutBracket(standings, finalTopCutSize);

        set((state) => ({
          tournaments: state.tournaments.map((t) =>
            t.id === tournamentId
              ? {
                  ...t,
                  topCutSize: finalTopCutSize,
                  status: 'top_cut',
                  matches: [...t.matches, ...topCutMatches],
                  updatedAt: new Date().toISOString(),
                }
              : t
          ),
        }));

        const latest = get().tournaments.find((t) => t.id === tournament.id);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true };
      },

      submitTopCutMatchResult: (tournamentId, matchId, scoreA, scoreB) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        const session = useAuthStore.getState().session;
        if (!session || tournament.organizerUserId !== session.userId) {
          return { ok: false, error: 'Somente o organizador pode registrar resultados das partidas.' };
        }

        const targetMatch = tournament.matches.find((m) => m.id === matchId);
        if (!targetMatch || targetMatch.phase !== 'top_cut') {
          return { ok: false, error: 'Partida das eliminatórias finais não encontrada.' };
        }

        if (!targetMatch.playerAId || !targetMatch.playerBId) {
          return {
            ok: false,
            error: 'Aguardando a definição dos dois jogadores deste confronto.',
          };
        }

        const validation = validateSeriesScore(
          scoreA,
          scoreB,
          tournament.seriesFormat,
          false
        );

        if (!validation.valid || !validation.winnerSlot || validation.winnerSlot === 'TIE') {
          return { ok: false, error: validation.error ?? 'Placar inválido para as eliminatórias finais.' };
        }

        const winnerId =
          validation.winnerSlot === 'A' ? targetMatch.playerAId : targetMatch.playerBId;

        const { updatedMatches, championUserId } = propagateTopCutMatchResult(
          tournament.matches,
          matchId,
          scoreA,
          scoreB,
          winnerId
        );

        set((state) => ({
          tournaments: state.tournaments.map((t) =>
            t.id === tournamentId
              ? {
                  ...t,
                  matches: updatedMatches,
                  championUserId: championUserId ?? t.championUserId,
                  status: championUserId ? 'finalizado' : 'top_cut',
                  updatedAt: new Date().toISOString(),
                }
              : t
          ),
        }));

        const latest = get().tournaments.find((t) => t.id === tournament.id);
        if (latest) queueTournamentUpsert(latest);
        return { ok: true };
      },
    }),
    {
      name: 'poke-builder-tournaments-v1',
      partialize: (state) => ({
        tournaments: state.tournaments,
        pendingTournamentIds: state.pendingTournamentIds,
        pendingTournamentDeleteIds: state.pendingTournamentDeleteIds,
        deletedTournamentIds: state.deletedTournamentIds,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && Array.isArray(state.tournaments)) {
          const deletedSet = new Set([
            ...(Array.isArray(state.pendingTournamentDeleteIds)
              ? state.pendingTournamentDeleteIds
              : []),
            ...(Array.isArray(state.deletedTournamentIds)
              ? state.deletedTournamentIds
              : []),
          ]);
          state.tournaments = state.tournaments
            .filter((tournament) => tournament && !deletedSet.has(tournament.id))
            .map(sanitizeTournament);
        }
      },
    }
  )
);

function queueTournamentUpsert(tournament: Tournament): void {
  syncMutationEpoch += 1;
  incrementTournamentSyncVersion(tournament.id);
  useTournamentsStore.setState((state) => ({
    pendingTournamentDeleteIds: state.pendingTournamentDeleteIds.filter(
      (id) => id !== tournament.id
    ),
    deletedTournamentIds: state.deletedTournamentIds.filter(
      (id) => id !== tournament.id
    ),
    pendingTournamentIds: Array.from(new Set([...state.pendingTournamentIds, tournament.id])),
  }));
  void syncQueuedTournament(tournament.id);
}

function queueTournamentDelete(tournamentId: string): void {
  syncMutationEpoch += 1;
  incrementTournamentSyncVersion(tournamentId);
  useTournamentsStore.setState((state) => ({
    pendingTournamentIds: state.pendingTournamentIds.filter((id) => id !== tournamentId),
    pendingTournamentDeleteIds: Array.from(
      new Set([...state.pendingTournamentDeleteIds, tournamentId])
    ),
    deletedTournamentIds: Array.from(
      new Set([...state.deletedTournamentIds, tournamentId])
    ),
  }));
  void syncQueuedTournament(tournamentId);
}

function incrementTournamentSyncVersion(tournamentId: string): void {
  tournamentSyncVersions.set(
    tournamentId,
    (tournamentSyncVersions.get(tournamentId) ?? 0) + 1
  );
}

async function sendPokemonVoteAction(
  tournamentId: string,
  path: string,
  body: Record<string, unknown>
): Promise<ActionResult> {
  const session = useAuthStore.getState().session;
  if (!session) return { ok: false, error: 'Entre na sua conta para realizar esta ação.' };
  if (useTournamentsStore.getState().pendingTournamentIds.includes(tournamentId)) {
    await syncQueuedTournament(tournamentId);
    if (useTournamentsStore.getState().pendingTournamentIds.includes(tournamentId)) {
      return { ok: false, error: 'Sincronize as alterações do campeonato antes de votar.' };
    }
  }
  const requestVersion = tournamentSyncVersions.get(tournamentId) ?? 0;
  try {
    const result = await postTournamentAction(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/${path}`,
      { ...body, userId: session.userId }
    );
    if (!result.ok || !result.tournament) return { ok: false, error: result.error };
    if ((tournamentSyncVersions.get(tournamentId) ?? 0) === requestVersion) {
      const updatedTournament = result.tournament;
      useTournamentsStore.setState((state) => ({
        tournaments: state.tournaments.map((tournament) =>
          tournament.id === tournamentId ? updatedTournament : tournament
        ),
      }));
    } else {
      await syncQueuedTournament(tournamentId);
      await useTournamentsStore.getState().syncTournamentsFromServer();
    }
    return { ok: true, tournamentId };
  } catch {
    return { ok: false, error: 'Não foi possível concluir a ação. Verifique a conexão e tente novamente.' };
  }
}

function syncQueuedTournament(tournamentId: string): Promise<void> {
  const activeWorker = tournamentSyncWorkers.get(tournamentId);
  if (activeWorker) return activeWorker;

  const worker = processQueuedTournamentChanges(tournamentId);
  tournamentSyncWorkers.set(tournamentId, worker);
  const cleanUp = () => {
    if (tournamentSyncWorkers.get(tournamentId) === worker) {
      tournamentSyncWorkers.delete(tournamentId);
    }
  };
  void worker.then(cleanUp, cleanUp);
  return worker;
}

async function processQueuedTournamentChanges(tournamentId: string): Promise<void> {
  while (true) {
    const state = useTournamentsStore.getState();
    const requestVersion = tournamentSyncVersions.get(tournamentId) ?? 0;
    const isDeletePending = state.pendingTournamentDeleteIds.includes(tournamentId);

    let savedTournament: Tournament | undefined;
    try {
      if (isDeletePending) {
        await deleteTournamentFromServer(tournamentId);
      } else {
        const tournament = state.tournaments.find((item) => item.id === tournamentId);
        if (!tournament || !state.pendingTournamentIds.includes(tournamentId)) return;
        savedTournament = await pushTournamentToServer(tournament);
      }
    } catch (error) {
      if (error instanceof TournamentDeletedOnServerError) {
        useTournamentsStore.setState((current) => {
          const pendingTournamentIds = current.pendingTournamentIds.filter(
            (id) => id !== tournamentId
          );
          const pendingTournamentDeleteIds = current.pendingTournamentDeleteIds.filter(
            (id) => id !== tournamentId
          );
          return {
            tournaments: current.tournaments.filter((t) => t.id !== tournamentId),
            pendingTournamentIds,
            pendingTournamentDeleteIds,
            deletedTournamentIds: Array.from(
              new Set([...current.deletedTournamentIds, tournamentId])
            ),
            syncError:
              pendingTournamentIds.length || pendingTournamentDeleteIds.length
                ? current.syncError
                : null,
          };
        });
        return;
      }
      useTournamentsStore.setState({
        syncError: isDeletePending
          ? 'Não foi possível excluir o campeonato no servidor. A exclusão será reenviada quando a conexão voltar.'
          : error instanceof Error && !error.message.startsWith('HTTP ')
            ? `Não foi possível enviar as alterações do campeonato: ${error.message}`
            : 'Não foi possível enviar as alterações do campeonato ao servidor. Elas serão reenviadas quando a conexão voltar.',
      });
      return;
    }

    if ((tournamentSyncVersions.get(tournamentId) ?? 0) !== requestVersion) continue;

    useTournamentsStore.setState((current) => {
      const pendingTournamentIds = current.pendingTournamentIds.filter(
        (id) => id !== tournamentId
      );
      const pendingTournamentDeleteIds = current.pendingTournamentDeleteIds.filter(
        (id) => id !== tournamentId
      );
      return {
        tournaments: savedTournament?.pokemonBanProposals
          ? current.tournaments.map((tournament) => tournament.id === tournamentId
              ? {
                  ...tournament,
                  regulationSnapshot: savedTournament.regulationSnapshot,
                  pokemonBanProposals: savedTournament.pokemonBanProposals,
                  pokemonVoteOverrides: savedTournament.pokemonVoteOverrides,
                  pokemonVoteOverrideVersions: savedTournament.pokemonVoteOverrideVersions,
                  participants: tournament.participants.map((participant) =>
                    savedTournament.participants.find((saved) => saved.userId === participant.userId)?.teamStatus === 'pending'
                      ? { ...participant, teamStatus: 'pending' as const }
                      : participant
                  ),
                }
              : tournament)
          : current.tournaments,
        pendingTournamentIds,
        pendingTournamentDeleteIds,
        syncError:
          pendingTournamentIds.length || pendingTournamentDeleteIds.length
            ? current.syncError
            : null,
      };
    });
    return;
  }
}
