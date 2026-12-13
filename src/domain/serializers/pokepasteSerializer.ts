import { NATURES } from '../constants/natures';
import {
  NamedResourceItem,
  PokemonDetail,
  PokemonIndexItem,
  StatKey,
} from '../models/pokemon';
import { CompetitiveTeam, StatSpread, TeamMember } from '../models/team';
import { getAvailablePokemonGenders } from '../validators/pokemonGender';
import { getRequiredMegaStoneForSpecies } from '../constants/megaStones';

export interface ExportPokePasteOptions {
  /**
   * Quando true (padrão), inclui apelido, shiny, Nature, EVs e IVs.
   * Quando false, exporta no formato Open Team Sheet (OTS), omitindo dados privados.
   */
  includePrivateStats?: boolean;
}

export interface ParsedPokePasteSet {
  rawHeader: string;
  speciesRaw: string;
  nickname?: string;
  gender?: 'M' | 'F';
  shiny?: boolean;
  heldItemRaw: string | null;
  abilityRaw: string | null;
  level: number | null;
  nature: string | null;
  evs: Partial<StatSpread>;
  ivs: Partial<StatSpread>;
  movesRaw: string[];
  warnings: string[];
}

export interface ParsePokePasteResult {
  sets: ParsedPokePasteSet[];
  warnings: string[];
}

export interface PokePasteLookupCatalog {
  pokemonIndex: PokemonIndexItem[];
  abilitiesIndex: NamedResourceItem[];
  movesIndex: NamedResourceItem[];
  itemsIndex: NamedResourceItem[];
}

export interface ResolvedPokePasteResult {
  members: TeamMember[];
  warnings: string[];
}

const STAT_TOKEN_TO_KEY: Record<string, StatKey> = {
  hp: 'hp',
  atk: 'attack',
  attack: 'attack',
  def: 'defense',
  defense: 'defense',
  spa: 'specialAttack',
  spatk: 'specialAttack',
  specialattack: 'specialAttack',
  spd: 'specialDefense',
  spdef: 'specialDefense',
  specialdefense: 'specialDefense',
  spe: 'speed',
  speed: 'speed',
};

const STAT_KEY_TO_SHOWDOWN: Record<StatKey, string> = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  specialAttack: 'SpA',
  specialDefense: 'SpD',
  speed: 'Spe',
};

const ORDERED_STAT_KEYS: StatKey[] = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];

const SHOWDOWN_SPECIES_ALIASES: Record<string, string> = {
  'ogerpon-wellspring': 'ogerpon-wellspring-mask',
  'ogerpon-hearthflame': 'ogerpon-hearthflame-mask',
  'ogerpon-cornerstone': 'ogerpon-cornerstone-mask',
  urshifu: 'urshifu-single-strike',
  'urshifu-single-strike': 'urshifu-single-strike',
  'urshifu-rapid-strike': 'urshifu-rapid-strike',
  indeedee: 'indeedee-male',
  'indeedee-m': 'indeedee-male',
  'indeedee-f': 'indeedee-female',
  basculegion: 'basculegion-male',
  'basculegion-m': 'basculegion-male',
  'basculegion-f': 'basculegion-female',
  meowstic: 'meowstic-male',
  'meowstic-m': 'meowstic-male',
  'meowstic-f': 'meowstic-female',
  oinkologne: 'oinkologne-male',
  'oinkologne-m': 'oinkologne-male',
  'oinkologne-f': 'oinkologne-female',
  landorus: 'landorus-incarnate',
  thundurus: 'thundurus-incarnate',
  tornadus: 'tornadus-incarnate',
  enamorus: 'enamorus-incarnate',
  giratina: 'giratina-altered',
  shaymin: 'shaymin-land',
  keldeo: 'keldeo-ordinary',
  meloetta: 'meloetta-aria',
  aegislash: 'aegislash-shield',
  mimikyu: 'mimikyu-disguised',
  toxtricity: 'toxtricity-amped',
  palafin: 'palafin-zero',
  dudunsparce: 'dudunsparce-two-segment',
  maushold: 'maushold-family-of-four',
  'maushold-four': 'maushold-family-of-four',
  tatsugiri: 'tatsugiri-curly',
  lycanroc: 'lycanroc-midday',
  wishiwashi: 'wishiwashi-solo',
  eiscue: 'eiscue-ice',
  morpeko: 'morpeko-full-belly',
  zygarde: 'zygarde-50',
  oricorio: 'oricorio-baile',
  deoxys: 'deoxys-normal',
  wormadam: 'wormadam-plant',
  basculin: 'basculin-red-striped',
  darmanitan: 'darmanitan-standard',
  'darmanitan-galar': 'darmanitan-galar-standard',
  'necrozma-dusk-mane': 'necrozma-dusk',
  'necrozma-dawn-wings': 'necrozma-dawn',
  'tauros-paldea-combat': 'tauros-paldea-combat-breed',
  'tauros-paldea-blaze': 'tauros-paldea-blaze-breed',
  'tauros-paldea-aqua': 'tauros-paldea-aqua-breed',
  'bloodmoon-ursaluna': 'ursaluna-bloodmoon',
};

const POKEAPI_TO_SHOWDOWN_SPECIES: Record<string, string> = {
  'ogerpon-wellspring-mask': 'Ogerpon-Wellspring',
  'ogerpon-hearthflame-mask': 'Ogerpon-Hearthflame',
  'ogerpon-cornerstone-mask': 'Ogerpon-Cornerstone',
  'indeedee-female': 'Indeedee-F',
  'indeedee-male': 'Indeedee',
  'basculegion-female': 'Basculegion-F',
  'basculegion-male': 'Basculegion',
  'meowstic-female': 'Meowstic-F',
  'meowstic-male': 'Meowstic',
  'oinkologne-female': 'Oinkologne-F',
  'oinkologne-male': 'Oinkologne',
  'landorus-incarnate': 'Landorus',
  'thundurus-incarnate': 'Thundurus',
  'tornadus-incarnate': 'Tornadus',
  'enamorus-incarnate': 'Enamorus',
  'giratina-altered': 'Giratina',
  'shaymin-land': 'Shaymin',
  'keldeo-ordinary': 'Keldeo',
  'meloetta-aria': 'Meloetta',
  'aegislash-shield': 'Aegislash',
  'mimikyu-disguised': 'Mimikyu',
  'toxtricity-amped': 'Toxtricity',
  'palafin-zero': 'Palafin',
  'dudunsparce-two-segment': 'Dudunsparce',
  'maushold-family-of-four': 'Maushold-Four',
  'tatsugiri-curly': 'Tatsugiri',
  'lycanroc-midday': 'Lycanroc',
  'wishiwashi-solo': 'Wishiwashi',
  'eiscue-ice': 'Eiscue',
  'morpeko-full-belly': 'Morpeko',
  'zygarde-50': 'Zygarde',
  'oricorio-baile': 'Oricorio',
  'deoxys-normal': 'Deoxys',
  'wormadam-plant': 'Wormadam',
  'basculin-red-striped': 'Basculin',
  'darmanitan-standard': 'Darmanitan',
  'darmanitan-galar-standard': 'Darmanitan-Galar',
  'necrozma-dusk': 'Necrozma-Dusk-Mane',
  'necrozma-dawn': 'Necrozma-Dawn-Wings',
  'tauros-paldea-combat-breed': 'Tauros-Paldea-Combat',
  'tauros-paldea-blaze-breed': 'Tauros-Paldea-Blaze',
  'tauros-paldea-aqua-breed': 'Tauros-Paldea-Aqua',
  'chi-yu': 'Chi-Yu',
  'chien-pao': 'Chien-Pao',
  'ting-lu': 'Ting-Lu',
  'wo-chien': 'Wo-Chien',
  'ho-oh': 'Ho-Oh',
  'porygon-z': 'Porygon-Z',
  'jangmo-o': 'Jangmo-o',
  'hakamo-o': 'Hakamo-o',
  'kommo-o': 'Kommo-o',
  'type-null': 'Type: Null',
  'mr-mime': 'Mr. Mime',
  'mr-rime': 'Mr. Rime',
  'mime-jr': 'Mime Jr.',
  'urshifu-single-strike': 'Urshifu',
  'urshifu-rapid-strike': 'Urshifu-Rapid-Strike',
};

function toTitleWords(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatPokeApiSlugToShowdown(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return '';
  if (POKEAPI_TO_SHOWDOWN_SPECIES[normalized]) {
    return POKEAPI_TO_SHOWDOWN_SPECIES[normalized];
  }
  return toTitleWords(normalized);
}

export function normalizeShowdownTokenToSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’.]/g, '')
    .replace(/:/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function toCompactKey(raw: string): string {
  return normalizeShowdownTokenToSlug(raw).replace(/-/g, '');
}

export function exportMemberToPokePaste(
  member: TeamMember,
  options: ExportPokePasteOptions = {}
): string {
  const includePrivateStats = options.includePrivateStats !== false;
  const lines: string[] = [];

  const displaySpecies = formatPokeApiSlugToShowdown(member.speciesName);
  const displayItem = member.heldItem ? formatPokeApiSlugToShowdown(member.heldItem) : null;

  const trimmedNick = member.nickname?.trim() ?? '';
  const hasDistinctNick =
    includePrivateStats &&
    trimmedNick.length > 0 &&
    trimmedNick.toLowerCase() !== displaySpecies.toLowerCase();

  let headerBase = hasDistinctNick ? `${trimmedNick} (${displaySpecies})` : displaySpecies;
  if (member.gender === 'M' || member.gender === 'F') {
    headerBase = `${headerBase} (${member.gender})`;
  }
  lines.push(displayItem ? `${headerBase} @ ${displayItem}` : headerBase);

  if (member.ability) {
    lines.push(`Ability: ${formatPokeApiSlugToShowdown(member.ability)}`);
  }

  if (member.level && member.level !== 100) {
    lines.push(`Level: ${member.level}`);
  }

  if (includePrivateStats) {
    if (member.shiny) {
      lines.push('Shiny: Yes');
    }

    const evParts = ORDERED_STAT_KEYS.filter((key) => (member.evs[key] ?? 0) > 0).map(
      (key) => `${member.evs[key]} ${STAT_KEY_TO_SHOWDOWN[key]}`
    );
    if (evParts.length > 0) {
      lines.push(`EVs: ${evParts.join(' / ')}`);
    }

    if (member.nature) {
      const formattedNature =
        member.nature.charAt(0).toUpperCase() + member.nature.slice(1).toLowerCase();
      lines.push(`${formattedNature} Nature`);
    }

    const ivParts = ORDERED_STAT_KEYS.filter((key) => (member.ivs[key] ?? 31) !== 31).map(
      (key) => `${member.ivs[key]} ${STAT_KEY_TO_SHOWDOWN[key]}`
    );
    if (ivParts.length > 0) {
      lines.push(`IVs: ${ivParts.join(' / ')}`);
    }
  }

  for (const move of member.moves) {
    if (move && move.trim()) {
      lines.push(`- ${formatPokeApiSlugToShowdown(move)}`);
    }
  }

  return lines.join('\n');
}

export function exportTeamToPokePaste(
  team: CompetitiveTeam,
  options: ExportPokePasteOptions = {}
): string {
  return team.members
    .filter((member): member is TeamMember => member !== null)
    .map((member) => exportMemberToPokePaste(member, options))
    .join('\n\n');
}

function parseStatSpreadLine(rawValues: string, maxAllowed: number): Partial<StatSpread> {
  const result: Partial<StatSpread> = {};
  const segments = rawValues.split('/');
  for (const segment of segments) {
    const match = segment.trim().match(/^(\d+)\s+([a-zA-Z.\s]+)$/);
    if (!match) continue;
    const numeric = Number.parseInt(match[1], 10);
    if (!Number.isFinite(numeric)) continue;
    const tokenKey = match[2].toLowerCase().replace(/[^a-z]/g, '');
    const statKey = STAT_TOKEN_TO_KEY[tokenKey];
    if (!statKey) continue;
    result[statKey] = Math.max(0, Math.min(maxAllowed, numeric));
  }
  return result;
}

function parseHeaderLine(rawHeader: string): {
  speciesRaw: string;
  nickname?: string;
  gender?: 'M' | 'F';
  heldItemRaw: string | null;
} {
  const atIndex = rawHeader.indexOf('@');
  const leftSide = atIndex >= 0 ? rawHeader.slice(0, atIndex).trim() : rawHeader.trim();
  const heldItemRaw =
    atIndex >= 0 ? rawHeader.slice(atIndex + 1).trim() || null : null;

  let withoutGender = leftSide;
  let gender: 'M' | 'F' | undefined;
  const genderMatch = withoutGender.match(/\s*\(([MF])\)\s*$/i);
  if (genderMatch) {
    gender = genderMatch[1].toUpperCase() as 'M' | 'F';
    withoutGender = withoutGender.slice(0, genderMatch.index).trim();
  }

  const nickSpeciesMatch = withoutGender.match(/^(.*?)\(([^()]+)\)\s*$/);
  if (nickSpeciesMatch && nickSpeciesMatch[1].trim()) {
    return {
      nickname: nickSpeciesMatch[1].trim(),
      speciesRaw: nickSpeciesMatch[2].trim(),
      gender,
      heldItemRaw,
    };
  }

  return {
    speciesRaw: withoutGender.trim(),
    gender,
    heldItemRaw,
  };
}

export function parsePokePasteText(rawText: string): ParsePokePasteResult {
  const trimmed = rawText.replace(/\r\n?/g, '\n').trim();
  if (!trimmed) {
    return { sets: [], warnings: [] };
  }

  const rawBlocks = trimmed
    .split(/\n\s*\n+/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('==='))
    )
    .filter((lines) => lines.length > 0);

  const warnings: string[] = [];
  if (rawBlocks.length > 6) {
    warnings.push(
      `Foram detectados ${rawBlocks.length} Pokémon; apenas os 6 primeiros foram considerados.`
    );
  }

  const sets: ParsedPokePasteSet[] = [];

  for (const lines of rawBlocks.slice(0, 6)) {
    const rawHeader = lines[0];
    const header = parseHeaderLine(rawHeader);
    if (!header.speciesRaw) continue;

    const setWarnings: string[] = [];
    let abilityRaw: string | null = null;
    let level: number | null = null;
    let nature: string | null = null;
    let shiny = false;
    let evs: Partial<StatSpread> = {};
    let ivs: Partial<StatSpread> = {};
    const movesRaw: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      if (/^Shiny\s*:/i.test(line)) {
        const value = line.replace(/^Shiny\s*:/i, '').trim();
        if (/^(yes|no)$/i.test(value)) {
          shiny = /^yes$/i.test(value);
        } else {
          setWarnings.push(`${header.speciesRaw}: valor shiny "${value}" não reconhecido.`);
        }
        continue;
      }

      if (/^Ability\s*:/i.test(line)) {
        abilityRaw = line.replace(/^Ability\s*:/i, '').trim() || null;
        continue;
      }

      if (/^Level\s*:/i.test(line)) {
        const parsedLvl = Number.parseInt(line.replace(/^Level\s*:/i, '').trim(), 10);
        if (Number.isFinite(parsedLvl)) {
          level = Math.max(1, Math.min(100, parsedLvl));
        }
        continue;
      }

      if (/^EVs\s*:/i.test(line)) {
        evs = {
          ...evs,
          ...parseStatSpreadLine(line.replace(/^EVs\s*:/i, ''), 252),
        };
        continue;
      }

      if (/^IVs\s*:/i.test(line)) {
        ivs = {
          ...ivs,
          ...parseStatSpreadLine(line.replace(/^IVs\s*:/i, ''), 31),
        };
        continue;
      }

      const natureMatch = line.match(/^([a-zA-Z]+)\s+Nature$/i);
      if (natureMatch) {
        const foundNature = NATURES.find(
          (n) => n.name.toLowerCase() === natureMatch[1].toLowerCase()
        );
        if (foundNature) {
          nature = foundNature.name;
        } else {
          setWarnings.push(`Nature "${natureMatch[1]}" não reconhecida; usando Hardy.`);
        }
        continue;
      }

      if (/^[-~]\s*/.test(line)) {
        const moveText = line.replace(/^[-~]\s*/, '').trim();
        if (!moveText) continue;
        if (movesRaw.length >= 4) {
          setWarnings.push(
            `${header.speciesRaw}: mais de 4 golpes listados; "${moveText}" foi ignorado.`
          );
          continue;
        }
        movesRaw.push(moveText);
      }
    }

    sets.push({
      rawHeader,
      speciesRaw: header.speciesRaw,
      nickname: header.nickname,
      gender: header.gender,
      shiny,
      heldItemRaw: header.heldItemRaw,
      abilityRaw,
      level,
      nature,
      evs,
      ivs,
      movesRaw,
      warnings: setWarnings,
    });
  }

  return { sets, warnings };
}

function resolveSpeciesItem(
  speciesRaw: string,
  gender: 'M' | 'F' | undefined,
  pokemonIndex: PokemonIndexItem[]
): PokemonIndexItem | null {
  const baseSlug = normalizeShowdownTokenToSlug(speciesRaw);
  if (!baseSlug) return null;

  const genderedCandidate =
    gender === 'F' ? `${baseSlug}-f` : gender === 'M' ? `${baseSlug}-m` : null;

  const candidateSlugs = [
    ...(genderedCandidate && SHOWDOWN_SPECIES_ALIASES[genderedCandidate]
      ? [SHOWDOWN_SPECIES_ALIASES[genderedCandidate]]
      : []),
    ...(SHOWDOWN_SPECIES_ALIASES[baseSlug] ? [SHOWDOWN_SPECIES_ALIASES[baseSlug]] : []),
    baseSlug,
  ];

  for (const slug of candidateSlugs) {
    const exact = pokemonIndex.find((p) => p.name === slug);
    if (exact) return exact;
  }

  const compactTarget = toCompactKey(speciesRaw);
  const compactMatch = pokemonIndex.find((p) => toCompactKey(p.name) === compactTarget);
  if (compactMatch) return compactMatch;

  const prefixMatch = pokemonIndex.find((p) => p.name.startsWith(`${baseSlug}-`));
  return prefixMatch ?? null;
}

function resolveNamedSlug(
  rawValue: string | null,
  index: NamedResourceItem[]
): string | null {
  if (!rawValue) return null;
  const slug = normalizeShowdownTokenToSlug(rawValue);
  if (!slug) return null;

  const exact = index.find((item) => item.name === slug);
  if (exact) return exact.name;

  const compact = toCompactKey(rawValue);
  const compactMatch = index.find((item) => toCompactKey(item.name) === compact);
  return compactMatch ? compactMatch.name : null;
}

export async function resolvePokePasteToTeamMembers(params: {
  parsed: ParsePokePasteResult;
  catalog: PokePasteLookupCatalog;
  fetchPokemonDetailFn: (idOrName: number | string) => Promise<PokemonDetail>;
  generation?: number;
}): Promise<ResolvedPokePasteResult> {
  const { parsed, catalog, fetchPokemonDetailFn, generation = 9 } = params;
  const maxIv = generation <= 2 ? 15 : 31;

  const warnings: string[] = [...parsed.warnings];
  const members: TeamMember[] = [];

  for (const set of parsed.sets) {
    warnings.push(...set.warnings);

    const speciesItem = resolveSpeciesItem(
      set.speciesRaw,
      set.gender,
      catalog.pokemonIndex
    );

    if (!speciesItem) {
      warnings.push(`Pokémon "${set.speciesRaw}" não encontrado na Pokédex.`);
      continue;
    }

    let detail: PokemonDetail | null = null;
    try {
      detail = await fetchPokemonDetailFn(speciesItem.id);
    } catch {
      warnings.push(
        `Não foi possível carregar detalhes de ${formatPokeApiSlugToShowdown(speciesItem.name)}.`
      );
    }

    let heldItem: string | null = null;
    if (set.heldItemRaw) {
      const resolvedItem = resolveNamedSlug(set.heldItemRaw, catalog.itemsIndex);
      if (resolvedItem) {
        heldItem = resolvedItem;
      } else {
        heldItem = normalizeShowdownTokenToSlug(set.heldItemRaw) || null;
        warnings.push(
          `${formatPokeApiSlugToShowdown(speciesItem.name)}: item "${set.heldItemRaw}" não reconhecido no catálogo.`
        );
      }
    }

    const requiredMegaStone = getRequiredMegaStoneForSpecies(speciesItem.name);
    if (requiredMegaStone) {
      if (heldItem && heldItem !== requiredMegaStone) {
        warnings.push(
          `${formatPokeApiSlugToShowdown(speciesItem.name)}: item ajustado automaticamente para ${formatPokeApiSlugToShowdown(requiredMegaStone)}.`
        );
      }
      heldItem = requiredMegaStone;
    }

    let ability = '';
    let isHiddenAbility = false;
    const defaultAbilitySlot =
      detail?.abilities.find((a) => !a.isHidden) ?? detail?.abilities[0];

    if (set.abilityRaw) {
      const abilitySlug = normalizeShowdownTokenToSlug(set.abilityRaw);
      const abilityCompact = toCompactKey(set.abilityRaw);
      const matchedDetailSlot = detail?.abilities.find(
        (a) => a.name === abilitySlug || toCompactKey(a.name) === abilityCompact
      );

      if (matchedDetailSlot) {
        ability = matchedDetailSlot.name;
        isHiddenAbility = matchedDetailSlot.isHidden;
      } else {
        const resolvedCatalogAbility = resolveNamedSlug(
          set.abilityRaw,
          catalog.abilitiesIndex
        );
        if (resolvedCatalogAbility) {
          ability = resolvedCatalogAbility;
        } else {
          ability = defaultAbilitySlot?.name ?? abilitySlug;
          isHiddenAbility = Boolean(defaultAbilitySlot?.isHidden);
          warnings.push(
            `${formatPokeApiSlugToShowdown(speciesItem.name)}: habilidade "${set.abilityRaw}" não reconhecida.`
          );
        }
      }
    } else if (defaultAbilitySlot) {
      ability = defaultAbilitySlot.name;
      isHiddenAbility = defaultAbilitySlot.isHidden;
    }

    const moves: (string | null)[] = [null, null, null, null];
    set.movesRaw.slice(0, 4).forEach((rawMove, idx) => {
      const resolvedMove = resolveNamedSlug(rawMove, catalog.movesIndex);
      if (resolvedMove) {
        moves[idx] = resolvedMove;
      } else {
        warnings.push(
          `${formatPokeApiSlugToShowdown(speciesItem.name)}: golpe "${rawMove}" não reconhecido.`
        );
      }
    });

    const evs: StatSpread = {
      hp: set.evs.hp ?? 0,
      attack: set.evs.attack ?? 0,
      defense: set.evs.defense ?? 0,
      specialAttack: set.evs.specialAttack ?? 0,
      specialDefense: set.evs.specialDefense ?? 0,
      speed: set.evs.speed ?? 0,
    };

    const ivs: StatSpread = {
      hp: set.ivs.hp ?? maxIv,
      attack: set.ivs.attack ?? maxIv,
      defense: set.ivs.defense ?? maxIv,
      specialAttack: set.ivs.specialAttack ?? maxIv,
      specialDefense: set.ivs.specialDefense ?? maxIv,
      speed: set.ivs.speed ?? maxIv,
    };

    const availableGenders = detail ? getAvailablePokemonGenders(detail) : [];
    const gender = set.gender && availableGenders.length > 0 && !availableGenders.includes(set.gender)
      ? undefined
      : set.gender;
    if (set.gender && !gender) {
      warnings.push(`${formatPokeApiSlugToShowdown(speciesItem.name)}: gênero incompatível com a espécie ou forma.`);
    }

    members.push({
      slot: members.length + 1,
      pokemonId: speciesItem.id,
      speciesName: speciesItem.name,
      ...(set.nickname ? { nickname: set.nickname } : {}),
      level: set.level ?? 50,
      heldItem,
      ability,
      isHiddenAbility,
      nature: set.nature ?? 'Hardy',
      ...(gender ? { gender } : {}),
      ...(set.shiny ? { shiny: true } : {}),
      evs,
      ivs,
      moves,
    });
  }

  return { members, warnings };
}
