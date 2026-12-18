import showdownPkg from 'pokemon-showdown';
import {
  buildMemberPreview,
  getBuildForMember,
  getCuratedShopMovesForMember,
  getEvolutionLine,
  getLegalAbilitiesForSpecies,
  getStageBranches,
  isAbilityLegalForSpecies,
  resolveStageFromLine,
  ROGUELIKE_EVOLUTION_LINES,
  sanitizeCustomMovesForStage,
  TOWER_SHOP_COSTS,
  TOWER_SHOP_STOCK_SIZE,
} from './roguelikeTowerEngine.js';

const { Dex } = showdownPkg;

// ======================================================
// CATÁLOGO & MOTOR DE AUGMENTS DA TORRE PvE (MODO DE CARTAS TÁTICAS)
// 3 escolhas por run: Andares 1, 5 e 10 (Andar 1 obrigatório antes da 1ª luta)
// Chefes Marco com Augment visível antes: Andares 5, 10 e 15
// ======================================================

export const TOWER_MODES = ['classic', 'augments'];
export const PLAYER_AUGMENT_FLOORS = [1, 5, 10];
export const BOSS_AUGMENT_FLOORS = [5, 10, 15];
export const AUGMENT_BASE_LEVEL = 50;

export const AUGMENT_TIER_LABELS = {
  silver: 'Prata',
  gold: 'Ouro',
  prismatic: 'Prismático',
};

export const AUGMENT_CATEGORY_LABELS = {
  economy: 'Economia e Loja',
  team: 'Equipe e Evolução',
  risk: 'Risco e Recompensa',
};

function createSeededRng(seedInput) {
  let state = (Number(seedInput) >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(text) {
  let h = 2166136261;
  const str = String(text || 'gls-augments');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const PLAYER_AUGMENT_CATALOG = [
  // ================= ECONOMIA E LOJA (8) =================
  {
    id: 'bolsa-de-viagem',
    name: 'Bolsa de Viagem',
    tier: 'silver',
    category: 'economy',
    icon: 'coins',
    summary: '+120 moedas imediatas',
    description: 'Receba 120 moedas agora mesmo para investir assim que a Loja da Torre abrir.',
    drawback: null,
    conflictsWith: [],
    effects: { instantCoins: 120 },
  },
  {
    id: 'clube-de-desconto',
    name: 'Clube de Desconto',
    tier: 'silver',
    category: 'economy',
    icon: 'percent',
    summary: '25% de desconto na Loja',
    description: 'Todos os serviços da Loja da Torre (itens, golpes e habilidades) custam 25% menos até o fim da run.',
    drawback: null,
    conflictsWith: [],
    effects: { shopDiscountPct: 25 },
  },
  {
    id: 'vitrine-expandida',
    name: 'Vitrine Expandida',
    tier: 'silver',
    category: 'economy',
    icon: 'store',
    summary: '14 itens na Loja + 1 reroll grátis/andar',
    description: 'Amplia a vitrine aleatória da Loja de 9 para 14 itens competitivos e libera 1 atualização gratuita por andar.',
    drawback: null,
    conflictsWith: ['pacto-de-ferro', 'tudo-ou-nada'],
    effects: { shopStockSize: 14, freeShopRerollsPerFloor: 1 },
  },
  {
    id: 'juros-compostos',
    name: 'Juros Compostos',
    tier: 'gold',
    category: 'economy',
    icon: 'trending-up',
    summary: '+15% de juros por vitória (máx. +90)',
    description: 'Ao vencer cada andar, ganhe 15% de juros extras calculados sobre o seu saldo atual de moedas (até +90 por vitória).',
    drawback: null,
    conflictsWith: [],
    effects: { interestRatePct: 15, interestMaxCoins: 90 },
  },
  {
    id: 'vale-mercado',
    name: 'Vale-Mercado',
    tier: 'gold',
    category: 'economy',
    icon: 'ticket',
    summary: '1º serviço da Loja grátis por andar',
    description: 'A primeira compra em cada visita à Loja (item, golpe ou habilidade) sai completamente de graça.',
    drawback: null,
    conflictsWith: [],
    effects: { freeAnyShopServicePerFloor: 1 },
  },
  {
    id: 'fornecedor-de-elite',
    name: 'Fornecedor de Elite',
    tier: 'gold',
    category: 'economy',
    icon: 'package',
    summary: '+100 moedas e -40% em itens e habilidades',
    description: 'Concede 100 moedas imediatas e reduz em 40% o custo de trocar itens e habilidades na Loja.',
    drawback: null,
    conflictsWith: ['tudo-ou-nada'],
    effects: { instantCoins: 100, itemAbilityDiscountPct: 40 },
  },
  {
    id: 'tesouro-da-torre',
    name: 'Tesouro da Torre',
    tier: 'prismatic',
    category: 'economy',
    icon: 'gem',
    summary: '+350 moedas agora e +50% moedas por vitória',
    description: 'Injeta 350 moedas imediatas no seu saldo e aumenta em 50% todas as recompensas em moedas até o topo da Torre.',
    drawback: null,
    conflictsWith: [],
    effects: { instantCoins: 350, coinsBonusPct: 50 },
  },
  {
    id: 'cartao-black',
    name: 'Cartão Black',
    tier: 'prismatic',
    category: 'economy',
    icon: 'crown',
    summary: '50% OFF na Loja, 15 itens e 2 rerolls/andar',
    description: 'Desconto permanente de 50% em toda a Loja da Torre, vitrine ampliada para 15 itens e 2 atualizações grátis por andar.',
    drawback: null,
    conflictsWith: ['pacto-de-ferro', 'tudo-ou-nada'],
    effects: { shopDiscountPct: 50, shopStockSize: 15, freeShopRerollsPerFloor: 2 },
  },

  // ================= EQUIPE E EVOLUÇÃO (8) =================
  {
    id: 'pedra-precoce',
    name: 'Pedra Precoce',
    tier: 'silver',
    category: 'team',
    icon: 'sparkles',
    summary: 'Evolui +1 estágio agora e forma final no Andar 5',
    description: 'Evolui toda a equipe atual em 1 estágio imediatamente e antecipa a evolução final automática do Andar 7 para o Andar 5.',
    drawback: null,
    conflictsWith: ['forma-suprema', 'ascensao-perigosa'],
    effects: { instantEvolveSteps: 1, forceFinalEvolutionFloor: 5 },
  },
  {
    id: 'olheiro-de-talentos',
    name: 'Olheiro de Talentos',
    tier: 'silver',
    category: 'team',
    icon: 'users',
    summary: 'Recrutamento com 4 opções por vitória',
    description: 'Passa a oferecer 4 Pokémon no draft de recrutamento pós-vitória em vez de 3, ampliando a sinergia do elenco.',
    drawback: null,
    conflictsWith: ['ascensao-perigosa', 'escolha-estreita'],
    effects: { recruitCountDelta: 1 },
  },
  {
    id: 'tutor-de-cobertura',
    name: 'Tutor de Cobertura',
    tier: 'silver',
    category: 'team',
    icon: 'wand',
    summary: 'Golpe de cobertura no líder + 1 golpe grátis/andar',
    description: 'Ensina imediatamente um golpe competitivo de cobertura ao seu líder e libera 1 troca de golpe gratuita por andar na Loja.',
    drawback: null,
    conflictsWith: [],
    effects: { instantLeaderCoverageMove: true, freeMoveSwapPerFloor: 1 },
  },
  {
    id: 'despertar-de-habilidade',
    name: 'Despertar de Habilidade',
    tier: 'gold',
    category: 'team',
    icon: 'zap',
    summary: 'Otimiza habilidades agora + troca grátis na Loja',
    description: 'Atualiza imediatamente as habilidades da equipe atual para suas melhores opções competitivas e zera o custo de troca de habilidades na Loja.',
    drawback: null,
    conflictsWith: [],
    effects: { instantOptimizeAbilities: true, freeAbilitySwap: true },
  },
  {
    id: 'evolucao-instantanea',
    name: 'Evolução Instantânea',
    tier: 'gold',
    category: 'team',
    icon: 'arrow-up-circle',
    summary: 'Evolui +1 estágio agora e recrutas chegam evoluídos',
    description: 'Evolui toda a equipe atual em 1 estágio imediatamente e faz todos os recrutamentos futuros chegarem 1 estágio acima.',
    drawback: null,
    conflictsWith: ['forma-suprema', 'ascensao-perigosa'],
    effects: { instantEvolveSteps: 1, recruitStageBoost: 1 },
  },
  {
    id: 'arsenal-pronto',
    name: 'Arsenal Pronto',
    tier: 'gold',
    category: 'team',
    icon: 'shield',
    summary: 'Equipa até 3 itens competitivos agora',
    description: 'Equipa imediatamente até 3 Pokémon da sua equipe com itens competitivos de alto impacto (Life Orb, Choice Scarf, Leftovers, Focus Sash, Clear Amulet).',
    drawback: null,
    conflictsWith: [],
    effects: { instantEliteItemsCount: 3 },
  },
  {
    id: 'forma-suprema',
    name: 'Forma Suprema',
    tier: 'prismatic',
    category: 'team',
    icon: 'flame',
    summary: '100% estágio final agora e nos recrutamentos',
    description: 'Evolui imediatamente toda a sua equipe para o estágio final máximo e faz todos os recrutamentos futuros virem exclusivamente em forma final.',
    drawback: null,
    conflictsWith: ['pedra-precoce', 'evolucao-instantanea'],
    effects: { instantEvolveFinal: true, recruitForceFinal: true, forceFinalEvolutionFloor: 1 },
  },
  {
    id: 'draft-de-campeao',
    name: 'Draft de Campeão',
    tier: 'prismatic',
    category: 'team',
    icon: 'trophy',
    summary: '5 opções de recruta, +2 níveis nos recrutas e 1 reroll',
    description: 'Expande o recrutamento pós-vitória para 5 Pokémon, entrega recrutamentos com +2 níveis individuais extras e libera 1 reroll gratuito no draft de recrutamento.',
    drawback: null,
    conflictsWith: ['ascensao-perigosa', 'escolha-estreita'],
    effects: { recruitCountDelta: 2, recruitBonusLevel: 2, freeRecruitRerollsPerFloor: 1 },
  },

  // ================= RISCO E RECOMPENSA (8) =================
  {
    id: 'pacto-de-ferro',
    name: 'Pacto de Ferro',
    tier: 'silver',
    category: 'risk',
    icon: 'scale',
    summary: '+180 moedas agora e +40% moedas por vitória',
    description: 'Receba 180 moedas imediatamente e ganhe 40% a mais de moedas em cada vitória na Torre.',
    drawback: 'Vitrine de itens da Loja reduzida de 9 para apenas 4 itens por andar.',
    conflictsWith: ['vitrine-expandida', 'cartao-black', 'tudo-ou-nada'],
    effects: { instantCoins: 180, coinsBonusPct: 40, shopStockCap: 4 },
  },
  {
    id: 'treino-espartano',
    name: 'Treino Espartano',
    tier: 'silver',
    category: 'risk',
    icon: 'swords',
    summary: '+2 níveis para toda a sua equipe',
    description: 'Todos os seus Pokémon entram em campo com +2 níveis acima do padrão (ex.: Nv. 52 já no Andar 1).',
    drawback: 'Você recebe 25% menos moedas por vitória pelo resto da escalada.',
    conflictsWith: [],
    effects: { playerLevelBonus: 2, coinsBonusPct: -25 },
  },
  {
    id: 'escolha-estreita',
    name: 'Escolha Estreita',
    tier: 'gold',
    category: 'risk',
    icon: 'git-branch',
    summary: 'Evolui +1 estágio agora + 120 moedas',
    description: 'Evolui toda a equipe atual em 1 estágio imediatamente e adiciona 120 moedas ao seu saldo.',
    drawback: 'Recrutamento pós-vitória oferece apenas 2 opções de Pokémon em vez de 3.',
    conflictsWith: ['olheiro-de-talentos', 'draft-de-campeao', 'ascensao-perigosa'],
    effects: { instantEvolveSteps: 1, instantCoins: 120, recruitCountDelta: -1 },
  },
  {
    id: 'tudo-ou-nada',
    name: 'Tudo ou Nada',
    tier: 'gold',
    category: 'risk',
    icon: 'flame',
    summary: '+3 níveis na equipe + 3 itens competitivos agora',
    description: 'Sua equipe ganha +3 níveis permanentes e equipa imediatamente até 3 itens competitivos de topo.',
    drawback: 'A aba de troca de itens da Loja da Torre fica bloqueada pelo resto da run.',
    conflictsWith: ['vitrine-expandida', 'cartao-black', 'fornecedor-de-elite', 'pacto-de-ferro', 'aposta-maxima'],
    effects: { playerLevelBonus: 3, instantEliteItemsCount: 3, itemShopBlocked: true },
  },
  {
    id: 'troca-equivalente',
    name: 'Troca Equivalente',
    tier: 'gold',
    category: 'risk',
    icon: 'repeat',
    summary: 'Recruta 1 Pokémon em estágio final agora',
    description: 'Adiciona imediatamente um Pokémon de alto impacto já em estágio final à sua equipe (substitui o membro de menor estágio se já tiver 6).',
    drawback: 'Zera seu saldo atual de moedas e reduz em 40% as moedas ganhas nos próximos 4 andares.',
    conflictsWith: ['ascensao-perigosa'],
    effects: { instantFinalAce: true, zeroCoinsNow: true, coinPenaltyFloors: 4, coinPenaltyPct: 40 },
  },
  {
    id: 'contrabando-da-torre',
    name: 'Contrabando da Torre',
    tier: 'prismatic',
    category: 'risk',
    icon: 'alert-triangle',
    summary: '60% OFF na Loja + 200 moedas imediatas',
    description: 'Desconto permanente de 60% em toda a Loja da Torre e bônus imediato de 200 moedas.',
    drawback: 'Todos os oponentes futuros da Torre entram com +2 níveis extras.',
    conflictsWith: [],
    effects: { shopDiscountPct: 60, instantCoins: 200, enemyLevelBonus: 2 },
  },
  {
    id: 'ascensao-perigosa',
    name: 'Ascensão Perigosa',
    tier: 'prismatic',
    category: 'risk',
    icon: 'zap',
    summary: '+4 níveis e forma final imediata em toda a equipe',
    description: 'Toda a sua equipe atinge o estágio final agora e sobe +4 níveis permanentes para dominar as lutas.',
    drawback: 'Recrutamentos pós-vitória ficam bloqueados pelo resto da run (vença com o elenco atual + Loja).',
    conflictsWith: ['olheiro-de-talentos', 'draft-de-campeao', 'escolha-estreita', 'troca-equivalente'],
    effects: {
      playerLevelBonus: 4,
      instantEvolveFinal: true,
      forceFinalEvolutionFloor: 1,
      recruitBlocked: true,
    },
  },
  {
    id: 'aposta-maxima',
    name: 'Aposta Máxima',
    tier: 'prismatic',
    category: 'risk',
    icon: 'crown',
    summary: '2x moedas por vitória + 1 item grátis por andar',
    description: 'Dobra (+100%) todas as moedas ganhas por vitória e concede 1 troca de item gratuita na Loja a cada andar.',
    drawback: 'Chefes Marco (andares 5, 10 e 15) ganham +3 níveis extras além do Augment de Chefe.',
    conflictsWith: ['tudo-ou-nada'],
    effects: { coinsBonusPct: 100, freeItemSwapPerFloor: 1, milestoneBossExtraLevelBonus: 3 },
  },
];

export const PLAYER_AUGMENT_BY_ID = new Map(PLAYER_AUGMENT_CATALOG.map((a) => [a.id, a]));

// ======================================================
// AUGMENTS DE CHEFE MARCO (ANDARES 5, 10 E 15)
// Determinísticos por ciclo diário + andar, visíveis antes da luta
// ======================================================

export const BOSS_AUGMENT_CATALOG = [
  {
    id: 'boss-veterano-arena',
    name: 'Veterano de Arena',
    allowedFloors: [5, 10, 15],
    icon: 'swords',
    summaryForFloor: (floor) => (floor >= 15 ? 'Time do Chefe em +3 níveis' : 'Time do Chefe em +2 níveis'),
    descriptionForFloor: (floor) =>
      floor >= 15
        ? 'Todos os Pokémon do Chefe Final entram em campo com +3 níveis acima do padrão.'
        : 'Todos os Pokémon deste Chefe Marco entram em campo com +2 níveis acima do padrão.',
    effectsForFloor: (floor) => ({ bossLevelBonus: floor >= 15 ? 3 : 2 }),
  },
  {
    id: 'boss-arsenal-competitivo',
    name: 'Arsenal Competitivo',
    allowedFloors: [5, 10, 15],
    icon: 'package',
    summaryForFloor: () => 'Itens competitivos de topo em toda a equipe',
    descriptionForFloor: () =>
      'Todo o elenco do Chefe Marco equipa itens competitivos de elite sem repetições (Life Orb, Choice Scarf, Clear Amulet, Focus Sash, Leftovers, Assault Vest).',
    effectsForFloor: () => ({ bossEliteItems: true }),
  },
  {
    id: 'boss-evolucao-antecipada',
    name: 'Evolução Antecipada',
    allowedFloors: [5],
    icon: 'sparkles',
    summaryForFloor: () => '4 Pokémon em estágio final no Andar 5',
    descriptionForFloor: () =>
      'O Chefe do Andar 5 quebra a curva inicial e traz 4 Pokémon já totalmente evoluídos antes do Andar 7.',
    effectsForFloor: () => ({ bossEarlyFinalCount: 4 }),
  },
  {
    id: 'boss-habilidades-otimizadas',
    name: 'Habilidades Otimizadas',
    allowedFloors: [5, 10, 15],
    icon: 'zap',
    summaryForFloor: () => 'Habilidades competitivas máximas (incl. HA)',
    descriptionForFloor: () =>
      'Cada Pokémon do Chefe Marco entra com sua habilidade competitiva mais forte (incluindo Habilidades Ocultas).',
    effectsForFloor: () => ({ bossOptimalAbilities: true }),
  },
  {
    id: 'boss-cobertura-cirurgica',
    name: 'Cobertura Cirúrgica',
    allowedFloors: [5, 10, 15],
    icon: 'shield',
    summaryForFloor: () => 'Moveset agressivo com golpes extras de cobertura',
    descriptionForFloor: () =>
      'O Chefe Marco substitui opções passivas por golpes ofensivos de cobertura contra fraquezas comuns (mantendo zero Protect).',
    effectsForFloor: () => ({ bossCoverageMoves: true }),
  },
  {
    id: 'boss-guarda-de-elite',
    name: 'Guarda de Elite',
    allowedFloors: [10, 15],
    icon: 'crown',
    summaryForFloor: () => '+2 níveis e itens defensivos/sustentação',
    descriptionForFloor: () =>
      'Combina +2 níveis para todo o elenco do Chefe Marco com itens de sustentação e resistência (Leftovers, Rocky Helmet, Sitrus Berry, Clear Amulet).',
    effectsForFloor: () => ({ bossLevelBonus: 2, bossDefensiveItems: true }),
  },
];

export const BOSS_AUGMENT_BY_ID = new Map(BOSS_AUGMENT_CATALOG.map((b) => [b.id, b]));

export function getPlayerAugmentById(id) {
  return PLAYER_AUGMENT_BY_ID.get(String(id || '')) || null;
}

export function serializePlayerAugment(aug, chosenFloor = null) {
  if (!aug) return null;
  return {
    id: aug.id,
    name: aug.name,
    tier: aug.tier,
    tierLabel: AUGMENT_TIER_LABELS[aug.tier] || aug.tier,
    category: aug.category,
    categoryLabel: AUGMENT_CATEGORY_LABELS[aug.category] || aug.category,
    icon: aug.icon || 'sparkles',
    summary: aug.summary,
    description: aug.description,
    drawback: aug.drawback || null,
    chosenFloor: typeof chosenFloor === 'number' ? chosenFloor : null,
  };
}

export function getBossAugmentForFloor({ floorNumber, cycleKey }) {
  const floor = Number(floorNumber) || 1;
  if (!BOSS_AUGMENT_FLOORS.includes(floor)) return null;
  const eligible = BOSS_AUGMENT_CATALOG.filter((b) => b.allowedFloors.includes(floor));
  if (eligible.length === 0) return null;

  const rng = createSeededRng(hashSeed(`boss-augment:${cycleKey}:f${floor}`));
  const picked = eligible[Math.floor(rng() * eligible.length)] || eligible[0];
  return {
    id: picked.id,
    floor,
    name: picked.name,
    icon: picked.icon,
    summary: picked.summaryForFloor(floor),
    description: picked.descriptionForFloor(floor),
    effects: picked.effectsForFloor(floor),
  };
}

export function rollAugmentTierForFloor({ floorNumber, seedKey }) {
  const floor = Number(floorNumber) || 1;
  const rng = createSeededRng(hashSeed(`augment-tier:${seedKey}:f${floor}`));
  const r = rng();
  if (floor <= 1) {
    return r < 0.65 ? 'silver' : 'gold';
  }
  if (floor <= 5) {
    return r < 0.65 ? 'gold' : 'prismatic';
  }
  return r < 0.5 ? 'gold' : 'prismatic';
}

export function getEligibleAugmentsForDraft({
  tier,
  activeAugmentIds = [],
  excludeIds = [],
}) {
  const activeSet = new Set(activeAugmentIds);
  const excludeSet = new Set([...activeAugmentIds, ...excludeIds]);

  const activeConflicts = new Set();
  for (const id of activeSet) {
    const aug = PLAYER_AUGMENT_BY_ID.get(id);
    if (!aug) continue;
    for (const c of aug.conflictsWith || []) {
      activeConflicts.add(c);
    }
  }

  return PLAYER_AUGMENT_CATALOG.filter((aug) => {
    if (aug.tier !== tier) return false;
    if (excludeSet.has(aug.id)) return false;
    if (activeConflicts.has(aug.id)) return false;
    if ((aug.conflictsWith || []).some((c) => activeSet.has(c))) return false;
    return true;
  });
}

export function rollAugmentDraftForFloor({
  floorNumber,
  runId,
  userId,
  activeAugmentIds = [],
  forcedTier = null,
}) {
  const floor = Number(floorNumber) || 1;
  const seedKey = `${userId || 'u'}:${runId || 'r'}:aug-f${floor}`;
  const tier = forcedTier && AUGMENT_TIER_LABELS[forcedTier]
    ? forcedTier
    : rollAugmentTierForFloor({ floorNumber: floor, seedKey });

  let pool = getEligibleAugmentsForDraft({ tier, activeAugmentIds });
  // Fallback seguro se conflitos esgotarem um tier específico
  if (pool.length < 3) {
    const fallbackTier = tier === 'prismatic' ? 'gold' : tier === 'silver' ? 'gold' : 'silver';
    const extra = getEligibleAugmentsForDraft({
      tier: fallbackTier,
      activeAugmentIds,
      excludeIds: pool.map((a) => a.id),
    });
    pool = [...pool, ...extra];
  }

  const rng = createSeededRng(hashSeed(`augment-roll:${seedKey}:${tier}`));
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Prioriza oferecer diversidade entre as 3 categorias (Economia, Equipe, Risco)
  const chosen = [];
  const usedIds = new Set();
  const categoriesOrder = ['economy', 'team', 'risk'].sort(() => rng() - 0.5);
  for (const cat of categoriesOrder) {
    if (chosen.length >= 3) break;
    const match = shuffled.find((a) => a.category === cat && !usedIds.has(a.id));
    if (match) {
      chosen.push(match);
      usedIds.add(match.id);
    }
  }
  for (const a of shuffled) {
    if (chosen.length >= 3) break;
    if (!usedIds.has(a.id)) {
      chosen.push(a);
      usedIds.add(a.id);
    }
  }

  const optionIds = chosen.slice(0, 3).map((a) => a.id);
  return {
    floor,
    tier,
    optionIds,
    rerolledSlots: [false, false, false],
    seenIds: optionIds.slice(),
  };
}

export function rerollAugmentDraftSlot({
  draft,
  slotIndex,
  activeAugmentIds = [],
  seedKey = '',
}) {
  if (!draft || !Array.isArray(draft.optionIds)) {
    throw new Error('Nenhuma seleção de Augment pendente.');
  }
  const idx = Number(slotIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= draft.optionIds.length) {
    throw new Error('Slot de carta inválido para trocar.');
  }
  const rerolledSlots = Array.isArray(draft.rerolledSlots)
    ? draft.rerolledSlots.slice(0, 3)
    : [false, false, false];
  if (rerolledSlots[idx]) {
    throw new Error('Esta carta já usou o reroll gratuito desta etapa.');
  }

  const excludeIds = Array.from(
    new Set([...(draft.seenIds || []), ...(draft.optionIds || [])])
  );
  let candidates = getEligibleAugmentsForDraft({
    tier: draft.tier,
    activeAugmentIds,
    excludeIds,
  });

  // Se todas do mesmo tier já apareceram, libera do mesmo tier excluindo apenas as 3 visíveis atuais
  if (candidates.length === 0) {
    candidates = getEligibleAugmentsForDraft({
      tier: draft.tier,
      activeAugmentIds,
      excludeIds: draft.optionIds,
    });
  }
  // Fallback para outro tier se ainda assim faltar
  if (candidates.length === 0) {
    const altTier = draft.tier === 'prismatic' ? 'gold' : 'gold';
    candidates = getEligibleAugmentsForDraft({
      tier: altTier,
      activeAugmentIds,
      excludeIds: draft.optionIds,
    });
  }
  if (candidates.length === 0) {
    throw new Error('Não há mais cartas alternativas disponíveis para este slot.');
  }

  const rng = createSeededRng(
    hashSeed(`augment-reroll:${seedKey}:f${draft.floor}:s${idx}:${excludeIds.length}`)
  );
  const replacement = candidates[Math.floor(rng() * candidates.length)] || candidates[0];

  const nextOptionIds = draft.optionIds.slice();
  nextOptionIds[idx] = replacement.id;
  rerolledSlots[idx] = true;
  const nextSeenIds = Array.from(new Set([...(draft.seenIds || []), replacement.id]));

  return {
    ...draft,
    optionIds: nextOptionIds,
    rerolledSlots,
    seenIds: nextSeenIds,
  };
}

export function computeAugmentModifiers(run) {
  const isAugmentsMode = run?.towerMode === 'augments';
  const activeEntries = isAugmentsMode && Array.isArray(run?.activeAugments)
    ? run.activeAugments
    : [];
  const runtime = run?.augmentRuntime || {};

  let shopDiscountPct = 0;
  let itemAbilityDiscountPct = 0;
  let freeAbilitySwap = false;
  let shopStockSize = TOWER_SHOP_STOCK_SIZE;
  let shopStockCap = null;
  let freeShopRerollsPerFloor = 0;
  let freeAnyShopServicePerFloor = 0;
  let freeMoveSwapPerFloor = 0;
  let freeItemSwapPerFloor = 0;
  let coinsBonusPct = 0;
  let interestRatePct = 0;
  let interestMaxCoins = 0;
  let recruitCountDelta = 0;
  let recruitStageBoost = 0;
  let recruitForceFinal = false;
  let recruitBonusLevel = 0;
  let freeRecruitRerollsPerFloor = 0;
  let forceFinalEvolutionFloor = 7;
  let playerLevelBonus = 0;
  let enemyLevelBonus = 0;
  let milestoneBossExtraLevelBonus = 0;
  let itemShopBlocked = false;
  let itemShopBlockedBy = null;
  let recruitBlocked = false;
  let recruitBlockedBy = null;

  for (const entry of activeEntries) {
    const aug = PLAYER_AUGMENT_BY_ID.get(entry.id);
    if (!aug) continue;
    const fx = aug.effects || {};

    if (fx.shopDiscountPct) shopDiscountPct += fx.shopDiscountPct;
    if (fx.itemAbilityDiscountPct) itemAbilityDiscountPct += fx.itemAbilityDiscountPct;
    if (fx.freeAbilitySwap) freeAbilitySwap = true;
    if (fx.shopStockSize) shopStockSize = Math.max(shopStockSize, fx.shopStockSize);
    if (fx.shopStockCap) {
      shopStockCap = shopStockCap === null ? fx.shopStockCap : Math.min(shopStockCap, fx.shopStockCap);
    }
    if (fx.freeShopRerollsPerFloor) freeShopRerollsPerFloor += fx.freeShopRerollsPerFloor;
    if (fx.freeAnyShopServicePerFloor) freeAnyShopServicePerFloor += fx.freeAnyShopServicePerFloor;
    if (fx.freeMoveSwapPerFloor) freeMoveSwapPerFloor += fx.freeMoveSwapPerFloor;
    if (fx.freeItemSwapPerFloor) freeItemSwapPerFloor += fx.freeItemSwapPerFloor;
    if (fx.coinsBonusPct) coinsBonusPct += fx.coinsBonusPct;
    if (fx.interestRatePct) {
      interestRatePct = Math.max(interestRatePct, fx.interestRatePct);
      interestMaxCoins = Math.max(interestMaxCoins, fx.interestMaxCoins || 90);
    }
    if (fx.recruitCountDelta) recruitCountDelta += fx.recruitCountDelta;
    if (fx.recruitStageBoost) recruitStageBoost += fx.recruitStageBoost;
    if (fx.recruitForceFinal) recruitForceFinal = true;
    if (fx.recruitBonusLevel) recruitBonusLevel += fx.recruitBonusLevel;
    if (fx.freeRecruitRerollsPerFloor) freeRecruitRerollsPerFloor += fx.freeRecruitRerollsPerFloor;
    if (fx.forceFinalEvolutionFloor) {
      forceFinalEvolutionFloor = Math.min(forceFinalEvolutionFloor, fx.forceFinalEvolutionFloor);
    }
    if (fx.playerLevelBonus) playerLevelBonus += fx.playerLevelBonus;
    if (fx.enemyLevelBonus) enemyLevelBonus += fx.enemyLevelBonus;
    if (fx.milestoneBossExtraLevelBonus) {
      milestoneBossExtraLevelBonus += fx.milestoneBossExtraLevelBonus;
    }
    if (fx.itemShopBlocked) {
      itemShopBlocked = true;
      itemShopBlockedBy = aug.name;
    }
    if (fx.recruitBlocked) {
      recruitBlocked = true;
      recruitBlockedBy = aug.name;
    }
  }

  const coinPenaltyFloorsLeft = Math.max(0, Number(runtime.coinPenaltyFloorsLeft) || 0);
  if (coinPenaltyFloorsLeft > 0) {
    coinsBonusPct -= Math.max(0, Number(runtime.coinPenaltyPct) || 40);
  }

  const effectiveShopDiscountPct = Math.min(75, Math.max(0, shopDiscountPct));
  const effectiveItemAbilityDiscountPct = Math.min(
    75,
    Math.max(0, effectiveShopDiscountPct + itemAbilityDiscountPct)
  );
  const effectiveStockSize =
    shopStockCap !== null ? Math.min(shopStockSize, shopStockCap) : shopStockSize;
  const effectiveRecruitCount = recruitBlocked
    ? 0
    : Math.max(2, Math.min(5, 3 + recruitCountDelta));
  const coinsMultiplier = Math.max(0.25, 1 + coinsBonusPct / 100);

  const floorFloorKey = Math.max(1, Number(run?.currentFloor) || 1);
  const floorUsage =
    runtime.floorUsage && runtime.floorUsage.floor === floorFloorKey
      ? runtime.floorUsage
      : {
          floor: floorFloorKey,
          shopRerollsUsed: 0,
          freeAnyUsed: 0,
          freeMoveUsed: 0,
          freeItemUsed: 0,
          recruitRerollsUsed: 0,
        };

  const freeShopRerollsRemaining = Math.max(
    0,
    freeShopRerollsPerFloor - (Number(floorUsage.shopRerollsUsed) || 0)
  );
  const freeAnyShopRemaining = Math.max(
    0,
    freeAnyShopServicePerFloor - (Number(floorUsage.freeAnyUsed) || 0)
  );
  const freeMoveSwapRemaining = Math.max(
    0,
    freeMoveSwapPerFloor - (Number(floorUsage.freeMoveUsed) || 0)
  );
  const freeItemSwapRemaining = itemShopBlocked
    ? 0
    : Math.max(0, freeItemSwapPerFloor - (Number(floorUsage.freeItemUsed) || 0));
  const freeRecruitRerollsRemaining = recruitBlocked
    ? 0
    : Math.max(0, freeRecruitRerollsPerFloor - (Number(floorUsage.recruitRerollsUsed) || 0));

  const discountedItemCost = Math.round(
    TOWER_SHOP_COSTS.itemSwap * (1 - effectiveItemAbilityDiscountPct / 100)
  );
  const discountedMoveCost = Math.round(
    TOWER_SHOP_COSTS.moveSwap * (1 - effectiveShopDiscountPct / 100)
  );
  const discountedAbilityCost = freeAbilitySwap
    ? 0
    : Math.round(TOWER_SHOP_COSTS.abilitySwap * (1 - effectiveItemAbilityDiscountPct / 100));

  const itemCost = freeItemSwapRemaining > 0 || freeAnyShopRemaining > 0 ? 0 : discountedItemCost;
  const moveCost = freeMoveSwapRemaining > 0 || freeAnyShopRemaining > 0 ? 0 : discountedMoveCost;
  const abilityCost = freeAbilitySwap || freeAnyShopRemaining > 0 ? 0 : discountedAbilityCost;

  return {
    isAugmentsMode,
    shopDiscountPct: effectiveShopDiscountPct,
    itemAbilityDiscountPct: effectiveItemAbilityDiscountPct,
    freeAbilitySwap,
    shopStockSize: effectiveStockSize,
    freeShopRerollsPerFloor,
    freeShopRerollsRemaining,
    freeAnyShopRemaining,
    freeMoveSwapRemaining,
    freeItemSwapRemaining,
    freeRecruitRerollsRemaining,
    coinsMultiplier,
    coinsBonusPct,
    coinPenaltyFloorsLeft,
    interestRatePct,
    interestMaxCoins,
    recruitCount: effectiveRecruitCount,
    recruitStageBoost,
    recruitForceFinal,
    recruitBonusLevel,
    forceFinalEvolutionFloor,
    playerLevelBonus,
    enemyLevelBonus,
    milestoneBossExtraLevelBonus,
    itemShopBlocked,
    itemShopBlockedBy,
    recruitBlocked,
    recruitBlockedBy,
    shopCosts: {
      itemSwap: itemCost,
      moveSwap: moveCost,
      abilitySwap: abilityCost,
      baseItemSwap: TOWER_SHOP_COSTS.itemSwap,
      baseMoveSwap: TOWER_SHOP_COSTS.moveSwap,
      baseAbilitySwap: TOWER_SHOP_COSTS.abilitySwap,
    },
  };
}

// ======================================================
// APLICAÇÃO DE EFEITOS IMEDIATOS DE AUGMENTS
// ======================================================

const ELITE_OFFENSIVE_ITEMS_SINGLES = [
  'Life Orb',
  'Choice Scarf',
  'Leftovers',
  'Heavy-Duty Boots',
  'Focus Sash',
  'Choice Band',
  'Choice Specs',
  'Rocky Helmet',
];

const ELITE_OFFENSIVE_ITEMS_DOUBLES = [
  'Life Orb',
  'Clear Amulet',
  'Focus Sash',
  'Sitrus Berry',
  'Choice Scarf',
  'Safety Goggles',
  'Covert Cloak',
  'Leftovers',
];

const DEFENSIVE_BOSS_ITEMS = [
  'Leftovers',
  'Rocky Helmet',
  'Sitrus Berry',
  'Clear Amulet',
  'Heavy-Duty Boots',
  'Safety Goggles',
  'Covert Cloak',
  'Assault Vest',
];

const STRONG_COMPETITIVE_ABILITIES = new Set([
  'intimidate',
  'technician',
  'sharpness',
  'prankster',
  'levitate',
  'flashfire',
  'multiscale',
  'regenerator',
  'magicguard',
  'magicbounce',
  'sheerforce',
  'guts',
  'adaptability',
  'moldbreaker',
  'competitive',
  'defiant',
  'unaware',
  'thickfat',
  'rockhead',
  'ironfist',
  'reckless',
  'liquidvoice',
  'sturdy',
  'analytic',
  'voltabsorb',
  'waterabsorb',
  'drought',
  'drizzle',
  'sandstream',
  'snowwarning',
  'protean',
  'libero',
  'speedboost',
  'hugepower',
  'purepower',
  'sniper',
  'infiltrator',
  'serenegrace',
  'innerfocus',
  'skilllink',
  'weakarmor',
]);

export function pickBestCompetitiveAbility(speciesName, currentAbility = '') {
  const legal = getLegalAbilitiesForSpecies(speciesName);
  if (legal.length <= 1) return currentAbility || legal[0]?.name || '';

  let best = legal[0];
  let bestScore = -1;
  for (const ab of legal) {
    const id = Dex.toID(ab.name);
    let score = ab.isHidden ? 15 : 5;
    if (STRONG_COMPETITIVE_ABILITIES.has(id)) score += 35;
    if (Dex.toID(currentAbility) === id) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = ab;
    }
  }
  return best.name;
}

export function equipEliteItemsOnParty(party, format = 'singles', maxCount = 3, defensiveOnly = false) {
  const pool = defensiveOnly
    ? DEFENSIVE_BOSS_ITEMS
    : format === 'doubles'
      ? ELITE_OFFENSIVE_ITEMS_DOUBLES
      : ELITE_OFFENSIVE_ITEMS_SINGLES;

  const usedItems = new Set();
  for (const m of party) {
    const built = getBuildForMember(m, format);
    if (built?.item) usedItems.add(built.item);
  }

  let equipped = 0;
  const nextParty = party.map((member) => {
    if (equipped >= maxCount) return member;
    const built = getBuildForMember(member, format);
    if (!built) return member;
    const hasStatus = built.moves.some((mv) => Dex.moves.get(mv)?.category === 'Status');

    const chosen = pool.find((it) => {
      if (it === 'Assault Vest' && hasStatus) return false;
      if (it === built.item) return false;
      if (usedItems.has(it)) return false;
      return true;
    });
    if (!chosen) return member;
    usedItems.add(chosen);
    equipped += 1;
    return {
      ...member,
      customItem: chosen,
    };
  });

  return { nextParty, equippedCount: equipped };
}

export function evolvePartyImmediate({ party = [], format = 'singles', steps = 1, toFinal = false }) {
  const evolutions = [];
  const pendingBranchEvolutions = [];

  const nextParty = party.map((member, partyIndex) => {
    const line = getEvolutionLine(member.lineId);
    if (!line) return member;
    const prevStage = Math.max(0, Math.min(line.stages.length - 1, Number(member.stageIndex) || 0));
    const maxStage = line.stages.length - 1;
    if (prevStage >= maxStage) return member;

    const targetStage = toFinal ? maxStage : Math.min(maxStage, prevStage + Math.max(1, steps));
    if (targetStage <= prevStage) return member;

    const branches = getStageBranches(line, targetStage);
    const fromStageObj = resolveStageFromLine(line, prevStage, member.branchId);
    if (branches.length > 0 && !member.branchId) {
      pendingBranchEvolutions.push({
        partyIndex,
        lineId: member.lineId,
        fromSpecies: fromStageObj.species,
        targetStageIndex: targetStage,
        autoTriggeredByFloor7: Boolean(toFinal),
      });
      const interimStage = targetStage - prevStage > 1 ? targetStage - 1 : prevStage;
      return {
        ...member,
        stageIndex: interimStage,
      };
    }

    const toStageObj = resolveStageFromLine(line, targetStage, member.branchId);
    evolutions.push({
      lineId: member.lineId,
      fromSpecies: fromStageObj.species,
      toSpecies: toStageObj.species,
    });

    const isFinal = targetStage >= maxStage;
    let nextCustomItem = member.customItem || null;
    if (isFinal && nextCustomItem === 'Eviolite') {
      nextCustomItem = null;
    }
    let nextCustomMoves = member.customMoves || null;
    if (Array.isArray(nextCustomMoves) && nextCustomMoves.length === 4) {
      const targetBuild = format === 'doubles' ? toStageObj.doubles : toStageObj.singles;
      nextCustomMoves = sanitizeCustomMovesForStage(
        toStageObj.species,
        nextCustomMoves,
        targetBuild.moves
      );
    }
    const nextCustomAbility =
      member.customAbility && isAbilityLegalForSpecies(toStageObj.species, member.customAbility)
        ? member.customAbility
        : null;

    return {
      ...member,
      stageIndex: targetStage,
      customItem: nextCustomItem,
      customMoves: nextCustomMoves,
      customAbility: nextCustomAbility,
    };
  });

  return { nextParty, evolutions, pendingBranchEvolutions };
}

export function applyAugmentImmediateEffects({ run, augment, format = 'singles' }) {
  const fx = augment?.effects || {};
  const notices = [];
  let nextParty = Array.isArray(run.party) ? run.party.map((m) => ({ ...m })) : [];
  let nextCoins = Number(run.coins) || 0;
  let evolutions = Array.isArray(run.lastEvolutions) ? [...run.lastEvolutions] : [];
  let pendingBranches = Array.isArray(run.pendingBranchEvolutions)
    ? [...run.pendingBranchEvolutions]
    : [];
  const nextRuntime = {
    ...(run.augmentRuntime || {}),
  };

  if (fx.instantCoins) {
    nextCoins += fx.instantCoins;
    notices.push(`+${fx.instantCoins} moedas adicionadas`);
  }

  if (fx.zeroCoinsNow) {
    nextCoins = 0;
    nextRuntime.coinPenaltyFloorsLeft = fx.coinPenaltyFloors || 4;
    nextRuntime.coinPenaltyPct = fx.coinPenaltyPct || 40;
  }

  if (fx.instantEvolveFinal) {
    const evo = evolvePartyImmediate({ party: nextParty, format, toFinal: true });
    nextParty = evo.nextParty;
    evolutions = [...evolutions, ...evo.evolutions];
    for (const pb of evo.pendingBranchEvolutions) {
      if (!pendingBranches.some((existing) => existing.partyIndex === pb.partyIndex)) {
        pendingBranches.push(pb);
      }
    }
    if (evo.evolutions.length > 0) {
      notices.push(`${evo.evolutions.length} Pokémon evoluíram para forma final`);
    }
  } else if (fx.instantEvolveSteps) {
    const evo = evolvePartyImmediate({
      party: nextParty,
      format,
      steps: fx.instantEvolveSteps,
      toFinal: false,
    });
    nextParty = evo.nextParty;
    evolutions = [...evolutions, ...evo.evolutions];
    for (const pb of evo.pendingBranchEvolutions) {
      if (!pendingBranches.some((existing) => existing.partyIndex === pb.partyIndex)) {
        pendingBranches.push(pb);
      }
    }
    if (evo.evolutions.length > 0) {
      notices.push(`${evo.evolutions.length} Pokémon evoluíram imediatamente`);
    }
  }

  if (fx.instantFinalAce) {
    const owned = new Set(nextParty.map((m) => m.lineId));
    const rng = createSeededRng(hashSeed(`ace:${run.runId}:${run.currentFloor}:${augment.id}`));
    const candidates = ROGUELIKE_EVOLUTION_LINES.filter((l) => !owned.has(l.lineId));
    const scored = candidates.map((line) => {
      const maxIdx = line.stages.length - 1;
      const branches = getStageBranches(line, maxIdx);
      const branchId = branches.length > 0 ? branches[0].branchId : null;
      const stage = resolveStageFromLine(line, maxIdx, branchId);
      const bst = Dex.species.get(stage.species)?.bst || 500;
      return { line, maxIdx, branchId, species: stage.species, score: bst + rng() * 45 };
    });
    scored.sort((a, b) => b.score - a.score);
    const chosen = scored[0];
    if (chosen) {
      const aceMember = {
        lineId: chosen.line.lineId,
        stageIndex: chosen.maxIdx,
        branchId: chosen.branchId,
        setIndex: 0,
        battlesWon: 0,
      };
      if (nextParty.length < 6) {
        nextParty.push(aceMember);
        notices.push(`${chosen.species} (forma final) entrou na equipe`);
      } else {
        // Substitui o membro menos evoluído (ou o último)
        let replaceIdx = nextParty.length - 1;
        let lowestRatio = 2;
        nextParty.forEach((m, i) => {
          const line = getEvolutionLine(m.lineId);
          const ratio = line ? (m.stageIndex || 0) / Math.max(1, line.stages.length - 1) : 1;
          if (ratio < lowestRatio) {
            lowestRatio = ratio;
            replaceIdx = i;
          }
        });
        nextParty[replaceIdx] = aceMember;
        notices.push(`${chosen.species} (forma final) substituiu o slot #${replaceIdx + 1}`);
      }
    }
  }

  if (fx.instantLeaderCoverageMove && nextParty.length > 0) {
    const leader = { ...nextParty[0] };
    const built = getBuildForMember(leader, format);
    if (built) {
      const candidates = getCuratedShopMovesForMember(leader, format, 12);
      const hasVest = built.item === 'Assault Vest';
      const chosenMove = candidates.find((mv) => !(hasVest && mv.category === 'Status'));
      if (chosenMove) {
        const nextMoves = built.moves.slice(0, 4);
        nextMoves[Math.min(3, nextMoves.length - 1)] = chosenMove.name;
        leader.customMoves = nextMoves;
        nextParty[0] = leader;
        notices.push(`${built.stage.species} aprendeu ${chosenMove.name}`);
      }
    }
  }

  if (fx.instantOptimizeAbilities) {
    let changed = 0;
    nextParty = nextParty.map((member) => {
      const built = getBuildForMember(member, format);
      if (!built) return member;
      const bestAb = pickBestCompetitiveAbility(built.stage.species, built.ability);
      if (bestAb && Dex.toID(bestAb) !== Dex.toID(built.ability)) {
        changed += 1;
        return { ...member, customAbility: bestAb };
      }
      return member;
    });
    notices.push(
      changed > 0
        ? `${changed} habilidades otimizadas imediatamente`
        : 'Habilidades da equipe já otimizadas (trocas grátis na Loja)'
    );
  }

  if (fx.instantEliteItemsCount) {
    const res = equipEliteItemsOnParty(nextParty, format, fx.instantEliteItemsCount, false);
    nextParty = res.nextParty;
    if (res.equippedCount > 0) {
      notices.push(`${res.equippedCount} itens competitivos equipados`);
    }
  }

  return {
    nextParty,
    nextCoins,
    evolutions,
    pendingBranchEvolutions: pendingBranches,
    augmentRuntime: nextRuntime,
    notices,
  };
}

/**
 * Aplica os efeitos do Augment de Chefe Marco (andares 5, 10 e 15) diretamente sobre
 * a lista de membros da IA antes de serializar o PokéPaste e o preview.
 */
export function applyBossAugmentToMembers({
  members = [],
  bossAugment = null,
  format = 'singles',
  extraEnemyLevelBonus = 0,
}) {
  let nextMembers = members.map((m) => ({ ...m }));
  const fx = bossAugment?.effects || {};
  const totalLevelBonus = (Number(fx.bossLevelBonus) || 0) + (Number(extraEnemyLevelBonus) || 0);

  if (fx.bossEarlyFinalCount) {
    let upgraded = 0;
    nextMembers = nextMembers.map((m) => {
      if (upgraded >= fx.bossEarlyFinalCount) return m;
      const line = getEvolutionLine(m.lineId);
      if (!line) return m;
      const maxIdx = line.stages.length - 1;
      upgraded += 1;
      if ((m.stageIndex || 0) >= maxIdx) return m;
      const branches = getStageBranches(line, maxIdx);
      return {
        ...m,
        stageIndex: maxIdx,
        branchId: branches.length > 0 ? branches[0].branchId : m.branchId,
      };
    });
  }

  if (fx.bossOptimalAbilities) {
    nextMembers = nextMembers.map((m) => {
      const built = getBuildForMember(m, format, { forbidProtect: true });
      if (!built) return m;
      const bestAb = pickBestCompetitiveAbility(built.stage.species, built.ability);
      return bestAb ? { ...m, customAbility: bestAb } : m;
    });
  }

  if (fx.bossEliteItems) {
    const res = equipEliteItemsOnParty(nextMembers, format, nextMembers.length, false);
    nextMembers = res.nextParty;
  } else if (fx.bossDefensiveItems) {
    const res = equipEliteItemsOnParty(nextMembers, format, nextMembers.length, true);
    nextMembers = res.nextParty;
  }

  if (fx.bossCoverageMoves) {
    nextMembers = nextMembers.map((m) => {
      const built = getBuildForMember(m, format, { forbidProtect: true });
      if (!built) return m;
      const candidates = getCuratedShopMovesForMember(m, format, 12).filter(
        (mv) => mv.category !== 'Status' && mv.basePower >= 70
      );
      const bestMove = candidates[0];
      if (!bestMove) return m;
      const moves = built.moves.slice(0, 4);
      const statusIdx = moves.findIndex((mv) => Dex.moves.get(mv)?.category === 'Status');
      const replaceIdx = statusIdx >= 0 ? statusIdx : Math.min(3, moves.length - 1);
      moves[replaceIdx] = bestMove.name;
      return {
        ...m,
        customMoves: moves,
      };
    });
  }

  if (totalLevelBonus !== 0) {
    nextMembers = nextMembers.map((m) => ({
      ...m,
      levelOffset: (Number(m.levelOffset) || 0) + totalLevelBonus,
    }));
  }

  return {
    members: nextMembers,
    preview: nextMembers.map((m) => buildMemberPreview(m, format)).filter(Boolean),
  };
}
