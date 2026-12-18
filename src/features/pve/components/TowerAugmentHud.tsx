import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Flame,
  Gem,
  GitBranch,
  Lock,
  Package,
  Percent,
  Repeat,
  Scale,
  Shield,
  Sparkles,
  Store,
  Swords,
  Ticket,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import { PvEAugmentTier, PvEBossAugment, PvETowerAugment } from '../../../domain/models/pve';

export function renderAugmentIcon(iconName: string, className = 'w-4 h-4') {
  switch (iconName) {
    case 'coins':
      return <Coins className={className} />;
    case 'percent':
      return <Percent className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'trending-up':
      return <TrendingUp className={className} />;
    case 'ticket':
      return <Ticket className={className} />;
    case 'package':
      return <Package className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'wand':
      return <Wand2 className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'arrow-up-circle':
      return <ArrowUpCircle className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'swords':
      return <Swords className={className} />;
    case 'git-branch':
      return <GitBranch className={className} />;
    case 'repeat':
      return <Repeat className={className} />;
    case 'alert-triangle':
      return <AlertTriangle className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function getTierTopBarStyle(tier: PvEAugmentTier): React.CSSProperties {
  if (tier === 'prismatic') {
    return { background: 'var(--gls-rainbow)' };
  }
  if (tier === 'gold') {
    return { background: 'linear-gradient(90deg, #F59E0B, #FCD34D, #D97706)' };
  }
  return { background: 'linear-gradient(90deg, #64748B, #CBD5E1, #64748B)' };
}

export function getTierTextClass(tier: PvEAugmentTier): string {
  if (tier === 'prismatic') return 'text-[#38C8E8]';
  if (tier === 'gold') return 'text-amber-300';
  return 'text-slate-300';
}

export function getTierIconContainerClass(tier: PvEAugmentTier): string {
  if (tier === 'prismatic') {
    return 'bg-[#111D2C] border-[#38C8E8]/45 text-[#38C8E8]';
  }
  if (tier === 'gold') {
    return 'bg-[#1F1A10] border-amber-400/45 text-amber-300';
  }
  return 'bg-[#151B24] border-slate-400/35 text-slate-300';
}

const AUGMENT_MILESTONE_FLOORS = [1, 5, 10];

export const ActiveAugmentsStrip: React.FC<{
  augments: PvETowerAugment[];
  currentFloor: number;
}> = ({ augments, currentFloor }) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="font-mono uppercase tracking-[0.08em] text-[#8793A1]">
          Augments da Run ({augments.length}/3)
        </div>
        <span className="text-[#6E7C8C]">
          Escolhas nos andares 1, 5 e 10 · clique em um Augment para ver detalhes
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {AUGMENT_MILESTONE_FLOORS.map((floor, idx) => {
          const aug = augments[idx] || null;
          const isExpanded = expandedIndex === idx;

          if (!aug) {
            return (
              <div
                key={`slot-${floor}`}
                className="rounded border border-dashed border-[#26303D] bg-[#0B0E14]/70 px-3 py-2.5 flex items-center gap-2.5 text-[#6E7C8C]"
              >
                <div className="w-7 h-7 rounded bg-[#111620] border border-[#222B36] flex items-center justify-center shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#8793A1]">
                    Augment #{idx + 1} · Andar {floor}
                  </div>
                  <div className="text-[11px] font-mono">
                    {currentFloor < floor
                      ? `Libera ao entrar no Andar ${floor}`
                      : 'Pendente neste andar'}
                  </div>
                </div>
              </div>
            );
          }

          return (
            <button
              key={aug.id}
              type="button"
              onClick={() => setExpandedIndex(isExpanded ? null : idx)}
              aria-expanded={isExpanded}
              className="rounded border border-[#28313C] hover:border-[#3E4C5E] bg-[#0B0E14] overflow-hidden text-left transition-colors cursor-pointer"
            >
              <div className="h-[2px] w-full" style={getTierTopBarStyle(aug.tier)} />
              <div className="px-3 py-2.5 space-y-1.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 mt-0.5 ${getTierIconContainerClass(aug.tier)}`}
                  >
                    {renderAugmentIcon(aug.icon, 'w-3.5 h-3.5')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F0F2F5] truncate">{aug.name}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#8793A1] shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#8793A1] shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.04em] text-[#8793A1] flex items-center gap-1.5">
                      <span className={getTierTextClass(aug.tier)}>{aug.tierLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Andar {aug.chosenFloor ?? floor}</span>
                    </div>
                    <div className="text-[11px] text-[#C3CCD6] mt-0.5 line-clamp-1">
                      {aug.summary}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#1D2430] pt-2 space-y-1.5 text-[11px]">
                    <p className="text-[#C3CCD6] leading-relaxed">{aug.description}</p>
                    {aug.drawback && (
                      <div className="rounded border border-amber-500/35 bg-amber-500/8 px-2 py-1.5 text-amber-200">
                        <span className="font-mono text-[10px] uppercase font-bold tracking-[0.05em] block text-amber-300">
                          Contrapartida
                        </span>
                        <span>{aug.drawback}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const BossAugmentCallout: React.FC<{
  bossAugment: PvEBossAugment;
  bossName?: string | null;
  compact?: boolean;
}> = ({ bossAugment, bossName, compact = false }) => {
  return (
    <div className="rounded border border-red-500/40 bg-[#170F14] overflow-hidden">
      <div
        className="h-[2px] w-full"
        style={{ background: 'linear-gradient(90deg, #EF4444, #F59E0B, #EF4444)' }}
      />
      <div className={compact ? 'px-3.5 py-2.5 flex items-start gap-3' : 'p-3.5 flex items-start gap-3'}>
        <div className="w-8 h-8 rounded bg-red-500/15 border border-red-500/40 text-red-300 flex items-center justify-center shrink-0 mt-0.5">
          {renderAugmentIcon(bossAugment.icon, 'w-4 h-4')}
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono uppercase tracking-[0.06em] text-red-300">
            <span>Augment do Chefe Marco · Andar {bossAugment.floor}</span>
            {bossName && (
              <>
                <span className="text-[#6E7C8C]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#F0F2F5]">{bossName}</span>
              </>
            )}
          </div>
          <div className="text-xs font-bold text-[#F0F2F5]">{bossAugment.name}</div>
          <p className="text-[11px] text-[#C3CCD6] leading-relaxed">
            {compact ? bossAugment.summary : bossAugment.description}
          </p>
        </div>
      </div>
    </div>
  );
};
