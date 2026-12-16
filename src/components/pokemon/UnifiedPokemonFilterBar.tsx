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

  // Build autocomplete suggestions based on current query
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

  // Close menus on outside click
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
      // If there's top suggestion, take it, otherwise add as name term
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

  // Tag removal handlers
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

  // Count active tags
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
        <div className="relative flex-1 min-w-[200px] flex items-center bg-slate-950/80 border border-slate-700/80 rounded-xl focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/30 transition-all shadow-inner">
          <div className="pl-3.5 pr-2 text-slate-400 flex items-center pointer-events-none">
            <Search className="w-4 h-4" />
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
            className="w-full bg-transparent py-2.5 pr-2.5 text-sm text-slate-100 placeholder-slate-400 focus:outline-none"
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
              className="p-1.5 mr-1 text-slate-400 hover:text-slate-200 rounded-md hover:bg-slate-800 transition"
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
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all shrink-0 ${
            isOpenTagPicker
              ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20'
              : 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 border-slate-700 hover:border-slate-600'
          }`}
          title="Abrir catálogo visual de tags"
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Tags</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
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
            className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 hover:border-rose-600 transition-all shrink-0"
            title="Limpar todos os filtros ativos"
          >
            Limpar
          </button>
        )}
      </div>

      {/* DROPDOWN DE SUGESTÕES INTELIGENTES */}
      {isOpenSuggestions && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-12 z-50 mt-1 max-h-72 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 space-y-1">
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Sugestões de filtro</span>
            <span className="text-[9px] lowercase font-normal text-slate-400">↑↓ navegar • Enter selecionar</span>
          </div>

          {suggestions.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => handleApplySuggestion(item)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition ${
                  isSelected ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      item.kind === 'type'
                        ? 'bg-amber-500/20 text-amber-300'
                        : item.kind === 'ability'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : item.kind === 'move'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : item.kind === 'speed_tier' || item.kind === 'speed_min' || item.kind === 'speed_max'
                        ? 'bg-blue-500/20 text-blue-300'
                        : item.kind === 'status'
                        ? 'bg-purple-500/20 text-purple-300'
                        : 'bg-slate-700 text-slate-300'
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
                  className={`text-[10px] ml-2 shrink-0 ${
                    isSelected ? 'text-indigo-200' : 'text-slate-400'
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
        <div className="rounded-xl bg-slate-900 border border-slate-700/90 shadow-xl p-3.5 space-y-3.5">
          {/* Tipos */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Tipos Pokémon (máx. 2)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POKEMON_TYPES.map((type) => {
                const isSelected = value.types.includes(type);
                const colorClass = TYPE_COLORS[type.toLowerCase()] ?? 'bg-slate-700 text-slate-100';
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
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                        : 'bg-slate-800 hover:bg-slate-700/80 text-slate-300 border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${bgOnly}`}
                    />
                    <span>{getPokemonTypeLabel(type)}</span>
                    {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Faixas de Velocidade (se habilitado) */}
          {enableSpeedFilters && (
            <div className="pt-2 border-t border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
                <Gauge className="w-3.5 h-3.5 text-blue-400" />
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
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-400 shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700/80 text-slate-300 border-slate-700'
                      }`}
                    >
                      <span className="font-bold">{tierId}</span>
                      <span className="text-[11px] text-slate-400">({info.label.split('(')[1] || ''}</span>
                      {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Status (Regulações) */}
          {enableStatusFilter && (
            <div className="pt-2 border-t border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
                <Shield className="w-3.5 h-3.5 text-purple-400" />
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
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition ${
                    value.statusFilter === 'allowed'
                      ? 'bg-emerald-600 text-white border-emerald-400'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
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
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition ${
                    value.statusFilter === 'banned'
                      ? 'bg-rose-600 text-white border-rose-400'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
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
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 animate-fadeIn">
          {/* Tipos */}
          {value.types.map((type) => {
            const label = getPokemonTypeLabel(type);
            const colorClass = TYPE_COLORS[type.toLowerCase()] ?? 'bg-amber-600 text-white';
            const bgOnly = colorClass.split(' ')[0];
            return (
              <span
                key={`type-${type}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-amber-950/60 text-amber-200 border border-amber-800/80 shadow-sm"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${bgOnly}`}
                />
                <span>Tipo: {label}</span>
                <button
                  type="button"
                  onClick={() => removeType(type)}
                  className="p-0.5 hover:bg-amber-800/60 rounded text-amber-300 hover:text-white transition"
                  aria-label={`Remover tipo ${label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {/* Golpes */}
          {value.moves.map((move) => {
            const moveName = move.replace(/-/g, ' ');
            return (
              <span
                key={`move-${move}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-cyan-950/60 text-cyan-200 border border-cyan-800/80 shadow-sm"
              >
                <Swords className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>Golpe: {moveName}</span>
                <button
                  type="button"
                  onClick={() => removeMove(move)}
                  className="p-0.5 hover:bg-cyan-800/60 rounded text-cyan-300 hover:text-white transition"
                  aria-label={`Remover golpe ${moveName}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {/* Habilidades */}
          {value.abilities.map((ability) => {
            const abName = ability.replace(/-/g, ' ');
            return (
              <span
                key={`ab-${ability}`}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-emerald-950/60 text-emerald-200 border border-emerald-800/80 shadow-sm"
              >
                <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>Hab: {abName}</span>
                <button
                  type="button"
                  onClick={() => removeAbility(ability)}
                  className="p-0.5 hover:bg-emerald-800/60 rounded text-emerald-300 hover:text-white transition"
                  aria-label={`Remover habilidade ${abName}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {/* Faixas de Velocidade */}
          {value.speedTiers.map((tier) => (
            <span
              key={`tier-${tier}`}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-blue-950/60 text-blue-200 border border-blue-800/80 shadow-sm"
            >
              <Gauge className="w-3 h-3 text-blue-400 shrink-0" />
              <span>Vel: Faixa {tier}</span>
              <button
                type="button"
                onClick={() => removeSpeedTier(tier)}
                className="p-0.5 hover:bg-blue-800/60 rounded text-blue-300 hover:text-white transition"
                aria-label={`Remover faixa ${tier}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {/* Velocidade Mínima */}
          {value.minBaseSpeed !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-blue-950/60 text-blue-200 border border-blue-800/80 shadow-sm">
              <Gauge className="w-3 h-3 text-blue-400 shrink-0" />
              <span>Vel. Base &gt;= {value.minBaseSpeed}</span>
              <button
                type="button"
                onClick={removeMinSpeed}
                className="p-0.5 hover:bg-blue-800/60 rounded text-blue-300 hover:text-white transition"
                aria-label="Remover velocidade mínima"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {/* Velocidade Máxima */}
          {value.maxBaseSpeed !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-blue-950/60 text-blue-200 border border-blue-800/80 shadow-sm">
              <Gauge className="w-3 h-3 text-blue-400 shrink-0" />
              <span>Vel. Base &lt;= {value.maxBaseSpeed}</span>
              <button
                type="button"
                onClick={removeMaxSpeed}
                className="p-0.5 hover:bg-blue-800/60 rounded text-blue-300 hover:text-white transition"
                aria-label="Remover velocidade máxima"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {/* Termos de Nome */}
          {value.nameTerms.map((term) => (
            <span
              key={`name-${term}`}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700 shadow-sm"
            >
              <Search className="w-3 h-3 text-slate-400 shrink-0" />
              <span>Nome: {term}</span>
              <button
                type="button"
                onClick={() => removeNameTerm(term)}
                className="p-0.5 hover:bg-slate-700 rounded text-slate-400 hover:text-white transition"
                aria-label={`Remover filtro de nome ${term}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {/* Status de Regulação */}
          {value.statusFilter !== null && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-purple-950/60 text-purple-200 border border-purple-800/80 shadow-sm">
              <Shield className="w-3 h-3 text-purple-400 shrink-0" />
              <span>Status: {value.statusFilter === 'allowed' ? 'Permitidos' : 'Banidos'}</span>
              <button
                type="button"
                onClick={removeStatus}
                className="p-0.5 hover:bg-purple-800/60 rounded text-purple-300 hover:text-white transition"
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
