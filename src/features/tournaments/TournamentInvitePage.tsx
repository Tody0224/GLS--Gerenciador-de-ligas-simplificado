import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Trophy,
  ShieldCheck,
  Download,
  CheckCircle2,
  AlertTriangle,
  Users,
  ArrowLeft,
  EyeOff,
  Plus,
  UserCheck,
  Wrench,
  Loader2,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTeamsStore } from '../../store/useTeamsStore';
import {
  extractInviteCode,
  useTournamentsStore,
} from '../../store/useTournamentsStore';
import { hasParticipantSubmittedTeam } from '../../domain/models/tournament';
import { validateTeamAgainstRegulation } from '../../domain/validators/teamValidator';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { buildTeamPreview } from '../../domain/calculators/teamPreview';
import { TeamPreviewStrip } from './components/TeamPreviewStrip';
import { GlsCornerTicks, GlsGeoLoader } from '../../components/gls';

export const TournamentInvitePage: React.FC = () => {
  const { inviteCode = '' } = useParams<{ inviteCode: string }>();
  const navigate = useNavigate();

  const session = useAuthStore((s) => s.session);
  const { regulations, ensureTournamentRegulation, setActiveRegulationId } = useRegulationsStore();
  const { teams } = useTeamsStore();
  const {
    tournaments,
    isSyncing,
    syncTournamentsFromServer,
    joinTournament,
  } = useTournamentsStore();

  const normalizedCode = extractInviteCode(inviteCode);
  const tournament = useMemo(
    () => tournaments.find((t) => (t.inviteCode || '').toUpperCase() === normalizedCode),
    [tournaments, normalizedCode]
  );

  useEffect(() => {
    if (!tournament) {
      void syncTournamentsFromServer();
    }
  }, [tournament, syncTournamentsFromServer]);

  const userTeams = useMemo(
    () => teams.filter((t) => !t.ownerUserId || t.ownerUserId === session?.userId),
    [teams, session?.userId]
  );

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const [attachTeamNow, setAttachTeamNow] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [importedRegNotice, setImportedRegNotice] = useState(false);
  const [submitError, setSubmitError] = useState('');

  if (!tournament && isSyncing) {
    return (
      <div className="w-[calc(100%-2rem)] max-w-xl mx-auto rounded-sm bg-[#11151B] border border-[#28313C] p-10 text-center space-y-3">
        <GlsGeoLoader className="w-10 h-10 mx-auto" />
        <h2 className="font-display text-lg font-bold text-[#F0F2F5]">Carregando convite do campeonato...</h2>
        <p className="text-xs text-[#8793A1]">
          Buscando detalhes e regulação do torneio <span className="font-mono text-[#38C8E8]">{normalizedCode}</span>.
        </p>
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="w-[calc(100%-2rem)] max-w-xl mx-auto rounded-sm bg-[#11151B] border border-[#28313C] p-8 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-[#F0F2F5]">Convite não encontrado</h2>
        <p className="text-xs text-[#8793A1]">
          O código <strong className="font-mono text-[#F0F2F5]">{normalizedCode || inviteCode}</strong> não corresponde a nenhum campeonato disponível.
        </p>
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

  const existingParticipant = tournament.participants.find((p) => p.userId === session?.userId);
  const alreadyJoined = Boolean(existingParticipant);
  const hasSubmittedTeam = existingParticipant
    ? hasParticipantSubmittedTeam(existingParticipant)
    : false;
  const isSnakeDraft = tournament.format === 'snake_draft';
  const isPokemonAuction = tournament.format === 'pokemon_auction';
  const isDraftComplete = tournament.draft?.status === 'completed';
  const auctionRosterComplete =
    isPokemonAuction &&
    tournament.pokemonAuction?.status === 'completed' &&
    (tournament.pokemonAuction.rosters[session?.userId ?? '']?.length ?? 0) ===
      tournament.pokemonAuction.rosterSize;
  const hasTournamentEntryReady = isPokemonAuction
    ? auctionRosterComplete
    : hasSubmittedTeam;
  const registrationsOpen =
    tournament.status === 'inscricoes_abertas' &&
    (isSnakeDraft
      ? tournament.draft?.status === 'not_started'
      : isPokemonAuction
      ? tournament.pokemonAuction?.status === 'not_started'
      : true);

  const effectiveSelectedTeamId = selectedTeamId || userTeams[0]?.id || '';
  const selectedTeam =
    userTeams.find((t) => t.id === effectiveSelectedTeamId) ?? userTeams[0] ?? null;

  const teamValidationIssues = selectedTeam
    ? validateTeamAgainstRegulation(selectedTeam, tournament.regulationSnapshot)
    : [];

  const blockingErrors = teamValidationIssues.filter((i) => i.severity === 'error');
  const hasAtLeastOnePokemon = selectedTeam
    ? selectedTeam.members.some((m) => m !== null)
    : false;
  const isSelectedTeamEligible = Boolean(
    selectedTeam && hasAtLeastOnePokemon && blockingErrors.length === 0
  );

  const existingImportedReg = userRegulations.find((r) => r.sourceTournamentId === tournament.id) ??
    userRegulations.find((r) => r.id === tournament.regulationSnapshot.id);

  const ensureRegulationInAccount = () => {
    const imported = ensureTournamentRegulation(tournament.id, tournament.regulationSnapshot);
    setActiveRegulationId(imported.id);
    return imported;
  };

  const handleImportRegulation = () => {
    ensureRegulationInAccount();
    setImportedRegNotice(true);
  };

  const handleJoinTournament = (withSelectedTeam: boolean) => {
    setSubmitError('');

    if (withSelectedTeam) {
      if (!selectedTeam) {
        setSubmitError('Selecione uma equipe válida antes de confirmar.');
        return;
      }
      const res = joinTournament(tournament.inviteCode, selectedTeam);
      if (!res.ok) {
        setSubmitError(res.error ?? 'Não foi possível concluir a inscrição.');
        return;
      }
      navigate(`/campeonatos/${tournament.id}`);
      return;
    }

    // Entrada direta no campeonato sem exigir equipe pronta:
    // também importa automaticamente a regulação do campeonato para facilitar a criação do time depois
    ensureRegulationInAccount();
    const res = joinTournament(tournament.inviteCode, null);
    if (!res.ok) {
      setSubmitError(res.error ?? 'Não foi possível entrar no campeonato.');
      return;
    }
    navigate(`/campeonatos/${tournament.id}`);
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto px-4 sm:px-6">
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        to="/campeonatos"
        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#8793A1] hover:text-[#F0F2F5]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar para Campeonatos</span>
      </Link>

      {/* Cartão Principal do Convite */}
      <div className="relative rounded-sm bg-[#11151B] border border-[#28313C] p-6 space-y-5 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] gls-rainbow-line opacity-80" />
        <GlsCornerTicks />
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#28313C] pb-4">
          <div className="flex items-start gap-3.5">
            {tournament.logoUrl ? (
              <img
                src={tournament.logoUrl}
                alt={tournament.name}
                className="w-16 h-16 rounded-sm object-cover bg-[#080A0E] border border-[#28313C] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/30 flex items-center justify-center shrink-0">
                <Trophy className="w-7 h-7 text-[#38C8E8]" />
              </div>
            )}

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#38C8E8]">
                <Trophy className="w-3.5 h-3.5" />
                Convite Oficial de Campeonato
              </span>
              <h2 className="font-display text-2xl font-bold text-[#F0F2F5]">{tournament.name}</h2>
              <p className="text-xs text-[#8793A1]">
                Organizado por <strong className="text-[#F0F2F5]">{tournament.organizerUsername}</strong> • Código:{' '}
                <span className="font-mono text-[#38C8E8]">{tournament.inviteCode}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#F0F2F5]">
              {tournament.seriesFormat}
            </span>
            <span className="px-2.5 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-amber-300">
              Suíço + Top {tournament.topCutSize}
            </span>
            <span className="px-2.5 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#38C8E8]">
              {isSnakeDraft
                ? 'Draft Snake simultâneo'
                : isPokemonAuction
                ? 'Leilão Pokémon'
                : 'Tradicional'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] font-semibold text-[#38C8E8] tabular-nums">
              <Users className="w-3.5 h-3.5" />
              {tournament.participants.length}/{tournament.maxParticipants ?? 64} vagas
            </span>
          </div>
        </div>

        {tournament.description && (
          <p className="text-xs text-[#8793A1] leading-relaxed">{tournament.description}</p>
        )}

        {/* Regulação do Campeonato + Importação em 1 Clique */}
        <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F0F2F5]">
                <ShieldCheck className="w-4 h-4 text-[#38C8E8]" />
                <span>Regulação do Campeonato: {tournament.regulationSnapshot.name}</span>
              </div>
              <p className="text-xs text-[#8793A1]">
                {getVersionLabel(tournament.regulationSnapshot.versionGroup)} •{' '}
                <strong className="uppercase text-[#F0F2F5]">
                  {tournament.regulationSnapshot.battleFormat}
                </strong>{' '}
                • {getRuleTypeLabel(tournament.regulationSnapshot.ruleType)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleImportRegulation}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#1A2029] hover:bg-[#38C8E8] hover:text-[#080A0E] border border-[#28313C] hover:border-[#38C8E8] text-xs font-mono font-bold text-[#F0F2F5] transition-colors shrink-0"
            >
              {importedRegNotice || existingImportedReg ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Regulação na Conta</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Importar Regulação (1 clique)</span>
                </>
              )}
            </button>
          </div>

          {importedRegNotice && (
            <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800/60 rounded-sm px-3 py-2 flex items-center justify-between gap-2">
              <span>Regulação importada e ativada na sua conta!</span>
              <Link
                to={`/team-builder?tournamentId=${tournament.id}`}
                className="underline font-semibold text-emerald-200 shrink-0"
              >
                Abrir Montador de Equipes
              </Link>
            </div>
          )}
        </div>

        {/* Estado de Inscrição */}
        {alreadyJoined ? (
          <div className="rounded-sm bg-emerald-950/30 border border-emerald-700/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="font-bold text-[#F0F2F5]">Você já está inscrito neste campeonato!</p>
                  <p className="text-emerald-200/80">
                    {hasTournamentEntryReady
                      ? isPokemonAuction
                        ? 'Elenco de leilão completo: 10 Pokémon.'
                        : `Equipe inscrita: ${existingParticipant?.teamName || 'Confirmada'}`
                      : isPokemonAuction
                      ? 'Sua vaga está garantida. Participe do leilão para conquistar seu elenco de 10 Pokémon.'
                      : isSnakeDraft && !isDraftComplete
                      ? 'Sua vaga está garantida. Aguarde o draft para montar sua equipe com os Pokémon escolhidos.'
                      : 'Sua vaga está garantida. Falta apenas montar e enviar sua equipe antes do início das rodadas.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!hasTournamentEntryReady &&
                  registrationsOpen &&
                  !isPokemonAuction &&
                  (!isSnakeDraft || isDraftComplete) && (
                  <Link
                    to={`/team-builder?tournamentId=${tournament.id}`}
                    onClick={() => ensureRegulationInAccount()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-bold text-[#080A0E]"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Montar Equipe</span>
                  </Link>
                )}
                <Link
                  to={`/campeonatos/${tournament.id}`}
                  className="px-4 py-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white text-center"
                >
                  Ir para o Painel
                </Link>
              </div>
            </div>
          </div>
        ) : !registrationsOpen ? (
          <div className="rounded-sm bg-amber-950/40 border border-amber-700/60 p-4 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>
              {isSnakeDraft && tournament.draft?.status === 'in_progress'
                ? 'O Draft Snake já começou e as inscrições foram encerradas.'
                : isPokemonAuction && tournament.pokemonAuction?.status === 'in_progress'
                ? 'O leilão já começou; acompanhe os lotes no painel do campeonato.'
                : 'As inscrições para este torneio já foram encerradas, mas você pode acompanhar os resultados.'}
            </span>
            <Link
              to={`/campeonatos/${tournament.id}`}
              className="px-3.5 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] shrink-0"
            >
              Acompanhar Torneio
            </Link>
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {submitError && (
              <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
                {submitError}
              </div>
            )}

            {/* Entrada Imediata (Sem Exigir Equipe Pronta) */}
            <div className="rounded-sm bg-[#38C8E8]/5 border border-[#38C8E8]/35 p-4 space-y-3">
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold text-[#F0F2F5]">
                  1. Garanta sua vaga {isSnakeDraft ? 'no draft' : isPokemonAuction ? 'no leilão' : 'no campeonato'} agora
                </h3>
                <p className="text-xs text-[#8793A1]">
                  {isSnakeDraft
                    ? 'Você não precisa ter uma equipe pronta para entrar. Quando o organizador iniciar, todos farão picks simultâneos; depois você montará uma equipe com seus seis Pokémon.'
                    : isPokemonAuction
                    ? 'Você não precisa ter equipe pronta. Cada participante indicará Pokémon por vez e poderá disputar os lotes com seu saldo; o elenco terá 10 Pokémon.'
                    : 'Você não precisa ter uma equipe pronta para entrar. Ao confirmar sua entrada, sua vaga é reservada e a regulação do torneio já fica disponível na sua conta para você montar seu time com calma.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleJoinTournament(false)}
                className="w-full py-3 px-5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {isSnakeDraft
                    ? 'Entrar no campeonato e participar do Draft Snake'
                    : isPokemonAuction
                    ? 'Entrar no campeonato e participar do leilão'
                    : 'Entrar no Campeonato (Enviar Equipe Depois)'}
                </span>
              </button>
            </div>

            {/* Opção Secundária: Já tenho equipe pronta e quero enviar agora */}
            {!isSnakeDraft && !isPokemonAuction && userTeams.length > 0 && (
              <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#F0F2F5]">
                      Já possui uma equipe compatível? (Opcional)
                    </h4>
                    <p className="text-[11px] text-[#8793A1]">
                      Se preferir, você já pode entrar anexando uma equipe existente agora mesmo.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAttachTeamNow((prev) => !prev);
                      setSubmitError('');
                    }}
                    className="px-3 py-1.5 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] shrink-0"
                  >
                    {attachTeamNow ? 'Ocultar' : 'Selecionar Equipe Agora'}
                  </button>
                </div>

                {attachTeamNow && (
                  <div className="space-y-3 pt-2 border-t border-[#28313C]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#F0F2F5]">Equipe:</span>
                      <Link
                        to={`/team-builder?tournamentId=${tournament.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#38C8E8] hover:text-[#5CD4EE]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Abrir Montador de Equipes</span>
                      </Link>
                    </div>

                    <select
                      value={selectedTeam?.id ?? ''}
                      onChange={(e) => {
                        setSelectedTeamId(e.target.value);
                        setSubmitError('');
                      }}
                      className="w-full px-3.5 py-2.5 rounded-sm bg-[#11151B] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                    >
                      {userTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.members.filter(Boolean).length}/6 Pokémon)
                        </option>
                      ))}
                    </select>

                    {selectedTeam && (
                      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-3.5 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F0F2F5]">
                            Prévia Pública da Equipe:
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#8793A1]">
                            <EyeOff className="w-3.5 h-3.5 text-[#38C8E8]" />
                            Builds ocultas
                          </span>
                        </div>

                        <TeamPreviewStrip teamPreview={buildTeamPreview(selectedTeam)} />

                        {!hasAtLeastOnePokemon ? (
                          <div className="p-2.5 rounded-sm bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200">
                            Esta equipe está vazia. Adicione pelo menos 1 Pokémon no Montador de Equipes ou entre no campeonato sem equipe e envie depois.
                          </div>
                        ) : blockingErrors.length > 0 ? (
                          <div className="p-2.5 rounded-sm bg-rose-950/60 border border-rose-800 text-xs text-rose-200 space-y-1">
                            <p className="font-bold">
                              Equipe incompatível com "{tournament.regulationSnapshot.name}":
                            </p>
                            <ul className="list-disc list-inside space-y-0.5">
                              {blockingErrors.map((err, i) => (
                                <li key={i}>{err.message}</li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-sm bg-emerald-950/30 border border-emerald-800/60 text-xs text-emerald-300 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Equipe 100% compatível com a regulação do campeonato!</span>
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleJoinTournament(true)}
                      disabled={!isSelectedTeamEligible}
                      className="w-full py-2.5 px-4 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white transition-colors"
                    >
                      Entrar Já Enviando Esta Equipe
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </div>
  );
};
