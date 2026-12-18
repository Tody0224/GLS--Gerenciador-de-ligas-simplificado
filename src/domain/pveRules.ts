import { CompetitiveTeam, TeamMember } from './models/team';
import { PvEDifficulty, PvEFormat } from './models/pve';

export interface PvETeamEligibility {
  eligible: boolean;
  memberCount: number;
  issues: string[];
}

/**
 * Valida rapidamente uma equipe salva no Team Builder contra as regras de um desafio/andar PvE.
 * A validação definitiva contra o simulador Showdown continua sendo executada no servidor ao iniciar.
 */
export function evaluateTeamForPvEFormat(
  team: CompetitiveTeam,
  format: PvEFormat
): PvETeamEligibility {
  const members = team.members.filter((m): m is TeamMember => m !== null);
  const issues: string[] = [];

  const minMembers = format === 'doubles' ? 4 : 1;
  if (members.length < minMembers) {
    issues.push(
      format === 'doubles'
        ? `Doubles VGC exige ao menos 4 Pokémon (atual: ${members.length}).`
        : 'A equipe precisa ter ao menos 1 Pokémon.'
    );
  }

  // Species Clause
  const seenSpecies = new Set<string>();
  const duplicateSpecies = new Set<string>();
  for (const m of members) {
    const key = String(m.speciesName || m.pokemonId)
      .toLowerCase()
      .split('-')[0];
    if (seenSpecies.has(key)) {
      duplicateSpecies.add(m.speciesName);
    }
    seenSpecies.add(key);
  }
  if (duplicateSpecies.size > 0) {
    issues.push(`Species Clause: espécie repetida (${Array.from(duplicateSpecies).join(', ')}).`);
  }

  // Item Clause em Doubles VGC
  if (format === 'doubles') {
    const seenItems = new Set<string>();
    const duplicateItems = new Set<string>();
    for (const m of members) {
      const item = (m.heldItem || '').trim().toLowerCase();
      if (!item) continue;
      if (seenItems.has(item)) {
        duplicateItems.add(m.heldItem || item);
      }
      seenItems.add(item);
    }
    if (duplicateItems.size > 0) {
      issues.push(`Item Clause (VGC): item repetido (${Array.from(duplicateItems).join(', ')}).`);
    }
  }

  // Todos os membros precisam ter ao menos 1 golpe
  const noMoves = members.filter(
    (m) => !Array.isArray(m.moves) || m.moves.filter(Boolean).length === 0
  );
  if (noMoves.length > 0) {
    issues.push(
      `${noMoves.length === 1 ? noMoves[0].speciesName : `${noMoves.length} Pokémon`} sem golpes configurados.`
    );
  }

  return {
    eligible: issues.length === 0,
    memberCount: members.length,
    issues,
  };
}

export function formatDailyDatePtBr(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function deriveShowdownSpriteSlug(species?: string | null): string | null {
  const raw = String(species || '').trim();
  if (!raw) return null;
  const cleaned = raw
    .toLowerCase()
    .replace(/['’.:]/g, '')
    .replace(/\s+/g, '-');

  // Casos conhecidos com hífen no nome base que no Showdown não usam hífen
  if (cleaned === 'porygon-z') return 'porygonz';
  if (cleaned === 'ho-oh') return 'hooh';
  if (cleaned === 'jangmo-o' || cleaned === 'hakamo-o' || cleaned === 'kommo-o') {
    return cleaned.replace(/-/g, '');
  }
  if (cleaned.endsWith('-mega-x')) return cleaned.replace('-mega-x', '-megax');
  if (cleaned.endsWith('-mega-y')) return cleaned.replace('-mega-y', '-megay');
  if (cleaned.endsWith('-rapid-strike')) return cleaned.replace('-rapid-strike', '-rapidstrike');
  return cleaned;
}

export function getPvESpriteCandidates(
  dexNum: number,
  spriteId?: string | null,
  species?: string | null
): string[] {
  const urls: string[] = [];
  const slug = String(spriteId || '').trim().toLowerCase() || deriveShowdownSpriteSlug(species);

  if (slug) {
    urls.push(`https://play.pokemonshowdown.com/sprites/gen5/${slug}.png`);
    urls.push(`https://play.pokemonshowdown.com/sprites/dex/${slug}.png`);
    urls.push(`/showdown-client/ps/sprites/dex/${slug}.png`);
  }

  if (Number.isFinite(dexNum) && dexNum > 0) {
    urls.push(
      `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexNum}.png`
    );
  }

  return urls;
}

export function getPvESpriteUrl(
  dexNum: number,
  spriteId?: string | null,
  species?: string | null
): string | null {
  return getPvESpriteCandidates(dexNum, spriteId, species)[0] ?? null;
}

export function getDifficultyAccentClass(difficulty: PvEDifficulty): string {
  switch (difficulty) {
    case 'master':
      return 'text-amber-400';
    case 'advanced':
      return 'text-[#38C8E8]';
    default:
      return 'text-emerald-400';
  }
}

export function formatScoreNumber(score: number): string {
  return Math.max(0, Math.round(score || 0)).toLocaleString('pt-BR');
}
