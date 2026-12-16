import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Trophy,
  ArrowLeft,
  ShieldCheck,
  Users,
  Copy,
  Check,
  Play,
  Swords,
  GitBranch,
  UserPlus,
  LogOut,
  AlertCircle,
  EyeOff,
  ImagePlus,
  Download,
  Wrench,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  Dices,
  Gavel,
  UserRoundPlus,
  Vote,
  UserX,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTeamsStore } from '../../store/useTeamsStore';
import { useTournamentsStore } from '../../store/useTournamentsStore';
import {
  hasParticipantSubmittedTeam,
  SeriesFormat,
  TopCutSize,
} from '../../domain/models/tournament';
import {
  suggestSwissRounds,
  suggestTopCutSize,
} from '../../domain/calculators/swissEngine';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import { validateTeamAgainstRegulation } from '../../domain/validators/teamValidator';
import { buildTeamPreview } from '../../domain/calculators/teamPreview';
import { compressTournamentLogoFile } from '../../services/storage/logoImageHelper';
import { TeamPreviewStrip } from './components/TeamPreviewStrip';
import { SwissStandingsAndRounds } from './components/SwissStandingsAndRounds';
import { TopCutBracketView } from './components/TopCutBracketView';
import { SnakeDraftPanel } from './components/SnakeDraftPanel';
import { PokemonAuctionPanel } from './components/PokemonAuctionPanel';
import { TournamentPhaseTimeline } from './components/TournamentPhaseTimeline';
import { InviteFriendsPanel } from './components/InviteFriendsPanel';
import { PokemonBanVotingPanel } from './components/PokemonBanVotingPanel';
import { ShowdownBattleModal } from './components/ShowdownBattleModal';
import { TournamentRegulationEditorModal } from './components/TournamentRegulationEditorModal';
import { GlsCornerTicks } from '../../components/gls';

type DetailTab = 'draft' | 'auction' | 'swiss' | 'top_cut' | 'participants' | 'friends' | 'votes';

export const TournamentDetailPage: React.FC = () => {
  const { tournamentId = '' } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();

  const session = useAuthStore((s) => s.session);
  const pushToast = useToastStore((s) => s.pushToast);
  const { regulations, ensureTournamentRegulation, setActiveRegulationId } = useRegulationsStore();
  const { teams } = useTeamsStore();
  const {
    tournaments,
    syncTournamentsFromServer,
    resetTournament,
    updateTournamentConfig,
    updateTournamentRegulationSnapshot,
    refreshTournamentRegulationSnapshot,
    joinTournament,
    submitParticipantTeam,
    startSnakeDraft,
    submitSnakeDraftPick,
    startPokemonAuction,
    nominateAuctionPokemon,
    submitAuctionBid,
    resolveAuctionLot,
    submitMatchPokemonLineup,
    proposePokemonBan,
    voteOnPokemonBan,
    deletePokemonBanProposal,
    cancelPokemonBanProposal,
    clearPokemonBanHistory,
    leaveTournament,
    kickParticipant,
    startSwissPhase,
    submitSwissMatchResult,
    advanceSwissOrStartTopCut,
    submitTopCutMatchResult,
  } = useTournamentsStore();

  const tournament = tournaments.find((t) => t.id === tournamentId);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!tournament) {
      void syncTournamentsFromServer();
    }
  }, [tournament, syncTournamentsFromServer]);

  const [activeTab, setActiveTab] = useState<DetailTab>(() => {
    if (!tournament) return 'participants';
    if (tournament.status === 'inscricoes_abertas') return 'participants';
    if (tournament.status === 'top_cut' || tournament.status === 'finalizado') return 'top_cut';
    return 'swiss';
  });
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [startError, setStartError] = useState('');
  const [pendingStartConfirmCount, setPendingStartConfirmCount] = useState<number | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [teamActionFeedback, setTeamActionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isChangingTeam, setIsChangingTeam] = useState(false);
  const [regImportedNotice, setRegImportedNotice] = useState(false);
  const [regRefreshedNotice, setRegRefreshedNotice] = useState(false);
  const [isRegulationEditorOpen, setIsRegulationEditorOpen] = useState(false);
  const [launchingMatchId, setLaunchingMatchId] = useState<string | null>(null);
  const [confirmKickUserId, setConfirmKickUserId] = useState<string | null>(null);
  const [kickingUserId, setKickingUserId] = useState<string | null>(null);
  const [activeBattleSession, setActiveBattleSession] = useState<{
    matchId: string;
    battleUrl: string;
    mode: 'player' | 'spectator';
  } | null>(null);
  const isSnakeDraft = tournament?.format === 'snake_draft';
  const isPokemonAuction = tournament?.format === 'pokemon_auction';
  const isDraftComplete = tournament?.draft?.status === 'completed';

  useEffect(() => {
    if (tournament?.format === 'snake_draft' && tournament.draft?.status === 'in_progress') {
      setActiveTab('draft');
    }
  }, [tournament?.id, tournament?.format, tournament?.draft?.status]);

  useEffect(() => {
    if (
      tournament?.format === 'pokemon_auction' &&
      tournament.pokemonAuction?.status !== 'not_started'
    ) {
      setActiveTab('auction');
    }
  }, [tournament?.id, tournament?.format, tournament?.pokemonAuction?.status]);

  const userTeams = useMemo(
    () => teams.filter((t) => !t.ownerUserId || t.ownerUserId === session?.userId),
    [teams, session?.userId]
  );

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  if (!tournament) {
    return (
      <div className="w-[calc(100%-2rem)] max-w-xl mx-auto rounded-sm bg-[#11151B] border border-[#28313C] p-8 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-[#F0F2F5]">Campeonato não encontrado</h2>
        <Link
          to="/campeonatos"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Campeonatos</span>
        </Link>
      </div>
    );
  }

  const isOrganizer = tournament.organizerUserId === session?.userId;
  const myParticipant = tournament.participants.find((p) => p.userId === session?.userId) ?? null;
  const isParticipant = Boolean(myParticipant);
  const hasAuctionRoster = (participant: (typeof tournament.participants)[number]) =>
    tournament.pokemonAuction?.status === 'completed' &&
    (tournament.pokemonAuction.rosters[participant.userId]?.length ?? 0) ===
      tournament.pokemonAuction.rosterSize;
  const myTeamSubmitted = myParticipant
    ? isPokemonAuction
      ? hasAuctionRoster(myParticipant)
      : hasParticipantSubmittedTeam(myParticipant)
    : false;

  const readyParticipants = isPokemonAuction
    ? tournament.participants.filter(hasAuctionRoster)
    : tournament.participants.filter(hasParticipantSubmittedTeam);
  const pendingParticipantsCount = tournament.participants.length - readyParticipants.length;

  const maxSlots = tournament.maxParticipants ?? 64;
  const canEditTournamentConfig =
    tournament.status === 'inscricoes_abertas' &&
    (isSnakeDraft
      ? tournament.draft?.status === 'not_started'
      : isPokemonAuction
      ? tournament.pokemonAuction?.status === 'not_started'
      : true);
  const inviteUrl = `${window.location.origin}${window.location.pathname}#/campeonatos/convite/${tournament.inviteCode}`;

  const liveOrganizerRegulation = userRegulations.find(
    (r) =>
      r.id === tournament.regulationSnapshot.id ||
      r.sourceTournamentId === tournament.id
  );

  const existingImportedReg = userRegulations.find((r) => r.sourceTournamentId === tournament.id) ??
    userRegulations.find((r) => r.id === tournament.regulationSnapshot.id);

  const handleRefreshTournamentRegulation = async () => {
    if (!liveOrganizerRegulation) return;
    const result = await refreshTournamentRegulationSnapshot(tournament.id, liveOrganizerRegulation);
    if (!result.ok) {
      pushToast({ variant: 'error', title: 'Falha ao atualizar regulação', description: result.error });
      return;
    }
    setRegRefreshedNotice(true);
    pushToast({
      variant: 'success',
      title: 'Regulação atualizada',
      description: `A regulação "${liveOrganizerRegulation.name}" foi sincronizada com o campeonato.`,
    });
    window.setTimeout(() => setRegRefreshedNotice(false), 3000);
  };

  const handleResetTournament = () => {
    const confirmed = window.confirm(
      `Reiniciar o campeonato "${tournament.name}"?\n\n` +
        'As partidas, os placares, a classificação e o campeão serão removidos. ' +
        'As configurações, o convite e os participantes serão mantidos. ' +
        (isSnakeDraft || isPokemonAuction
          ? 'O progresso de draft ou leilão também será apagado.'
          : 'As equipes já enviadas serão mantidas.')
    );
    if (!confirmed) return;

    const result = resetTournament(tournament.id);
    if (!result.ok) {
      pushToast({
        variant: 'error',
        title: 'Não foi possível reiniciar',
        description: result.error,
      });
      return;
    }

    setActiveTab('participants');
    pushToast({
      variant: 'success',
      title: 'Campeonato reiniciado',
      description: 'O torneio voltou para a fase de inscrições.',
    });
  };

  const ensureRegulationImported = () => {
    const imported = ensureTournamentRegulation(tournament.id, tournament.regulationSnapshot);
    setActiveRegulationId(imported.id);
    return imported;
  };

  const handleImportTournamentRegulation = () => {
    ensureRegulationImported();
    setRegImportedNotice(true);
  };

  const handleOpenTeamBuilderForTournament = () => {
    ensureRegulationImported();
    navigate(`/team-builder?tournamentId=${tournament.id}`);
  };

  const handleDirectJoinTournament = () => {
    setStartError('');
    ensureRegulationImported();
    const res = joinTournament(tournament.inviteCode, null);
    if (!res.ok) {
      setStartError(res.error ?? 'Não foi possível entrar no campeonato.');
    }
  };

  const effectiveSelectedTeamId = selectedTeamId || userTeams[0]?.id || '';
  const candidateTeam =
    userTeams.find((t) => t.id === effectiveSelectedTeamId) ?? userTeams[0] ?? null;

  const candidateIssues = candidateTeam
    ? validateTeamAgainstRegulation(candidateTeam, tournament.regulationSnapshot)
    : [];
  const candidateBlockingErrors = candidateIssues.filter((i) => i.severity === 'error');
  const draftTeamError =
    isSnakeDraft && isDraftComplete && candidateTeam
      ? candidateTeam.members.filter(Boolean).length !== tournament.draft?.pickCount
        ? `A equipe do draft deve conter ${tournament.draft?.pickCount} Pokémon.`
        : candidateTeam.members.some(
            (member) =>
              member &&
              !(tournament.draft?.picksByParticipant[session?.userId ?? ''] ?? []).includes(
                member.pokemonId
              )
          )
        ? 'Use somente Pokémon que você conquistou no draft.'
        : ''
      : '';
  const candidateHasPokemon = candidateTeam
    ? candidateTeam.members.some((m) => m !== null)
    : false;
  const isCandidateTeamValid = Boolean(
    candidateTeam &&
      candidateHasPokemon &&
      candidateBlockingErrors.length === 0 &&
      !draftTeamError
  );

  const handleSubmitOrSwapTeam = () => {
    setTeamActionFeedback(null);
    if (!candidateTeam) {
      setTeamActionFeedback({ type: 'err', text: 'Selecione uma equipe válida.' });
      return;
    }
    const res = submitParticipantTeam(tournament.id, candidateTeam);
    if (!res.ok) {
      setTeamActionFeedback({
        type: 'err',
        text: res.error ?? 'Não foi possível enviar a equipe.',
      });
      return;
    }
    setIsChangingTeam(false);
    setTeamActionFeedback({
      type: 'ok',
      text: `Equipe "${candidateTeam.name}" vinculada com sucesso ao campeonato!`,
    });
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      window.prompt('Copie o link de convite:', inviteUrl);
    }
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStartError('');
    try {
      const compressed = await compressTournamentLogoFile(file);
      updateTournamentConfig(tournament.id, { logoUrl: compressed });
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Erro ao atualizar logo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleMaxParticipantsUpdate = (rawVal: number) => {
    const minAllowed = Math.max(2, tournament.participants.length);
    const clamped = Math.max(minAllowed, Math.min(128, Math.floor(rawVal || minAllowed)));
    updateTournamentConfig(tournament.id, {
      maxParticipants: clamped,
      topCutSize: suggestTopCutSize(clamped),
      totalSwissRounds: suggestSwissRounds(clamped),
    });
  };

  const handleStartTournament = (dropPending = false) => {
    setStartError('');
    setPendingStartConfirmCount(null);
    const res = startSwissPhase(tournament.id, { dropPendingParticipants: dropPending });
    if (!res.ok) {
      if (
        !dropPending &&
        res.pendingCount &&
        res.pendingCount > 0 &&
        (res.readyCount ?? 0) >= 2
      ) {
        setPendingStartConfirmCount(res.pendingCount);
        return;
      }
      setStartError(res.error ?? 'Não foi possível iniciar o campeonato.');
      return;
    }
    setActiveTab('swiss');
  };

  const handleStartSnakeDraft = async (eligiblePokemonIds: number[]) => {
    const result = await startSnakeDraft(tournament.id, eligiblePokemonIds);
    if (result.ok) setActiveTab('draft');
    return result;
  };

  const handleStartPokemonAuction = async (eligiblePokemonIds: number[]) => {
    const result = await startPokemonAuction(tournament.id, eligiblePokemonIds);
    if (result.ok) setActiveTab('auction');
    return result;
  };

  const handleLaunchShowdownBattle = async (
    matchId: string,
    mode: 'player' | 'spectator' = 'player'
  ) => {
    if (!session?.userId && mode === 'player') return;
    setLaunchingMatchId(matchId);
    try {
      const fallbackTeamSnapshot =
        mode === 'player'
          ? myParticipant?.teamSnapshot ??
            userTeams.find((t) => t.name === myParticipant?.teamName) ??
            null
          : null;

      const response = await fetch(
        `/api/tournaments/${tournament.id}/matches/${matchId}/battle/prepare`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
          },
          body: JSON.stringify({
            userId: session?.userId ?? '',
            username: session?.username ?? 'Espectador',
            mode: mode === 'spectator' ? 'spectate' : 'player',
            teamSnapshot: fallbackTeamSnapshot,
          }),
        }
      );

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        battleUrl?: string;
        role?: 'player' | 'spectator';
      };

      if (!response.ok || !data.ok || !data.battleUrl) {
        pushToast({
          variant: 'error',
          title: 'Não foi possível abrir a arena',
          description: data.error ?? 'Verifique se o servidor Showdown local está ativo.',
        });
        return;
      }

      setActiveBattleSession({
        matchId,
        battleUrl: data.battleUrl,
        mode: data.role ?? mode,
      });
    } catch {
      pushToast({
        variant: 'error',
        title: 'Falha de conexão com a arena',
        description: 'Não foi possível comunicar com o servidor da partida.',
      });
    } finally {
      setLaunchingMatchId(null);
    }
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/campeonatos"
          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#8793A1] hover:text-[#F0F2F5]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Todos os Campeonatos</span>
        </Link>

        {tournament.status === 'inscricoes_abertas' &&
          (!isSnakeDraft || tournament.draft?.status === 'not_started') &&
          (!isPokemonAuction || tournament.pokemonAuction?.status === 'not_started') &&
          !isParticipant &&
          tournament.participants.length < maxSlots && (
            <button
              type="button"
              onClick={handleDirectJoinTournament}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-mono font-bold uppercase tracking-wider text-white"
            >
              <UserPlus className="w-4 h-4" />
              <span>Entrar no Campeonato</span>
            </button>
          )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto tournament-page-scroll custom-scrollbar">
        <div className="space-y-4 pb-8">
          {/* Cabeçalho do Torneio com Logo */}
          <div className="relative rounded-sm bg-[#11151B] border border-[#28313C] p-5 sm:p-6 space-y-4 overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] gls-rainbow-line opacity-80" />
            <GlsCornerTicks />
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="shrink-0">
              {isOrganizer &&
                canEditTournamentConfig && (
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
              )}
              {tournament.logoUrl ? (
                <div
                  onClick={() =>
                    isOrganizer &&
                    canEditTournamentConfig &&
                    logoInputRef.current?.click()
                  }
                  title={
                    isOrganizer &&
                    canEditTournamentConfig
                      ? 'Clique para alterar o logo do campeonato'
                      : tournament.name
                  }
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-sm bg-[#080A0E] border border-[#28313C] overflow-hidden ${
                    isOrganizer &&
                    canEditTournamentConfig
                      ? 'cursor-pointer hover:border-[#38C8E8]'
                      : ''
                  }`}
                >
                  <img
                    src={tournament.logoUrl}
                    alt={tournament.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    !isOrganizer || !canEditTournamentConfig
                  }
                  onClick={() => logoInputRef.current?.click()}
                  title={
                    isOrganizer && canEditTournamentConfig
                      ? 'Adicionar logo do campeonato'
                      : 'Logo do campeonato'
                  }
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-sm bg-[#38C8E8]/10 border border-dashed border-[#38C8E8]/40 flex flex-col items-center justify-center gap-1 text-[#38C8E8] disabled:cursor-default hover:border-[#38C8E8]"
                >
                  {isOrganizer &&
                  canEditTournamentConfig ? (
                    <>
                      <ImagePlus className="w-5 h-5" />
                      <span className="font-mono text-[10px] font-semibold">Logo</span>
                    </>
                  ) : (
                    <Trophy className="w-7 h-7 text-[#38C8E8]" />
                  )}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#38C8E8]">
                  <Trophy className="w-3.5 h-3.5" />
                  Painel do Campeonato
                </span>
                <span className="text-[#28313C]">/</span>
                <span className="text-xs text-[#8793A1]">
                  Organizador: <strong className="text-[#F0F2F5]">{tournament.organizerUsername}</strong>
                </span>
              </div>

              <h2 className="font-display text-2xl font-bold text-[#F0F2F5]">{tournament.name}</h2>
              {tournament.description && (
                <p className="text-xs text-[#8793A1] max-w-3xl">{tournament.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs shrink-0">
            <span className="px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#F0F2F5]">
              {tournament.seriesFormat}
            </span>
            <span className="px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#38C8E8]">
              {isSnakeDraft
                ? 'Draft Snake simultâneo'
                : isPokemonAuction
                ? 'Leilão Pokémon'
                : 'Formato tradicional'}
            </span>
            <span className="px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#38C8E8]">
              Fase Suíça ({tournament.totalSwissRounds} rodadas) + Eliminatórias Finais ({tournament.topCutSize})
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-emerald-300 tabular-nums">
              <Users className="w-3.5 h-3.5" />
              {tournament.participants.length}/{maxSlots} inscritos
            </span>
          </div>
        </div>

        {/* Faixa da Regulação Congelada + Importação Rápida */}
        <div className="pt-3 border-t border-[#28313C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8793A1]">
            <ShieldCheck className="w-4 h-4 text-[#38C8E8] shrink-0" />
            <span>
              Regulação: <strong className="text-[#F0F2F5]">{tournament.regulationSnapshot.name}</strong>
            </span>
            <span className="text-[#28313C]">/</span>
            <span>{getVersionLabel(tournament.regulationSnapshot.versionGroup)}</span>
            <span className="text-[#28313C]">/</span>
            <span className="font-mono uppercase font-semibold text-[#38C8E8]">
              {tournament.regulationSnapshot.battleFormat}
            </span>
            <span className="text-[#28313C]">/</span>
            <span className="text-[#8793A1]">
              {getRuleTypeLabel(tournament.regulationSnapshot.ruleType)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            {isOrganizer && canEditTournamentConfig && (
              <button
                type="button"
                onClick={() => setIsRegulationEditorOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-bold text-[#080A0E] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Editar Regulação / Banir Pokémon</span>
              </button>
            )}

            {isOrganizer && canEditTournamentConfig && liveOrganizerRegulation && (
              <button
                type="button"
                onClick={() => void handleRefreshTournamentRegulation()}
                title="Sincronizar o campeonato com as alterações mais recentes desta regulação"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#38C8E8]/10 hover:bg-[#38C8E8] border border-[#38C8E8]/40 text-xs font-semibold text-[#38C8E8] hover:text-[#080A0E] transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regRefreshedNotice ? 'text-emerald-300' : ''}`} />
                <span>{regRefreshedNotice ? 'Regulação Atualizada!' : 'Atualizar Regulação'}</span>
              </button>
            )}

            {isOrganizer &&
              (tournament.status !== 'inscricoes_abertas' ||
                (tournament.draft && tournament.draft.status !== 'not_started') ||
                (tournament.pokemonAuction &&
                  tournament.pokemonAuction.status !== 'not_started')) && (
                <button
                  type="button"
                  onClick={handleResetTournament}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-950/60 hover:bg-amber-900 border border-amber-700/60 text-xs font-semibold text-amber-200 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar Campeonato</span>
                </button>
              )}

            <button
              type="button"
              onClick={handleImportTournamentRegulation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] transition-colors"
            >
              {regImportedNotice || existingImportedReg ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Regulação na Conta</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#38C8E8]" />
                  <span>Importar Regulação</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <TournamentPhaseTimeline tournament={tournament} />

      {/* Painel do Participante Inscrito (Envio / Troca de Equipe antes do início) */}
      {isParticipant &&
        !isPokemonAuction &&
        tournament.status === 'inscricoes_abertas' &&
        myParticipant && (
        <div
          className={`rounded-sm border p-5 space-y-4 ${
            myTeamSubmitted
              ? 'bg-emerald-950/20 border-emerald-700/50'
              : 'bg-amber-950/20 border-amber-600/60'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {myTeamSubmitted ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Sua Inscrição Está Pronta
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Clock className="w-4 h-4" />
                    {isSnakeDraft && !isDraftComplete
                      ? 'Inscrição confirmada • Aguardando draft'
                      : 'Vaga Garantida • Equipe Pendente'}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#8793A1]">
                {myTeamSubmitted ? (
                  <>
                    Equipe registrada: <strong className="text-[#F0F2F5]">{myParticipant.teamName}</strong>. Você ainda pode alterá-la antes do organizador iniciar a Fase Suíça.
                  </>
                ) : (
                  <>
                    Você já entrou no campeonato!{' '}
                    {isSnakeDraft && !isDraftComplete ? (
                      <>A equipe poderá ser montada após a conclusão do draft simultâneo.</>
                    ) : (
                      <>
                        Agora monte uma equipe na regulação{' '}
                        <strong className="text-[#F0F2F5]">{tournament.regulationSnapshot.name}</strong> ou selecione uma equipe existente abaixo.
                      </>
                    )}
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenTeamBuilderForTournament}
                disabled={Boolean(isSnakeDraft && !isDraftComplete)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-bold text-[#080A0E]"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>
                  {isSnakeDraft && !isDraftComplete
                    ? 'Aguardando draft'
                    : myTeamSubmitted
                    ? 'Editar equipe'
                    : 'Montar equipe'}
                </span>
              </button>

              {myTeamSubmitted && userTeams.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsChangingTeam((prev) => !prev);
                    setTeamActionFeedback(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isChangingTeam ? 'Cancelar Troca' : 'Trocar Equipe'}</span>
                </button>
              )}
            </div>
          </div>

          {myTeamSubmitted && !isChangingTeam && (
            <div className="pt-2 border-t border-emerald-800/40">
              <TeamPreviewStrip teamPreview={myParticipant.teamPreview} showPrivacyBadge />
            </div>
          )}

          {teamActionFeedback && (
            <div
              className={`p-3 rounded-sm border text-xs ${
                teamActionFeedback.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-800 text-rose-200'
              }`}
            >
              {teamActionFeedback.text}
            </div>
          )}

          {isSnakeDraft && !isDraftComplete && (
            <p className="border-t border-[#28313C] pt-3 text-xs text-amber-200">
              Seus seis Pokémon serão definidos pelo Draft Snake. Depois disso, envie uma equipe
              usando exatamente os Pokémon que você conquistou.
            </p>
          )}

          {(!isSnakeDraft || isDraftComplete) && (!myTeamSubmitted || isChangingTeam) && (
            <div className="pt-3 border-t border-[#28313C] space-y-3">
              {userTeams.length === 0 ? (
                <p className="text-xs text-[#8793A1]">
                  Você ainda não possui nenhuma equipe salva. Clique em <strong className="text-[#F0F2F5]">Montar equipe</strong> acima para criar seu time com a regulação já importada!
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <select
                      value={candidateTeam?.id ?? ''}
                      onChange={(e) => {
                        setSelectedTeamId(e.target.value);
                        setTeamActionFeedback(null);
                      }}
                      className="flex-1 px-3.5 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                    >
                      {userTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.members.filter(Boolean).length}/6 Pokémon)
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleSubmitOrSwapTeam}
                      disabled={!isCandidateTeamValid}
                      className="px-4 py-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white shrink-0"
                    >
                      {myTeamSubmitted ? 'Confirmar Nova Equipe' : 'Enviar Equipe Selecionada'}
                    </button>
                  </div>

                  {candidateTeam && (
                    <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-2">
                      <TeamPreviewStrip teamPreview={buildTeamPreview(candidateTeam)} compact />

                      {!candidateHasPokemon ? (
                        <p className="text-[11px] text-amber-300">
                          Esta equipe está vazia. Adicione Pokémon no Montador de Equipes antes de enviá-la.
                        </p>
                      ) : draftTeamError ? (
                        <p className="text-[11px] text-rose-300">{draftTeamError}</p>
                      ) : candidateBlockingErrors.length > 0 ? (
                        <div className="text-[11px] text-rose-300 space-y-0.5">
                          <p className="font-bold">Incompatível com a regulação do campeonato:</p>
                          <ul className="list-disc list-inside">
                            {candidateBlockingErrors.map((err, i) => (
                              <li key={i}>{err.message}</li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-[11px] text-emerald-300">
                          Equipe validada e pronta para envio!
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navegação por Abas Internas do Campeonato */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#28313C] pb-3">
        {isSnakeDraft && (
          <button
            type="button"
            onClick={() => setActiveTab('draft')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
              activeTab === 'draft'
                ? 'bg-[#38C8E8] text-[#080A0E]'
                : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
            }`}
          >
            <Dices className="w-4 h-4" />
            <span>Draft Snake</span>
          </button>
        )}
        {isPokemonAuction && (
          <button
            type="button"
            onClick={() => setActiveTab('auction')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
              activeTab === 'auction'
                ? 'bg-amber-500 text-[#080A0E]'
                : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
            }`}
          >
            <Gavel className="w-4 h-4" />
            <span>Leilão Pokémon</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('swiss')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
            activeTab === 'swiss'
              ? 'bg-[#38C8E8] text-[#080A0E]'
              : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>Classificação & Rodadas (Suíço)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('top_cut')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
            activeTab === 'top_cut'
              ? 'bg-[#38C8E8] text-[#080A0E]'
              : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
          }`}
        >
          <GitBranch className="w-4 h-4" />
          <span>Chaveamento (Top {tournament.topCutSize})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('participants')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
            activeTab === 'participants'
              ? 'bg-[#38C8E8] text-[#080A0E]'
              : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            Inscritos & Convite ({tournament.participants.length}/{maxSlots})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('votes')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
            activeTab === 'votes'
              ? 'bg-[#38C8E8] text-[#080A0E]'
              : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
          }`}
        >
          <Vote className="w-4 h-4" />
          <span>Votação de Pokémon</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('friends')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-mono text-xs font-bold transition-colors ${
            activeTab === 'friends'
              ? 'bg-[#38C8E8] text-[#080A0E]'
              : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
          }`}
        >
          <UserRoundPlus className="w-4 h-4" />
          <span>Convidar Amigos</span>
        </button>
      </div>

      <div className="space-y-5">
      {activeTab === 'votes' && (
        <PokemonBanVotingPanel
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
          isOrganizer={isOrganizer}
          onPropose={(pokemonId, action) => proposePokemonBan(tournament.id, pokemonId, action)}
          onVote={(proposalId, choice) => voteOnPokemonBan(tournament.id, proposalId, choice)}
          onDelete={(proposalId) => deletePokemonBanProposal(tournament.id, proposalId)}
          onCancel={(proposalId) => cancelPokemonBanProposal(tournament.id, proposalId)}
          onClearHistory={() => clearPokemonBanHistory(tournament.id)}
        />
      )}
      {activeTab === 'friends' && (
        <InviteFriendsPanel
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
        />
      )}
      {isSnakeDraft && activeTab === 'draft' && (
        <SnakeDraftPanel
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
          isOrganizer={isOrganizer}
          onStartDraft={handleStartSnakeDraft}
          onSubmitPick={(pokemonId) =>
            submitSnakeDraftPick(tournament.id, pokemonId)
          }
        />
      )}
      {isPokemonAuction && activeTab === 'auction' && (
        <PokemonAuctionPanel
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
          isOrganizer={isOrganizer}
          onStartAuction={handleStartPokemonAuction}
          onNominate={(pokemonId, openingBid) =>
            nominateAuctionPokemon(tournament.id, pokemonId, openingBid)
          }
          onBid={(amount) => submitAuctionBid(tournament.id, amount)}
          onResolve={() => resolveAuctionLot(tournament.id)}
        />
      )}

      {activeTab === 'swiss' && (
        <SwissStandingsAndRounds
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
          isOrganizer={isOrganizer}
          onSubmitMatchResult={(matchId, scoreA, scoreB) =>
            submitSwissMatchResult(tournament.id, matchId, scoreA, scoreB)
          }
          onAdvanceRoundOrTopCut={() => advanceSwissOrStartTopCut(tournament.id)}
          onGoToTopCutTab={() => setActiveTab('top_cut')}
          onSubmitLineup={(matchId, selectedPokemonIds, activePokemonIds) =>
            submitMatchPokemonLineup(
              tournament.id,
              matchId,
              selectedPokemonIds,
              activePokemonIds
            )
          }
          onLaunchShowdownBattle={(matchId) => void handleLaunchShowdownBattle(matchId, 'player')}
          onSpectateShowdownBattle={(matchId) => void handleLaunchShowdownBattle(matchId, 'spectator')}
          launchingMatchId={launchingMatchId}
        />
      )}

      {activeTab === 'top_cut' && (
        <TopCutBracketView
          tournament={tournament}
          currentUserId={session?.userId ?? ''}
          isOrganizer={isOrganizer}
          onSubmitTopCutResult={(matchId, scoreA, scoreB) =>
            submitTopCutMatchResult(tournament.id, matchId, scoreA, scoreB)
          }
          onSubmitLineup={(matchId, selectedPokemonIds, activePokemonIds) =>
            submitMatchPokemonLineup(
              tournament.id,
              matchId,
              selectedPokemonIds,
              activePokemonIds
            )
          }
          onLaunchShowdownBattle={(matchId) => void handleLaunchShowdownBattle(matchId, 'player')}
          onSpectateShowdownBattle={(matchId) => void handleLaunchShowdownBattle(matchId, 'spectator')}
          launchingMatchId={launchingMatchId}
        />
      )}

      {activeTab === 'participants' && (
        <div className="space-y-6">
          <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[#F0F2F5]">Link de Convite do Campeonato</h3>
                <p className="text-xs text-[#8793A1]">
                  Compartilhe este link ou código para que os treinadores entrem no campeonato e montem suas equipes na regulação vinculada ({tournament.participants.length}/{maxSlots} vagas preenchidas).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <code className="px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#38C8E8] font-mono max-w-full truncate">
                  {inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-bold text-[#080A0E] shrink-0"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Link Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isOrganizer &&
              tournament.status === 'inscricoes_abertas' &&
              (!isSnakeDraft || tournament.draft?.status !== 'in_progress') &&
              (!isPokemonAuction || tournament.pokemonAuction?.status !== 'in_progress') && (
                <div className="pt-4 border-t border-[#28313C] space-y-4">
                  {(!isSnakeDraft || tournament.draft?.status === 'not_started') &&
                    (!isPokemonAuction || tournament.pokemonAuction?.status === 'not_started') && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8793A1] mb-1">
                            Quantidade de Vagas
                          </label>
                          <input
                            type="number"
                            min={Math.max(2, tournament.participants.length)}
                            max={128}
                            value={maxSlots}
                            onChange={(e) => handleMaxParticipantsUpdate(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono font-bold tabular-nums text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8793A1] mb-1">
                            Rodadas da Fase Suíça
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={tournament.totalSwissRounds}
                            onChange={(e) =>
                              updateTournamentConfig(tournament.id, {
                                totalSwissRounds: Math.max(
                                  1,
                                  Math.min(10, Number(e.target.value) || 1)
                                ),
                              })
                            }
                            className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono font-bold tabular-nums text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8793A1] mb-1">
                            Chaveamento Final
                          </label>
                          <select
                            value={tournament.topCutSize}
                            onChange={(e) =>
                              updateTournamentConfig(tournament.id, {
                                topCutSize: Number(e.target.value) as TopCutSize,
                              })
                            }
                            className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-bold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                          >
                            <option value={2}>Top 2 (Final Direta)</option>
                            <option value={4}>Top 4 (Semifinal + Final)</option>
                            <option value={8}>Top 8 (Quartas + Semifinal + Final)</option>
                            <option value={16}>Top 16 (Oitavas + Quartas + Semi + Final)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8793A1] mb-1">
                            Formato das Partidas
                          </label>
                          <select
                            value={tournament.seriesFormat}
                            onChange={(e) =>
                              updateTournamentConfig(tournament.id, {
                                seriesFormat: e.target.value as SeriesFormat,
                              })
                            }
                            className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-bold text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                          >
                            <option value="MD1">MD1 (Jogo Único)</option>
                            <option value="MD3">MD3 (Melhor de 3)</option>
                          </select>
                        </div>
                      </div>
                      {isSnakeDraft && (
                        <p className="text-xs text-[#8793A1]">
                          As inscrições ficam abertas até o organizador iniciar o Draft Snake na
                          aba correspondente.
                        </p>
                      )}
                      {isPokemonAuction && (
                        <p className="text-xs text-[#8793A1]">
                          As inscrições ficam abertas até o organizador iniciar o leilão. Depois,
                          cada participante indica um Pokémon por vez.
                        </p>
                      )}
                    </>
                  )}

                  {startError && (
                    <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{startError}</span>
                    </div>
                  )}

                  {pendingStartConfirmCount !== null && (
                    <div className="p-4 rounded-sm bg-amber-950/50 border border-amber-600/70 space-y-3">
                      <p className="text-xs text-amber-100">
                        Existem <strong>{pendingStartConfirmCount} treinador(es)</strong> inscrito(s)
                        que ainda não enviaram equipe ({readyParticipants.length} prontos). Deseja
                        remover os inscritos pendentes e iniciar o torneio agora apenas com quem já
                        enviou equipe?
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartTournament(true)}
                          className="px-4 py-2 rounded-sm bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"
                        >
                          Remover Pendentes e Iniciar Agora
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingStartConfirmCount(null)}
                          className="px-3.5 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5]"
                        >
                          Aguardar Jogadores
                        </button>
                      </div>
                    </div>
                  )}

                  {(!isSnakeDraft || isDraftComplete) &&
                    (!isPokemonAuction || tournament.pokemonAuction?.status === 'completed') && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#8793A1]">
                        Prontos para jogar:{' '}
                        <strong className="text-emerald-300 font-mono">{readyParticipants.length}</strong> de{' '}
                        <strong className="text-[#F0F2F5] font-mono">
                          {tournament.participants.length} inscritos
                        </strong>
                        {pendingParticipantsCount > 0 && (
                          <span className="text-amber-300">
                            {' '}• {pendingParticipantsCount} com equipe pendente
                          </span>
                        )}
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => handleStartTournament(false)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-mono font-bold uppercase tracking-wider text-white"
                      >
                        <Play className="w-4 h-4" />
                        <span>Encerrar Inscrições e Iniciar Fase Suíça</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

            {isParticipant &&
              tournament.status === 'inscricoes_abertas' &&
              (!isSnakeDraft || tournament.draft?.status === 'not_started') &&
              (!isPokemonAuction || tournament.pokemonAuction?.status === 'not_started') && (
              <div className="pt-3 border-t border-[#28313C] flex justify-end">
                <button
                  type="button"
                  onClick={() => leaveTournament(tournament.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1A2029] hover:bg-rose-950 border border-[#28313C] text-xs font-medium text-rose-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cancelar Minha Inscrição</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#F0F2F5]">
                Treinadores Inscritos ({tournament.participants.filter((p) => !p.isKicked).length}/{maxSlots})
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#8793A1]">
                <EyeOff className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Apenas os 6 Pokémon inscritos são exibidos (golpes, itens e EVs ocultos)</span>
              </span>
            </div>

            {tournament.participants.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[#28313C] rounded-sm text-xs text-[#8793A1]">
                Nenhum treinador inscrito ainda. Compartilhe o link de convite acima!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tournament.participants.map((participant, idx) => {
                  const hasTeam = hasParticipantSubmittedTeam(participant);
                  const canKickThisParticipant =
                    isOrganizer &&
                    participant.userId !== session?.userId &&
                    !participant.isKicked &&
                    tournament.status !== 'finalizado';
                  const isConfirmingKick = confirmKickUserId === participant.userId;
                  const isKickingThis = kickingUserId === participant.userId;

                  return (
                    <div
                      key={participant.userId}
                      className={`rounded-sm bg-[#080A0E] border p-4 space-y-3 ${
                        participant.isKicked
                          ? 'border-rose-900/60 opacity-70'
                          : 'border-[#28313C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-sm bg-[#1A2029] border border-[#28313C] text-[#F0F2F5] shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="font-display text-sm font-bold text-[#F0F2F5] truncate">
                            {participant.username}
                          </span>
                          {participant.userId === session?.userId && (
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm bg-[#38C8E8]/15 text-[#38C8E8] border border-[#38C8E8]/40 shrink-0">
                              Você
                            </span>
                          )}
                          {participant.isKicked && (
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm bg-rose-950 text-rose-300 border border-rose-700/60 shrink-0">
                              Expulso
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasTeam ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm bg-emerald-950/60 text-emerald-300 border border-emerald-700/60 shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              Equipe Pronta
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm bg-amber-950/60 text-amber-300 border border-amber-700/60 shrink-0">
                              <Clock className="w-3 h-3" />
                              Equipe Pendente
                            </span>
                          )}

                          {canKickThisParticipant && !isConfirmingKick && (
                            <button
                              type="button"
                              aria-label={`Expulsar ${participant.username}`}
                              onClick={() => setConfirmKickUserId(participant.userId)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-rose-950/70 hover:bg-rose-600 border border-rose-800/70 hover:border-rose-500 text-[11px] font-semibold text-rose-200 hover:text-white transition-colors"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Expulsar</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {canKickThisParticipant && isConfirmingKick && (
                        <div className="rounded-sm bg-rose-950/50 border border-rose-800/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-rose-200 font-medium">
                            Expulsar <strong>{participant.username}</strong> do campeonato?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isKickingThis}
                              onClick={async () => {
                                setKickingUserId(participant.userId);
                                const res = await kickParticipant(tournament.id, participant.userId);
                                setKickingUserId(null);
                                setConfirmKickUserId(null);
                                if (!res.ok) {
                                  pushToast({
                                    variant: 'error',
                                    title: 'Não foi possível expulsar',
                                    description: res.error ?? 'Tente novamente.',
                                  });
                                } else {
                                  pushToast({
                                    variant: 'success',
                                    title: `${participant.username} expulso`,
                                    description:
                                      res.mode === 'kicked_forfeit'
                                        ? 'Partidas pendentes do jogador foram encerradas por W.O.'
                                        : 'O treinador foi removido da lista de inscritos.',
                                  });
                                }
                              }}
                              className="px-2.5 py-1 rounded-sm bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-[11px] font-bold text-white transition-colors"
                            >
                              {isKickingThis ? 'Expulsando...' : 'Confirmar expulsão'}
                            </button>
                            <button
                              type="button"
                              disabled={isKickingThis}
                              onClick={() => setConfirmKickUserId(null)}
                              className="px-2.5 py-1 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-[11px] font-semibold text-[#F0F2F5] transition-colors"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      <TeamPreviewStrip
                        teamPreview={participant.teamPreview}
                        emptyLabel="Aguardando envio de equipe"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
        </div>
      </div>
      </div>

      {activeBattleSession && (() => {
        const activeMatch = tournament.matches.find(
          (m) => m.id === activeBattleSession.matchId
        );
        if (!activeMatch) return null;
        const pA = tournament.participants.find(
          (p) => p.userId === activeMatch.playerAId
        );
        const pB = tournament.participants.find(
          (p) => p.userId === activeMatch.playerBId
        );

        return (
          <ShowdownBattleModal
            isOpen={true}
            tournamentId={tournament.id}
            matchId={activeMatch.id}
            battleUrl={activeBattleSession.battleUrl}
            mode={activeBattleSession.mode}
            currentUserId={session?.userId ?? ''}
            currentUsername={session?.username ?? 'Treinador'}
            isOrganizer={isOrganizer}
            playerAName={pA?.username ?? 'Jogador A'}
            playerBName={pB?.username ?? 'Jogador B'}
            seriesFormat={tournament.seriesFormat}
            initialScoreA={activeMatch.scoreA}
            initialScoreB={activeMatch.scoreB}
            onClose={() => {
              setActiveBattleSession(null);
              void syncTournamentsFromServer();
            }}
            onSyncRequired={() => syncTournamentsFromServer()}
            onNextGameReady={() =>
              handleLaunchShowdownBattle(activeMatch.id, activeBattleSession.mode)
            }
          />
        );
      })()}

      {isOrganizer && canEditTournamentConfig && (
        <TournamentRegulationEditorModal
          isOpen={isRegulationEditorOpen}
          tournament={tournament}
          onClose={() => setIsRegulationEditorOpen(false)}
          onSaveRegulation={async (nextRegulation) => {
            const res = await updateTournamentRegulationSnapshot(
              tournament.id,
              nextRegulation
            );
            if (res.ok && res.tournament && session?.userId) {
              const savedSnap = res.tournament.regulationSnapshot;
              useRegulationsStore.setState((state) => ({
                regulations: state.regulations.map((reg) =>
                  (!reg.ownerUserId || reg.ownerUserId === session.userId) &&
                  (reg.id === savedSnap.id || reg.sourceTournamentId === tournament.id)
                    ? {
                        ...reg,
                        name: savedSnap.name,
                        description: savedSnap.description,
                        generation: savedSnap.generation,
                        versionGroup: savedSnap.versionGroup,
                        battleFormat: savedSnap.battleFormat,
                        ruleType: savedSnap.ruleType,
                        allowedPokemonIds: [...savedSnap.allowedPokemonIds],
                        bannedPokemonIds: [...savedSnap.bannedPokemonIds],
                        updatedAt: savedSnap.updatedAt,
                      }
                    : reg
                ),
              }));
            }
            return res;
          }}
        />
      )}
    </div>
  );
};
