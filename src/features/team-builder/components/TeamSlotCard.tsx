import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { fetchPokemonDetail, getOfficialSpriteUrl } from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';

interface TeamSlotCardProps {
  slotIndex: number;
  member: TeamMember | null;
  isSelected: boolean;
  regulation: Regulation | null;
  onSelect: () => void;
  onRemove: () => void;
}

export const TeamSlotCard: React.FC<TeamSlotCardProps> = ({
  slotIndex,
  member,
  isSelected,
  regulation,
  onSelect,
  onRemove,
}) => {
  const { data: detail } = useQuery({
    queryKey: ['pokemon-detail', member?.pokemonId],
    queryFn: () => fetchPokemonDetail(member!.pokemonId),
    enabled: Boolean(member?.pokemonId),
  });

  if (!member) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={`h-44 rounded-2xl border-2 border-dashed p-4 flex flex-col items-center justify-center gap-2 transition-all ${
          isSelected
            ? 'border-indigo-500 bg-indigo-950/20 text-indigo-300'
            : 'border-slate-800 bg-slate-900/40 text-slate-500 hover:border-slate-700 hover:text-slate-300'
        }`}
      >
        <div className="w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center">
          <Plus className="w-5 h-5" />
        </div>
        <span className="text-xs font-semibold">Slot {slotIndex + 1}</span>
        <span className="text-[11px] text-slate-500">
          {isSelected ? 'Escolha abaixo para preencher' : 'Clique para selecionar'}
        </span>
      </button>
    );
  }

  const isAllowed = isPokemonAllowedInRegulation(member.pokemonId, regulation);

  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer h-44 rounded-2xl border p-3.5 flex flex-col justify-between transition-all relative ${
        !isAllowed
          ? 'bg-rose-950/25 border-rose-500/80'
          : isSelected
          ? 'bg-slate-900 border-indigo-500 ring-2 ring-indigo-500/40'
          : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
      }`}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
            #{slotIndex + 1}
          </span>
          {!isAllowed ? (
            <span
              title="Não permitido na regulação atual"
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300"
            >
              <AlertTriangle className="w-3 h-3" />
              Banido
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400">
              <CheckCircle2 className="w-3 h-3" />
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title="Remover do time"
          className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-2.5 my-auto">
        <img
          src={detail?.spriteUrl ?? getOfficialSpriteUrl(member.pokemonId)}
          alt={member.speciesName}
          className="w-16 h-16 object-contain shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white capitalize truncate">
            {member.nickname?.trim() || member.speciesName.replace(/-/g, ' ')}
          </p>
          {member.nickname && (
            <p className="text-[11px] text-slate-400 capitalize truncate">
              {member.speciesName.replace(/-/g, ' ')}
            </p>
          )}
          <div className="flex flex-wrap gap-1 mt-1.5">
            {detail?.types.map((t) => (
              <TypeBadge key={t} type={t} size="sm" />
            ))}
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
        <span className="capitalize truncate max-w-[65%]">
          {member.ability ? member.ability.replace(/-/g, ' ') : 'Sem habilidade'}
        </span>
        <span className="font-mono text-slate-300">Nv. {member.level}</span>
      </div>
    </div>
  );
};
