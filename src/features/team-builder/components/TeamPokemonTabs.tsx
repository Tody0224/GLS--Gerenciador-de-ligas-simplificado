import React from 'react';
import { Plus, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { getOfficialSpriteUrl } from '../../../services/pokeapi/endpoints';
import { isPokemonAllowedInRegulation } from '../../../domain/validators/regulationValidator';

interface TeamPokemonTabsProps {
  members: (TeamMember | null)[];
  activeSlot: number;
  regulation: Regulation | null;
  onSelectSlot: (slotIndex: number) => void;
  onRemoveSlot: (slotIndex: number) => void;
}

export const TeamPokemonTabs: React.FC<TeamPokemonTabsProps> = ({
  members,
  activeSlot,
  regulation,
  onSelectSlot,
  onRemoveSlot,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Abas da Equipe ({members.filter(Boolean).length} / 6 Pokémon)
        </span>
        <span className="text-xs text-slate-500">
          Selecione uma aba para editar o Pokémon ou preencher um espaço vazio
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Abas dos Pokémon da equipe"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2"
      >
        {members.map((member, index) => {
          const isSelected = activeSlot === index;

          if (!member) {
            return (
              <button
                key={index}
                role="tab"
                aria-selected={isSelected}
                type="button"
                onClick={() => onSelectSlot(index)}
                className={`flex items-center justify-center gap-2 px-3 py-3 rounded-t-xl rounded-b-xl lg:rounded-b-none border text-xs font-semibold transition-all ${
                  isSelected
                    ? 'bg-slate-900 border-indigo-500 text-indigo-300 shadow-sm'
                    : 'bg-slate-900/40 border-slate-800/90 text-slate-500 hover:text-slate-300 hover:border-slate-700'
                }`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Aba {index + 1} (Vazia)</span>
              </button>
            );
          }

          const isAllowed = isPokemonAllowedInRegulation(member.pokemonId, regulation);

          return (
            <div
              key={index}
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectSlot(index)}
              className={`cursor-pointer group flex items-center justify-between gap-2 px-2.5 py-2 rounded-t-xl rounded-b-xl lg:rounded-b-none border transition-all ${
                !isAllowed
                  ? isSelected
                    ? 'bg-rose-950/40 border-rose-500 text-white'
                    : 'bg-rose-950/20 border-rose-800/70 text-rose-200'
                  : isSelected
                  ? 'bg-slate-900 border-indigo-500 text-white shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={getOfficialSpriteUrl(member.pokemonId)}
                  alt={member.speciesName}
                  className="w-10 h-10 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-mono text-slate-400">#{index + 1}</span>
                    {!isAllowed ? (
                      <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs font-bold capitalize truncate">
                    {member.nickname?.trim() || member.speciesName.replace(/-/g, ' ')}
                  </p>
                  <p className="text-[10px] text-slate-400 capitalize truncate">
                    {member.heldItem ? member.heldItem.replace(/-/g, ' ') : `Nv. ${member.level}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveSlot(index);
                }}
                title="Remover Pokémon desta aba"
                className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-800 opacity-75 group-hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
