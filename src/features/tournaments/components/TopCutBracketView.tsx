import React, { useMemo, useState } from 'react';
import { Trophy, Crown, CheckCircle2, Clock, AlertCircle, Swords, Eye } from 'lucide-react';
import { Tournament, TournamentMatch } from '../../../domain/models/tournament';
import { computeSwissStandings } from '../../../domain/calculators/swissEngine';
import { TeamPreviewStrip } from './TeamPreviewStrip';
import { MatchPokemonLineupSelector } from './MatchPokemonLineupSelector';
import { MatchRevealedAuctionLineups } from './MatchRevealedAuctionLineups';

interface TopCutBracketViewProps {
  tournament: Tournament;
  currentUserId: string;
  isOrganizer: boolean;
  onSubmitTopCutResult: (
    matchId: string,
    scoreA: number,
    scoreB: number
  ) => { ok: boolean; error?: string };
  onSubmitLineup: (
    matchId: string,
    selectedPokemonIds: number[],
    activePokemonIds: number[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onLaunchShowdownBattle?: (matchId: string) => void;
  onSpectateShowdownBattle?: (matchId: string) => void;
  launchingMatchId?: string | null;
}

export const TopCutBracketView: React.FC<TopCutBracketViewProps> = ({
  tournament,
  currentUserId,
  isOrganizer,
  onSubmitTopCutResult,
  onSubmitLineup,
  onLaunchShowdownBattle,
  onSpectateShowdownBattle,
  launchingMatchId,
}) => {
  const [error, setError] = useState('');

  const topCutMatches = useMemo(
    () => tournament.matches.filter((m) => m.phase === 'top_cut'),
    [tournament.matches]
  );

  const seedMap = useMemo(() => {
    const standings = computeSwissStandings(tournament.participants, tournament.matches);
    const map = new Map<string, number>();
    standings.forEach((row) => map.set(row.participant.userId, row.rank));
    return map;
  }, [tournament.participants, tournament.matches]);

  const participantMap = useMemo(() => {
    const map = new Map<string, (typeof tournament.participants)[number]>();
    for (const p of tournament.participants) {
      map.set(p.userId, p);
    }
    return map;
  }, [tournament.participants]);

  const roundsGrouped = useMemo(() => {
    const roundNumbers = Array.from(new Set(topCutMatches.map((m) => m.round))).sort(
      (a, b) => a - b
    );
    return roundNumbers.map((rNum) => {
      const matches = topCutMatches
        .filter((m) => m.round === rNum)
        .sort((a, b) => a.matchIndex - b.matchIndex);
      return {
        round: rNum,
        label: matches[0]?.roundLabel ?? `Fase ${rNum}`,
        matches,
      };
    });
  }, [topCutMatches]);

  const champion = tournament.championUserId
    ? participantMap.get(tournament.championUserId) ?? null
    : null;

  const handleReport = (match: TournamentMatch, scoreA: number, scoreB: number) => {
    setError('');
    const res = onSubmitTopCutResult(match.id, scoreA, scoreB);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível registrar o resultado.');
    }
  };

  if (topCutMatches.length === 0) {
    return (
      <div className="rounded-sm border border-dashed border-[#28313C] bg-[#11151B]/60 p-10 text-center space-y-2">
        <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
        <h3 className="font-display text-base font-bold text-[#F0F2F5]">
          Eliminatórias Finais ({tournament.topCutSize}) aguardando a fase suíça
        </h3>
        <p className="text-xs text-[#8793A1] max-w-md mx-auto">
          Ao concluir as <span className="font-mono text-[#F0F2F5]">{tournament.totalSwissRounds}</span> rodadas da Fase Suíça, os{' '}
          <strong className="font-mono text-[#38C8E8]">{tournament.topCutSize} melhores colocados</strong> serão cruzados automaticamente por seed nesta chave eliminatória.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner do Campeão */}
      {champion && (
        <div className="relative rounded-sm bg-[#11151B] border border-amber-500/50 overflow-hidden shadow-xl">
          <div className="h-[2px] w-full gls-rainbow-line" />
          <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-sm bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
                <Crown className="w-8 h-8 text-amber-400" />
              </div>
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
                  Campeão do Torneio • {tournament.name}
                </span>
                <h3 className="font-display text-2xl font-extrabold text-[#F0F2F5]">{champion.username}</h3>
                <p className="font-mono text-xs text-[#8793A1]">
                  Classificação #{seedMap.get(champion.userId) ?? '-'} na fase suíça
                </p>
              </div>
            </div>

            <div>
              <TeamPreviewStrip teamPreview={champion.teamPreview} showPrivacyBadge />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-sm bg-rose-950/70 border border-rose-800/80 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Chave horizontal das eliminatórias finais */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[760px] grid grid-flow-col auto-cols-fr gap-6">
          {roundsGrouped.map((col) => (
            <div key={col.round} className="space-y-4 flex flex-col">
              <div className="px-4 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-center">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C8E8]">
                  {col.label}
                </h4>
              </div>

              <div className="flex-1 flex flex-col justify-around gap-4">
                {col.matches.map((match) => {
                  const playerA = match.playerAId ? participantMap.get(match.playerAId) : null;
                  const playerB = match.playerBId ? participantMap.get(match.playerBId) : null;
                  const seedA = match.playerAId ? seedMap.get(match.playerAId) : undefined;
                  const seedB = match.playerBId ? seedMap.get(match.playerBId) : undefined;

                  const isReady = Boolean(playerA && playerB);
                  const auctionLineupsComplete =
                    tournament.format !== 'pokemon_auction' ||
                    Boolean(
                      match.playerAId &&
                        match.playerBId &&
                        match.pokemonAuctionLineups?.[match.playerAId] &&
                        match.pokemonAuctionLineups?.[match.playerBId]
                    );
                  const canReport =
                    isReady &&
                    isOrganizer &&
                    auctionLineupsComplete;

                  return (
                    <div
                      key={match.id}
                      className={`rounded-sm border p-4 space-y-3 bg-[#11151B] ${
                        match.isCompleted
                          ? 'border-[#28313C]'
                          : isReady
                          ? 'border-[#38C8E8]/55'
                          : 'border-[#28313C]/70 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#8793A1]">
                        <span>
                          {col.label} #{match.matchIndex + 1}
                        </span>
                        {match.isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Finalizada
                          </span>
                        ) : isReady ? (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                            <Clock className="w-3 h-3" />
                            Em disputa
                          </span>
                        ) : (
                          <span>Aguardando chave anterior</span>
                        )}
                      </div>

                      {/* Slot A */}
                      <div
                        className={`p-2.5 rounded-sm border space-y-1.5 ${
                          match.winnerId && match.winnerId === match.playerAId
                            ? 'bg-emerald-950/30 border-emerald-600/60'
                            : 'bg-[#080A0E] border-[#28313C]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {seedA !== undefined && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-sm bg-[#1A2029] border border-[#28313C] text-[#38C8E8] tabular-nums">
                                #{seedA}
                              </span>
                            )}
                            <span className="text-xs font-bold text-[#F0F2F5] truncate">
                              {playerA ? playerA.username : 'A definir'}
                            </span>
                          </div>
                          <span className="text-base font-extrabold font-mono text-[#F0F2F5] tabular-nums">
                            {match.scoreA}
                          </span>
                        </div>
                        {playerA && <TeamPreviewStrip teamPreview={playerA.teamPreview} compact />}
                      </div>

                      {/* Slot B */}
                      <div
                        className={`p-2.5 rounded-sm border space-y-1.5 ${
                          match.winnerId && match.winnerId === match.playerBId
                            ? 'bg-emerald-950/30 border-emerald-600/60'
                            : 'bg-[#080A0E] border-[#28313C]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {seedB !== undefined && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-sm bg-[#1A2029] border border-[#28313C] text-[#38C8E8] tabular-nums">
                                #{seedB}
                              </span>
                            )}
                            <span className="text-xs font-bold text-[#F0F2F5] truncate">
                              {playerB ? playerB.username : 'A definir'}
                            </span>
                          </div>
                          <span className="text-base font-extrabold font-mono text-[#F0F2F5] tabular-nums">
                            {match.scoreB}
                          </span>
                        </div>
                        {playerB && <TeamPreviewStrip teamPreview={playerB.teamPreview} compact />}
                      </div>

                      {tournament.format === 'pokemon_auction' && isReady && (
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
                              Os dois participantes devem salvar a seleção de 6 Pokémon e dos 4 que entram em campo antes do resultado.
                            </p>
                          )}
                        </>
                      )}

                      {/* Botão para Jogar ou Assistir (Modo Espectador) na Arena Pokémon Showdown */}
                      {isReady &&
                        !match.isCompleted &&
                        auctionLineupsComplete &&
                        (currentUserId === match.playerAId ||
                        currentUserId === match.playerBId ? (
                          onLaunchShowdownBattle && (
                            <div className="pt-2 border-t border-[#28313C]">
                              <button
                                type="button"
                                disabled={launchingMatchId === match.id}
                                onClick={() => onLaunchShowdownBattle(match.id)}
                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD6F0] disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-[#080A0E] transition-colors"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>
                                  {launchingMatchId === match.id
                                    ? 'Abrindo Arena...'
                                    : 'Batalhar no Showdown'}
                                </span>
                              </button>
                            </div>
                          )
                        ) : (
                          onSpectateShowdownBattle && (
                            <div className="pt-2 border-t border-[#28313C]">
                              <button
                                type="button"
                                disabled={launchingMatchId === match.id}
                                onClick={() => onSpectateShowdownBattle(match.id)}
                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/50 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider font-bold text-emerald-200 hover:text-white transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>
                                  {launchingMatchId === match.id
                                    ? 'Conectando...'
                                    : 'Assistir (Espectador)'}
                                </span>
                              </button>
                            </div>
                          )
                        ))}

                      {/* Controles de Placar Eliminatório (sem empate) */}
                      {canReport && (
                        <div className="pt-2 border-t border-[#28313C] space-y-1.5">
                          <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8793A1]">
                            Registrar resultado disputado externamente ({tournament.seriesFormat}):
                          </span>
                          {tournament.seriesFormat === 'MD1' ? (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleReport(match, 1, 0)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200 truncate"
                              >
                                1–0 {playerA?.username}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReport(match, 0, 1)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200 truncate"
                              >
                                0–1 {playerB?.username}
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleReport(match, 2, 0)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200"
                              >
                                2–0 ({playerA?.username})
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReport(match, 2, 1)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200"
                              >
                                2–1 ({playerA?.username})
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReport(match, 1, 2)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200"
                              >
                                1–2 ({playerB?.username})
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReport(match, 0, 2)}
                                className="px-2 py-1.5 rounded-sm bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 font-mono text-[11px] font-semibold text-emerald-200"
                              >
                                0–2 ({playerB?.username})
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
