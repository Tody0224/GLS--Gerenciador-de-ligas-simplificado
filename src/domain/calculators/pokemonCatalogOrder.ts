export interface CatalogEntryInput {
  id: number;
  name: string;
}

export interface SpeciesEntryInput {
  id: number;
  name: string;
}

export const EXCLUDED_POKEMON_FORM_NAMES = new Set([
  'koraidon-limited-build',
  'koraidon-sprinting-build',
  'koraidon-swimming-build',
  'koraidon-gliding-build',
  'miraidon-low-power-mode',
  'miraidon-drive-mode',
  'miraidon-aquatic-mode',
  'miraidon-glide-mode',
]);

export const ALLOWED_MINIOR_FORM_NAMES = new Set([
  'minior-red-meteor',
  'minior-red',
]);

export function shouldIncludeCatalogPokemon(name: string): boolean {
  const normalized = name.toLowerCase();
  if (normalized.startsWith('pikachu-')) return false;
  if (EXCLUDED_POKEMON_FORM_NAMES.has(normalized)) return false;
  if (normalized.startsWith('minior-') && !ALLOWED_MINIOR_FORM_NAMES.has(normalized)) {
    return false;
  }
  return true;
}

export function buildSpeciesIdMap(
  speciesEntries: readonly SpeciesEntryInput[],
  pokemonEntries: readonly CatalogEntryInput[] = []
): Map<string, number> {
  const map = new Map<string, number>();
  for (const species of speciesEntries) {
    if (Number.isFinite(species.id) && species.id > 0) {
      map.set(species.name.toLowerCase(), species.id);
    }
  }
  // Fallback secundário para ambientes sem lista de espécies carregada
  for (const entry of pokemonEntries) {
    if (entry.id > 0 && entry.id < 10000) {
      const normalized = entry.name.toLowerCase();
      if (!map.has(normalized)) {
        map.set(normalized, entry.id);
      }
    }
  }
  return map;
}

export function resolvePokemonDexNumber(
  pokemon: CatalogEntryInput,
  speciesIdByName: ReadonlyMap<string, number>
): number {
  if (pokemon.id > 0 && pokemon.id < 10000) {
    return pokemon.id;
  }

  const parts = pokemon.name.toLowerCase().split('-').filter(Boolean);
  for (let len = parts.length; len >= 1; len--) {
    const candidate = parts.slice(0, len).join('-');
    const matched = speciesIdByName.get(candidate);
    if (matched !== undefined) {
      return matched;
    }
  }

  return pokemon.id;
}

export function organizePokemonCatalog<T extends CatalogEntryInput>(
  pokemonEntries: readonly T[],
  speciesEntries: readonly SpeciesEntryInput[] = []
): (T & { dexNumber: number })[] {
  const filtered = pokemonEntries.filter((pokemon) => shouldIncludeCatalogPokemon(pokemon.name));
  const speciesIdByName = buildSpeciesIdMap(speciesEntries, filtered);

  return filtered
    .map((pokemon) => ({
      ...pokemon,
      dexNumber: resolvePokemonDexNumber(pokemon, speciesIdByName),
    }))
    .sort((a, b) => {
      if (a.dexNumber !== b.dexNumber) {
        return a.dexNumber - b.dexNumber;
      }
      const aIsBase = a.id < 10000 ? 0 : 1;
      const bIsBase = b.id < 10000 ? 0 : 1;
      if (aIsBase !== bIsBase) {
        return aIsBase - bIsBase;
      }
      return a.id - b.id;
    });
}
