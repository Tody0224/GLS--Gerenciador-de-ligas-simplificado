import { describe, expect, it } from 'vitest';
import { PokemonDetail } from '../models/pokemon';
import { CompetitiveTeam } from '../models/team';
import {
  exportMemberToPokePaste,
  exportTeamToPokePaste,
  parsePokePasteText,
  resolvePokePasteToTeamMembers,
} from './pokepasteSerializer';

const MOCK_CATALOG = {
  pokemonIndex: [
    { id: 987, name: 'flutter-mane', spriteUrl: '' },
    { id: 1004, name: 'chi-yu', spriteUrl: '' },
    { id: 1017, name: 'ogerpon-wellspring-mask', spriteUrl: '' },
    { id: 892, name: 'urshifu-rapid-strike', spriteUrl: '' },
    { id: 876, name: 'indeedee-female', spriteUrl: '' },
  ],
  abilitiesIndex: [
    { id: 287, name: 'protosynthesis' },
    { id: 293, name: 'beads-of-ruin' },
    { id: 11, name: 'water-absorb' },
    { id: 260, name: 'unseen-fist' },
    { id: 227, name: 'psychic-surge' },
  ],
  movesIndex: [
    { id: 585, name: 'moonblast' },
    { id: 247, name: 'shadow-ball' },
    { id: 605, name: 'dazzling-gleam' },
    { id: 182, name: 'protect' },
    { id: 257, name: 'heat-wave' },
    { id: 399, name: 'dark-pulse' },
    { id: 315, name: 'overheat' },
    { id: 555, name: 'snarl' },
    { id: 904, name: 'ivy-cudgel' },
    { id: 532, name: 'horn-leech' },
    { id: 266, name: 'follow-me' },
    { id: 596, name: 'spiky-shield' },
    { id: 369, name: 'u-turn' },
  ],
  itemsIndex: [
    { id: 1696, name: 'booster-energy' },
    { id: 297, name: 'choice-specs' },
    { id: 2107, name: 'wellspring-mask' },
    { id: 221, name: 'kings-rock' },
    { id: 1705, name: 'psychic-seed' },
  ],
};

const MOCK_DETAILS: Record<number, PokemonDetail> = {
  987: {
    id: 987,
    name: 'flutter-mane',
    types: ['ghost', 'fairy'],
    abilities: [{ name: 'protosynthesis', isHidden: false, slot: 1 }],
    baseStats: { hp: 55, attack: 55, defense: 55, specialAttack: 135, specialDefense: 135, speed: 135 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  1004: {
    id: 1004,
    name: 'chi-yu',
    types: ['dark', 'fire'],
    abilities: [{ name: 'beads-of-ruin', isHidden: false, slot: 1 }],
    baseStats: { hp: 55, attack: 80, defense: 80, specialAttack: 135, specialDefense: 120, speed: 100 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
  1017: {
    id: 1017,
    name: 'ogerpon-wellspring-mask',
    types: ['grass', 'water'],
    abilities: [{ name: 'water-absorb', isHidden: false, slot: 1 }],
    baseStats: { hp: 80, attack: 120, defense: 84, specialAttack: 60, specialDefense: 96, speed: 110 },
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
  876: {
    id: 876,
    name: 'indeedee-female',
    types: ['psychic', 'normal'],
    abilities: [
      { name: 'own-tempo', isHidden: false, slot: 1 },
      { name: 'psychic-surge', isHidden: true, slot: 3 },
    ],
    baseStats: { hp: 70, attack: 55, defense: 65, specialAttack: 95, specialDefense: 105, speed: 85 },
    spriteUrl: '',
    artworkUrl: '',
    moves: [],
  },
};

describe('PokéPaste Serializer', () => {
  it('exports a team to standard Showdown PokéPaste format and supports OTS mode', () => {
    const team: CompetitiveTeam = {
      id: 'team-1',
      name: 'Reg M-D Test',
      regulationId: 'reg-1',
      updatedAt: '2026-12-01T00:00:00.000Z',
      members: [
        {
          slot: 1,
          pokemonId: 987,
          speciesName: 'flutter-mane',
          nickname: 'Banshee',
          level: 50,
          heldItem: 'booster-energy',
          ability: 'protosynthesis',
          isHiddenAbility: false,
          shiny: true,
          nature: 'Timid',
          evs: { hp: 4, attack: 0, defense: 0, specialAttack: 252, specialDefense: 0, speed: 252 },
          ivs: { hp: 31, attack: 0, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
          moves: ['moonblast', 'shadow-ball', 'dazzling-gleam', 'protect'],
        },
        {
          slot: 2,
          pokemonId: 1004,
          speciesName: 'chi-yu',
          level: 50,
          heldItem: 'choice-specs',
          ability: 'beads-of-ruin',
          isHiddenAbility: false,
          nature: 'Modest',
          evs: { hp: 0, attack: 0, defense: 0, specialAttack: 252, specialDefense: 4, speed: 252 },
          ivs: { hp: 31, attack: 0, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
          moves: ['heat-wave', 'dark-pulse', 'overheat', 'snarl'],
        },
        null,
        null,
        null,
        null,
      ],
    };

    const fullPaste = exportTeamToPokePaste(team);
    expect(fullPaste).toContain('Banshee (Flutter Mane) @ Booster Energy');
    expect(fullPaste).toContain('Ability: Protosynthesis');
    expect(fullPaste).toContain('Level: 50');
    expect(fullPaste).toContain('Shiny: Yes');
    expect(fullPaste).toContain('EVs: 4 HP / 252 SpA / 252 Spe');
    expect(fullPaste).toContain('Timid Nature');
    expect(fullPaste).toContain('IVs: 0 Atk');
    expect(fullPaste).toContain('- Moonblast');
    expect(fullPaste).toContain('Chi-Yu @ Choice Specs');

    const otsPaste = exportTeamToPokePaste(team, { includePrivateStats: false });
    expect(otsPaste).toContain('Flutter Mane @ Booster Energy');
    expect(otsPaste).not.toContain('Banshee');
    expect(otsPaste).not.toContain('Shiny:');
    expect(otsPaste).not.toContain('EVs:');
    expect(otsPaste).not.toContain('Timid Nature');
    expect(otsPaste).not.toContain('IVs:');
    expect(otsPaste).toContain('Ability: Protosynthesis');
    expect(otsPaste).toContain('- Moonblast');
  });

  it('parses and resolves Showdown paste text including form aliases, punctuation, and hidden abilities', async () => {
    const rawPaste = `
Ogerpon-Wellspring @ Wellspring Mask
Ability: Water Absorb
Level: 50
Shiny: Yes
Tera Type: Water
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Ivy Cudgel
- Horn Leech
- Follow Me
- Spiky Shield

Indeedee (F) @ Psychic Seed
Ability: Psychic Surge
Level: 50
EVs: 252 HP / 252 Def / 4 SpD
Bold Nature
IVs: 0 Atk / 0 Spe
- Follow Me
- Protect

Urshifu-Rapid-Strike @ King's Rock
Ability: Unseen Fist
EVs: 252 Atk / 4 SpD / 252 Spe
Adamant Nature
- U-turn
`;

    const parsed = parsePokePasteText(rawPaste);
    expect(parsed.sets).toHaveLength(3);
    expect(parsed.warnings).toHaveLength(0);

    const resolved = await resolvePokePasteToTeamMembers({
      parsed,
      catalog: MOCK_CATALOG,
      fetchPokemonDetailFn: async (id) => MOCK_DETAILS[Number(id)],
      generation: 9,
    });

    expect(resolved.warnings).toHaveLength(0);
    expect(resolved.members).toHaveLength(3);

    expect(resolved.members[0]).toMatchObject({
      slot: 1,
      pokemonId: 1017,
      speciesName: 'ogerpon-wellspring-mask',
      heldItem: 'wellspring-mask',
      ability: 'water-absorb',
      isHiddenAbility: false,
      shiny: true,
      nature: 'Jolly',
      evs: { hp: 4, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
      moves: ['ivy-cudgel', 'horn-leech', 'follow-me', 'spiky-shield'],
    });

    expect(resolved.members[1]).toMatchObject({
      slot: 2,
      pokemonId: 876,
      speciesName: 'indeedee-female',
      heldItem: 'psychic-seed',
      ability: 'psychic-surge',
      isHiddenAbility: true,
      nature: 'Bold',
      ivs: { hp: 31, attack: 0, defense: 31, specialAttack: 31, specialDefense: 31, speed: 0 },
      moves: ['follow-me', 'protect', null, null],
    });

    expect(resolved.members[2]).toMatchObject({
      slot: 3,
      pokemonId: 892,
      speciesName: 'urshifu-rapid-strike',
      heldItem: 'kings-rock',
      ability: 'unseen-fist',
      nature: 'Adamant',
      moves: ['u-turn', null, null, null],
    });

    const reExported = exportMemberToPokePaste(resolved.members[0]);
    const reParsed = parsePokePasteText(reExported);
    const reResolved = await resolvePokePasteToTeamMembers({
      parsed: reParsed,
      catalog: MOCK_CATALOG,
      fetchPokemonDetailFn: async (id) => MOCK_DETAILS[Number(id)],
    });
    expect(reResolved.members[0]).toMatchObject({
      pokemonId: 1017,
      speciesName: 'ogerpon-wellspring-mask',
      heldItem: 'wellspring-mask',
      ability: 'water-absorb',
      shiny: true,
      nature: 'Jolly',
      evs: resolved.members[0].evs,
      moves: resolved.members[0].moves,
    });
  });

  it('accepts a non-shiny set and warns about invalid shiny values', () => {
    const parsed = parsePokePasteText('Flutter Mane\nShiny: No\n\nChi-Yu\nShiny: maybe');
    expect(parsed.sets[0].shiny).toBe(false);
    expect(parsed.sets[1].warnings).toContain('Chi-Yu: valor shiny "maybe" não reconhecido.');
  });

  it('truncates pastes with more than 6 Pokemon and reports a warning', () => {
    const sevenBlocks = Array.from({ length: 7 }, (_, idx) => `Flutter Mane\n- Moonblast ${idx}`).join(
      '\n\n'
    );
    const parsed = parsePokePasteText(sevenBlocks);
    expect(parsed.sets).toHaveLength(6);
    expect(parsed.warnings[0]).toContain('apenas os 6 primeiros');
  });

  it('round-trips Showdown gender with a nickname and rejects incompatible genders', async () => {
    const resolve = (text: string, genderRate: number) => resolvePokePasteToTeamMembers({
      parsed: parsePokePasteText(text),
      catalog: MOCK_CATALOG,
      fetchPokemonDetailFn: async (id) => ({ ...MOCK_DETAILS[Number(id)], genderRate }),
    });

    const result = await resolve('Amiga (Indeedee) (F) @ Psychic Seed\nBold Nature', 4);
    expect(result.members[0]).toMatchObject({ speciesName: 'indeedee-female', gender: 'F', nickname: 'Amiga' });
    expect(exportMemberToPokePaste(result.members[0])).toContain('Amiga (Indeedee-F) (F) @ Psychic Seed');
    const invalid = await resolve('Chi-Yu (M)', -1);
    expect(invalid.members[0].gender).toBeUndefined();
    expect(invalid.warnings.join(' ')).toContain('gênero incompatível');
  });
});
