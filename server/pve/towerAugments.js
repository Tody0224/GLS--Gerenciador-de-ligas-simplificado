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
    summary: '+70 moedas imediatas',
    description: 'Receba 70 moedas agora mesmo para investir assim que a Loja da Torre abrir.',
    drawback: null,
    conflictsWith: [],
    effects: { instantCoins: 70 },
  },
  {
    id: 'clube-de-desconto',
    name: 'Clube de Desconto',
    tier: 'silver',
    category: 'economy',
    icon: 'percent',
    summary: '12% de desconto na Loja',
    description: 'Todos os serviços da Loja da Torre (itens, golpes e habilidades) custam 12% menos até o fim da run.',
    drawback: null,
    conflictsWith: [],
    effects: { shopDiscountPct: 12 },
  },
  {
    id: 'vitrine-expandida',
    name: 'Vitrine Expandida',
    tier: 'silver',
    category: 'economy',
    icon: 'store',
    summary: '12 itens na Loja + 1 reroll grátis/andar',
    description: 'Amplia a vitrine aleatória da Loja de 9 para 12 itens competitivos e libera 1 atualização gratuita por andar.',
    drawback: null,
    conflictsWith: ['pacto-de-ferro', 'tudo-ou-nada'],
    effects: { shopStockSize: 12, freeShopRerollsPerFloor: 1 },
  },
  {
    id: 'juros-compostos',
    name: 'Juros Compostos',
    tier: 'gold',
    category: 'economy',
    icon: 'trending-up',
    summary: '+10% de juros por vitória (máx. +45)',
    description: 'Ao vencer cada andar, ganhe 10% de juros extras calculados sobre o seu saldo atual de moedas (até +45 por vitória).',
    drawback: null,
    conflictsWith: [],
    effects: { interestRatePct: 10, interestMaxCoins: 45 },
  },
  {
    id: 'vale-mercado',
    name: 'Vale-Mercado',
    tier: 'gold',
    category: 'economy',
    icon: 'ticket',
    summary: '1º serviço da Loja grátis por andar',
    description: 'A primeira compra em cada visita à Loja (item, golpe ou habilidade) sai de graça sem alterar diretamente os atributos de batalha.',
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
    summary: '+60 moedas e -20% em itens e habilidades',
    description: 'Concede 60 moedas imediatas e reduz em 20% o custo de trocar itens e habilidades na Loja.',
    drawback: null,
    conflictsWith: ['tudo-ou-nada'],
    effects: { instantCoins: 60, itemAbilityDiscountPct: 20 },
  },
  {
    id: 'tesouro-da-torre',
    name: 'Tesouro da Torre',
    tier: 'prismatic',
    category: 'economy',
    icon: 'gem',
    summary: '+160 moedas agora e +25% moedas por vitória',
    description: 'Injeta 160 moedas imediatas no seu saldo e aumenta em 25% todas as recompensas em moedas até o topo da Torre.',
    drawback: null,
    conflictsWith: [],
    effects: { instantCoins: 160, coinsBonusPct: 25 },
  },
  {
    id: 'cartao-black',
    name: 'Cartão Black',
    tier: 'prismatic',
    category: 'economy',
    icon: 'crown',
    summary: '25% OFF na Loja, 14 itens e 2 rerolls/andar',
    description: 'Desconto permanente de 25% em toda a Loja da Torre, vitrine ampliada para 14 itens e 2 atualizações grátis por andar.',
    drawback: null,
    conflictsWith: ['pacto-de-ferro', 'tudo-ou-nada'],
    effects: { shopDiscountPct: 25, shopStockSize: 14, freeShopRerollsPerFloor: 2 },
  },

  // ================= EQUIPE E EVOLUÇÃO (8) =================
  {
    id: 'pedra-precoce',
    name: 'Pedra Precoce',
    tier: 'silver',
    category: 'team',
    icon: 'sparkles',
    summary: 'Libera evolução final opcional no Andar 6',
    description: 'Antecipa para o Andar 6 a opção de evoluir sua equipe ao estágio final (você continua escolhendo se quer evoluir ou não).',
    drawback: null,
    conflictsWith: ['forma-suprema', 'ascensao-perigosa'],
    effects: { forceFinalEvolutionFloor: 6 },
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
    summary: '1 troca de golpe grátis por andar na Loja',
    description: 'Libera 1 troca de golpe gratuita por andar na Loja da Torre, dando mais flexibilidade tática sem alterar status de batalha.',
    drawback: null,
    conflictsWith: [],
    effects: { freeMoveSwapPerFloor: 1 },
  },
  {
    id: 'despertar-de-habilidade',
    name: 'Despertar de Habilidade',
    tier: 'gold',
    category: 'team',
    icon: 'zap',
    summary: '50% OFF em habilidades + 1 reroll grátis/andar',
    description: 'Corta pela metade o custo de trocar habilidades na Loja da Torre e libera 1 atualização gratuita da vitrine por andar.',
    drawback: null,
    conflictsWith: [],
    effects: { abilityDiscountPct: 50, freeShopRerollsPerFloor: 1 },
  },
  {
    id: 'evolucao-instantanea',
    name: 'Evolução Acelerada',
    tier: 'gold',
    category: 'team',
    icon: 'arrow-up-circle',
    summary: 'Recrutas +1 estágio e final opcional no Andar 5',
    description: 'Faz novos recrutamentos chegarem 1 estágio acima (quando possível) e libera a evolução final opcional da equipe no Andar 5.',
    drawback: null,
    conflictsWith: ['forma-suprema', 'ascensao-perigosa'],
    effects: { recruitStageBoost: 1, forceFinalEvolutionFloor: 5 },
  },
  {
    id: 'arsenal-pronto',
    name: 'Arsenal Pronto',
    tier: 'gold',
    category: 'team',
    icon: 'shield',
    summary: 'Equipa 1 item competitivo no líder agora',
    description: 'Equipa imediatamente 1 item competitivo (Life Orb, Choice Scarf, Leftovers, Clear Amulet ou Focus Sash) apenas no primeiro Pokémon disponível.',
    drawback: null,
    conflictsWith: [],
    effects: { instantEliteItemsCount: 1 },
  },
  {
    id: 'forma-suprema',
    name: 'Forma Suprema',
    tier: 'prismatic',
    category: 'team',
    icon: 'flame',
    summary: 'Líder evolui +1 estágio e final opcional no Andar 5',
    description: 'Evolui apenas o seu líder em 1 estágio agora, libera a evolução final opcional no Andar 5 e faz recrutas chegarem +1 estágio acima.',
    drawback: null,
    conflictsWith: ['pedra-precoce', 'evolucao-instantanea'],
    effects: { instantEvolveLeaderSteps: 1, recruitStageBoost: 1, forceFinalEvolutionFloor: 5 },
  },
  {
    id: 'draft-de-campeao',
    name: 'Draft de Campeão',
    tier: 'prismatic',
    category: 'team',
    icon: 'trophy',
    summary: '5 opções de recruta + 1 reroll grátis no draft',
    description: 'Expande o recrutamento pós-vitória para 5 Pokémon e libera 1 reroll gratuito por andar para encontrar a melhor sinergia.',
    drawback: null,
    conflictsWith: ['ascensao-perigosa', 'escolha-estreita'],
    effects: { recruitCountDelta: 2, freeRecruitRerollsPerFloor: 1 },
  },

  // ================= RISCO E RECOMPENSA (8) =================
  {
    id: 'pacto-de-ferro',
    name: 'Pacto de Ferro',
    tier: 'silver',
    category: 'risk',
    icon: 'scale',
    summary: '+95 moedas agora e +20% moedas por vitória',
    description: 'Receba 95 moedas imediatamente e ganhe 20% a mais de moedas em cada vitória na Torre.',
    drawback: 'Vitrine de itens da Loja reduzida de 9 para apenas 5 itens por andar.',
    conflictsWith: ['vitrine-expandida', 'cartao-black', 'tudo-ou-nada'],
    effects: { instantCoins: 95, coinsBonusPct: 20, shopStockCap: 5 },
  },
  {
    id: 'treino-espartano',
    name: 'Treino Espartano',
    tier: 'silver',
    category: 'risk',
    icon: 'swords',
    summary: '+1 nível para toda a sua equipe',
    description: 'Todos os seus Pokémon entram em campo com +1 nível acima do padrão (ex.: Nv. 51 no modo Augments).',
    drawback: 'Você recebe 20% menos moedas por vitória pelo resto da escalada.',
    conflictsWith: [],
    effects: { playerLevelBonus: 1, coinsBonusPct: -20 },
  },
  {
    id: 'escolha-estreita',
    name: 'Escolha Estreita',
    tier: 'gold',
    category: 'risk',
    icon: 'git-branch',
    summary: '+110 moedas agora e +20% moedas por vitória',
    description: 'Adiciona 110 moedas ao seu saldo agora e aumenta em 20% as recompensas em moedas por vitória.',
    drawback: 'Recrutamento pós-vitória oferece apenas 2 opções de Pokémon em vez de 3.',
    conflictsWith: ['olheiro-de-talentos', 'draft-de-campeao', 'ascensao-perigosa'],
    effects: { instantCoins: 110, coinsBonusPct: 20, recruitCountDelta: -1 },
  },
  {
    id: 'tudo-ou-nada',
    name: 'Tudo ou Nada',
    tier: 'gold',
    category: 'risk',
    icon: 'flame',
    summary: '+1 nível na equipe + 1 item competitivo agora',
    description: 'Sua equipe ganha +1 nível permanente e equipa imediatamente 1 item competitivo no líder.',
    drawback: 'A aba de troca de itens da Loja da Torre fica bloqueada pelo resto da run.',
    conflictsWith: ['vitrine-expandida', 'cartao-black', 'fornecedor-de-elite', 'pacto-de-ferro', 'aposta-maxima'],
    effects: { playerLevelBonus: 1, instantEliteItemsCount: 1, itemShopBlocked: true },
  },
  {
    id: 'troca-equivalente',
    name: 'Troca Equivalente',
    tier: 'gold',
    category: 'risk',
    icon: 'repeat',
    summary: 'Líder evolui +1 estágio + 1 golpe grátis/andar',
    description: 'Evolui imediatamente o seu líder em 1 estágio e libera 1 troca de golpe gratuita por andar na Loja.',
    drawback: 'Zera seu saldo atual de moedas e reduz em 25% as moedas ganhas nos próximos 3 andares.',
    conflictsWith: ['ascensao-perigosa'],
    effects: {
      instantEvolveLeaderSteps: 1,
      freeMoveSwapPerFloor: 1,
      zeroCoinsNow: true,
      coinPenaltyFloors: 3,
      coinPenaltyPct: 25,
    },
  },
  {
    id: 'contrabando-da-torre',
    name: 'Contrabando da Torre',
    tier: 'prismatic',
    category: 'risk',
    icon: 'alert-triangle',
    summary: '30% OFF na Loja + 110 moedas imediatas',
    description: 'Desconto permanente de 30% em toda a Loja da Torre e bônus imediato de 110 moedas.',
    drawback: 'Todos os oponentes futuros da Torre entram com +1 nível extra.',
    conflictsWith: [],
    effects: { shopDiscountPct: 30, instantCoins: 110, enemyLevelBonus: 1 },
  },
  {
    id: 'ascensao-perigosa',
    name: 'Ascensão Perigosa',
    tier: 'prismatic',
    category: 'risk',
    icon: 'zap',
    summary: '+1 nível na equipe e final opcional no Andar 4',
    description: 'Sua equipe ganha +1 nível permanente e libera a evolução final opcional a partir do Andar 4.',
    drawback: 'Recrutamentos pós-vitória ficam bloqueados pelo resto da run (vença com o elenco atual + Loja).',
    conflictsWith: ['olheiro-de-talentos', 'draft-de-campeao', 'escolha-estreita', 'troca-equivalente'],
    effects: {
      playerLevelBonus: 1,
      forceFinalEvolutionFloor: 4,
      recruitBlocked: true,
    },
  },
  {
    id: 'aposta-maxima',
    name: 'Aposta Máxima',
    tier: 'prismatic',
    category: 'risk',
    icon: 'crown',
    summary: '+45% moedas por vitória + 1 item grátis/andar',
    description: 'Aumenta em 45% todas as moedas ganhas por vitória e concede 1 troca de item gratuita na Loja a cada andar.',
    drawback: 'Chefes Marco (andares 5, 10 e 15) ganham +1 nível extra além do Augment de Chefe.',
    conflictsWith: ['tudo-ou-nada'],
    effects: { coinsBonusPct: 45, freeItemSwapPerFloor: 1, milestoneBossExtraLevelBonus: 1 },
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
    summaryForFloor: () => 'Time do Chefe em +1 nível',
    descriptionForFloor: () =>
      'Todos os Pokémon deste Chefe Marco entram em campo com +1 nível acima do padrão.',
    effectsForFloor: () => ({ bossLevelBonus: 1 }),
  },
  {
    id: 'boss-arsenal-competitivo',
    name: 'Arsenal Competitivo',
    allowedFloors: [5, 10, 15],
    icon: 'package',
    summaryForFloor: () => 'Até 2 itens competitivos no Chefe',
    descriptionForFloor: () =>
      'Até 2 Pokémon do Chefe Marco equipam itens competitivos sem repetições (Life Orb, Choice Scarf, Clear Amulet, Focus Sash, Leftovers).',
    effectsForFloor: () => ({ bossEliteItemsCount: 2 }),
  },
  {
    id: 'boss-evolucao-antecipada',
    name: 'Evolução Antecipada',
    allowedFloors: [5],
    icon: 'sparkles',
    summaryForFloor: () => '2 Pokémon em estágio final no Andar 5',
    descriptionForFloor: () =>
      'O Chefe do Andar 5 traz 2 Pokémon já totalmente evoluídos antes do Andar 7.',
    effectsForFloor: () => ({ bossEarlyFinalCount: 2 }),
  },
  {
    id: 'boss-habilidades-otimizadas',
    name: 'Habilidades Otimizadas',
    allowedFloors: [5, 10, 15],
    icon: 'zap',
    summaryForFloor: () => 'Até 2 Pokémon com habilidade competitiva',
    descriptionForFloor: () =>
      'Até 2 Pokémon do Chefe Marco entram com sua habilidade competitiva mais forte (incluindo Habilidade Oculta).',
    effectsForFloor: () => ({ bossOptimalAbilitiesLimit: 2 }),
  },
  {
    id: 'boss-cobertura-cirurgica',
    name: 'Cobertura Cirúrgica',
    allowedFloors: [5, 10, 15],
    icon: 'shield',
    summaryForFloor: () => 'Até 2 Pokémon com golpe extra de cobertura',
    descriptionForFloor: () =>
      'Até 2 Pokémon do Chefe Marco substituem uma opção passiva por um golpe ofensivo de cobertura (mantendo zero Protect).',
    effectsForFloor: () => ({ bossCoverageMovesLimit: 2 }),
  },
  {
    id: 'boss-guarda-de-elite',
    name: 'Guarda de Elite',
    allowedFloors: [10, 15],
    icon: 'crown',
    summaryForFloor: () => '+1 nível e até 2 itens defensivos',
    descriptionForFloor: () =>
      'Combina +1 nível para o Chefe Marco com até 2 itens de sustentação e resistência (Leftovers, Rocky Helmet, Sitrus Berry, Clear Amulet).',
    effectsForFloor: () => ({ bossLevelBonus: 1, bossDefensiveItemsCount: 2 }),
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
  let abilityDiscountPct = 0;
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
    if (fx.abilityDiscountPct) abilityDiscountPct += fx.abilityDiscountPct;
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
      interestMaxCoins = Math.max(interestMaxCoins, fx.interestMaxCoins || 45);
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

  // Teto defensivo para manter o equilíbrio mesmo acumulando múltiplos Augments de risco/nível
  playerLevelBonus = Math.min(2, Math.max(0, playerLevelBonus));
  enemyLevelBonus = Math.min(2, Math.max(0, enemyLevelBonus));
  milestoneBossExtraLevelBonus = Math.min(2, Math.max(0, milestoneBossExtraLevelBonus));

  const coinPenaltyFloorsLeft = Math.max(0, Number(runtime.coinPenaltyFloorsLeft) || 0);
  if (coinPenaltyFloorsLeft > 0) {
    coinsBonusPct -= Math.max(0, Number(runtime.coinPenaltyPct) || 25);
  }

  const effectiveShopDiscountPct = Math.min(45, Math.max(0, shopDiscountPct));
  const effectiveItemAbilityDiscountPct = Math.min(
    60,
    Math.max(0, effectiveShopDiscountPct + itemAbilityDiscountPct)
  );
  const effectiveAbilityDiscountPct = Math.min(
    60,
    Math.max(0, effectiveItemAbilityDiscountPct + abilityDiscountPct)
  );
  const effectiveStockSize =
    shopStockCap !== null ? Math.min(shopStockSize, shopStockCap) : shopStockSize;
  const effectiveRecruitCount = recruitBlocked
    ? 0
    : Math.max(2, Math.min(5, 3 + recruitCountDelta));
  const coinsMultiplier = Math.max(0.4, Math.min(1.8, 1 + coinsBonusPct / 100));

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
    : Math.round(TOWER_SHOP_COSTS.abilitySwap * (1 - effectiveAbilityDiscountPct / 100));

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

export function evolvePartyImmediate({
  party = [],
  format = 'singles',
  steps = 1,
  toFinal = false,
  onlyLeader = false,
}) {
  const evolutions = [];
  const pendingBranchEvolutions = [];
  let leaderEvolved = false;

  const nextParty = party.map((member, partyIndex) => {
    if (onlyLeader && leaderEvolved) return member;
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
      leaderEvolved = true;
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
    leaderEvolved = true;

    const isFinal = targetStage >= maxStage;
    let nextCustomItem = member.customItem || null;
    if (isFinal && nextCustomItem === 'Eviolite') {
      nextCustomItem = null;
    }

    // Preserva o moveset atual durante a evolução (evita trocas automáticas inesperadas)
    const prevBuild = getBuildForMember(member, format);
    const targetBuild = format === 'doubles' ? toStageObj.doubles : toStageObj.singles;
    const candidateMoves =
      Array.isArray(member.customMoves) && member.customMoves.length === 4
        ? member.customMoves
        : prevBuild?.moves || null;
    const nextCustomMoves =
      Array.isArray(candidateMoves) && candidateMoves.length === 4
        ? sanitizeCustomMovesForStage(toStageObj.species, candidateMoves, targetBuild.moves)
        : null;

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
  } else if (fx.instantEvolveLeaderSteps) {
    const evo = evolvePartyImmediate({
      party: nextParty,
      format,
      steps: fx.instantEvolveLeaderSteps,
      toFinal: false,
      onlyLeader: true,
    });
    nextParty = evo.nextParty;
    evolutions = [...evolutions, ...evo.evolutions];
    for (const pb of evo.pendingBranchEvolutions) {
      if (!pendingBranches.some((existing) => existing.partyIndex === pb.partyIndex)) {
        pendingBranches.push(pb);
      }
    }
    if (evo.evolutions.length > 0) {
      notices.push(`${evo.evolutions[0].toSpecies} evoluiu imediatamente`);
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

  const optimalAbilitiesLimit = fx.bossOptimalAbilities
    ? nextMembers.length
    : Number(fx.bossOptimalAbilitiesLimit) || 0;
  if (optimalAbilitiesLimit > 0) {
    let updated = 0;
    nextMembers = nextMembers.map((m) => {
      if (updated >= optimalAbilitiesLimit) return m;
      const built = getBuildForMember(m, format, { forbidProtect: true });
      if (!built) return m;
      const bestAb = pickBestCompetitiveAbility(built.stage.species, built.ability);
      updated += 1;
      return bestAb ? { ...m, customAbility: bestAb } : m;
    });
  }

  const eliteItemsCount = fx.bossEliteItems
    ? nextMembers.length
    : Number(fx.bossEliteItemsCount) || 0;
  const defensiveItemsCount = fx.bossDefensiveItems
    ? nextMembers.length
    : Number(fx.bossDefensiveItemsCount) || 0;
  if (eliteItemsCount > 0) {
    const res = equipEliteItemsOnParty(nextMembers, format, eliteItemsCount, false);
    nextMembers = res.nextParty;
  } else if (defensiveItemsCount > 0) {
    const res = equipEliteItemsOnParty(nextMembers, format, defensiveItemsCount, true);
    nextMembers = res.nextParty;
  }

  const coverageMovesLimit = fx.bossCoverageMoves
    ? nextMembers.length
    : Number(fx.bossCoverageMovesLimit) || 0;
  if (coverageMovesLimit > 0) {
    let updated = 0;
    nextMembers = nextMembers.map((m) => {
      if (updated >= coverageMovesLimit) return m;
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
      updated += 1;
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
