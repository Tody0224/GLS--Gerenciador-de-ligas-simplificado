export const POKEMON_TYPES = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
] as const;

export type PokemonType = typeof POKEMON_TYPES[number];

export const POKEMON_TYPE_LABELS: Record<PokemonType, string> = {
  normal: 'Normal',
  fire: 'Fogo',
  water: 'Água',
  electric: 'Elétrico',
  grass: 'Planta',
  ice: 'Gelo',
  fighting: 'Lutador',
  poison: 'Veneno',
  ground: 'Terrestre',
  flying: 'Voador',
  psychic: 'Psíquico',
  bug: 'Inseto',
  rock: 'Pedra',
  ghost: 'Fantasma',
  dragon: 'Dragão',
  dark: 'Sombrio',
  steel: 'Aço',
  fairy: 'Fada',
};

export function getPokemonTypeLabel(type: string): string {
  const normalizedType = type.toLowerCase();
  return POKEMON_TYPES.includes(normalizedType as PokemonType)
    ? POKEMON_TYPE_LABELS[normalizedType as PokemonType]
    : type;
}

export const TYPE_COLORS: Record<string, string> = {
  normal: 'bg-stone-500 text-white',
  fire: 'bg-orange-600 text-white',
  water: 'bg-blue-600 text-white',
  electric: 'bg-amber-400 text-slate-950',
  grass: 'bg-emerald-600 text-white',
  ice: 'bg-cyan-400 text-slate-950',
  fighting: 'bg-red-700 text-white',
  poison: 'bg-purple-600 text-white',
  ground: 'bg-amber-700 text-white',
  flying: 'bg-indigo-400 text-slate-950',
  psychic: 'bg-pink-600 text-white',
  bug: 'bg-lime-600 text-white',
  rock: 'bg-yellow-700 text-white',
  ghost: 'bg-violet-800 text-white',
  dragon: 'bg-indigo-700 text-white',
  dark: 'bg-neutral-800 text-white border border-neutral-600',
  steel: 'bg-slate-400 text-slate-950',
  fairy: 'bg-rose-400 text-slate-950',
};
