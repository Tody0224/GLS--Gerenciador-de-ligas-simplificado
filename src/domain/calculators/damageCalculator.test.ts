import { describe, expect, it } from 'vitest';
import {
  calculateBattleDamage,
  DamageCombatantInput,
  DamageFieldConditions,
} from './damageCalculator';
import { MoveDetail } from '../models/pokemon';

const DEFAULT_IVS = {
  hp: 31,
  attack: 31,
  defense: 31,
  specialAttack: 31,
  specialDefense: 31,
  speed: 31,
};

const ZERO_EVS = {
  hp: 0,
  attack: 0,
  defense: 0,
  specialAttack: 0,
  specialDefense: 0,
  speed: 0,
};

const BASE_FIELD: DamageFieldConditions = {
  isDoubles: true,
  isSpreadMove: false,
  isCriticalHit: false,
  weather: 'none',
  terrain: 'none',
  reflect: false,
  lightScreen: false,
  auroraVeil: false,
};

const URSHIFU_RAPID: DamageCombatantInput = {
  pokemonId: 892,
  speciesName: 'Urshifu-Rapid-Strike',
  types: ['fighting', 'water'],
  baseStats: {
    hp: 100,
    attack: 130,
    defense: 100,
    specialAttack: 63,
    specialDefense: 60,
    speed: 97,
  },
  level: 50,
  nature: 'Adamant',
  evs: { ...ZERO_EVS, attack: 252, speed: 252, hp: 4 },
  ivs: DEFAULT_IVS,
  ability: 'unseen-fist',
  heldItem: 'choice-band',
};

const INCINEROAR_BULKY: DamageCombatantInput = {
  pokemonId: 727,
  speciesName: 'Incineroar',
  types: ['fire', 'dark'],
  baseStats: {
    hp: 95,
    attack: 115,
    defense: 90,
    specialAttack: 80,
    specialDefense: 90,
    speed: 60,
  },
  level: 50,
  nature: 'Impish',
  evs: { ...ZERO_EVS, hp: 252, defense: 188, specialDefense: 68 },
  ivs: DEFAULT_IVS,
  ability: 'intimidate',
  heldItem: 'sitrus-berry',
};

const SURGING_STRIKES: MoveDetail = {
  id: 818,
  name: 'surging-strikes',
  type: 'water',
  damageClass: 'physical',
  power: 25,
  accuracy: 100,
  pp: 5,
  priority: 0,
  description: 'Always results in a critical hit and hits 3 times.',
};

describe('calculateBattleDamage', () => {
  it('calcula 16 rolls exatos e OHKO garantido para Surging Strikes (3 hits crit) em Incineroar', () => {
    const result = calculateBattleDamage({
      attacker: URSHIFU_RAPID,
      defender: INCINEROAR_BULKY,
      move: SURGING_STRIKES,
      field: BASE_FIELD,
    });

    expect(result.rolls).toHaveLength(16);
    expect(result.hits).toBe(3);
    expect(result.typeEffectiveness).toBe(2);
    expect(result.minDamage).toBeGreaterThanOrEqual(result.defenderMaxHp);
    expect(result.koHits).toBe(1);
    expect(result.koChancePercent).toBe(100);
    expect(result.koVerdict).toContain('OHKO garantido');
  });

  it('aplica redução de Screens em Doubles (2732/4096) e ignora em acerto crítico', () => {
    const closeCombat: MoveDetail = {
      id: 370,
      name: 'close-combat',
      type: 'fighting',
      damageClass: 'physical',
      power: 120,
      accuracy: 100,
      pp: 5,
      priority: 0,
      description: 'Lowers user Defense and Sp. Def.',
    };

    const noScreen = calculateBattleDamage({
      attacker: { ...URSHIFU_RAPID, heldItem: null },
      defender: INCINEROAR_BULKY,
      move: closeCombat,
      field: BASE_FIELD,
    });

    const withReflect = calculateBattleDamage({
      attacker: { ...URSHIFU_RAPID, heldItem: null },
      defender: INCINEROAR_BULKY,
      move: closeCombat,
      field: { ...BASE_FIELD, reflect: true },
    });

    const withReflectAndCrit = calculateBattleDamage({
      attacker: { ...URSHIFU_RAPID, heldItem: null },
      defender: INCINEROAR_BULKY,
      move: closeCombat,
      field: { ...BASE_FIELD, reflect: true, isCriticalHit: true },
    });

    expect(withReflect.maxDamage).toBeLessThan(noScreen.maxDamage);
    expect(withReflectAndCrit.maxDamage).toBeGreaterThan(noScreen.maxDamage);
  });

  it('suporta Freeze-Dry super efetivo contra tipo Água e imunidade de Levitate', () => {
    const freezeDry: MoveDetail = {
      id: 573,
      name: 'freeze-dry',
      type: 'ice',
      damageClass: 'special',
      power: 70,
      accuracy: 100,
      pp: 20,
      priority: 0,
      description: 'Super effective on Water-types.',
    };

    const earthquake: MoveDetail = {
      id: 89,
      name: 'earthquake',
      type: 'ground',
      damageClass: 'physical',
      power: 100,
      accuracy: 100,
      pp: 10,
      priority: 0,
      description: 'Hits all adjacent Pokemon.',
    };

    const waterTarget: DamageCombatantInput = {
      ...URSHIFU_RAPID,
      speciesName: 'Pelipper',
      types: ['water', 'flying'],
      ability: 'drizzle',
    };

    const freezeResult = calculateBattleDamage({
      attacker: INCINEROAR_BULKY,
      defender: waterTarget,
      move: freezeDry,
      field: BASE_FIELD,
    });

    expect(freezeResult.typeEffectiveness).toBe(4);

    const levitateTarget: DamageCombatantInput = {
      ...INCINEROAR_BULKY,
      speciesName: 'Latios',
      types: ['dragon', 'psychic'],
      ability: 'levitate',
    };

    const eqResult = calculateBattleDamage({
      attacker: URSHIFU_RAPID,
      defender: levitateTarget,
      move: earthquake,
      field: BASE_FIELD,
    });

    expect(eqResult.typeEffectiveness).toBe(0);
    expect(eqResult.maxDamage).toBe(0);
    expect(eqResult.koVerdict).toBe('Imune (0%)');
  });

  it('usa a Defesa do atacante em Body Press e aplica Sword of Ruin', () => {
    const bodyPress: MoveDetail = {
      id: 776,
      name: 'body-press',
      type: 'fighting',
      damageClass: 'physical',
      power: 80,
      accuracy: 100,
      pp: 10,
      priority: 0,
      description: 'Uses user Defense stat.',
    };

    const normalCalc = calculateBattleDamage({
      attacker: INCINEROAR_BULKY,
      defender: URSHIFU_RAPID,
      move: bodyPress,
      field: BASE_FIELD,
    });

    const ruinCalc = calculateBattleDamage({
      attacker: { ...INCINEROAR_BULKY, ability: 'sword-of-ruin' },
      defender: URSHIFU_RAPID,
      move: bodyPress,
      field: BASE_FIELD,
    });

    expect(normalCalc.minDamage).toBeGreaterThan(0);
    expect(ruinCalc.maxDamage).toBeGreaterThan(normalCalc.maxDamage);
  });
});
