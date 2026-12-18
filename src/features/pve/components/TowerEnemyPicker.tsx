import React from 'react';
import {
  Check,
  Coins,
  Crown,
  Flame,
  Loader2,
  Shield,
  Swords,
  Target,
} from 'lucide-react';
import {
  PvEEnemyTier,
  PvETowerEnemyKeySprite,
  PvETowerEnemyOption,
} from '../../../domain/models/pve';
import { getPvESpriteCandidates } from '../../../domain/pveRules';
import { BossAugmentCallout } from './TowerAugmentHud';

interface TowerEnemyPickerProps {
  floor: number;
  format: 'singles' | 'doubles';
  partySize: number;
  options: PvETowerEnemyOption[];
  selectedTier: PvEEnemyTier | null;
  onSelectTier: (tier: PvEEnemyTier) => void;
  onHoverTier: (tier: PvEEnemyTier | null) => void;
  onStartBattle: () => void;
  starting: boolean;
  mutatingRun: boolean;
}

const TIER_UI: Record<
  PvEEnemyTier,
  {
    borderSelected: string;
    borderIdle: string;
    bgSelected: string;
    accentText: string;
    Icon: React.ComponentType<{ className?: string }>;
    multLabel: string;
  }
> = {
  easy: {
    borderSelected: 'border-emerald-400',
    borderIdle: 'border-[#252E3A] hover:border-emerald-500/60',
    bgSelected: 'bg-emerald-500/10',
    accentText: 'text-emerald-300',
    Icon: Shield,
    multLabel: '0,8x',
  },
  normal: {
    borderSelected: 'border-[#38C8E8]',
    borderIdle: 'border-[#252E3A] hover:border-[#38C8E8]/60',
    bgSelected: 'bg-[#38C8E8]/10',
    accentText: 'text-[#38C8E8]',
    Icon: Target,
    multLabel: '1,0x',
  },
  hard: {
    borderSelected: 'border-rose-400',
    borderIdle: 'border-[#252E3A] hover:border-rose-500/60',
    bgSelected: 'bg-rose-500/10',
    accentText: 'text-rose-300',
    Icon: Flame,
    multLabel: '1,35x',
  },
  milestone: {
    borderSelected: 'border-amber-400',
    borderIdle: 'border-amber-500/45 hover:border-amber-400',
    bgSelected: 'bg-amber-500/10',
    accentText: 'text-amber-300',
    Icon: Crown,
    multLabel: 'Marco',
  },
};

const KeySpriteThumb: React.FC<{ mon: PvETowerEnemyKeySprite }> = ({ mon }) => {
  const candidates = getPvESpriteCandidates(mon.dexNum, mon.species, mon.spriteId);
  const [idx, setIdx] = React.useState(0);
  const src = candidates[idx];

  return (
    <div
      className="w-12 h-12 rounded border border-[#222B36] bg-[#10151F] flex items-center justify-center shrink-0 overflow-hidden"
      title={mon.species}
    >
      {src ? (
        <img
          src={src}
          alt={mon.species}
          className="w-11 h-11 object-contain"
          loading="lazy"
          onError={() => {
            if (idx + 1 < candidates.length) {
              setIdx(idx + 1);
            }
          }}
        />
      ) : (
        <span className="text-[10px] font-mono text-[#6E7C8C]">
          {mon.species.slice(0, 3).toUpperCase()}
        </span>
      )}
    </div>
  );
};

export const TowerEnemyPicker: React.FC<TowerEnemyPickerProps> = ({
  floor,
  format,
  partySize,
  options,
  selectedTier,
  onSelectTier,
  onHoverTier,
  onStartBattle,
  starting,
  mutatingRun,
}) => {
  const isMilestoneFloor = options.length === 1 && options[0]?.isMilestone;
  const activeOption = isMilestoneFloor
    ? options[0]
    : options.find((opt) => opt.tier === selectedTier) || null;

  return (
    <section className="gls-panel overflow-hidden">
      {isMilestoneFloor && (
        <div className="h-[2px] w-full" style={{ background: 'var(--gls-rainbow)' }} />
      )}

      <div className="p-4 sm:p-5 space-y-4">
        <div className="border-b border-[#222B36] pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              className="text-lg font-bold text-[#F0F2F5]"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              {isMilestoneFloor
                ? `Chefe de Marco · Andar ${String(floor).padStart(2, '0')}`
                : `Escolha seu Oponente · Andar ${String(floor).padStart(2, '0')}`}
            </h2>
            <p className="text-xs text-[#8793A1]">
              {isMilestoneFloor
                ? 'Todos os caminhos convergem para o guardião do setor.'
                : 'Avalie risco e recompensa pela especialidade, tipo dominante e sprites chave.'}
            </p>
          </div>
          {!isMilestoneFloor && (
            <span className="text-[11px] font-mono text-[#6E7C8C]">
              3 opções · Global do Dia
            </span>
          )}
        </div>

        <div
          className={`grid grid-cols-1 gap-3 ${
            isMilestoneFloor ? 'max-w-xl' : 'md:grid-cols-3'
          }`}
          data-testid="tower-enemy-options"
        >
          {options.map((opt) => {
            const ui = TIER_UI[opt.tier] || TIER_UI.normal;
            const TierIcon = ui.Icon;
            const isSelected = isMilestoneFloor || selectedTier === opt.tier;

            return (
              <button
                key={opt.tier}
                type="button"
                disabled={starting || mutatingRun}
                aria-pressed={isSelected}
                onMouseEnter={() => onHoverTier(opt.tier)}
                onMouseLeave={() => onHoverTier(null)}
                onFocus={() => onHoverTier(opt.tier)}
                onBlur={() => onHoverTier(null)}
                onClick={() => onSelectTier(opt.tier)}
                className={`text-left rounded border p-3.5 transition-colors duration-150 flex flex-col justify-between gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isSelected
                    ? `${ui.borderSelected} ${ui.bgSelected}`
                    : `${ui.borderIdle} bg-[#0B0E14]`
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${ui.accentText}`}>
                      <TierIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300 tabular-nums">
                      <Coins className="w-3 h-3" />
                      <span>+{opt.estimatedCoins}</span>
                    </span>
                  </div>

                  <div>
                    <div
                      className="text-sm font-bold text-[#F0F2F5] truncate"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {opt.trainerName}
                    </div>
                    <div className="text-[11px] text-[#8793A1] truncate">
                      {opt.trainerTitle}
                    </div>
                  </div>

                  <div className="text-[11px] font-mono text-[#C3CCD6] space-y-1 border-t border-[#1D2430] pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E7C8C]">Especialidade</span>
                      <span className="text-right truncate">{opt.specialty}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E7C8C]">Tipo dominante</span>
                      <span className="text-right text-[#38C8E8]">{opt.dominantTypeLabel}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E7C8C]">Recompensa</span>
                      <span className={`text-right tabular-nums ${ui.accentText}`}>
                        {ui.multLabel}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#6E7C8C]">
                      Sprites chave · equipe de {opt.teamSize}
                    </div>
                    <div className="flex items-center gap-2">
                      {opt.keySprites.slice(0, 3).map((mon, idx) => (
                        <KeySpriteThumb key={`${opt.tier}-${mon.species}-${idx}`} mon={mon} />
                      ))}
                    </div>
                  </div>
                </div>

                {!isMilestoneFloor && (
                  <div className="pt-2 border-t border-[#1D2430] flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#6E7C8C] truncate">{opt.difficultyLabel}</span>
                    {isSelected ? (
                      <span className={`inline-flex items-center gap-1 font-semibold ${ui.accentText}`}>
                        <Check className="w-3.5 h-3.5" />
                        <span>Selecionado</span>
                      </span>
                    ) : (
                      <span className="text-[#C3CCD6] font-medium">Escolher</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {isMilestoneFloor && activeOption?.bossAugment && (
          <BossAugmentCallout
            bossAugment={activeOption.bossAugment}
            bossName={activeOption.trainerName}
          />
        )}

        <div className="border-t border-[#222B36] pt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#8793A1]">
            {activeOption
              ? format === 'doubles'
                ? `${activeOption.trainerName} · Doubles (traz ${partySize}, escolhe 4) · derrota encerra a run.`
                : `${activeOption.trainerName} · ${partySize}v${activeOption.teamSize} · derrota encerra a run.`
              : 'Selecione Fácil, Normal ou Difícil para liberar a batalha.'}
          </div>

          <button
            type="button"
            disabled={starting || mutatingRun || !activeOption}
            onClick={onStartBattle}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded text-sm font-semibold bg-[#38C8E8] text-[#080A0E] hover:bg-[#5DD5F0] transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {starting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Abrindo Arena...</span>
              </>
            ) : (
              <>
                <Swords className="w-4 h-4" />
                <span>
                  {activeOption
                    ? `Desafiar ${activeOption.label} · Andar ${floor}`
                    : `Escolha um oponente`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
