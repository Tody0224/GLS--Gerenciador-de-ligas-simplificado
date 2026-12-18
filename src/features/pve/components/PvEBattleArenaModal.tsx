import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { PvEActiveSession, PvEResultSummary } from '../../../domain/models/pve';
import { getDifficultyAccentClass } from '../../../domain/pveRules';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { GlsGeoLoader } from '../../../components/gls';

interface PvEBattleArenaModalProps {
  session: PvEActiveSession;
  authToken?: string;
  onClose: (forfeitIfActive: boolean) => void;
  onRetry: () => void;
  onBattleCompleted: () => void;
}

export const PvEBattleArenaModal: React.FC<PvEBattleArenaModalProps> = ({
  session,
  authToken,
  onClose,
  onRetry,
  onBattleCompleted,
}) => {
  const [isLoadingFrame, setIsLoadingFrame] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [resultSummary, setResultSummary] = useState<PvEResultSummary | null>(null);
  const [showSummaryOverlay, setShowSummaryOverlay] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const battleCompletedRef = useRef(false);
  const winAnimDoneRef = useRef(false);
  const pendingResultRef = useRef<PvEResultSummary | null>(null);
  const graceTimerRef = useRef<number | null>(null);

  useEscapeKey(true, () => {
    if (resultSummary) {
      onClose(false);
    } else {
      setConfirmExitOpen((prev) => !prev);
    }
  });

  useEffect(() => {
    setIsLoadingFrame(true);
    setConfirmExitOpen(false);
    setResultSummary(null);
    setShowSummaryOverlay(false);
    battleCompletedRef.current = false;
    winAnimDoneRef.current = false;
    pendingResultRef.current = null;
    if (graceTimerRef.current !== null) {
      window.clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }

    return () => {
      if (graceTimerRef.current !== null) {
        window.clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }
    };
  }, [session.sessionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'GLS_RESIZE_ARENA' }, '*');
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isExpanded]);

  const revealSummary = (summary: PvEResultSummary) => {
    setResultSummary(summary);
    setShowSummaryOverlay(true);
    onBattleCompleted();
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'SHOWDOWN_BATTLE_STARTED') {
        setIsLoadingFrame(false);
      } else if (event.data.type === 'SHOWDOWN_BATTLE_END') {
        winAnimDoneRef.current = true;
        if (pendingResultRef.current) {
          if (graceTimerRef.current !== null) {
            window.clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
          }
          const summary = pendingResultRef.current;
          pendingResultRef.current = null;
          revealSummary(summary);
        }
      } else if (event.data.type === 'GLS_CLOSE_ARENA') {
        onClose(!battleCompletedRef.current);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    const pollStatus = async () => {
      if (cancelled || battleCompletedRef.current) return;
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(
          `/api/pve/sessions/${encodeURIComponent(session.sessionId)}/status`,
          { headers }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!data?.ok || cancelled) return;

        if (data.isCompleted && data.resultSummary && !battleCompletedRef.current) {
          battleCompletedRef.current = true;
          const summary = data.resultSummary as PvEResultSummary;
          if (winAnimDoneRef.current) {
            revealSummary(summary);
          } else {
            pendingResultRef.current = summary;
            graceTimerRef.current = window.setTimeout(() => {
              graceTimerRef.current = null;
              if (cancelled || !pendingResultRef.current) return;
              const queued = pendingResultRef.current;
              pendingResultRef.current = null;
              revealSummary(queued);
            }, 2600);
          }
        }
      } catch {
        // Ignora erro transitório de polling
      }
    };

    const interval = window.setInterval(pollStatus, 1800);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [session.sessionId, authToken]);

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

  const handleRequestClose = () => {
    if (resultSummary) {
      onClose(false);
    } else {
      setConfirmExitOpen(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-0 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Arena PvE: ${session.playerAName} contra ${session.playerBName}`}
      data-testid="pve-arena-modal"
    >
      <div
        className={`relative flex flex-col bg-[#080A0E] border border-[#28313C] overflow-hidden shadow-2xl transition-all ${
          isExpanded
            ? 'w-screen h-screen rounded-none'
            : 'w-full h-full sm:w-[95vw] sm:max-w-[1260px] sm:h-[90vh] sm:rounded-md'
        }`}
      >
        {/* HUD superior discreto */}
        <header className="h-12 px-3 sm:px-4 bg-[#11151B] border-b border-[#28313C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Swords className="w-4 h-4 text-[#38C8E8] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-[#F0F2F5] truncate">
                {session.playerAName}{' '}
                <span className="text-[#8793A1] font-normal">vs</span>{' '}
                {session.playerBName}
              </div>
              <div className="text-[11px] font-mono text-[#8793A1] truncate">
                {session.formatLabel} ·{' '}
                <span className={getDifficultyAccentClass(session.difficulty)}>
                  IA {session.difficultyLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Ativar áudio da batalha' : 'Silenciar áudio da batalha'}
              className="p-2 rounded text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Restaurar tamanho da arena' : 'Expandir arena em tela cheia'}
              className="hidden sm:inline-flex p-2 rounded text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] transition-colors cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Sair da arena PvE"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold text-[#F0F2F5] bg-[#1A2029] border border-[#28313C] hover:border-red-500/50 hover:text-red-300 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{resultSummary ? 'Fechar' : 'Sair'}</span>
            </button>
          </div>
        </header>

        {/* Área do iframe Pokémon Showdown */}
        <div className="relative flex-1 bg-[#020617] min-h-0">
          {isLoadingFrame && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#080A0E]">
              <GlsGeoLoader />
              <div className="text-xs font-mono text-[#8793A1]">
                Conectando à arena Pokémon Showdown (IA pronta)...
              </div>
            </div>
          )}

          <iframe
            ref={iframeRef}
            key={session.sessionId}
            src={session.battleUrl}
            title={`Arena Pokémon Showdown PvE - ${session.title}`}
            className="w-full h-full border-0 block"
            onLoad={() => {
              window.setTimeout(() => setIsLoadingFrame(false), 600);
            }}
          />

          {/* Confirmação de desistência ao sair antes do fim */}
          {confirmExitOpen && !resultSummary && (
            <div className="absolute inset-0 z-20 bg-black/75 flex items-center justify-center p-4">
              <div className="w-full max-w-sm bg-[#11151B] border border-[#28313C] rounded p-5 space-y-4">
                <h3
                  className="text-base font-bold text-[#F0F2F5]"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Encerrar batalha em andamento?
                </h3>
                <p className="text-xs text-[#8793A1] leading-relaxed">
                  {session.mode === 'tower'
                    ? 'Sair agora conta como derrota e encerra a escalada atual da Torre Roguelike.'
                    : 'Sair agora encerra esta partida por desistência. Você poderá iniciar uma nova batalha quando quiser.'}
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmExitOpen(false)}
                    className="px-3.5 py-2 rounded text-xs font-semibold text-[#F0F2F5] bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] cursor-pointer"
                  >
                    Continuar Batalha
                  </button>
                  <button
                    type="button"
                    onClick={() => onClose(true)}
                    className="px-3.5 py-2 rounded text-xs font-semibold text-white bg-red-600 hover:bg-red-500 cursor-pointer"
                  >
                    Desistir e Sair
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Resumo Pós-Batalha (Streak Diário / Evoluções & Recompensa Roguelike) */}
          {showSummaryOverlay && resultSummary && (
            <div
              className="absolute inset-0 z-30 bg-[#080A0E]/90 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
              data-testid="pve-post-battle-summary"
            >
              <div className="w-full max-w-lg bg-[#11151B] border border-[#28313C] rounded overflow-hidden">
                <div
                  className="h-[2px] w-full"
                  style={{
                    background: resultSummary.playerWon ? 'var(--gls-rainbow)' : '#EF4444',
                  }}
                />
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {resultSummary.playerWon ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-400" />
                      )}
                      <h3
                        className="text-xl font-bold text-[#F0F2F5]"
                        style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                      >
                        {resultSummary.playerWon ? 'Vitória Confirmada' : 'Derrota na Arena'}
                      </h3>
                    </div>
                    <p className="text-xs text-[#8793A1]">
                      {resultSummary.title} ·{' '}
                      <span className="font-mono tabular-nums">
                        {resultSummary.turns} turnos
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">
                        {resultSummary.playerRemaining} Pokémon restantes
                      </span>
                    </p>
                  </div>

                  {/* Evoluções Roguelike ocorridas após a vitória */}
                  {resultSummary.mode === 'tower' &&
                    resultSummary.tower?.evolutions &&
                    resultSummary.tower.evolutions.length > 0 && (
                      <div className="border border-emerald-500/35 rounded bg-emerald-500/8 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <Sparkles className="w-4 h-4 text-emerald-400" />
                          <span>Evoluções na sua equipe!</span>
                        </div>
                        <div className="space-y-1 text-xs font-mono text-[#F0F2F5]">
                          {resultSummary.tower.evolutions.map((evo) => (
                            <div key={`${evo.lineId}-${evo.toSpecies}`}>
                              {evo.fromSpecies} → <span className="text-emerald-300 font-bold">{evo.toSpecies}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Atualizações de Streak / Torre */}
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {resultSummary.mode === 'daily' && (
                      <div className="inline-flex items-center gap-1.5 font-mono text-emerald-400">
                        <Flame className="w-4 h-4" />
                        <span>
                          Streak diário: {resultSummary.streak.currentStreak}d
                          {resultSummary.streak.incremented ? ' (+1 hoje!)' : ''}
                          {' · '}máx {resultSummary.streak.bestStreak}d
                        </span>
                      </div>
                    )}
                    {resultSummary.mode === 'tower' && resultSummary.tower?.clearedNow && (
                      <div className="inline-flex items-center gap-1.5 font-mono text-emerald-400">
                        <Trophy className="w-4 h-4" />
                        <span>
                          {resultSummary.tower.towerCompleted
                            ? 'Torre Roguelike conquistada por completo!'
                            : `Andar ${resultSummary.tower.floorNumber} vencido · 1 novo Pokémon disponível!`}
                        </span>
                      </div>
                    )}
                    {resultSummary.mode === 'tower' && !resultSummary.playerWon && (
                      <div className="text-red-300">
                        Sua escalada terminou no Andar {resultSummary.tower?.floorNumber ?? 1}. Inicie uma nova run na Torre Roguelike!
                      </div>
                    )}
                  </div>

                  {/* Ações finais */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#28313C]">
                    {resultSummary.mode === 'daily' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onClose(false)}
                          className="px-3.5 py-2 rounded text-xs font-semibold text-[#F0F2F5] bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] cursor-pointer"
                        >
                          Voltar ao Hub PvE
                        </button>
                        <button
                          type="button"
                          onClick={onRetry}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Jogar Novamente</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onClose(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] cursor-pointer"
                      >
                        <span>
                          {resultSummary.tower?.needsRewardDraft
                            ? 'Escolher Novo Pokémon'
                            : 'Voltar para a Torre'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
