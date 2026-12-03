import { describe, expect, it } from 'vitest';
import { MoveDetail, PokemonDetail } from '../models/pokemon';
import { Regulation } from '../models/regulation';
import { TeamMember } from '../models/team';
import {
  analyzeTeamCoverageAndSynergy,
  getMemberDefensiveMultiplier,
  getTypeEffectivenessMultiplier,
} from './teamSynergyAnalyzer';

const MOCK_POKEMON: Record<number, PokemonDetail> = {
  279: {
    id: 279,
    name: 'pelipper',
    types: ['water', 'flying'],
    abilities: [{ name: 'drizzle', isHidden: false, slot: 1 }],
    baseStats: { hp: 60, attack: 50, defense: 100, specialAttack: 95, specialDefense: 70, speed: 65 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  892: {
    id: 892,
    name: 'urshifu-rapid-strike',
    types: ['fighting', 'water'],
    abilities: [{ name: 'unseen-fist', isHidden: false, slot: 1 }],
    baseStats: { hp: 100, attack: 130, defense: 100, specialAttack: 63, specialDefense: 60, speed: 97 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  1018: {
    id: 1018,
    name: 'archaludon',
    types: ['steel', 'dragon'],
    abilities: [{ name: 'stalwart', isHidden: false, slot: 3 }],
    baseStats: { hp: 90, attack: 105, defense: 130, specialAttack: 125, specialDefense: 65, speed: 85 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  591: {
    id: 591,
    name: 'amoonguss',
    types: ['grass', 'poison'],
    abilities: [{ name: 'regenerator', isHidden: true, slot: 3 }],
    baseStats: { hp: 114, attack: 85, defense: 70, specialAttack: 85, specialDefense: 80, speed: 30 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  727: {
    id: 727,
    name: 'incineroar',
    types: ['fire', 'dark'],
    abilities: [{ name: 'intimidate', isHidden: true, slot: 3 }],
    baseStats: { hp: 95, attack: 115, defense: 90, specialAttack: 80, specialDefense: 90, speed: 60 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  485: {
    id: 485,
    name: 'heatran',
    types: ['fire', 'steel'],
    abilities: [{ name: 'flash-fire', isHidden: false, slot: 1 }],
    baseStats: { hp: 91, attack: 90, defense: 106, specialAttack: 130, specialDefense: 106, speed: 77 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
};

const MOCK_MOVES: Record<string, MoveDetail> = {
  hurricane: {
    id: 542,
    name: 'hurricane',
    type: 'flying',
    damageClass: 'special',
    power: 110,
    accuracy: 70,
    pp: 10,
    priority: 0,
    description: '',
  },
  tailwind: {
    id: 366,
    name: 'tailwind',
    type: 'flying',
    damageClass: 'status',
    power: null,
    accuracy: null,
    pp: 15,
    priority: 0,
    description: '',
  },
  protect: {
    id: 182,
    name: 'protect',
    type: 'normal',
    damageClass: 'status',
    power: null,
    accuracy: null,
    pp: 10,
    priority: 4,
    description: '',
  },
  'surging-strikes': {
    id: 818,
    name: 'surging-strikes',
    type: 'water',
    damageClass: 'physical',
    power: 25,
    accuracy: 100,
    pp: 5,
    priority: 0,
    description: '',
  },
  'close-combat': {
    id: 370,
    name: 'close-combat',
    type: 'fighting',
    damageClass: 'physical',
    power: 120,
    accuracy: 100,
    pp: 5,
    priority: 0,
    description: '',
  },
  'electro-shot': {
    id: 905,
    name: 'electro-shot',
    type: 'electric',
    damageClass: 'special',
    power: 130,
    accuracy: 100,
    pp: 10,
    priority: 0,
    description: '',
  },
  'draco-meteor': {
    id: 434,
    name: 'draco-meteor',
    type: 'dragon',
    damageClass: 'special',
    power: 130,
    accuracy: 90,
    pp: 5,
    priority: 0,
    description: '',
  },
  'rage-powder': {
    id: 476,
    name: 'rage-powder',
    type: 'bug',
    damageClass: 'status',
    power: null,
    accuracy: null,
    pp: 20,
    priority: 2,
    description: '',
  },
  'fake-out': {
    id: 252,
    name: 'fake-out',
    type: 'normal',
    damageClass: 'physical',
    power: 40,
    accuracy: 100,
    pp: 10,
    priority: 3,
    description: '',
  },
  'flare-blitz': {
    id: 394,
    name: 'flare-blitz',
    type: 'fire',
    damageClass: 'physical',
    power: 120,
    accuracy: 100,
    pp: 15,
    priority: 0,
    description: '',
  },
};

function makeMember(
  slot: number,
  pokemonId: number,
  speciesName: string,
  ability: string,
  moves: (string | null)[],
  heldItem: string | null = null
): TeamMember {
  return {
    slot,
    pokemonId,
    speciesName,
    level: 50,
    heldItem,
    ability,
    isHiddenAbility: false,
    nature: 'Serious',
    evs: { hp: 0, attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
    ivs: { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
    moves,
  };
}

describe('teamSynergyAnalyzer', () => {
  it('computes dual-type and defensive ability multipliers accurately', () => {
    expect(getTypeEffectivenessMultiplier('electric', ['water', 'flying'])).toBe(4);
    expect(getTypeEffectivenessMultiplier('ground', ['water', 'flying'])).toBe(0);
    expect(getMemberDefensiveMultiplier('fire', ['fire', 'steel'], 'flash-fire')).toBe(0);
    expect(getMemberDefensiveMultiplier('ground', ['steel', 'psychic'], 'levitate')).toBe(0);
    expect(getMemberDefensiveMultiplier('ice', ['grass', 'ground'], 'thick-fat')).toBe(2);
  });

  it('detects weather cores, speed control, Fake Out + Intimidate, and FWG cores', () => {
    const members: (TeamMember | null)[] = [
      makeMember(1, 279, 'pelipper', 'drizzle', ['hurricane', 'tailwind', 'protect', null], 'focus-sash'),
      makeMember(2, 892, 'urshifu-rapid-strike', 'unseen-fist', ['surging-strikes', 'close-combat', 'protect', null], 'mystic-water'),
      makeMember(3, 1018, 'archaludon', 'stalwart', ['electro-shot', 'draco-meteor', 'protect', null], 'assault-vest'),
      makeMember(4, 591, 'amoonguss', 'regenerator', ['rage-powder', 'protect', null, null], 'rocky-helmet'),
      makeMember(5, 727, 'incineroar', 'intimidate', ['fake-out', 'flare-blitz', null, null], 'safety-goggles'),
      null,
    ];

    const report = analyzeTeamCoverageAndSynergy({
      members,
      pokemonDetailsById: MOCK_POKEMON,
      moveDetailsByName: MOCK_MOVES,
    });

    const synergyIds = report.synergies.map((s) => s.id);
    expect(synergyIds).toContain('synergy-rain');
    expect(synergyIds).toContain('synergy-tailwind');
    expect(synergyIds).toContain('synergy-fakeout-intimidate');
    expect(synergyIds).toContain('synergy-fwg');

    // Offensive coverage should hit Water, Flying, Grass, Bug, Fighting, Rock, Ice, Normal, Dark, Steel, Dragon, Fire
    const waterRow = report.offensiveCoverage.find((r) => r.defendingType === 'water');
    expect(waterRow?.hasSuperEffective).toBe(true);
    expect(waterRow?.superEffectiveSources[0]?.moveName).toBe('electro-shot');

    // Fairy is not hit super-effectively by flying, water, fighting, electric, dragon, normal, fire
    expect(report.uncoveredOffensiveTypes).toContain('fairy');
  });

  it('flags collective weaknesses, item clause duplicates, and missing speed control/protect', () => {
    const regulation: Regulation = {
      id: 'reg-test',
      name: 'VGC Test',
      description: 'Regulação de teste em duplas.',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'allow_all_except_banned',
      allowedPokemonIds: [],
      bannedPokemonIds: [],
      updatedAt: '2026-12-03T00:00:00.000Z',
    };

    const members: (TeamMember | null)[] = [
      makeMember(1, 279, 'pelipper', 'drizzle', ['hurricane', null, null, null], 'leftovers'),
      makeMember(2, 892, 'urshifu-rapid-strike', 'unseen-fist', ['surging-strikes', null, null, null], 'leftovers'),
      makeMember(3, 591, 'amoonguss', 'regenerator', [null, null, null, null], null),
      null,
      null,
      null,
    ];

    const report = analyzeTeamCoverageAndSynergy({
      members,
      pokemonDetailsById: MOCK_POKEMON,
      moveDetailsByName: MOCK_MOVES,
      regulation,
    });

    const warningIds = report.warnings.map((w) => w.id);
    // Flying hits Pelipper (1x), Urshifu (2x), Amoonguss (2x) -> 2 weak, 0 resist
    expect(warningIds).toContain('risk-weak-flying');
    expect(warningIds).toContain('redundancy-item-leftovers');
    expect(warningIds).toContain('risk-no-speed-control');
    expect(warningIds).toContain('risk-no-protect-doubles');
  });
});
