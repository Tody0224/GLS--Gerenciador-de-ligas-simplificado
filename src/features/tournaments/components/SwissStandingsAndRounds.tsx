import React, { useEffect, useMemo, useState } from 'react';
import {
  Swords,
  CheckCircle2,
  Clock,
  ArrowRight,
  Trophy,
  AlertCircle,
  Sparkles,
  Eye,
} from 'lucide-react';
import { Tournament, TournamentMatch } from '../../../domain/models/tournament';
import { computeSwissStandings } from '../../../domain/calculators/swissEngine';
import { TeamPreviewStrip } from './TeamPreviewStrip';
import { MatchPokemonLineupSelector } from './MatchPokemonLineupSelector';
import { MatchRevealedAuctionLineups } from './MatchRevealedAuctionLineups';

interface SwissStandingsAndRoundsProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onSubmitMatchResult: (
    matchId: string,
    scoreA: number,
    scoreB: number
  ) => { ok: boolean; error?: string };
  onAdvanceRoundOrTopCut: () => { ok: boolean; error?: string };
  onGoToTopCutTab: () => void;
  onSubmitLineup: (
    matchId: string,
    selectedPokemonIds: number[],
    activePokemonIds: number[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onLaunchShowdownBattle?: (matchId: string) => void;
  onSpectateShowdownBattle?: (matchId: string) => void;
  launchingMatchId?: string | null;
}

export const SwissStandingsAndRounds: React.FC<SwissStandingsAndRoundsProps> = ({
  tournament,
  currentUserId,
  isOrganizer,
  onSubmitMatchResult,
  onAdvanceRoundOrTopCut,
  onGoToTopCutTab,
  onSubmitLineup,
  onLaunchShowdownBattle,
  onSpectateShowdownBattle,
  launchingMatchId,
}) => {
  const [selectedRound, setSelectedRound] = useState<number>(
    Math.max(1, tournament.currentSwissRound)
  );
  const [actionError, setActionError] = useState('');
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [customScoreA, setCustomScoreA] = useState<number>(0);
  const [customScoreB, setCustomScoreB] = useState<number>(0);

  useEffect(() => {
    if (tournament.currentSwissRound > 0) {
      setSelectedRound(tournament.currentSwissRound);
    }
  }, [tournament.currentSwissRound]);

  const standings = useMemo(
    () => computeSwissStandings(tournament.participants, tournament.matches),
    [tournament.participants, tournament.matches]
  );

  const participantMap = useMemo(() => {
    const map = new Map<string, (typeof tournament.participants)[number]>();
    for (const p of tournament.participants) {
      map.set(p.userId, p);
    }
    return map;
  }, [tournament.participants]);

  const roundNumbers = useMemo(() => {
    const maxRound = Math.max(1, tournament.currentSwissRound);
    return Array.from({ length: maxRound }, (_, i) => i + 1);
  }, [tournament.currentSwissRound]);

  const roundMatches = useMemo(
    () =>
      tournament.matches
        .filter((m) => m.phase === 'swiss' && m.round === selectedRound)
        .sort((a, b) => a.matchIndex - b.matchIndex),
    [tournament.matches, selectedRound]
  );

  const currentRoundMatches = useMemo(
    () =>
      tournament.matches.filter(
        (m) => m.phase === 'swiss' && m.round === tournament.currentSwissRound
      ),
    [tournament.matches, tournament.currentSwissRound]
  );

  const allCurrentRoundCompleted =
    currentRoundMatches.length > 0 && currentRoundMatches.every((m) => m.isCompleted);

  const handleQuickScore = (match: TournamentMatch, scoreA: number, scoreB: number) => {
    setActionError('');
    const res = onSubmitMatchResult(match.id, scoreA, scoreB);
    if (!res.ok) {
      setActionError(res.error ?? 'Erro ao salvar placar.');
      return;
    }
    setEditingMatchId(null);
  };

  const handleAdvance = () => {
    setActionError('');
    const wasFinalSwissRound = tournament.currentSwissRound >= tournament.totalSwissRounds;
    const res = onAdvanceRoundOrTopCut();
    if (!res.ok) {
      setActionError(res.error ?? 'Não foi possível avançar a fase.');
      return;
    }
    if (wasFinalSwissRound) {
      onGoToTopCutTab();
    }
  };

  if (tournament.status === 'inscricoes_abertas') {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-2">
        <Clock className="w-10 h-10 text-indigo-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Aguardando Início da Fase Suíça</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Assim que o organizador iniciar o campeonato na aba <strong>Inscritos & Convite</strong>, o pareamento da Rodada 1 e a tabela ao vivo aparecerão aqui.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-800 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Bloco das Partidas da Fase Suíça */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-indigo-400" />
              <h3 className="text-base font-bold text-white">
                Confrontos — Fase Suíça ({tournament.currentSwissRound} de {tournament.totalSwissRounds} rodadas)
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              Vitória = <strong>3 pts</strong> • Empate = <strong>1 pt</strong> • Derrota = <strong>0 pts</strong> • Série:{' '}
              <strong>{tournament.seriesFormat}</strong>. Jogue diretamente pela arena Pokémon Showdown integrada ou peça ao organizador para registrar o placar.
            </p>
          </div>

          {/* Botão do organizador para avançar a rodada ou iniciar as eliminatórias finais */}
          {isOrganizer && tournament.status === 'suico_em_andamento' && (
            <button
              type="button"
              onClick={handleAdvance}
              disabled={!allCurrentRoundCompleted}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white shadow-lg shadow-indigo-600/20 transition-colors"
            >
              {tournament.currentSwissRound < tournament.totalSwissRounds ? (
                <>
                  <span>Gerar Rodada {tournament.currentSwissRound + 1}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Trophy className="w-4 h-4" />
                  <span>Encerrar Fase Suíça e Gerar Eliminatórias Finais ({tournament.topCutSize})</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Seletor de Rodadas */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
          {roundNumbers.map((rNum) => {
            const rMatches = tournament.matches.filter(
              (m) => m.phase === 'swiss' && m.round === rNum
            );
            const rDone = rMatches.length > 0 && rMatches.every((m) => m.isCompleted);

            return (
              <button
                key={rNum}
                type="button"
                onClick={() => setSelectedRound(rNum)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selectedRound === rNum
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <span>Rodada {rNum}</span>
                {rDone ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-amber-300" />
                )}
              </button>
            );
          })}
        </div>

        {/* Cards dos Confrontos da Rodada Selecionada */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {roundMatches.map((match, idx) => {
            const playerA = match.playerAId ? participantMap.get(match.playerAId) : null;
            const playerB = match.playerBId ? participantMap.get(match.playerBId) : null;

            const auctionLineupsComplete =
              tournament.format !== 'pokemon_auction' ||
              match.isBye ||
              Boolean(
                match.playerAId &&
                  match.playerBId &&
                  match.pokemonAuctionLineups?.[match.playerAId] &&
                  match.pokemonAuctionLineups?.[match.playerBId]
              );
            const canReport =
              !match.isBye &&
              tournament.status === 'suico_em_andamento' &&
              selectedRound === tournament.currentSwissRound &&
              isOrganizer &&
              auctionLineupsComplete;

            const isEditing = editingMatchId === match.id;

            return (
              <div
                key={match.id}
                className={`rounded-xl border p-4 space-y-3 transition-all ${
                  match.isCompleted
                    ? 'bg-slate-950/80 border-slate-800'
                    : 'bg-slate-950 border-indigo-500/40'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono uppercase">Mesa #{idx + 1}</span>
                  {match.isBye ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-700/60 font-semibold">
                      BYE (+3 pts)
                    </span>
                  ) : match.isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Concluída
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Aguardando Placar
                    </span>
                  )}
                </div>

                {/* Jogador A */}
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border ${
                    match.winnerId === match.playerAId
                      ? 'bg-emerald-950/25 border-emerald-700/60'
                      : 'bg-slate-900/70 border-slate-800/80'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {playerA?.username ?? 'Desconhecido'}
                      </span>
                      {match.winnerId === match.playerAId && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600/30 text-emerald-300">
                          VENCEDOR
                        </span>
                      )}
                    </div>
                    {playerA && <TeamPreviewStrip teamPreview={playerA.teamPreview} compact />}
                  </div>

                  <div className="text-xl font-extrabold font-mono text-white self-end sm:self-center">
                    {match.scoreA}
                  </div>
                </div>

                {/* Jogador B ou BYE */}
                {match.isBye ? (
                  <div className="p-2.5 rounded-lg bg-slate-900/40 border border-dashed border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Folga automática na rodada (número ímpar de participantes).</span>
                  </div>
                ) : (
                  <div
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border ${
                      match.winnerId === match.playerBId
                        ? 'bg-emerald-950/25 border-emerald-700/60'
                        : 'bg-slate-900/70 border-slate-800/80'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          {playerB?.username ?? 'Desconhecido'}
                        </span>
                        {match.winnerId === match.playerBId && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600/30 text-emerald-300">
                            VENCEDOR
                          </span>
                        )}
                      </div>
                      {playerB && <TeamPreviewStrip teamPreview={playerB.teamPreview} compact />}
                    </div>

                    <div className="text-xl font-extrabold font-mono text-white self-end sm:self-center">
                      {match.scoreB}
                    </div>
                  </div>
                )}

                {match.winnerId === 'TIE' && (
                  <div className="text-center text-[11px] font-semibold text-amber-300">
                    Empate registrado (+1 pt para cada jogador)
                  </div>
                )}

                {tournament.format === 'pokemon_auction' && !match.isBye && (
                  <>
                    <MatchPokemonLineupSelector
                      tournament={tournament}
                      match={match}
                      userId={currentUserId}
                      onSave={onSubmitLineup}
                    />
                    <MatchRevealedAuctionLineups
                      tournament={tournament}
                      match={match}
                      playerA={playerA}
                      playerB={playerB}
                    />
                    {!auctionLineupsComplete && isOrganizer && (
                      <p className="text-[11px] text-amber-300">
                        Os dois participantes devem salvar a seleção de 6 Pokémon e dos 4 que entram em campo antes do placar.
                      </p>
                    )}
                  </>
                )}

                {/* Botão para Jogar ou Assistir (Modo Espectador) na Arena Pokémon Showdown */}
                {!match.isBye &&
                  !match.isCompleted &&
                  tournament.status === 'suico_em_andamento' &&
                  auctionLineupsComplete &&
                  (currentUserId === match.playerAId || currentUserId === match.playerBId
                    ? Boolean(onLaunchShowdownBattle)
                    : Boolean(onSpectateShowdownBattle)) && (
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      {currentUserId === match.playerAId ||
                      currentUserId === match.playerBId ? (
                        <>
                          <span className="text-[11px] text-slate-400">
                            Inicia quando os dois clicarem para jogar.
                          </span>
                          <button
                            type="button"
                            disabled={launchingMatchId === match.id}
                            onClick={() => onLaunchShowdownBattle?.(match.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white shadow-lg shadow-indigo-600/20 shrink-0 transition-colors"
                          >
                            <Swords className="w-3.5 h-3.5" />
                            <span>
                              {launchingMatchId === match.id
                                ? 'Abrindo Arena...'
                                : 'Batalhar no Showdown'}
                            </span>
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
                            {match.showdownBattleRoomId && (
                              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            )}
                            <span>
                              {match.showdownBattleRoomId
                                ? 'Batalha ao vivo agora!'
                                : 'Sala de transmissão e chat'}
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={launchingMatchId === match.id}
                            onClick={() => onSpectateShowdownBattle?.(match.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/50 disabled:opacity-50 text-xs font-bold text-emerald-200 hover:text-white shrink-0 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {launchingMatchId === match.id
                                ? 'Conectando...'
                                : 'Assistir (Espectador)'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                {/* Lançamento Rápido de Placar */}
                {canReport && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    {!isEditing && match.isCompleted ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMatchId(match.id);
                          setCustomScoreA(match.scoreA);
                          setCustomScoreB(match.scoreB);
                        }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                      >
                        Corrigir placar desta partida
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-400">
                          Registrar resultado disputado externamente ({tournament.seriesFormat}):
                        </p>

                        {tournament.seriesFormat === 'MD1' ? (
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickScore(match, 1, 0)}
                              className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200 truncate"
                            >
                              1–0 {playerA?.username}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickScore(match, 0, 0)}
                              className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
                            >
                              Empate (0–0)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickScore(match, 0, 1)}
                              className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200 truncate"
                            >
                              0–1 {playerB?.username}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickScore(match, 2, 0)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200"
                              >
                                2–0 (A)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickScore(match, 2, 1)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200"
                              >
                                2–1 (A)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickScore(match, 1, 1)}
                                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
                              >
                                1–1 Empate
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickScore(match, 1, 2)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200"
                              >
                                1–2 (B)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickScore(match, 0, 2)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200"
                              >
                                0–2 (B)
                              </button>
                            </div>

                            {isEditing && (
                              <div className="flex items-center gap-2 pt-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={2}
                                  value={customScoreA}
                                  onChange={(e) => setCustomScoreA(Number(e.target.value))}
                                  className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                                />
                                <span className="text-xs text-slate-500">x</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={2}
                                  value={customScoreB}
                                  onChange={(e) => setCustomScoreB(Number(e.target.value))}
                                  className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleQuickScore(match, customScoreA, customScoreB)}
                                  className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                                >
                                  Salvar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabela de Classificação ao Vivo */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">Classificação ao Vivo (Fase Suíça)</h3>
            <p className="text-xs text-slate-400">
              Critérios: 1º Pontos • 2º OMW% (força dos oponentes) • 3º Saldo de Games. Os{' '}
              <strong className="text-indigo-300">{tournament.topCutSize} primeiros</strong> avançam para as eliminatórias finais.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Treinador</th>
                <th className="py-3 px-4">Equipe (prévia)</th>
                <th className="py-3 px-4 text-center">Pts</th>
                <th className="py-3 px-4 text-center">V - E - D</th>
                <th className="py-3 px-4 text-center">OMW%</th>
                <th className="py-3 px-4 text-center">Saldo Games</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {standings.map((row) => {
                const inTopCutZone = row.rank <= tournament.topCutSize;

                return (
                  <tr
                    key={row.participant.userId}
                    className={`transition-colors ${
                      inTopCutZone ? 'bg-indigo-950/15 hover:bg-indigo-950/25' : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] ${
                          inTopCutZone
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{row.participant.username}</div>
                      {inTopCutZone && (
                        <span className="text-[10px] font-semibold text-indigo-300">
                          Zona Top {tournament.topCutSize}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <TeamPreviewStrip teamPreview={row.participant.teamPreview} compact />
                    </td>
                    <td className="py-3 px-4 text-center font-extrabold text-sm text-white">
                      {row.matchPoints}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-slate-300">
                      {row.wins} - {row.ties} - {row.losses}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-slate-300">
                      {(row.omwPercentage * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-semibold">
                      <span
                        className={
                          row.gameDiff > 0
                            ? 'text-emerald-400'
                            : row.gameDiff < 0
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }
                      >
                        {row.gameDiff > 0 ? `+${row.gameDiff}` : row.gameDiff}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
