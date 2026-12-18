import React from 'react';
import {
  CheckCircle2,
  GitBranch,
  Lock,
  Package,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { PvEShopDivision } from '../../../domain/models/pve';

interface TowerShopForkProps {
  chosenDivision: PvEShopDivision | null;
  itemCost: number;
  moveCost: number;
  abilityCost: number;
  baseItemCost: number;
  baseMoveCost: number;
  baseAbilityCost: number;
  itemShopBlocked: boolean;
  itemShopBlockedBy?: string | null;
  mutatingRun: boolean;
  onChooseDivision: (division: PvEShopDivision) => void;
}

const formatCostText = (cost: number, base: number) => {
  if (cost === 0) return 'Grátis';
  if (cost < base) return `${cost} moedas (era ${base})`;
  return `${cost} moedas`;
};

export const TowerShopFork: React.FC<TowerShopForkProps> = ({
  chosenDivision,
  itemCost,
  moveCost,
  abilityCost,
  baseItemCost,
  baseMoveCost,
  baseAbilityCost,
  itemShopBlocked,
  itemShopBlockedBy,
  mutatingRun,
  onChooseDivision,
}) => {
  const divisions: Array<{
    id: PvEShopDivision;
    title: string;
    subtitle: string;
    costLabel: string;
    blocked: boolean;
    blockedReason?: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'items',
      title: 'Loja de Itens',
      subtitle: 'Vitrine sorteada de itens competitivos únicos (Item Clause).',
      costLabel: formatCostText(itemCost, baseItemCost),
      blocked: itemShopBlocked,
      blockedReason: itemShopBlocked
        ? `Bloqueada por ${itemShopBlockedBy || 'Augment'}`
        : undefined,
      Icon: Package,
    },
    {
      id: 'moves',
      title: 'Dojo de Golpes',
      subtitle: 'Substitua um golpe atual por outra opção legal do learnset.',
      costLabel: formatCostText(moveCost, baseMoveCost),
      blocked: false,
      Icon: Wand2,
    },
    {
      id: 'abilities',
      title: 'Laboratório de Habilidades',
      subtitle: 'Altere a habilidade de um Pokémon, incluindo Habilidade Oculta.',
      costLabel: formatCostText(abilityCost, baseAbilityCost),
      blocked: false,
      Icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-3" data-testid="tower-shop-fork">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F0F2F5]">
          <GitBranch className="w-4 h-4 text-[#38C8E8]" />
          <span>
            {chosenDivision
              ? 'Bifurcação da Loja definida neste andar'
              : 'Bifurcação da Loja · Escolha 1 tipo de loja após a vitória'}
          </span>
        </div>
        <span className="text-[11px] font-mono text-[#8793A1]">
          {chosenDivision
            ? 'As outras 2 divisões abrem na próxima vitória'
            : 'Tranca as outras 2 até o próximo andar'}
        </span>
      </div>

      {/* Conector visual da bifurcação em desktop */}
      <div className="hidden md:block h-5 w-full" aria-hidden="true">
        <svg viewBox="0 0 600 24" className="w-full h-full" preserveAspectRatio="none">
          <path
            d="M 300 0 C 300 12, 100 10, 100 24"
            fill="none"
            stroke={chosenDivision === 'items' ? '#fbbf24' : '#28313C'}
            strokeWidth={chosenDivision === 'items' ? 2 : 1.25}
          />
          <path
            d="M 300 0 L 300 24"
            fill="none"
            stroke={chosenDivision === 'moves' ? '#fbbf24' : '#28313C'}
            strokeWidth={chosenDivision === 'moves' ? 2 : 1.25}
          />
          <path
            d="M 300 0 C 300 12, 500 10, 500 24"
            fill="none"
            stroke={chosenDivision === 'abilities' ? '#fbbf24' : '#28313C'}
            strokeWidth={chosenDivision === 'abilities' ? 2 : 1.25}
          />
        </svg>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {divisions.map((div) => {
          const Icon = div.Icon;
          const isChosen = chosenDivision === div.id;
          const isLockedByFork = Boolean(chosenDivision && chosenDivision !== div.id);
          const disabled = mutatingRun || div.blocked || isLockedByFork || isChosen;

          return (
            <button
              key={div.id}
              type="button"
              disabled={disabled}
              aria-pressed={isChosen}
              onClick={() => onChooseDivision(div.id)}
              className={`rounded border p-3.5 text-left transition-colors duration-150 flex flex-col justify-between gap-2.5 ${
                isChosen
                  ? 'border-amber-400 bg-amber-500/12'
                  : div.blocked || isLockedByFork
                    ? 'border-[#1E2633] bg-[#090C11] opacity-50 cursor-not-allowed'
                    : 'border-[#28313C] bg-[#0B0E14] hover:border-amber-400/65 cursor-pointer'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      isChosen ? 'text-amber-300' : 'text-[#F0F2F5]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{div.title}</span>
                  </span>
                  {isChosen ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : div.blocked || isLockedByFork ? (
                    <Lock className="w-3.5 h-3.5 text-[#6E7C8C] shrink-0" />
                  ) : null}
                </div>
                <p className="text-[11px] text-[#8793A1] leading-snug">{div.subtitle}</p>
              </div>

              <div className="pt-2 border-t border-[#1D2430] flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className={div.blocked ? 'text-amber-300' : isChosen ? 'text-emerald-300' : 'text-[#C3CCD6]'}>
                  {div.blocked
                    ? div.blockedReason
                    : isChosen
                      ? 'Aberta neste andar'
                      : isLockedByFork
                        ? 'Trancada'
                        : div.costLabel}
                </span>
                {!div.blocked && !isLockedByFork && !isChosen && (
                  <span className="text-amber-300 font-semibold">Abrir</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
