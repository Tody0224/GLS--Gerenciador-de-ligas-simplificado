import React from 'react';
import { getPokemonTypeLabel, TYPE_COLORS } from '../../domain/constants/types';

interface TypeBadgeProps {
  type: string;
  size?: 'sm' | 'md';
}

export const TypeBadge: React.FC<TypeBadgeProps> = ({ type, size = 'md' }) => {
  const colorClass = TYPE_COLORS[type.toLowerCase()] ?? 'bg-slate-700 text-slate-100';
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold uppercase tracking-wider ${sizeClass} ${colorClass}`}
    >
      {getPokemonTypeLabel(type)}
    </span>
  );
};
