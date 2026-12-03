import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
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
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { StatKey } from '../../../domain/models/pokemon';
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
import { StatBar } from '../../../components/pokemon/StatBar';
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
        className="w-full p-3 rounded-xl border border-dashed border-slate-700 hover:border-indigo-500 bg-slate-950/60 hover:bg-slate-950 flex items-center justify-between text-xs text-slate-400 hover:text-indigo-300 transition-colors"
      >
        <span className="flex items-center gap-2 font-medium">
          <Plus className="w-4 h-4" />
          <span>Selecionar Golpe {index + 1}</span>
        </span>
        <span className="text-[11px] text-slate-500">Filtrar learnset</span>
      </button>
    );
  }

  return (
    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onOpenPicker}
        className="flex-1 text-left min-w-0 space-y-1"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-white capitalize">
            {moveName.replace(/-/g, ' ')}
          </span>
          {moveDetail && (
            <>
              <TypeBadge type={moveDetail.type} size="sm" />
              <span className="text-[10px] uppercase text-slate-400 font-semibold">
                {moveDetail.damageClass}
              </span>
            </>
          )}
        </div>
        {moveDetail && (
          <p className="text-[11px] text-slate-400">
            Poder: <strong className="text-slate-200">{moveDetail.power ?? '—'}</strong> • Precisão:{' '}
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
        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-900 shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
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
  const remainingEvs = MAX_TOTAL_EVS - totalEvs;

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
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-sm text-slate-400">
        Carregando dados competitivos do Pokémon selecionado...
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-slate-900 border border-indigo-500/50 p-5 sm:p-6 space-y-6 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-4">
          <img
            src={detail.artworkUrl}
            alt={detail.name}
            className="w-20 h-20 object-contain bg-slate-950 rounded-2xl p-2 border border-slate-800 shrink-0"
          />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-indigo-600/20 text-indigo-300 border border-indigo-500/30">
                Aba #{slotIndex + 1}
              </span>
              <span className="text-xs font-mono text-slate-400">
                #{String(detail.id).padStart(4, '0')}
              </span>
              {detail.types.map((t) => (
                <TypeBadge key={t} type={t} size="sm" />
              ))}
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${speedAnalysis.tier.badgeClasses}`}
                title={speedAnalysis.tier.description}
              >
                <Gauge className="w-3 h-3" />
                <span>Faixa de Velocidade {speedAnalysis.tier.shortLabel}</span>
              </span>
            </div>
            <h3 className="text-xl font-bold text-white capitalize">
              {member.nickname?.trim()
                ? `${member.nickname} (${detail.name.replace(/-/g, ' ')})`
                : detail.name.replace(/-/g, ' ')}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestReplacePokemon}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Trocar Espécie</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/70 text-xs font-medium text-rose-200"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remover da Equipe</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label className="block text-[11px] font-semibold uppercase text-slate-400">
                Apelido (Opcional)
              </label>
              <input
                type="text"
                value={member.nickname ?? ''}
                onChange={(e) => onUpdate({ nickname: e.target.value })}
                placeholder={detail.name}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase text-slate-400">
                Nível
              </label>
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
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Backpack className="w-4 h-4 text-indigo-400" />
                <span>Item Competitivo</span>
              </span>
              <button
                type="button"
                onClick={() => setIsItemPickerOpen(true)}
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                {member.heldItem ? 'Alterar Item' : '+ Escolher Item'}
              </button>
            </div>

            {member.heldItem ? (
              <div
                onClick={() => setIsItemPickerOpen(true)}
                className="cursor-pointer p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/60 flex items-start gap-3"
              >
                <img
                  src={itemDetail?.spriteUrl ?? getItemSpriteUrl(member.heldItem)}
                  alt={member.heldItem}
                  className="w-9 h-9 object-contain bg-slate-950 rounded-lg p-1 border border-slate-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white capitalize">
                    {member.heldItem.replace(/-/g, ' ')}
                  </p>
                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                    {itemDetail?.description ?? 'Carregando efeito do item...'}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsItemPickerOpen(true)}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-700 hover:border-indigo-500 text-xs text-slate-400 hover:text-indigo-300 text-left"
              >
                Nenhum item equipado (Clique para selecionar)
              </button>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>              Habilidade</span>
            </label>

            <div className="grid grid-cols-1 gap-2">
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
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold capitalize">
                      {ab.name.replace(/-/g, ' ')}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        ab.isHidden
                          ? 'bg-amber-950/70 text-amber-300 border border-amber-700/60'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {ab.isHidden ? 'Habilidade Oculta' : 'Normal'}
                    </span>
                  </button>
                );
              })}
            </div>

            {abilityDetail && (
              <p className="text-xs text-slate-400 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800/80">
                {abilityDetail.description}
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Atributos Base (Total:{' '}
              {Object.values(detail.baseStats).reduce((a, b) => a + b, 0)})
            </p>
            <StatBar label={STAT_SHORT_LABELS.hp} value={detail.baseStats.hp} />
            <StatBar label={STAT_SHORT_LABELS.attack} value={detail.baseStats.attack} />
            <StatBar label={STAT_SHORT_LABELS.defense} value={detail.baseStats.defense} />
            <StatBar label={STAT_SHORT_LABELS.specialAttack} value={detail.baseStats.specialAttack} />
            <StatBar label={STAT_SHORT_LABELS.specialDefense} value={detail.baseStats.specialDefense} />
            <StatBar label={STAT_SHORT_LABELS.speed} value={detail.baseStats.speed} />
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Swords className="w-4 h-4 text-indigo-400" />
                <span>Golpes ({member.moves.filter(Boolean).length} / 4)</span>
              </span>
              <span className="text-[11px] text-slate-500">{getVersionLabel(versionGroup)}</span>
            </div>

            <div className="space-y-2">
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
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 space-y-1">
                <label className="block text-[11px] font-semibold uppercase text-slate-400">
                  Natureza
                </label>
                <select
                  value={member.nature}
                  onChange={(e) => onUpdate({ nature: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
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

              <div className="flex items-center gap-2 pt-4 sm:pt-5">
                <button
                  type="button"
                  onClick={handleResetEvs}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Zerar EVs</span>
                </button>
                <button
                  type="button"
                  onClick={handleMaxAllIvs}
                  className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  IVs Máx ({maxIv})
                </button>
              </div>
            </div>

            {/* Painel de análise da faixa e da velocidade efetiva */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-950/70 border border-indigo-700/50 text-indigo-300 shrink-0">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      Velocidade Efetiva: <span className="font-mono text-indigo-300">{speedAnalysis.effectiveSpeed}</span>
                    </span>
                    {speedAnalysis.itemModifierLabel && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-950 text-indigo-200 border border-indigo-700/60">
                        {speedAnalysis.itemModifierLabel} • Bruta: {speedAnalysis.rawSpeed}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${speedAnalysis.tier.badgeClasses}`}
                    >
                      {speedAnalysis.tier.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {speedAnalysis.benchmarkText}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-indigo-400" />
                  <span>Distribuição de EVs & Status Final</span>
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
                  {totalEvs} / {MAX_TOTAL_EVS} EVs utilizados ({remainingEvs} restantes)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    totalEvs > MAX_TOTAL_EVS
                      ? 'bg-rose-500'
                      : totalEvs === MAX_TOTAL_EVS
                      ? 'bg-emerald-400'
                      : 'bg-indigo-500'
                  }`}
                  style={{ width: `${Math.min(100, (totalEvs / MAX_TOTAL_EVS) * 100)}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                <span className="col-span-2">Atributo</span>
                <span className="col-span-1 text-right">Base</span>
                <span className="col-span-5 text-center">EVs (0–252)</span>
                <span className="col-span-2 text-center">IV (0–{maxIv})</span>
                <span className="col-span-2 text-right text-indigo-300">Final</span>
              </div>

              {STAT_KEYS.map((stat) => {
                const baseVal = detail.baseStats[stat];
                const evVal = member.evs[stat];
                const ivVal = member.ivs[stat];
                const finalVal = finalStats[stat];
                const mult =
                  stat === 'hp' ? 1 : getNatureMultiplier(member.nature, stat);
                const barPercent = Math.min(100, Math.round((finalVal / 450) * 100));

                return (
                  <div
                    key={stat}
                    className="grid grid-cols-12 items-center gap-2 bg-slate-900/90 p-2 rounded-xl border border-slate-800/80"
                  >
                    <div className="col-span-2 flex items-center gap-1">
                      <span
                        className={`text-xs font-bold ${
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

                    <div className="col-span-1 text-right font-mono text-xs text-slate-400">
                      {baseVal}
                    </div>

                    <div className="col-span-5 flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={MAX_SINGLE_STAT_EV}
                        step={4}
                        value={evVal}
                        onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                        className="w-full accent-indigo-500 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={MAX_SINGLE_STAT_EV}
                        step={4}
                        value={evVal}
                        onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                        className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-right font-mono text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="col-span-2 flex justify-center">
                      <input
                        type="number"
                        min={0}
                        max={maxIv}
                        value={ivVal}
                        onChange={(e) => handleIvChange(stat, Number(e.target.value))}
                        className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-center font-mono text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="col-span-2 text-right space-y-1">
                      <span className="font-mono text-sm font-extrabold text-white block leading-none">
                        {finalVal}
                      </span>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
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
                  </div>
                );
              })}
            </div>
          </div>

          {defensiveMatchups && (
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Fraquezas e Resistências Defensivas
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1.5 p-3 rounded-lg bg-rose-950/20 border border-rose-900/40">
                  <p className="font-semibold text-rose-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Fraquezas (2x / 4x)</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {defensiveMatchups.quadWeak.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[10px] font-mono font-bold text-rose-300">4x</span>
                      </span>
                    ))}
                    {defensiveMatchups.weak.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                    {defensiveMatchups.quadWeak.length === 0 &&
                      defensiveMatchups.weak.length === 0 && (
                        <span className="text-slate-500">Nenhuma fraqueza</span>
                      )}
                  </div>
                </div>

                <div className="space-y-1.5 p-3 rounded-lg bg-emerald-950/20 border border-emerald-900/40">
                  <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Resistências & Imunidades</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {defensiveMatchups.immune.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[10px] font-mono font-bold text-amber-300">0x</span>
                      </span>
                    ))}
                    {defensiveMatchups.quadResistant.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1">
                        <TypeBadge type={t} size="sm" />
                        <span className="text-[10px] font-mono font-bold text-emerald-300">
                          ¼x
                        </span>
                      </span>
                    ))}
                    {defensiveMatchups.resistant.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                    {defensiveMatchups.immune.length === 0 &&
                      defensiveMatchups.quadResistant.length === 0 &&
                      defensiveMatchups.resistant.length === 0 && (
                        <span className="text-slate-500">Nenhuma resistência</span>
                      )}
                  </div>
                </div>
              </div>
            </div>
          )}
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
