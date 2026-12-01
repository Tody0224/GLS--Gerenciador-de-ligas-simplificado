import React, { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTournamentsStore } from '../../store/useTournamentsStore';
import { SeriesFormat, TopCutSize } from '../../domain/models/tournament';
import {
  suggestSwissRounds,
  suggestTopCutSize,
} from '../../domain/calculators/swissEngine';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import { compressTournamentLogoFile } from '../../services/storage/logoImageHelper';
import { TeamPreviewStrip } from './components/TeamPreviewStrip';
import { SwissStandingsAndRounds } from './components/SwissStandingsAndRounds';
import { TopCutBracketView } from './components/TopCutBracketView';

type DetailTab = 'swiss' | 'top_cut' | 'participants';

export const TournamentDetailPage: React.FC = () => {
  const { tournamentId = '' } = useParams<{ tournamentId: string }>();
  const session = useAuthStore((s) => s.session);
  const {
    tournaments,
    updateTournamentConfig,
    leaveTournament,
    startSwissPhase,
    submitSwissMatchResult,
    advanceSwissOrStartTopCut,
    submitTopCutMatchResult,
  } = useTournamentsStore();

  const tournament = tournaments.find((t) => t.id === tournamentId);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<DetailTab>(() => {
    if (!tournament) return 'participants';
    if (tournament.status === 'inscricoes_abertas') return 'participants';
    if (tournament.status === 'top_cut' || tournament.status === 'finalizado') return 'top_cut';
    return 'swiss';
  });
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [startError, setStartError] = useState('');

  if (!tournament) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Campeonato não encontrado</h2>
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

  const isOrganizer = tournament.organizerUserId === session?.userId;
  const isParticipant = tournament.participants.some((p) => p.userId === session?.userId);
  const maxSlots = tournament.maxParticipants ?? 64;
  const inviteUrl = `${window.location.origin}${window.location.pathname}#/campeonatos/convite/${tournament.inviteCode}`;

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

  const handleStartTournament = () => {
    setStartError('');
    const res = startSwissPhase(tournament.id);
    if (!res.ok) {
      setStartError(res.error ?? 'Não foi possível iniciar o campeonato.');
      return;
    }
    setActiveTab('swiss');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/campeonatos"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Todos os Campeonatos</span>
        </Link>

        {tournament.status === 'inscricoes_abertas' &&
          !isParticipant &&
          tournament.participants.length < maxSlots && (
            <Link
              to={`/campeonatos/convite/${tournament.inviteCode}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
            >
              <UserPlus className="w-4 h-4" />
              <span>Inscrever Minha Equipe</span>
            </Link>
          )}
      </div>

      {/* Cabeçalho do Torneio com Logo */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="shrink-0">
              {isOrganizer && tournament.status === 'inscricoes_abertas' && (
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
                    tournament.status === 'inscricoes_abertas' &&
                    logoInputRef.current?.click()
                  }
                  title={
                    isOrganizer && tournament.status === 'inscricoes_abertas'
                      ? 'Clique para alterar o logo do campeonato'
                      : tournament.name
                  }
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-950 border border-slate-700 overflow-hidden ${
                    isOrganizer && tournament.status === 'inscricoes_abertas'
                      ? 'cursor-pointer hover:border-indigo-500'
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
                  disabled={!isOrganizer || tournament.status !== 'inscricoes_abertas'}
                  onClick={() => logoInputRef.current?.click()}
                  title={
                    isOrganizer && tournament.status === 'inscricoes_abertas'
                      ? 'Adicionar logo do campeonato'
                      : 'Logo do campeonato'
                  }
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-indigo-600/15 border border-dashed border-indigo-500/40 flex flex-col items-center justify-center gap-1 text-indigo-300 disabled:cursor-default hover:border-indigo-400"
                >
                  {isOrganizer && tournament.status === 'inscricoes_abertas' ? (
                    <>
                      <ImagePlus className="w-5 h-5" />
                      <span className="text-[10px] font-semibold">Logo</span>
                    </>
                  ) : (
                    <Trophy className="w-7 h-7 text-indigo-400" />
                  )}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-400">
                  <Trophy className="w-4 h-4" />
                  Painel do Campeonato
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-xs text-slate-400">
                  Organizador: <strong className="text-slate-200">{tournament.organizerUsername}</strong>
                </span>
              </div>

              <h2 className="text-2xl font-bold text-white">{tournament.name}</h2>
              {tournament.description && (
                <p className="text-xs text-slate-400 max-w-3xl">{tournament.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 font-semibold text-slate-200">
              {tournament.seriesFormat}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 font-semibold text-indigo-300">
              Suíço ({tournament.totalSwissRounds}R) + Top {tournament.topCutSize}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 font-semibold text-emerald-300">
              <Users className="w-3.5 h-3.5" />
              {tournament.participants.length}/{maxSlots} inscritos
            </span>
          </div>
        </div>

        {/* Faixa da Regulação Congelada */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>
            Regulação: <strong className="text-white">{tournament.regulationSnapshot.name}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>{getVersionLabel(tournament.regulationSnapshot.versionGroup)}</span>
          <span className="text-slate-600">•</span>
          <span className="uppercase font-semibold text-indigo-300">
            {tournament.regulationSnapshot.battleFormat}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">
            {getRuleTypeLabel(tournament.regulationSnapshot.ruleType)}
          </span>
        </div>
      </div>

      {/* Navegação por Abas Internas do Campeonato */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('swiss')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'swiss'
              ? 'bg-indigo-600 text-white shadow'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>Classificação & Rodadas (Suíço)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('top_cut')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'top_cut'
              ? 'bg-indigo-600 text-white shadow'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <GitBranch className="w-4 h-4" />
          <span>Chaveamento (Top {tournament.topCutSize})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('participants')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'participants'
              ? 'bg-indigo-600 text-white shadow'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            Inscritos & Convite ({tournament.participants.length}/{maxSlots})
          </span>
        </button>
      </div>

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
        />
      )}

      {activeTab === 'participants' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Link de Convite do Campeonato</h3>
                <p className="text-xs text-slate-400">
                  Compartilhe este link ou código para que os treinadores validem e inscrevam suas equipes ({tournament.participants.length}/{maxSlots} vagas preenchidas).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <code className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-indigo-300 font-mono max-w-full truncate">
                  {inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shrink-0"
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

            {isOrganizer && tournament.status === 'inscricoes_abertas' && (
              <div className="pt-4 border-t border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Quantidade de Vagas
                    </label>
                    <input
                      type="number"
                      min={Math.max(2, tournament.participants.length)}
                      max={128}
                      value={maxSlots}
                      onChange={(e) => handleMaxParticipantsUpdate(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Rodadas da Fase Suíça
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={tournament.totalSwissRounds}
                      onChange={(e) =>
                        updateTournamentConfig(tournament.id, {
                          totalSwissRounds: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Chaveamento Final
                    </label>
                    <select
                      value={tournament.topCutSize}
                      onChange={(e) =>
                        updateTournamentConfig(tournament.id, {
                          topCutSize: Number(e.target.value) as TopCutSize,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                    >
                      <option value={2}>Top 2 (Final Direta)</option>
                      <option value={4}>Top 4 (Semifinal + Final)</option>
                      <option value={8}>Top 8 (Quartas + Semifinal + Final)</option>
                      <option value={16}>Top 16 (Oitavas + Quartas + Semi + Final)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Formato das Partidas
                    </label>
                    <select
                      value={tournament.seriesFormat}
                      onChange={(e) =>
                        updateTournamentConfig(tournament.id, {
                          seriesFormat: e.target.value as SeriesFormat,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                    >
                      <option value="MD1">MD1 (Jogo Único)</option>
                      <option value="MD3">MD3 (Melhor de 3)</option>
                    </select>
                  </div>
                </div>

                {startError && (
                  <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs text-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{startError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    Ao iniciar com <strong>{tournament.participants.length} inscritos</strong>, o chaveamento final será ajustado automaticamente caso haja menos jogadores que o previsto.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartTournament}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow-lg shadow-emerald-600/20"
                  >
                    <Play className="w-4 h-4" />
                    <span>Encerrar Inscrições e Iniciar Fase Suíça</span>
                  </button>
                </div>
              </div>
            )}

            {isParticipant && tournament.status === 'inscricoes_abertas' && (
              <div className="pt-3 border-t border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => leaveTournament(tournament.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-xs font-medium text-rose-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cancelar Minha Inscrição</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white">
                Treinadores Inscritos ({tournament.participants.length}/{maxSlots})
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                <span>Apenas os 6 Pokémon inscritos são exibidos (golpes, itens e EVs ocultos)</span>
              </span>
            </div>

            {tournament.participants.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-800 rounded-xl text-xs text-slate-400">
                Nenhum treinador inscrito ainda. Compartilhe o link de convite acima!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tournament.participants.map((participant, idx) => (
                  <div
                    key={participant.userId}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-bold text-white">
                          {participant.username}
                        </span>
                        {participant.userId === session?.userId && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-700/60">
                            Você
                          </span>
                        )}
                      </div>
                    </div>

                    <TeamPreviewStrip teamPreview={participant.teamPreview} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
