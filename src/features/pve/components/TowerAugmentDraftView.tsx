import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PvEPendingAugmentDraft,
  PvERoguelikeRun,
} from '../../../domain/models/pve';
import { PvEPokemonStrip } from './PvEPokemonStrip';
import {
  ActiveAugmentsStrip,
  BossAugmentCallout,
  getTierIconContainerClass,
  getTierTextClass,
  getTierTopBarStyle,
  renderAugmentIcon,
} from './TowerAugmentHud';

interface TowerAugmentDraftViewProps {
  run: PvERoguelikeRun;
  draft: PvEPendingAugmentDraft;
  savesCount: number;
  maxSaves: number;
  mutatingRun: boolean;
  onPickAugment: (augmentId: string) => void;
  onRerollSlot: (slotIndex: number) => void;
  onPauseRun: () => void;
  onAbandonRun: () => void;
}

export const TowerAugmentDraftView: React.FC<TowerAugmentDraftViewProps> = ({
  run,
  draft,
  savesCount,
  maxSaves,
  mutatingRun,
  onPickAugment,
  onRerollSlot,
  onPauseRun,
  onAbandonRun,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rerollingSlot, setRerollingSlot] = useState<number | null>(null);

  useEffect(() => {
    if (selectedId && !draft.options.some((opt) => opt.id === selectedId)) {
      setSelectedId(null);
    }
    setRerollingSlot(null);
  }, [draft.options, draft.floor, selectedId]);

  const selectedAugment = draft.options.find((opt) => opt.id === selectedId) || null;
  const isFloor1 = draft.floor === 1;

  return (
    <section className="gls-panel overflow-hidden">
      <div className="h-[2px] w-full" style={getTierTopBarStyle(draft.tier)} />

      <div className="p-5 sm:p-6 space-y-5">
        {/* Cabeçalho da etapa de Augment */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#28313C] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono uppercase tracking-[0.08em]">
              <span className={getTierTextClass(draft.tier)}>
                TIER {draft.tierLabel.toUpperCase()}
              </span>
              <span className="text-[#6E7C8C]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#38C8E8]">
                ANDAR {String(draft.floor).padStart(2, '0')} · AUGMENT #{draft.pickIndex}/
                {draft.totalPicks}
              </span>
              <span className="text-[#6E7C8C]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#8793A1]">{run.formatLabel}</span>
            </div>
            <h2
              className="text-xl sm:text-2xl font-bold text-[#F0F2F5] tracking-tight"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              {isFloor1
                ? 'Escolha seu 1º Augment antes da batalha do Andar 1'
                : `Escolha seu Augment #${draft.pickIndex} para o Marco do Andar ${draft.floor}`}
            </h2>
            <p className="text-xs text-[#8793A1] leading-relaxed">
              {isFloor1
                ? 'Seu primeiro Augment já entra ativo na 1ª luta da Torre. Cada carta possui 1 troca individual gratuita (reroll).'
                : 'Selecione 1 das 3 cartas abaixo para potencializar sua build. Cada slot ainda pode ser trocado 1 vez gratuitamente.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start">
            <button
              type="button"
              disabled={mutatingRun}
              onClick={onPauseRun}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#C3CCD6] bg-[#0B0E14] border border-[#28313C] hover:text-[#F0F2F5] hover:border-[#38C8E8]/60 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>
                Saves ({savesCount}/{maxSaves})
              </span>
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

        {/* Prévia do Augment do Chefe Marco (Andares 5 e 10) */}
        {draft.upcomingBossAugment && (
          <BossAugmentCallout
            bossAugment={draft.upcomingBossAugment}
            bossName={draft.upcomingBossName}
          />
        )}

        {/* Grade de 3 Cartas estilo TFT */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {draft.options.map((aug, slotIdx) => {
            const isSelected = selectedId === aug.id;
            const slotUsedReroll = Boolean(draft.rerolledSlots?.[slotIdx]);
            const isRerollingThis = mutatingRun && rerollingSlot === slotIdx;

            return (
              <div
                key={`${slotIdx}-${aug.id}`}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => {
                  if (!mutatingRun) setSelectedId(aug.id);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !mutatingRun) {
                    e.preventDefault();
                    setSelectedId(aug.id);
                  }
                }}
                className={`group rounded border overflow-hidden flex flex-col justify-between transition-all duration-150 cursor-pointer select-none ${
                  isSelected
                    ? aug.tier === 'prismatic'
                      ? 'border-[#38C8E8] bg-[#101B27] -translate-y-0.5'
                      : aug.tier === 'gold'
                        ? 'border-amber-400 bg-[#191610] -translate-y-0.5'
                        : 'border-slate-300 bg-[#141A24] -translate-y-0.5'
                    : 'border-[#28313C] bg-[#0B0E14] hover:border-[#47586E] hover:-translate-y-0.5'
                }`}
              >
                <div>
                  <div className="h-[3px] w-full" style={getTierTopBarStyle(aug.tier)} />

                  <div className="p-4 sm:p-5 space-y-3.5">
                    {/* Meta superior sem pílulas excessivas */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded border flex items-center justify-center shrink-0 ${getTierIconContainerClass(aug.tier)}`}
                        >
                          {renderAugmentIcon(aug.icon, 'w-5 h-5')}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono uppercase tracking-[0.06em] flex flex-wrap items-center gap-x-1.5">
                            <span className={`font-semibold ${getTierTextClass(aug.tier)}`}>
                              {aug.tierLabel}
                            </span>
                            <span className="text-[#6E7C8C]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#8793A1]">{aug.categoryLabel}</span>
                          </div>
                          <h3
                            className="text-base font-bold text-[#F0F2F5] leading-snug mt-0.5"
                            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                          >
                            {aug.name}
                          </h3>
                        </div>
                      </div>

                      {isSelected && (
                        <span className="w-6 h-6 rounded bg-[#38C8E8] text-[#080A0E] flex items-center justify-center shrink-0">
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        </span>
                      )}
                    </div>

                    {/* Benefício principal */}
                    <div className="border-t border-[#1D2430] pt-3 space-y-2">
                      <div className="text-xs font-semibold text-[#F0F2F5]">{aug.summary}</div>
                      <p className="text-xs text-[#A9B5C2] leading-relaxed">{aug.description}</p>
                    </div>

                    {/* Bloco explícito de contrapartida para Risco e Recompensa */}
                    {aug.drawback && (
                      <div className="rounded border border-amber-500/35 bg-amber-500/8 px-3 py-2 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.06em] text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Contrapartida</span>
                        </div>
                        <p className="text-[11px] text-amber-100/90 leading-relaxed">
                          {aug.drawback}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rodapé: Reroll individual do slot (estilo TFT) */}
                <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-[#1A222E] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={mutatingRun || slotUsedReroll}
                    onClick={(e) => {
                      e.stopPropagation();
                      setRerollingSlot(slotIdx);
                      onRerollSlot(slotIdx);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded text-xs font-medium border transition-colors ${
                      slotUsedReroll
                        ? 'border-[#1E2633] bg-[#090C11] text-[#5B6775] cursor-not-allowed'
                        : 'border-[#28313C] bg-[#121822] text-[#C3CCD6] hover:text-[#F0F2F5] hover:border-[#38C8E8]/60 cursor-pointer'
                    }`}
                  >
                    {isRerollingThis ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{slotUsedReroll ? 'Reroll usado' : 'Trocar carta (1)'}</span>
                  </button>

                  <span
                    className={`text-[11px] font-mono ${
                      isSelected ? 'text-[#38C8E8] font-semibold' : 'text-[#6E7C8C]'
                    }`}
                  >
                    {isSelected ? 'Selecionada' : 'Clique para escolher'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Barra de confirmação */}
        <div className="rounded border border-[#28313C] bg-[#0B0E14] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#C3CCD6]">
            {selectedAugment ? (
              <span>
                Carta selecionada:{' '}
                <strong className="text-[#F0F2F5]">{selectedAugment.name}</strong>{' '}
                <span className="text-[#8793A1]">({selectedAugment.summary})</span>
              </span>
            ) : (
              <span className="text-[#8793A1]">
                Selecione uma das 3 cartas acima para confirmar seu Augment #{draft.pickIndex}.
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedAugment || mutatingRun}
            onClick={() => {
              if (selectedAugment) onPickAugment(selectedAugment.id);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded text-xs font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {mutatingRun && rerollingSlot === null ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Aplicando Augment...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {selectedAugment
                    ? `Confirmar ${selectedAugment.name}`
                    : `Confirmar Augment #${draft.pickIndex}`}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Augments já ativos (Andares 5 e 10) + Equipe atual para referência */}
        {(run.activeAugments?.length ?? 0) > 0 && (
          <div className="border-t border-[#28313C] pt-4">
            <ActiveAugmentsStrip
              augments={run.activeAugments || []}
              currentFloor={run.currentFloor}
            />
          </div>
        )}

        {run.party.length > 0 && (
          <div className="border-t border-[#28313C] pt-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8793A1]">
              Sua Equipe Atual ({run.party.length}/6)
            </div>
            <PvEPokemonStrip pokemon={run.party} detailed />
          </div>
        )}
      </div>
    </section>
  );
};
