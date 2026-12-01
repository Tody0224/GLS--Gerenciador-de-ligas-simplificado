import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTeamsStore } from '../../store/useTeamsStore';
import {
  extractInviteCode,
  useTournamentsStore,
} from '../../store/useTournamentsStore';
import { validateTeamAgainstRegulation } from '../../domain/validators/teamValidator';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { buildTeamPreview } from '../../domain/calculators/teamPreview';
import { TeamPreviewStrip } from './components/TeamPreviewStrip';

export const TournamentInvitePage: React.FC = () => {
  const { inviteCode = '' } = useParams<{ inviteCode: string }>();
  const navigate = useNavigate();

  const session = useAuthStore((s) => s.session);
  const { regulations, addRegulation, setActiveRegulationId } = useRegulationsStore();
  const { teams } = useTeamsStore();
  const { tournaments, joinTournamentWithTeam } = useTournamentsStore();

  const normalizedCode = extractInviteCode(inviteCode);
  const tournament = useMemo(
    () => tournaments.find((t) => t.inviteCode.toUpperCase() === normalizedCode),
    [tournaments, normalizedCode]
  );

  const userTeams = useMemo(
    () => teams.filter((t) => !t.ownerUserId || t.ownerUserId === session?.userId),
    [teams, session?.userId]
  );

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const [selectedTeamId, setSelectedTeamId] = useState<string>(userTeams[0]?.id ?? '');
  const [importedRegNotice, setImportedRegNotice] = useState(false);
  const [submitError, setSubmitError] = useState('');

  if (!tournament) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Convite não encontrado</h2>
        <p className="text-xs text-slate-400">
          O código <strong className="font-mono text-slate-200">{normalizedCode || inviteCode}</strong> não corresponde a nenhum campeonato disponível neste navegador.
        </p>
        <Link
          to="/campeonatos"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Campeonatos</span>
        </Link>
      </div>
    );
  }

  const alreadyJoined = tournament.participants.some((p) => p.userId === session?.userId);
  const selectedTeam =
    userTeams.find((t) => t.id === selectedTeamId) ?? userTeams[0] ?? null;

  const teamValidationIssues = selectedTeam
    ? validateTeamAgainstRegulation(selectedTeam, tournament.regulationSnapshot)
    : [];

  const blockingErrors = teamValidationIssues.filter((i) => i.severity === 'error');
  const hasAtLeastOnePokemon = selectedTeam
    ? selectedTeam.members.some((m) => m !== null)
    : false;
  const isTeamEligible = Boolean(selectedTeam && hasAtLeastOnePokemon && blockingErrors.length === 0);

  const existingImportedReg = userRegulations.find(
    (r) =>
      r.name === tournament.regulationSnapshot.name &&
      r.versionGroup === tournament.regulationSnapshot.versionGroup &&
      r.battleFormat === tournament.regulationSnapshot.battleFormat
  );

  const handleImportRegulation = () => {
    if (existingImportedReg) {
      setActiveRegulationId(existingImportedReg.id);
      setImportedRegNotice(true);
      return;
    }

    const snap = tournament.regulationSnapshot;
    const imported = addRegulation({
      name: snap.name,
      description: snap.description,
      generation: snap.generation,
      versionGroup: snap.versionGroup,
      battleFormat: snap.battleFormat,
      ruleType: snap.ruleType,
      allowedPokemonIds: [...snap.allowedPokemonIds],
      bannedPokemonIds: [...snap.bannedPokemonIds],
    });
    setActiveRegulationId(imported.id);
    setImportedRegNotice(true);
  };

  const handleConfirmRegistration = () => {
    setSubmitError('');
    if (!selectedTeam) {
      setSubmitError('Selecione uma equipe válida antes de confirmar.');
      return;
    }

    const res = joinTournamentWithTeam(tournament.inviteCode, selectedTeam);
    if (!res.ok) {
      setSubmitError(res.error ?? 'Não foi possível concluir a inscrição.');
      return;
    }

    navigate(`/campeonatos/${tournament.id}`);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        to="/campeonatos"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar para Campeonatos</span>
      </Link>

      {/* Cartão Principal do Convite */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3.5">
            {tournament.logoUrl ? (
              <img
                src={tournament.logoUrl}
                alt={tournament.name}
                className="w-16 h-16 rounded-2xl object-cover bg-slate-950 border border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                <Trophy className="w-7 h-7 text-indigo-400" />
              </div>
            )}

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                <Trophy className="w-3.5 h-3.5" />
                Convite Oficial de Campeonato
              </span>
              <h2 className="text-2xl font-bold text-white">{tournament.name}</h2>
              <p className="text-xs text-slate-400">
                Organizado por <strong className="text-slate-200">{tournament.organizerUsername}</strong> • Código:{' '}
                <span className="font-mono text-indigo-300">{tournament.inviteCode}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 font-semibold text-slate-200">
              {tournament.seriesFormat}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 font-semibold text-amber-300">
              Suíço + Top {tournament.topCutSize}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 font-semibold text-indigo-300">
              <Users className="w-3.5 h-3.5" />
              {tournament.participants.length}/{tournament.maxParticipants ?? 64} vagas
            </span>
          </div>
        </div>

        {tournament.description && (
          <p className="text-xs text-slate-300 leading-relaxed">{tournament.description}</p>
        )}

        {/* Regulação Exigida + Importação em 1 Clique */}
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
                <span>Regulação: {tournament.regulationSnapshot.name}</span>
              </div>
              <p className="text-xs text-slate-400">
                {getVersionLabel(tournament.regulationSnapshot.versionGroup)} •{' '}
                <strong className="uppercase text-slate-200">
                  {tournament.regulationSnapshot.battleFormat}
                </strong>{' '}
                • {getRuleTypeLabel(tournament.regulationSnapshot.ruleType)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleImportRegulation}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-semibold text-white transition-colors shrink-0"
            >
              {importedRegNotice || existingImportedReg ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Regulação Disponível na Conta</span>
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
            <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span>Regulação importada e ativada! Você já pode montar uma equipe compatível no Team Builder.</span>
              <Link
                to="/team-builder"
                className="underline font-semibold text-emerald-200 shrink-0"
              >
                Abrir Team Builder
              </Link>
            </div>
          )}
        </div>

        {/* Estado de Inscrição */}
        {alreadyJoined ? (
          <div className="rounded-xl bg-emerald-950/30 border border-emerald-700/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Você já está inscrito neste campeonato!</span>
            </div>
            <Link
              to={`/campeonatos/${tournament.id}`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white text-center"
            >
              Ir para o Painel do Campeonato
            </Link>
          </div>
        ) : tournament.status !== 'inscricoes_abertas' ? (
          <div className="rounded-xl bg-amber-950/40 border border-amber-700/60 p-4 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>As inscrições para este torneio já foram encerradas, mas você pode acompanhar os resultados.</span>
            <Link
              to={`/campeonatos/${tournament.id}`}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white shrink-0"
            >
              Acompanhar Torneio
            </Link>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Escolha sua Equipe Competitiva</h3>
              <Link
                to="/team-builder"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar / Editar Equipes</span>
              </Link>
            </div>

            {userTeams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center space-y-3">
                <p className="text-xs text-slate-400">
                  Você ainda não possui equipes criadas no Team Builder. Importe a regulação acima e monte seu time de até 6 Pokémon.
                </p>
                <Link
                  to="/team-builder"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  <span>Ir para o Team Builder</span>
                </Link>
              </div>
            ) : (
              <>
                <select
                  value={selectedTeam?.id ?? ''}
                  onChange={(e) => {
                    setSelectedTeamId(e.target.value);
                    setSubmitError('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  {userTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.members.filter(Boolean).length}/6 Pokémon)
                    </option>
                  ))}
                </select>

                {selectedTeam && (
                  <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-300">
                        Prévia Pública (Team Preview):
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                        Golpes, itens, habilidades e EVs/IVs ficam ocultos
                      </span>
                    </div>

                    <TeamPreviewStrip teamPreview={buildTeamPreview(selectedTeam)} />

                    {!hasAtLeastOnePokemon ? (
                      <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200">
                        Esta equipe está vazia. Adicione pelo menos 1 Pokémon no Team Builder antes de inscrevê-la.
                      </div>
                    ) : blockingErrors.length > 0 ? (
                      <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-200 space-y-1">
                        <p className="font-bold">
                          Equipe incompatível com a regulação "{tournament.regulationSnapshot.name}":
                        </p>
                        <ul className="list-disc list-inside space-y-0.5">
                          {blockingErrors.map((err, i) => (
                            <li key={i}>{err.message}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-800/60 text-xs text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Equipe validada e 100% compatível com a regulação do campeonato!</span>
                      </div>
                    )}
                  </div>
                )}

                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
                    {submitError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleConfirmRegistration}
                  disabled={!isTeamEligible}
                  className="w-full py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition-colors"
                >
                  Confirmar Inscrição no Campeonato
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
