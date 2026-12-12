import React from 'react';
import { getPokemonTypeLabel, POKEMON_TYPES, TYPE_COLORS } from '../../../domain/constants/types';
import { SearchableSelect } from './SearchableSelect';

const typeOptions = POKEMON_TYPES.map((type) => ({
  value: type,
  label: getPokemonTypeLabel(type),
  aliases: [type.charAt(0).toUpperCase() + type.slice(1)],
  badgeClassName: TYPE_COLORS[type],
}));

interface PokemonTypeFilterProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className: string;
}

export const PokemonTypeFilter: React.FC<PokemonTypeFilterProps> = ({
  value,
  onChange,
  label,
  className,
}) => (
  <SearchableSelect
    value={value}
    onChange={onChange}
    options={typeOptions}
    label={label}
    placeholder={label}
    allowEmpty
    className={className}
  />
);
