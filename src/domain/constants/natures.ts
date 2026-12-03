import { StatKey } from '../models/pokemon';

export interface NatureModifier {
  name: string;
  increased: Exclude<StatKey, 'hp'> | null;
  decreased: Exclude<StatKey, 'hp'> | null;
}

export const NATURES: NatureModifier[] = [
  { name: 'Hardy', increased: null, decreased: null },
  { name: 'Lonely', increased: 'attack', decreased: 'defense' },
  { name: 'Brave', increased: 'attack', decreased: 'speed' },
  { name: 'Adamant', increased: 'attack', decreased: 'specialAttack' },
  { name: 'Naughty', increased: 'attack', decreased: 'specialDefense' },
  { name: 'Bold', increased: 'defense', decreased: 'attack' },
  { name: 'Docile', increased: null, decreased: null },
  { name: 'Relaxed', increased: 'defense', decreased: 'speed' },
  { name: 'Impish', increased: 'defense', decreased: 'specialAttack' },
  { name: 'Lax', increased: 'defense', decreased: 'specialDefense' },
  { name: 'Timid', increased: 'speed', decreased: 'attack' },
  { name: 'Hasty', increased: 'speed', decreased: 'defense' },
  { name: 'Serious', increased: null, decreased: null },
  { name: 'Jolly', increased: 'speed', decreased: 'specialAttack' },
  { name: 'Naive', increased: 'speed', decreased: 'specialDefense' },
  { name: 'Modest', increased: 'specialAttack', decreased: 'attack' },
  { name: 'Mild', increased: 'specialAttack', decreased: 'defense' },
  { name: 'Quiet', increased: 'specialAttack', decreased: 'speed' },
  { name: 'Bashful', increased: null, decreased: null },
  { name: 'Rash', increased: 'specialAttack', decreased: 'specialDefense' },
  { name: 'Calm', increased: 'specialDefense', decreased: 'attack' },
  { name: 'Gentle', increased: 'specialDefense', decreased: 'defense' },
  { name: 'Sassy', increased: 'specialDefense', decreased: 'speed' },
  { name: 'Careful', increased: 'specialDefense', decreased: 'specialAttack' },
  { name: 'Quirky', increased: null, decreased: null },
];

export const STAT_SHORT_LABELS: Record<StatKey, string> = {
  hp: 'PS',
  attack: 'ATQ',
  defense: 'DEF',
  specialAttack: 'ATQ.ESP',
  specialDefense: 'DEF.ESP',
  speed: 'VEL',
};
