import { Regulation } from '../models/regulation';

export interface MechanicDefinition {
  id: string;
  label: string;
  matches: (pokemonName: string) => boolean;
}

export const AVAILABLE_REGULATION_MECHANICS: MechanicDefinition[] = [
  {
    id: 'mega',
    label: 'Mega Evoluções',
    matches: (name) => name.includes('-mega'),
  },
  {
    id: 'gmax',
    label: 'Gigantamax (G-Max)',
    matches: (name) => name.includes('-gmax'),
  },
];

export function isPokemonEligibleByMechanics(
  pokemonName: string | undefined,
  regulation: Regulation | null | undefined
): boolean {
  if (!regulation || !pokemonName) return true;
  if (!Array.isArray(regulation.allowedMechanics)) return true;

  const normalizedName = pokemonName.toLowerCase();
  for (const mech of AVAILABLE_REGULATION_MECHANICS) {
    if (mech.matches(normalizedName) && !regulation.allowedMechanics.includes(mech.id)) {
      return false;
    }
  }
  return true;
}

export function isPokemonAllowedInRegulation(
  pokemonId: number,
  regulation: Regulation | null | undefined,
  pokemonName?: string
): boolean {
  if (!regulation) return true;

  if (!isPokemonEligibleByMechanics(pokemonName, regulation)) {
    return false;
  }

  if (regulation.ruleType === 'only_selected') {
    return regulation.allowedPokemonIds.includes(pokemonId);
  }
  return !regulation.bannedPokemonIds.includes(pokemonId);
}

export function getRuleTypeLabel(ruleType: Regulation['ruleType']): string {
  return ruleType === 'only_selected'
    ? 'Somente selecionados'
    : 'Lista de banidos';
}
