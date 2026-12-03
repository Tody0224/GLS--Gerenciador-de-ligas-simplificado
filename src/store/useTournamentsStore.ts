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
} from '../domain/models/tournament';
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

export function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/campeonatos\/convite\/([^/?#\s]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

async function pushTournamentToServer(tournament: Tournament): Promise<void> {
  try {
    await fetch(`/api/tournaments/${tournament.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournament }),
    });
  } catch {
    // fallback local
  }
}

async function deleteTournamentFromServer(tournamentId: string): Promise<void> {
  try {
    await fetch(`/api/tournaments/${tournamentId}`, { method: 'DELETE' });
  } catch {
    // fallback local
  }
}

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
  seriesFormat: SeriesFormat;
  topCutSize?: TopCutSize;
  totalSwissRounds?: number;
}

interface TournamentsState {
  tournaments: Tournament[];
  isSyncing: boolean;
  syncTournamentsFromServer: () => Promise<void>;
  updateTournamentRegulation: (regulation: Regulation) => void;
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
  deleteTournament: (tournamentId: string) => void;
  joinTournament: (inviteCode: string, optionalTeam?: CompetitiveTeam | null) => ActionResult;
  joinTournamentWithTeam: (inviteCode: string, team: CompetitiveTeam) => ActionResult;
  submitParticipantTeam: (tournamentId: string, team: CompetitiveTeam) => ActionResult;
  leaveTournament: (tournamentId: string) => void;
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

      syncTournamentsFromServer: async () => {
        set({ isSyncing: true });
        try {
          const res = await fetch('/api/tournaments', { cache: 'no-store' });
          const data = await res.json();
          if (data.ok && Array.isArray(data.tournaments)) {
            set((state) => {
              const serverIds = new Set(data.tournaments.map((t: Tournament) => t.id));
              const localOnly = state.tournaments.filter((t) => !serverIds.has(t.id));
              for (const localT of localOnly) {
                void pushTournamentToServer(localT);
              }
              return { tournaments: [...data.tournaments, ...localOnly], isSyncing: false };
            });
            return;
          }
        } catch {
          // fallback local
        }
        set({ isSyncing: false });
      },

      updateTournamentRegulation: (regulation) => {
        set((state) => ({
          tournaments: state.tournaments.map((tournament) =>
            tournament.regulationSnapshot.id === regulation.id
              ? {
                  ...tournament,
                  regulationSnapshot: cloneRegulationSnapshot(regulation),
                  updatedAt: new Date().toISOString(),
                }
              : tournament
          ),
        }));

        get()
          .tournaments.filter(
            (tournament) => tournament.regulationSnapshot.id === regulation.id
          )
          .forEach((tournament) => void pushTournamentToServer(tournament));
      },

      createTournament: ({
        name,
        description,
        logoUrl,
        maxParticipants,
        regulation,
        seriesFormat,
        topCutSize,
        totalSwissRounds,
      }) => {
        const session = useAuthStore.getState().session;
        const existingCodes = new Set(get().tournaments.map((t) => t.inviteCode.toUpperCase()));
        const inviteCode = generateInviteCode(existingCodes);
        const now = new Date().toISOString();

        const safeMaxPlayers = Math.max(2, Math.min(128, Math.floor(maxParticipants || 8)));
        const resolvedTopCut = topCutSize ?? suggestTopCutSize(safeMaxPlayers);
        const resolvedSwissRounds = totalSwissRounds ?? suggestSwissRounds(safeMaxPlayers);

        const newTournament: Tournament = {
          id: crypto.randomUUID(),
          name: name.trim(),
          description: description.trim(),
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
          regulationSnapshot: cloneRegulationSnapshot(regulation),
          participants: [],
          matches: [],
          championUserId: null,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => ({
          tournaments: [newTournament, ...state.tournaments],
        }));
        void pushTournamentToServer(newTournament);

        return newTournament;
      },

      updateTournamentConfig: (tournamentId, patch) => {
        set((state) => ({
          tournaments: state.tournaments.map((t) => {
            if (t.id !== tournamentId || t.status !== 'inscricoes_abertas') return t;
            return {
              ...t,
              ...patch,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        const latest = get().tournaments.find((t) => t.id === tournamentId);
        if (latest) void pushTournamentToServer(latest);
      },

      deleteTournament: (tournamentId) => {
        set((state) => ({
          tournaments: state.tournaments.filter((t) => t.id !== tournamentId),
        }));
        void deleteTournamentFromServer(tournamentId);
      },

      joinTournament: (rawInviteCode, optionalTeam = null) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Você precisa estar logado para entrar em um campeonato.' };
        }

        const normalizedCode = extractInviteCode(rawInviteCode);
        const tournament = get().tournaments.find(
          (t) => t.inviteCode.toUpperCase() === normalizedCode
        );

        if (!tournament) {
          return { ok: false, error: 'Código ou link de convite não encontrado.' };
        }

        if (tournament.status !== 'inscricoes_abertas') {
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
        if (latest) void pushTournamentToServer(latest);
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
        if (latest) void pushTournamentToServer(latest);
        return { ok: true, tournamentId };
      },

      leaveTournament: (tournamentId) => {
        const session = useAuthStore.getState().session;
        if (!session) return;

        set((state) => ({
          tournaments: state.tournaments.map((t) => {
            if (t.id !== tournamentId || t.status !== 'inscricoes_abertas') return t;
            return {
              ...t,
              participants: t.participants.filter((p) => p.userId !== session.userId),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        const latest = get().tournaments.find((t) => t.id === tournamentId);
        if (latest) void pushTournamentToServer(latest);
      },

      startSwissPhase: (tournamentId, options) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
        }

        if (tournament.status !== 'inscricoes_abertas') {
          return { ok: false, error: 'Este campeonato já foi iniciado.' };
        }

        const readyParticipants = tournament.participants.filter(hasParticipantSubmittedTeam);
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
        if (latest) void pushTournamentToServer(latest);
        return { ok: true };
      },

      submitSwissMatchResult: (tournamentId, matchId, scoreA, scoreB) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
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
        if (latest) void pushTournamentToServer(latest);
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
          if (latest) void pushTournamentToServer(latest);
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
        if (latest) void pushTournamentToServer(latest);
        return { ok: true };
      },

      submitTopCutMatchResult: (tournamentId, matchId, scoreA, scoreB) => {
        const tournament = get().tournaments.find((t) => t.id === tournamentId);
        if (!tournament) {
          return { ok: false, error: 'Campeonato não encontrado.' };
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
        if (latest) void pushTournamentToServer(latest);
        return { ok: true };
      },
    }),
    {
      name: 'poke-builder-tournaments-v1',
      partialize: (state) => ({ tournaments: state.tournaments }),
    }
  )
);
