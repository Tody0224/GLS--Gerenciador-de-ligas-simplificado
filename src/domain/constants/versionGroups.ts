export interface GameVersionOption {
  generation: number;
  versionGroup: string;
  label: string;
}

export const NATIONAL_DEX_VERSION_GROUP = 'national-dex-latest';
export const CHAMPIONS_VERSION_GROUP = 'champions';
export const CHAMPIONS_FALLBACK_VERSION_GROUP = 'scarlet-violet';

// Ordem cronológica dos jogos principais (do mais recente para o mais antigo)
export const MAINLINE_VERSION_PRIORITY: string[] = [
  'scarlet-violet',
  'sword-shield',
  'brilliant-diamond-and-shining-pearl',
  'legends-arceus',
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
    label: 'National Dex — Moveset Mais Recente (Gen 9)',
  },
  { generation: 9, versionGroup: 'champions', label: 'Gen 9 — Pokémon Champions' },
  { generation: 9, versionGroup: 'scarlet-violet', label: 'Gen 9 — Pokémon Scarlet & Violet' },
  { generation: 8, versionGroup: 'sword-shield', label: 'Gen 8 — Pokémon Sword & Shield' },
  {
    generation: 8,
    versionGroup: 'brilliant-diamond-and-shining-pearl',
    label: 'Gen 8 — Brilliant Diamond & Shining Pearl',
  },
  { generation: 7, versionGroup: 'ultra-sun-ultra-moon', label: 'Gen 7 — Ultra Sun & Ultra Moon' },
  { generation: 7, versionGroup: 'sun-moon', label: 'Gen 7 — Sun & Moon' },
  {
    generation: 6,
    versionGroup: 'omega-ruby-alpha-sapphire',
    label: 'Gen 6 — Omega Ruby & Alpha Sapphire',
  },
  { generation: 6, versionGroup: 'x-y', label: 'Gen 6 — X & Y' },
  { generation: 5, versionGroup: 'black-2-white-2', label: 'Gen 5 — Black 2 & White 2' },
  { generation: 4, versionGroup: 'heartgold-soulsilver', label: 'Gen 4 — HeartGold & SoulSilver' },
  { generation: 3, versionGroup: 'emerald', label: 'Gen 3 — Emerald' },
];

export function getVersionLabel(versionGroup: string): string {
  return GAME_VERSION_OPTIONS.find((v) => v.versionGroup === versionGroup)?.label ?? versionGroup;
}

/**
 * Resolve o versionGroup mais recente em que um Pokémon possui golpes cadastrados,
 * seguindo a prioridade cronológica dos jogos principais.
 */
export function resolveLatestMainlineVersionGroup(
  availableVersionGroups: Iterable<string>
): string | null {
  const availableSet = new Set(availableVersionGroups);
  for (const vg of MAINLINE_VERSION_PRIORITY) {
    if (availableSet.has(vg)) {
      return vg;
    }
  }
  const firstFallback = availableSet.values().next();
  return firstFallback.done ? null : firstFallback.value;
}
