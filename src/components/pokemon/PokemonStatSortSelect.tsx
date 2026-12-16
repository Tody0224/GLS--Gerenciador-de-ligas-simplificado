import React from 'react';
import { PokemonStatSort } from '../../domain/calculators/pokemonStatSort';
import { StatKey } from '../../domain/models/pokemon';

const STATS: { key: StatKey; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'attack', label: 'Ataque' },
  { key: 'defense', label: 'Defesa' },
  { key: 'specialAttack', label: 'Ataque Especial' },
  { key: 'specialDefense', label: 'Defesa Especial' },
  { key: 'speed', label: 'Velocidade' },
];

interface PokemonStatSortSelectProps {
  value: PokemonStatSort;
  onChange: (value: PokemonStatSort) => void;
  defaultLabel?: string;
  includeBst?: boolean;
  className?: string;
}

export const PokemonStatSortSelect: React.FC<PokemonStatSortSelectProps> = ({
  value,
  onChange,
  defaultLabel = 'Ordem original',
  includeBst = false,
  className = 'w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs font-mono text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]',
}) => (
  <select
    aria-label="Ordenar por atributo base"
    value={value}
    onChange={(event) => {
      const selected = event.target.value;
      if (selected === 'default' || (includeBst && selected === 'bst-desc')) {
        onChange(selected);
        return;
      }
      for (const { key } of STATS) {
        if (selected === `${key}-asc`) onChange(`${key}-asc`);
        if (selected === `${key}-desc`) onChange(`${key}-desc`);
      }
    }}
    className={className}
  >
    <option value="default">{defaultLabel}</option>
    {STATS.flatMap(({ key, label }) => [
      <option key={`${key}-desc`} value={`${key}-desc`}>{label}: Maior → Menor</option>,
      <option key={`${key}-asc`} value={`${key}-asc`}>{label}: Menor → Maior</option>,
    ])}
    {includeBst && <option value="bst-desc">Total de atributos: Maior → Menor</option>}
  </select>
);
