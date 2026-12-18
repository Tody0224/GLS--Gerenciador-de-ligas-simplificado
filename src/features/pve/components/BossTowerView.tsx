import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Eye,
  EyeOff,
  GitBranch,
  Loader2,
  Package,
  Play,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  PvEFormat,
  PvERoguelikeChoice,
  PvERoguelikeMemberPreview,
  PvERoguelikeRole,
  PvERoguelikeRun,
  PvETowerMode,
  PvETowerSaveSummary,
  PvETowerSector,
  PvEWeeklyTowerInfo,
} from '../../../domain/models/pve';
import { getDifficultyAccentClass, getPvESpriteCandidates } from '../../../domain/pveRules';
import { BuyTowerShopParams, ChooseTowerBranchParams } from '../../../store/usePvEStore';
import { ItemSprite } from '../../../components/pokemon/ItemSprite';
import { PvEPokemonStrip } from './PvEPokemonStrip';
import { TowerAugmentDraftView } from './TowerAugmentDraftView';
import { ActiveAugmentsStrip, BossAugmentCallout } from './TowerAugmentHud';

interface BossTowerViewProps {
  sectors: PvETowerSector[];
  bestFloor: number;
  totalFloors: number;
  weekly?: PvEWeeklyTowerInfo;
  activeRun: PvERoguelikeRun | null;
  savedRuns?: PvETowerSaveSummary[];
  maxSaves?: number;
  starting: boolean;
  mutatingRun: boolean;
  onStartRun: (format: PvEFormat, towerMode: PvETowerMode) => void;
  onPickChoice: (params: {
    choiceId?: string;
    choiceIds?: string[];
    replaceIndex?: number;
    skip?: boolean;
    proceed?: boolean;
  }) => void;
  onPickAugment: (augmentId: string) => void;
  onRerollAugmentSlot: (slotIndex: number) => void;
  onRerollShop: () => Promise<{ ok: boolean; error?: string }>;
  onRerollRecruit: () => Promise<{ ok: boolean; error?: string }>;
  onChooseBranchEvolution: (params: ChooseTowerBranchParams) => void;
  onBuyShop: (params: BuyTowerShopParams) => Promise<{ ok: boolean; error?: string }>;
  onLoadSave: (runId: string) => void;
  onPauseRun: () => void;
  onDeleteSave: (runId: string) => void;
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

const SpriteBox: React.FC<{
  dexNum: number;
  species: string;
  spriteId?: string;
  size?: 'sm' | 'md';
}> = ({ dexNum, species, spriteId, size = 'md' }) => {
  const candidates = useMemo(
    () => getPvESpriteCandidates(dexNum, spriteId, species),
    [dexNum, spriteId, species]
  );
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
  }, [dexNum, spriteId, species]);

  const url = candidates[step] ?? null;
  const isPixelSprite = Boolean(url && !url.includes('/sprites/dex/'));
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
          style={isPixelSprite ? { imageRendering: 'pixelated' } : undefined}
          onError={() => setStep((prev) => prev + 1)}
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
          <SpriteBox dexNum={mon.dexNum} species={mon.species} spriteId={mon.spriteId} size="md" />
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
                  {typeof mon.level === 'number'
                    ? `Nv.${mon.level} · ${getStageLabel(mon)}`
                    : getStageLabel(mon)}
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

        {/* Build individual coerente (sem Terastallization) */}
        <div className="border-t border-[#1D2430] pt-2.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
            <span className="text-[#8793A1]">Item</span>
            <span className="inline-flex items-center gap-1.5 font-mono truncate min-w-0">
              {mon.item && (
                <ItemSprite
                  name={mon.item}
                  className="w-4 h-4 object-contain shrink-0"
                  loading="lazy"
                />
              )}
              <span className="truncate">{mon.item || '—'}</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
            <span className="text-[#8793A1]">Habilidade</span>
            <span className="font-mono truncate">{mon.ability || '—'}</span>
          </div>
          {mon.setLabel && (
            <div className="flex items-center justify-between gap-2 text-[#C3CCD6]">
              <span className="text-[#8793A1]">Moveset</span>
              <span className="font-mono text-[10px] text-[#38C8E8] truncate">{mon.setLabel}</span>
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
  savedRuns = [],
  maxSaves = 3,
  starting,
  mutatingRun,
  onStartRun,
  onPickChoice,
  onPickAugment,
  onRerollAugmentSlot,
  onRerollShop,
  onRerollRecruit,
  onChooseBranchEvolution,
  onBuyShop,
  onLoadSave,
  onPauseRun,
  onDeleteSave,
  onAbandonRun,
  onStartBattle,
}) => {
  const [newRunFormat, setNewRunFormat] = useState<PvEFormat>(activeRun?.format || 'singles');
  const [newRunMode, setNewRunMode] = useState<PvETowerMode>(activeRun?.towerMode || 'classic');
  const [showPartyMoves, setShowPartyMoves] = useState(false);
  const [pendingSwapChoiceId, setPendingSwapChoiceId] = useState<string | null>(null);
  const [selectedStarterIds, setSelectedStarterIds] = useState<string[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteSaveId, setConfirmDeleteSaveId] = useState<string | null>(null);

  // Estado local da Loja da Torre (integrada no reward_draft)
  const [shopTab, setShopTab] = useState<'item' | 'move' | 'ability'>('item');
  const [shopPartyIndex, setShopPartyIndex] = useState(0);
  const [selectedShopItem, setSelectedShopItem] = useState<string>('');
  const [selectedMoveSlot, setSelectedMoveSlot] = useState<number>(0);
  const [selectedNewMove, setSelectedNewMove] = useState<string>('');
  const [selectedNewAbility, setSelectedNewAbility] = useState<string>('');
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  useEffect(() => {
    setSelectedStarterIds([]);
    setPendingSwapChoiceId(null);
    setShopPartyIndex(0);
    setSelectedShopItem('');
    setSelectedMoveSlot(0);
    setSelectedNewMove('');
    setSelectedNewAbility('');
    setShopNotice(null);
    setConfirmDeleteSaveId(null);
    if (activeRun?.shop?.itemShopBlocked) {
      setShopTab('move');
    } else {
      setShopTab('item');
    }
  }, [activeRun?.runId, activeRun?.phase, activeRun?.currentFloor, activeRun?.shop?.itemShopBlocked]);

  const savesCount = savedRuns.length;
  const isSavesFull = savesCount >= maxSaves;

  const getSavePhaseLabel = (phase: PvETowerSaveSummary['phase']) => {
    if (phase === 'drafting_starter') return 'Draft Inicial';
    if (phase === 'augment_draft') return 'Escolha de Augment';
    if (phase === 'reward_draft') return 'Loja & Recrutamento';
    return 'Pronto p/ Batalha';
  };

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
                    andares em {activeRun.formatLabel}
                    {activeRun.towerMode === 'augments' ? ' · Modo Augments' : ''} · Recorde
                    pessoal:{' '}
                    <span className="font-mono font-semibold text-[#38C8E8]">
                      {bestFloor}/{totalFloors}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Faixa da Rotação Diária da Torre */}
          {weekly && (
            <div className="rounded border border-[#38C8E8]/30 bg-[#0B0E14] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="w-4 h-4 text-[#38C8E8] shrink-0" />
                <span className="font-mono font-semibold text-[#38C8E8]">
                  Torre do Dia ({weekly.dateRangeLabel})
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
                Torre Roguelike Diária · Random Seletivo & Evolução
              </div>
              <h2
                className="text-2xl font-bold text-[#F0F2F5] tracking-tight"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Suba a Torre do Dia evoluindo sua equipe do zero
              </h2>
              <p className="text-sm text-[#8793A1] leading-relaxed">
                Comece escolhendo 4 entre 6 Pokémon Base sorteados aleatoriamente para sua conta. A
                cada vitória, você escolhe se deseja evoluir seus Pokémon elegíveis e recruta +1
                Pokémon entre 3 opções de random seletivo. Os chefes e elencos da Torre renovam
                todos os dias.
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
              <div className="text-xs font-semibold text-[#F0F2F5]">
                2. Evolução Opcional &amp; Ramificações
              </div>
              <p className="text-xs text-[#8793A1] leading-relaxed">
                Após cada vitória você escolhe se evolui cada Pokémon elegível ou mantém a forma
                atual (ex.: Scyther → Scizor ou Kleavor). A partir do Andar 7, todos os inimigos
                entram 100% evoluídos.
              </p>
            </div>
            <div className="border border-[#28313C] rounded bg-[#0B0E14] p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F0F2F5]">
                3. Loja da Torre & Recrutamento
              </div>
              <p className="text-xs text-[#8793A1] leading-relaxed">
                Ganhe moedas a cada vitória para trocar itens ou golpes na Loja da Torre, além de
                recrutar +1 Pokémon entre 3 opções aleatórias sem Terastallization.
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

          {/* SAVES SALVOS DA TORRE (MEMÓRIA AUTOMÁTICA · ATÉ 3 SLOTS, INCLUSIVE DE OUTROS DIAS) */}
          <div className="border-t border-[#28313C] pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[#38C8E8]" />
                <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#F0F2F5]">
                  Saves da Torre ({savesCount}/{maxSaves})
                </span>
              </div>
              <span className="text-[11px] text-[#8793A1]">
                Seu progresso salva automaticamente (inclusive runs de outros dias).
              </span>
            </div>

            {savedRuns.length === 0 ? (
              <div className="rounded border border-dashed border-[#28313C] bg-[#0B0E14]/70 px-4 py-3 text-xs text-[#6E7C8C]">
                Nenhum save em andamento. Ao iniciar uma escalada, ela fica salva na sua conta caso
                feche o site e volte depois (até {maxSaves} saves simultâneos).
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {savedRuns.map((save) => {
                  const isConfirmingDelete = confirmDeleteSaveId === save.runId;
                  return (
                    <div
                      key={save.runId}
                      className="rounded border border-[#28313C] bg-[#0B0E14] p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border ${
                              save.isToday
                                ? 'text-[#38C8E8] border-[#38C8E8]/40 bg-[#38C8E8]/10'
                                : 'text-amber-300 border-amber-400/40 bg-amber-500/10'
                            }`}
                          >
                            {save.isToday ? `Hoje · ${save.dateLabel}` : `Dia ${save.dateLabel}`}
                          </span>
                          <span className="font-mono text-[10px] text-[#8793A1]">
                            {save.towerMode === 'augments' ? (
                              <span className="text-amber-300">
                                Augments ({save.activeAugmentsCount ?? 0}/3)
                              </span>
                            ) : (
                              'Clássica'
                            )}{' '}
                            · {save.format === 'doubles' ? 'Doubles' : 'Singles'}
                          </span>
                        </div>

                        <div>
                          <div className="text-sm font-bold text-[#F0F2F5] flex items-center justify-between gap-2">
                            <span>
                              Andar {String(save.currentFloor).padStart(2, '0')}/{save.totalFloors}
                            </span>
                            <span className="font-mono text-[11px] font-normal text-amber-300 inline-flex items-center gap-1 tabular-nums">
                              <Coins className="w-3 h-3" />
                              <span>{save.coins}</span>
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8793A1] truncate">
                            {getSavePhaseLabel(save.phase)} · {save.themeName}
                          </div>
                        </div>

                        {save.party.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {save.party.map((mon, idx) => (
                              <div key={`${save.runId}-${mon.species}-${idx}`} title={mon.species}>
                                <SpriteBox
                                  dexNum={mon.dexNum}
                                  species={mon.species}
                                  spriteId={mon.spriteId}
                                  size="sm"
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] font-mono text-[#6E7C8C]">
                            Aguardando escolha dos 4 iniciais
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#1D2430]">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSaveId(null)}
                              className="flex-1 py-1.5 px-2.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#1A2029] border border-[#28313C] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={mutatingRun}
                              onClick={() => {
                                setConfirmDeleteSaveId(null);
                                onDeleteSave(save.runId);
                              }}
                              className="flex-1 py-1.5 px-2.5 rounded text-xs font-semibold text-white bg-red-600 hover:bg-red-500 cursor-pointer disabled:opacity-50"
                            >
                              Apagar
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={mutatingRun}
                              onClick={() => onLoadSave(save.runId)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Continuar</span>
                            </button>
                            <button
                              type="button"
                              disabled={mutatingRun}
                              onClick={() => setConfirmDeleteSaveId(save.runId)}
                              title="Apagar este save"
                              aria-label={`Apagar save do dia ${save.dateLabel}`}
                              className="inline-flex items-center justify-center p-1.5 rounded text-[#8793A1] bg-[#141A24] border border-[#28313C] hover:text-red-300 hover:border-red-500/45 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Explicação compacta quando Modo Augments está selecionado */}
          {newRunMode === 'augments' && (
            <div className="rounded border border-amber-400/35 bg-[#121620] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#F0F2F5]">
                    Modo Augments (com Cartas Táticas) selecionado
                  </div>
                  <p className="text-[#9BA7B6] leading-relaxed">
                    Escolha 1 de 3 cartas com reroll individual gratuito nos andares{' '}
                    <span className="font-mono text-amber-300">1, 5 e 10</span> (Economia &amp;
                    Loja, Equipe &amp; Evolução e Risco &amp; Recompensa). Os chefes marco (andares
                    5, 10 e 15) também recebem Augments visíveis antes da luta.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Escolha de modo + formato + botão Iniciar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-t border-[#28313C] pt-5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {/* Modo: Clássica vs Augments */}
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                  Modo da Torre
                </span>
                <div
                  className="inline-grid grid-cols-2 border border-[#28313C] rounded bg-[#0B0E14] p-0.5"
                  role="tablist"
                  aria-label="Modo da Torre Roguelike"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={newRunMode === 'classic'}
                    onClick={() => setNewRunMode('classic')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                      newRunMode === 'classic'
                        ? 'bg-[#1A2029] text-[#F0F2F5] border border-[#38C8E8]/50'
                        : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                    }`}
                  >
                    Clássica
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={newRunMode === 'augments'}
                    onClick={() => setNewRunMode('augments')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                      newRunMode === 'augments'
                        ? 'bg-[#1D1B14] text-amber-200 border border-amber-400/55'
                        : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Augments</span>
                  </button>
                </div>
              </div>

              {/* Formato: Singles vs Doubles */}
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                  Formato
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
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-1">
              <button
                type="button"
                disabled={mutatingRun || isSavesFull}
                onClick={() => onStartRun(newRunFormat, newRunMode)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded text-sm font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {mutatingRun ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Gerando Iniciais...</span>
                  </>
                ) : (
                  <>
                    {newRunMode === 'augments' ? (
                      <Sparkles className="w-4 h-4" />
                    ) : (
                      <Swords className="w-4 h-4" />
                    )}
                    <span>
                      {isSavesFull
                        ? `Limite de ${maxSaves} saves atingido`
                        : newRunMode === 'augments'
                          ? isEndedRun
                            ? 'Nova Torre Augments'
                            : 'Iniciar Torre Augments'
                          : isEndedRun
                            ? 'Nova Escalada Roguelike'
                            : 'Iniciar Escalada Roguelike'}
                    </span>
                  </>
                )}
              </button>
              {isSavesFull && (
                <span className="text-[11px] text-amber-300">
                  Apague um dos {maxSaves} saves acima para iniciar uma nova run.
                </span>
              )}
            </div>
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
                  {activeRun.towerMode === 'augments' ? 'Torre Augments' : 'Torre Roguelike'} ·{' '}
                  {activeRun.formatLabel} · Draft Inicial ({selectedStarterIds.length}/
                  {starterTarget})
                </span>
                {(activeRun.dateLabel || weekly) && (
                  <>
                    <span className="text-[#6E7C8C]" aria-hidden="true">
                      ·
                    </span>
                    <span className={activeRun.isToday === false ? 'text-amber-300' : 'text-[#8793A1]'}>
                      {activeRun.isToday === false
                        ? `Save de ${activeRun.dateLabel}`
                        : `Torre do Dia (${activeRun.dateLabel || weekly?.dateRangeLabel})`}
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
                {activeRun.towerMode === 'augments'
                  ? `Pool sorteado aleatoriamente para a sua conta. Após confirmar seus ${starterTarget} iniciais, você escolherá seu 1º Augment antes da batalha do Andar 1.`
                  : `Pool sorteado aleatoriamente para a sua conta. Seus ${starterTarget} escolhidos começam no Andar 1 (4v4) e você escolhe se quer evoluí-los após vencer andares.`}
              </p>
            </div>

            <div className="flex items-center gap-2 self-start shrink-0">
              <button
                type="button"
                disabled={mutatingRun}
                onClick={onPauseRun}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#38C8E8]/60 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Saves ({savesCount}/{maxSaves})</span>
              </button>
              <button
                type="button"
                disabled={mutatingRun}
                onClick={onAbandonRun}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#8793A1] bg-[#0B0E14] border border-[#28313C] hover:text-red-300 hover:border-red-500/45 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Apagar Save</span>
              </button>
            </div>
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
                  ? activeRun.towerMode === 'augments'
                    ? 'Equipe inicial pronta! Confirme para escolher seu 1º Augment no Andar 1.'
                    : 'Equipe inicial pronta! Confirme para entrar no Andar 1.'
                  : `Selecione mais ${starterTarget - selectedStarterIds.length} Pokémon.`}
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
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {mutatingRun ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Confirmando...</span>
                  </>
                ) : activeRun.towerMode === 'augments' ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Confirmar {starterTarget} Iniciais e Escolher 1º Augment</span>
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
  // FASE 1.5: ESCOLHA DE AUGMENT COM CARTAS TÁTICAS (ANDARES 1, 5 E 10)
  // ==========================================================
  if (activeRun.phase === 'augment_draft' && activeRun.pendingAugmentDraft) {
    return (
      <TowerAugmentDraftView
        run={activeRun}
        draft={activeRun.pendingAugmentDraft}
        savesCount={savesCount}
        maxSaves={maxSaves}
        mutatingRun={mutatingRun}
        onPickAugment={onPickAugment}
        onRerollSlot={onRerollAugmentSlot}
        onPauseRun={onPauseRun}
        onAbandonRun={onAbandonRun}
      />
    );
  }

  // ==========================================================
  // FASE 2: RECOMPENSA PÓS-VITÓRIA (EVOLUÇÕES RAMIFICADAS + LOJA + DRAFT DE +1 POKÉMON)
  // ==========================================================
  if (activeRun.phase === 'reward_draft') {
    const isAugmentsMode = activeRun.towerMode === 'augments';
    const mods = activeRun.augmentModifiers;
    const isRecruitBlocked = Boolean(mods?.recruitBlocked);
    const forceFinalFloor = mods?.forceFinalEvolutionFloor ?? 7;
    const isNextFloorAugmentMilestone =
      isAugmentsMode && (activeRun.currentFloor === 5 || activeRun.currentFloor === 10);
    const isPartyFull = activeRun.party.length >= 6;
    const hasPendingRecruitment = activeRun.pendingChoices.length > 0 && !isRecruitBlocked;
    const selectedChoice = activeRun.pendingChoices.find(
      (c) => c.choiceId === pendingSwapChoiceId
    );
    const pendingBranches = activeRun.pendingBranchEvolutions || [];
    const hasPendingBranch = pendingBranches.length > 0;
    const canProceedToNextFloor = !hasPendingRecruitment || isPartyFull || isRecruitBlocked;
    const coins = activeRun.coins ?? 0;
    const lastCoinsEarned = activeRun.lastCoinsEarned ?? 0;
    const shop = activeRun.shop;
    const safeShopPartyIdx = Math.max(
      0,
      Math.min(Math.max(0, activeRun.party.length - 1), shopPartyIndex)
    );
    const shopMember = activeRun.party[safeShopPartyIdx] || null;
    const shopMoveOptions = shop?.moveOptionsByPartyIndex?.[safeShopPartyIdx] || [];
    const shopAbilityOptions = shop?.abilityOptionsByPartyIndex?.[safeShopPartyIdx] || [];
    const itemCost = shop?.costs?.itemSwap ?? 70;
    const moveCost = shop?.costs?.moveSwap ?? 90;
    const abilityCost = shop?.costs?.abilitySwap ?? 80;
    const baseItemCost = shop?.costs?.baseItemSwap ?? itemCost;
    const baseMoveCost = shop?.costs?.baseMoveSwap ?? moveCost;
    const baseAbilityCost = shop?.costs?.baseAbilitySwap ?? abilityCost;
    const isItemShopBlocked = Boolean(shop?.itemShopBlocked);
    const freeShopRerolls = shop?.freeShopRerollsRemaining ?? 0;
    const freeRecruitRerolls = mods?.freeRecruitRerollsRemaining ?? 0;

    const formatTabCost = (cost: number, base: number, blocked = false) => {
      if (blocked) return 'Bloqueado';
      if (cost === 0) return 'Grátis';
      if (cost < base) return `${cost}`;
      return `${cost}`;
    };

    const teammateItemsInDoubles = new Set(
      activeRun.format === 'doubles'
        ? activeRun.party
            .filter((_, i) => i !== safeShopPartyIdx)
            .map((m) => m.item)
            .filter((it): it is string => Boolean(it))
        : []
    );

    const handleBuyItem = async () => {
      if (!shopMember || !selectedShopItem) return;
      setShopNotice(null);
      const res = await onBuyShop({
        kind: 'item',
        partyIndex: safeShopPartyIdx,
        itemName: selectedShopItem,
      });
      if (res.ok) {
        setShopNotice(`Item de ${shopMember.species} trocado para ${selectedShopItem}!`);
        setSelectedShopItem('');
      }
    };

    const handleBuyMove = async () => {
      if (!shopMember || !selectedNewMove) return;
      setShopNotice(null);
      const oldMove = shopMember.moves[selectedMoveSlot] || 'golpe';
      const res = await onBuyShop({
        kind: 'move',
        partyIndex: safeShopPartyIdx,
        moveSlotIndex: selectedMoveSlot,
        moveName: selectedNewMove,
      });
      if (res.ok) {
        setShopNotice(`${shopMember.species} trocou ${oldMove} por ${selectedNewMove}!`);
        setSelectedNewMove('');
      }
    };

    const handleBuyAbility = async () => {
      if (!shopMember || !selectedNewAbility) return;
      setShopNotice(null);
      const res = await onBuyShop({
        kind: 'ability',
        partyIndex: safeShopPartyIdx,
        abilityName: selectedNewAbility,
      });
      if (res.ok) {
        setShopNotice(
          `Habilidade de ${shopMember.species} trocada para ${selectedNewAbility}!`
        );
        setSelectedNewAbility('');
      }
    };

    const handleRerollShop = async () => {
      setShopNotice(null);
      const res = await onRerollShop();
      if (res.ok) {
        setSelectedShopItem('');
        setShopNotice('Vitrine de itens atualizada gratuitamente!');
      }
    };

    const handleRerollRecruit = async () => {
      setPendingSwapChoiceId(null);
      await onRerollRecruit();
    };

    const proceedButtonLabel = isNextFloorAugmentMilestone
      ? `Escolher Augment do Andar ${activeRun.currentFloor}`
      : `Avançar para o Andar ${activeRun.currentFloor}`;

    return (
      <section className="gls-panel overflow-hidden">
        <div className="h-[2px] w-full" style={{ background: 'var(--gls-rainbow)' }} />

        <div className="p-5 sm:p-6 space-y-6">
          {/* Cabeçalho da tela de recompensa com saldo de moedas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#28313C] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  ANDAR {activeRun.floorsCleared} VENCIDO · PRÓXIMO: ANDAR {activeRun.currentFloor}/
                  {activeRun.totalFloors}
                </span>
                {isAugmentsMode && <span className="text-amber-300">· MODO AUGMENTS</span>}
                {activeRun.currentFloor >= 7 && (
                  <span className="text-[#38C8E8]">· INIMIGOS 100% EVOLUÍDOS</span>
                )}
                {activeRun.isToday === false && activeRun.dateLabel && (
                  <span className="text-amber-300">· SAVE DE {activeRun.dateLabel}</span>
                )}
              </div>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#F0F2F5]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Preparação entre Batalhas · Loja &amp; Recrutamento
              </h2>
              <p className="text-xs text-[#8793A1]">
                {hasPendingBranch
                  ? 'Evoluções opcionais disponíveis abaixo: você pode evoluir cada Pokémon elegível ou mantê-lo na forma atual antes de avançar.'
                  : isRecruitBlocked
                    ? `Recrutamento bloqueado por ${mods?.recruitBlockedBy || 'Augment de Risco'}. Use a Loja da Torre e avance quando estiver pronto.`
                    : !hasPendingRecruitment
                      ? 'Recrutamento concluído! Aproveite a Loja da Torre para ajustar itens, golpes ou habilidades e clique em avançar quando estiver pronto.'
                      : isPartyFull
                        ? 'Recrute um reforço (opcional) e use a Loja da Torre à vontade — você só avança para o próximo andar quando clicar em continuar.'
                        : `Escolha 1 das ${activeRun.pendingChoices.length} opções para expandir sua equipe (${activeRun.party.length} → ${activeRun.party.length + 1}/6) e use a Loja da Torre antes de avançar.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={mutatingRun}
                onClick={onPauseRun}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium text-[#C3CCD6] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#38C8E8]/60 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Saves ({savesCount}/{maxSaves})</span>
              </button>

              <div className="px-3 py-2 rounded border border-amber-500/40 bg-amber-500/10 flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="leading-tight">
                  <div className="font-mono text-sm font-bold tabular-nums text-amber-200">
                    {coins} moedas
                  </div>
                  {lastCoinsEarned > 0 && (
                    <div className="font-mono text-[10px] text-emerald-300 tabular-nums">
                      +{lastCoinsEarned} pela vitória
                    </div>
                  )}
                </div>
              </div>

              {canProceedToNextFloor && (
                <button
                  type="button"
                  disabled={mutatingRun}
                  onClick={() => {
                    setPendingSwapChoiceId(null);
                    onPickChoice({ proceed: true });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>{proceedButtonLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* HUD de Augments ativos durante a preparação */}
          {isAugmentsMode && (
            <div className="border-b border-[#1D2430] pb-4">
              <ActiveAugmentsStrip
                augments={activeRun.activeAugments || []}
                currentFloor={activeRun.currentFloor}
              />
            </div>
          )}

          {/* Banner de evoluções ocorridas nesta vitória */}
          {activeRun.lastEvolutions.length > 0 && (
            <div className="rounded border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>Evolução concluída:</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[#F0F2F5]">
                {activeRun.lastEvolutions.map((evo, i) => (
                  <span key={`${evo.lineId}-${evo.toSpecies}-${i}`}>
                    {evo.fromSpecies} →{' '}
                    <strong className="text-emerald-300">{evo.toSpecies}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* SELETOR DE EVOLUÇÃO OPCIONAL (LINEAR OU RAMIFICADA) */}
          {hasPendingBranch && (
            <div className="rounded border border-[#38C8E8]/55 bg-[#0E1621] p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#38C8E8]">
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Evolução Opcional Disponível</span>
                  </div>
                  <h3 className="text-base font-bold text-[#F0F2F5]">
                    Escolha se deseja evoluir sua equipe
                  </h3>
                  <p className="text-xs text-[#8793A1]">
                    Evoluir é totalmente opcional (seus golpes atuais são preservados). Você pode
                    manter a forma atual para segurar itens como Eviolite ou evoluir agora:
                  </p>
                </div>
              </div>

              {pendingBranches.map((branch) => {
                const isMultiBranch = branch.options.length > 1;
                return (
                  <div
                    key={`${branch.lineId}-${branch.partyIndex}`}
                    className="border border-[#28313C] rounded bg-[#0B0E14] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F0F2F5]">
                        <SpriteBox
                          dexNum={branch.fromDexNum}
                          species={branch.fromSpecies}
                          spriteId={branch.fromSpriteId}
                          size="sm"
                        />
                        <span>
                          {isMultiBranch
                            ? `${branch.fromSpecies} pode evoluir! Escolha uma forma ou mantenha como está:`
                            : `${branch.fromSpecies} pode evoluir para ${branch.options[0]?.preview.species}!`}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={mutatingRun}
                        onClick={() =>
                          onChooseBranchEvolution({
                            partyIndex: branch.partyIndex,
                            branchId: '__skip__',
                            skip: true,
                          })
                        }
                        className="px-3 py-1.5 rounded text-xs font-medium bg-[#141A24] border border-[#2F3A48] text-[#C8D2DE] hover:text-[#F0F2F5] hover:border-[#4A586B] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Manter {branch.fromSpecies} (Não evoluir)
                      </button>
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-3 ${
                        isMultiBranch ? 'md:grid-cols-2' : 'md:max-w-md'
                      }`}
                    >
                      {branch.options.map((opt) => (
                        <div
                          key={opt.branchId}
                          className="border border-[#28313C] hover:border-[#38C8E8]/70 rounded bg-[#111722] p-3.5 flex flex-col justify-between gap-3 transition-colors"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start gap-3">
                              <SpriteBox
                                dexNum={opt.preview.dexNum}
                                species={opt.preview.species}
                                spriteId={opt.preview.spriteId}
                                size="md"
                              />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="text-sm font-bold text-[#F0F2F5]">
                                  {opt.preview.species}
                                </div>
                                <div className="text-[11px] font-mono text-[#38C8E8]">
                                  {opt.preview.types.join(' / ')}
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-[#8793A1] font-mono min-w-0">
                                  <span className="truncate">{opt.preview.ability}</span>
                                  <span>·</span>
                                  {opt.preview.item && (
                                    <ItemSprite
                                      name={opt.preview.item}
                                      className="w-4 h-4 object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span className="truncate">{opt.preview.item || 'Sem item'}</span>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              {opt.preview.moves.map((mv) => (
                                <div
                                  key={mv}
                                  className="px-2 py-1 rounded bg-[#0B0E14] border border-[#222B36] text-[10px] font-mono text-[#D7DFE8] truncate"
                                >
                                  {mv}
                                </div>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={mutatingRun}
                            onClick={() =>
                              onChooseBranchEvolution({
                                partyIndex: branch.partyIndex,
                                branchId: opt.branchId,
                              })
                            }
                            className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Evoluir para {opt.preview.species}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* LOJA DA TORRE (INTEGRADA ENTRE VITÓRIAS) */}
          {shop?.available && activeRun.party.length > 0 && (
            <div className="border border-[#28313C] rounded bg-[#0D1219] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E2633] pb-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.08em] text-amber-300">
                    <ShoppingBag className="w-4 h-4" />
                    <span>Loja da Torre · Preparação Estratégica</span>
                  </div>
                  <p className="text-xs text-[#8793A1]">
                    Gaste suas moedas entre vitórias para trocar o item, ensinar um novo golpe ou
                    mudar a habilidade de qualquer Pokémon da equipe.
                  </p>
                </div>

                {/* Abas da loja: Trocar Item, Trocar Golpe e Trocar Habilidade */}
                <div
                  className="inline-grid grid-cols-3 border border-[#28313C] rounded bg-[#080A0E] p-0.5 shrink-0"
                  role="tablist"
                  aria-label="Opções da Loja da Torre"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === 'item'}
                    onClick={() => {
                      setShopTab('item');
                      setShopNotice(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                      shopTab === 'item'
                        ? 'bg-[#1A2029] text-[#F0F2F5] border border-amber-400/50'
                        : isItemShopBlocked
                          ? 'text-amber-300/70 hover:text-amber-200 border border-transparent'
                          : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Item ({formatTabCost(itemCost, baseItemCost, isItemShopBlocked)})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === 'move'}
                    onClick={() => {
                      setShopTab('move');
                      setShopNotice(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                      shopTab === 'move'
                        ? 'bg-[#1A2029] text-[#F0F2F5] border border-amber-400/50'
                        : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Golpe ({formatTabCost(moveCost, baseMoveCost)})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === 'ability'}
                    onClick={() => {
                      setShopTab('ability');
                      setShopNotice(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                      shopTab === 'ability'
                        ? 'bg-[#1A2029] text-[#F0F2F5] border border-amber-400/50'
                        : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Habilidade ({formatTabCost(abilityCost, baseAbilityCost)})</span>
                  </button>
                </div>
              </div>

              {shopNotice && (
                <div className="rounded border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{shopNotice}</span>
                </div>
              )}

              {/* Passo 1 da Loja: escolher Pokémon alvo */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8793A1]">
                  1. Selecione o Pokémon da equipe
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5 sm:gap-2">
                  {activeRun.party.map((mon, idx) => {
                    const isSelected = idx === safeShopPartyIdx;
                    return (
                      <button
                        key={`${mon.lineId}-shop-${idx}`}
                        type="button"
                        onClick={() => {
                          setShopPartyIndex(idx);
                          setSelectedShopItem('');
                          setSelectedNewMove('');
                          setSelectedNewAbility('');
                          setSelectedMoveSlot(0);
                          setShopNotice(null);
                        }}
                        className={`rounded border px-2 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-400/70 bg-[#171E29]'
                            : 'border-[#222B36] bg-[#0B0E14] hover:border-[#3E4C5E]'
                        }`}
                      >
                        <SpriteBox
                          dexNum={mon.dexNum}
                          species={mon.species}
                          spriteId={mon.spriteId}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-[#F0F2F5] truncate">
                            {mon.species}
                          </div>
                          <div className="flex items-center gap-1 text-[10px] font-mono text-[#8793A1] min-w-0">
                            {mon.item && (
                              <ItemSprite
                                name={mon.item}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                                loading="lazy"
                              />
                            )}
                            <span className="truncate">{mon.item || 'Sem item'}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Passo 2 da Loja: Conteúdo da Aba */}
              {shopMember && shopTab === 'item' && (
                isItemShopBlocked ? (
                  <div className="rounded border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[#F0F2F5]">
                          Loja de Itens bloqueada pelo Augment {shop?.itemShopBlockedBy || 'de Risco'}
                        </div>
                        <p className="text-amber-200/85">
                          Você ainda pode trocar golpes e habilidades da sua equipe normalmente nas
                          outras abas da Loja.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShopTab('move')}
                      className="px-3 py-1.5 rounded text-xs font-semibold bg-[#1A2029] text-[#F0F2F5] border border-[#28313C] hover:border-[#38C8E8] shrink-0 cursor-pointer"
                    >
                      Ir para Troca de Golpes
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8793A1] flex flex-wrap items-center gap-1.5">
                          <span>
                            2. Escolha o novo item para{' '}
                            <span className="text-[#F0F2F5]">{shopMember.species}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-amber-300">
                            <span>(atual:</span>
                            {shopMember.item && (
                              <ItemSprite
                                name={shopMember.item}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                                loading="lazy"
                              />
                            )}
                            <span>{shopMember.item || 'Sem item'})</span>
                          </span>
                        </div>
                        <div className="text-[11px] text-[#6E7C8C]">
                          Estoque aleatório deste andar · {shop.items.length} itens competitivos
                          sorteados
                          {itemCost < baseItemCost && (
                            <span className="text-emerald-300 font-mono ml-1.5">
                              · {itemCost === 0 ? 'GRÁTIS (Augment)' : `Desconto ativo (de ${baseItemCost} por ${itemCost})`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {freeShopRerolls > 0 && (
                          <button
                            type="button"
                            disabled={mutatingRun}
                            onClick={() => void handleRerollShop()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#38C8E8] bg-[#0B0E14] border border-[#38C8E8]/45 hover:border-[#38C8E8] transition-colors cursor-pointer disabled:opacity-45"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Atualizar vitrine ({freeShopRerolls} grátis)</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={mutatingRun || !selectedShopItem || coins < itemCost}
                          onClick={() => void handleBuyItem()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-400 text-[#080A0E] hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>
                            {selectedShopItem
                              ? itemCost === 0
                                ? `Equipar ${selectedShopItem} (Grátis)`
                                : `Equipar ${selectedShopItem} (-${itemCost})`
                              : itemCost === 0
                                ? 'Selecione um item (Grátis)'
                                : `Selecione um item (${itemCost} moedas)`}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                    {shop.items.map((it) => {
                      const isCurrent = shopMember.item === it.name;
                      const blockedByFinal = Boolean(it.requiresNotFullyEvolved && shopMember.isFinalStage);
                      const blockedByDoublesClause = teammateItemsInDoubles.has(it.name);
                      const disabled = isCurrent || blockedByFinal || blockedByDoublesClause;
                      const isSelected = selectedShopItem === it.name;

                      return (
                        <button
                          key={it.name}
                          type="button"
                          disabled={disabled}
                          onClick={() => setSelectedShopItem(it.name)}
                          className={`rounded border px-3 py-2 text-left transition-colors flex items-start gap-2.5 ${
                            disabled
                              ? 'border-[#1E2633] bg-[#090C11] opacity-45 cursor-not-allowed'
                              : isSelected
                                ? 'border-amber-400 bg-amber-500/12 cursor-pointer'
                                : 'border-[#242E3B] bg-[#0B0E14] hover:border-[#3E4C5E] cursor-pointer'
                          }`}
                        >
                          <div className="w-8 h-8 rounded bg-[#141A24] border border-[#222B36] flex items-center justify-center shrink-0 mt-0.5">
                            <ItemSprite
                              name={it.name}
                              className="w-6 h-6 object-contain"
                              loading="lazy"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#F0F2F5] truncate">
                                {it.name}
                              </span>
                              <span className="font-mono text-[10px] text-[#8793A1] shrink-0">
                                {isCurrent
                                  ? 'Atual'
                                  : blockedByDoublesClause
                                    ? 'Em uso'
                                    : blockedByFinal
                                      ? 'Só pré-evo'
                                      : it.category}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#8793A1] mt-0.5 line-clamp-2">
                              {it.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                )
              )}

              {shopMember && shopTab === 'move' && (
                <div className="space-y-3">
                  {/* Escolher qual dos 4 golpes atuais substituir */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8793A1]">
                      2. Qual golpe de <span className="text-[#F0F2F5]">{shopMember.species}</span>{' '}
                      você quer substituir?
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {shopMember.moves.map((mv, slotIdx) => (
                        <button
                          key={`${mv}-${slotIdx}`}
                          type="button"
                          onClick={() => setSelectedMoveSlot(slotIdx)}
                          className={`px-3 py-2 rounded border text-xs font-mono text-left transition-colors cursor-pointer ${
                            selectedMoveSlot === slotIdx
                              ? 'border-[#38C8E8] bg-[#13202E] text-[#F0F2F5]'
                              : 'border-[#242E3B] bg-[#0B0E14] text-[#C3CCD6] hover:border-[#3E4C5E]'
                          }`}
                        >
                          <div className="text-[10px] text-[#8793A1]">Slot #{slotIdx + 1}</div>
                          <div className="truncate font-semibold">{mv}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Escolher o novo golpe válido do learnset */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8793A1]">
                        3. Escolha o novo golpe legal para aprender
                      </div>
                      <button
                        type="button"
                        disabled={mutatingRun || !selectedNewMove || coins < moveCost}
                        onClick={() => void handleBuyMove()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-400 text-[#080A0E] hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>
                          {selectedNewMove
                            ? moveCost === 0
                              ? `Aprender ${selectedNewMove} (Grátis)`
                              : `Aprender ${selectedNewMove} (-${moveCost})`
                            : moveCost === 0
                              ? 'Selecione um golpe (Grátis)'
                              : `Selecione um golpe (${moveCost} moedas)`}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                      {shopMoveOptions.map((mv) => {
                        const isSelected = selectedNewMove === mv.name;
                        const catLabel =
                          mv.category === 'Physical'
                            ? 'Fís'
                            : mv.category === 'Special'
                              ? 'Esp'
                              : 'Status';
                        return (
                          <button
                            key={mv.name}
                            type="button"
                            onClick={() => setSelectedNewMove(mv.name)}
                            className={`rounded border px-3 py-2 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-amber-400 bg-amber-500/12'
                                : 'border-[#242E3B] bg-[#0B0E14] hover:border-[#3E4C5E]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#F0F2F5] truncate">
                                {mv.name}
                              </span>
                              <span className="font-mono text-[10px] text-[#38C8E8] shrink-0">
                                {mv.type} · {catLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] font-mono text-[#8793A1] mt-0.5 tabular-nums">
                              <span>BP: {mv.basePower > 0 ? mv.basePower : '—'}</span>
                              <span>Prec: {mv.accuracy}%</span>
                              {mv.priority !== 0 && (
                                <span className="text-emerald-300">
                                  Prio {mv.priority > 0 ? `+${mv.priority}` : mv.priority}
                                </span>
                              )}
                            </div>
                            {mv.shortDesc && (
                              <p className="text-[10px] text-[#6E7C8C] mt-0.5 line-clamp-1">
                                {mv.shortDesc}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {shopMember && shopTab === 'ability' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8793A1]">
                        2. Escolha a nova habilidade para{' '}
                        <span className="text-[#F0F2F5]">{shopMember.species}</span>{' '}
                        <span className="font-mono text-amber-300">
                          (atual: {shopMember.ability || '—'})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6E7C8C]">
                        {shopAbilityOptions.length <= 1
                          ? `${shopMember.species} possui apenas uma habilidade possível.`
                          : 'Todas as habilidades legais desta espécie (incluindo Habilidade Oculta).'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={mutatingRun || !selectedNewAbility || coins < abilityCost}
                      onClick={() => void handleBuyAbility()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-400 text-[#080A0E] hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>
                        {selectedNewAbility
                          ? abilityCost === 0
                            ? `Aplicar ${selectedNewAbility} (Grátis)`
                            : `Aplicar ${selectedNewAbility} (-${abilityCost})`
                          : abilityCost === 0
                            ? 'Selecione uma habilidade (Grátis)'
                            : `Selecione uma habilidade (${abilityCost} moedas)`}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {shopAbilityOptions.map((ab) => {
                      const isCurrent = shopMember.ability === ab.name;
                      const isSelected = selectedNewAbility === ab.name;
                      return (
                        <button
                          key={ab.name}
                          type="button"
                          disabled={isCurrent}
                          onClick={() => setSelectedNewAbility(ab.name)}
                          className={`rounded border px-3 py-2.5 text-left transition-colors ${
                            isCurrent
                              ? 'border-[#1E2633] bg-[#090C11] opacity-55 cursor-not-allowed'
                              : isSelected
                                ? 'border-amber-400 bg-amber-500/12 cursor-pointer'
                                : 'border-[#242E3B] bg-[#0B0E14] hover:border-[#3E4C5E] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#F0F2F5] truncate">
                              {ab.name}
                            </span>
                            <span
                              className={`font-mono text-[10px] shrink-0 ${
                                isCurrent
                                  ? 'text-emerald-300'
                                  : ab.isHidden
                                    ? 'text-amber-300'
                                    : 'text-[#8793A1]'
                              }`}
                            >
                              {isCurrent ? 'Atual' : ab.isHidden ? 'Oculta (HA)' : 'Padrão'}
                            </span>
                          </div>
                          {ab.shortDesc && (
                            <p className="text-[10px] text-[#8793A1] mt-1 line-clamp-2">
                              {ab.shortDesc}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* RECRUTAMENTO: opções de random seletivo (ou aviso de bloqueio/conclusão) */}
          {isRecruitBlocked ? (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#F0F2F5]">
                    Recrutamento bloqueado por {mods?.recruitBlockedBy || 'Augment de Risco'}
                  </div>
                  <p className="text-amber-200/85">
                    Sua equipe atual segue fortalecida para o próximo andar. Ajuste o que quiser na
                    Loja acima e avance quando estiver pronto.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={mutatingRun}
                onClick={() => onPickChoice({ proceed: true })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>{proceedButtonLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : hasPendingRecruitment ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                  Recrute +1 Pokémon ({activeRun.pendingChoices.length} opções) para o Andar{' '}
                  {activeRun.currentFloor}{' '}
                  <span className="normal-case font-normal text-[#6E7C8C]">
                    (a Loja continua aberta após recrutar)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {freeRecruitRerolls > 0 && (
                    <button
                      type="button"
                      disabled={mutatingRun}
                      onClick={() => void handleRerollRecruit()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold text-[#38C8E8] bg-[#0B0E14] border border-[#38C8E8]/45 hover:border-[#38C8E8] transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Trocar opções ({freeRecruitRerolls} grátis)</span>
                    </button>
                  )}
                  {activeRun.currentFloor >= forceFinalFloor && (
                    <span className="text-[11px] font-mono text-[#38C8E8]">
                      Recrutas em estágio final
                    </span>
                  )}
                  {isPartyFull && (
                    <button
                      type="button"
                      disabled={mutatingRun}
                      onClick={() => {
                        setPendingSwapChoiceId(null);
                        onPickChoice({ skip: true });
                      }}
                      className="text-[11px] font-medium text-[#8793A1] hover:text-[#F0F2F5] underline underline-offset-2 cursor-pointer disabled:opacity-45"
                    >
                      Dispensar reforços e manter equipe
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`grid grid-cols-1 gap-3.5 ${
                  activeRun.pendingChoices.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                }`}
              >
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
            </div>
          ) : (
            <div className="rounded border border-emerald-500/35 bg-emerald-500/8 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#F0F2F5]">
                    Recrutamento deste andar concluído!
                  </div>
                  <p className="text-[#8793A1]">
                    A Loja da Torre continua aberta acima — ajuste itens, golpes ou habilidades da
                    sua equipe e avance quando estiver pronto.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={mutatingRun}
                onClick={() => onPickChoice({ proceed: true })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>{proceedButtonLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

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
                    <SpriteBox
                      dexNum={mon.dexNum}
                      species={mon.species}
                      spriteId={mon.spriteId}
                      size="sm"
                    />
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
            <PvEPokemonStrip pokemon={activeRun.party} detailed />
          </div>
        </div>
      </section>
    );
  }

  // ==========================================================
  // FASE 3: PRONTO PARA DESAFIAR O ANDAR ATUAL
  // ==========================================================
  const boss = activeRun.currentBoss;
  const isAugmentsMode = activeRun.towerMode === 'augments';
  const readyPendingBranches = activeRun.pendingBranchEvolutions || [];
  const hasReadyPendingBranch = readyPendingBranches.length > 0;
  const progressPercent = Math.round((activeRun.floorsCleared / activeRun.totalFloors) * 100);
  const bossLevelSample = boss?.preview?.find((p) => typeof p.level === 'number')?.level;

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
              {isAugmentsMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">MODO AUGMENTS</span>
                </>
              )}
              {boss && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={getDifficultyAccentClass(boss.difficulty)}>
                    IA {boss.difficultyLabel}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                <Coins className="w-3.5 h-3.5" />
                <span>{activeRun.coins ?? 0} moedas</span>
              </span>
            </div>
            <div className="text-xs text-[#8793A1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {boss ? `${boss.sectorName} · ${activeRun.floorsCleared} vitórias nesta run` : ''}
              </span>
              {(activeRun.dateLabel || weekly) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-mono ${
                      activeRun.isToday === false ? 'text-amber-300' : 'text-[#6E7C8C]'
                    }`}
                  >
                    {activeRun.isToday === false
                      ? `Save de ${activeRun.dateLabel} · ${activeRun.themeName || ''}`
                      : `Torre do Dia (${activeRun.dateLabel || weekly?.dateRangeLabel}) · ${activeRun.themeName || weekly?.themeName || ''}`}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={mutatingRun || starting}
              onClick={onPauseRun}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#38C8E8]/60 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Saves ({savesCount}/{maxSaves})</span>
            </button>

            {confirmReset ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#1A2029] border border-[#28313C] cursor-pointer"
                >
                  Manter Save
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
                  Confirmar Exclusão
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={mutatingRun || starting}
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#8793A1] bg-[#0B0E14] border border-[#28313C] hover:text-red-300 hover:border-red-500/45 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Apagar Save</span>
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

        {/* HUD de Augments ativos na fase Ready */}
        {isAugmentsMode && (
          <div className="pt-2 border-t border-[#1D2430]">
            <ActiveAugmentsStrip
              augments={activeRun.activeAugments || []}
              currentFloor={activeRun.currentFloor}
            />
          </div>
        )}
      </section>

      {/* Aviso do último Augment aplicado */}
      {isAugmentsMode && activeRun.lastAugmentNotice && (
        <div className="rounded border border-[#38C8E8]/35 bg-[#0E1822] px-4 py-3 flex items-center gap-2.5 text-xs text-[#D7DFE8]">
          <Sparkles className="w-4 h-4 text-[#38C8E8] shrink-0" />
          <span>{activeRun.lastAugmentNotice}</span>
        </div>
      )}

      {/* Evolução opcional disponível na tela de preparação (ex: disparada por Augment) */}
      {hasReadyPendingBranch && (
        <section className="gls-panel border border-[#38C8E8]/55 p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#38C8E8]">
              <GitBranch className="w-3.5 h-3.5" />
              <span>Evolução Opcional Disponível</span>
            </div>
            <h3 className="text-base font-bold text-[#F0F2F5]">
              Escolha se deseja evoluir antes da batalha
            </h3>
          </div>

          {readyPendingBranches.map((branch) => {
            const isMultiBranch = branch.options.length > 1;
            return (
              <div
                key={`${branch.lineId}-${branch.partyIndex}`}
                className="border border-[#28313C] rounded bg-[#0B0E14] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F0F2F5]">
                    <SpriteBox
                      dexNum={branch.fromDexNum}
                      species={branch.fromSpecies}
                      spriteId={branch.fromSpriteId}
                      size="sm"
                    />
                    <span>
                      {isMultiBranch
                        ? `${branch.fromSpecies} está pronto para evoluir! Escolha uma forma ou mantenha como está:`
                        : `${branch.fromSpecies} está pronto para evoluir para ${branch.options[0]?.preview.species}!`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={mutatingRun}
                    onClick={() =>
                      onChooseBranchEvolution({
                        partyIndex: branch.partyIndex,
                        branchId: '__skip__',
                        skip: true,
                      })
                    }
                    className="px-3 py-1.5 rounded text-xs font-medium bg-[#141A24] border border-[#2F3A48] text-[#C8D2DE] hover:text-[#F0F2F5] hover:border-[#4A586B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Manter {branch.fromSpecies} (Não evoluir)
                  </button>
                </div>

                <div
                  className={`grid grid-cols-1 gap-3 ${
                    isMultiBranch ? 'md:grid-cols-2' : 'md:max-w-md'
                  }`}
                >
                  {branch.options.map((opt) => (
                    <div
                      key={opt.branchId}
                      className="border border-[#28313C] hover:border-[#38C8E8]/70 rounded bg-[#111722] p-3.5 flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start gap-3">
                          <SpriteBox
                            dexNum={opt.preview.dexNum}
                            species={opt.preview.species}
                            spriteId={opt.preview.spriteId}
                            size="md"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-sm font-bold text-[#F0F2F5]">
                              {opt.preview.species}
                            </div>
                            <div className="text-[11px] font-mono text-[#38C8E8]">
                              {opt.preview.types.join(' / ')}
                            </div>
                            <div className="text-[11px] text-[#8793A1] font-mono truncate">
                              {opt.preview.ability} · {opt.preview.item || 'Sem item'}
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={mutatingRun}
                        onClick={() =>
                          onChooseBranchEvolution({
                            partyIndex: branch.partyIndex,
                            branchId: opt.branchId,
                          })
                        }
                        className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Evoluir para {opt.preview.species}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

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
                Cada vitória rende moedas para a Loja da Torre, libera evoluções opcionais e
                oferece +1 Pokémon.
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
                  <SpriteBox
                    dexNum={mon.dexNum}
                    species={mon.species}
                    spriteId={mon.spriteId}
                    size="sm"
                  />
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
                        {typeof mon.level === 'number'
                          ? `Nv.${mon.level} · ${getStageLabel(mon)}`
                          : getStageLabel(mon)}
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
                    <div className="flex items-center gap-1.5 text-[#8793A1] min-w-0">
                      {mon.item && (
                        <ItemSprite
                          name={mon.item}
                          className="w-3.5 h-3.5 object-contain shrink-0"
                          loading="lazy"
                        />
                      )}
                      <span className="truncate">
                        {mon.item || 'Sem item'} · {mon.ability || '—'}
                      </span>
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
                  <span>
                    {boss.teamSize} Pokémon
                    {typeof bossLevelSample === 'number' && bossLevelSample !== 50
                      ? ` · Nv.${bossLevelSample}`
                      : ''}
                  </span>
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

              {/* Augment do Chefe Marco visível ANTES da batalha (Andares 5, 10 e 15) */}
              {boss.bossAugment && (
                <BossAugmentCallout bossAugment={boss.bossAugment} bossName={boss.bossName} />
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
                    Elenco do Chefe
                  </div>
                  <span className="text-[11px] font-mono text-[#6E7C8C]">Global do Dia</span>
                </div>
                <PvEPokemonStrip pokemon={boss.preview} columns={2} />
              </div>

              <div className="border-t border-[#28313C] pt-4 space-y-3">
                <div className="text-xs text-[#8793A1]">
                  {activeRun.format === 'doubles'
                    ? `Batalha Doubles (traz ${activeRun.party.length}, escolhe 4) · derrota encerra a run atual.`
                    : `Batalha ${activeRun.party.length}v${boss.teamSize} · derrota encerra a run atual.`}
                </div>
                <button
                  type="button"
                  disabled={starting || mutatingRun}
                  onClick={onStartBattle}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded text-sm font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
