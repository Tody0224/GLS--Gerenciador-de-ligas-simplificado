import { BattleFormat, Regulation, RegulationRuleType } from '../models/regulation';
import { GAME_VERSION_OPTIONS, normalizeVersionGroup } from '../constants/versionGroups';

export type PortableRegulationInput = Omit<
  Regulation,
  'id' | 'updatedAt' | 'ownerUserId' | 'sourceTournamentId' | 'appliedTournamentVotes'
>;

export interface RegulationExportEnvelope {
  schema: 'pokerules-regulation-v1';
  exportedAt: string;
  regulations: PortableRegulationInput[];
}

export type ParseRegulationResult =
  | { success: true; regulations: PortableRegulationInput[] }
  | { success: false; error: string };

/**
 * Converte uma ou mais regulações para JSON limpo (sem IDs internos de sessão/usuário).
 */
export function serializeRegulationsToJson(regulations: Regulation[]): string {
  const payload: RegulationExportEnvelope = {
    schema: 'pokerules-regulation-v1',
    exportedAt: new Date().toISOString(),
    regulations: regulations.map((reg) => ({
      name: reg.name,
      description: reg.description,
      generation: reg.generation,
      versionGroup: reg.versionGroup,
      battleFormat: reg.battleFormat,
      ruleType: reg.ruleType,
      allowedPokemonIds: reg.ruleType === 'only_selected' ? [...reg.allowedPokemonIds] : [],
      bannedPokemonIds:
        reg.ruleType === 'allow_all_except_banned' ? [...reg.bannedPokemonIds] : [],
    })),
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Gera e dispara o download de um arquivo .json no navegador.
 */
export function downloadRegulationsFile(
  regulations: Regulation[],
  customFilename?: string
): void {
  if (regulations.length === 0) return;

  const jsonContent = serializeRegulationsToJson(regulations);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const safeBaseName =
    customFilename ??
    (regulations.length === 1
      ? `regulacao-${
          regulations[0].name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || 'custom'
        }`
      : `regulacoes-pokemon-${new Date().toISOString().slice(0, 10)}`);

  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBaseName}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function sanitizeIdList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const validIds = value
    .map((item) => Number(item))
    .filter((id) => Number.isInteger(id) && id > 0);
  return Array.from(new Set(validIds));
}

function normalizeRuleType(raw: Record<string, unknown>): RegulationRuleType | null {
  const candidate = raw.ruleType ?? raw.mode;
  if (candidate === 'only_selected' || candidate === 'whitelist') {
    return 'only_selected';
  }
  if (candidate === 'allow_all_except_banned' || candidate === 'blacklist') {
    return 'allow_all_except_banned';
  }
  return null;
}

function validateSingleRegulation(
  item: unknown,
  index: number
): { ok: true; value: PortableRegulationInput } | { ok: false; error: string } {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: `Item #${index + 1} não é um objeto válido.` };
  }

  const raw = item as Record<string, unknown>;

  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    return { ok: false, error: `Regulação #${index + 1} não possui um nome válido.` };
  }

  const ruleType = normalizeRuleType(raw);
  if (!ruleType) {
    return {
      ok: false,
      error: `Regulação "${raw.name}" possui um tipo de regra inválido.`,
    };
  }

  const battleFormat: BattleFormat =
    raw.battleFormat === 'singles' || raw.battleFormat === 'doubles'
      ? raw.battleFormat
      : 'doubles';

  const matchedGame =
    GAME_VERSION_OPTIONS.find((g) =>
      typeof raw.versionGroup === 'string' && g.versionGroup === normalizeVersionGroup(raw.versionGroup)
    ) ??
    GAME_VERSION_OPTIONS[0];

  const allowedRaw = sanitizeIdList(raw.allowedPokemonIds);
  const bannedRaw = sanitizeIdList(raw.bannedPokemonIds);

  const allowedPokemonIds = ruleType === 'only_selected' ? allowedRaw : [];
  const bannedPokemonIds = ruleType === 'allow_all_except_banned' ? bannedRaw : [];

  return {
    ok: true,
    value: {
      name: raw.name.trim().slice(0, 80),
      description: typeof raw.description === 'string' ? raw.description.trim() : '',
      generation: matchedGame.generation,
      versionGroup: matchedGame.versionGroup,
      battleFormat,
      ruleType,
      allowedPokemonIds,
      bannedPokemonIds,
    },
  };
}

/**
 * Faz o parse e valida um JSON colado ou carregado de arquivo.
 * Aceita o envelope padrão, um array de regulações ou um objeto único.
 */
export function parseImportedRegulationsJson(rawText: string): ParseRegulationResult {
  if (!rawText.trim()) {
    return { success: false, error: 'Cole o conteúdo JSON ou selecione um arquivo.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { success: false, error: 'Arquivo inválido: o conteúdo não é um JSON bem formatado.' };
  }

  let candidates: unknown[];

  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Record<string, unknown>).regulations)
  ) {
    candidates = (parsed as { regulations: unknown[] }).regulations;
  } else if (parsed && typeof parsed === 'object') {
    candidates = [parsed];
  } else {
    return { success: false, error: 'Estrutura de regulação não reconhecida.' };
  }

  if (candidates.length === 0) {
    return { success: false, error: 'Nenhuma regulação encontrada no arquivo.' };
  }

  const validated: PortableRegulationInput[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const result = validateSingleRegulation(candidates[i], i);
    if (!result.ok) {
      return { success: false, error: result.error };
    }
    validated.push(result.value);
  }

  return { success: true, regulations: validated };
}
