import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  PvEFormat,
  PvERoguelikeChoice,
  PvERoguelikeMemberPreview,
  PvERoguelikeRole,
  PvERoguelikeRun,
  PvETowerSector,
  PvEWeeklyTowerInfo,
} from '../../../domain/models/pve';
import { getDifficultyAccentClass, getPvESpriteUrl } from '../../../domain/pveRules';
import { PvEPokemonStrip } from './PvEPokemonStrip';

interface BossTowerViewProps {
  sectors: PvETowerSector[];
  bestFloor: number;
  totalFloors: number;
  weekly?: PvEWeeklyTowerInfo;
  activeRun: PvERoguelikeRun | null;
  starting: boolean;
  mutatingRun: boolean;
  onStartRun: (format: PvEFormat) => void;
  onPickChoice: (params: {
    choiceId?: string;
    choiceIds?: string[];
    replaceIndex?: number;
    skip?: boolean;
  }) => void;
  onAbandonRun: () => void;
  onStartBattle: () => void;
}

const ROLE_LABELS: Record<PvERoguelikeRole, string> = {
  physical: 'Atacante Físico',
  special: 'Atacante Especial',
  bulky: 'Defensivo',
  support: 'Suporte',
};

const ROLE_COLORS: Record<PvERoguelikeRole, string> = {
  physical: 'text-orange-300 border-orange-500/35 bg-orange-500/10',
  special: 'text-sky-300 border-sky-500/35 bg-sky-500/10',
  bulky: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
  support: 'text-violet-300 border-violet-500/35 bg-violet-500/10',
};

function getStageLabel(member: PvERoguelikeMemberPreview): string {
  if (member.isFinalStage) return 'Final';
  if (member.stageIndex === 0) return 'Base';
  return 'Intermediário';
}

const SpriteBox: React.FC<{ dexNum: number; species: string; size?: 'sm' | 'md' }> = ({
  dexNum,
  species,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const url = failed ? null : getPvESpriteUrl(dexNum);
  const boxClass = size === 'sm' ? 'w-10 h-10' : 'w-14 h-14';

  return (
    <div
      className={`${boxClass} shrink-0 rounded bg-[#141A24] border border-[#222B36] flex items-center justify-center overflow-hidden`}
    >
      {url ? (
        <img
          src={url}
          alt={species}
          loading="lazy"
          className={`${boxClass} object-contain`}
          style={{ imageRendering: 'pixelated' }}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-mono text-xs font-semibold text-[#8793A1]">
          {species.slice(0, 3).toUpperCase()}
        </span>
      )}
    </div>
  );
};

const RoguelikeChoiceCard: React.FC<{
  choice: PvERoguelikeChoice;
  selected?: boolean;
  selectionOrder?: number | null;
  disabled?: boolean;
  actionLabel: string;
  onSelect: () => void;
}> = ({
  choice,
  selected = false,
  selectionOrder = null,
  disabled = false,
  actionLabel,
  onSelect,
}) => {
  const mon = choice.preview;

  return (
    <div
      className={`border rounded bg-[#0B0E14] p-4 flex flex-col justify-between gap-3.5 transition-colors ${
        selected
          ? 'border-[#38C8E8] bg-[#131C26]'
          : 'border-[#28313C] hover:border-[#3E4C5E]'
      }`}
    >
      <div className="space-y-3">
        {/* Topo: sprite + nome + estágio/papel */}
        <div className="flex items-start gap-3">
          <SpriteBox dexNum={mon.dexNum} species={mon.species} size="md" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <h3 className="text-sm font-bold text-[#F0F2F5] truncate">{mon.species}</h3>
              {selectionOrder ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#38C8E8] text-[#080A0E] font-mono text-[10px] font-bold shrink-0">
                  <Check className="w-3 h-3" />
                  <span>#{selectionOrder}</span>
                </span>
              ) : (
                <span className="font-mono text-[10px] uppercase text-[#8793A1] shrink-0">
                  {getStageLabel(mon)}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono text-[#8793A1]">
              {mon.types.join(' / ')}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span
                className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono ${ROLE_COLORS[mon.role]}`}
              >
                {ROLE_LABELS[mon.role]}
              </span>
              {mon.nextEvolutionSpecies && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300">
                  <Sparkles className="w-3 h-3" />
                  <span>→ {mon.nextEvolutionSpecies}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Build individual coerente */}
        <div className="border-t border-[#1D2430] pt-2.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
            <span className="text-[#8793A1]">Item</span>
            <span className="font-mono truncate">{mon.item || '—'}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
            <span className="text-[#8793A1]">Habilidade</span>
            <span className="font-mono truncate">{mon.ability || '—'}</span>
          </div>
          {mon.teraType && (
            <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
              <span className="text-[#8793A1]">Tera</span>
              <span className="font-mono">{mon.teraType}</span>
            </div>
          )}
        </div>

        {/* 4 golpes */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          {mon.moves.map((mv) => (
            <div
              key={mv}
              className="px-2 py-1 rounded bg-[#141A24] border border-[#222B36] text-[10px] font-mono text-[#D7DFE8] truncate"
              title={mv}
            >
              {mv}
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onSelect}
        aria-pressed={selectionOrder !== null ? selected : undefined}
        className={`w-full py-2 px-3 rounded text-xs font-semibold transition-colors cursor-pointer ${
          selected
            ? 'bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0]'
            : 'bg-[#1A2029] text-[#F0F2F5] border border-[#28313C] hover:border-[#38C8E8] hover:text-[#38C8E8]'
        } disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        {actionLabel}
      </button>
    </div>
  );
};

export const BossTowerView: React.FC<BossTowerViewProps> = ({
  sectors,
  bestFloor,
  totalFloors,
  weekly,
  activeRun,
  starting,
  mutatingRun,
  onStartRun,
  onPickChoice,
  onAbandonRun,
  onStartBattle,
}) => {
  const [newRunFormat, setNewRunFormat] = useState<PvEFormat>(activeRun?.format || 'singles');
  const [showPartyMoves, setShowPartyMoves] = useState(false);
  const [pendingSwapChoiceId, setPendingSwapChoiceId] = useState<string | null>(null);
  const [selectedStarterIds, setSelectedStarterIds] = useState<string[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setSelectedStarterIds([]);
    setPendingSwapChoiceId(null);
  }, [activeRun?.runId, activeRun?.phase]);

  // ==========================================================
  // TELA INICIAL (SEM RUN ATIVA) OU FIM DE RUN (DERROTA/VITÓRIA)
  // ==========================================================
  if (!activeRun || activeRun.phase === 'defeated' || activeRun.phase === 'victory') {
    const isEndedRun = Boolean(activeRun);
    const isVictory = activeRun?.phase === 'victory';

    return (
      <section className="gls-panel overflow-hidden">
        <div
          className="h-[2px] w-full"
          style={{ background: isEndedRun && !isVictory ? '#EF4444' : 'var(--gls-rainbow)' }}
        />

        <div className="p-5 sm:p-7 space-y-6">
          {/* Resultado se a run anterior terminou */}
          {isEndedRun && activeRun && (
            <div
              className={`rounded border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isVictory
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-red-500/35 bg-red-500/8'
              }`}
            >
              <div className="flex items-start gap-3">
                {isVictory ? (
                  <Trophy className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#F0F2F5]">
                    {isVictory
                      ? 'Torre Roguelike Conquistada!'
                      : `Escalada encerrada no Andar ${activeRun.currentFloor}`}
                  </div>
                  <div className="text-xs text-[#C3CCD6]">
                    Você venceu{' '}
                    <span className="font-mono font-semibold text-[#F0F2F5]">
                      {activeRun.floorsCleared}/{totalFloors}
                    </span>{' '}
                    andares em {activeRun.formatLabel} · Recorde pessoal:{' '}
                    <span className="font-mono font-semibold text-[#38C8E8]">
                      {bestFloor}/{totalFloors}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Faixa da Rotação Semanal da Torre */}
          {weekly && (
            <div className="rounded border border-[#38C8E8]/30 bg-[#0B0E14] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="w-4 h-4 text-[#38C8E8] shrink-0" />
                <span className="font-mono font-semibold text-[#38C8E8]">
                  Semana {String(weekly.weekNumber).padStart(2, '0')} ({weekly.dateRangeLabel})
                </span>
                <span className="text-[#6E7C8C]" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[#F0F2F5]">{weekly.themeName}</span>
              </div>
              <span className="font-mono text-[11px] text-[#8793A1] shrink-0">
                {weekly.resetLabel}
              </span>
            </div>
          )}

          {/* Apresentação + seletor de formato */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#38C8E8]">
                Torre Roguelike Semanal · Random Seletivo & Evolução
              </div>
              <h2
                className="text-2xl font-bold text-[#F0F2F5] tracking-tight"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Suba a Torre da Semana evoluindo sua equipe do zero
              </h2>
              <p className="text-sm text-[#8793A1] leading-relaxed">
                Comece escolhendo 4 entre 6 Pokémon Base sorteados aleatoriamente para sua conta. A
                cada vitória, seus Pokémon evoluem automaticamente e você recruta +1 Pokémon entre 3
                opções de random seletivo. Os chefes e elencos da Torre trocam toda segunda-feira.
              </p>
            </div>

            <div className="shrink-0 bg-[#0B0E14] border border-[#28313C] rounded p-3.5 min-w-[200px] space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8793A1]">
                Recorde Pessoal
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#38C8E8] flex items-center gap-2">
                <Trophy className="w-5 h-5" />
                <span>
                  {bestFloor}/{totalFloors}
                </span>
              </div>
              <div className="text-[11px] text-[#8793A1]">andares concluídos</div>
            </div>
          </div>

          {/* 3 regras-chave compactas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="border border-[#28313C] rounded bg-[#0B0E14] p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F0F2F5]">1. Draft Inicial 4 de 6 Base</div>
              <p className="text-xs text-[#8793A1] leading-relaxed">
                Escolha 4 entre 6 Pokémon Base sorteados para você. A subida começa 4v4, vai para 5v5
                no Andar 2 e chega a 6v6 no Andar 3.
              </p>
            </div>
            <div className="border border-[#28313C] rounded bg-[#0B0E14] p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F0F2F5]">2. Evolução Automática</div>
              <p className="text-xs text-[#8793A1] leading-relaxed">
                Conforme vence andares, seus Pokémon evoluem de Base → Intermediário → Final com
                golpes e itens atualizados.
              </p>
            </div>
            <div className="border border-[#28313C] rounded bg-[#0B0E14] p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F0F2F5]">
                3. Recrutamento & Rotação Semanal
              </div>
              <p className="text-xs text-[#8793A1] leading-relaxed">
                Após cada vitória, recrute +1 Pokémon entre 3 opções aleatórias. Toda segunda-feira
                a Torre renova chefes e escalações.
              </p>
            </div>
          </div>

          {/* Se a run anterior terminou, mostra a equipe final */}
          {isEndedRun && activeRun && activeRun.party.length > 0 && (
            <div className="space-y-2 border-t border-[#28313C] pt-4">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                Equipe da Escalada Anterior
              </div>
              <PvEPokemonStrip pokemon={activeRun.party} />
            </div>
          )}

          {/* Setores da Torre */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-[#28313C] pt-4">
            {sectors.map((sector) => (
              <div
                key={sector.id}
                className="border border-[#222B36] rounded bg-[#0F131A] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F0F2F5] truncate">{sector.name}</div>
                  <div className="text-[11px] font-mono text-[#8793A1]">
                    Andares {sector.floorsRange[0]}–{sector.floorsRange[1]}
                  </div>
                </div>
                <span className={`font-mono text-[11px] shrink-0 ${getDifficultyAccentClass(sector.difficulty)}`}>
                  {sector.difficulty === 'master'
                    ? 'Mestre'
                    : sector.difficulty === 'advanced'
                      ? 'Avançado'
                      : 'Tático'}
                </span>
              </div>
            ))}
          </div>

          {/* Escolha de formato + botão Iniciar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#28313C] pt-5">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                Formato da Run
              </span>
              <div
                className="inline-grid grid-cols-2 border border-[#28313C] rounded bg-[#0B0E14] p-0.5"
                role="tablist"
                aria-label="Formato da Torre Roguelike"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={newRunFormat === 'singles'}
                  onClick={() => setNewRunFormat('singles')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                    newRunFormat === 'singles'
                      ? 'bg-[#1A2029] text-[#F0F2F5] border border-[#38C8E8]/50'
                      : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                  }`}
                >
                  Singles
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={newRunFormat === 'doubles'}
                  onClick={() => setNewRunFormat('doubles')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                    newRunFormat === 'doubles'
                      ? 'bg-[#1A2029] text-[#F0F2F5] border border-[#38C8E8]/50'
                      : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                  }`}
                >
                  Doubles (VGC)
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={mutatingRun}
              onClick={() => onStartRun(newRunFormat)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded text-sm font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-60"
            >
              {mutatingRun ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Gerando Iniciais...</span>
                </>
              ) : (
                <>
                  <Swords className="w-4 h-4" />
                  <span>
                    {isEndedRun ? 'Nova Escalada Roguelike' : 'Iniciar Escalada Roguelike'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    );
  }

  // ==========================================================
  // FASE 1: DRAFT INICIAL (ESCOLHER 4 DE 6 POKÉMON BASE)
  // ==========================================================
  if (activeRun.phase === 'drafting_starter') {
    const starterTarget = activeRun.starterTarget || 4;
    const poolSize = activeRun.pendingChoices.length;
    const isComplete = selectedStarterIds.length === starterTarget;

    const toggleStarter = (choiceId: string) => {
      setSelectedStarterIds((prev) => {
        if (prev.includes(choiceId)) {
          return prev.filter((id) => id !== choiceId);
        }
        if (prev.length >= starterTarget) {
          return prev;
        }
        return [...prev, choiceId];
      });
    };

    return (
      <section className="gls-panel overflow-hidden">
        <div className="h-[2px] w-full" style={{ background: 'var(--gls-rainbow)' }} />

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#28313C] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.08em] text-[#38C8E8]">
                <span>
                  Torre Roguelike · {activeRun.formatLabel} · Draft Inicial ({selectedStarterIds.length}/
                  {starterTarget})
                </span>
                {weekly && (
                  <>
                    <span className="text-[#6E7C8C]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#8793A1]">
                      Semana {String(weekly.weekNumber).padStart(2, '0')}
                    </span>
                  </>
                )}
              </div>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#F0F2F5]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Escolha {starterTarget} de {poolSize} Pokémon Base para iniciar
              </h2>
              <p className="text-xs text-[#8793A1]">
                Pool sorteado aleatoriamente para a sua conta. Seus {starterTarget} escolhidos
                começam no Andar 1 (4v4) e evoluem conforme você vence andares.
              </p>
            </div>

            <button
              type="button"
              disabled={mutatingRun}
              onClick={onAbandonRun}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#8793A1] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#3E4C5E] self-start cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Cancelar Run</span>
            </button>
          </div>

          {/* Barra de progresso e confirmação do Draft 4 de 6 */}
          <div className="rounded border border-[#28313C] bg-[#0B0E14] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-mono font-bold tabular-nums text-[#38C8E8]">
                Selecionados: {selectedStarterIds.length}/{starterTarget}
              </span>
              <span className="text-[#6E7C8C]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#8793A1]">
                {isComplete
                  ? 'Equipe inicial pronta! Confirme para entrar no Andar 1.'
                  : `Selecione mais ${starterTarget - selectedStarterIds.length} ${
                      starterTarget - selectedStarterIds.length === 1 ? 'Pokémon' : 'Pokémon'
                    }.`}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedStarterIds.length > 0 && (
                <button
                  type="button"
                  disabled={mutatingRun}
                  onClick={() => setSelectedStarterIds([])}
                  className="px-3 py-2 rounded text-xs font-medium text-[#8793A1] bg-[#141A24] border border-[#28313C] hover:text-[#F0F2F5] cursor-pointer"
                >
                  Limpar
                </button>
              )}
              <button
                type="button"
                disabled={!isComplete || mutatingRun}
                onClick={() => onPickChoice({ choiceIds: selectedStarterIds })}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {mutatingRun ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Confirmando...</span>
                  </>
                ) : (
                  <>
                    <Swords className="w-3.5 h-3.5" />
                    <span>Confirmar {starterTarget} Iniciais e Ir ao Andar 1</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Grade 3x2 com os 6 Pokémon Base sorteados */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeRun.pendingChoices.map((choice) => {
              const orderIdx = selectedStarterIds.indexOf(choice.choiceId);
              const isSelected = orderIdx !== -1;
              const isLimitReached = !isSelected && selectedStarterIds.length >= starterTarget;
              return (
                <RoguelikeChoiceCard
                  key={choice.choiceId}
                  choice={choice}
                  selected={isSelected}
                  selectionOrder={isSelected ? orderIdx + 1 : null}
                  disabled={mutatingRun || isLimitReached}
                  actionLabel={
                    isSelected
                      ? `Remover ${choice.preview.species}`
                      : `Selecionar ${choice.preview.species}`
                  }
                  onSelect={() => toggleStarter(choice.choiceId)}
                />
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // ==========================================================
  // FASE 2: RECOMPENSA PÓS-VITÓRIA (EVOLUÇÕES + DRAFT DE +1 POKÉMON)
  // ==========================================================
  if (activeRun.phase === 'reward_draft') {
    const isPartyFull = activeRun.party.length >= 6;
    const selectedChoice = activeRun.pendingChoices.find(
      (c) => c.choiceId === pendingSwapChoiceId
    );

    return (
      <section className="gls-panel overflow-hidden">
        <div className="h-[2px] w-full" style={{ background: 'var(--gls-rainbow)' }} />

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#28313C] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  ANDAR {activeRun.floorsCleared} VENCIDO · PRÓXIMO: ANDAR {activeRun.currentFloor}/
                  {activeRun.totalFloors}
                </span>
              </div>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#F0F2F5]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Recrute +1 Pokémon (Random Seletivo)
              </h2>
              <p className="text-xs text-[#8793A1]">
                {isPartyFull
                  ? 'Sua equipe já tem 6 Pokémon. Escolha um reforço para substituir alguém ou mantenha sua equipe atual.'
                  : `Escolha 1 das 3 opções balanceadas para expandir sua equipe (${activeRun.party.length} → ${activeRun.party.length + 1}/6).`}
              </p>
            </div>

            {isPartyFull && (
              <button
                type="button"
                disabled={mutatingRun}
                onClick={() => {
                  setPendingSwapChoiceId(null);
                  onPickChoice({ skip: true });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold text-[#F0F2F5] bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8] shrink-0 cursor-pointer"
              >
                <span>Manter equipe atual</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Banner de evoluções ocorridas nesta vitória */}
          {activeRun.lastEvolutions.length > 0 && (
            <div className="rounded border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>Evolução automática:</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[#F0F2F5]">
                {activeRun.lastEvolutions.map((evo) => (
                  <span key={`${evo.lineId}-${evo.toSpecies}`}>
                    {evo.fromSpecies} →{' '}
                    <strong className="text-emerald-300">{evo.toSpecies}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 3 cards de random seletivo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {activeRun.pendingChoices.map((choice) => (
              <RoguelikeChoiceCard
                key={choice.choiceId}
                choice={choice}
                selected={pendingSwapChoiceId === choice.choiceId}
                disabled={mutatingRun}
                actionLabel={
                  isPartyFull
                    ? pendingSwapChoiceId === choice.choiceId
                      ? 'Selecionado — escolha quem sai abaixo'
                      : `Substituir por ${choice.preview.species}`
                    : `Adicionar ${choice.preview.species}`
                }
                onSelect={() => {
                  if (isPartyFull) {
                    setPendingSwapChoiceId(choice.choiceId);
                  } else {
                    onPickChoice({ choiceId: choice.choiceId });
                  }
                }}
              />
            ))}
          </div>

          {/* Seletor de slot para troca quando equipe já está cheia (6/6) */}
          {isPartyFull && selectedChoice && (
            <div className="border border-[#38C8E8]/45 rounded bg-[#0F1620] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#F0F2F5]">
                Trocar qual Pokémon da equipe por{' '}
                <span className="text-[#38C8E8]">{selectedChoice.preview.species}</span>?
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeRun.party.map((mon, idx) => (
                  <button
                    key={`${mon.lineId}-${idx}`}
                    type="button"
                    disabled={mutatingRun}
                    onClick={() => {
                      const chosenId = selectedChoice.choiceId;
                      setPendingSwapChoiceId(null);
                      onPickChoice({ choiceId: chosenId, replaceIndex: idx });
                    }}
                    className="border border-[#28313C] hover:border-red-400/70 bg-[#0B0E14] rounded px-2.5 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
                  >
                    <SpriteBox dexNum={mon.dexNum} species={mon.species} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#F0F2F5] truncate">
                        {mon.species}
                      </div>
                      <div className="text-[10px] font-mono text-red-300">Substituir</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Resumo da equipe atual */}
          <div className="space-y-2 border-t border-[#28313C] pt-4">
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
              Sua Equipe Atual ({activeRun.party.length}/6)
            </div>
            <PvEPokemonStrip pokemon={activeRun.party} />
          </div>
        </div>
      </section>
    );
  }

  // ==========================================================
  // FASE 3: PRONTO PARA DESAFIAR O ANDAR ATUAL
  // ==========================================================
  const boss = activeRun.currentBoss;
  const progressPercent = Math.round((activeRun.floorsCleared / activeRun.totalFloors) * 100);

  return (
    <div className="space-y-4">
      {/* Barra superior da Run Roguelike */}
      <section className="gls-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#38C8E8]">
              <span>
                ANDAR {String(activeRun.currentFloor).padStart(2, '0')}/{activeRun.totalFloors}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeRun.formatLabel}</span>
              {boss && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={getDifficultyAccentClass(boss.difficulty)}>
                    IA {boss.difficultyLabel}
                  </span>
                </>
              )}
            </div>
            <div className="text-xs text-[#8793A1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {boss ? `${boss.sectorName} · ${activeRun.floorsCleared} vitórias nesta run` : ''}
              </span>
              {weekly && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#6E7C8C]">
                    Semana {String(weekly.weekNumber).padStart(2, '0')} ({weekly.dateRangeLabel}) ·{' '}
                    {weekly.themeName}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#1A2029] border border-[#28313C] cursor-pointer"
                >
                  Manter Run
                </button>
                <button
                  type="button"
                  disabled={mutatingRun}
                  onClick={() => {
                    setConfirmReset(false);
                    onAbandonRun();
                  }}
                  className="px-2.5 py-1.5 rounded text-xs font-semibold text-white bg-red-600 hover:bg-red-500 cursor-pointer"
                >
                  Confirmar Reinício
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={mutatingRun || starting}
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#8793A1] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#3E4C5E] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reiniciar Run</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de progresso dos 15 andares */}
        <div className="w-full h-1.5 bg-[#0B0E14] border border-[#222B36] rounded overflow-hidden">
          <div
            className="h-full bg-[#38C8E8] transition-all"
            style={{ width: `${Math.max(4, progressPercent)}%` }}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna esquerda: Sua Equipe Roguelike com status de evolução */}
        <section className="lg:col-span-7 gls-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#28313C] pb-3">
            <div>
              <h2
                className="text-base font-bold text-[#F0F2F5]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Sua Equipe Roguelike ({activeRun.party.length}/6)
              </h2>
              <p className="text-xs text-[#8793A1]">
                Cada vitória evolui sua equipe e libera +1 Pokémon novo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPartyMoves((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium text-[#38C8E8] bg-[#0B0E14] border border-[#28313C] hover:border-[#38C8E8]/60 shrink-0 cursor-pointer"
            >
              {showPartyMoves ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPartyMoves ? 'Ocultar golpes' : 'Ver golpes'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activeRun.party.map((mon, idx) => (
              <div
                key={`${mon.lineId}-${idx}`}
                className="border border-[#28313C] bg-[#0B0E14] rounded p-3 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <SpriteBox dexNum={mon.dexNum} species={mon.species} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-[#F0F2F5] truncate">
                        {mon.species}
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase shrink-0 ${
                          mon.isFinalStage ? 'text-[#38C8E8]' : 'text-[#8793A1]'
                        }`}
                      >
                        {getStageLabel(mon)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#8793A1]">
                      {mon.types.join(' / ')}
                    </div>
                    <div className="text-[10px] mt-1">
                      {mon.nextEvolutionSpecies ? (
                        <span className="inline-flex items-center gap-1 font-mono text-emerald-300">
                          <Sparkles className="w-3 h-3" />
                          <span>
                            Evolui → {mon.nextEvolutionSpecies}
                            {typeof mon.battlesUntilEvolution === 'number' &&
                            mon.battlesUntilEvolution > 0
                              ? ` (em ${mon.battlesUntilEvolution} ${
                                  mon.battlesUntilEvolution === 1 ? 'vitória' : 'vitórias'
                                })`
                              : ' (próxima vitória)'}
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono text-[#6E7C8C]">Forma final atingida</span>
                      )}
                    </div>
                  </div>
                </div>

                {showPartyMoves && (
                  <div className="border-t border-[#1D2430] pt-2 space-y-1 text-[10px] font-mono">
                    <div className="text-[#8793A1] truncate">
                      {mon.item || 'Sem item'} · {mon.ability || '—'}
                    </div>
                    <div className="space-y-0.5 leading-tight text-[#C3CCD6]" title={mon.moves.join(' / ')}>
                      {mon.moves.map((mv) => (
                        <div key={mv} className="truncate">• {mv}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Coluna direita: Chefe do Andar Atual */}
        {boss && (
          <section className="lg:col-span-5 gls-panel overflow-hidden">
            {boss.isMilestone && (
              <div className="h-[2px] w-full" style={{ background: 'var(--gls-rainbow)' }} />
            )}
            <div className="p-5 space-y-4">
              <div className="border-b border-[#28313C] pb-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8793A1]">
                  <span>CHEFE DO ANDAR {String(boss.floor).padStart(2, '0')}</span>
                  <span>{boss.teamSize} Pokémon</span>
                </div>
                <h2
                  className="text-xl font-bold text-[#F0F2F5] flex items-center gap-2"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  <span>{boss.bossName}</span>
                  {boss.isMilestone && <Crown className="w-4 h-4 text-amber-400" />}
                </h2>
                <p className="text-xs text-[#8793A1]">{boss.bossTitle}</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                    Elenco do Chefe
                  </div>
                  <span className="text-[11px] font-mono text-[#6E7C8C]">Global da Semana</span>
                </div>
                <PvEPokemonStrip pokemon={boss.preview} columns={2} />
              </div>

              <div className="border-t border-[#28313C] pt-4 space-y-3">
                <div className="text-xs text-[#8793A1]">
                  Batalha {activeRun.party.length}v{boss.teamSize} · derrota encerra a run atual.
                </div>
                <button
                  type="button"
                  disabled={starting || mutatingRun}
                  onClick={onStartBattle}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded text-sm font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {starting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Abrindo Arena...</span>
                    </>
                  ) : (
                    <>
                      <Swords className="w-4 h-4" />
                      <span>Desafiar Andar {boss.floor}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
