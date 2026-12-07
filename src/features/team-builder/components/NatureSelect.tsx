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
  <SearchableSelect
    value={value}
    onChange={onChange}
    options={natureOptions}
    label="Natureza"
    className={className}
  />
);
