import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, X, Tag, ChevronDown, Sparkles, Zap, Shield, Swords, Gauge, Check } from 'lucide-react';
import {
  UnifiedPokemonFilterState,
  NamedCatalogEntry,
  FilterTagSuggestion,
  EMPTY_UNIFIED_FILTER_STATE,
  buildUnifiedFilterSuggestions,
  applyFilterSuggestion,
  countActiveUnifiedFilters,
} from '../../domain/calculators/unifiedPokemonFilter';
import { POKEMON_TYPES, getPokemonTypeLabel, TYPE_COLORS } from '../../domain/constants/types';
import { SPEED_TIER_ORDER, getSpeedTierInfo, SpeedTierId } from '../../domain/calculators/speedTier';

export interface UnifiedPokemonFilterBarProps {
  value: UnifiedPokemonFilterState;
  onChange: (next: UnifiedPokemonFilterState) => void;
  liveText: string;
  onLiveTextChange: (val: string) => void;
  placeholder?: string;
  allAbilities?: ReadonlyArray<NamedCatalogEntry>;
  allMoves?: ReadonlyArray<NamedCatalogEntry>;
  enableAbilities?: boolean;
  enableMoves?: boolean;
  enableSpeedFilters?: boolean;
  enableStatusFilter?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null> | React.MutableRefObject<HTMLInputElement | null>;
  onClearAll?: () => void;
  hasExternalFilters?: boolean;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const UnifiedPokemonFilterBar: React.FC<UnifiedPokemonFilterBarProps> = ({
  value,
  onChange,
  liveText,
  onLiveTextChange,
  placeholder = 'Buscar por nome, nº, tipo (fogo), golpe (trick room), habilidade...',
  allAbilities = [],
  allMoves = [],
  enableAbilities = true,
  enableMoves = true,
  enableSpeedFilters = true,
  enableStatusFilter = false,
  inputRef: externalInputRef,
  onClearAll,
  hasExternalFilters = false,
  rightSlot,
  className = '',
}) => {
  const [inputValue, setInputValue] = useState(liveText);
  const [isOpenSuggestions, setIsOpenSuggestions] = useState(false);
  const [isOpenTagPicker, setIsOpenTagPicker] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalInputRef || internalInputRef;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(liveText);
  }, [liveText]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const activeFiltersCount = countActiveUnifiedFilters(value, inputValue);
  const hasAnyActive = activeFiltersCount > 0 || hasExternalFilters;

  const suggestions = useMemo(() => {
    if (!inputValue.trim()) return [];
    return buildUnifiedFilterSuggestions({
      query: inputValue,
      state: value,
      allAbilities,
      allMoves,
      enableAbilities,
      enableMoves,
      enableSpeedFilters,
      enableStatusFilter,
      maxResults: 12,
    });
  }, [
    inputValue,
    value,
    allAbilities,
    allMoves,
    enableAbilities,
    enableMoves,
    enableSpeedFilters,
    enableStatusFilter,
  ]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpenSuggestions(false);
        setIsOpenTagPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInputChange = (nextVal: string) => {
    setInputValue(nextVal);
    setIsOpenSuggestions(true);
    setSelectedIndex(0);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      onLiveTextChange(nextVal);
    }, 120);
  };

  const handleApplySuggestion = (suggestion: FilterTagSuggestion) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const nextState = applyFilterSuggestion(value, suggestion);
    onChange(nextState);
    setInputValue('');
    onLiveTextChange('');
    setIsOpenSuggestions(false);
    setSelectedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isOpenSuggestions && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = suggestions[selectedIndex];
        if (chosen) {
          handleApplySuggestion(chosen);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpenSuggestions(false);
        return;
      }
    }

    if (e.key === 'Enter' && inputValue.trim()) {
      e.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (suggestions.length > 0) {
        handleApplySuggestion(suggestions[0]);
      } else {
        const clean = inputValue.trim();
        handleApplySuggestion({
          id: `name:${clean}`,
          kind: 'name',
          value: clean,
          label: `Nome ou nº "${clean}"`,
          subtitle: 'Nome ou Pokédex',
          score: 100,
        });
      }
    }
  };

  const handleClear = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (onClearAll) {
      onClearAll();
    }
    onChange(EMPTY_UNIFIED_FILTER_STATE);
    setInputValue('');
    onLiveTextChange('');
    setIsOpenSuggestions(false);
    setIsOpenTagPicker(false);
    inputRef.current?.focus();
  };

  const removeType = (type: string) => {
    onChange({ ...value, types: value.types.filter((t) => t !== type) });
  };

  const removeAbility = (ability: string) => {
    onChange({ ...value, abilities: value.abilities.filter((a) => a !== ability) });
  };

  const removeMove = (move: string) => {
    onChange({ ...value, moves: value.moves.filter((m) => m !== move) });
  };

  const removeSpeedTier = (tier: SpeedTierId) => {
    onChange({ ...value, speedTiers: value.speedTiers.filter((t) => t !== tier) });
  };

  const removeMinSpeed = () => {
    onChange({ ...value, minBaseSpeed: null });
  };

  const removeMaxSpeed = () => {
    onChange({ ...value, maxBaseSpeed: null });
  };

  const removeNameTerm = (term: string) => {
    onChange({ ...value, nameTerms: value.nameTerms.filter((n) => n !== term) });
  };

  const removeStatus = () => {
    onChange({ ...value, statusFilter: null });
  };

  const hasActiveTags =
    value.types.length > 0 ||
    value.abilities.length > 0 ||
    value.moves.length > 0 ||
    value.speedTiers.length > 0 ||
    value.minBaseSpeed !== null ||
    value.maxBaseSpeed !== null ||
    value.nameTerms.length > 0 ||
    value.statusFilter !== null;

  return (
    <div
      ref={containerRef}
      className={`relative w-full space-y-2.5 ${className}`}
      aria-label="Filtro unificado por tags"
    >
      {/* Barra de Pesquisa Única */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] flex items-center bg-[#080A0E] border border-[#28313C] rounded-sm focus-within:border-[#38C8E8] transition-colors">
          <div className="pl-3.5 pr-2 text-[#8793A1] flex items-center pointer-events-none">
            <Search className="w-4 h-4 text-[#38C8E8]" />
          </div>

          <input
            ref={inputRef as React.Ref<HTMLInputElement>}
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => {
              if (inputValue.trim()) setIsOpenSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="w-full bg-transparent py-2.5 pr-2.5 text-sm text-[#F0F2F5] placeholder-[#8793A1]/70 focus:outline-none"
          />

          {inputValue && (
            <button
              type="button"
              onClick={() => {
                if (debounceTimerRef.current) {
                  clearTimeout(debounceTimerRef.current);
                }
                setInputValue('');
                onLiveTextChange('');
                setIsOpenSuggestions(false);
                inputRef.current?.focus();
              }}
              className="p-1.5 mr-1 text-[#8793A1] hover:text-[#F0F2F5] rounded-sm hover:bg-[#1A2029] transition-colors"
              title="Limpar texto digitado"
              aria-label="Limpar texto"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Botão de Tags para seleção visual rápida */}
        <button
          type="button"
          onClick={() => {
            setIsOpenTagPicker((prev) => !prev);
            setIsOpenSuggestions(false);
          }}
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-sm text-xs font-mono font-semibold border transition-colors shrink-0 ${
            isOpenTagPicker
              ? 'bg-[#38C8E8] text-[#080A0E] border-[#38C8E8]'
              : 'bg-[#1A2029] hover:bg-[#28313C] text-[#F0F2F5] border-[#28313C] hover:border-[#38C8E8]/50'
          }`}
          title="Abrir catálogo visual de tags"
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Tags</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isOpenTagPicker ? 'rotate-180' : ''
            }`}
          />
        </button>

        {rightSlot && (
          <div className="w-full sm:w-52 md:w-56 shrink-0">
            {rightSlot}
          </div>
        )}

        {/* Botão Limpar geral quando filtros ou texto estão ativos */}
        {hasAnyActive && (
          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-2.5 rounded-sm text-xs font-mono font-semibold bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/70 hover:border-rose-500 transition-colors shrink-0"
            title="Limpar todos os filtros ativos"
          >
            Limpar
          </button>
        )}
      </div>

      {/* DROPDOWN DE SUGESTÕES INTELIGENTES */}
      {isOpenSuggestions && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-12 z-50 mt-1 max-h-72 overflow-y-auto rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl p-1.5 space-y-1">
          <div className="px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8793A1] flex items-center justify-between border-b border-[#28313C] mb-1">
            <span>Sugestões de filtro</span>
            <span className="text-[9px] lowercase font-normal text-[#8793A1]">↑↓ navegar • Enter selecionar</span>
          </div>

          {suggestions.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => handleApplySuggestion(item)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-sm text-left text-xs transition-colors ${
                  isSelected ? 'bg-[#38C8E8] text-[#080A0E]' : 'text-[#F0F2F5] hover:bg-[#1A2029]'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className={`px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold uppercase tracking-wider ${
                      isSelected
                        ? 'bg-[#080A0E]/20 text-[#080A0E]'
                        : item.kind === 'type'
                        ? 'bg-amber-500/15 text-amber-300'
                        : item.kind === 'ability'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : item.kind === 'move'
                        ? 'bg-[#38C8E8]/15 text-[#38C8E8]'
                        : item.kind === 'speed_tier' || item.kind === 'speed_min' || item.kind === 'speed_max'
                        ? 'bg-sky-500/15 text-sky-300'
                        : item.kind === 'status'
                        ? 'bg-purple-500/15 text-purple-300'
                        : 'bg-[#1A2029] text-[#8793A1]'
                    }`}
                  >
                    {item.kind === 'type'
                      ? 'Tipo'
                      : item.kind === 'ability'
                      ? 'Hab'
                      : item.kind === 'move'
                      ? 'Golpe'
                      : item.kind === 'status'
                      ? 'Status'
                      : item.kind.startsWith('speed')
                      ? 'Vel'
                      : 'Nome'}
                  </span>
                  <span className="font-medium truncate">{item.label}</span>
                </div>
                <span
                  className={`font-mono text-[10px] ml-2 shrink-0 ${
                    isSelected ? 'text-[#080A0E]/80' : 'text-[#8793A1]'
                  }`}
                >
                  {item.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* DROPDOWN / POPOVER DO CATÁLOGO VISUAL DE TAGS */}
      {isOpenTagPicker && (
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] shadow-xl p-3.5 space-y-3.5">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1] mb-2">
              <Zap className="w-3.5 h-3.5 text-[#38C8E8]" />
              <span>Tipos Pokémon (máx. 2)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POKEMON_TYPES.map((type) => {
                const isSelected = value.types.includes(type);
                const colorClass = TYPE_COLORS[type.toLowerCase()] ?? 'bg-[#1A2029] text-[#F0F2F5]';
                const bgOnly = colorClass.split(' ')[0];
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        removeType(type);
                      } else {
                        handleApplySuggestion({
                          id: `type:${type}`,
                          kind: 'type',
                          value: type,
                          label: getPokemonTypeLabel(type),
                          subtitle: 'Tipo',
                          score: 100,
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-medium border transition-colors ${
                      isSelected
                        ? 'bg-[#38C8E8] text-[#080A0E] border-[#38C8E8] font-semibold'
                        : 'bg-[#080A0E] hover:bg-[#1A2029] text-[#F0F2F5] border-[#28313C]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-none shrink-0 ${bgOnly}`} />
                    <span>{getPokemonTypeLabel(type)}</span>
                    {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {enableSpeedFilters && (
            <div className="pt-2.5 border-t border-[#28313C]">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1] mb-2">
                <Gauge className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Faixas de Velocidade</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SPEED_TIER_ORDER.map((tierId) => {
                  const isSelected = value.speedTiers.includes(tierId);
                  const info = getSpeedTierInfo(tierId);
                  return (
                    <button
                      key={tierId}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          removeSpeedTier(tierId);
                        } else {
                          handleApplySuggestion({
                            id: `speed_tier:${tierId}`,
                            kind: 'speed_tier',
                            value: tierId,
                            label: info.label,
                            subtitle: 'Faixa de velocidade',
                            score: 100,
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-xs font-mono font-medium border transition-colors ${
                        isSelected
                          ? 'bg-[#38C8E8] text-[#080A0E] border-[#38C8E8] font-semibold'
                          : 'bg-[#080A0E] hover:bg-[#1A2029] text-[#F0F2F5] border-[#28313C]'
                      }`}
                    >
                      <span className="font-bold">{tierId}</span>
                      <span className={`text-[11px] ${isSelected ? 'text-[#080A0E]/80' : 'text-[#8793A1]'}`}>
                        ({info.label.split('(')[1] || ''}
                      </span>
                      {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {enableStatusFilter && (
            <div className="pt-2.5 border-t border-[#28313C]">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#8793A1] mb-2">
                <Shield className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Status da Regulação</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (value.statusFilter === 'allowed') {
                      removeStatus();
                    } else {
                      onChange({ ...value, statusFilter: 'allowed' });
                    }
                  }}
                  className={`px-3 py-1 rounded-sm text-xs font-mono font-medium border transition-colors ${
                    value.statusFilter === 'allowed'
                      ? 'bg-emerald-600 text-white border-emerald-400'
                      : 'bg-[#080A0E] hover:bg-[#1A2029] text-[#F0F2F5] border-[#28313C]'
                  }`}
                >
                  Permitidos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (value.statusFilter === 'banned') {
                      removeStatus();
                    } else {
                      onChange({ ...value, statusFilter: 'banned' });
                    }
                  }}
                  className={`px-3 py-1 rounded-sm text-xs font-mono font-medium border transition-colors ${
                    value.statusFilter === 'banned'
                      ? 'bg-rose-600 text-white border-rose-400'
                      : 'bg-[#080A0E] hover:bg-[#1A2029] text-[#F0F2F5] border-[#28313C]'
                  }`}
                >
                  Banidos
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CONTAINER DEDICADO DE TAGS ATIVAS LOGO ABAIXO DA BARRA DO FILTRO */}
      {hasActiveTags && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 animate-gls-fade">
          {value.types.map((type) => {
            const label = getPokemonTypeLabel(type);
            const colorClass = TYPE_COLORS[type.toLowerCase()] ?? 'bg-amber-600 text-white';
            const bgOnly = colorClass.split(' ')[0];
            return (
              <span
                key={`type-${type}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-amber-950/50 text-amber-200 border border-amber-700/70"
              >
                <span className={`w-2 h-2 rounded-none shrink-0 ${bgOnly}`} />
                <span>Tipo: {label}</span>
                <button
                  type="button"
                  onClick={() => removeType(type)}
                  className="p-0.5 hover:bg-amber-800/60 rounded-sm text-amber-300 hover:text-white transition-colors"
                  aria-label={`Remover tipo ${label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {value.moves.map((move) => {
            const moveName = move.replace(/-/g, ' ');
            return (
              <span
                key={`move-${move}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-[#080A0E] text-[#38C8E8] border border-[#38C8E8]/50"
              >
                <Swords className="w-3 h-3 text-[#38C8E8] shrink-0" />
                <span>Golpe: {moveName}</span>
                <button
                  type="button"
                  onClick={() => removeMove(move)}
                  className="p-0.5 hover:bg-[#1A2029] rounded-sm text-[#38C8E8] hover:text-white transition-colors"
                  aria-label={`Remover golpe ${moveName}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {value.abilities.map((ability) => {
            const abName = ability.replace(/-/g, ' ');
            return (
              <span
                key={`ab-${ability}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-emerald-950/50 text-emerald-200 border border-emerald-700/70"
              >
                <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>Hab: {abName}</span>
                <button
                  type="button"
                  onClick={() => removeAbility(ability)}
                  className="p-0.5 hover:bg-emerald-800/60 rounded-sm text-emerald-300 hover:text-white transition-colors"
                  aria-label={`Remover habilidade ${abName}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {value.speedTiers.map((tier) => (
            <span
              key={`tier-${tier}`}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-sky-950/50 text-sky-200 border border-sky-700/70"
            >
              <Gauge className="w-3 h-3 text-sky-400 shrink-0" />
              <span>Vel: Faixa {tier}</span>
              <button
                type="button"
                onClick={() => removeSpeedTier(tier)}
                className="p-0.5 hover:bg-sky-800/60 rounded-sm text-sky-300 hover:text-white transition-colors"
                aria-label={`Remover faixa ${tier}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {value.minBaseSpeed !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-sky-950/50 text-sky-200 border border-sky-700/70">
              <Gauge className="w-3 h-3 text-sky-400 shrink-0" />
              <span>Vel. Base &gt;= {value.minBaseSpeed}</span>
              <button
                type="button"
                onClick={removeMinSpeed}
                className="p-0.5 hover:bg-sky-800/60 rounded-sm text-sky-300 hover:text-white transition-colors"
                aria-label="Remover velocidade mínima"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {value.maxBaseSpeed !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-sky-950/50 text-sky-200 border border-sky-700/70">
              <Gauge className="w-3 h-3 text-sky-400 shrink-0" />
              <span>Vel. Base &lt;= {value.maxBaseSpeed}</span>
              <button
                type="button"
                onClick={removeMaxSpeed}
                className="p-0.5 hover:bg-sky-800/60 rounded-sm text-sky-300 hover:text-white transition-colors"
                aria-label="Remover velocidade máxima"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {value.nameTerms.map((term) => (
            <span
              key={`name-${term}`}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-[#1A2029] text-[#F0F2F5] border border-[#28313C]"
            >
              <Search className="w-3 h-3 text-[#8793A1] shrink-0" />
              <span>Nome: {term}</span>
              <button
                type="button"
                onClick={() => removeNameTerm(term)}
                className="p-0.5 hover:bg-[#28313C] rounded-sm text-[#8793A1] hover:text-white transition-colors"
                aria-label={`Remover filtro de nome ${term}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {value.statusFilter !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-sm text-xs font-mono font-medium bg-purple-950/50 text-purple-200 border border-purple-700/70">
              <Shield className="w-3 h-3 text-purple-400 shrink-0" />
              <span>Status: {value.statusFilter === 'allowed' ? 'Permitidos' : 'Banidos'}</span>
              <button
                type="button"
                onClick={removeStatus}
                className="p-0.5 hover:bg-purple-800/60 rounded-sm text-purple-300 hover:text-white transition-colors"
                aria-label="Remover filtro de status"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default UnifiedPokemonFilterBar;
