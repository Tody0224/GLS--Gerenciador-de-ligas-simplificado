import React, { useEffect, useMemo, useState } from 'react';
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
  RefreshCw,
  Gauge,
  Lock,
} from 'lucide-react';
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { StatKey } from '../../../domain/models/pokemon';
import {
  applyNatureSign,
  STAT_SHORT_LABELS,
} from '../../../domain/constants/natures';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import { getRequiredMegaStoneForSpecies } from '../../../domain/constants/megaStones';
import {
  calculateFinalStats,
  getNatureMultiplier,
  getTotalEvs,
  MAX_SINGLE_STAT_EV,
  MAX_TOTAL_EVS,
} from '../../../domain/calculators/statCalculator';
import { calculateEffectiveBattleSpeed } from '../../../domain/calculators/speedTier';
import { calculateDefensiveMatchups } from '../../../domain/calculators/typeChart';
import { getAvailablePokemonGenders } from '../../../domain/validators/pokemonGender';
import {
  fetchAbilityDetail,
  fetchItemDetail,
  fetchMoveDetail,
  fetchPokemonDetail,
} from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { ItemSprite } from '../../../components/pokemon/ItemSprite';
import { MoveSelectorModal } from './MoveSelectorModal';
import { ItemSelectorModal } from './ItemSelectorModal';
import { NatureSelect } from './NatureSelect';

interface PokemonCompetitiveEditorProps {
  slotIndex: number;
  member: TeamMember;
  regulation: Regulation | null;
  onUpdate: (patch: Partial<TeamMember>) => void;
  onRemove: () => void;
  onRequestReplacePokemon: () => void;
  onOpenDetail?: (pokemonId: number) => void;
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
        className="w-full h-full min-h-[64px] lg:min-h-[44px] px-3 py-2.5 lg:py-1.5 rounded-sm border border-dashed border-[#28313C] hover:border-[#38C8E8] bg-[#080A0E] hover:bg-[#1A2029]/40 flex items-center justify-between text-sm text-[#8793A1] hover:text-[#38C8E8] transition-colors"
      >
        <span className="flex items-center gap-1.5 font-medium truncate">
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Golpe {index + 1}</span>
        </span>
        <span className="text-[10px] font-mono uppercase text-[#8793A1] shrink-0">Escolher</span>
      </button>
    );
  }

  return (
    <div className="h-full min-h-[64px] lg:min-h-[44px] px-3 py-2 lg:py-1 rounded-sm bg-[#080A0E] border border-[#28313C] hover:border-[#38C8E8]/60 flex items-center justify-between gap-2 min-w-0 transition-colors">
      <button
        type="button"
        onClick={onOpenPicker}
        className="flex-1 text-left min-w-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-sm font-bold text-[#F0F2F5] capitalize truncate">
            {moveName.replace(/-/g, ' ')}
          </span>
          {moveDetail && <TypeBadge type={moveDetail.type} size="sm" />}
        </div>
        {moveDetail && (
          <p className="text-[10px] font-mono text-[#8793A1] truncate leading-tight mt-0.5">
            {moveDetail.damageClass.toUpperCase()} • Pod:{' '}
            <strong className="text-[#F0F2F5] tabular-nums">{moveDetail.power ?? '—'}</strong> • Acc:{' '}
            <strong className="text-[#F0F2F5] tabular-nums">
              {moveDetail.accuracy !== null ? `${moveDetail.accuracy}%` : '—'}
            </strong>
          </p>
        )}
      </button>

      <button
        type="button"
        onClick={onClear}
        title="Limpar golpe"
        className="p-1 rounded-sm text-[#8793A1] hover:text-rose-400 hover:bg-[#1A2029] shrink-0"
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
  onOpenDetail,
}) => {
  const [movePickerSlot, setMovePickerSlot] = useState<number | null>(null);
  const [draggedMoveSlot, setDraggedMoveSlot] = useState<number | null>(null);
  const [dragOverMoveSlot, setDragOverMoveSlot] = useState<number | null>(null);
  const [isItemPickerOpen, setIsItemPickerOpen] = useState(false);

  const { data: detail, isLoading, isError, refetch } = useQuery({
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

  const requiredMegaStone = getRequiredMegaStoneForSpecies(
    detail?.name ?? member.speciesName
  );
  const isItemLocked = Boolean(requiredMegaStone);
  const effectiveHeldItem = requiredMegaStone ?? member.heldItem;

  useEffect(() => {
    if (requiredMegaStone) {
      setIsItemPickerOpen(false);
      if (member.heldItem !== requiredMegaStone) {
        onUpdate({ heldItem: requiredMegaStone });
      }
    }
  }, [requiredMegaStone, member.heldItem, onUpdate]);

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

  if (isError) {
    return (
      <div className="rounded-sm bg-[#11151B] border border-rose-800 p-6 text-center text-xs text-rose-300 lg:h-full">
        Não foi possível carregar os dados do Pokémon.{' '}
        <button type="button" onClick={() => void refetch()} className="underline">Tentar novamente</button>
      </div>
    );
  }

  if (isLoading || !detail || !finalStats || !speedAnalysis) {
    return (
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-6 text-center text-xs font-mono text-[#8793A1] lg:h-full">
        Carregando dados competitivos do Pokémon selecionado...
      </div>
    );
  }

  const availableGenders = getAvailablePokemonGenders(detail);
  const selectedGender = member.gender ?? (availableGenders.length === 1 ? availableGenders[0] : undefined);

  return (
    <div className="showdown-editor rounded-sm bg-[#11151B] border border-[#28313C] lg:min-h-full lg:flex lg:flex-col">
      <div className="showdown-editor-header flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#28313C]">
        <div className="flex items-center gap-4 min-w-0 lg:h-full lg:min-h-0">
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDetail?.(member.pokemonId)}
              title={`Ver detalhes de ${detail.name.replace(/-/g, ' ')} na Pokédex`}
              className="group/artwork relative cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#38C8E8] rounded-sm"
            >
              <img
                src={member.shiny && detail.shinyArtworkUrl ? detail.shinyArtworkUrl : detail.artworkUrl}
                alt={`${detail.name}${member.shiny && detail.shinyArtworkUrl ? ' shiny' : ''}`}
                className="showdown-pokemon-artwork w-20 h-20 object-contain bg-[#080A0E] rounded-sm p-1 border border-[#28313C] group-hover/artwork:scale-105 group-hover/artwork:border-[#38C8E8] transition-all"
              />
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ shiny: !member.shiny })}
              disabled={!detail.shinyArtworkUrl && !member.shiny}
              aria-pressed={Boolean(member.shiny)}
              title={detail.shinyArtworkUrl ? 'Alternar imagem shiny' : 'Imagem shiny indisponível na PokéAPI'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border text-[11px] font-mono transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                member.shiny
                  ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                  : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-amber-500 hover:text-[#F0F2F5]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>{detail.shinyArtworkUrl ? 'Shiny' : 'Shiny indisponível'}</span>
            </button>
          </div>
          <div className="min-w-0 flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col">
            <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-[#1A2029] text-[#38C8E8] border border-[#38C8E8]/40">
                Slot #{slotIndex + 1}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#8793A1]">
                #{String(detail.id).padStart(4, '0')}
              </span>
              <h3 className="text-lg font-display font-bold text-[#F0F2F5] capitalize truncate">
                {detail.name.replace(/-/g, ' ')}
              </h3>
              {detail.types.map((t) => (
                <TypeBadge key={t} type={t} size="sm" />
              ))}
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm border ${speedAnalysis.tier.badgeClasses}`}
                title={speedAnalysis.tier.description}
              >
                <Gauge className="w-3 h-3" />
                <span>{speedAnalysis.tier.shortLabel}</span>
              </span>
            </div>
            {defensiveMatchups && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs lg:h-14 lg:flex-none">
                <div
                  role="region"
                  aria-label="Fraquezas"
                  tabIndex={0}
                  className="showdown-matchup-panel space-y-1 p-2 lg:p-1 rounded-sm bg-rose-950/15 border border-rose-900/40 lg:h-14 lg:overflow-y-auto"
                >
                  <p className="text-[11px] font-mono font-semibold text-rose-300 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" />
                    <span>Fraquezas</span>
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {defensiveMatchups.quadWeak.map((type) => (
                      <span key={type} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={type} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-rose-300">4x</span>
                      </span>
                    ))}
                    {defensiveMatchups.weak.map((type) => <TypeBadge key={type} type={type} size="sm" />)}
                    {defensiveMatchups.quadWeak.length === 0 && defensiveMatchups.weak.length === 0 && (
                      <span className="text-[11px] text-[#8793A1]">Nenhuma</span>
                    )}
                  </div>
                </div>
                <div
                  role="region"
                  aria-label="Resistências"
                  tabIndex={0}
                  className="showdown-matchup-panel space-y-1 p-2 lg:p-1 rounded-sm bg-emerald-950/15 border border-emerald-900/40 lg:h-14 lg:overflow-y-auto"
                >
                  <p className="text-[11px] font-mono font-semibold text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Resistências</span>
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {defensiveMatchups.immune.map((type) => (
                      <span key={type} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={type} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-amber-300">0x</span>
                      </span>
                    ))}
                    {defensiveMatchups.quadResistant.map((type) => (
                      <span key={type} className="inline-flex items-center gap-0.5">
                        <TypeBadge type={type} size="sm" />
                        <span className="text-[9px] font-mono font-bold text-emerald-300">¼x</span>
                      </span>
                    ))}
                    {defensiveMatchups.resistant.map((type) => <TypeBadge key={type} type={type} size="sm" />)}
                    {defensiveMatchups.immune.length === 0 &&
                      defensiveMatchups.quadResistant.length === 0 &&
                      defensiveMatchups.resistant.length === 0 && (
                        <span className="text-[11px] text-[#8793A1]">Nenhuma</span>
                      )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="showdown-header-controls w-full min-w-0 flex flex-wrap items-center gap-2">
          <div className="grid flex-1 min-w-[10rem] max-w-[22rem] grid-cols-[minmax(0,1fr)_4.5rem] gap-2">
            <label className="flex min-w-0 items-center gap-1.5 bg-[#080A0E] border border-[#28313C] focus-within:border-[#38C8E8] rounded-sm px-2 py-1">
              <span className="sr-only">Apelido</span>
              <input
                type="text"
                value={member.nickname ?? ''}
                onChange={(e) => onUpdate({ nickname: e.target.value })}
                placeholder="Apelido"
                className="w-full min-w-0 bg-transparent text-xs text-[#F0F2F5] focus:placeholder-transparent focus:outline-none"
              />
            </label>

            <label className="flex min-w-0 items-center gap-1.5 bg-[#080A0E] border border-[#28313C] focus-within:border-[#38C8E8] rounded-sm px-2 py-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#8793A1]">Nv.</span>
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
                className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums text-[#F0F2F5] text-right focus:outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-mono font-bold uppercase text-[#8793A1] shrink-0">Gênero:</span>
            {([
              { id: 'M', label: 'Macho', color: 'text-[#38C8E8]' },
              { id: 'F', label: 'Fêmea', color: 'text-rose-300' },
              { id: 'N', label: 'Sem gênero', color: 'text-[#F0F2F5]' },
            ] as const).filter((g) => availableGenders.includes(g.id)).map((g) => (
              <button
                key={g.id}
                type="button"
                aria-label={g.label}
                aria-pressed={selectedGender === g.id}
                onClick={() => onUpdate({ gender: g.id })}
                className={`min-h-[36px] px-3 rounded-sm border text-xs font-semibold transition-colors ${
                  selectedGender === g.id
                    ? `bg-[#1A2029] border-[#38C8E8] ${g.color}`
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                {g.label}
              </button>
            ))}
            {availableGenders.length > 1 && (
              <button
                type="button"
                onClick={() => onUpdate({ gender: undefined })}
                aria-label="Gênero não informado"
                aria-pressed={selectedGender === undefined}
                className={`px-3 h-9 rounded-sm border text-xs font-mono ${
                  selectedGender === undefined
                    ? 'bg-[#1A2029] border-[#38C8E8] text-[#38C8E8]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5]'
                }`}
              >
                —
              </button>
            )}
            {availableGenders.length === 0 && (
              <span className="text-[10px] text-amber-300">Indisponível</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 ml-auto">
            <button
              type="button"
              onClick={onRequestReplacePokemon}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-medium text-[#F0F2F5] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Trocar</span>
            </button>

            <button
              type="button"
              onClick={onRemove}
              aria-label="Remover Pokémon do slot"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#080A0E] hover:bg-rose-950/70 border border-rose-800/70 text-xs font-medium text-rose-300 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="showdown-editor-grid grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch lg:flex-1">
          <div className="showdown-ability-panel p-4 lg:p-2 rounded-sm bg-[#080A0E] border border-[#28313C] space-y-3 lg:space-y-1 flex flex-col justify-between">
            <div className="space-y-1.5 lg:space-y-1">
              <label className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#F0F2F5]">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Habilidade</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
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
                      className={`px-2.5 py-1.5 lg:py-0.5 rounded-sm border text-left transition-colors flex items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-[#1A2029] border-[#38C8E8] text-[#F0F2F5]'
                          : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:border-[#38C8E8]/50 hover:text-[#F0F2F5]'
                      }`}
                    >
                      <span className="text-xs font-semibold capitalize truncate">
                        {ab.name.replace(/-/g, ' ')}
                      </span>
                      <span
                        className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded-sm shrink-0 ${
                          ab.isHidden
                            ? 'bg-amber-950/60 text-amber-300 border border-amber-700/60'
                            : 'bg-[#1A2029] text-[#8793A1]'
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
              <p className="text-[11px] text-[#8793A1] bg-[#11151B] p-2 lg:p-1 rounded-sm border border-[#28313C] line-clamp-3 leading-snug">
                {abilityDetail.description}
              </p>
            )}
          </div>

          <div className="showdown-item-panel p-4 lg:p-2 rounded-sm bg-[#080A0E] border border-[#28313C] space-y-3 lg:space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#F0F2F5]">
                <Backpack className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Item Competitivo</span>
              </span>
              {isItemLocked ? (
                <span
                  data-testid="mega-stone-lock-badge"
                  title="Slot travado na Mega Stone obrigatória enquanto esta forma Mega estiver selecionada"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-amber-950/60 border border-amber-700/60 text-[10px] font-mono font-bold text-amber-200"
                >
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Bloqueado (Mega)</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsItemPickerOpen(true)}
                  className="text-[11px] font-mono font-semibold text-[#38C8E8] hover:text-[#5bd4ef]"
                >
                  {effectiveHeldItem ? 'Alterar' : '+ Escolher'}
                </button>
              )}
            </div>

            {effectiveHeldItem ? (
              isItemLocked ? (
                <div
                  data-testid="locked-mega-item-slot"
                  aria-disabled="true"
                  title="Item travado na Mega Stone desta forma Mega"
                  className="h-12 cursor-not-allowed p-2 rounded-sm bg-[#11151B] border border-amber-700/50 flex items-center gap-2.5 select-none"
                >
                  <ItemSprite
                    name={effectiveHeldItem}
                    spriteUrl={itemDetail?.spriteUrl}
                    className="w-8 h-8 object-contain bg-[#080A0E] rounded-sm p-0.5 border border-[#28313C] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#F0F2F5] capitalize truncate">
                      {effectiveHeldItem.replace(/-/g, ' ')}
                    </p>
                    <p className="text-[10px] text-amber-300/90 truncate">
                      Mega Stone fixa para esta forma Mega
                    </p>
                  </div>
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                </div>
              ) : (
                <div
                  onClick={() => setIsItemPickerOpen(true)}
                  className="h-12 cursor-pointer p-2 rounded-sm bg-[#11151B] border border-[#28313C] hover:border-[#38C8E8] flex items-center gap-2.5 transition-colors"
                >
                  <ItemSprite
                    name={effectiveHeldItem}
                    spriteUrl={itemDetail?.spriteUrl}
                    className="w-8 h-8 object-contain bg-[#080A0E] rounded-sm p-0.5 border border-[#28313C] shrink-0"
                  />
                  <p className="min-w-0 flex-1 text-xs font-bold text-[#F0F2F5] capitalize truncate">
                    {effectiveHeldItem.replace(/-/g, ' ')}
                  </p>
                </div>
              )
            ) : (
              <button
                type="button"
                onClick={() => setIsItemPickerOpen(true)}
                className="h-12 w-full py-2 px-2.5 rounded-sm border border-dashed border-[#28313C] hover:border-[#38C8E8] text-[11px] text-[#8793A1] hover:text-[#38C8E8] text-left transition-colors"
              >
                Nenhum item (Clique para equipar)
              </button>
            )}
          </div>

          <div className="showdown-moves-panel p-4 lg:p-2 rounded-sm bg-[#080A0E] border border-[#28313C] flex min-h-0 flex-col gap-3 lg:gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 shrink-0 text-[11px] font-mono font-bold uppercase tracking-wider text-[#F0F2F5]">
                <Swords className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Golpes ({member.moves.filter(Boolean).length} / 4)</span>
              </span>
              <span className="min-w-0 truncate text-right text-[10px] font-mono text-[#8793A1]">{getVersionLabel(versionGroup)}</span>
            </div>

            <div className="grid min-h-0 grid-cols-1 auto-rows-fr flex-1 gap-2 overflow-y-auto lg:gap-1">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  draggable={Boolean(member.moves[idx])}
                  title={member.moves[idx] ? 'Arraste para trocar a posição do golpe' : undefined}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(idx));
                    setDraggedMoveSlot(idx);
                  }}
                  onDragEnd={() => {
                    setDraggedMoveSlot(null);
                    setDragOverMoveSlot(null);
                  }}
                  onDragOver={(e) => {
                    if (draggedMoveSlot === null) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverMoveSlot(idx);
                  }}
                  onDragLeave={() => setDragOverMoveSlot((current) => (current === idx ? null : current))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = draggedMoveSlot;
                    setDraggedMoveSlot(null);
                    setDragOverMoveSlot(null);
                    if (from === null || from === idx) return;
                    const nextMoves = [...member.moves];
                    [nextMoves[from], nextMoves[idx]] = [nextMoves[idx] ?? null, nextMoves[from] ?? null];
                    onUpdate({ moves: nextMoves });
                  }}
                  className={`h-full rounded-sm transition-shadow ${
                    draggedMoveSlot === idx ? 'opacity-50' : ''
                  } ${
                    dragOverMoveSlot === idx && draggedMoveSlot !== idx
                      ? 'ring-1 ring-[#38C8E8]'
                      : ''
                  }`}
                >
                  <MoveSlotRow
                    index={idx}
                    moveName={member.moves[idx] ?? null}
                    onOpenPicker={() => setMovePickerSlot(idx)}
                    onClear={() => {
                      const nextMoves = [...member.moves];
                      nextMoves[idx] = null;
                      onUpdate({ moves: nextMoves });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

        {/* Natureza, velocidade e distribuição de EVs */}
        <div className="showdown-stat-editor min-h-0 rounded-sm bg-[#080A0E] border border-[#28313C] space-y-2 lg:space-y-1 flex flex-col overflow-y-auto">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono font-bold uppercase text-[#8793A1] shrink-0">
              Natureza:
            </span>
            <NatureSelect
              value={member.nature}
              onChange={(nature) => onUpdate({ nature })}
              className="w-full max-w-xs min-w-0 px-3 py-1.5 lg:py-1 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="px-2.5 py-1.5 lg:py-1 rounded-sm bg-[#11151B] border border-[#28313C] flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Gauge className="w-3.5 h-3.5 text-[#38C8E8] shrink-0" />
              <span className="font-bold text-[#F0F2F5] shrink-0">
                Vel. Efetiva: <span className="font-mono tabular-nums text-[#38C8E8]">{speedAnalysis.effectiveSpeed}</span>
              </span>
              {speedAnalysis.itemModifierLabel && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-sm bg-[#1A2029] text-[#38C8E8] border border-[#38C8E8]/40 truncate">
                  {speedAnalysis.itemModifierLabel}
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono text-[#8793A1] truncate">{speedAnalysis.benchmarkText}</span>
          </div>

          <div className="space-y-2 lg:space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono font-semibold text-[#F0F2F5] flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>EVs & Status Final</span>
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  totalEvs > MAX_TOTAL_EVS
                    ? 'text-rose-400'
                    : totalEvs === MAX_TOTAL_EVS
                    ? 'text-emerald-400'
                    : 'text-[#38C8E8]'
                }`}
              >
                {totalEvs} / {MAX_TOTAL_EVS} EVs ({remainingEvs} rest.)
              </span>
            </div>

            {/* Barra Visual Segmentada de Orçamento de 510 EVs */}
            <div className="w-full h-1.5 rounded-none bg-[#1A2029] overflow-hidden flex">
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

          </div>

          <div className="overflow-x-auto space-y-1 lg:flex lg:flex-col lg:flex-1">
            <div className="min-w-[420px] grid grid-cols-[3.5rem_2.75rem_minmax(9rem,1fr)_4.5rem_3rem] gap-1 sm:gap-2 text-[10px] sm:text-xs font-mono font-bold uppercase tracking-wider text-[#8793A1] px-2 sm:px-3">
              <span>Stat</span>
              <span className="text-right">Base</span>
              <span className="text-center">EVs (0–252)</span>
              <span className="text-center">IV</span>
              <span className="text-right text-[#38C8E8]">Nv.{member.level}</span>
            </div>

            {STAT_KEYS.map((stat) => {
              const baseVal = detail.baseStats[stat];
              const evVal = member.evs[stat];
              const ivVal = member.ivs[stat];
              const finalVal = finalStats[stat];
              const mult = stat === 'hp' ? 1 : getNatureMultiplier(member.nature, stat);
              const barPercent = Math.min(100, Math.round((finalVal / 450) * 100));

              return (
                <div
                  key={stat}
                  className="min-w-[420px] grid grid-cols-[3.5rem_2.75rem_minmax(9rem,1fr)_4.5rem_3rem] items-center gap-1 sm:gap-2 bg-[#11151B] px-2 sm:px-3 py-2 rounded-sm border border-[#28313C] lg:flex-1"
                >
                  <div className="flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-none ${STAT_BAR_COLORS[stat]} shrink-0`} />
                    <span
                      className={`text-xs font-mono font-bold ${
                        mult > 1
                          ? 'text-emerald-400'
                          : mult < 1
                          ? 'text-rose-400'
                          : 'text-[#F0F2F5]'
                      }`}
                    >
                      {STAT_SHORT_LABELS[stat]}
                      {mult > 1 ? '+' : mult < 1 ? '-' : ''}
                    </span>
                  </div>

                  <div className="text-right font-mono tabular-nums text-xs text-[#8793A1]">
                    {baseVal}
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="range"
                      min={0}
                      max={MAX_SINGLE_STAT_EV}
                      step={4}
                      value={evVal}
                      onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                      className="w-full min-w-0 accent-[#38C8E8] cursor-pointer h-1.5"
                    />
                    <input
                      type="number"
                      min={0}
                      max={MAX_SINGLE_STAT_EV}
                      step={4}
                      value={evVal}
                      onChange={(e) => handleEvChange(stat, Number(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key !== '+' && e.key !== '-') return;
                        e.preventDefault();
                        const nextNature = applyNatureSign(member.nature, stat, e.key);
                        if (nextNature && nextNature !== member.nature) onUpdate({ nature: nextNature });
                      }}
                      title={stat === 'hp' ? undefined : 'Digite + ou - para alterar a natureza'}
                      className="w-[4.5rem] shrink-0 px-2 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-right font-mono tabular-nums text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                    />
                  </div>

                  <div className="flex justify-center">
                    <input
                      type="number"
                      min={0}
                      max={maxIv}
                      value={ivVal}
                      onChange={(e) => handleIvChange(stat, Number(e.target.value))}
                      className="w-full px-2 py-1 rounded-sm bg-[#080A0E] border border-[#28313C] text-right font-mono tabular-nums text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                    />
                  </div>

                  <div className="text-right space-y-0.5">
                    <span className="font-mono tabular-nums text-xs font-extrabold text-[#F0F2F5] block leading-none">
                      {finalVal}
                    </span>
                    <div className="w-full h-1 bg-[#1A2029] rounded-none overflow-hidden">
                      <div
                        className={`h-full rounded-none ${
                          mult > 1
                            ? 'bg-emerald-400'
                            : mult < 1
                            ? 'bg-rose-400'
                            : 'bg-[#38C8E8]'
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
        isOpen={isItemPickerOpen && !isItemLocked}
        currentItem={effectiveHeldItem}
        onClose={() => setIsItemPickerOpen(false)}
        onSelectItem={(chosenItem) => {
          if (!isItemLocked) onUpdate({ heldItem: chosenItem });
        }}
      />
    </div>
  );
};
