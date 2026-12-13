import { Regulation } from './models/regulation';
import { CompetitiveTeam } from './models/team';
import { isPokemonAllowedInRegulation } from './validators/regulationValidator';

export type FriendlyBattleFormat = 'doubles' | 'singles';

export const DEFAULT_DOUBLES_CUSTOM_RULES: readonly string[] = [
  'Species Clause',
  'Nickname Clause',
  'Endless Battle Clause',
  'HP Percentage Mod',
  'Item Clause = 1',
  'Adjust Level = 50',
  'Picked Team Size = 4',
  'Terastal Clause',
];

export interface FriendlyCustomRuleOption {
  rule: string;
  label: string;
  description: string;
}

export const FRIENDLY_CUSTOM_RULE_OPTIONS: readonly FriendlyCustomRuleOption[] = [
  {
    rule: 'Species Clause',
    label: 'Species Clause',
    description: 'Proíbe Pokémon repetidos na mesma equipe.',
  },
  {
    rule: 'Item Clause = 1',
    label: 'Item Clause',
    description: 'Proíbe itens repetidos entre os Pokémon da equipe.',
  },
  {
    rule: 'Adjust Level = 50',
    label: 'Nível 50',
    description: 'Ajusta todos os Pokémon para o nível 50.',
  },
  {
    rule: 'Picked Team Size = 4',
    label: 'Escolher 4 no Preview',
    description: 'Traz 6 no time e escolhe 4 para a batalha (padrão VGC).',
  },
  {
    rule: 'Terastal Clause',
    label: 'Sem Terastallize',
    description: 'Bloqueia o uso da mecânica Terastal na partida.',
  },
  {
    rule: 'Nickname Clause',
    label: 'Nickname Clause',
    description: 'Evita apelidos duplicados ou inválidos.',
  },
  {
    rule: 'Endless Battle Clause',
    label: 'Endless Battle Clause',
    description: 'Previne combinações de batalha infinita.',
  },
  {
    rule: 'HP Percentage Mod',
    label: 'HP em Porcentagem',
    description: 'Exibe a barra de HP em porcentagem.',
  },
  {
    rule: 'Sleep Clause Mod',
    label: 'Sleep Clause',
    description: 'Permite colocar no máximo 1 oponente para dormir por vez.',
  },
  {
    rule: 'OHKO Clause',
    label: 'Sem golpes OHKO',
    description: 'Bloqueia Fissure, Guillotine, Horn Drill e Sheer Cold.',
  },
  {
    rule: 'Evasion Moves Clause',
    label: 'Sem golpes de Evasão',
    description: 'Bloqueia Double Team e Minimize.',
  },
  {
    rule: 'Dynamax Clause',
    label: 'Sem Dynamax',
    description: 'Impede o uso de Dynamax.',
  },
  {
    rule: 'Force Open Team Sheets',
    label: 'Open Team Sheets (OTS)',
    description: 'Revela golpes, itens, habilidades e Tera Type no preview.',
  },
];

const KNOWN_RULE_KEYS = new Set(
  FRIENDLY_CUSTOM_RULE_OPTIONS.map((opt) => opt.rule.toLowerCase())
);

export function parseCustomRulesList(raw: string | string[] | null | undefined): string[] {
  const tokens = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[,\n]/)
    : [];

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of tokens) {
    const cleaned = String(item || '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function splitCustomRulesByPreset(rules: string[]): {
  presetRules: string[];
  extraRulesText: string;
} {
  const presetRules: string[] = [];
  const extraRules: string[] = [];
  for (const rule of parseCustomRulesList(rules)) {
    if (KNOWN_RULE_KEYS.has(rule.toLowerCase())) {
      const canonical =
        FRIENDLY_CUSTOM_RULE_OPTIONS.find(
          (opt) => opt.rule.toLowerCase() === rule.toLowerCase()
        )?.rule ?? rule;
      presetRules.push(canonical);
    } else {
      extraRules.push(rule);
    }
  }
  return { presetRules, extraRulesText: extraRules.join(', ') };
}

export function mergePresetAndExtraRules(
  presetRules: string[],
  extraRulesText: string
): string[] {
  return parseCustomRulesList([...presetRules, ...parseCustomRulesList(extraRulesText)]);
}

export function getDefaultRulesForFormat(battleFormat: FriendlyBattleFormat): string[] {
  return battleFormat === 'doubles' ? [...DEFAULT_DOUBLES_CUSTOM_RULES] : [];
}

export function isDefaultDoublesRules(
  battleFormat: FriendlyBattleFormat,
  rules: string[]
): boolean {
  if (battleFormat !== 'doubles') return false;
  const normalized = new Set(parseCustomRulesList(rules).map((r) => r.toLowerCase()));
  if (normalized.size !== DEFAULT_DOUBLES_CUSTOM_RULES.length) return false;
  return DEFAULT_DOUBLES_CUSTOM_RULES.every((rule) => normalized.has(rule.toLowerCase()));
}

export function formatFriendlyBattleSummaryLabel(params: {
  battleFormat: FriendlyBattleFormat;
  regulationName?: string | null;
  customRules?: string[] | null;
}): string {
  const base = params.battleFormat === 'singles' ? 'Singles Custom' : 'Doubles Custom';
  const parts = [base];
  if (params.regulationName) {
    parts.push(`Regulação: ${params.regulationName}`);
  }
  const rules = parseCustomRulesList(params.customRules);
  if (rules.length > 0 && !isDefaultDoublesRules(params.battleFormat, rules)) {
    parts.push(`${rules.length} regra${rules.length > 1 ? 's' : ''}`);
  }
  return parts.join(' • ');
}

export interface FriendlyRegulationLike {
  id?: string;
  name: string;
  generation: number;
  versionGroup: string;
  battleFormat: FriendlyBattleFormat;
  ruleType: Regulation['ruleType'];
  allowedPokemonIds: number[];
  bannedPokemonIds: number[];
}

export function validateTeamForFriendlyRegulation(
  team: CompetitiveTeam | null | undefined,
  regulation: FriendlyRegulationLike | null | undefined
): string[] {
  if (!team || !Array.isArray(team.members)) {
    return ['Selecione uma equipe válida antes de batalhar.'];
  }
  const activeMembers = team.members.filter((m): m is NonNullable<typeof m> => Boolean(m));
  if (activeMembers.length === 0) {
    return ['A equipe selecionada não possui Pokémon.'];
  }
  if (team.members.length > 6) {
    return ['A equipe ultrapassa o limite máximo de 6 Pokémon.'];
  }
  if (!regulation) return [];

  const regAdapter: Regulation = {
    id: regulation.id || 'friendly-reg',
    name: regulation.name,
    description: '',
    generation: regulation.generation,
    versionGroup: regulation.versionGroup,
    battleFormat: regulation.battleFormat,
    ruleType: regulation.ruleType,
    allowedPokemonIds: Array.isArray(regulation.allowedPokemonIds)
      ? regulation.allowedPokemonIds
      : [],
    bannedPokemonIds: Array.isArray(regulation.bannedPokemonIds)
      ? regulation.bannedPokemonIds
      : [],
    updatedAt: '',
  };

  const errors: string[] = [];
  for (const member of activeMembers) {
    if (!isPokemonAllowedInRegulation(member.pokemonId, regAdapter)) {
      const species = member.speciesName.replace(/-/g, ' ');
      errors.push(
        `${species} não é permitido na regulação "${regulation.name}".`
      );
    }
  }
  return errors;
}

export function validateTeamForFriendlyCustomRules(
  team: CompetitiveTeam | null | undefined,
  rules: string[]
): string[] {
  if (!team || !Array.isArray(team.members)) return [];
  const activeMembers = team.members.filter((m): m is NonNullable<typeof m> => Boolean(m));
  const normalized = new Set(parseCustomRulesList(rules).map((r) => r.toLowerCase()));
  const errors: string[] = [];

  if (normalized.has('species clause')) {
    const seen = new Set<number>();
    for (const m of activeMembers) {
      if (seen.has(m.pokemonId)) {
        errors.push(`Species Clause ativa: ${m.speciesName.replace(/-/g, ' ')} está duplicado na equipe.`);
        break;
      }
      seen.add(m.pokemonId);
    }
  }

  if (normalized.has('item clause = 1')) {
    const seenItems = new Set<string>();
    for (const m of activeMembers) {
      const item = (m.heldItem || '').trim().toLowerCase();
      if (!item) continue;
      if (seenItems.has(item)) {
        errors.push(`Item Clause ativa: o item "${item.replace(/-/g, ' ')}" está duplicado na equipe.`);
        break;
      }
      seenItems.add(item);
    }
  }

  for (const rule of parseCustomRulesList(rules)) {
    const pickedMatch = /^picked\s*team\s*size\s*=\s*(\d+)$/i.exec(rule);
    if (pickedMatch) {
      const required = Number(pickedMatch[1]);
      if (Number.isInteger(required) && required > 0 && activeMembers.length < required) {
        errors.push(`A regra "${rule}" exige pelo menos ${required} Pokémon na equipe.`);
      }
    }
  }

  return errors;
}

export interface FriendListEntry {
  userId: string;
  username: string;
}

export function isTrainerOnline(
  userId: string,
  onlineUserIds: readonly string[],
  users?: readonly { id: string; isOnline?: boolean }[],
  currentUserId?: string | null
): boolean {
  if (!userId) return false;
  if (currentUserId && userId === currentUserId) return true;
  if (onlineUserIds.includes(userId)) return true;
  if (users) {
    const matched = users.find((u) => u.id === userId);
    if (matched?.isOnline === true) return true;
  }
  return false;
}

export function sortFriendsByOnlineAndName<T extends FriendListEntry>(
  friends: readonly T[],
  isOnlineFn: (userId: string) => boolean
): T[] {
  return [...friends].sort((a, b) => {
    const aOnline = isOnlineFn(a.userId) ? 0 : 1;
    const bOnline = isOnlineFn(b.userId) ? 0 : 1;
    if (aOnline !== bOnline) return aOnline - bOnline;
    return a.username.localeCompare(b.username);
  });
}

export function getFriendlyChallengeOfflineError(username: string): string {
  return `${username} está offline no momento. Só é possível desafiar treinadores online.`;
}
