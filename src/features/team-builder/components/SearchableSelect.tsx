import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  aliases?: readonly string[];
  description?: string;
  badgeClassName?: string;
}

function normalize(text: string): string {
  return text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function findSearchableOption(
  options: readonly SearchableOption[],
  text: string
): SearchableOption | undefined {
  const query = normalize(text);
  if (!query) return undefined;
  return options.find((option) =>
    [option.label, ...(option.aliases ?? [])].some((name) => normalize(name) === query)
  );
}

export function filterSearchableOptions(
  options: readonly SearchableOption[],
  text: string
): SearchableOption[] {
  const query = normalize(text);
  if (!query) return [...options];

  const prefixMatches: SearchableOption[] = [];
  const partialMatches: SearchableOption[] = [];

  for (const option of options) {
    const names = [option.label, ...(option.aliases ?? [])].map(normalize);
    if (names.some((name) => name.startsWith(query))) {
      prefixMatches.push(option);
    } else if (names.some((name) => name.includes(query))) {
      partialMatches.push(option);
    }
  }

  return [...prefixMatches, ...partialMatches];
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
  value,
  onChange,
  options,
  label,
  placeholder,
  allowEmpty = false,
  className,
}) => {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value]
  );
  const selectedLabel = selectedOption?.label ?? value;

  const [text, setText] = useState(selectedLabel);
  const [isOpen, setIsOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  useEffect(() => {
    setText(selectedLabel);
    setHasTyped(false);
  }, [selectedLabel]);

  const filteredOptions = useMemo(() => {
    if (!hasTyped) return [...options];
    return filterSearchableOptions(options, text);
  }, [options, text, hasTyped]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [text, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setHasTyped(false);
        setText(selectedLabel);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, selectedLabel]);

  const commitValue = (nextValue: string) => {
    const matched = options.find((opt) => opt.value === nextValue);
    setText(matched?.label ?? '');
    setHasTyped(false);
    setIsOpen(false);
    onChange(nextValue);
  };

  const containerWidthClass = className.includes('w-full') ? 'w-full' : 'w-44';

  return (
    <div ref={containerRef} className={`relative ${containerWidthClass}`}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        className={className}
        onFocus={(event) => {
          setIsOpen(true);
          setHasTyped(false);
          event.currentTarget.select();
        }}
        onClick={() => {
          setIsOpen(true);
        }}
        onChange={(event) => {
          const nextText = event.target.value;
          setText(nextText);
          setHasTyped(true);
          setIsOpen(true);

          if (allowEmpty && !nextText.trim()) {
            onChange('');
          }
        }}
        onBlur={() => {
          window.setTimeout(() => {
            if (containerRef.current && containerRef.current.contains(document.activeElement)) {
              return;
            }
            const exact = findSearchableOption(options, text);
            if (exact && exact.value !== value) {
              commitValue(exact.value);
            } else {
              setIsOpen(false);
              setHasTyped(false);
              setText(selectedLabel);
            }
          }, 120);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
              return;
            }
            if (filteredOptions.length > 0) {
              setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
            }
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
              return;
            }
            if (filteredOptions.length > 0) {
              setHighlightedIndex(
                (prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length
              );
            }
          } else if (event.key === 'Enter') {
            if (!isOpen) return;
            event.preventDefault();
            const exact = findSearchableOption(options, text);
            if (exact) {
              commitValue(exact.value);
            } else if (filteredOptions[highlightedIndex]) {
              commitValue(filteredOptions[highlightedIndex].value);
            } else if (allowEmpty && !text.trim()) {
              commitValue('');
            }
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setIsOpen(false);
            setHasTyped(false);
            setText(selectedLabel);
          }
        }}
      />

      {/* Botões de limpar e expandir/recolher dropdown */}
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {allowEmpty && value && (
          <button
            type="button"
            tabIndex={-1}
            title={`Limpar ${label}`}
            aria-label={`Limpar ${label}`}
            onMouseDown={(event) => {
              event.preventDefault();
              commitValue('');
            }}
            className="p-0.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          title={isOpen ? 'Recolher opções' : 'Mostrar opções'}
          aria-label={isOpen ? 'Recolher opções' : 'Mostrar opções'}
          onMouseDown={(event) => {
            event.preventDefault();
            setIsOpen((prev) => {
              const next = !prev;
              if (next) {
                setHasTyped(false);
                inputRef.current?.focus({ preventScroll: true });
              }
              return next;
            });
          }}
          className="p-0.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029] transition-colors"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Lista suspensa com autocompletar PT/EN */}
      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 top-full mt-1 z-40 max-h-60 overflow-y-auto rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl py-1"
        >
          {allowEmpty && (!hasTyped || !text.trim()) && (
            <li role="option" aria-selected={value === ''}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  commitValue('');
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors ${
                  value === ''
                    ? 'bg-[#38C8E8]/15 text-[#38C8E8] font-semibold'
                    : 'text-[#8793A1] hover:bg-[#1A2029] hover:text-[#F0F2F5]'
                }`}
              >
                <span>{label}</span>
                {value === '' && <span className="text-[10px] font-mono text-[#38C8E8]">Ativo</span>}
              </button>
            </li>
          )}

          {filteredOptions.length === 0 ? (
            <li className="px-3 py-2 text-xs text-[#8793A1]">
              Nenhuma opção encontrada para "{text}".
            </li>
          ) : (
            filteredOptions.map((option, idx) => {
              const isSelected = option.value === value;
              const isHighlighted = idx === highlightedIndex;
              const englishAlias = option.aliases?.[0];
              const showEnglish =
                englishAlias && normalize(englishAlias) !== normalize(option.label);

              return (
                <li key={option.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      commitValue(option.value);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      isHighlighted
                        ? 'bg-[#38C8E8]/20 text-[#F0F2F5]'
                        : isSelected
                          ? 'bg-[#1A2029] text-[#38C8E8]'
                          : 'text-[#F0F2F5] hover:bg-[#1A2029]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      {option.badgeClassName && (
                        <span
                          className={`w-2.5 h-2.5 rounded-sm shrink-0 ${option.badgeClassName}`}
                        />
                      )}
                      <span className="font-medium truncate">{option.label}</span>
                    </span>
                    {showEnglish && (
                      <span className="text-[11px] font-mono text-[#8793A1] capitalize shrink-0">
                        {englishAlias}
                      </span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
