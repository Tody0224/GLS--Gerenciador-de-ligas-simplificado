import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  X,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Eye,
  MessageSquare,
  Send,
  Users,
  Clock,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { SeriesFormat } from '../../../domain/models/tournament';

interface BattleStatusSnapshot {
  isCompleted: boolean;
  scoreA: number;
  scoreB: number;
  winnerId: string | null;
  lastGameWinnerId: string | null;
  battleRoomId?: string | null;
  gameNumber?: number;
  playerAReady?: boolean;
  playerBReady?: boolean;
  bothPlayersReady?: boolean;
}

interface MatchChatMessage {
  id: string;
  userId: string;
  username: string;
  role: 'playerA' | 'playerB' | 'organizer' | 'spectator';
  text: string;
  createdAt: string;
}

interface ShowdownBattleModalProps {
  isOpen: boolean;
  tournamentId: string;
  matchId: string;
  battleUrl: string;
  mode: 'player' | 'spectator';
  currentUserId: string;
  currentUsername: string;
  isOrganizer: boolean;
  playerAName: string;
  playerBName: string;
  seriesFormat: SeriesFormat;
  initialScoreA: number;
  initialScoreB: number;
  onClose: () => void;
  onSyncRequired: () => Promise<void> | void;
  onNextGameReady?: () => Promise<void> | void;
}

export const ShowdownBattleModal: React.FC<ShowdownBattleModalProps> = ({
  isOpen,
  tournamentId,
  matchId,
  battleUrl,
  mode,
  currentUserId,
  currentUsername,
  isOrganizer,
  playerAName,
  playerBName,
  seriesFormat,
  initialScoreA,
  initialScoreB,
  onClose,
  onSyncRequired,
  onNextGameReady,
}) => {
  const [isLoadingFrame, setIsLoadingFrame] = useState(true);
  const [scoreA, setScoreA] = useState(initialScoreA);
  const [scoreB, setScoreB] = useState(initialScoreB);
  const [seriesFinished, setSeriesFinished] = useState(false);
  const [gameEndedBanner, setGameEndedBanner] = useState<string | null>(null);

  const [playerAReady, setPlayerAReady] = useState(false);
  const [playerBReady, setPlayerBReady] = useState(false);
  const [bothPlayersReady, setBothPlayersReady] = useState(false);
  const [liveBattleRoomId, setLiveBattleRoomId] = useState<string | null>(null);
  const [gameNumber, setGameNumber] = useState(initialScoreA + initialScoreB + 1);

  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [chatMessages, setChatMessages] = useState<MatchChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastKnownTotalGamesRef = useRef(initialScoreA + initialScoreB);
  const lastChatCountRef = useRef(0);

  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    setIsLoadingFrame(true);
    setScoreA(initialScoreA);
    setScoreB(initialScoreB);
    setSeriesFinished(false);
    setGameEndedBanner(null);
    setLiveBattleRoomId(null);
    setGameNumber(initialScoreA + initialScoreB + 1);
    lastKnownTotalGamesRef.current = initialScoreA + initialScoreB;
  }, [battleUrl, initialScoreA, initialScoreB]);

  useEffect(() => {
    if (isChatOpen) {
      setUnreadCount(0);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isChatOpen, chatMessages.length]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'GLS_RESIZE_ARENA' },
        '*'
      );
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isChatOpen, isExpanded]);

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
    if (!isOpen || !tournamentId || !matchId) return;

    let cancelled = false;

    const checkMatchStatus = async () => {
      try {
        const query =
          mode === 'player' && currentUserId
            ? `?userId=${encodeURIComponent(currentUserId)}`
            : '';
        const res = await fetch(
          `/api/tournaments/${tournamentId}/matches/${matchId}/battle/status${query}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { ok?: boolean } & BattleStatusSnapshot;
        if (!data.ok || cancelled) return;

        setScoreA(data.scoreA);
        setScoreB(data.scoreB);
        if (typeof data.gameNumber === 'number') setGameNumber(data.gameNumber);
        setPlayerAReady(Boolean(data.playerAReady));
        setPlayerBReady(Boolean(data.playerBReady));

        const readyNow = Boolean(data.bothPlayersReady);
        setBothPlayersReady(readyNow);

        if (readyNow && iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            { type: 'GLS_BOTH_PLAYERS_READY' },
            '*'
          );
        }

        if (data.battleRoomId) {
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
        } else {
          setLiveBattleRoomId(null);
        }

        const totalGames = data.scoreA + data.scoreB;
        if (totalGames > lastKnownTotalGamesRef.current) {
          lastKnownTotalGamesRef.current = totalGames;
          await onSyncRequired();

          if (data.isCompleted) {
            setSeriesFinished(true);
            setGameEndedBanner('Série concluída! Placar atualizado automaticamente.');
          } else {
            setGameEndedBanner(
              mode === 'player'
                ? `Game ${totalGames} concluído (${data.scoreA} × ${data.scoreB}). Clique em "Próximo Game (${seriesFormat})" para continuar!`
                : `Game ${totalGames} concluído (${data.scoreA} × ${data.scoreB}). Aguardando os jogadores iniciarem o próximo game...`
            );
          }
        }
      } catch {
        // Ignora falhas momentâneas de rede durante polling
      }
    };

    const fetchChat = async () => {
      try {
        const res = await fetch(
          `/api/tournaments/${tournamentId}/matches/${matchId}/battle/chat`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          ok?: boolean;
          messages?: MatchChatMessage[];
        };
        if (!data.ok || !Array.isArray(data.messages) || cancelled) return;

        setChatMessages(data.messages);
        if (data.messages.length > lastChatCountRef.current) {
          const diff = data.messages.length - lastChatCountRef.current;
          lastChatCountRef.current = data.messages.length;
          if (!isChatOpen) {
            setUnreadCount((prev) => prev + diff);
          }
        }
      } catch {
        // Ignora falhas momentâneas
      }
    };

    const handlePostMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SHOWDOWN_BATTLE_END') {
        void checkMatchStatus();
      }
    };

    void checkMatchStatus();
    void fetchChat();

    window.addEventListener('message', handlePostMessage);
    const pollTimer = window.setInterval(() => {
      void checkMatchStatus();
      void fetchChat();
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
    mode,
    currentUserId,
    seriesFormat,
    onSyncRequired,
    isChatOpen,
  ]);

  const handleCloseModal = () => {
    if (mode === 'player' && currentUserId && tournamentId && matchId) {
      void fetch(
        `/api/tournaments/${tournamentId}/matches/${matchId}/battle/leave`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUserId, gameNumber }),
        }
      ).catch(() => {});
    }
    onClose();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || isSendingChat) return;

    setIsSendingChat(true);
    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/matches/${matchId}/battle/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUserId,
            username: currentUsername || (isOrganizer ? 'Organizador' : 'Treinador'),
            text: trimmed,
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        message?: MatchChatMessage;
      };
      if (res.ok && data.ok && data.message) {
        setChatInput('');
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === data.message!.id)) return prev;
          const next = [...prev, data.message!];
          lastChatCountRef.current = next.length;
          return next;
        });
      }
    } finally {
      setIsSendingChat(false);
    }
  };

  if (!isOpen) return null;

  const showWaitingLobby =
    !seriesFinished &&
    !liveBattleRoomId &&
    (mode === 'spectator' || !bothPlayersReady);

  const getRoleBadge = (role: MatchChatMessage['role']) => {
    switch (role) {
      case 'playerA':
        return (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-700/60">
            Jogador A
          </span>
        );
      case 'playerB':
        return (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60">
            Jogador B
          </span>
        );
      case 'organizer':
        return (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">
            Organizador
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
            Espectador
          </span>
        );
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm ${
        isExpanded ? 'p-0' : 'p-1.5 sm:p-3'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Arena Showdown: ${playerAName} vs ${playerBName}`}
    >
      <div
        className={`relative flex flex-col bg-slate-900 shadow-2xl overflow-hidden transition-all ${
          isExpanded
            ? 'w-screen h-screen max-w-none rounded-none border-0'
            : 'w-[98vw] max-w-[1680px] h-[94vh] sm:h-[95vh] rounded-2xl border border-slate-700'
        }`}
      >
        {/* Cabeçalho da Arena */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                mode === 'spectator'
                  ? 'bg-emerald-600/20 border-emerald-500/40'
                  : 'bg-indigo-600/20 border-indigo-500/40'
              }`}
            >
              {mode === 'spectator' ? (
                <Eye className="w-4 h-4 text-emerald-400" />
              ) : (
                <Swords className="w-4 h-4 text-indigo-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-white">
                <span className="truncate">{playerAName}</span>
                <span className="px-2 py-0.5 rounded bg-slate-800 font-mono text-indigo-300">
                  {scoreA} × {scoreB}
                </span>
                <span className="truncate">{playerBName}</span>
                <span className="text-[11px] font-semibold text-slate-400">
                  ({seriesFormat} • Game {gameNumber})
                </span>
                {mode === 'spectator' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-600/60 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    <Eye className="w-3 h-3" />
                    Modo Espectador
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {mode === 'spectator'
                  ? 'Assistindo partida ao vivo • O placar é sincronizado automaticamente'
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Próximo Game ({seriesFormat})</span>
                </button>
              )}

            <button
              type="button"
              onClick={handleToggleMute}
              title={isMuted ? 'Ativar som da arena' : 'Silenciar som da arena'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                isMuted
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  : 'bg-indigo-600/20 border-indigo-500/60 text-indigo-200'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-indigo-300" />
              )}
              <span className="hidden sm:inline">
                {isMuted ? 'Sem Som' : 'Com Som'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              title={isExpanded ? 'Restaurar tamanho da janela' : 'Expandir para tela inteira'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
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

            <button
              type="button"
              onClick={() => setIsChatOpen((prev) => !prev)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                isChatOpen
                  ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-200'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Chat</span>
              {unreadCount > 0 && !isChatOpen && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleCloseModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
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
              seriesFinished
                ? 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
                : 'bg-indigo-950/90 border-indigo-700 text-indigo-200'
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
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                Voltar ao Torneio
              </button>
            )}
          </div>
        )}

        {/* Área Principal: Arena Showdown + Chat Integrado */}
        <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row bg-slate-950">
          {/* Viewport da Batalha */}
          <div className="relative flex-1 min-h-0 h-full bg-slate-950">
            {isLoadingFrame && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400 bg-slate-950">
                <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
                <span>Conectando à arena do Pokémon Showdown...</span>
              </div>
            )}

            {/* Tela de Espera até os DOIS participantes clicarem para jogar */}
            {!isLoadingFrame && showWaitingLobby && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/95">
                <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-5 shadow-2xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {mode === 'spectator'
                          ? 'Aguardando Início da Batalha'
                          : 'Sala de Preparação da Partida'}
                      </h3>
                      <p className="text-xs text-slate-400">
                        A batalha começa automaticamente quando os dois participantes clicarem para jogar.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      className={`rounded-xl border p-3.5 space-y-1.5 ${
                        playerAReady
                          ? 'bg-emerald-950/30 border-emerald-600/60'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-white truncate">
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
                          <span>Aguardando clicar...</span>
                        </div>
                      )}
                    </div>

                    <div
                      className={`rounded-xl border p-3.5 space-y-1.5 ${
                        playerBReady
                          ? 'bg-emerald-950/30 border-emerald-600/60'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-white truncate">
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
                          <span>Aguardando clicar...</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                    <span>
                      {bothPlayersReady
                        ? 'Ambos prontos! Iniciando sala de batalha...'
                        : 'Use o chat ao lado para conversar enquanto o outro treinador entra na arena.'}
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
              className="w-full h-full border-0 bg-slate-950"
              allow="autoplay"
            />
          </div>

          {/* Painel Lateral de Chat da Partida (Jogadores + Espectadores) */}
          {isChatOpen && (
            <aside className="w-full lg:w-72 xl:w-80 h-52 lg:h-full flex flex-col bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 shrink-0">
              <div className="px-3.5 py-2.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-bold text-white">
                    Chat da Partida
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  Jogadores e Espectadores
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                {chatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-slate-500">
                    <p>Nenhuma mensagem ainda.</p>
                    <p className="text-[11px] mt-1">
                      Converse com seu oponente ou espectadores por aqui!
                    </p>
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isMine = msg.userId === currentUserId;
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl p-2.5 text-xs space-y-1 border ${
                          isMine
                            ? 'bg-indigo-950/35 border-indigo-800/60'
                            : 'bg-slate-950/90 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold text-white truncate">
                              {msg.username}
                            </span>
                            {getRoleBadge(msg.role)}
                          </div>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-slate-200 break-words leading-relaxed">
                          {msg.text}
                        </p>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="p-2.5 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Enviar mensagem na sala..."
                  maxLength={400}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isSendingChat}
                  title="Enviar mensagem"
                  className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white shrink-0 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};

