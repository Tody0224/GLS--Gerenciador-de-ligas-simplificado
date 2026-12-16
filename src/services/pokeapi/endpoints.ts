import { fetchPokeApi } from './client';
import {
  CHAMPIONS_FALLBACK_VERSION_GROUP,
  CHAMPIONS_VERSION_GROUP,
  NATIONAL_DEX_VERSION_GROUP,
  normalizeVersionGroup,
  resolveLatestMainlineVersionGroup,
} from '../../domain/constants/versionGroups';
import {
  COMPETITIVE_ITEM_SLUGS,
  getLegacyBattleItem,
  getPokeApiItemSlug,
  isCompetitiveItem,
  normalizeItemSlug,
} from '../../domain/constants/competitiveItems';
import {
  AbilityDetail,
  BaseStats,
  ItemDetail,
  MoveDetail,
  NamedResourceItem,
  PokemonDetail,
  PokemonIndexItem,
  PokemonMoveLearnDetail,
} from '../../domain/models/pokemon';
import { shouldCheckCandidatesDirectly } from '../../domain/calculators/pokemonFilterFusion';
import { organizePokemonCatalog } from '../../domain/calculators/pokemonCatalogOrder';

interface RawNamedListResponse {
  results: { name: string; url: string }[];
}

interface RawPokemonSpeciesResponse {
  gender_rate?: number;
  evolves_from_species: { name: string; url: string } | null;
  evolution_chain: { url: string };
}

interface RawEvolutionChainLink {
  species: { name: string; url: string };
  evolution_details?: {
    required_pokemon_form: { name: string } | null;
    evolved_pokemon_form: { name: string } | null;
  }[];
  evolves_to: RawEvolutionChainLink[];
}

interface RawEvolutionChainResponse {
  chain: RawEvolutionChainLink;
}

const evolutionFamilyCache = new Map<number, Promise<Set<number>>>();

interface RawPokemonResponse {
  id: number;
  name: string;
  forms?: { name: string }[];
  species: { name: string; url: string };
  types: { slot: number; type: { name: string } }[];
  abilities: { slot: number; is_hidden: boolean; ability: { name: string } }[];
  stats: { base_stat: number; stat: { name: string } }[];
  sprites: {
    front_default: string | null;
    front_shiny?: string | null;
    other?: {
      'official-artwork'?: {
        front_default: string | null;
        front_shiny?: string | null;
      };
    };
  };
  moves: {
    move: { name: string };
    version_group_details: {
      level_learned_at: number;
      move_learn_method: { name: string };
      version_group: { name: string };
    }[];
  }[];
}

interface RawPokemonFormResponse {
  pokemon: { name: string };
}

interface RawTypeResponse {
  pokemon: { pokemon: { name: string; url: string } }[];
}

interface RawAbilityResponse {
  id: number;
  name: string;
  pokemon: { is_hidden: boolean; pokemon: { name: string; url: string } }[];
  effect_entries: { effect: string; short_effect: string; language: { name: string } }[];
  flavor_text_entries: { flavor_text: string; language: { name: string } }[];
}

interface RawMoveResponse {
  id: number;
  name: string;
  type: { name: string };
  damage_class: { name: 'physical' | 'special' | 'status' };
  power: number | null;
  accuracy: number | null;
  pp: number | null;
  priority: number;
  effect_chance: number | null;
  learned_by_pokemon: { name: string; url: string }[];
  effect_entries: { effect: string; short_effect: string; language: { name: string } }[];
  flavor_text_entries: { flavor_text: string; language: { name: string } }[];
}

interface RawItemAttributeResponse {
  items: { name: string; url: string }[];
}

interface RawItemResponse {
  id: number;
  name: string;
  sprites: { default: string | null };
  effect_entries: { effect: string; short_effect: string; language: { name: string } }[];
  flavor_text_entries: { text: string; language: { name: string } }[];
}

function extractIdFromUrl(url: string): number {
  const parts = url.replace(/\/$/, '').split('/');
  return Number(parts[parts.length - 1]);
}

function collectEvolutionSpeciesIds(link: RawEvolutionChainLink, ids: Set<number>): void {
  ids.add(extractIdFromUrl(link.species.url));
  link.evolves_to.forEach((evolution) => collectEvolutionSpeciesIds(evolution, ids));
}

function findEvolutionLink(link: RawEvolutionChainLink, speciesName: string): RawEvolutionChainLink | null {
  if (link.species.name === speciesName) return link;
  for (const evolution of link.evolves_to) {
    const found = findEvolutionLink(evolution, speciesName);
    if (found) return found;
  }
  return null;
}

async function fetchEvolutionFamilyPokemonIds(pokemonId: number): Promise<Set<number>> {
  const pokemon = await fetchPokeApi<RawPokemonResponse>(`/pokemon/${pokemonId}`);
  const species = await fetchPokeApi<RawPokemonSpeciesResponse>(
    `/pokemon-species/${pokemon.species.name}`
  );
  const evolutionChainId = extractIdFromUrl(species.evolution_chain.url);
  if (!Number.isFinite(evolutionChainId) || evolutionChainId <= 0) {
    throw new Error(`Cadeia evolutiva inválida para ${pokemon.name}.`);
  }
  const cachedFamily = evolutionFamilyCache.get(evolutionChainId);
  if (cachedFamily) return cachedFamily;

  const familyRequest = fetchPokeApi<RawEvolutionChainResponse>(
    `/evolution-chain/${evolutionChainId}`
  ).then((evolutionChain) => {
    const speciesIds = new Set<number>();
    collectEvolutionSpeciesIds(evolutionChain.chain, speciesIds);
    return speciesIds;
  });
  evolutionFamilyCache.set(evolutionChainId, familyRequest);

  try {
    return await familyRequest;
  } catch (error) {
    evolutionFamilyCache.delete(evolutionChainId);
    throw error;
  }
}

export function getOfficialSpriteUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

export function getItemSpriteUrl(itemName: string): string | null {
  if (getLegacyBattleItem(itemName)) return null;
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${getPokeApiItemSlug(itemName)}.png`;
}

export async function fetchAllPokemonIndex(): Promise<PokemonIndexItem[]> {
  const [rawPokemon, rawSpecies] = await Promise.all([
    fetchPokeApi<RawNamedListResponse>('/pokemon?limit=1500'),
    fetchPokeApi<RawNamedListResponse>('/pokemon-species?limit=1500').catch(() => ({ results: [] })),
  ]);

  const pokemonEntries = rawPokemon.results.map((item) => {
    const id = extractIdFromUrl(item.url);
    return {
      id,
      name: item.name,
      spriteUrl: getOfficialSpriteUrl(id),
    };
  });

  const speciesEntries = rawSpecies.results.map((item) => ({
    id: extractIdFromUrl(item.url),
    name: item.name,
  }));

  return organizePokemonCatalog(pokemonEntries, speciesEntries);
}

export async function fetchAllAbilitiesIndex(): Promise<NamedResourceItem[]> {
  const raw = await fetchPokeApi<RawNamedListResponse>('/ability?limit=450');
  return raw.results
    .map((item) => ({
      id: extractIdFromUrl(item.url),
      name: item.name,
    }))
    .filter((item) => item.id < 10000);
}

export async function fetchAllMovesIndex(): Promise<NamedResourceItem[]> {
  const raw = await fetchPokeApi<RawNamedListResponse>('/move?limit=1000');
  return raw.results
    .map((item) => ({
      id: extractIdFromUrl(item.url),
      name: item.name,
    }))
    .filter((item) => item.id < 10000);
}

export async function fetchHoldableItemsIndex(): Promise<NamedResourceItem[]> {
  const [allItems, holdable, holdableActive] = await Promise.all([
    fetchPokeApi<RawNamedListResponse>('/item?limit=2500'),
    fetchPokeApi<RawItemAttributeResponse>('/item-attribute/holdable').catch(() => ({ items: [] })),
    fetchPokeApi<RawItemAttributeResponse>('/item-attribute/holdable-active').catch(() => ({ items: [] })),
  ]);

  const map = new Map<string, NamedResourceItem>();
  for (const item of [...allItems.results, ...holdable.items, ...holdableActive.items]) {
    if (!isCompetitiveItem(item.name)) continue;
    const name = normalizeItemSlug(item.name);
    const id = extractIdFromUrl(item.url);
    if (id < 10000 && !map.has(name)) {
      map.set(name, {
        id,
        name,
      });
    }
  }

  let fallbackId = 9000;
  for (const slug of COMPETITIVE_ITEM_SLUGS) {
    if (!map.has(slug)) {
      map.set(slug, { id: getLegacyBattleItem(slug)?.id ?? fallbackId++, name: slug });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchPokemonIdsByType(typeName: string): Promise<Set<number>> {
  const raw = await fetchPokeApi<RawTypeResponse>(`/type/${typeName.toLowerCase()}`);
  const ids = new Set<number>();
  for (const entry of raw.pokemon) {
    ids.add(extractIdFromUrl(entry.pokemon.url));
  }
  return ids;
}

export async function fetchPokemonIdsByAbility(abilityName: string): Promise<Set<number>> {
  const raw = await fetchPokeApi<RawAbilityResponse>(`/ability/${abilityName.toLowerCase()}`);
  const ids = new Set<number>();
  for (const entry of raw.pokemon) {
    ids.add(extractIdFromUrl(entry.pokemon.url));
  }
  return ids;
}

export async function fetchPokemonIdsByMove(
  moveName: string,
  versionGroup?: string,
  allowedCandidateIds?: Set<number>
): Promise<Set<number>> {
  if (allowedCandidateIds?.size === 0) return new Set();
  const normalizedMove = moveName.trim().toLowerCase().replace(/\s+/g, '-');
  const raw = await fetchPokeApi<RawMoveResponse>(`/move/${normalizedMove}`);

  const candidateIds = Array.from(
    new Set(
      (raw.learned_by_pokemon ?? [])
        .map((entry) => extractIdFromUrl(entry.url))
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  );

  const useDirectCandidates = shouldCheckCandidatesDirectly(
    allowedCandidateIds?.size,
    candidateIds.length
  );

  const batchSize = 32;
  let targetIds: number[];

  if (useDirectCandidates && allowedCandidateIds) {
    targetIds = Array.from(allowedCandidateIds);
  } else {
    const expandedCandidateIds = new Set(candidateIds);
    const visitedFamilyIds = new Set<number>();

    for (let i = 0; i < candidateIds.length; i += batchSize) {
      const batch = candidateIds
        .slice(i, i + batchSize)
        .filter((id) => !visitedFamilyIds.has(id));
      if (batch.length === 0) continue;

      const families = await Promise.all(
        batch.map((id) => fetchEvolutionFamilyPokemonIds(id))
      );
      families.forEach((family) => {
        family.forEach((id) => {
          expandedCandidateIds.add(id);
          visitedFamilyIds.add(id);
        });
      });
    }

    const expandedIds = allowedCandidateIds
      ? Array.from(allowedCandidateIds)
      : Array.from(expandedCandidateIds);

    targetIds = allowedCandidateIds
      ? expandedIds.filter((id) => expandedCandidateIds.has(id) || id >= 10000)
      : expandedIds;
  }

  const validIds = new Set<number>();

  for (let i = 0; i < targetIds.length; i += batchSize) {
    const batch = targetIds.slice(i, i + batchSize);
    const details = await Promise.all(batch.map((id) => fetchPokemonDetail(id)));

    for (const detail of details) {

      if (!versionGroup) {
        if (detail.moves.some((m) => m.moveName === normalizedMove)) {
          validIds.add(detail.id);
        }
        continue;
      }

      let effectiveVersionGroup = normalizeVersionGroup(versionGroup);

      if (versionGroup === NATIONAL_DEX_VERSION_GROUP) {
        effectiveVersionGroup =
          resolveLatestMainlineVersionGroup(detail.moves.map((m) => m.versionGroup)) ??
          versionGroup;
      } else if (versionGroup === CHAMPIONS_VERSION_GROUP) {
        const hasDirect = detail.moves.some((m) => m.versionGroup === CHAMPIONS_VERSION_GROUP);
        if (!hasDirect) {
          effectiveVersionGroup = CHAMPIONS_FALLBACK_VERSION_GROUP;
        }
      }

      const learnsInVersion = detail.moves.some(
        (m) => m.moveName === normalizedMove && normalizeVersionGroup(m.versionGroup) === effectiveVersionGroup
      );
      if (learnsInVersion) {
        validIds.add(detail.id);
      }
    }
  }

  return validIds;
}

export async function fetchAbilityDetail(abilityName: string): Promise<AbilityDetail> {
  const raw = await fetchPokeApi<RawAbilityResponse>(`/ability/${abilityName.toLowerCase()}`);
  const enEffect = raw.effect_entries.find((e) => e.language.name === 'en');
  const enFlavor = raw.flavor_text_entries.find((f) => f.language.name === 'en');
  const description = (
    enEffect?.short_effect ||
    enFlavor?.flavor_text ||
    'Sem descrição disponível na PokéAPI.'
  ).replace(/\s+/g, ' ');

  return {
    id: raw.id,
    name: raw.name,
    description,
  };
}

export async function fetchMoveDetail(moveName: string): Promise<MoveDetail> {
  const raw = await fetchPokeApi<RawMoveResponse>(`/move/${moveName.toLowerCase()}`);
  const enEffect = raw.effect_entries.find((e) => e.language.name === 'en');
  const enFlavor = raw.flavor_text_entries.find((f) => f.language.name === 'en');
  const rawDesc =
    enEffect?.short_effect ||
    enFlavor?.flavor_text ||
    'Sem descrição disponível na PokéAPI.';

  const description = rawDesc
    .replace(/\$effect_chance/g, String(raw.effect_chance ?? ''))
    .replace(/\s+/g, ' ');

  return {
    id: raw.id,
    name: raw.name,
    type: raw.type.name,
    damageClass: raw.damage_class.name,
    power: raw.power,
    accuracy: raw.accuracy,
    pp: raw.pp,
    priority: raw.priority,
    description,
  };
}

export async function fetchItemDetail(itemName: string): Promise<ItemDetail> {
  const name = normalizeItemSlug(itemName);
  const legacy = getLegacyBattleItem(name);
  if (legacy) {
    return { ...legacy, name, spriteUrl: null };
  }
  const raw = await fetchPokeApi<RawItemResponse>(`/item/${getPokeApiItemSlug(name)}`);
  const enEffect = raw.effect_entries.find((e) => e.language.name === 'en');
  const enFlavor = raw.flavor_text_entries.find((f) => f.language.name === 'en');
  const description = (
    enEffect?.short_effect ||
    enFlavor?.text ||
    'Sem descrição disponível na PokéAPI.'
  ).replace(/\s+/g, ' ');

  return {
    id: raw.id,
    name: normalizeItemSlug(raw.name),
    spriteUrl: raw.sprites.default ?? getItemSpriteUrl(raw.name),
    description,
  };
}

export async function fetchPokemonBaseStats(id: number): Promise<BaseStats> {
  const raw = await fetchPokeApi<Pick<RawPokemonResponse, 'stats'>>(`/pokemon/${id}`);
  const getStat = (name: string) => {
    const value = raw.stats.find((stat) => stat.stat.name === name)?.base_stat;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`Atributo ${name} indisponível para o Pokémon ${id}.`);
    }
    return value;
  };
  return {
    hp: getStat('hp'),
    attack: getStat('attack'),
    defense: getStat('defense'),
    specialAttack: getStat('special-attack'),
    specialDefense: getStat('special-defense'),
    speed: getStat('speed'),
  };
}

export async function fetchPokemonDetail(idOrName: number | string): Promise<PokemonDetail> {
  const raw = await fetchPokeApi<RawPokemonResponse>(`/pokemon/${String(idOrName).toLowerCase()}`);

  const moves = raw.moves.flatMap((move) =>
    move.version_group_details.map((detail) => ({
      moveName: move.move.name,
      versionGroup: detail.version_group.name,
      learnMethod: detail.move_learn_method.name,
      levelLearnedAt: detail.level_learned_at,
    }))
  );
  const availableVersionGroups = new Set(moves.map((move) => move.versionGroup));
  const initialSpecies = await fetchPokeApi<RawPokemonSpeciesResponse>(
    `/pokemon-species/${raw.species.name}`
  );
  if (initialSpecies.evolves_from_species?.name) {
    const chainId = extractIdFromUrl(initialSpecies.evolution_chain.url);
    if (!Number.isFinite(chainId) || chainId <= 0) {
      throw new Error(`Cadeia evolutiva inválida para ${raw.name}.`);
    }
    const chain = await fetchPokeApi<RawEvolutionChainResponse>(`/evolution-chain/${chainId}`);
    const queue = [{ pokemon: raw, species: initialSpecies }];
    const visited = new Set([raw.name]);
    while (queue.length > 0) {
      const current = queue.shift()!;
      const parentName = current.species.evolves_from_species?.name;
      if (!parentName) continue;
      const link = findEvolutionLink(chain.chain, current.pokemon.species.name);
      if (!link) throw new Error(`Espécie ausente da cadeia evolutiva: ${current.pokemon.species.name}`);
      const formNames = new Set([current.pokemon.name, ...(current.pokemon.forms ?? []).map((form) => form.name)]);
      const rules = link.evolution_details ?? [];
      const matchingForms = rules.filter(
        (rule) => rule.evolved_pokemon_form && formNames.has(rule.evolved_pokemon_form.name)
      );
      const applicableRules = matchingForms.length > 0
        ? matchingForms
        : rules.filter((rule) => !rule.evolved_pokemon_form);
      const requiredForms = applicableRules.map((rule) => rule.required_pokemon_form?.name ?? null);
      const ancestorNames = await Promise.all(
        (requiredForms.length > 0 ? requiredForms : [null]).map(async (form) =>
          form
            ? (await fetchPokeApi<RawPokemonFormResponse>(`/pokemon-form/${form}`)).pokemon.name
            : parentName
        )
      );
      for (const ancestorName of new Set(ancestorNames)) {
        if (visited.has(ancestorName)) continue;
        visited.add(ancestorName);
        const ancestor = await fetchPokeApi<RawPokemonResponse>(`/pokemon/${ancestorName}`);
        if (ancestor.species.name !== parentName) {
          throw new Error(`Forma ancestral inválida para ${current.pokemon.name}: ${ancestorName}.`);
        }
        moves.push(
          ...ancestor.moves.flatMap((move) =>
            move.version_group_details.map((detail) => ({
              moveName: move.move.name,
              versionGroup: detail.version_group.name,
              learnMethod: detail.move_learn_method.name,
              levelLearnedAt: detail.level_learned_at,
            }))
          ).filter((move) => availableVersionGroups.has(move.versionGroup))
        );
        const species = await fetchPokeApi<RawPokemonSpeciesResponse>(
          `/pokemon-species/${ancestor.species.name}`
        );
        queue.push({ pokemon: ancestor, species });
      }
    }
  }

  const seenMoves = new Set<string>();
  const uniqueMoves = moves.filter((move) => {
    const key = `${move.moveName}:${move.versionGroup}:${move.learnMethod}`;
    if (seenMoves.has(key)) return false;
    seenMoves.add(key);
    return true;
  });

  const statMap: Record<string, number> = {};
  for (const s of raw.stats) {
    statMap[s.stat.name] = s.base_stat;
  }

  return {
    id: raw.id,
    name: raw.name,
    types: raw.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
    abilities: raw.abilities.map((a) => ({
      name: a.ability.name,
      isHidden: a.is_hidden,
      slot: a.slot,
    })),
    baseStats: {
      hp: statMap['hp'] ?? 0,
      attack: statMap['attack'] ?? 0,
      defense: statMap['defense'] ?? 0,
      specialAttack: statMap['special-attack'] ?? 0,
      specialDefense: statMap['special-defense'] ?? 0,
      speed: statMap['speed'] ?? 0,
    },
    spriteUrl: raw.sprites.front_default ?? getOfficialSpriteUrl(raw.id),
    artworkUrl:
      raw.sprites.other?.['official-artwork']?.front_default ??
      raw.sprites.front_default ??
      getOfficialSpriteUrl(raw.id),
    shinyArtworkUrl:
      raw.sprites.other?.['official-artwork']?.front_shiny ??
      raw.sprites.front_shiny ??
      null,
    moves: uniqueMoves,
    genderRate: initialSpecies.gender_rate,
  };
}

export async function fetchPokemonDetailsBatched(
  ids: number[],
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<PokemonDetail[]> {
  const uniqueIds = Array.from(new Set(ids)).filter((id) => Number.isFinite(id) && id > 0);
  const total = uniqueIds.length;
  const results: PokemonDetail[] = [];
  const batchSize = 32;

  for (let i = 0; i < total; i += batchSize) {
    if (signal?.aborted) break;
    const batch = uniqueIds.slice(i, i + batchSize);
    const settled = await Promise.allSettled(batch.map((id) => fetchPokemonDetail(id)));
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        results.push(item.value);
      }
    }
    onProgress?.(Math.min(i + batch.length, total), total);
  }

  return results;
}
