import { SpeedTierId, SPEED_TIER_ORDER, getSpeedTierInfo } from './speedTier';
import { POKEMON_TYPES, getPokemonTypeLabel } from '../constants/types';

export type RegulationStatusFilter = 'allowed' | 'banned';

export interface UnifiedPokemonFilterState {
  types: string[];
  abilities: string[];
  moves: string[];
  speedTiers: SpeedTierId[];
  minBaseSpeed: number | null;
  maxBaseSpeed: number | null;
  nameTerms: string[];
  statusFilter: RegulationStatusFilter | null;
}

export const EMPTY_UNIFIED_FILTER_STATE: UnifiedPokemonFilterState = {
  types: [],
  abilities: [],
  moves: [],
  speedTiers: [],
  minBaseSpeed: null,
  maxBaseSpeed: null,
  nameTerms: [],
  statusFilter: null,
};

export interface NamedCatalogEntry {
  id: number;
  name: string;
}

export type FilterTagSuggestion =
  | { id: string; kind: 'type'; value: string; label: string; subtitle: string; score: number }
  | { id: string; kind: 'ability'; value: string; label: string; subtitle: string; score: number }
  | { id: string; kind: 'move'; value: string; label: string; subtitle: string; score: number }
  | { id: string; kind: 'speed_tier'; value: SpeedTierId; label: string; subtitle: string; score: number }
  | { id: string; kind: 'speed_min'; value: number; label: string; subtitle: string; score: number }
  | { id: string; kind: 'speed_max'; value: number; label: string; subtitle: string; score: number }
  | { id: string; kind: 'status'; value: RegulationStatusFilter; label: string; subtitle: string; score: number }
  | { id: string; kind: 'name'; value: string; label: string; subtitle: string; score: number };

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const slugLabelCache = new Map<string, string>();

export function formatSlugLabel(slug: string): string {
  const cached = slugLabelCache.get(slug);
  if (cached) return cached;
  const formatted = slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  slugLabelCache.set(slug, formatted);
  return formatted;
}

const SPEED_TIER_KEYWORDS: Record<SpeedTierId, string[]> = {
  'S+': ['s+', 'ultra rapido', 'muito rapido', 'sweep', '120+'],
  S: ['s', 'rapido', 'fast', '100-119'],
  A: ['a', 'medio rapido', 'medium', '80-99'],
  B: ['b', 'medio lento', 'lento', 'slow', '56-79'],
  TR: ['tr', 'trick room', 'muito lento', '<=55', '<= 55', 'lento'],
};

interface ParsedSpeedBounds {
  min?: number;
  max?: number;
  exactNumericCandidate?: number;
}

export function parseSpeedExpression(rawInput: string): ParsedSpeedBounds {
  const norm = normalizeSearchText(rawInput).replace(/\s+/g, '');
  if (!norm) return {};

  const operatorMatch = norm.match(
    /^(?:(?:vel|velocidade|spe|speed)[:=]?)?(<=|>=|<|>|=)?(\d{1,3})$/
  );
  if (operatorMatch) {
    const hasSpeedPrefix = /^(?:vel|velocidade|spe|speed)/.test(norm);
    const op = operatorMatch[1];
    const num = Number(operatorMatch[2]);
    if (Number.isFinite(num) && num >= 1 && num <= 255) {
      if (op === '>=' || (hasSpeedPrefix && op === '=')) {
        return { min: num };
      }
      if (op === '>') {
        return { min: Math.min(255, num + 1) };
      }
      if (op === '<=') {
        return { max: num };
      }
      if (op === '<') {
        return { max: Math.max(1, num - 1) };
      }
      if (!op && hasSpeedPrefix) {
        return { min: num, max: num };
      }
      if (!op) {
        return { exactNumericCandidate: num };
      }
    }
  }

  const minPrefixMatch = norm.match(/^(?:min|velmin|spemin)[:=](\d{1,3})$/);
  if (minPrefixMatch) {
    const num = Number(minPrefixMatch[1]);
    if (Number.isFinite(num) && num >= 1 && num <= 255) {
      return { min: num };
    }
  }

  const maxPrefixMatch = norm.match(/^(?:max|velmax|spemax)[:=](\d{1,3})$/);
  if (maxPrefixMatch) {
    const num = Number(maxPrefixMatch[1]);
    if (Number.isFinite(num) && num >= 1 && num <= 255) {
      return { max: num };
    }
  }

  return {};
}

export interface BuildSuggestionsOptions {
  query: string;
  state: UnifiedPokemonFilterState;
  allAbilities?: ReadonlyArray<NamedCatalogEntry>;
  allMoves?: ReadonlyArray<NamedCatalogEntry>;
  enableAbilities?: boolean;
  enableMoves?: boolean;
  enableSpeedFilters?: boolean;
  enableStatusFilter?: boolean;
  maxResults?: number;
}

export function buildUnifiedFilterSuggestions({
  query,
  state,
  allAbilities = [],
  allMoves = [],
  enableAbilities = true,
  enableMoves = true,
  enableSpeedFilters = true,
  enableStatusFilter = false,
  maxResults = 16,
}: BuildSuggestionsOptions): FilterTagSuggestion[] {
  const trimmed = query.trim();
  const norm = normalizeSearchText(trimmed);
  if (!norm) return [];

  let scopedCategory: 'all' | 'type' | 'ability' | 'move' | 'speed' = 'all';
  let effectiveNorm = norm;

  const prefixMatch = norm.match(/^(tipo|type|hab|habilidade|ability|golpe|move|atk|vel|velocidade|spe|speed)\s*:\s*(.*)$/);
  if (prefixMatch) {
    const prefix = prefixMatch[1];
    effectiveNorm = prefixMatch[2].trim();
    if (prefix === 'tipo' || prefix === 'type') scopedCategory = 'type';
    else if (prefix === 'hab' || prefix === 'habilidade' || prefix === 'ability') scopedCategory = 'ability';
    else if (prefix === 'golpe' || prefix === 'move' || prefix === 'atk') scopedCategory = 'move';
    else scopedCategory = 'speed';
  }

  const slugQuery = effectiveNorm.replace(/\s+/g, '-');
  const suggestions: FilterTagSuggestion[] = [];

  // 1. Speed operator / numeric expressions
  if (enableSpeedFilters && (scopedCategory === 'all' || scopedCategory === 'speed')) {
    const speedBounds = parseSpeedExpression(trimmed);
    if (speedBounds.min !== undefined && state.minBaseSpeed !== speedBounds.min) {
      suggestions.push({
        id: `speed-min:${speedBounds.min}`,
        kind: 'speed_min',
        value: speedBounds.min,
        label: `Vel. Base >= ${speedBounds.min}`,
        subtitle: 'Velocidade mínima',
        score: 1000,
      });
    }
    if (speedBounds.max !== undefined && state.maxBaseSpeed !== speedBounds.max) {
      suggestions.push({
        id: `speed-max:${speedBounds.max}`,
        kind: 'speed_max',
        value: speedBounds.max,
        label: `Vel. Base <= ${speedBounds.max}`,
        subtitle: 'Velocidade máxima',
        score: 1000,
      });
    }
    if (speedBounds.exactNumericCandidate !== undefined) {
      const n = speedBounds.exactNumericCandidate;
      if (state.minBaseSpeed !== n) {
        suggestions.push({
          id: `speed-min:${n}`,
          kind: 'speed_min',
          value: n,
          label: `Vel. Base >= ${n}`,
          subtitle: 'Velocidade mínima',
          score: 520,
        });
      }
      if (state.maxBaseSpeed !== n) {
        suggestions.push({
          id: `speed-max:${n}`,
          kind: 'speed_max',
          value: n,
          label: `Vel. Base <= ${n}`,
          subtitle: 'Velocidade máxima',
          score: 515,
        });
      }
    }

    for (const tierId of SPEED_TIER_ORDER) {
      if (state.speedTiers.includes(tierId)) continue;
      const info = getSpeedTierInfo(tierId);
      const tierLabelNorm = normalizeSearchText(info.label);
      const keywords = SPEED_TIER_KEYWORDS[tierId];
      const matchesTier =
        !effectiveNorm ||
        tierLabelNorm.includes(effectiveNorm) ||
        keywords.some((kw) => kw.includes(effectiveNorm) || effectiveNorm.includes(kw));
      if (matchesTier) {
        const isExact = keywords.some((kw) => kw === effectiveNorm) || tierLabelNorm === effectiveNorm;
        suggestions.push({
          id: `speed-tier:${tierId}`,
          kind: 'speed_tier',
          value: tierId,
          label: info.label,
          subtitle: 'Faixa de velocidade',
          score: isExact ? 890 : scopedCategory === 'speed' ? 700 : 480,
        });
      }
    }
  }

  // 2. Types (Portuguese & English)
  if (scopedCategory === 'all' || scopedCategory === 'type') {
    for (const type of POKEMON_TYPES) {
      if (state.types.includes(type)) continue;
      const ptLabel = getPokemonTypeLabel(type);
      const ptNorm = normalizeSearchText(ptLabel);
      const enNorm = normalizeSearchText(type);

      if (!effectiveNorm || ptNorm.includes(effectiveNorm) || enNorm.includes(effectiveNorm)) {
        const exact = ptNorm === effectiveNorm || enNorm === effectiveNorm;
        const startsWith = ptNorm.startsWith(effectiveNorm) || enNorm.startsWith(effectiveNorm);
        suggestions.push({
          id: `type:${type}`,
          kind: 'type',
          value: type,
          label: `${ptLabel} (${formatSlugLabel(type)})`,
          subtitle: state.types.length >= 2 ? 'Tipo (substitui o 2º tipo)' : 'Tipo',
          score: exact ? 950 : startsWith ? 580 : 460,
        });
      }
    }
  }

  // 3. Status (Permitidos / Banidos for Regulations)
  if (enableStatusFilter && scopedCategory === 'all') {
    const statusEntries: Array<{
      value: RegulationStatusFilter;
      label: string;
      keywords: string[];
    }> = [
      { value: 'allowed', label: 'Apenas Permitidos', keywords: ['permitido', 'permitidos', 'liberado', 'allowed'] },
      { value: 'banned', label: 'Apenas Banidos', keywords: ['banido', 'banidos', 'proibido', 'banned'] },
    ];
    for (const entry of statusEntries) {
      if (state.statusFilter === entry.value) continue;
      const exact = entry.keywords.includes(effectiveNorm);
      const partial = entry.keywords.some((kw) => kw.includes(effectiveNorm));
      if (exact || partial) {
        suggestions.push({
          id: `status:${entry.value}`,
          kind: 'status',
          value: entry.value,
          label: entry.label,
          subtitle: 'Status na regulação',
          score: exact ? 940 : 540,
        });
      }
    }
  }

  // 4. Abilities
  const shouldSearchAbilities =
    enableAbilities &&
    (scopedCategory === 'ability' ? effectiveNorm.length >= 1 : scopedCategory === 'all' && effectiveNorm.length >= 2);
  if (shouldSearchAbilities) {
    let matchedAbilities = 0;
    for (let i = 0; i < allAbilities.length; i++) {
      const ab = allAbilities[i];
      if (state.abilities.includes(ab.name)) continue;
      const abName = ab.name;
      let isMatch = false;
      let exact = false;
      let startsWith = false;

      if (abName.includes(slugQuery)) {
        isMatch = true;
        exact = abName === slugQuery;
        startsWith = abName.startsWith(slugQuery);
      } else if (abName.includes('-')) {
        const abSpaced = abName.replace(/-/g, ' ');
        if (abSpaced.includes(effectiveNorm)) {
          isMatch = true;
          exact = abSpaced === effectiveNorm;
          startsWith = abSpaced.startsWith(effectiveNorm);
        }
      }

      if (isMatch) {
        suggestions.push({
          id: `ability:${abName}`,
          kind: 'ability',
          value: abName,
          label: formatSlugLabel(abName),
          subtitle: 'Habilidade',
          score: exact ? 920 : startsWith ? 530 : 410,
        });
        matchedAbilities += 1;
        if (matchedAbilities >= 16) break;
      }
    }
  }

  // 5. Moves
  const shouldSearchMoves =
    enableMoves &&
    (scopedCategory === 'move' ? effectiveNorm.length >= 1 : scopedCategory === 'all' && effectiveNorm.length >= 2);
  if (shouldSearchMoves) {
    let matchedMoves = 0;
    for (let i = 0; i < allMoves.length; i++) {
      const mv = allMoves[i];
      if (state.moves.includes(mv.name)) continue;
      const mvName = mv.name;
      let isMatch = false;
      let exact = false;
      let startsWith = false;

      if (mvName.includes(slugQuery)) {
        isMatch = true;
        exact = mvName === slugQuery;
        startsWith = mvName.startsWith(slugQuery);
      } else if (mvName.includes('-')) {
        const mvSpaced = mvName.replace(/-/g, ' ');
        if (mvSpaced.includes(effectiveNorm)) {
          isMatch = true;
          exact = mvSpaced === effectiveNorm;
          startsWith = mvSpaced.startsWith(effectiveNorm);
        }
      }

      if (isMatch) {
        suggestions.push({
          id: `move:${mvName}`,
          kind: 'move',
          value: mvName,
          label: formatSlugLabel(mvName),
          subtitle: 'Golpe',
          score: exact ? 910 : startsWith ? 525 : 400,
        });
        matchedMoves += 1;
        if (matchedMoves >= 20) break;
      }
    }
  }

  // 6. Name / Pokédex # tag option (always available when unprefixed)
  if (scopedCategory === 'all' && trimmed.length >= 1 && !/^(<=|>=|<|>)/.test(norm)) {
    const cleanName = trimmed.replace(/^#/, '').trim();
    const alreadyExists = state.nameTerms.some(
      (term) => normalizeSearchText(term) === normalizeSearchText(cleanName)
    );
    if (cleanName && !alreadyExists) {
      suggestions.push({
        id: `name:${cleanName}`,
        kind: 'name',
        value: cleanName,
        label: `Nome ou nº "${cleanName}"`,
        subtitle: 'Adicionar como tag de busca',
        score: 600,
      });
    }
  }

  return suggestions
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, maxResults);
}

export function applyFilterSuggestion(
  state: UnifiedPokemonFilterState,
  suggestion: FilterTagSuggestion,
  maxTypes = 2
): UnifiedPokemonFilterState {
  switch (suggestion.kind) {
    case 'type': {
      if (state.types.includes(suggestion.value)) return state;
      if (state.types.length < maxTypes) {
        return { ...state, types: [...state.types, suggestion.value] };
      }
      return {
        ...state,
        types: [...state.types.slice(0, Math.max(0, maxTypes - 1)), suggestion.value],
      };
    }
    case 'ability': {
      if (state.abilities.includes(suggestion.value)) return state;
      return { ...state, abilities: [...state.abilities, suggestion.value] };
    }
    case 'move': {
      if (state.moves.includes(suggestion.value)) return state;
      return { ...state, moves: [...state.moves, suggestion.value] };
    }
    case 'speed_tier': {
      if (state.speedTiers.includes(suggestion.value)) return state;
      return { ...state, speedTiers: [...state.speedTiers, suggestion.value] };
    }
    case 'speed_min': {
      return { ...state, minBaseSpeed: suggestion.value };
    }
    case 'speed_max': {
      return { ...state, maxBaseSpeed: suggestion.value };
    }
    case 'status': {
      return { ...state, statusFilter: suggestion.value };
    }
    case 'name': {
      const normalized = normalizeSearchText(suggestion.value);
      if (
        !normalized ||
        state.nameTerms.some((term) => normalizeSearchText(term) === normalized)
      ) {
        return state;
      }
      return { ...state, nameTerms: [...state.nameTerms, suggestion.value.trim()] };
    }
  }
}

export function shouldUseLiveTextAsNameFilter(liveInput: string): boolean {
  const norm = normalizeSearchText(liveInput);
  if (!norm) return false;
  if (/^(tipo|type|hab|habilidade|ability|golpe|move|atk|vel|velocidade|spe|speed)\s*:/.test(norm)) {
    return false;
  }
  if (/^(<=|>=|<|>)/.test(norm)) {
    return false;
  }
  return true;
}

export function createPokemonNameMatcher(
  nameTerms: ReadonlyArray<string>,
  liveInput: string
): (pokemon: { id: number; name: string; dexNumber?: number }) => boolean {
  const terms: string[] = [];
  for (let i = 0; i < nameTerms.length; i++) {
    const t = nameTerms[i].trim().replace(/^#/, '').toLowerCase();
    if (t) terms.push(t);
  }
  if (shouldUseLiveTextAsNameFilter(liveInput)) {
    const cleaned = liveInput.trim().replace(/^#/, '').toLowerCase();
    if (cleaned && !terms.includes(cleaned)) {
      terms.push(cleaned);
    }
  }

  if (terms.length === 0) {
    return () => true;
  }

  return (pokemon: { id: number; name: string; dexNumber?: number }) => {
    const pokeName = pokemon.name.toLowerCase();
    const pokeId = String(pokemon.id);
    const pokeDex = pokemon.dexNumber !== undefined ? String(pokemon.dexNumber) : pokeId;
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      if (!pokeName.includes(term) && pokeId !== term && pokeDex !== term) {
        return false;
      }
    }
    return true;
  };
}

export function matchesPokemonNameTerms(
  pokemon: { id: number; name: string; dexNumber?: number },
  nameTerms: ReadonlyArray<string>,
  liveInput: string
): boolean {
  return createPokemonNameMatcher(nameTerms, liveInput)(pokemon);
}

export function countActiveUnifiedFilters(
  state: UnifiedPokemonFilterState,
  liveInput = ''
): number {
  return (
    state.types.length +
    state.abilities.length +
    state.moves.length +
    state.speedTiers.length +
    (state.minBaseSpeed !== null ? 1 : 0) +
    (state.maxBaseSpeed !== null ? 1 : 0) +
    state.nameTerms.length +
    (state.statusFilter !== null ? 1 : 0) +
    (liveInput.trim() ? 1 : 0)
  );
}
