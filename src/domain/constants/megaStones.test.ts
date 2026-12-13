import { describe, expect, it } from 'vitest';
import { COMPETITIVE_ITEM_SLUGS } from './competitiveItems';
import {
  enforceMegaStoneOnMember,
  getRequiredMegaStoneForSpecies,
  isMegaStoneLockedSpecies,
  MEGA_FORM_STONE_BY_SPECIES,
} from './megaStones';
import { TeamMember } from '../models/team';

function makeMember(speciesName: string, heldItem: string | null = null): TeamMember {
  return {
    slot: 1,
    pokemonId: 10034,
    speciesName,
    level: 50,
    heldItem,
    ability: 'tough-claws',
    isHiddenAbility: false,
    nature: 'Adamant',
    evs: { hp: 0, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
    ivs: { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
    moves: ['flare-blitz', 'dragon-claw', null, null],
  };
}

describe('megaStones', () => {
  it('mapeia todas as 96 formas Mega com pedras registradas no catálogo competitivo', () => {
    const entries = Object.entries(MEGA_FORM_STONE_BY_SPECIES);
    expect(entries).toHaveLength(96);

    for (const [species, stone] of entries) {
      expect(COMPETITIVE_ITEM_SLUGS.has(stone), `${species} -> ${stone}`).toBe(true);
      expect(getRequiredMegaStoneForSpecies(species)).toBe(stone);
      expect(isMegaStoneLockedSpecies(species)).toBe(true);
    }
  });

  it('mantém rayquaza-mega e formas comuns destravadas', () => {
    expect(getRequiredMegaStoneForSpecies('rayquaza-mega')).toBeNull();
    expect(isMegaStoneLockedSpecies('rayquaza-mega')).toBe(false);
    expect(getRequiredMegaStoneForSpecies('charizard')).toBeNull();
    expect(isMegaStoneLockedSpecies('garchomp')).toBe(false);
  });

  it('cobre formas clássicas e de Legends Z-A com maiúsculas/espaços', () => {
    expect(getRequiredMegaStoneForSpecies('Charizard Mega X')).toBe('charizardite-x');
    expect(getRequiredMegaStoneForSpecies('dragonite-mega')).toBe('dragoninite');
    expect(getRequiredMegaStoneForSpecies('lucario-mega-z')).toBe('lucarionite-z');
    expect(getRequiredMegaStoneForSpecies('meowstic-female-mega')).toBe('meowsticite');
    expect(getRequiredMegaStoneForSpecies('tatsugiri-droopy-mega')).toBe('tatsugirinite');
  });

  it('força e preserva a Mega Stone correta ao atualizar ou preencher o membro', () => {
    const megaMember = makeMember('charizard-mega-x', 'leftovers');
    const enforced = enforceMegaStoneOnMember(megaMember);
    expect(enforced.heldItem).toBe('charizardite-x');

    const alreadyValid = enforceMegaStoneOnMember(enforced);
    expect(alreadyValid).toBe(enforced);

    const rayquaza = makeMember('rayquaza-mega', 'life-orb');
    expect(enforceMegaStoneOnMember(rayquaza).heldItem).toBe('life-orb');
  });
});
