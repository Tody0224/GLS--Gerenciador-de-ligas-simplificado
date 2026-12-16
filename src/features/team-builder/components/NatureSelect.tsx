import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { formatNatureEffectLabel, NATURES } from '../../../domain/constants/natures';

interface NatureSelectProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
}

export const NatureSelect: React.FC<NatureSelectProps> = ({ value, onChange, className }) => {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(value);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<React.CSSProperties>({});
  const filtered = NATURES.filter((nature) => nature.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      const showAbove = below < 180 && above > below;
      setPosition({
        position: 'fixed',
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        width,
        maxHeight: Math.max(0, Math.min(240, (showAbove ? above : below) - 8)),
        ...(showAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      });
    };
    const closeOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target) && !listRef.current?.contains(event.target)) {
        setOpen(false);
        setText(value);
      }
    };
    const handleScroll = (event: Event) => {
      if (event.target instanceof Node && listRef.current?.contains(event.target)) return;
      updatePosition();
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    document.addEventListener('mousedown', closeOutside);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('mousedown', closeOutside);
    };
  }, [open, value]);

  useEffect(() => {
    const list = listRef.current;
    const active = filtered[activeIndex];
    if (!list || !active) return;
    const option = document.getElementById(`${listId}-${active.name}`);
    if (!option) return;
    const listRect = list.getBoundingClientRect();
    const optionRect = option.getBoundingClientRect();
    if (optionRect.top < listRect.top) list.scrollTop -= listRect.top - optionRect.top;
    else if (optionRect.bottom > listRect.bottom) list.scrollTop += optionRect.bottom - listRect.bottom;
  }, [open, position, activeIndex, query, listId]);

  const showList = () => {
    setQuery('');
    setActiveIndex(Math.max(0, NATURES.findIndex((nature) => nature.name === value)));
    setOpen(true);
  };

  const selectNature = (name: string) => {
    setText(name);
    onChange(name);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative min-w-0 w-full max-w-xs">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Natureza"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && filtered[activeIndex] ? `${listId}-${filtered[activeIndex].name}` : undefined}
        autoComplete="off"
        value={text}
        className={`${className} pr-9`}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const nextText = event.target.value;
          setText(nextText);
          setQuery(nextText);
          setActiveIndex(0);
          const match = NATURES.find((nature) => nature.name.toLowerCase() === nextText.trim().toLowerCase());
          if (match) onChange(match.name);
        }}
        onBlur={(event) => {
          if (!containerRef.current?.contains(event.relatedTarget) && !listRef.current?.contains(event.relatedTarget)) {
            setOpen(false);
            setText(value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) showList();
            else setActiveIndex((index) => Math.max(0, Math.min(filtered.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
          } else if (event.key === 'Enter' && open && filtered[activeIndex]) {
            event.preventDefault();
            selectNature(filtered[activeIndex].name);
          } else if (event.key === 'Escape') {
            setOpen(false);
            setText(value);
          }
        }}
      />
      <button
        type="button"
        aria-label="Abrir lista de naturezas"
        aria-expanded={open}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex items-center px-2 text-[#8793A1] hover:text-[#F0F2F5]"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) setOpen(false);
          else showList();
          inputRef.current?.focus();
        }}
      >
        <ChevronDown className="w-4 h-4" aria-hidden="true" />
      </button>
      {open && Object.keys(position).length > 0 && createPortal(
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Lista de naturezas"
          style={position}
          className="z-[9999] overflow-y-auto rounded-sm border border-[#28313C] bg-[#11151B] py-1 shadow-xl"
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[#8793A1]">Nenhuma natureza encontrada</div>
          ) : filtered.map((nature, index) => (
            <div
              key={nature.name}
              id={`${listId}-${nature.name}`}
              role="option"
              aria-selected={nature.name === value}
              className={`cursor-pointer px-3 py-1.5 text-xs ${
                index === activeIndex
                  ? 'bg-[#38C8E8]/20 text-[#38C8E8] font-semibold'
                  : 'text-[#F0F2F5] hover:bg-[#1A2029]'
              }`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectNature(nature.name)}
            >
              {formatNatureEffectLabel(nature)}
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
};
