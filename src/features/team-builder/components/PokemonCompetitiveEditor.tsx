import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Sparkles,
  Swords,
  Backpack,
  Trash2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  BarChart3,
  RotateCcw,
  RefreshCw,
  Gauge,
} from 'lucide-react';
import { StatSpread, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { BaseStats, StatKey } from '../../../domain/models/pokemon';
import { NATURES, STAT_SHORT_LABELS } from '../../../domain/constants/natures';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import {
  calculateFinalStats,
  getNatureMultiplier,
  getTotalEvs,
  MAX_SINGLE_STAT_EV,
  MAX_TOTAL_EVS,
} from '../../../domain/calculators/statCalculator';
import { calculateEffectiveBattleSpeed } from '../../../domain/calculators/speedTier';
import { calculateDefensiveMatchups } from '../../../domain/calculators/typeChart';
import {
  fetchAbilityDetail,
  fetchItemDetail,
  fetchMoveDetail,
  fetchPokemonDetail,
  getItemSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { MoveSelectorModal } from './MoveSelectorModal';
import { ItemSelectorModal } from './ItemSelectorModal';

interface PokemonCompetitiveEditorProps {
  slotIndex: number;
  member: TeamMember;
  regulation: Regulation | null;
  onUpdate: (patch: Partial<TeamMember>) => void;
  onRemove: () => void;
  onRequestReplacePokemon: () => void;
}

const STAT_KEYS: StatKey[] = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];

const STAT_BAR_COLORS: Record<StatKey, string> = {
  hp: 'bg-emerald-500',
  attack: 'bg-rose-500',
  defense: 'bg-amber-500',
  specialAttack: 'bg-sky-500',
  specialDefense: 'bg-indigo-500',
  speed: 'bg-fuchsia-500',
};

interface EvPreset {
  id: string;
  label: string;
  evs: StatSpread;
}

const EV_PRESETS: EvPreset[] = [
  {
    id: 'phys-sweeper',
    label: '252 Atq / 252 Vel',
    evs: { hp: 4, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
  },
  {
    id: 'spec-sweeper',
    label: '252 Atq.Esp / 252 Vel',
    evs: { hp: 4, attack: 0, defense: 0, specialAttack: 252, specialDefense: 0, speed: 252 },
  },
  {
    id: 'phys-wall',
    label: '252 PS / 252 Def',
    evs: { hp: 252, attack: 0, defense: 252, specialAttack: 0, specialDefense: 4, speed: 0 },
  },
  {
    id: 'spec-wall',
    label: '252 PS / 252 Def.Esp',
    evs: { hp: 252, attack: 0, defense: 4, specialAttack: 0, specialDefense: 252, speed: 0 },
  },
  {
    id: 'bulky-atk',
    label: '252 PS / 252 Atq',
    evs: { hp: 252, attack: 252, defense: 4, specialAttack: 0, specialDefense: 0, speed: 0 },
  },
];

function computeWastedEvs(
  member: TeamMember,
  baseStats: BaseStats,
  targetStats: BaseStats,
  generation: number
): number {
  let wasted = 0;

  for (const key of STAT_KEYS) {
    const currentEv = member.evs[key];
    if (currentEv <= 0) continue;

    const targetValue = targetStats[key];
    let minUsefulEv = currentEv;

    for (let candidate = currentEv - 1; candidate >= 0; candidate--) {
      const testStats = calculateFinalStats({
        pokemonId: member.pokemonId,
        baseStats,
        evs: { ...member.evs, [key]: candidate },
        ivs: member.ivs,
        nature: member.nature,
        level: member.level,
        generation,
      });
      if (testStats[key] === targetValue) {
        minUsefulEv = candidate;
      } else {
        break;
      }
    }

    wasted += currentEv - minUsefulEv;
  }

  return wasted;
}

const MoveSlotRow: React.FC<{
  index: number;
  moveName: string | null;
  onOpenPicker: () => void;
  onClear: () => void;
}> = ({ index, moveName, onOpenPicker, onClear }) => {
  const { data: moveDetail } = useQuery({
    queryKey: ['move-detail', moveName],
    queryFn: () => fetchMoveDetail(moveName!),
    enabled: Boolean(moveName),
  });

  if (!moveName) {
    return (
      <button
        type="button"
        onClick={onOpenPicker}
        className="w-full px-2.5 py-2 rounded-lg border border-dashed border-slate-700 hover:border-indigo-500 bg-slate-950/60 hover:bg-slate-950 flex items-center justify-between text-[11px] text-slate-400 hover:text-indigo-300 transition-colors"
      >
        <span className="flex items-center gap-1.5 font-medium truncate">
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Golpe {index + 1}</span>
        </span>
        <span className="text-[10px] text-slate-500 shrink-0">Escolher</span>
      </button>
    );
  }

  return (
    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-1.5 min-w-0">
      <button
        type="button"
        onClick={onOpenPicker}
        className="flex-1 text-left min-w-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold text-white capitalize truncate">
            {moveName.replace(/-/g, ' ')}
          </span>
          {moveDetail && <TypeBadge type={moveDetail.type} size="sm" />}
        </div>
        {moveDetail && (
          <p className="text-[10px] text-slate-400 truncate leading-tight mt-0.5">
            {moveDetail.damageClass.toUpperCase()} • Pod:{' '}
            <strong className="text-slate-200">{moveDetail.power ?? '—'}</strong> • Acc:{' '}
            <strong className="text-slate-200">
              {moveDetail.accuracy !== null ? `${moveDetail.accuracy}%` : '—'}
            </strong>
          </p>
        )}
      </button>

      <button
        type="button"
        onClick={onClear}
        title="Limpar golpe"
        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-900 shrink-0"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
};

export const PokemonCompetitiveEditor: React.FC<PokemonCompetitiveEditorProps> = ({
  slotIndex,
  member,
  regulation,
  onUpdate,
  onRemove,
  onRequestReplacePokemon,
}) => {
  const [movePickerSlot, setMovePickerSlot] = useState<number | null>(null);
  const [isItemPickerOpen, setIsItemPickerOpen] = useState(false);

  const { data: detail, isLoading } = useQuery({
    queryKey: ['pokemon-detail', member.pokemonId],
    queryFn: () => fetchPokemonDetail(member.pokemonId),
  });

  const { data: abilityDetail } = useQuery({
    queryKey: ['ability-detail', member.ability],
    queryFn: () => fetchAbilityDetail(member.ability),
    enabled: Boolean(member.ability),
  });

  const { data: itemDetail } = useQuery({
    queryKey: ['item-detail', member.heldItem],
    queryFn: () => fetchItemDetail(member.heldItem!),
    enabled: Boolean(member.heldItem),
  });

  const generation = regulation?.generation ?? 9;
  const versionGroup = regulation?.versionGroup ?? 'scarlet-violet';
  const maxIv = generation <= 2 ? 15 : 31;

  const totalEvs = useMemo(() => getTotalEvs(member.evs), [member.evs]);
  const remainingEvs = Math.max(0, MAX_TOTAL_EVS - totalEvs);

  const finalStats = useMemo(() => {
    if (!detail) return null;
    return calculateFinalStats({
      pokemonId: member.pokemonId,
      baseStats: detail.baseStats,
      evs: member.evs,
      ivs: member.ivs,
      nature: member.nature,
      level: member.level,
      generation,
    });
  }, [detail, member.pokemonId, member.evs, member.ivs, member.nature, member.level, generation]);

  const altLevel = member.level === 50 ? 100 : 50;

  const altLevelStats = useMemo(() => {
    if (!detail) return null;
    return calculateFinalStats({
      pokemonId: member.pokemonId,
      baseStats: detail.baseStats,
      evs: member.evs,
      ivs: member.ivs,
      nature: member.nature,
      level: altLevel,
      generation,
    });
  }, [detail, member.pokemonId, member.evs, member.ivs, member.nature, altLevel, generation]);

  const wastedEvs = useMemo(() => {
    if (!detail || !finalStats || generation <= 2) return 0;
    return computeWastedEvs(member, detail.baseStats, finalStats, generation);
  }, [detail, finalStats, generation, member]);

  const speedAnalysis = useMemo(() => {
    if (!detail) return null;
    return calculateEffectiveBattleSpeed({
      baseSpeed: detail.baseStats.speed,
      ev: member.evs.speed,
      iv: member.ivs.speed,
      nature: member.nature,
      level: member.level,
      heldItem: member.heldItem,
      pokemonId: member.pokemonId,
      generation,
    });
  }, [
    detail,
    member.evs.speed,
    member.ivs.speed,
    member.nature,
    member.level,
    member.heldItem,
    member.pokemonId,
    generation,
  ]);

  const defensiveMatchups = useMemo(() => {
    if (!detail) return null;
    return calculateDefensiveMatchups(detail.types);
  }, [detail]);

  const handleEvChange = (stat: StatKey, rawValue: number) => {
    const clampedInput = Math.max(0, Math.min(MAX_SINGLE_STAT_EV, Math.floor(rawValue || 0)));
    const otherStatsSum = totalEvs - member.evs[stat];
    const maxAllowedForThisStat = Math.min(MAX_SINGLE_STAT_EV, MAX_TOTAL_EVS - otherStatsSum);
    const finalValue = Math.min(clampedInput, Math.max(0, maxAllowedForThisStat));

    onUpdate({
      evs: {
        ...member.evs,
        [stat]: finalValue,
      },
    });
  };

  const handleIvChange = (stat: StatKey, rawValue: number) => {
    const clamped = Math.max(0, Math.min(maxIv, Math.floor(rawValue || 0)));
    onUpdate({
      ivs: {
        ...member.ivs,
        [stat]: clamped,
      },
    });
  };

  const handleResetEvs = () => {
    onUpdate({
      evs: { hp: 0, attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
    });
  };

  const handleMaxAllIvs = () => {
    onUpdate({
      ivs: {
        hp: maxIv,
        attack: maxIv,
        defense: maxIv,
        specialAttack: maxIv,
        specialDefense: maxIv,
        speed: maxIv,
      },
    });
  };

  if (isLoading || !detail || !finalStats || !speedAnalysis) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center text-xs text-slate-400">
        Carregando dados competitivos do Pokémon selecionado...
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-slate-900 border border-indigo-500/50 p-3.5 space-y-3 shadow-xl">
      {/* Cabeçalho compacto com Identidade, Apelido, Nível e Ações */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={detail.artworkUrl}
            alt={detail.name}
            className="w-12 h-12 object-contain bg-slate-950 rounded-xl p-1 border border-slate-800 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-600/20 text-indigo-300 border border-indigo-500/30">
                Slot #{slotIndex + 1}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                #{String(detail.id).padStart(4, '0')}
              </span>
              <h3 className="text-base font-bold text-white capitalize truncate">
                {detail.name.replace(/-/g, ' ')}
              </h3>
              {detail.types.map((t) => (
                <TypeBadge key={t} type={t} size="sm" />
              ))}
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${speedAnalysis.tier.badgeClasses}`}
                title={speedAnalysis.tier.description}
              >
                <Gauge className="w-3 h-3" />
                <span>{speedAnalysis.tier.shortLabel}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Apelido</span>
            <input
              type="text"
              value={member.nickname ?? ''}
              onChange={(e) => onUpdate({ nickname: e.target.value })}
              placeholder={detail.name}
              className="w-24 sm:w-28 bg-transparent text-xs text-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Nv.</span>
            <input
              type="number"
              min={1}
              max={100}
              value={member.level}
              onChange={(e) =>
                onUpdate({
                  level: Math.max(1, Math.min(100, Number(e.target.value) || 50)),
                })
              }
              className="w-11 bg-transparent text-xs font-mono text-white text-right focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onRequestReplacePokemon}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Trocar</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/70 text-xs font-medium text-rose-200"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remover</span>
          </button>
        </div>
      </div>

      {/* Grid de 3 colunas: toda a build visível simultaneamente sem rolagem */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        {/* Coluna 1 (3 cols): Item Competitivo + Habilidade */}
        <div className="xl:col-span-3 flex flex-col gap-2.5">
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                <Backpack className="w-3.5 h-3.5 text-indigo-400" />
                <span>Item Competitivo</span>
              </span>
              <button
                type="button"
                onClick={() => setIsItemPickerOpen(true)}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300"
              >
                {member.heldItem ? 'Alterar' : '+ Escolher'}
              </button>
            </div>

            {member.heldItem ? (
              <div
                onClick={() => setIsItemPickerOpen(true)}
                className="cursor-pointer p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-indigo-500/60 flex items-center gap-2.5"
              >
                <img
                  src={itemDetail?.spriteUrl ?? getItemSpriteUrl(member.heldItem)}
                  alt={member.heldItem}
                  className="w-8 h-8 object-contain bg-slate-950 rounded-md p-0.5 border border-slate-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white capitalize truncate">
                    {member.heldItem.replace(/-/g, ' ')}
                  </p>
                  <p className="text-[10px] text-slate-400 line-clamp-2 leading-tight">
                    {itemDetail?.description ?? 'Carregando efeito...'}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsItemPickerOpen(true)}
                className="w-full py-2 px-2.5 rounded-lg border border-dashed border-slate-700 hover:border-indigo-500 text-[11px] text-slate-400 hover:text-indigo-300 text-left"
              >
                Nenhum item (Clique para equipar)
              </button>
            )}
          </div>

          <div className="flex-1 p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 flex flex-col justify-between">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Habilidade</span>
              </label>

              <div className="grid grid-cols-1 gap-1.5">
                {detail.abilities.map((ab) => {
                  const isSelected = member.ability === ab.name;
                  return (
                    <button
                      key={`${ab.name}-${ab.slot}`}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          ability: ab.name,
                          isHiddenAbility: ab.isHidden,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-all flex items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-indigo-600/20 border-indigo-500 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-semibold capitalize truncate">
                        {ab.name.replace(/-/g, ' ')}
                      </span>
                      <span
                        className={`text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                          ab.isHidden
                            ? 'bg-amber-950/70 text-amber-300 border border-amber-700/60'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {ab.isHidden ? 'Oculta' : 'Normal'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {abilityDetail && (
              <p className="text-[11px] text-slate-400 bg-slate-900/90 p-2 rounded-lg border border-slate-800/80 line-clamp-3 leading-snug">
                {abilityDetail.description}
              </p>
            )}
          </div>
        </div>

        {/* Coluna 2 (4 cols): 4 Golpes (2x2) + Fraquezas/Resistências */}
        <div className="xl:col-span-4 flex flex-col gap-2.5">
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                <Swords className="w-3.5 h-3.5 text-indigo-400" />
                <span>Golpes ({member.moves.filter(Boolean).length} / 4)</span>
              </span>
              <span className="text-[10px] text-slate-500">{getVersionLabel(versionGroup)}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {[0, 1, 2, 3].map((idx) => (
                <MoveSlotRow
                  key={idx}
                  index={idx}
                  moveName={member.moves[idx] ?? null}
                  onOpenPicker={() => setMovePickerSlot(idx)}
                  onClear={() => {
                    const nextMoves = [...member.moves];
                    nextMoves[idx] = null;
                    onUpdate({ moves: nextMoves });
                  }}
                />
              ))}
            </div>
          </div>

          {defensiveMatchups && (
            <div className="flex-1 p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 flex flex-col justify-between">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Matchups Defensivos
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs flex-1">
                <div className="space-y-1 p-2 rounded-lg bg-rose-950/20 border border-rose-900/40">
                  <p className="text-[11px] font-semibold text-rose-300 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" />
                    <span>Fraquezas</span>
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {defensiveMatchups.quadWeak.map((t) => (
                      <span key={t} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-rose-300">4x</span>
                      </span>
                    ))}
                    {defensiveMatchups.weak.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                    {defensiveMatchups.quadWeak.length === 0 &&
                      defensiveMatchups.weak.length === 0 && (
                        <span className="text-[11px] text-slate-500">Nenhuma</span>
                      )}
                  </div>
                </div>

                <div className="space-y-1 p-2 rounded-lg bg-emerald-950/20 border border-emerald-900/40">
                  <p className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Resistências</span>
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {defensiveMatchups.immune.map((t) => (
                      <span key={t} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-amber-300">0x</span>
                      </span>
                    ))}
                    {defensiveMatchups.quadResistant.map((t) => (
                      <span key={t} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-emerald-300">¼x</span>
                      </span>
                    ))}
                    {defensiveMatchups.resistant.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                    {defensiveMatchups.immune.length === 0 &&
                      defensiveMatchups.quadResistant.length === 0 &&
                      defensiveMatchups.resistant.length === 0 && (
                        <span className="text-[11px] text-slate-500">Nenhuma</span>
                      )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Coluna 3 (5 cols): Natureza, Velocidade Efetiva, Barra Segmentada 510 EVs, Presets e Nv.50 vs Nv.100 */}
        <div className="xl:col-span-5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
              <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0">
                Natureza:
              </span>
              <select
                value={member.nature}
                onChange={(e) => onUpdate({ nature: e.target.value })}
                className="flex-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
              >
                {NATURES.map((nat) => (
                  <option key={nat.name} value={nat.name}>
                    {nat.name}
                    {nat.increased && nat.decreased
                      ? ` (+${STAT_SHORT_LABELS[nat.increased]}, -${STAT_SHORT_LABELS[nat.decreased]})`
                      : ' (Neutra)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetEvs}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Zerar EVs</span>
              </button>
              <button
                type="button"
                onClick={handleMaxAllIvs}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
              >
                IVs {maxIv}
              </button>
              <button
                type="button"
                onClick={() => handleIvChange('attack', 0)}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
              >
                0 Atq IV
              </button>
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Gauge className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="font-bold text-white shrink-0">
                Vel. Efetiva: <span className="font-mono text-indigo-300">{speedAnalysis.effectiveSpeed}</span>
              </span>
              {speedAnalysis.itemModifierLabel && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-950 text-indigo-200 border border-indigo-700/60 truncate">
                  {speedAnalysis.itemModifierLabel}
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-400 truncate">{speedAnalysis.benchmarkText}</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-300 flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5 text-indigo-400" />
                <span>EVs & Status Final</span>
              </span>
              <span
                className={`font-mono font-bold ${
                  totalEvs > MAX_TOTAL_EVS
                    ? 'text-rose-400'
                    : totalEvs === MAX_TOTAL_EVS
                    ? 'text-emerald-400'
                    : 'text-indigo-300'
                }`}
              >
                {totalEvs} / {MAX_TOTAL_EVS} EVs ({remainingEvs} rest.)
              </span>
            </div>

            {/* Barra Visual Segmentada de Orçamento de 510 EVs */}
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden flex">
              {STAT_KEYS.map((stat) => {
                const pct = ((member.evs[stat] ?? 0) / MAX_TOTAL_EVS) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={stat}
                    style={{ width: `${pct}%` }}
                    title={`${STAT_SHORT_LABELS[stat]}: ${member.evs[stat]} EVs`}
                    className={`${STAT_BAR_COLORS[stat]} h-full transition-all`}
                  />
                );
              })}
            </div>

            {/* Presets Competitivos em 1 Clique */}
            {generation > 2 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <Sparkles className="w-3 h-3 text-indigo-400 shrink-0" />
                {EV_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdate({ evs: { ...preset.evs } })}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-indigo-950/70 border border-slate-800 hover:border-indigo-700/60 text-[10px] font-mono text-slate-300 hover:text-indigo-200 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}

            {wastedEvs > 0 && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-950/50 border border-amber-700/60 text-[10px] text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong>{wastedEvs} EVs</strong> sem efeito no Nv. {member.level} (ajuste em múltiplos de 4/8).
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="grid grid-cols-12 gap-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 px-1">
              <span className="col-span-2">Stat</span>
              <span className="col-span-1 text-right">Base</span>
              <span className="col-span-4 text-center">EVs (0–252)</span>
              <span className="col-span-2 text-center">IV</span>
              <span className="col-span-2 text-right text-indigo-300">Nv.{member.level}</span>
              <span className="col-span-1 text-right text-slate-500">Nv.{altLevel}</span>
            </div>

            {STAT_KEYS.map((stat) => {
              const baseVal = detail.baseStats[stat];
              const evVal = member.evs[stat];
              const ivVal = member.ivs[stat];
              const finalVal = finalStats[stat];
              const altVal = altLevelStats ? altLevelStats[stat] : null;
              const mult = stat === 'hp' ? 1 : getNatureMultiplier(member.nature, stat);
              const barPercent = Math.min(100, Math.round((finalVal / 450) * 100));

              return (
                <div
                  key={stat}
                  className="grid grid-cols-12 items-center gap-1 bg-slate-900/90 px-2 py-1 rounded-lg border border-slate-800/80"
                >
                  <div className="col-span-2 flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${STAT_BAR_COLORS[stat]} shrink-0`} />
                    <span
                      className={`text-[11px] font-bold ${
                        mult > 1
                          ? 'text-emerald-400'
                          : mult < 1
                          ? 'text-rose-400'
                          : 'text-slate-300'
                      }`}
                    >
                      {STAT_SHORT_LABELS[stat]}
                      {mult > 1 ? '+' : mult < 1 ? '-' : ''}
                    </span>
                  </div>

                  <div className="col-span-1 text-right font-mono text-[11px] text-slate-400">
                    {baseVal}
                  </div>

                  <div className="col-span-4 flex items-center gap-1">
                    <input
                      type="range"
                      min={0}
                      max={MAX_SINGLE_STAT_EV}
                      step={4}
                      value={evVal}
                      onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                      className="w-full accent-indigo-500 cursor-pointer h-1.5"
                    />
                    <input
                      type="number"
                      min={0}
                      max={MAX_SINGLE_STAT_EV}
                      step={4}
                      value={evVal}
                      onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                      className="w-11 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-right font-mono text-[11px] text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="col-span-2 flex justify-center">
                    <input
                      type="number"
                      min={0}
                      max={maxIv}
                      value={ivVal}
                      onChange={(e) => handleIvChange(stat, Number(e.target.value))}
                      className="w-10 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-center font-mono text-[11px] text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="col-span-2 text-right space-y-0.5">
                    <span className="font-mono text-xs font-extrabold text-white block leading-none">
                      {finalVal}
                    </span>
                    <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          mult > 1
                            ? 'bg-emerald-400'
                            : mult < 1
                            ? 'bg-rose-400'
                            : 'bg-indigo-400'
                        }`}
                        style={{ width: `${barPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="col-span-1 text-right font-mono text-[10px] text-slate-500">
                    {altVal ?? '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <MoveSelectorModal
        isOpen={movePickerSlot !== null}
        speciesName={detail.name}
        versionGroup={versionGroup}
        learnableMoves={detail.moves}
        currentMoves={member.moves}
        targetMoveIndex={movePickerSlot ?? 0}
        onClose={() => setMovePickerSlot(null)}
        onSelectMove={(chosenMove) => {
          if (movePickerSlot === null) return;
          const nextMoves = [...member.moves];
          nextMoves[movePickerSlot] = chosenMove;
          onUpdate({ moves: nextMoves });
        }}
      />

      <ItemSelectorModal
        isOpen={isItemPickerOpen}
        currentItem={member.heldItem}
        onClose={() => setIsItemPickerOpen(false)}
        onSelectItem={(chosenItem) => onUpdate({ heldItem: chosenItem })}
      />
    </div>
  );
};
