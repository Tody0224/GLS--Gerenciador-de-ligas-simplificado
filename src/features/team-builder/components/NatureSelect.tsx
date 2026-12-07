import React from 'react';
import { ChevronDown } from 'lucide-react';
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
  <div className="flex items-center gap-1 min-w-0">
    <SearchableSelect
      value={value}
      onChange={onChange}
      options={natureOptions}
      label="Natureza"
      className={className}
    />
    <div className="relative shrink-0 rounded-lg border border-slate-700 bg-slate-900 focus-within:border-indigo-500">
      <ChevronDown className="w-7 h-7 p-1.5 text-slate-300 pointer-events-none" aria-hidden="true" />
      <select
        aria-label="Lista de naturezas"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
      >
        {natureOptions.map((option) => (
          <option key={option.value} value={option.value}>{option.description}</option>
        ))}
      </select>
    </div>
  </div>
);
