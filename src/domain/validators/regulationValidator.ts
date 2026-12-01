import { Regulation } from '../models/regulation';

export function isPokemonAllowedInRegulation(
  pokemonId: number,
  regulation: Regulation | null | undefined
): boolean {
  if (!regulation) return true;
  if (regulation.ruleType === 'only_selected') {
    return regulation.allowedPokemonIds.includes(pokemonId);
  }
  return !regulation.bannedPokemonIds.includes(pokemonId);
}

export function getRuleTypeLabel(ruleType: Regulation['ruleType']): string {
  return ruleType === 'only_selected'
    ? 'Somente selecionados'
    : 'Todos liberados (exceto banidos)';
}
