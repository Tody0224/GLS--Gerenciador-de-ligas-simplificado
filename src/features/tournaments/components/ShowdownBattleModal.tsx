import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  X,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Eye,
  Users,
  Clock,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Flag,
} from 'lucide-react';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { SeriesFormat } from '../../../domain/models/tournament';
import {
  getBattleEndSyncDelayMs,
  shouldShowBattleWaitingLobby,
} from './battleEndTiming';
import { GlsGeoLoader } from '../../../components/gls';

interface BattleStatusSnapshot {
  isCompleted: boolean;
  status?: string;
  scoreA: number;
  scoreB: number;
  winnerId: string | null;
  winnerName?: string | null;
  lastGameWinnerId: string | null;
  battleRoomId?: string | null;
  gameNumber?: number;
  playerAReady?: boolean;
  playerBReady?: boolean;
  bothPlayersReady?: boolean;
}

interface ShowdownBattleModalProps {
  isOpen: boolean;
  tournamentId: string;
  matchId: string;
  battleUrl: string;
  mode: 'player' | 'spectator';
  currentUserId: string;
  currentUsername?: string;
  isOrganizer?: boolean;
  playerAName: string;
  playerBName: string;
  seriesFormat: SeriesFormat;
  initialScoreA: number;
  initialScoreB: number;
  onClose: () => void;
  onSyncRequired: () => Promise<void> | void;
  onNextGameReady?: () => Promise<void> | void;
  statusUrl?: string;
  leaveUrl?: string;
  authToken?: string;
  isFriendly?: boolean;
  formatLabel?: string;
}

export const ShowdownBattleModal: React.FC<ShowdownBattleModalProps> = ({
  isOpen,
  tournamentId,
  matchId,
  battleUrl,
  mode,
  currentUserId,
  playerAName,
  playerBName,
  seriesFormat,
  initialScoreA,
  initialScoreB,
  onClose,
  onSyncRequired,
  onNextGameReady,
  statusUrl,
  leaveUrl,
  authToken,
  isFriendly = false,
  formatLabel,
}) => {
  const [isLoadingFrame, setIsLoadingFrame] = useState(true);
  const [scoreA, setScoreA] = useState(initialScoreA);
  const [scoreB, setScoreB] = useState(initialScoreB);
  const [seriesFinished, setSeriesFinished] = useState(false);
  const [inviteCancelled, setInviteCancelled] = useState(false);
  const [gameEndedBanner, setGameEndedBanner] = useState<string | null>(null);

  const [playerAReady, setPlayerAReady] = useState(false);
  const [playerBReady, setPlayerBReady] = useState(false);
  const [bothPlayersReady, setBothPlayersReady] = useState(false);
  const [liveBattleRoomId, setLiveBattleRoomId] = useState<string | null>(null);
  const [gameNumber, setGameNumber] = useState(initialScoreA + initialScoreB + 1);

  const [isMuted, setIsMuted] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showForfeitConfirm, setShowForfeitConfirm] = useState(false);
  const [isSubmittingForfeit, setIsSubmittingForfeit] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastKnownTotalGamesRef = useRef(initialScoreA + initialScoreB);
  const completedNotifiedRef = useRef(false);
  const hasEnteredBattleRef = useRef(false);
  const winSeenInFrameRef = useRef(false);
  const frameAnimationDoneRef = useRef(false);
  const currentRoomIdRef = useRef<string | null>(null);
  const pendingEndApplyRef = useRef<(() => Promise<void> | void) | null>(null);
  const endGraceTimerRef = useRef<number | null>(null);
  const initialScoresRef = useRef({ scoreA: initialScoreA, scoreB: initialScoreB });
  const onSyncRequiredRef = useRef(onSyncRequired);
  const onNextGameReadyRef = useRef(onNextGameReady);
  const onCloseRef = useRef(onClose);

  initialScoresRef.current = { scoreA: initialScoreA, scoreB: initialScoreB };
  onSyncRequiredRef.current = onSyncRequired;
  onNextGameReadyRef.current = onNextGameReady;
  onCloseRef.current = onClose;

  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (endGraceTimerRef.current !== null) {
      window.clearTimeout(endGraceTimerRef.current);
      endGraceTimerRef.current = null;
    }
    const { scoreA: startA, scoreB: startB } = initialScoresRef.current;
    setIsLoadingFrame(true);
    setScoreA(startA);
    setScoreB(startB);
    setSeriesFinished(false);
    setInviteCancelled(false);
    setGameEndedBanner(null);
    setShowForfeitConfirm(false);
    setIsSubmittingForfeit(false);
    setLiveBattleRoomId(null);
    setBothPlayersReady(false);
    setGameNumber(startA + startB + 1);
    lastKnownTotalGamesRef.current = startA + startB;
    completedNotifiedRef.current = false;
    hasEnteredBattleRef.current = false;
    winSeenInFrameRef.current = false;
    frameAnimationDoneRef.current = false;
    currentRoomIdRef.current = null;
    pendingEndApplyRef.current = null;

    return () => {
      if (endGraceTimerRef.current !== null) {
        window.clearTimeout(endGraceTimerRef.current);
        endGraceTimerRef.current = null;
      }
      pendingEndApplyRef.current = null;
    };
  }, [battleUrl]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'GLS_RESIZE_ARENA' },
        '*'
      );
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isExpanded]);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'GLS_SET_MUTE', muted: next },
        '*'
      );
      return next;
    });
  };

  useEffect(() => {
    const hasEndpoint = Boolean(statusUrl) || Boolean(tournamentId && matchId);
    if (!isOpen || !hasEndpoint) return;

    let cancelled = false;

    const checkMatchStatus = async () => {
      try {
        let endpoint = statusUrl;
        if (!endpoint) {
          const query =
            mode === 'player' && currentUserId
              ? `?userId=${encodeURIComponent(currentUserId)}`
              : '';
          endpoint = `/api/tournaments/${tournamentId}/matches/${matchId}/battle/status${query}`;
        }

        const headers: Record<string, string> = {};
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const res = await fetch(endpoint, { headers });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { ok?: boolean } & BattleStatusSnapshot;
        if (!data.ok || cancelled) return;

        setScoreA(data.scoreA ?? 0);
        setScoreB(data.scoreB ?? 0);
        if (typeof data.gameNumber === 'number') setGameNumber(data.gameNumber);
        setPlayerAReady(Boolean(data.playerAReady));
        setPlayerBReady(Boolean(data.playerBReady));

        if (isFriendly && (data.status === 'declined' || data.status === 'cancelled')) {
          setInviteCancelled(true);
          setSeriesFinished(true);
          setGameEndedBanner(
            data.status === 'declined'
              ? 'O oponente recusou o convite de batalha amistosa.'
              : 'Este convite de batalha amistosa foi cancelado.'
          );
          await onSyncRequired();
          return;
        }

        const readyNow = Boolean(data.bothPlayersReady);
        setBothPlayersReady(readyNow);

        if (readyNow && iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            { type: 'GLS_BOTH_PLAYERS_READY' },
            '*'
          );
        }

        const resetForFriendlyRematchRoom = (nextRoomId: string) => {
          if (
            isFriendly &&
            currentRoomIdRef.current &&
            nextRoomId !== currentRoomIdRef.current
          ) {
            if (endGraceTimerRef.current !== null) {
              window.clearTimeout(endGraceTimerRef.current);
              endGraceTimerRef.current = null;
            }
            pendingEndApplyRef.current = null;
            completedNotifiedRef.current = false;
            winSeenInFrameRef.current = false;
            frameAnimationDoneRef.current = false;
            setSeriesFinished(false);
            setGameEndedBanner(null);
          }
          currentRoomIdRef.current = nextRoomId;
        };

        if (data.battleRoomId) {
          hasEnteredBattleRef.current = true;
          if (!isFriendly || data.status === 'active' || !currentRoomIdRef.current) {
            resetForFriendlyRematchRoom(data.battleRoomId);
          }
          setLiveBattleRoomId(data.battleRoomId);
          if (mode === 'spectator' && iframeRef.current?.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              {
                type: 'GLS_JOIN_SPECTATE_ROOM',
                battleRoomId: data.battleRoomId,
              },
              '*'
            );
          }
        } else if (!hasEnteredBattleRef.current && !completedNotifiedRef.current) {
          setLiveBattleRoomId(null);
        }

        const scheduleEndBannerAndSync = (applyFn: () => Promise<void> | void) => {
          pendingEndApplyRef.current = applyFn;
          if (endGraceTimerRef.current !== null) return;
          const delayMs = getBattleEndSyncDelayMs({
            hasEnteredBattle: hasEnteredBattleRef.current,
            winSeenInFrame: winSeenInFrameRef.current,
            frameAnimationDone: frameAnimationDoneRef.current,
            hasLiveRoom: Boolean(data.battleRoomId || liveBattleRoomId),
          });
          endGraceTimerRef.current = window.setTimeout(() => {
            endGraceTimerRef.current = null;
            if (cancelled) return;
            const queued = pendingEndApplyRef.current;
            pendingEndApplyRef.current = null;
            if (queued) void queued();
          }, delayMs);
        };

        if (isFriendly) {
          if (data.isCompleted && !completedNotifiedRef.current) {
            completedNotifiedRef.current = true;
            scheduleEndBannerAndSync(async () => {
              setSeriesFinished(true);
              setGameEndedBanner(
                mode === 'spectator'
                  ? data.winnerName
                    ? `Batalha amistosa encerrada! Vitória de ${data.winnerName}!`
                    : 'Batalha amistosa encerrada!'
                  : data.winnerName
                    ? `Batalha amistosa encerrada! Vitória de ${data.winnerName}! Clique em "Rematch" na arena para revanche.`
                    : 'Batalha amistosa encerrada! Clique em "Rematch" na arena para revanche.'
              );
              await onSyncRequiredRef.current();
            });
          }
          return;
        }

        const totalGames = data.scoreA + data.scoreB;
        if (totalGames > lastKnownTotalGamesRef.current) {
          lastKnownTotalGamesRef.current = totalGames;
          const nextScoreA = data.scoreA;
          const nextScoreB = data.scoreB;
          const nextCompleted = Boolean(data.isCompleted);
          if (nextCompleted) {
            completedNotifiedRef.current = true;
          }
          scheduleEndBannerAndSync(async () => {
            await onSyncRequiredRef.current();
            if (nextCompleted) {
              setSeriesFinished(true);
              setGameEndedBanner('Série concluída! Placar atualizado automaticamente.');
            } else {
              setGameEndedBanner(
                mode === 'player'
                  ? `Game ${totalGames} concluído (${nextScoreA} × ${nextScoreB}). Clique em "Próximo Game (${seriesFormat})" para continuar!`
                  : `Game ${totalGames} concluído (${nextScoreA} × ${nextScoreB}). Aguardando os jogadores iniciarem o próximo game...`
              );
            }
          });
        }
      } catch {
        // Ignora falhas momentâneas de rede durante polling
      }
    };

    const handlePostMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SHOWDOWN_BATTLE_STARTED') {
        hasEnteredBattleRef.current = true;
        const roomId = event.data?.payload?.roomId;
        if (typeof roomId === 'string' && roomId.startsWith('battle-')) {
          if (isFriendly && currentRoomIdRef.current && roomId !== currentRoomIdRef.current) {
            if (endGraceTimerRef.current !== null) {
              window.clearTimeout(endGraceTimerRef.current);
              endGraceTimerRef.current = null;
            }
            pendingEndApplyRef.current = null;
            completedNotifiedRef.current = false;
            winSeenInFrameRef.current = false;
            frameAnimationDoneRef.current = false;
            setSeriesFinished(false);
            setGameEndedBanner(null);
          }
          currentRoomIdRef.current = roomId;
          setLiveBattleRoomId(roomId);
        }
      } else if (event.data?.type === 'SHOWDOWN_BATTLE_WIN_SEEN') {
        hasEnteredBattleRef.current = true;
        winSeenInFrameRef.current = true;
      } else if (event.data?.type === 'SHOWDOWN_BATTLE_END') {
        hasEnteredBattleRef.current = true;
        winSeenInFrameRef.current = true;
        frameAnimationDoneRef.current = true;
        if (pendingEndApplyRef.current) {
          if (endGraceTimerRef.current !== null) {
            window.clearTimeout(endGraceTimerRef.current);
            endGraceTimerRef.current = null;
          }
          endGraceTimerRef.current = window.setTimeout(() => {
            endGraceTimerRef.current = null;
            if (cancelled) return;
            const queued = pendingEndApplyRef.current;
            pendingEndApplyRef.current = null;
            if (queued) void queued();
          }, 350);
        } else {
          void checkMatchStatus();
        }
      } else if (event.data?.type === 'GLS_TOURNAMENT_REMATCH') {
        if (!isFriendly && mode === 'player' && onNextGameReadyRef.current) {
          void onNextGameReadyRef.current();
        }
      } else if (event.data?.type === 'GLS_CLOSE_ARENA') {
        onCloseRef.current();
      }
    };

    void checkMatchStatus();

    window.addEventListener('message', handlePostMessage);
    const pollTimer = window.setInterval(() => {
      void checkMatchStatus();
    }, 1800);

    return () => {
      cancelled = true;
      window.removeEventListener('message', handlePostMessage);
      window.clearInterval(pollTimer);
    };
  }, [
    isOpen,
    tournamentId,
    matchId,
    statusUrl,
    authToken,
    isFriendly,
    mode,
    currentUserId,
    seriesFormat,
  ]);

  const handleCloseModal = () => {
    if (mode === 'player' && currentUserId) {
      const targetLeaveUrl =
        leaveUrl ||
        (tournamentId && matchId
          ? `/api/tournaments/${tournamentId}/matches/${matchId}/battle/leave`
          : '');
      if (targetLeaveUrl) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }
        void fetch(targetLeaveUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId: currentUserId, gameNumber }),
        }).catch(() => {});
      }
    }
    onClose();
  };

  const handleForfeit = async () => {
    setIsSubmittingForfeit(true);
    try {
      let winnerNameFromServer: string | null = null;
      if (isFriendly) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }
        const res = await fetch(`/api/friendly-battles/${encodeURIComponent(matchId)}/forfeit`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId: currentUserId }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            battle?: { scoreA?: number; scoreB?: number; winnerName?: string | null };
          };
          if (data.battle) {
            if (typeof data.battle.scoreA === 'number') setScoreA(data.battle.scoreA);
            if (typeof data.battle.scoreB === 'number') setScoreB(data.battle.scoreB);
            if (data.battle.winnerName) winnerNameFromServer = data.battle.winnerName;
          }
        }
      } else {
        const targetLeaveUrl =
          leaveUrl ||
          (tournamentId && matchId
            ? `/api/tournaments/${tournamentId}/matches/${matchId}/battle/leave`
            : '');
        if (targetLeaveUrl) {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (authToken) {
            headers.Authorization = `Bearer ${authToken}`;
          }
          await fetch(targetLeaveUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({ userId: currentUserId, gameNumber, forfeit: true }),
          });
        }
      }
      completedNotifiedRef.current = true;
      setSeriesFinished(true);
      setGameEndedBanner(
        winnerNameFromServer
          ? `Você desistiu da partida. Vitória atribuída a ${winnerNameFromServer}.`
          : 'Você desistiu da partida. Vitória atribuída ao oponente.'
      );
      setShowForfeitConfirm(false);
      await onSyncRequiredRef.current?.();
    } catch (err) {
      console.error('Erro ao desistir da partida:', err);
    } finally {
      setIsSubmittingForfeit(false);
    }
  };

  if (!isOpen) return null;

  const showWaitingLobby = shouldShowBattleWaitingLobby({
    seriesFinished,
    inviteCancelled,
    gameEndedBanner,
    hasEnteredBattle: hasEnteredBattleRef.current,
    winSeenInFrame: winSeenInFrameRef.current,
    frameAnimationDone: frameAnimationDoneRef.current,
    liveBattleRoomId,
    currentTotalGames: scoreA + scoreB,
    initialTotalGames: initialScoresRef.current.scoreA + initialScoresRef.current.scoreB,
    mode,
    bothPlayersReady,
  });

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#080A0E]/90 backdrop-blur-sm ${
        isExpanded ? 'p-0' : 'p-1 sm:p-1.5'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Arena Showdown: ${playerAName} vs ${playerBName}`}
    >
      <div
        className={`relative flex flex-col bg-[#11151B] shadow-2xl overflow-hidden transition-all ${
          isExpanded
            ? 'w-screen h-screen max-w-none rounded-none border-0'
            : 'w-[99vw] max-w-none h-[96vh] rounded-sm border border-[#28313C]'
        }`}
      >
        <div className="h-[2px] w-full gls-rainbow-line opacity-85 shrink-0" />
        {/* Cabeçalho da Arena */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#080A0E] border-b border-[#28313C]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 border ${
                mode === 'spectator'
                  ? 'bg-emerald-600/15 border-emerald-500/40'
                  : 'bg-[#38C8E8]/10 border-[#38C8E8]/40'
              }`}
            >
              {mode === 'spectator' ? (
                <Eye className="w-4 h-4 text-emerald-400" />
              ) : (
                <Swords className="w-4 h-4 text-[#38C8E8]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#F0F2F5]">
                <span className="truncate font-display">{playerAName}</span>
                <span className="px-2 py-0.5 rounded-sm bg-[#11151B] border border-[#28313C] font-mono tabular-nums text-[#38C8E8]">
                  {scoreA} × {scoreB}
                </span>
                <span className="truncate font-display">{playerBName}</span>
                <span className="font-mono text-[11px] font-semibold text-[#8793A1]">
                  {isFriendly
                    ? `(Amistoso • ${formatLabel || 'Doubles Custom'})`
                    : `(${seriesFormat} • Game ${gameNumber})`}
                </span>
                {mode === 'spectator' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-emerald-950 border border-emerald-600/60 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    <Eye className="w-3 h-3" />
                    Modo Espectador
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8793A1] truncate">
                {mode === 'spectator'
                  ? 'Assistindo partida ao vivo • O placar é sincronizado automaticamente'
                  : isFriendly
                    ? 'Batalha amistosa integrada no Pokémon Showdown • Sem impacto em campeonatos'
                    : 'Arena Pokémon Showdown integrada • O resultado é salvo automaticamente ao término'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === 'player' &&
              gameEndedBanner &&
              !seriesFinished &&
              onNextGameReady && (
                <button
                  type="button"
                  onClick={() => void onNextGameReady()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Próximo Game ({seriesFormat})</span>
                </button>
              )}

            <button
              type="button"
              onClick={handleToggleMute}
              title={isMuted ? 'Ativar som da arena' : 'Silenciar som da arena'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-semibold border transition-colors ${
                isMuted
                  ? 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]'
                  : 'bg-[#38C8E8]/15 border-[#38C8E8]/60 text-[#38C8E8]'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-[#8793A1]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#38C8E8]" />
              )}
              <span className="hidden sm:inline">
                {isMuted ? 'Sem Som' : 'Com Som'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              title={isExpanded ? 'Restaurar tamanho da janela' : 'Expandir para tela inteira'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] transition-colors"
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
              <span className="hidden md:inline">
                {isExpanded ? 'Restaurar' : 'Tela Cheia'}
              </span>
            </button>

            {mode === 'player' && !seriesFinished && !inviteCancelled && (
              <button
                type="button"
                onClick={() => setShowForfeitConfirm(true)}
                title="Desistir da partida"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/80 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5 text-rose-400" />
                <span>Desistir</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCloseModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] text-xs font-semibold text-[#F0F2F5] transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{seriesFinished ? 'Concluir e Fechar' : 'Minimizar'}</span>
            </button>
          </div>
        </header>

        {/* Banner de status entre games de MD3 ou encerramento */}
        {gameEndedBanner && (
          <div
            className={`px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 border-b ${
              inviteCancelled
                ? 'bg-rose-950/90 border-rose-700 text-rose-200'
                : seriesFinished
                  ? 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
                  : 'bg-[#38C8E8]/10 border-[#38C8E8]/40 text-[#F0F2F5]'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{gameEndedBanner}</span>
            </div>
            {seriesFinished && (
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-3 py-1 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                {isFriendly ? 'Fechar Arena' : 'Voltar ao Torneio'}
              </button>
            )}
          </div>
        )}

        {/* Viewport da Arena em Largura Total */}
        <div className="relative flex-1 min-h-0 w-full h-full bg-[#080A0E]">
          {/* Confirmação de desistência na arena */}
          {showForfeitConfirm && (
            <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-full max-w-sm bg-[#11151B] border border-rose-800/60 rounded p-5 space-y-4 shadow-2xl">
                <h3
                  className="text-base font-bold text-[#F0F2F5]"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Desistir da partida?
                </h3>
                <p className="text-xs text-[#8793A1] leading-relaxed">
                  {isFriendly
                    ? 'Tem certeza de que deseja desistir desta partida amistosa? A vitória será concedida ao oponente.'
                    : 'Tem certeza de que deseja desistir deste confronto? A vitória será concedida ao oponente.'}
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSubmittingForfeit}
                    onClick={() => setShowForfeitConfirm(false)}
                    className="px-3.5 py-2 rounded text-xs font-semibold text-[#F0F2F5] bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] cursor-pointer"
                  >
                    Continuar Jogando
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingForfeit}
                    onClick={() => void handleForfeit()}
                    className="px-3.5 py-2 rounded text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {isSubmittingForfeit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>Confirmar Desistência</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {isLoadingFrame && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 text-xs text-[#8793A1] bg-[#080A0E]">
              <GlsGeoLoader className="w-7 h-7" />
              <span className="font-mono">Conectando à arena do Pokémon Showdown...</span>
            </div>
          )}

          {/* Tela de Espera até os DOIS participantes clicarem para jogar */}
          {!isLoadingFrame && showWaitingLobby && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#080A0E]/95">
              <div className="w-full max-w-lg rounded-sm bg-[#11151B] border border-[#28313C] p-6 space-y-5 shadow-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-[#38C8E8]" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#F0F2F5]">
                      {mode === 'spectator'
                        ? 'Aguardando Início da Batalha'
                        : isFriendly
                          ? 'Aguardando Oponente Aceitar o Amistoso'
                          : 'Sala de Preparação da Partida'}
                    </h3>
                    <p className="text-xs text-[#8793A1]">
                      {isFriendly
                        ? 'Assim que o treinador convidado escolher a equipe e aceitar o convite, a batalha inicia automaticamente.'
                        : 'A batalha começa automaticamente quando os dois participantes clicarem para jogar.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className={`rounded-sm border p-3.5 space-y-1.5 ${
                      playerAReady
                        ? 'bg-emerald-950/30 border-emerald-600/60'
                        : 'bg-[#080A0E] border-[#28313C]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#F0F2F5] truncate">
                      {playerAName}
                    </div>
                    {playerAReady ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Pronto na arena</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <Clock className="w-3.5 h-3.5 animate-pulse" />
                        <span>Aguardando entrar...</span>
                      </div>
                    )}
                  </div>

                  <div
                    className={`rounded-sm border p-3.5 space-y-1.5 ${
                      playerBReady
                        ? 'bg-emerald-950/30 border-emerald-600/60'
                        : 'bg-[#080A0E] border-[#28313C]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#F0F2F5] truncate">
                      {playerBName}
                    </div>
                    {playerBReady ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Pronto na arena</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <Clock className="w-3.5 h-3.5 animate-pulse" />
                        <span>{isFriendly ? 'Aguardando aceitar...' : 'Aguardando clicar...'}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-3 text-[11px] text-[#8793A1] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-[#38C8E8] animate-spin shrink-0" />
                  <span>
                    {bothPlayersReady
                      ? 'Ambos prontos! Iniciando sala de batalha...'
                      : 'Assim que o outro treinador entrar na arena, a partida e o chat da sala abrem automaticamente.'}
                  </span>
                </div>
              </div>
            </div>
          )}

          <iframe
            ref={iframeRef}
            key={battleUrl}
            src={battleUrl}
            title={`Batalha Showdown: ${playerAName} vs ${playerBName}`}
            onLoad={() => {
              setIsLoadingFrame(false);
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'GLS_SET_MUTE', muted: isMuted },
                '*'
              );
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'GLS_RESIZE_ARENA' },
                '*'
              );
            }}
            className="w-full h-full border-0 bg-[#080A0E]"
          />
        </div>
      </div>
    </div>
  );
};
