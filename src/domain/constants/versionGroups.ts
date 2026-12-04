export interface GameVersionOption {
  generation: number;
  versionGroup: string;
  label: string;
}

export const NATIONAL_DEX_VERSION_GROUP = 'national-dex-latest';
export const CHAMPIONS_VERSION_GROUP = 'champions';
export const CHAMPIONS_FALLBACK_VERSION_GROUP = 'scarlet-violet';

// Ordem dos jogos de referência da Pokédex Nacional (do mais recente para o mais antigo)
export const MAINLINE_VERSION_PRIORITY: string[] = [
  'scarlet-violet',
  'legends-arceus',
  'brilliant-diamond-shining-pearl',
  'sword-shield',
  'ultra-sun-ultra-moon',
  'sun-moon',
  'omega-ruby-alpha-sapphire',
  'x-y',
  'black-2-white-2',
  'black-white',
  'heartgold-soulsilver',
  'platinum',
  'diamond-pearl',
  'emerald',
  'firered-leafgreen',
  'ruby-sapphire',
  'crystal',
  'gold-silver',
  'yellow',
  'red-blue',
];

export const GAME_VERSION_OPTIONS: GameVersionOption[] = [
  {
    generation: 9,
    versionGroup: NATIONAL_DEX_VERSION_GROUP,
    label: 'Pokédex Nacional — lista de golpes mais recente (Geração 9)',
  },
  { generation: 9, versionGroup: 'legends-za', label: 'Geração 9 — Pokémon Legends: Z-A' },
  { generation: 9, versionGroup: 'champions', label: 'Geração 9 — Pokémon Champions' },
  { generation: 9, versionGroup: 'scarlet-violet', label: 'Geração 9 — Pokémon Scarlet & Violet' },
  { generation: 8, versionGroup: 'sword-shield', label: 'Geração 8 — Pokémon Sword & Shield' },
  {
    generation: 8,
    versionGroup: 'brilliant-diamond-shining-pearl',
    label: 'Geração 8 — Brilliant Diamond & Shining Pearl',
  },
  { generation: 7, versionGroup: 'ultra-sun-ultra-moon', label: 'Geração 7 — Ultra Sun & Ultra Moon' },
  { generation: 7, versionGroup: 'sun-moon', label: 'Geração 7 — Sun & Moon' },
  {
    generation: 6,
    versionGroup: 'omega-ruby-alpha-sapphire',
    label: 'Geração 6 — Omega Ruby & Alpha Sapphire',
  },
  { generation: 6, versionGroup: 'x-y', label: 'Geração 6 — X & Y' },
  { generation: 5, versionGroup: 'black-2-white-2', label: 'Geração 5 — Black 2 & White 2' },
  { generation: 4, versionGroup: 'heartgold-soulsilver', label: 'Geração 4 — HeartGold & SoulSilver' },
  { generation: 3, versionGroup: 'emerald', label: 'Geração 3 — Emerald' },
];

export function getVersionLabel(versionGroup: string): string {
  return GAME_VERSION_OPTIONS.find((v) => v.versionGroup === normalizeVersionGroup(versionGroup))?.label ?? versionGroup;
}

export function normalizeVersionGroup(versionGroup: string): string {
  return versionGroup === 'brilliant-diamond-and-shining-pearl'
    ? 'brilliant-diamond-shining-pearl'
    : versionGroup;
}

/**
 * Resolve o versionGroup mais recente em que um Pokémon possui golpes cadastrados,
 * seguindo a prioridade cronológica dos jogos principais.
 */
export function resolveLatestMainlineVersionGroup(
  availableVersionGroups: Iterable<string>
): string | null {
  const availableSet = new Set(Array.from(availableVersionGroups, normalizeVersionGroup));
  for (const vg of MAINLINE_VERSION_PRIORITY) {
    if (availableSet.has(vg)) {
      return vg;
    }
  }
  return null;
}
