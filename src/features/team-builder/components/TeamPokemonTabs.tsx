import React, { useState } from 'react';
import { Plus, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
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
  onSwapSlots: (fromIndex: number, toIndex: number) => void;
}

export const TeamPokemonTabs: React.FC<TeamPokemonTabsProps> = ({
  members,
  activeSlot,
  regulation,
  onSelectSlot,
  onRemoveSlot,
  onSwapSlots,
}) => {
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);

  const dragProps = (index: number, canDrag: boolean) => ({
    draggable: canDrag,
    title: canDrag ? 'Arraste para trocar a ordem do Pokémon' : undefined,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(index));
      setDraggedSlot(index);
    },
    onDragEnd: () => {
      setDraggedSlot(null);
      setDragOverSlot(null);
    },
    onDragOver: (e: React.DragEvent) => {
      if (draggedSlot === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOverSlot(index);
    },
    onDragLeave: () => setDragOverSlot((current) => (current === index ? null : current)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const from = draggedSlot;
      setDraggedSlot(null);
      setDragOverSlot(null);
      if (from !== null && from !== index) onSwapSlots(from, index);
    },
  });
  const dragClasses = (index: number) =>
    `${draggedSlot === index ? 'opacity-50' : ''} ${
      dragOverSlot === index && draggedSlot !== index ? 'ring-2 ring-indigo-500' : ''
    }`;

  return (
    <div
      role="tablist"
      aria-label="Abas dos Pokémon da equipe"
      className="showdown-team-tabs grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 lg:auto-rows-fr gap-2"
    >
      {[0, 1, 2, 3, 4, 5].map((index) => {
        const member = members[index];
        const isSelected = activeSlot === index;

        if (!member) {
          return (
            <button
              key={index}
              role="tab"
              aria-selected={isSelected}
              data-selected={isSelected}
              type="button"
              onClick={() => onSelectSlot(index)}
              {...dragProps(index, false)}
              className={`showdown-team-slot min-h-[64px] flex items-center justify-center gap-2 px-3 py-3 rounded-xl border text-sm font-semibold transition-all ${dragClasses(index)} ${
                isSelected
                  ? 'bg-slate-900 border-indigo-500 text-indigo-300 shadow-sm'
                  : 'bg-slate-900/40 border-slate-800/90 text-slate-500 hover:text-slate-300 hover:border-slate-700'
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Slot {index + 1}</span>
            </button>
          );
        }

        const isAllowed = isPokemonAllowedInRegulation(member.pokemonId, regulation);

        return (
          <div
            key={index}
            role="presentation"
            data-selected={isSelected}
            {...dragProps(index, true)}
            className={`showdown-team-slot group min-w-0 flex items-center gap-1 px-2 py-2 rounded-xl border transition-all ${dragClasses(index)} ${
              !isAllowed
                ? isSelected
                  ? 'bg-rose-950/40 border-rose-500 text-white'
                  : 'bg-rose-950/20 border-rose-800/70 text-rose-200'
                : isSelected
                ? 'bg-slate-900 border-indigo-500 text-white shadow-md'
                : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectSlot(index)}
              className="flex flex-1 items-center gap-1.5 min-w-0 text-left"
            >
              <img
                src={getOfficialSpriteUrl(member.pokemonId)}
                alt={member.speciesName}
                className="w-12 h-12 object-contain shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-mono text-slate-400">#{index + 1}</span>
                  {!isAllowed ? (
                    <AlertTriangle className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  )}
                  <p className="text-xs font-bold capitalize truncate">
                    {member.nickname?.trim() || member.speciesName.replace(/-/g, ' ')}
                  </p>
                </div>
                <p className="text-[11px] text-slate-400 capitalize truncate leading-tight">
                  {member.heldItem ? member.heldItem.replace(/-/g, ' ') : `Nv. ${member.level}`}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onRemoveSlot(index)}
              aria-label={`Remover ${member.nickname?.trim() || member.speciesName.replace(/-/g, ' ')} do slot ${index + 1}`}
              className="inline-flex items-center gap-1 rounded bg-rose-950/60 border border-rose-800/70 px-2 py-1.5 text-[10px] text-rose-200 hover:bg-rose-900/80 shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>Remover</span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
