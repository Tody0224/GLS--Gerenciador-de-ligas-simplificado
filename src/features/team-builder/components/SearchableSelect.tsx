import React, { useEffect, useId, useState } from 'react';

export interface SearchableOption {
  value: string;
  label: string;
  aliases?: readonly string[];
  description?: string;
}

function normalize(text: string): string {
  return text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function findSearchableOption(options: readonly SearchableOption[], text: string): SearchableOption | undefined {
  const query = normalize(text);
  return options.find((option) =>
    [option.label, ...(option.aliases ?? [])].some((name) => normalize(name) === query)
  );
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly SearchableOption[];
  label: string;
  placeholder?: string;
  allowEmpty?: boolean;
  className: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value, onChange, options, label, placeholder, allowEmpty = false, className,
}) => {
  const listId = useId();
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;
  const [text, setText] = useState(selectedLabel);

  useEffect(() => setText(selectedLabel), [selectedLabel]);

  return (
    <>
      <input
        type="text"
        aria-label={label}
        autoComplete="off"
        list={listId}
        value={text}
        placeholder={placeholder}
        className={className}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const nextText = event.target.value;
          const option = findSearchableOption(options, nextText);
          setText(option?.label ?? nextText);
          if (option) onChange(option.value);
          else if (allowEmpty && !nextText.trim()) onChange('');
        }}
        onBlur={() => setText(selectedLabel)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setText(selectedLabel);
        }}
      />
      <datalist id={listId}>
        {options.map((option) => {
          const query = normalize(text);
          const alias = query && !normalize(option.label).includes(query)
            ? option.aliases?.find((name) => normalize(name).includes(query))
            : undefined;
          return (
            <option key={option.value} value={alias ?? option.label} label={option.description ?? option.label} />
          );
        })}
      </datalist>
    </>
  );
};
