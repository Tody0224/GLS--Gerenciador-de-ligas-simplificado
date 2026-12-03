import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sliders, Trash2, Sparkles } from 'lucide-react';
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { NATURES, STAT_SHORT_LABELS } from '../../../domain/constants/natures';
import { fetchPokemonDetail } from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';
import { StatBar } from '../../../components/pokemon/StatBar';

interface MemberQuickEditorProps {
  slotIndex: number;
  member: TeamMember;
  regulation: Regulation | null;
  onUpdate: (patch: Partial<TeamMember>) => void;
  onRemove: () => void;
}

export const MemberQuickEditor: React.FC<MemberQuickEditorProps> = ({
  slotIndex,
  member,
  regulation,
  onUpdate,
  onRemove,
}) => {
  const { data: detail, isLoading } = useQuery({
    queryKey: ['pokemon-detail', member.pokemonId],
    queryFn: () => fetchPokemonDetail(member.pokemonId),
  });

  const maxIv = regulation && regulation.generation <= 2 ? 15 : 31;

  return (
    <div className="rounded-2xl bg-slate-900 border border-indigo-500/50 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white capitalize">
              Editando Slot {slotIndex + 1}: {member.speciesName.replace(/-/g, ' ')}
            </h3>
            <p className="text-xs text-slate-400">
              Configure apelido, habilidade e natureza (na Etapa 4 adicionaremos golpes filtráveis, itens e controles de EVs/IVs).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/70 text-xs font-medium text-rose-200"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Remover do Slot</span>
        </button>
      </div>

      {isLoading || !detail ? (
        <div className="py-8 text-center text-sm text-slate-400">
          Carregando detalhes competitivos da espécie...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Coluna 1: Identidade & Tipos */}
          <div className="flex items-center gap-4 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
            <img
              src={detail.artworkUrl}
              alt={detail.name}
              className="w-24 h-24 object-contain shrink-0"
            />
            <div className="space-y-2 min-w-0">
              <span className="text-xs font-mono text-slate-400">
                #{String(detail.id).padStart(4, '0')}
              </span>
              <h4 className="text-lg font-bold text-white capitalize truncate">
                {detail.name.replace(/-/g, ' ')}
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {detail.types.map((t) => (
                  <TypeBadge key={t} type={t} />
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Limite de IVs da Geração: <strong className="text-slate-200">0–{maxIv}</strong>
              </p>
            </div>
          </div>

          {/* Coluna 2: Apelido, habilidade e natureza */}
          <div className="space-y-3 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <label className="block text-[11px] font-semibold uppercase text-slate-400">
                  Apelido (Opcional)
                </label>
                <input
                  type="text"
                  value={member.nickname ?? ''}
                  onChange={(e) => onUpdate({ nickname: e.target.value })}
                  placeholder={detail.name}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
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
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-400">
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>Habilidade da Espécie</span>
              </label>
              <select
                value={member.ability}
                onChange={(e) => {
                  const chosen = detail.abilities.find((a) => a.name === e.target.value);
                  onUpdate({
                    ability: e.target.value,
                    isHiddenAbility: Boolean(chosen?.isHidden),
                  });
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white capitalize focus:outline-none focus:border-indigo-500"
              >
                {detail.abilities.map((ab) => (
                  <option key={`${ab.name}-${ab.slot}`} value={ab.name}>
                    {ab.name.replace(/-/g, ' ')} {ab.isHidden ? '(Habilidade Oculta)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase text-slate-400">
                Natureza
              </label>
              <select
                value={member.nature}
                onChange={(e) => onUpdate({ nature: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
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
          </div>

          {/* Coluna 3: atributos base */}
          <div className="space-y-2 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Estatísticas Base
            </p>
            <StatBar label={STAT_SHORT_LABELS.hp} value={detail.baseStats.hp} />
            <StatBar label={STAT_SHORT_LABELS.attack} value={detail.baseStats.attack} />
            <StatBar label={STAT_SHORT_LABELS.defense} value={detail.baseStats.defense} />
            <StatBar label={STAT_SHORT_LABELS.specialAttack} value={detail.baseStats.specialAttack} />
            <StatBar label={STAT_SHORT_LABELS.specialDefense} value={detail.baseStats.specialDefense} />
            <StatBar label={STAT_SHORT_LABELS.speed} value={detail.baseStats.speed} />
          </div>
        </div>
      )}
    </div>
  );
};
