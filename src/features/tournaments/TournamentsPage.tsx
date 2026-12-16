import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trophy,
  Plus,
  Link2,
  Users,
  ShieldCheck,
  Copy,
  Check,
  ArrowRight,
  Trash2,
  Clock,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import {
  extractInviteCode,
  useTournamentsStore,
} from '../../store/useTournamentsStore';
import {
  hasParticipantSubmittedTeam,
  Tournament,
} from '../../domain/models/tournament';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import {
  CreateTournamentFormValues,
  CreateTournamentModal,
} from './components/CreateTournamentModal';
import { GlsCornerTicks, GlsGlyphTournaments, GlsSectionHeader } from '../../components/gls';

function getStatusBadge(status: Tournament['status']) {
  switch (status) {
    case 'inscricoes_abertas':
      return {
        label: 'Inscrições Abertas',
        className: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60',
      };
    case 'suico_em_andamento':
      return {
        label: 'Fase Suíça em Andamento',
        className: 'bg-[#38C8E8]/10 text-[#38C8E8] border-[#38C8E8]/40',
      };
    case 'top_cut':
      return {
        label: 'Eliminatórias Finais',
        className: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
      };
    case 'finalizado':
      return {
        label: 'Finalizado',
        className: 'bg-[#1A2029] text-[#8793A1] border-[#28313C]',
      };
  }
}

export const TournamentsPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const { regulations, activeRegulationId } = useRegulationsStore();
  const { tournaments, createTournament, joinTournament, deleteTournament } = useTournamentsStore();
  const navigate = useNavigate();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const organizedTournaments = useMemo(
    () => tournaments.filter((t) => t.organizerUserId === session?.userId),
    [tournaments, session?.userId]
  );

  const participatingTournaments = useMemo(
    () =>
      tournaments.filter(
        (t) =>
          t.organizerUserId !== session?.userId &&
          t.participants.some((p) => p.userId === session?.userId)
      ),
    [tournaments, session?.userId]
  );

  const handleCreateTournament = (values: CreateTournamentFormValues) => {
    const created = createTournament(values);
    if (created && created.id) {
      navigate(`/campeonatos/${created.id}`);
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    const code = extractInviteCode(inviteInput);
    if (!code) {
      setInviteError('Cole um link de convite ou digite o código do campeonato.');
      return;
    }
    navigate(`/campeonatos/convite/${encodeURIComponent(code)}`);
  };

  const handleCopyInviteLink = async (tournament: Tournament) => {
    const code = tournament.inviteCode || '';
    const inviteUrl = code
      ? `${window.location.origin}${window.location.pathname}#/campeonatos/convite/${code}`
      : `${window.location.origin}${window.location.pathname}#/campeonatos/${tournament.id}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedId(tournament.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      window.prompt('Copie o link de convite:', inviteUrl);
    }
  };

  const renderTournamentCard = (tournament: Tournament, isOwner: boolean) => {
    const statusInfo =
      tournament.format === 'pokemon_auction' &&
      tournament.pokemonAuction?.status === 'in_progress'
        ? {
            label: 'Leilão em andamento',
            className: 'bg-amber-950/80 text-amber-300 border-amber-700/60',
          }
        : tournament.format === 'pokemon_auction' &&
          tournament.pokemonAuction?.status === 'completed' &&
          tournament.status === 'inscricoes_abertas'
        ? {
            label: 'Elencos prontos',
            className: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60',
          }
        : tournament.format === 'snake_draft' && tournament.draft?.status === 'in_progress'
        ? {
            label: 'Draft em andamento',
            className: 'bg-[#38C8E8]/10 text-[#38C8E8] border-[#38C8E8]/40',
          }
        : tournament.format === 'snake_draft' &&
          tournament.draft?.status === 'completed' &&
          tournament.status === 'inscricoes_abertas'
        ? {
            label: 'Montagem de equipes',
            className: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
          }
        : getStatusBadge(tournament.status);
    const registrationsOpen =
      tournament.status === 'inscricoes_abertas' &&
      (tournament.format === 'snake_draft'
        ? tournament.draft?.status === 'not_started'
        : tournament.format === 'pokemon_auction'
        ? tournament.pokemonAuction?.status === 'not_started'
        : true);
    const myEntry = tournament.participants.find((p) => p.userId === session?.userId);
    const isAlreadyRegistered = Boolean(myEntry);
    const isTeamPending =
      myEntry &&
      tournament.status === 'inscricoes_abertas' &&
      (tournament.format === 'pokemon_auction'
        ? tournament.pokemonAuction?.status !== 'completed' ||
          (tournament.pokemonAuction.rosters[myEntry.userId]?.length ?? 0) !==
            tournament.pokemonAuction.rosterSize
        : !hasParticipantSubmittedTeam(myEntry));
    const maxSlots = tournament.maxParticipants ?? 64;

    return (
      <div
        key={tournament.id}
        className="relative w-full md:w-[calc(50%-0.5rem)] max-w-xl rounded-sm bg-[#11151B] border border-[#28313C] hover:border-[#38C8E8]/50 p-5 flex flex-col justify-between gap-4 transition-colors"
      >
        <GlsCornerTicks />
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {tournament.logoUrl ? (
                <img
                  src={tournament.logoUrl}
                  alt={tournament.name}
                  className="w-12 h-12 rounded-sm object-cover bg-[#080A0E] border border-[#28313C] shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/30 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5 text-[#38C8E8]" />
                </div>
              )}

              <div className="space-y-0.5 min-w-0">
                <h3 className="font-display text-base font-bold text-[#F0F2F5] truncate">{tournament.name}</h3>
                <p className="text-[11px] text-[#8793A1]">
                  Organizador: <strong className="text-[#F0F2F5]">{tournament.organizerUsername}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-sm border ${statusInfo.className}`}
              >
                {statusInfo.label}
              </span>
              {isTeamPending && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-sm bg-amber-950/60 text-amber-300 border border-amber-700/60">
                  <Clock className="w-2.5 h-2.5" />
                  {tournament.format === 'pokemon_auction' &&
                  tournament.pokemonAuction?.status !== 'completed'
                    ? 'Aguardando leilão'
                    : tournament.format === 'snake_draft' &&
                  tournament.draft?.status !== 'completed'
                    ? 'Aguardando draft'
                    : 'Equipe pendente'}
                </span>
              )}
            </div>
          </div>

          {tournament.description && (
            <p className="text-xs text-[#8793A1] line-clamp-2">{tournament.description}</p>
          )}

          {/* Regulação & Formato */}
          <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 text-[#38C8E8] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tournament.regulationSnapshot.name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#8793A1]">
              <span>{getVersionLabel(tournament.regulationSnapshot.versionGroup)}</span>
              <span className="text-[#28313C]">/</span>
              <span className="uppercase font-semibold text-[#F0F2F5]">
                {tournament.regulationSnapshot.battleFormat}
              </span>
              <span className="text-[#28313C]">/</span>
              <span className="font-semibold text-[#F0F2F5]">{tournament.seriesFormat}</span>
              <span className="text-[#28313C]">/</span>
              <span className="font-semibold text-[#38C8E8]">
                {tournament.format === 'snake_draft'
                  ? 'Draft Snake'
                  : tournament.format === 'pokemon_auction'
                  ? 'Leilão'
                  : 'Tradicional'}
              </span>
              <span className="text-[#28313C]">/</span>
              <span className="font-semibold text-amber-300">
                {tournament.topCutSize === 2 ? 'Top 2' : `Top ${tournament.topCutSize}`}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#28313C] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-[#F0F2F5] font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Users className="w-3.5 h-3.5 text-[#38C8E8]" />
              {tournament.participants.length}/{maxSlots} vagas
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-[#38C8E8]">
              {tournament.inviteCode}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCopyInviteLink(tournament)}
              title="Copiar link de convite"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-medium text-[#F0F2F5] transition-colors"
            >
              {copiedId === tournament.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#8793A1]" />
                  <span>Convite</span>
                </>
              )}
            </button>

            {isOwner &&
              !isAlreadyRegistered &&
              registrationsOpen &&
              tournament.participants.length < maxSlots && (
                <button
                  type="button"
                  onClick={() => {
                    joinTournament(tournament.inviteCode, null);
                    navigate(`/campeonatos/${tournament.id}`);
                  }}
                  className="px-2.5 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 text-xs font-semibold text-emerald-200 transition-colors"
                >
                  Participar
                </button>
              )}

            <Link
              to={`/campeonatos/${tournament.id}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-bold text-[#080A0E] transition-colors"
            >
              <span>Abrir</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            {isOwner && (
              confirmDeleteId === tournament.id ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      deleteTournament(tournament.id);
                    }}
                    className="px-2 py-1 rounded-sm bg-rose-600 hover:bg-rose-500 text-[11px] font-bold text-white transition-colors"
                  >
                    Excluir
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2 py-1 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-[11px] font-medium text-[#8793A1] transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(tournament.id)}
                  title="Excluir campeonato"
                  className="p-1.5 rounded-sm text-[#8793A1] hover:text-rose-400 hover:bg-[#1A2029] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 shrink-0">
        <GlsSectionHeader
          code="GLS / 004"
          title="Campeonatos"
          glyph={<GlsGlyphTournaments className="w-4 h-4" />}
          subtitle={
            <>
              Crie torneios com <strong className="text-[#F0F2F5]">fase suíça e eliminatórias finais</strong>, vinculados a uma regulação, e convide treinadores por link.
            </>
          }
          rightSlot={
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Campeonato</span>
            </button>
          }
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto tournament-page-scroll space-y-5">
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4 sm:p-5">
        <form
          onSubmit={handleJoinByCode}
          className="flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#F0F2F5] shrink-0">
            <Link2 className="w-4 h-4 text-[#38C8E8]" />
            <span>Entrar com Convite:</span>
          </div>

          <input
            type="text"
            value={inviteInput}
            onChange={(e) => {
              setInviteInput(e.target.value);
              setInviteError('');
            }}
            placeholder="Cole o link (/campeonatos/convite/...) ou digite o código (ex.: PK-7A9X2B)"
            className="flex-1 px-3.5 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
          />

          <button
            type="submit"
            className="px-4 py-2 rounded-sm bg-[#1A2029] hover:bg-[#38C8E8] hover:text-[#080A0E] border border-[#28313C] hover:border-[#38C8E8] text-xs font-mono font-bold uppercase tracking-wider text-[#F0F2F5] transition-colors shrink-0"
          >
            Acessar Convite
          </button>
        </form>
        {inviteError && <p className="mt-2 text-xs text-rose-400">{inviteError}</p>}
      </div>

      <section className="space-y-3">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#8793A1]">
          Meus Campeonatos — Organizador ({organizedTournaments.length})
        </h3>

        {organizedTournaments.length === 0 ? (
          <div className="rounded-sm border border-dashed border-[#28313C] bg-[#11151B]/60 p-10 text-center space-y-3">
            <Trophy className="w-9 h-9 text-[#38C8E8] mx-auto" />
            <div className="space-y-1">
              <h4 className="font-display text-base font-semibold text-[#F0F2F5]">
                Você ainda não organizou nenhum campeonato
              </h4>
              <p className="text-xs text-[#8793A1] max-w-md mx-auto">
                Crie um torneio escolhendo o logo, a quantidade de participantes, a regulação competitiva e compartilhe o link de convite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeiro Campeonato</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-4">
            {organizedTournaments.map((t) => renderTournamentCard(t, true))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#8793A1]">
          Campeonatos que Participo ({participatingTournaments.length})
        </h3>

        {participatingTournaments.length === 0 ? (
          <div className="rounded-sm border border-[#28313C] bg-[#11151B]/50 p-6 text-center text-xs text-[#8793A1]">
            Nenhum campeonato externo inscrito no momento. Cole um link ou código de convite acima para participar.
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-4">
            {participatingTournaments.map((t) => renderTournamentCard(t, false))}
          </div>
        )}
      </section>

      </div>

      <CreateTournamentModal
        isOpen={isCreateOpen}
        regulations={userRegulations}
        defaultRegulationId={activeRegulationId}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateTournament}
      />
    </div>
  );
};
