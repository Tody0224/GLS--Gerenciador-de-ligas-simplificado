import { StatKey } from '../models/pokemon';

export interface NatureModifier {
  name: string;
  localizedName: string;
  increased: Exclude<StatKey, 'hp'> | null;
  decreased: Exclude<StatKey, 'hp'> | null;
}

export const NATURES: NatureModifier[] = ([
  { name: 'Adamant', localizedName: 'Adamant (Rígida)', increased: 'attack', decreased: 'specialAttack' },
  { name: 'Bashful', localizedName: 'Bashful (Vergonhosa)', increased: null, decreased: null },
  { name: 'Bold', localizedName: 'Bold (Ousada)', increased: 'defense', decreased: 'attack' },
  { name: 'Brave', localizedName: 'Brave (Brava)', increased: 'attack', decreased: 'speed' },
  { name: 'Calm', localizedName: 'Calm (Calma)', increased: 'specialDefense', decreased: 'attack' },
  { name: 'Careful', localizedName: 'Careful (Cuidadosa)', increased: 'specialDefense', decreased: 'specialAttack' },
  { name: 'Docile', localizedName: 'Docile (Dócil)', increased: null, decreased: null },
  { name: 'Gentle', localizedName: 'Gentle (Gentil)', increased: 'specialDefense', decreased: 'defense' },
  { name: 'Hardy', localizedName: 'Hardy (Resistente)', increased: null, decreased: null },
  { name: 'Hasty', localizedName: 'Hasty (Apressada)', increased: 'speed', decreased: 'defense' },
  { name: 'Impish', localizedName: 'Impish (Travessa)', increased: 'defense', decreased: 'specialAttack' },
  { name: 'Jolly', localizedName: 'Jolly (Alegre)', increased: 'speed', decreased: 'specialAttack' },
  { name: 'Lax', localizedName: 'Lax (Relaxada)', increased: 'defense', decreased: 'specialDefense' },
  { name: 'Lonely', localizedName: 'Lonely (Solitária)', increased: 'attack', decreased: 'defense' },
  { name: 'Mild', localizedName: 'Mild (Suave)', increased: 'specialAttack', decreased: 'defense' },
  { name: 'Modest', localizedName: 'Modest (Modesta)', increased: 'specialAttack', decreased: 'attack' },
  { name: 'Naive', localizedName: 'Naive (Ingênua)', increased: 'speed', decreased: 'specialDefense' },
  { name: 'Naughty', localizedName: 'Naughty (Malvada)', increased: 'attack', decreased: 'specialDefense' },
  { name: 'Quiet', localizedName: 'Quiet (Quieta)', increased: 'specialAttack', decreased: 'speed' },
  { name: 'Quirky', localizedName: 'Quirky (Exótica)', increased: null, decreased: null },
  { name: 'Rash', localizedName: 'Rash (Impetuosa)', increased: 'specialAttack', decreased: 'specialDefense' },
  { name: 'Relaxed', localizedName: 'Relaxed (Relaxada)', increased: 'defense', decreased: 'speed' },
  { name: 'Sassy', localizedName: 'Sassy (Atrevida)', increased: 'specialDefense', decreased: 'speed' },
  { name: 'Serious', localizedName: 'Serious (Séria)', increased: null, decreased: null },
  { name: 'Timid', localizedName: 'Timid (Tímida)', increased: 'speed', decreased: 'attack' },
] satisfies NatureModifier[]).sort((a, b) => {
  const portugueseName = (nature: NatureModifier) =>
    nature.localizedName.match(/\(([^)]+)\)/)?.[1] ?? nature.localizedName;
  return portugueseName(a).localeCompare(portugueseName(b), 'pt-BR') || a.name.localeCompare(b.name);
});

export function formatNatureLabel(nature: NatureModifier): string {
  const match = nature.localizedName.match(/\(([^)]+)\)/);
  return match ? `${match[1]} (${nature.name})` : nature.localizedName;
}

export function formatNatureEffectLabel(nature: NatureModifier): string {
  return nature.increased && nature.decreased
    ? `${nature.name} (+${STAT_SHORT_LABELS[nature.increased]}, -${STAT_SHORT_LABELS[nature.decreased]})`
    : `${nature.name} (Neutra)`;
}

type NatureStat = Exclude<StatKey, 'hp'>;
const DEFAULT_DECREASED_STATS: NatureStat[] = ['specialAttack', 'attack', 'speed', 'defense', 'specialDefense'];
const DEFAULT_INCREASED_STATS: NatureStat[] = ['speed', 'attack', 'specialAttack', 'defense', 'specialDefense'];

/** Aplica "+" ou "-" a um atributo, preservando o outro lado da natureza atual quando possível. */
export function applyNatureSign(
  currentNature: string,
  stat: StatKey,
  sign: '+' | '-'
): string | null {
  if (stat === 'hp') return null;
  const current = NATURES.find((nature) => nature.name.toLowerCase() === currentNature.toLowerCase());
  let increased = current?.increased ?? null;
  let decreased = current?.decreased ?? null;

  if (sign === '+') {
    increased = stat;
    if (!decreased || decreased === stat) {
      decreased = DEFAULT_DECREASED_STATS.find((candidate) => candidate !== stat) ?? null;
    }
  } else {
    decreased = stat;
    if (!increased || increased === stat) {
      increased = DEFAULT_INCREASED_STATS.find((candidate) => candidate !== stat) ?? null;
    }
  }

  return NATURES.find((nature) => nature.increased === increased && nature.decreased === decreased)?.name ?? null;
}

export const STAT_SHORT_LABELS: Record<StatKey, string> = {
  hp: 'PS',
  attack: 'ATQ',
  defense: 'DEF',
  specialAttack: 'ATQ.ESP',
  specialDefense: 'DEF.ESP',
  speed: 'VEL',
};
