import { CompetitiveTeam } from '../models/team';
import { Regulation } from '../models/regulation';
import { PokemonDetail } from '../models/pokemon';
import { isPokemonAllowedInRegulation } from './regulationValidator';
import { getAvailablePokemonGenders } from './pokemonGender';
import { getTotalEvs, MAX_SINGLE_STAT_EV, MAX_TOTAL_EVS } from '../calculators/statCalculator';
import {
  CHAMPIONS_FALLBACK_VERSION_GROUP,
  CHAMPIONS_VERSION_GROUP,
  NATIONAL_DEX_VERSION_GROUP,
  normalizeVersionGroup,
  resolveLatestMainlineVersionGroup,
} from '../constants/versionGroups';
import { normalizeItemSlug } from '../constants/competitiveItems';
import { getRequiredMegaStoneForSpecies } from '../constants/megaStones';

export interface TeamValidationIssue {
  slot?: number;
  severity: 'error' | 'warning';
  message: string;
}

export function validateTeamAgainstRegulation(
  team: CompetitiveTeam,
  regulation: Regulation | null | undefined,
  pokemonDetailsById?: Record<number, PokemonDetail | undefined>
): TeamValidationIssue[] {
  const issues: TeamValidationIssue[] = [];

  if (!regulation) {
    issues.push({
      severity: 'warning',
      message: 'Nenhuma regulação vinculada a esta equipe.',
    });
    return issues;
  }

  const activeMembers = team.members.filter((m): m is NonNullable<typeof m> => m !== null);

  if (activeMembers.length === 0) {
    issues.push({
      severity: 'warning',
      message: 'A equipe ainda não possui nenhum Pokémon adicionado.',
    });
  }

  if (team.members.length > 6) {
    issues.push({
      severity: 'error',
      message: 'A equipe ultrapassa o limite máximo de 6 Pokémon.',
    });
  }

  const isDoubles = regulation.battleFormat === 'doubles';
  const seenPokemonIds = new Map<number, number>();
  const seenItems = new Map<string, number>();

  team.members.forEach((member, index) => {
    if (!member) return;
    const slotNumber = index + 1;
    const displayName = member.speciesName.replace(/-/g, ' ');

    if (isDoubles) {
      if (seenPokemonIds.has(member.pokemonId)) {
        issues.push({
          slot: slotNumber,
          severity: 'error',
          message: `Aba ${slotNumber} (${displayName}): Pokémon duplicado não é permitido em Doubles (Species Clause).`,
        });
      } else {
        seenPokemonIds.set(member.pokemonId, slotNumber);
      }

      const normalizedItem = (member.heldItem || '').trim().toLowerCase();
      if (normalizedItem) {
        if (seenItems.has(normalizedItem)) {
          issues.push({
            slot: slotNumber,
            severity: 'error',
            message: `Aba ${slotNumber} (${displayName}): Item "${normalizedItem.replace(/-/g, ' ')}" duplicado não é permitido em Doubles (Item Clause).`,
          });
        } else {
          seenItems.set(normalizedItem, slotNumber);
        }
      }
    }

    const requiredMegaStone = getRequiredMegaStoneForSpecies(member.speciesName);
    if (requiredMegaStone && normalizeItemSlug(member.heldItem ?? '') !== requiredMegaStone) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): forma Mega exige a Mega Stone "${requiredMegaStone.replace(/-/g, ' ')}" equipada.`,
      });
    }

    if (!isPokemonAllowedInRegulation(member.pokemonId, regulation, member.speciesName)) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): Pokémon não permitido na regulação "${regulation.name}".`,
      });
    }

    const totalEvs = getTotalEvs(member.evs);
    if (totalEvs > MAX_TOTAL_EVS) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): Total de EVs (${totalEvs}) excede o limite de ${MAX_TOTAL_EVS}.`,
      });
    }

    const hasOverStatEv = Object.values(member.evs).some((v) => v < 0 || v > MAX_SINGLE_STAT_EV);
    if (hasOverStatEv) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): Nenhum atributo pode ultrapassar ${MAX_SINGLE_STAT_EV} EVs.`,
      });
    }

    const maxIv = regulation.generation <= 2 ? 15 : 31;
    const hasInvalidIv = Object.values(member.ivs).some((iv) => iv < 0 || iv > maxIv);
    if (hasInvalidIv) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): IVs devem estar entre 0 e ${maxIv} na Gen ${regulation.generation}.`,
      });
    }

    const filledMoves = member.moves.filter((m): m is string => Boolean(m));
    if (filledMoves.length > 4) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): Limite máximo de 4 golpes excedido.`,
      });
    }

    const uniqueMoves = new Set(filledMoves);
    if (uniqueMoves.size !== filledMoves.length) {
      issues.push({
        slot: slotNumber,
        severity: 'error',
        message: `Aba ${slotNumber} (${displayName}): Possui golpes duplicados.`,
      });
    }

    const detail = pokemonDetailsById?.[member.pokemonId];
    if (detail && member.gender) {
      const availableGenders = getAvailablePokemonGenders(detail);
      if (availableGenders.length > 0 && !availableGenders.includes(member.gender)) {
        issues.push({
          slot: slotNumber,
          severity: 'error',
          message: `Aba ${slotNumber} (${displayName}): gênero incompatível com a espécie ou forma.`,
        });
      }
    }
    if (detail && filledMoves.length > 0) {
      let effectiveVersionGroup = normalizeVersionGroup(regulation.versionGroup);

      if (regulation.versionGroup === NATIONAL_DEX_VERSION_GROUP) {
        effectiveVersionGroup =
          resolveLatestMainlineVersionGroup(detail.moves.map((m) => m.versionGroup)) ??
          regulation.versionGroup;
      } else if (regulation.versionGroup === CHAMPIONS_VERSION_GROUP) {
        const hasDirect = detail.moves.some((m) => m.versionGroup === CHAMPIONS_VERSION_GROUP);
        if (!hasDirect) {
          effectiveVersionGroup = CHAMPIONS_FALLBACK_VERSION_GROUP;
        }
      }

      const hasVersionLearnset = detail.moves.some(
        (m) => normalizeVersionGroup(m.versionGroup) === effectiveVersionGroup
      );
      if (hasVersionLearnset) {
        for (const moveName of filledMoves) {
          const isValidForVersion = detail.moves.some(
            (m) => m.moveName === moveName && normalizeVersionGroup(m.versionGroup) === effectiveVersionGroup
          );
          if (!isValidForVersion) {
            issues.push({
              slot: slotNumber,
              severity: 'error',
              message: `Aba ${slotNumber} (${displayName}): O golpe "${moveName.replace(
                /-/g,
                ' '
              )}" não é compatível com ${effectiveVersionGroup}.`,
            });
          }
        }
      } else {
        issues.push({
          slot: slotNumber,
          severity: 'warning',
          message: `Aba ${slotNumber} (${displayName}): lista de golpes indisponível para ${effectiveVersionGroup}.`,
        });
      }
    }
  });

  return issues;
}
