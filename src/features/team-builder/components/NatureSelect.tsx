import React from 'react';
import { formatNatureEffectLabel, NATURES } from '../../../domain/constants/natures';
import { SearchableSelect } from './SearchableSelect';

const natureOptions = NATURES.map((nature) => ({
  value: nature.name,
  label: nature.name,
  description: formatNatureEffectLabel(nature),
}));

interface NatureSelectProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
}

export const NatureSelect: React.FC<NatureSelectProps> = ({ value, onChange, className }) => (
  <div className="grid grid-cols-2 items-center gap-1 min-w-0 w-full">
    <SearchableSelect
      value={value}
      onChange={onChange}
      options={natureOptions}
      label="Natureza"
      className={`${className} [color-scheme:dark]`}
    />
    <select
      aria-label="Lista de naturezas"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full min-w-0 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white cursor-pointer focus:outline-none focus:border-indigo-500 [color-scheme:dark]"
    >
      {natureOptions.map((option) => (
        <option key={option.value} value={option.value} className="bg-slate-900 text-white">
          {option.description}
        </option>
      ))}
    </select>
  </div>
);
