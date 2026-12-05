import { BaseStats } from './pokemon';

export type StatSpread = BaseStats;
export type PokemonGender = 'M' | 'F' | 'N';

export interface TeamMember {
  slot: number;
  pokemonId: number;
  speciesName: string;
  nickname?: string;
  level: number;
  heldItem: string | null;
  ability: string;
  isHiddenAbility: boolean;
  nature: string;
  gender?: PokemonGender;
  shiny?: boolean;
  evs: StatSpread;
  ivs: StatSpread;
  moves: (string | null)[];
}

export interface CompetitiveTeam {
  id: string;
  ownerUserId?: string;
  name: string;
  regulationId: string;
  members: (TeamMember | null)[];
  updatedAt: string;
}
