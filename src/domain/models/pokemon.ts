export interface PokemonIndexItem {
  id: number;
  dexNumber?: number;
  name: string;
  spriteUrl: string;
}

export interface NamedResourceItem {
  id: number;
  name: string;
}

export interface PokemonAbilitySlot {
  name: string;
  isHidden: boolean;
  slot: number;
}

export interface PokemonMoveLearnDetail {
  moveName: string;
  versionGroup: string;
  learnMethod: string;
  levelLearnedAt: number;
}

export interface BaseStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export type StatKey = keyof BaseStats;

export interface PokemonDetail {
  id: number;
  name: string;
  types: string[];
  abilities: PokemonAbilitySlot[];
  baseStats: BaseStats;
  spriteUrl: string;
  artworkUrl: string;
  shinyArtworkUrl?: string | null;
  moves: PokemonMoveLearnDetail[];
  genderRate?: number;
}

export interface MoveDetail {
  id: number;
  name: string;
  type: string;
  damageClass: 'physical' | 'special' | 'status';
  power: number | null;
  accuracy: number | null;
  pp: number | null;
  priority: number;
  description: string;
}

export interface AbilityDetail {
  id: number;
  name: string;
  description: string;
}

export interface ItemDetail {
  id: number;
  name: string;
  spriteUrl: string | null;
  description: string;
}
