import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Package,
  Shield,
  Sparkles,
  Target,
  Wand2,
} from 'lucide-react';
import {
  PvEEnemyTier,
  PvEShopDivision,
  PvETowerMapNode,
} from '../../../domain/models/pve';

interface TowerRouteMapProps {
  mapNodes: PvETowerMapNode[];
  currentFloor: number;
  totalFloors: number;
  floorsCleared: number;
  selectedEnemyTier?: PvEEnemyTier | null;
  hoveredTier?: PvEEnemyTier | null;
  onSelectTier?: (tier: PvEEnemyTier) => void;
  onHoverTier?: (tier: PvEEnemyTier | null) => void;
  interactive?: boolean;
  isVictory?: boolean;
  isDefeated?: boolean;
  compactOnMobile?: boolean;
}

const LANE_X: Record<'easy' | 'normal' | 'hard' | 'milestone', number> = {
  easy: 34,
  normal: 88,
  hard: 142,
  milestone: 88,
};

const ROW_HEIGHT = 40;
const SVG_WIDTH = 176;

const TIER_STROKE: Record<PvEEnemyTier, string> = {
  easy: '#34d399',
  normal: '#38c8e8',
  hard: '#fb7185',
  milestone: '#fbbf24',
};

const TIER_NODE_LABEL: Record<PvEEnemyTier, string> = {
  easy: 'Fácil',
  normal: 'Normal',
  hard: 'Difícil',
  milestone: 'Marco',
};

const SHOP_META: Record<PvEShopDivision, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  items: { label: 'Itens', Icon: Package },
  moves: { label: 'Golpes', Icon: Wand2 },
  abilities: { label: 'Habilidades', Icon: Sparkles },
};

const SECTOR_LABELS: Record<string, string> = {
  summit: 'Cúpula · 11–15',
  'high-tier': 'Alto Escalão · 6–10',
  regional: 'Regional · 1–5',
};

export const TowerRouteMap: React.FC<TowerRouteMapProps> = ({
  mapNodes,
  currentFloor,
  totalFloors,
  floorsCleared,
  selectedEnemyTier = null,
  hoveredTier = null,
  onSelectTier,
  onHoverTier,
  interactive = false,
  isVictory = false,
  isDefeated = false,
  compactOnMobile = true,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentRowRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const safeNodes = mapNodes.length > 0 ? mapNodes : [];
  const orderedTopDown = [...safeNodes].sort((a, b) => b.floor - a.floor);
  const remainingFloors = isVictory
    ? 0
    : Math.max(0, totalFloors - floorsCleared);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || safeNodes.length === 0) return;
    const frame = window.requestAnimationFrame(() => {
      const paddingTop = 12;
      const rowCenterY = (totalFloors - currentFloor) * ROW_HEIGHT + ROW_HEIGHT / 2 + paddingTop;
      const targetTop = Math.max(0, rowCenterY - container.clientHeight / 2);
      container.scrollTop = targetTop;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentFloor, totalFloors, safeNodes.length, mobileOpen]);

  const getYForFloor = (floor: number) => {
    const idxFromTop = totalFloors - floor;
    return idxFromTop * ROW_HEIGHT + ROW_HEIGHT / 2;
  };

  const getNodeCenterX = (node: PvETowerMapNode, tier?: PvEEnemyTier | null) => {
    if (node.isMilestone) return LANE_X.milestone;
    if (tier && tier !== 'milestone') return LANE_X[tier];
    if (node.historyEntry?.tier && node.historyEntry.tier !== 'milestone') {
      return LANE_X[node.historyEntry.tier];
    }
    return LANE_X.normal;
  };

  const activeHighlightTier = hoveredTier || selectedEnemyTier;
  const svgHeight = Math.max(ROW_HEIGHT, orderedTopDown.length * ROW_HEIGHT);

  const renderTierGlyph = (tier: PvEEnemyTier, className = 'w-3 h-3') => {
    if (tier === 'milestone') return <Crown className={className} />;
    if (tier === 'easy') return <Shield className={className} />;
    if (tier === 'hard') return <Flame className={className} />;
    return <Target className={className} />;
  };

  const mapBody = (
    <div
      ref={scrollRef}
      className="relative max-h-[420px] lg:max-h-[468px] overflow-y-auto px-2 py-3"
      data-testid="tower-route-map"
    >
      <div className="relative mx-auto" style={{ height: svgHeight, width: '100%', maxWidth: 268 }}>
        <svg
          width={SVG_WIDTH}
          height={svgHeight}
          viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
          className="absolute left-8 top-0 pointer-events-none"
          aria-hidden="true"
        >
          {orderedTopDown.map((upper) => {
            if (upper.floor <= 1) return null;
            const lower = safeNodes.find((n) => n.floor === upper.floor - 1);
            if (!lower) return null;
            const yUpper = getYForFloor(upper.floor);
            const yLower = getYForFloor(lower.floor);
            const midY = (yUpper + yLower) / 2;

            const isClearedEdge = upper.state === 'cleared' && lower.state === 'cleared';
            const isActiveIncoming =
              upper.state === 'current' &&
              (lower.state === 'cleared' || lower.floor === currentFloor - 1);

            const drawCurve = (
              key: string,
              x1: number,
              x2: number,
              stroke: string,
              width: number,
              opacity: number,
              dashed = false
            ) => (
              <path
                key={key}
                d={`M ${x1} ${yLower} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${yUpper}`}
                fill="none"
                stroke={stroke}
                strokeWidth={width}
                strokeOpacity={opacity}
                strokeDasharray={dashed ? '3 4' : undefined}
                strokeLinecap="round"
              />
            );

            if (isClearedEdge) {
              const xLower = getNodeCenterX(lower);
              const xUpper = getNodeCenterX(upper);
              const edgeColor =
                upper.historyEntry?.tier ? TIER_STROKE[upper.historyEntry.tier] : '#38c8e8';
              return (
                <g key={`edge-${upper.floor}`}>
                  {drawCurve(`c-${upper.floor}`, xLower, xUpper, edgeColor, 2.25, 0.9)}
                </g>
              );
            }

            if (isActiveIncoming) {
              const xLower = getNodeCenterX(lower);
              const targetTiers: PvEEnemyTier[] = upper.isMilestone
                ? ['milestone']
                : ['easy', 'normal', 'hard'];
              return (
                <g key={`active-${upper.floor}`}>
                  {targetTiers.map((t) => {
                    const isFocused = activeHighlightTier === t || upper.isMilestone;
                    const xUpper = LANE_X[t];
                    return drawCurve(
                      `a-${upper.floor}-${t}`,
                      xLower,
                      xUpper,
                      isFocused ? TIER_STROKE[t] : '#384658',
                      isFocused ? 2.2 : 1.3,
                      isFocused ? 0.95 : 0.45,
                      !isFocused
                    );
                  })}
                </g>
              );
            }

            const upperLanes: PvEEnemyTier[] = upper.isMilestone
              ? ['milestone']
              : ['easy', 'normal', 'hard'];
            const lowerLanes: PvEEnemyTier[] = lower.isMilestone
              ? ['milestone']
              : ['easy', 'normal', 'hard'];

            const pairs: Array<[number, number]> = [];
            if (upper.isMilestone) {
              lowerLanes.forEach((lt) => pairs.push([LANE_X[lt], LANE_X.milestone]));
            } else if (lower.isMilestone) {
              upperLanes.forEach((ut) => pairs.push([LANE_X.milestone, LANE_X[ut]]));
            } else {
              pairs.push([LANE_X.easy, LANE_X.easy]);
              pairs.push([LANE_X.normal, LANE_X.normal]);
              pairs.push([LANE_X.hard, LANE_X.hard]);
            }

            return (
              <g key={`up-${upper.floor}`}>
                {pairs.map(([x1, x2], idx) =>
                  drawCurve(`u-${upper.floor}-${idx}`, x1, x2, '#222b36', 1.1, 0.75, true)
                )}
              </g>
            );
          })}
        </svg>

        {orderedTopDown.map((node) => {
          const isCurrent = node.state === 'current';
          const isCleared = node.state === 'cleared';
          const isSectorTop = node.floor === 15 || node.floor === 10 || node.floor === 5;
          const shopDivision = node.historyEntry?.shopDivision;
          const ShopIcon = shopDivision ? SHOP_META[shopDivision].Icon : null;
          const lanes: PvEEnemyTier[] = node.isMilestone
            ? ['milestone']
            : ['easy', 'normal', 'hard'];

          return (
            <div
              key={node.floor}
              ref={isCurrent ? currentRowRef : undefined}
              className="absolute left-0 right-0 flex items-center"
              style={{
                top: (totalFloors - node.floor) * ROW_HEIGHT,
                height: ROW_HEIGHT,
              }}
            >
              <div className="w-8 pr-1 flex flex-col items-end justify-center shrink-0 leading-none">
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    isCurrent
                      ? 'text-[#38C8E8] font-bold'
                      : isCleared
                        ? 'text-[#C3CCD6]'
                        : 'text-[#637080]'
                  }`}
                >
                  {String(node.floor).padStart(2, '0')}
                </span>
                {node.hasAugment && (
                  <span
                    className="text-[8px] font-mono text-amber-300 mt-0.5"
                    title={`Escolha de Augment no Andar ${node.floor}`}
                  >
                    AUG
                  </span>
                )}
              </div>

              <div className="relative h-full shrink-0" style={{ width: SVG_WIDTH }}>
                {lanes.map((tier) => {
                  const chosenPast = isCleared && (
                    node.isMilestone
                      ? true
                      : (node.historyEntry?.tier || 'normal') === tier
                  );
                  const isSelectedHere = isCurrent && selectedEnemyTier === tier;
                  const isHoveredHere = isCurrent && hoveredTier === tier;
                  const isClickable = interactive && isCurrent && Boolean(onSelectTier);
                  const xCenter = LANE_X[tier];

                  const nodeColorClass = chosenPast
                    ? tier === 'easy'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : tier === 'hard'
                        ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                        : tier === 'milestone'
                          ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                          : 'border-[#38C8E8] bg-[#38C8E8]/25 text-[#38C8E8]'
                    : isSelectedHere || isHoveredHere
                      ? tier === 'easy'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 scale-110'
                        : tier === 'hard'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200 scale-110'
                          : tier === 'milestone'
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200 scale-110'
                            : 'border-[#38C8E8] bg-[#38C8E8]/20 text-[#38C8E8] scale-110'
                      : isCurrent
                        ? tier === 'easy'
                          ? 'border-emerald-500/55 bg-[#0F1B18] text-emerald-300'
                          : tier === 'hard'
                            ? 'border-rose-500/55 bg-[#1D1216] text-rose-300'
                            : tier === 'milestone'
                              ? 'border-amber-400/70 bg-[#1D1910] text-amber-300'
                              : 'border-[#38C8E8]/60 bg-[#0D1A24] text-[#38C8E8]'
                        : isCleared
                          ? 'border-[#1E2633] bg-[#0A0E14] text-[#394554] opacity-40'
                          : isDefeated && node.floor === currentFloor
                            ? 'border-rose-500/45 bg-[#191114] text-rose-300/70'
                            : 'border-[#252E3A] bg-[#0C1017] text-[#556272]';

                  const sizeClass = node.isMilestone ? 'w-7 h-7' : isCurrent || chosenPast ? 'w-6 h-6' : 'w-5 h-5';

                  return (
                    <button
                      key={`${node.floor}-${tier}`}
                      type="button"
                      disabled={!isClickable}
                      aria-label={`Andar ${node.floor} · ${TIER_NODE_LABEL[tier]}${chosenPast ? ' (vencido)' : isCurrent ? ' (atual)' : ''}`}
                      onMouseEnter={isClickable ? () => onHoverTier?.(tier) : undefined}
                      onMouseLeave={isClickable ? () => onHoverTier?.(null) : undefined}
                      onFocus={isClickable ? () => onHoverTier?.(tier) : undefined}
                      onBlur={isClickable ? () => onHoverTier?.(null) : undefined}
                      onClick={isClickable ? () => onSelectTier?.(tier) : undefined}
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full border flex items-center justify-center transition-transform duration-150 ${sizeClass} ${nodeColorClass} ${
                        isClickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'
                      }`}
                      style={{ left: xCenter }}
                    >
                      {renderTierGlyph(tier, node.isMilestone ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5')}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 min-w-0 pl-1 flex items-center gap-1">
                {ShopIcon && shopDivision ? (
                  <span
                    className="inline-flex items-center gap-0.5 text-[9px] font-mono text-[#8793A1]"
                    title={`Loja escolhida: ${SHOP_META[shopDivision].label}`}
                  >
                    <ShopIcon className="w-2.5 h-2.5 text-[#38C8E8]" />
                  </span>
                ) : isCurrent ? (
                  <span className="text-[9px] font-mono uppercase tracking-[0.04em] text-[#38C8E8] truncate">
                    Atual
                  </span>
                ) : isSectorTop ? (
                  <span
                    className="text-[8px] font-mono text-[#6E7C8C] truncate"
                    title={SECTOR_LABELS[node.sectorId] || node.sectorName}
                  >
                    Marco
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside className="gls-panel overflow-hidden">
      <div className="px-4 py-3 border-b border-[#222B36] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#8793A1]">
            Mapa da Torre
          </div>
          <div className="font-mono text-xs font-semibold text-[#F0F2F5] tabular-nums">
            {isVictory
              ? `Concluída · ${totalFloors}/${totalFloors}`
              : `Andar ${String(currentFloor).padStart(2, '0')}/${totalFloors} · Faltam ${remainingFloors}`}
          </div>
        </div>

        {compactOnMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#28313C] bg-[#0B0E14] text-[11px] font-medium text-[#C3CCD6] hover:text-[#F0F2F5] cursor-pointer"
          >
            <span>{mobileOpen ? 'Ocultar' : 'Ver mapa'}</span>
            {mobileOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      <div className={compactOnMobile && !mobileOpen ? 'hidden lg:block' : 'block'}>
        {mapBody}
        <div className="px-3 py-2 border-t border-[#1D2430] bg-[#0B0E14]/60 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] font-mono text-[#8793A1]">
          <span className="inline-flex items-center gap-1">
            <Shield className="w-2.5 h-2.5 text-emerald-400" />
            <span>Fácil</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Target className="w-2.5 h-2.5 text-[#38C8E8]" />
            <span>Normal</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Flame className="w-2.5 h-2.5 text-rose-400" />
            <span>Difícil</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Crown className="w-2.5 h-2.5 text-amber-400" />
            <span>Marco</span>
          </span>
        </div>
      </div>
    </aside>
  );
};
