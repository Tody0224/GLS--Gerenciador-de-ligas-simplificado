import showdownPkg from 'pokemon-showdown';
import { buildExtraRoguelikeLines } from './roguelikeExtraLines.js';

const { Dex } = showdownPkg;

// ======================================================
// MOTOR ROGUELIKE DA TORRE DE CHEFES (BASE -> EVOLUÇÕES)
// Random seletivo por função/tipo + progressão evolutiva real
// ======================================================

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
  const str = String(text || 'gls-roguelike');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const LEARNSET_CACHE = new Map();

export function getLearnsetMoveIdsForSpecies(speciesName) {
  const sp = Dex.species.get(speciesName);
  if (!sp || !sp.exists) return new Set();
  if (LEARNSET_CACHE.has(sp.id)) return LEARNSET_CACHE.get(sp.id);

  const collected = new Set();
  const visited = new Set();

  const collectFromSpecies = (curr) => {
    if (!curr || !curr.exists || visited.has(curr.id)) return;
    visited.add(curr.id);

    const ls = Dex.data.Learnsets?.[curr.id]?.learnset;
    if (ls) {
      for (const [moveId, sources] of Object.entries(ls)) {
        if (moveId === 'terablast') continue;
        const mv = Dex.moves.get(moveId);
        if (!mv || !mv.exists || mv.isNonstandard || mv.isZ || mv.isMax) continue;
        if (Array.isArray(sources) && sources.some((s) => String(s).startsWith('9'))) {
          collected.add(moveId);
        }
      }
      // Fallback para espécies cujo learnset tenha poucos registros marcados como '9'
      if (collected.size < 12) {
        for (const moveId of Object.keys(ls)) {
          if (moveId === 'terablast') continue;
          const mv = Dex.moves.get(moveId);
          if (!mv || !mv.exists || mv.isNonstandard || mv.isZ || mv.isMax) continue;
          collected.add(moveId);
        }
      }
    }

    if (curr.prevo) {
      collectFromSpecies(Dex.species.get(curr.prevo));
    }
    if (curr.changesFrom && curr.changesFrom !== curr.name) {
      collectFromSpecies(Dex.species.get(curr.changesFrom));
    }
    if (curr.baseSpecies && curr.baseSpecies !== curr.name && !curr.forme?.includes('Hisui') && !curr.forme?.includes('Paldea') && !curr.forme?.includes('Galar') && !curr.forme?.includes('Alola')) {
      collectFromSpecies(Dex.species.get(curr.baseSpecies));
    }
  };

  collectFromSpecies(sp);
  LEARNSET_CACHE.set(sp.id, collected);
  return collected;
}

export function isMoveLegalForSpecies(speciesName, moveName) {
  const mv = Dex.moves.get(moveName);
  if (!mv || !mv.exists || mv.id === 'terablast' || mv.isNonstandard || mv.isZ || mv.isMax) {
    return false;
  }
  const legal = getLearnsetMoveIdsForSpecies(speciesName);
  return legal.has(mv.id);
}

const HIGH_VALUE_UTILITY_MOVES = new Set([
  'protect', 'fakeout', 'swordsdance', 'nastyplot', 'dragondance', 'calmmind', 'bulkup',
  'quiverdance', 'shellsmash', 'agility', 'tailwind', 'trickroom', 'willowisp', 'thunderwave',
  'toxic', 'encore', 'taunt', 'recover', 'roost', 'slackoff', 'synthesis', 'moonlight', 'morningsun',
  'wish', 'stealthrock', 'spikes', 'toxicspikes', 'uturn', 'voltswitch', 'flipturn', 'partingshot',
  'knockoff', 'helpinghand', 'followme', 'ragepowder', 'icywind', 'electroweb', 'snarl', 'haze',
  'clearsmog', 'trick', 'reflect', 'lightscreen', 'yawn', 'spore', 'leechseed', 'substitute',
  'rapidspin', 'defog', 'wideguard', 'quickguard', 'feint', 'detect', 'lifedew', 'shelter',
  'irondefense', 'curse', 'rest', 'sleeptalk', 'bellydrum', 'chillyreception', 'tidyup',
]);

const HIGH_VALUE_PRIORITY_OR_MULTI_MOVES = new Set([
  'extremespeed', 'bulletpunch', 'aquajet', 'iceshard', 'machpunch', 'shadowsneak', 'suckerpunch',
  'firstimpression', 'vacuumwave', 'quickattack', 'accelerock', 'jetpunch', 'waterShuriken',
  'tripleaxel', 'scaleshot', 'bulletseed', 'rockblast', 'iciclespear', 'dualwingbeat',
  'populationbomb', 'bodypress', 'foulplay', 'superfang', 'nightshade', 'seismictoss',
  'ceaselessedge', 'stoneaxe', 'dragontail', 'whirlwind',
]);

export const FORBIDDEN_COMPLEX_AI_MOVES = new Set([
  'focuspunch', 'lastresort', 'bide', 'counter', 'mirrorcoat', 'explosion',
  'selfdestruct', 'destinybond', 'perishsong', 'metronome', 'splash', 'transform',
  'sketch',
]);

function pickVerifiedAltMoves(speciesName, primaryMoves, format = 'singles', preferredCategory = null) {
  const sp = Dex.species.get(speciesName);
  if (!sp || !sp.exists) return primaryMoves.slice(0, 4);
  const legalIds = getLearnsetMoveIdsForSpecies(speciesName);
  const primaryIds = new Set(primaryMoves.map((m) => Dex.toID(m)));
  const stats = sp.baseStats || { atk: 80, spa: 80, spe: 80, hp: 80, def: 80, spd: 80 };
  const attackBias = preferredCategory || (stats.atk >= stats.spa + 10 ? 'Physical' : stats.spa >= stats.atk + 10 ? 'Special' : 'Mixed');

  const scoredCandidates = [];
  for (const moveId of legalIds) {
    if (primaryIds.has(moveId)) continue;
    const mv = Dex.moves.get(moveId);
    if (!mv || !mv.exists || mv.isNonstandard || mv.id === 'terablast' || FORBIDDEN_COMPLEX_AI_MOVES.has(mv.id)) continue;
    // Evita golpes ruins/inconsistentes
    if (mv.flags?.charge || mv.flags?.recharge || mv.ohko || mv.selfdestruct) continue;
    if (mv.category !== 'Status' && mv.basePower < 40 && !HIGH_VALUE_PRIORITY_OR_MULTI_MOVES.has(mv.id)) continue;
    if (typeof mv.accuracy === 'number' && mv.accuracy < 75 && mv.id !== 'focusblast' && mv.id !== 'hurricane' && mv.id !== 'blizzard' && mv.id !== 'hydropump') continue;

    let score = 0;
    const isStab = sp.types?.includes(mv.type);
    if (mv.category === 'Status') {
      if (!HIGH_VALUE_UTILITY_MOVES.has(mv.id)) continue;
      score = format === 'doubles'
        ? (['protect', 'tailwind', 'trickroom', 'helpinghand', 'icywind', 'taunt', 'encore', 'willowisp', 'thunderwave', 'yawn', 'followme', 'wideguard', 'reflect', 'lightscreen'].includes(mv.id) ? 88 : 65)
        : (['swordsdance', 'nastyplot', 'dragondance', 'calmmind', 'bulkup', 'stealthrock', 'spikes', 'roost', 'recover', 'slackoff', 'synthesis', 'moonlight', 'willowisp', 'thunderwave', 'encore', 'taunt', 'substitute', 'trick'].includes(mv.id) ? 86 : 62);
    } else {
      if (attackBias === 'Physical' && mv.category === 'Special' && mv.id !== 'icywind' && mv.id !== 'snarl' && mv.id !== 'electroweb') continue;
      if (attackBias === 'Special' && mv.category === 'Physical' && mv.id !== 'fakeout' && mv.id !== 'uturn' && mv.id !== 'knockoff' && mv.id !== 'bodypress' && mv.id !== 'rapidspin') continue;
      score = (mv.basePower || 50) + (isStab ? 26 : 0) + (mv.priority > 0 ? 22 : 0);
      if (mv.id === 'uturn' || mv.id === 'voltswitch' || mv.id === 'flipturn' || mv.id === 'knockoff' || mv.id === 'fakeout') score += 30;
      if (format === 'doubles' && (mv.target === 'allAdjacentFoes' || mv.id === 'icywind' || mv.id === 'snarl' || mv.id === 'electroweb' || mv.id === 'rockslide' || mv.id === 'heatwave' || mv.id === 'dazzlinggleam' || mv.id === 'muddywater')) {
        score += 24;
      }
      if (format === 'doubles' && mv.target === 'allAdjacent') score -= 18;
    }

    scoredCandidates.push({ name: mv.name, type: mv.type, category: mv.category, score });
  }

  scoredCandidates.sort((a, b) => b.score - a.score);

  // Mantém 2 golpes centrais do set primário e troca 2 slots por opções válidas distintas
  const result = primaryMoves.slice(0, 2);
  const usedIds = new Set(result.map((m) => Dex.toID(m)));
  const usedTypes = new Set(result.map((m) => Dex.moves.get(m).type));

  for (const cand of scoredCandidates) {
    if (result.length >= 4) break;
    const cid = Dex.toID(cand.name);
    if (usedIds.has(cid)) continue;
    if (cand.category !== 'Status' && usedTypes.has(cand.type) && result.length < 3) continue;
    result.push(cand.name);
    usedIds.add(cid);
    if (cand.category !== 'Status') usedTypes.add(cand.type);
  }

  // Garante 4 golpes mesmo em learnsets pequenos
  for (const fallback of primaryMoves) {
    if (result.length >= 4) break;
    const fid = Dex.toID(fallback);
    if (!usedIds.has(fid)) {
      result.push(fallback);
      usedIds.add(fid);
    }
  }
  return result.slice(0, 4);
}

function pickAlternateItem(primaryItem, format, isEvolved, hasStatusMove, speciesName = '') {
  const candidates =
    !isEvolved
      ? ['Sitrus Berry', 'Life Orb', 'Eviolite', 'Focus Sash', 'Clear Amulet', 'Covert Cloak', 'Expert Belt', 'Lum Berry', 'Safety Goggles', 'Leftovers']
      : format === 'doubles'
        ? ['Sitrus Berry', 'Focus Sash', 'Clear Amulet', 'Covert Cloak', 'Life Orb', 'Safety Goggles', 'Leftovers', 'Wide Lens', 'Expert Belt']
        : ['Life Orb', 'Leftovers', 'Heavy-Duty Boots', 'Choice Scarf', 'Expert Belt', 'Focus Sash', 'Rocky Helmet', 'Clear Amulet'];

  const startOffset = speciesName ? hashSeed(`${speciesName}:${format}:altItem`) % candidates.length : 0;
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[(startOffset + i) % candidates.length];
    if (item === primaryItem) continue;
    if (item === 'Assault Vest' && hasStatusMove) continue;
    return item;
  }
  return primaryItem;
}

function normalizeBuildEntry(species, base, override, format, defaultLabel) {
  const merged = {
    label: override?.label || defaultLabel,
    ability: override?.ability || base.ability,
    item: override?.item || base.item,
    teraType: null,
    nature: override?.nature || base.nature,
    evs: override?.evs || base.evs,
    moves: (override?.moves || base.moves).slice(0, 4),
  };
  return merged;
}

function makeStage({
  species,
  ability,
  nature,
  evs,
  singlesItem,
  doublesItem,
  singlesMoves,
  doublesMoves,
  doublesAbility,
  doublesNature,
  doublesEvs,
  altSingles,
  altDoubles,
  singlesLabel = 'Padrão',
  doublesLabel = 'Padrão Doubles',
}) {
  const sp = Dex.species.get(species);
  const isFinal = !sp?.evos || sp.evos.length === 0;

  const primarySingles = {
    label: singlesLabel,
    ability,
    item: singlesItem,
    teraType: null,
    nature,
    evs,
    moves: singlesMoves,
  };

  const primaryDoubles = {
    label: doublesLabel,
    ability: doublesAbility || ability,
    item: doublesItem || singlesItem,
    teraType: null,
    nature: doublesNature || nature,
    evs: doublesEvs || evs,
    moves: doublesMoves || singlesMoves,
  };

  const secondarySingles = altSingles
    ? normalizeBuildEntry(species, primarySingles, altSingles, 'singles', altSingles.label || 'Variante Tática')
    : (() => {
        const altMoves = pickVerifiedAltMoves(species, primarySingles.moves, 'singles');
        const hasStatus = altMoves.some((m) => Dex.moves.get(m).category === 'Status');
        return {
          ...primarySingles,
          label: 'Variante Tática',
          item: pickAlternateItem(primarySingles.item, 'singles', isFinal, hasStatus, species),
          moves: altMoves,
        };
      })();

  const secondaryDoubles = altDoubles
    ? normalizeBuildEntry(species, primaryDoubles, altDoubles, 'doubles', altDoubles.label || 'Variante Doubles')
    : (() => {
        const altMoves = pickVerifiedAltMoves(species, primaryDoubles.moves, 'doubles');
        const hasStatus = altMoves.some((m) => Dex.moves.get(m).category === 'Status');
        return {
          ...primaryDoubles,
          label: 'Variante Doubles',
          item: pickAlternateItem(primaryDoubles.item, 'doubles', isFinal, hasStatus, species),
          moves: altMoves,
        };
      })();

  return {
    species,
    singles: primarySingles,
    doubles: primaryDoubles,
    singlesSets: [primarySingles, secondarySingles],
    doublesSets: [primaryDoubles, secondaryDoubles],
  };
}

function makeBranchedStage(defaultBranchId, branches) {
  return {
    isBranched: true,
    defaultBranchId,
    branches,
  };
}

// 30 linhas evolutivas variadas (fora do meta saturado) com estágios Base -> Interm. -> Final
// Inclui evoluções ramificadas selecionáveis (Scyther->Scizor/Kleavor, Ralts->Gardevoir/Gallade,
// Slowpoke->Slowbro/Slowking, Charcadet->Ceruledge/Armarouge, Goomy->Goodra/Goodra-Hisui)
// e múltiplos movesets legais por Pokémon, 100% sem Terastallization.
export const ROGUELIKE_EVOLUTION_LINES = [
  // ---------- PHYSICAL LINES ----------
  {
    lineId: 'riolu',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Riolu',
        ability: 'Prankster',
        teraType: 'Fighting',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Close Combat', 'Bullet Punch', 'Crunch', 'Swords Dance'],
        doublesMoves: ['Close Combat', 'Bullet Punch', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Lucario',
        ability: 'Justified',
        doublesAbility: 'Inner Focus',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Life Orb',
        doublesItem: 'Focus Sash',
        singlesLabel: 'Swords Dance Físico',
        doublesLabel: 'Pressão Física',
        singlesMoves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Swords Dance'],
        doublesMoves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Protect'],
        altSingles: {
          label: 'Nasty Plot Especial',
          ability: 'Inner Focus',
          item: 'Focus Sash',
          nature: 'Timid',
          evs: '252 SpA / 4 SpD / 252 Spe',
          moves: ['Aura Sphere', 'Flash Cannon', 'Vacuum Wave', 'Nasty Plot'],
        },
        altDoubles: {
          label: 'Atacante Especial',
          ability: 'Inner Focus',
          item: 'Life Orb',
          nature: 'Timid',
          evs: '252 SpA / 4 SpD / 252 Spe',
          moves: ['Aura Sphere', 'Flash Cannon', 'Vacuum Wave', 'Protect'],
        },
      }),
    ],
  },
  {
    lineId: 'scyther',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Scyther',
        ability: 'Technician',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dual Wingbeat', 'U-turn', 'Close Combat', 'Swords Dance'],
        doublesMoves: ['Dual Wingbeat', 'Pounce', 'Tailwind', 'Protect'],
      }),
      makeBranchedStage('scizor', {
        scizor: makeStage({
          species: 'Scizor',
          ability: 'Technician',
          nature: 'Adamant',
          evs: '248 HP / 252 Atk / 8 SpD',
          singlesItem: 'Choice Band',
          doublesItem: 'Clear Amulet',
          singlesLabel: 'Choice Band Pivô',
          doublesLabel: 'Clear Amulet Priority',
          singlesMoves: ['Bullet Punch', 'U-turn', 'Close Combat', 'Knock Off'],
          doublesMoves: ['Bullet Punch', 'Pounce', 'Close Combat', 'Protect'],
          altSingles: {
            label: 'Swords Dance Bulky',
            item: 'Heavy-Duty Boots',
            nature: 'Adamant',
            evs: '248 HP / 112 Atk / 148 SpD',
            moves: ['Bullet Punch', 'Close Combat', 'Swords Dance', 'Knock Off'],
          },
          altDoubles: {
            label: 'Swords Dance Suporte',
            item: 'Sitrus Berry',
            nature: 'Adamant',
            evs: '252 HP / 252 Atk / 4 SpD',
            moves: ['Bullet Punch', 'U-turn', 'Swords Dance', 'Protect'],
          },
        }),
        kleavor: makeStage({
          species: 'Kleavor',
          ability: 'Sharpness',
          nature: 'Jolly',
          evs: '252 Atk / 4 SpD / 252 Spe',
          singlesItem: 'Choice Scarf',
          doublesItem: 'Focus Sash',
          singlesLabel: 'Sharpness Stone Axe',
          doublesLabel: 'Sharpness Lead',
          singlesMoves: ['Stone Axe', 'X-Scissor', 'Close Combat', 'U-turn'],
          doublesMoves: ['Stone Axe', 'X-Scissor', 'Close Combat', 'Protect'],
          altSingles: {
            label: 'Swords Dance Wallbreaker',
            item: 'Heavy-Duty Boots',
            nature: 'Adamant',
            evs: '252 Atk / 4 SpD / 252 Spe',
            moves: ['Stone Axe', 'X-Scissor', 'Night Slash', 'Swords Dance'],
          },
          altDoubles: {
            label: 'Rock Slide Pressão',
            item: 'Clear Amulet',
            nature: 'Jolly',
            evs: '252 Atk / 4 SpD / 252 Spe',
            moves: ['Rock Slide', 'X-Scissor', 'Close Combat', 'Protect'],
          },
        }),
      }),
    ],
  },
  {
    lineId: 'sneasel',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Sneasel',
        ability: 'Inner Focus',
        teraType: 'Ice',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Icicle Crash', 'Knock Off', 'Ice Shard', 'Swords Dance'],
        doublesMoves: ['Fake Out', 'Icicle Crash', 'Knock Off', 'Protect'],
      }),
      makeStage({
        species: 'Weavile',
        ability: 'Pressure',
        teraType: 'Ice',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Triple Axel', 'Knock Off', 'Ice Shard', 'Swords Dance'],
        doublesMoves: ['Fake Out', 'Icicle Crash', 'Knock Off', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'trapinch',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Trapinch',
        ability: 'Hyper Cutter',
        teraType: 'Ground',
        nature: 'Adamant',
        evs: '252 HP / 252 Atk / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Earthquake', 'Crunch', 'Rock Slide', 'First Impression'],
        doublesMoves: ['Earthquake', 'Rock Slide', 'First Impression', 'Protect'],
      }),
      makeStage({
        species: 'Vibrava',
        ability: 'Levitate',
        teraType: 'Ground',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Earthquake', 'Dragon Claw', 'U-turn', 'Earth Power'],
        doublesMoves: ['Scorching Sands', 'Dragon Claw', 'Tailwind', 'Protect'],
      }),
      makeStage({
        species: 'Flygon',
        ability: 'Levitate',
        teraType: 'Ground',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Clear Amulet',
        singlesMoves: ['Earthquake', 'Outrage', 'U-turn', 'Stone Edge'],
        doublesMoves: ['Scorching Sands', 'Dragon Claw', 'Rock Slide', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'sandile',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Sandile',
        ability: 'Intimidate',
        teraType: 'Ground',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Earthquake', 'Crunch', 'Rock Tomb', 'Stealth Rock'],
        doublesMoves: ['Stomping Tantrum', 'Crunch', 'Rock Slide', 'Protect'],
      }),
      makeStage({
        species: 'Krokorok',
        ability: 'Intimidate',
        teraType: 'Dark',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Earthquake', 'Knock Off', 'Stone Edge', 'Stealth Rock'],
        doublesMoves: ['Stomping Tantrum', 'Knock Off', 'Rock Slide', 'Protect'],
      }),
      makeStage({
        species: 'Krookodile',
        ability: 'Intimidate',
        teraType: 'Dark',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Assault Vest',
        singlesMoves: ['Earthquake', 'Knock Off', 'Close Combat', 'Stone Edge'],
        doublesMoves: ['High Horsepower', 'Knock Off', 'Rock Slide', 'Close Combat'],
      }),
    ],
  },
  {
    lineId: 'swinub',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Swinub',
        ability: 'Thick Fat',
        teraType: 'Ice',
        nature: 'Adamant',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Icicle Crash', 'Earthquake', 'Ice Shard', 'Stealth Rock'],
        doublesMoves: ['Icicle Crash', 'High Horsepower', 'Ice Shard', 'Protect'],
      }),
      makeStage({
        species: 'Piloswine',
        ability: 'Thick Fat',
        teraType: 'Ground',
        nature: 'Adamant',
        evs: '252 HP / 252 Atk / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Icicle Crash', 'Earthquake', 'Ice Shard', 'Stealth Rock'],
        doublesMoves: ['Icicle Crash', 'High Horsepower', 'Ice Shard', 'Protect'],
      }),
      makeStage({
        species: 'Mamoswine',
        ability: 'Thick Fat',
        doublesAbility: 'Oblivious',
        teraType: 'Ice',
        nature: 'Adamant',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Life Orb',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Icicle Crash', 'Earthquake', 'Ice Shard', 'Knock Off'],
        doublesMoves: ['Icicle Crash', 'High Horsepower', 'Ice Shard', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'chimchar',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Chimchar',
        ability: 'Blaze',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Flare Blitz', 'U-turn', 'Stealth Rock', 'Encore'],
        doublesMoves: ['Fake Out', 'Flare Blitz', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Monferno',
        ability: 'Iron Fist',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Flare Blitz', 'Close Combat', 'Mach Punch', 'U-turn'],
        doublesMoves: ['Fake Out', 'Flare Blitz', 'Close Combat', 'Protect'],
      }),
      makeStage({
        species: 'Infernape',
        ability: 'Iron Fist',
        doublesAbility: 'Blaze',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Choice Band',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Flare Blitz', 'Close Combat', 'U-turn', 'Mach Punch'],
        doublesMoves: ['Fake Out', 'Flare Blitz', 'Close Combat', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'starly',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Starly',
        ability: 'Reckless',
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Brave Bird', 'Double-Edge', 'Quick Attack', 'U-turn'],
        doublesMoves: ['Brave Bird', 'Quick Attack', 'Feather Dance', 'Protect'],
      }),
      makeStage({
        species: 'Staravia',
        ability: 'Intimidate',
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Brave Bird', 'Double-Edge', 'U-turn', 'Quick Attack'],
        doublesMoves: ['Brave Bird', 'Tailwind', 'Feather Dance', 'Protect'],
      }),
      makeStage({
        species: 'Staraptor',
        ability: 'Reckless',
        doublesAbility: 'Intimidate',
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Choice Scarf',
        singlesMoves: ['Brave Bird', 'Double-Edge', 'Close Combat', 'U-turn'],
        doublesMoves: ['Brave Bird', 'Close Combat', 'U-turn', 'Final Gambit'],
      }),
    ],
  },
  {
    lineId: 'axew',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Axew',
        ability: 'Mold Breaker',
        teraType: 'Dragon',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Dragon Dance', 'Dragon Claw', 'First Impression', 'Iron Tail'],
        doublesMoves: ['Dragon Claw', 'First Impression', 'Breaking Swipe', 'Protect'],
      }),
      makeStage({
        species: 'Fraxure',
        ability: 'Mold Breaker',
        teraType: 'Dragon',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dragon Dance', 'Scale Shot', 'Stomping Tantrum', 'First Impression'],
        doublesMoves: ['Dragon Claw', 'Stomping Tantrum', 'Breaking Swipe', 'Protect'],
      }),
      makeStage({
        species: 'Haxorus',
        ability: 'Mold Breaker',
        teraType: 'Steel',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Loaded Dice',
        doublesItem: 'Clear Amulet',
        singlesMoves: ['Dragon Dance', 'Scale Shot', 'Earthquake', 'Iron Head'],
        doublesMoves: ['Dragon Claw', 'Stomping Tantrum', 'Iron Head', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'charcadet-ceruledge',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Charcadet',
        ability: 'Flash Fire',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Flare Blitz', 'Night Shade', 'Will-O-Wisp', 'Flame Charge'],
        doublesMoves: ['Flare Blitz', 'Will-O-Wisp', 'Clear Smog', 'Protect'],
      }),
      makeBranchedStage('ceruledge', {
        ceruledge: makeStage({
          species: 'Ceruledge',
          ability: 'Flash Fire',
          nature: 'Jolly',
          evs: '252 Atk / 4 SpD / 252 Spe',
          singlesItem: 'Heavy-Duty Boots',
          doublesItem: 'Clear Amulet',
          singlesLabel: 'Swords Dance Drain',
          doublesLabel: 'Bulk Up Clear Amulet',
          singlesMoves: ['Bitter Blade', 'Poltergeist', 'Shadow Sneak', 'Swords Dance'],
          doublesMoves: ['Bitter Blade', 'Shadow Sneak', 'Bulk Up', 'Protect'],
          altSingles: {
            label: 'Weak Armor Sweeper',
            ability: 'Weak Armor',
            item: 'Focus Sash',
            nature: 'Adamant',
            evs: '252 Atk / 4 SpD / 252 Spe',
            moves: ['Bitter Blade', 'Shadow Claw', 'Close Combat', 'Swords Dance'],
          },
          altDoubles: {
            label: 'Flash Fire Ofensivo',
            ability: 'Flash Fire',
            item: 'Focus Sash',
            nature: 'Jolly',
            evs: '252 Atk / 4 SpD / 252 Spe',
            moves: ['Bitter Blade', 'Poltergeist', 'Shadow Sneak', 'Protect'],
          },
        }),
        armarouge: makeStage({
          species: 'Armarouge',
          ability: 'Flash Fire',
          nature: 'Timid',
          evs: '252 SpA / 4 SpD / 252 Spe',
          singlesItem: 'Heavy-Duty Boots',
          doublesItem: 'Focus Sash',
          singlesLabel: 'Armor Cannon Especial',
          doublesLabel: 'Trick Room Especial',
          singlesMoves: ['Armor Cannon', 'Psyshock', 'Energy Ball', 'Calm Mind'],
          doublesMoves: ['Heat Wave', 'Psychic', 'Trick Room', 'Protect'],
          altSingles: {
            label: 'Weak Armor Sweeper',
            ability: 'Weak Armor',
            item: 'Focus Sash',
            nature: 'Modest',
            evs: '252 SpA / 4 SpD / 252 Spe',
            moves: ['Armor Cannon', 'Psychic', 'Shadow Ball', 'Aura Sphere'],
          },
          altDoubles: {
            label: 'Wide Guard Suporte',
            ability: 'Flash Fire',
            item: 'Sitrus Berry',
            nature: 'Modest',
            evs: '252 HP / 252 SpA / 4 SpD',
            moves: ['Armor Cannon', 'Psychic', 'Wide Guard', 'Protect'],
          },
        }),
      }),
    ],
  },
  {
    lineId: 'shroomish',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Shroomish',
        ability: 'Effect Spore',
        teraType: 'Grass',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Spore', 'Seed Bomb', 'Leech Seed', 'Substitute'],
        doublesMoves: ['Spore', 'Seed Bomb', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Breloom',
        ability: 'Technician',
        teraType: 'Fighting',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Spore', 'Bullet Seed', 'Mach Punch', 'Rock Tomb'],
        doublesMoves: ['Spore', 'Bullet Seed', 'Mach Punch', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'oshawott',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Oshawott',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Razor Shell', 'Aqua Jet', 'Sacred Sword', 'Swords Dance'],
        doublesMoves: ['Razor Shell', 'Aqua Jet', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Dewott',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Razor Shell', 'Aqua Jet', 'Sacred Sword', 'Knock Off'],
        doublesMoves: ['Razor Shell', 'Aqua Jet', 'Sacred Sword', 'Protect'],
      }),
      makeStage({
        species: 'Samurott-Hisui',
        ability: 'Sharpness',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Mystic Water',
        singlesMoves: ['Ceaseless Edge', 'Razor Shell', 'Aqua Jet', 'Sacred Sword'],
        doublesMoves: ['Ceaseless Edge', 'Razor Shell', 'Sacred Sword', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'growlithe-hisui',
    role: 'physical',
    stages: [
      makeStage({
        species: 'Growlithe-Hisui',
        ability: 'Intimidate',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Flare Blitz', 'Rock Slide', 'Close Combat', 'Morning Sun'],
        doublesMoves: ['Flare Blitz', 'Rock Slide', 'Will-O-Wisp', 'Protect'],
      }),
      makeStage({
        species: 'Arcanine-Hisui',
        ability: 'Rock Head',
        doublesAbility: 'Intimidate',
        teraType: 'Fire',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Choice Band',
        doublesItem: 'Clear Amulet',
        singlesMoves: ['Flare Blitz', 'Head Smash', 'Extreme Speed', 'Close Combat'],
        doublesMoves: ['Flare Blitz', 'Rock Slide', 'Extreme Speed', 'Protect'],
      }),
    ],
  },

  // ---------- SPECIAL LINES ----------
  {
    lineId: 'ralts',
    role: 'special',
    stages: [
      makeStage({
        species: 'Ralts',
        ability: 'Trace',
        teraType: 'Fairy',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Psychic', 'Draining Kiss', 'Shadow Ball', 'Will-O-Wisp'],
        doublesMoves: ['Dazzling Gleam', 'Psychic', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Kirlia',
        ability: 'Trace',
        teraType: 'Fairy',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Psychic', 'Dazzling Gleam', 'Mystical Fire', 'Calm Mind'],
        doublesMoves: ['Dazzling Gleam', 'Psychic', 'Icy Wind', 'Protect'],
      }),
      makeBranchedStage('gardevoir', {
        gardevoir: makeStage({
          species: 'Gardevoir',
          ability: 'Trace',
          doublesAbility: 'Telepathy',
          nature: 'Timid',
          evs: '252 SpA / 4 SpD / 252 Spe',
          singlesItem: 'Choice Scarf',
          doublesItem: 'Choice Specs',
          singlesLabel: 'Choice Scarf Especial',
          doublesLabel: 'Choice Specs Spread',
          singlesMoves: ['Moonblast', 'Psychic', 'Mystical Fire', 'Trick'],
          doublesMoves: ['Dazzling Gleam', 'Moonblast', 'Psychic', 'Mystical Fire'],
          altSingles: {
            label: 'Calm Mind Wallbreaker',
            item: 'Leftovers',
            nature: 'Timid',
            evs: '252 SpA / 4 SpD / 252 Spe',
            moves: ['Moonblast', 'Psyshock', 'Focus Blast', 'Calm Mind'],
          },
          altDoubles: {
            label: 'Trick Room Suporte',
            item: 'Focus Sash',
            nature: 'Modest',
            evs: '252 HP / 252 SpA / 4 SpD',
            moves: ['Dazzling Gleam', 'Psychic', 'Trick Room', 'Protect'],
          },
        }),
        gallade: makeStage({
          species: 'Gallade',
          ability: 'Sharpness',
          nature: 'Jolly',
          evs: '252 Atk / 4 SpD / 252 Spe',
          singlesItem: 'Life Orb',
          doublesItem: 'Clear Amulet',
          singlesLabel: 'Sharpness Swords Dance',
          doublesLabel: 'Sharpness Wide Guard',
          singlesMoves: ['Sacred Sword', 'Psycho Cut', 'Leaf Blade', 'Swords Dance'],
          doublesMoves: ['Sacred Sword', 'Psycho Cut', 'Wide Guard', 'Protect'],
          altSingles: {
            label: 'Choice Scarf Corte',
            item: 'Choice Scarf',
            nature: 'Jolly',
            evs: '252 Atk / 4 SpD / 252 Spe',
            moves: ['Sacred Sword', 'Psycho Cut', 'Night Slash', 'Leaf Blade'],
          },
          altDoubles: {
            label: 'Trick Room Físico',
            item: 'Focus Sash',
            nature: 'Adamant',
            evs: '252 HP / 252 Atk / 4 SpD',
            moves: ['Sacred Sword', 'Psycho Cut', 'Trick Room', 'Protect'],
          },
        }),
      }),
    ],
  },
  {
    lineId: 'litwick',
    role: 'special',
    stages: [
      makeStage({
        species: 'Litwick',
        ability: 'Flash Fire',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Flamethrower', 'Shadow Ball', 'Energy Ball', 'Will-O-Wisp'],
        doublesMoves: ['Heat Wave', 'Shadow Ball', 'Trick Room', 'Protect'],
      }),
      makeStage({
        species: 'Lampent',
        ability: 'Flash Fire',
        teraType: 'Fire',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Flamethrower', 'Shadow Ball', 'Energy Ball', 'Will-O-Wisp'],
        doublesMoves: ['Heat Wave', 'Shadow Ball', 'Trick Room', 'Protect'],
      }),
      makeStage({
        species: 'Chandelure',
        ability: 'Flash Fire',
        teraType: 'Fire',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Specs',
        doublesItem: 'Charcoal',
        singlesMoves: ['Fire Blast', 'Shadow Ball', 'Energy Ball', 'Trick'],
        doublesMoves: ['Heat Wave', 'Shadow Ball', 'Trick Room', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'deino',
    role: 'special',
    stages: [
      makeStage({
        species: 'Deino',
        ability: 'Hustle',
        teraType: 'Dark',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Crunch', 'Outrage', 'Body Slam', 'Thunder Wave'],
        doublesMoves: ['Crunch', 'Dragon Rush', 'Taunt', 'Protect'],
      }),
      makeStage({
        species: 'Zweilous',
        ability: 'Hustle',
        teraType: 'Dark',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Crunch', 'Outrage', 'Body Slam', 'Thunder Wave'],
        doublesMoves: ['Crunch', 'Snarl', 'Taunt', 'Protect'],
      }),
      makeStage({
        species: 'Hydreigon',
        ability: 'Levitate',
        teraType: 'Steel',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Life Orb',
        doublesItem: 'Safety Goggles',
        singlesMoves: ['Draco Meteor', 'Dark Pulse', 'Flash Cannon', 'Nasty Plot'],
        doublesMoves: ['Draco Meteor', 'Dark Pulse', 'Heat Wave', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'magnemite',
    role: 'special',
    stages: [
      makeStage({
        species: 'Magnemite',
        ability: 'Sturdy',
        teraType: 'Electric',
        nature: 'Modest',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Thunder Wave'],
        doublesMoves: ['Thunderbolt', 'Flash Cannon', 'Electroweb', 'Protect'],
      }),
      makeStage({
        species: 'Magneton',
        ability: 'Analytic',
        doublesAbility: 'Sturdy',
        teraType: 'Steel',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Tri Attack'],
        doublesMoves: ['Thunderbolt', 'Flash Cannon', 'Electroweb', 'Protect'],
      }),
      makeStage({
        species: 'Magnezone',
        ability: 'Analytic',
        doublesAbility: 'Sturdy',
        teraType: 'Water',
        nature: 'Modest',
        evs: '252 HP / 252 SpA / 4 SpD',
        singlesItem: 'Choice Specs',
        doublesItem: 'Assault Vest',
        singlesMoves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Body Press'],
        doublesMoves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Electroweb'],
      }),
    ],
  },
  {
    lineId: 'popplio',
    role: 'special',
    stages: [
      makeStage({
        species: 'Popplio',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Modest',
        evs: '252 HP / 252 SpA / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Surf', 'Ice Beam', 'Disarming Voice', 'Encore'],
        doublesMoves: ['Hyper Voice', 'Icy Wind', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Brionne',
        ability: 'Liquid Voice',
        teraType: 'Water',
        nature: 'Modest',
        evs: '252 HP / 252 SpA / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Hyper Voice', 'Ice Beam', 'Draining Kiss', 'Encore'],
        doublesMoves: ['Hyper Voice', 'Icy Wind', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Primarina',
        ability: 'Liquid Voice',
        teraType: 'Steel',
        nature: 'Modest',
        evs: '252 HP / 252 SpA / 4 SpD',
        singlesItem: 'Leftovers',
        doublesItem: 'Throat Spray',
        singlesMoves: ['Hyper Voice', 'Moonblast', 'Psychic Noise', 'Calm Mind'],
        doublesMoves: ['Hyper Voice', 'Moonblast', 'Haze', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'gastly',
    role: 'special',
    stages: [
      makeStage({
        species: 'Gastly',
        ability: 'Levitate',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Shadow Ball', 'Sludge Bomb', 'Dazzling Gleam', 'Will-O-Wisp'],
        doublesMoves: ['Shadow Ball', 'Sludge Bomb', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Haunter',
        ability: 'Levitate',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Shadow Ball', 'Sludge Wave', 'Dazzling Gleam', 'Trick'],
        doublesMoves: ['Shadow Ball', 'Sludge Bomb', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Gengar',
        ability: 'Cursed Body',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Shadow Ball', 'Sludge Wave', 'Focus Blast', 'Trick'],
        doublesMoves: ['Shadow Ball', 'Sludge Bomb', 'Icy Wind', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'cyndaquil',
    role: 'special',
    stages: [
      makeStage({
        species: 'Cyndaquil',
        ability: 'Blaze',
        teraType: 'Fire',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Flamethrower', 'Extrasensory', 'Eruption', 'Will-O-Wisp'],
        doublesMoves: ['Heat Wave', 'Eruption', 'Extrasensory', 'Protect'],
      }),
      makeStage({
        species: 'Quilava',
        ability: 'Flash Fire',
        teraType: 'Fire',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Charcoal',
        singlesMoves: ['Flamethrower', 'Extrasensory', 'Overheat', 'Will-O-Wisp'],
        doublesMoves: ['Heat Wave', 'Eruption', 'Extrasensory', 'Protect'],
      }),
      makeStage({
        species: 'Typhlosion-Hisui',
        ability: 'Frisk',
        teraType: 'Fire',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Choice Scarf',
        singlesMoves: ['Eruption', 'Shadow Ball', 'Flamethrower', 'Focus Blast'],
        doublesMoves: ['Eruption', 'Heat Wave', 'Shadow Ball', 'Overheat'],
      }),
    ],
  },
  {
    lineId: 'wattrel',
    role: 'special',
    stages: [
      makeStage({
        species: 'Wattrel',
        ability: 'Volt Absorb',
        doublesAbility: 'Competitive',
        teraType: 'Electric',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Thunderbolt', 'Air Slash', 'Volt Switch', 'Roost'],
        doublesMoves: ['Thunderbolt', 'Air Slash', 'Tailwind', 'Protect'],
      }),
      makeStage({
        species: 'Kilowattrel',
        ability: 'Volt Absorb',
        doublesAbility: 'Competitive',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Thunderbolt', 'Hurricane', 'Volt Switch', 'Roost'],
        doublesMoves: ['Thunderbolt', 'Air Slash', 'Tailwind', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'zorua-hisui',
    role: 'special',
    stages: [
      makeStage({
        species: 'Zorua-Hisui',
        ability: 'Illusion',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Shadow Ball', 'Dark Pulse', 'Bitter Malice', 'U-turn'],
        doublesMoves: ['Bitter Malice', 'Shadow Ball', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Zoroark-Hisui',
        ability: 'Illusion',
        teraType: 'Ghost',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Specs',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Shadow Ball', 'Hyper Voice', 'Flamethrower', 'U-turn'],
        doublesMoves: ['Hyper Voice', 'Shadow Ball', 'Icy Wind', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'sobble',
    role: 'special',
    stages: [
      makeStage({
        species: 'Sobble',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Surf', 'Chilling Water', 'U-turn', 'Tearful Look'],
        doublesMoves: ['Muddy Water', 'Chilling Water', 'Tearful Look', 'Protect'],
      }),
      makeStage({
        species: 'Drizzile',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Chilling Water', 'U-turn', 'Haze'],
        doublesMoves: ['Muddy Water', 'Chilling Water', 'Haze', 'Protect'],
      }),
      makeStage({
        species: 'Inteleon',
        ability: 'Torrent',
        doublesAbility: 'Sniper',
        teraType: 'Water',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Specs',
        doublesItem: 'Scope Lens',
        singlesMoves: ['Hydro Pump', 'Ice Beam', 'Dark Pulse', 'U-turn'],
        doublesMoves: ['Snipe Shot', 'Ice Beam', 'Icy Wind', 'Protect'],
      }),
    ],
  },

  // ---------- BULKY LINES ----------
  {
    lineId: 'piplup',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Piplup',
        ability: 'Competitive',
        teraType: 'Water',
        nature: 'Modest',
        evs: '252 HP / 252 SpA / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Ice Beam', 'Flip Turn', 'Yawn'],
        doublesMoves: ['Surf', 'Icy Wind', 'Yawn', 'Protect'],
      }),
      makeStage({
        species: 'Prinplup',
        ability: 'Competitive',
        teraType: 'Water',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Ice Beam', 'Flip Turn', 'Yawn'],
        doublesMoves: ['Surf', 'Icy Wind', 'Yawn', 'Protect'],
      }),
      makeStage({
        species: 'Empoleon',
        ability: 'Competitive',
        teraType: 'Fairy',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Leftovers',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Surf', 'Flash Cannon', 'Roost', 'Stealth Rock'],
        doublesMoves: ['Hydro Pump', 'Flash Cannon', 'Icy Wind', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'shellos',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Shellos',
        ability: 'Storm Drain',
        teraType: 'Ground',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Earth Power', 'Surf', 'Recover', 'Yawn'],
        doublesMoves: ['Earth Power', 'Muddy Water', 'Yawn', 'Protect'],
      }),
      makeStage({
        species: 'Gastrodon',
        ability: 'Storm Drain',
        teraType: 'Fairy',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Earth Power', 'Surf', 'Recover', 'Spikes'],
        doublesMoves: ['Earth Power', 'Muddy Water', 'Yawn', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'hippopotas',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Hippopotas',
        ability: 'Sand Stream',
        teraType: 'Water',
        nature: 'Impish',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Stealth Rock', 'Earthquake', 'Slack Off', 'Whirlwind'],
        doublesMoves: ['High Horsepower', 'Yawn', 'Slack Off', 'Protect'],
      }),
      makeStage({
        species: 'Hippowdon',
        ability: 'Sand Stream',
        teraType: 'Water',
        nature: 'Impish',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Rocky Helmet',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Stealth Rock', 'Earthquake', 'Slack Off', 'Whirlwind'],
        doublesMoves: ['High Horsepower', 'Yawn', 'Slack Off', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'porygon',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Porygon',
        ability: 'Download',
        teraType: 'Ghost',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Tri Attack', 'Ice Beam', 'Discharge', 'Recover'],
        doublesMoves: ['Tri Attack', 'Ice Beam', 'Trick Room', 'Recover'],
      }),
      makeStage({
        species: 'Porygon2',
        ability: 'Download',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Ice Beam', 'Discharge', 'Recover', 'Tri Attack'],
        doublesMoves: ['Tri Attack', 'Ice Beam', 'Trick Room', 'Recover'],
      }),
      makeStage({
        species: 'Porygon-Z',
        ability: 'Adaptability',
        doublesAbility: 'Download',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Life Orb',
        singlesLabel: 'Adaptability Scarf',
        doublesLabel: 'Download Wallbreaker',
        singlesMoves: ['Tri Attack', 'Ice Beam', 'Shadow Ball', 'Trick'],
        doublesMoves: ['Tri Attack', 'Ice Beam', 'Shadow Ball', 'Protect'],
        altSingles: {
          label: 'Nasty Plot Sweeper',
          ability: 'Adaptability',
          item: 'Life Orb',
          nature: 'Timid',
          evs: '252 SpA / 4 SpD / 252 Spe',
          moves: ['Tri Attack', 'Shadow Ball', 'Thunderbolt', 'Nasty Plot'],
        },
        altDoubles: {
          label: 'Choice Specs Explosivo',
          ability: 'Adaptability',
          item: 'Choice Specs',
          nature: 'Modest',
          evs: '252 SpA / 4 SpD / 252 Spe',
          moves: ['Tri Attack', 'Ice Beam', 'Thunderbolt', 'Shadow Ball'],
        },
      }),
    ],
  },
  {
    lineId: 'goomy',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Goomy',
        ability: 'Sap Sipper',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dragon Pulse', 'Muddy Water', 'Sludge Bomb', 'Life Dew'],
        doublesMoves: ['Dragon Pulse', 'Muddy Water', 'Life Dew', 'Protect'],
      }),
      makeStage({
        species: 'Sliggoo',
        ability: 'Sap Sipper',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dragon Pulse', 'Muddy Water', 'Sludge Bomb', 'Life Dew'],
        doublesMoves: ['Dragon Pulse', 'Muddy Water', 'Life Dew', 'Protect'],
      }),
      makeBranchedStage('goodrahisui', {
        goodrahisui: makeStage({
          species: 'Goodra-Hisui',
          ability: 'Shell Armor',
          nature: 'Bold',
          evs: '252 HP / 252 Def / 4 SpD',
          singlesItem: 'Leftovers',
          doublesItem: 'Sitrus Berry',
          singlesLabel: 'Shelter Body Press',
          doublesLabel: 'Shelter Tank',
          singlesMoves: ['Shelter', 'Body Press', 'Heavy Slam', 'Dragon Tail'],
          doublesMoves: ['Heavy Slam', 'Body Press', 'Shelter', 'Protect'],
          altSingles: {
            label: 'Assault Vest Especial',
            ability: 'Sap Sipper',
            item: 'Assault Vest',
            nature: 'Modest',
            evs: '252 HP / 252 SpA / 4 SpD',
            moves: ['Draco Meteor', 'Flash Cannon', 'Flamethrower', 'Ice Beam'],
          },
          altDoubles: {
            label: 'Assault Vest Cobertura',
            ability: 'Sap Sipper',
            item: 'Assault Vest',
            nature: 'Modest',
            evs: '252 HP / 252 SpA / 4 SpD',
            moves: ['Dragon Pulse', 'Flash Cannon', 'Muddy Water', 'Ice Beam'],
          },
        }),
        goodra: makeStage({
          species: 'Goodra',
          ability: 'Sap Sipper',
          nature: 'Modest',
          evs: '252 HP / 252 SpA / 4 SpD',
          singlesItem: 'Assault Vest',
          doublesItem: 'Assault Vest',
          singlesLabel: 'Assault Vest Especial',
          doublesLabel: 'Assault Vest Doubles',
          singlesMoves: ['Draco Meteor', 'Flamethrower', 'Ice Beam', 'Sludge Bomb'],
          doublesMoves: ['Dragon Pulse', 'Muddy Water', 'Ice Beam', 'Flamethrower'],
          altSingles: {
            label: 'Leftovers Utilitário',
            ability: 'Gooey',
            item: 'Leftovers',
            nature: 'Calm',
            evs: '252 HP / 4 Def / 252 SpD',
            moves: ['Dragon Pulse', 'Flamethrower', 'Knock Off', 'Dragon Tail'],
          },
          altDoubles: {
            label: 'Life Dew Suporte',
            ability: 'Sap Sipper',
            item: 'Sitrus Berry',
            nature: 'Calm',
            evs: '252 HP / 128 Def / 128 SpD',
            moves: ['Dragon Pulse', 'Flamethrower', 'Life Dew', 'Protect'],
          },
        }),
      }),
    ],
  },
  {
    lineId: 'wooper-paldea',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Wooper-Paldea',
        ability: 'Water Absorb',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Earthquake', 'Poison Jab', 'Recover', 'Spikes'],
        doublesMoves: ['Earthquake', 'Poison Jab', 'Recover', 'Protect'],
      }),
      makeStage({
        species: 'Clodsire',
        ability: 'Water Absorb',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Black Sludge',
        singlesMoves: ['Earthquake', 'Poison Jab', 'Recover', 'Spikes'],
        doublesMoves: ['High Horsepower', 'Gunk Shot', 'Recover', 'Protect'],
        altSingles: {
          label: 'Unaware Muralha',
          ability: 'Unaware',
          item: 'Leftovers',
          nature: 'Impish',
          evs: '252 HP / 252 Def / 4 SpD',
          moves: ['Earthquake', 'Toxic', 'Recover', 'Stealth Rock'],
        },
        altDoubles: {
          label: 'Yawn Controle',
          ability: 'Water Absorb',
          item: 'Sitrus Berry',
          nature: 'Careful',
          evs: '252 HP / 4 Def / 252 SpD',
          moves: ['High Horsepower', 'Poison Jab', 'Yawn', 'Protect'],
        },
      }),
    ],
  },
  {
    lineId: 'slowpoke',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Slowpoke',
        ability: 'Regenerator',
        doublesAbility: 'Oblivious',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Psychic', 'Slack Off', 'Thunder Wave'],
        doublesMoves: ['Surf', 'Yawn', 'Trick Room', 'Protect'],
      }),
      makeBranchedStage('slowbro', {
        slowbro: makeStage({
          species: 'Slowbro',
          ability: 'Regenerator',
          doublesAbility: 'Oblivious',
          nature: 'Bold',
          evs: '252 HP / 252 Def / 4 SpD',
          singlesItem: 'Rocky Helmet',
          doublesItem: 'Sitrus Berry',
          singlesLabel: 'Muralha Física',
          doublesLabel: 'Trick Room Defensivo',
          singlesMoves: ['Scald', 'Psychic Noise', 'Slack Off', 'Thunder Wave'],
          doublesMoves: ['Scald', 'Psychic', 'Trick Room', 'Protect'],
          altSingles: {
            label: 'Calm Mind Sweeper',
            ability: 'Regenerator',
            item: 'Heavy-Duty Boots',
            nature: 'Bold',
            evs: '252 HP / 252 Def / 4 SpD',
            moves: ['Scald', 'Psyshock', 'Calm Mind', 'Slack Off'],
          },
          altDoubles: {
            label: 'Yawn Controle',
            ability: 'Oblivious',
            item: 'Safety Goggles',
            nature: 'Relaxed',
            evs: '252 HP / 252 Def / 4 SpD',
            moves: ['Scald', 'Yawn', 'Trick Room', 'Slack Off'],
          },
        }),
        slowking: makeStage({
          species: 'Slowking',
          ability: 'Regenerator',
          doublesAbility: 'Oblivious',
          nature: 'Calm',
          evs: '252 HP / 4 Def / 252 SpD',
          singlesItem: 'Heavy-Duty Boots',
          doublesItem: 'Sitrus Berry',
          singlesLabel: 'Chilly Reception Pivô',
          doublesLabel: 'Trick Room Especial',
          singlesMoves: ['Scald', 'Future Sight', 'Chilly Reception', 'Slack Off'],
          doublesMoves: ['Scald', 'Psychic', 'Trick Room', 'Protect'],
          altSingles: {
            label: 'Calm Mind Especial',
            ability: 'Regenerator',
            item: 'Leftovers',
            nature: 'Calm',
            evs: '252 HP / 4 Def / 252 SpD',
            moves: ['Scald', 'Psychic Noise', 'Calm Mind', 'Slack Off'],
          },
          altDoubles: {
            label: 'Yawn Suporte',
            ability: 'Oblivious',
            item: 'Covert Cloak',
            nature: 'Sassy',
            evs: '252 HP / 4 Def / 252 SpD',
            moves: ['Scald', 'Yawn', 'Trick Room', 'Helping Hand'],
          },
        }),
      }),
    ],
  },
  {
    lineId: 'munchlax',
    role: 'bulky',
    stages: [
      makeStage({
        species: 'Munchlax',
        ability: 'Thick Fat',
        teraType: 'Ghost',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Body Slam', 'Earthquake', 'Curse', 'Rest'],
        doublesMoves: ['Body Slam', 'Stomping Tantrum', 'Curse', 'Protect'],
      }),
      makeStage({
        species: 'Snorlax',
        ability: 'Thick Fat',
        teraType: 'Fairy',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Leftovers',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Curse', 'Body Slam', 'Earthquake', 'Rest'],
        doublesMoves: ['Body Slam', 'High Horsepower', 'Curse', 'Protect'],
      }),
    ],
  },

  // ---------- SUPPORT & SPEED CONTROL LINES ----------
  {
    lineId: 'tinkatink',
    role: 'support',
    stages: [
      makeStage({
        species: 'Tinkatink',
        ability: 'Mold Breaker',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 HP / 4 Atk / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Play Rough', 'Knock Off', 'Stealth Rock', 'Thunder Wave'],
        doublesMoves: ['Fake Out', 'Play Rough', 'Feint', 'Protect'],
      }),
      makeStage({
        species: 'Tinkatuff',
        ability: 'Mold Breaker',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 HP / 4 Atk / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Play Rough', 'Knock Off', 'Stealth Rock', 'Thunder Wave'],
        doublesMoves: ['Fake Out', 'Play Rough', 'Feint', 'Protect'],
      }),
      makeStage({
        species: 'Tinkaton',
        ability: 'Mold Breaker',
        teraType: 'Water',
        nature: 'Jolly',
        evs: '252 HP / 4 Atk / 252 Spe',
        singlesItem: 'Air Balloon',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Gigaton Hammer', 'Knock Off', 'Stealth Rock', 'Thunder Wave'],
        doublesMoves: ['Fake Out', 'Gigaton Hammer', 'Feint', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'fletchling',
    role: 'support',
    stages: [
      makeStage({
        species: 'Fletchling',
        ability: 'Gale Wings',
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Acrobatics', 'U-turn', 'Roost', 'Tailwind'],
        doublesMoves: ['Dual Wingbeat', 'Tailwind', 'Quick Guard', 'Protect'],
      }),
      makeStage({
        species: 'Fletchinder',
        ability: 'Flame Body',
        doublesAbility: 'Gale Wings',
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '248 HP / 8 Atk / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dual Wingbeat', 'Will-O-Wisp', 'U-turn', 'Roost'],
        doublesMoves: ['Dual Wingbeat', 'Tailwind', 'Will-O-Wisp', 'Protect'],
      }),
      makeStage({
        species: 'Talonflame',
        ability: 'Flame Body',
        doublesAbility: 'Gale Wings',
        teraType: 'Ghost',
        nature: 'Jolly',
        evs: '248 HP / 8 Atk / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Covert Cloak',
        singlesMoves: ['Brave Bird', 'Will-O-Wisp', 'U-turn', 'Roost'],
        doublesMoves: ['Brave Bird', 'Tailwind', 'Will-O-Wisp', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'impidimp',
    role: 'support',
    stages: [
      makeStage({
        species: 'Impidimp',
        ability: 'Prankster',
        teraType: 'Ghost',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Light Clay',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Reflect', 'Light Screen', 'Foul Play', 'Parting Shot'],
        doublesMoves: ['Fake Out', 'Reflect', 'Light Screen', 'Parting Shot'],
      }),
      makeStage({
        species: 'Morgrem',
        ability: 'Prankster',
        teraType: 'Ghost',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Light Clay',
        singlesMoves: ['Reflect', 'Light Screen', 'Foul Play', 'Parting Shot'],
        doublesMoves: ['Fake Out', 'Reflect', 'Light Screen', 'Parting Shot'],
      }),
      makeStage({
        species: 'Grimmsnarl',
        ability: 'Prankster',
        teraType: 'Ghost',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Light Clay',
        doublesItem: 'Light Clay',
        singlesMoves: ['Reflect', 'Light Screen', 'Spirit Break', 'Parting Shot'],
        doublesMoves: ['Reflect', 'Light Screen', 'Spirit Break', 'Thunder Wave'],
      }),
    ],
  },
  {
    lineId: 'cleffa',
    role: 'support',
    stages: [
      makeStage({
        species: 'Cleffa',
        ability: 'Magic Guard',
        doublesAbility: 'Friend Guard',
        teraType: 'Water',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Disarming Voice', 'Thunder Wave', 'Encore', 'Wish'],
        doublesMoves: ['Encore', 'Helping Hand', 'Icy Wind', 'Protect'],
      }),
      makeStage({
        species: 'Clefairy',
        ability: 'Magic Guard',
        doublesAbility: 'Friend Guard',
        teraType: 'Water',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Moonblast', 'Moonlight', 'Stealth Rock', 'Thunder Wave'],
        doublesMoves: ['Follow Me', 'Helping Hand', 'Life Dew', 'Protect'],
      }),
      makeStage({
        species: 'Clefable',
        ability: 'Magic Guard',
        doublesAbility: 'Unaware',
        teraType: 'Water',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Leftovers',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Moonblast', 'Moonlight', 'Stealth Rock', 'Thunder Wave'],
        doublesMoves: ['Follow Me', 'Moonblast', 'Helping Hand', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'tandemaus',
    role: 'support',
    stages: [
      makeStage({
        species: 'Tandemaus',
        ability: 'Pickup',
        teraType: 'Ghost',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Super Fang', 'Encore', 'U-turn', 'Crunch'],
        doublesMoves: ['Encore', 'Super Fang', 'Helping Hand', 'Protect'],
      }),
      makeStage({
        species: 'Maushold',
        ability: 'Technician',
        doublesAbility: 'Friend Guard',
        teraType: 'Ghost',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Wide Lens',
        doublesItem: 'Safety Goggles',
        singlesMoves: ['Population Bomb', 'Tidy Up', 'Bite', 'Encore'],
        doublesMoves: ['Follow Me', 'Super Fang', 'Helping Hand', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'bounsweet',
    role: 'support',
    stages: [
      makeStage({
        species: 'Bounsweet',
        ability: 'Leaf Guard',
        teraType: 'Grass',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Zen Headbutt', 'Play Rough', 'Rapid Spin', 'Synthesis'],
        doublesMoves: ['Play Rough', 'Helping Hand', 'Synthesis', 'Protect'],
      }),
      makeStage({
        species: 'Steenee',
        ability: 'Sweet Veil',
        teraType: 'Grass',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Magical Leaf', 'Play Rough', 'Rapid Spin', 'Synthesis'],
        doublesMoves: ['Magical Leaf', 'Helping Hand', 'Play Rough', 'Protect'],
      }),
      makeStage({
        species: 'Tsareena',
        ability: 'Queenly Majesty',
        teraType: 'Water',
        nature: 'Adamant',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Wide Lens',
        singlesMoves: ['Power Whip', 'Triple Axel', 'Rapid Spin', 'U-turn'],
        doublesMoves: ['Power Whip', 'Triple Axel', 'Helping Hand', 'Protect'],
      }),
    ],
  },
  {
    lineId: 'pichu',
    role: 'support',
    stages: [
      makeStage({
        species: 'Pichu',
        ability: 'Lightning Rod',
        teraType: 'Electric',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Focus Sash',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Thunderbolt', 'Volt Switch', 'Nuzzle', 'Encore'],
        doublesMoves: ['Fake Out', 'Nuzzle', 'Encore', 'Protect'],
      }),
      makeStage({
        species: 'Pikachu',
        ability: 'Lightning Rod',
        teraType: 'Electric',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Light Ball',
        doublesItem: 'Light Ball',
        singlesMoves: ['Thunderbolt', 'Surf', 'Volt Switch', 'Fake Out'],
        doublesMoves: ['Fake Out', 'Thunderbolt', 'Nuzzle', 'Protect'],
      }),
      makeStage({
        species: 'Raichu',
        ability: 'Lightning Rod',
        teraType: 'Flying',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Thunderbolt', 'Surf', 'Volt Switch', 'Nasty Plot'],
        doublesMoves: ['Fake Out', 'Nuzzle', 'Volt Switch', 'Protect'],
      }),
    ],
  },
  ...buildExtraRoguelikeLines({ makeStage, makeBranchedStage }),
];

const LINE_BY_ID = new Map(ROGUELIKE_EVOLUTION_LINES.map((l) => [l.lineId, l]));
// Alias para compatibilidade com IDs curtos de linhas ramificadas
if (LINE_BY_ID.has('charcadet-ceruledge')) {
  LINE_BY_ID.set('charcadet', LINE_BY_ID.get('charcadet-ceruledge'));
}

const SAFE_UNIQUE_ITEMS = [
  'Sitrus Berry',
  'Leftovers',
  'Focus Sash',
  'Life Orb',
  'Rocky Helmet',
  'Covert Cloak',
  'Safety Goggles',
  'Expert Belt',
  'Lum Berry',
  'Mental Herb',
  'Clear Amulet',
  'Wide Lens',
  'Heavy-Duty Boots',
  'Assault Vest',
  'Choice Scarf',
  'Choice Band',
  'Choice Specs',
  'Muscle Band',
  'Wise Glasses',
  'Scope Lens',
  'Weakness Policy',
  'Salac Berry',
  'Yache Berry',
  'Shuca Berry',
];

export const TOWER_SHOP_COSTS = {
  itemSwap: 70,
  moveSwap: 90,
  abilitySwap: 80,
};

export const TOWER_SHOP_ITEMS = [
  { name: 'Life Orb', category: 'Ofensivo', description: '+30% de dano em golpes ofensivos (perde 10% HP por ataque).' },
  { name: 'Focus Sash', category: 'Defensivo', description: 'Sobrevive com 1 HP a um golpe que daria nocaute em vida cheia.' },
  { name: 'Leftovers', category: 'Sustentação', description: 'Recupera 1/16 do HP máximo ao final de cada turno.' },
  { name: 'Sitrus Berry', category: 'Sustentação', description: 'Recupera 25% do HP ao ficar com 50% ou menos de vida.' },
  { name: 'Choice Band', category: 'Ofensivo', description: '+50% Ataque físico, trava no primeiro golpe escolhido.' },
  { name: 'Choice Specs', category: 'Ofensivo', description: '+50% Ataque Especial, trava no primeiro golpe escolhido.' },
  { name: 'Choice Scarf', category: 'Velocidade', description: '+50% Velocidade, trava no primeiro golpe escolhido.' },
  { name: 'Assault Vest', category: 'Defensivo', description: '+50% Defesa Especial, impede o uso de golpes de Status.' },
  { name: 'Heavy-Duty Boots', category: 'Utilitário', description: 'Ignora dano e efeitos de hazards ao entrar em campo.' },
  { name: 'Rocky Helmet', category: 'Defensivo', description: 'Causa 1/6 de dano a atacantes que fizerem contato físico.' },
  { name: 'Clear Amulet', category: 'Doubles', description: 'Impede reduções de atributos causadas por oponentes (Intimidate, Icy Wind).' },
  { name: 'Covert Cloak', category: 'Doubles', description: 'Bloqueia efeitos secundários de ataques inimigos (Fake Out flinch, Icy Wind).' },
  { name: 'Safety Goggles', category: 'Doubles', description: 'Imune a golpes de pó/esporos (Spore, Rage Powder) e dano climático.' },
  { name: 'Expert Belt', category: 'Ofensivo', description: '+20% de dano em golpes super eficazes.' },
  { name: 'Lum Berry', category: 'Utilitário', description: 'Cura qualquer condição de status ou confusão uma vez.' },
  { name: 'Mental Herb', category: 'Utilitário', description: 'Remove Taunt, Encore, Torment ou Disable uma vez.' },
  { name: 'Wide Lens', category: 'Precisão', description: '+10% de precisão em todos os golpes.' },
  { name: 'Loaded Dice', category: 'Ofensivo', description: 'Golpes multi-hit (2-5x) acertam sempre 4 ou 5 vezes.' },
  { name: 'Light Clay', category: 'Suporte', description: 'Estende a duração de Reflect e Light Screen de 5 para 8 turnos.' },
  { name: 'Throat Spray', category: 'Ofensivo', description: '+1 Ataque Especial ao usar um golpe sonoro (Hyper Voice, Snarl).' },
  { name: 'Scope Lens', category: 'Ofensivo', description: 'Aumenta o estágio de acerto crítico.' },
  { name: 'Air Balloon', category: 'Defensivo', description: 'Garante imunidade a golpes Ground até sofrer um ataque.' },
  { name: 'Weakness Policy', category: 'Ofensivo', description: '+2 Atk e +2 SpA ao receber um ataque super eficaz (uso único).' },
  { name: 'White Herb', category: 'Utilitário', description: 'Restaura reduções de atributos imediatamente (uso único).' },
  { name: 'Mirror Herb', category: 'Ofensivo', description: 'Copia os aumentos de atributos do adversário uma vez.' },
  { name: 'Punching Glove', category: 'Ofensivo', description: '+10% de dano em golpes de soco e evita efeitos de contato.' },
  { name: 'Ability Shield', category: 'Utilitário', description: 'Protege a habilidade do usuário contra supressão ou troca.' },
  { name: 'Protective Pads', category: 'Ofensivo', description: 'Evita efeitos de contato (Rocky Helmet, Rough Skin, Flame Body).' },
  { name: 'Muscle Band', category: 'Ofensivo', description: '+10% de dano em todos os golpes físicos sem travar golpes.' },
  { name: 'Wise Glasses', category: 'Ofensivo', description: '+10% de dano em todos os golpes especiais sem travar golpes.' },
  { name: 'Eject Button', category: 'Suporte', description: 'Troca imediatamente de campo após sofrer um ataque.' },
  { name: 'Eject Pack', category: 'Suporte', description: 'Troca imediatamente de campo ao ter qualquer atributo reduzido.' },
  { name: 'Red Card', category: 'Defensivo', description: 'Força o atacante inimigo a sair de campo após causar dano.' },
  { name: 'Black Sludge', category: 'Sustentação', description: 'Recupera 1/16 do HP por turno em Pokémon do tipo Poison.' },
  { name: 'Yache Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Ice super eficaz.' },
  { name: 'Shuca Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Ground super eficaz.' },
  { name: 'Occa Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Fire super eficaz.' },
  { name: 'Chople Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Fighting super eficaz.' },
  { name: 'Colbur Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Dark super eficaz.' },
  { name: 'Roseli Berry', category: 'Resistência', description: 'Reduz pela metade o dano de um golpe Fairy super eficaz.' },
  { name: 'Eviolite', category: 'Evolução', description: '+50% Def e SpD para Pokémon que ainda podem evoluir.', requiresNotFullyEvolved: true },
];

export const TOWER_SHOP_STOCK_SIZE = 9;

export function rollTowerShopItems({
  seedKey = '',
  format = 'singles',
  party = [],
  count = TOWER_SHOP_STOCK_SIZE,
} = {}) {
  const rng = createSeededRng(hashSeed(`shop-items:${seedKey}:${format}`));
  const hasPreEvo = (party || []).some((m) => {
    const line = getEvolutionLine(m.lineId);
    if (!line) return false;
    return (Number(m.stageIndex) || 0) < line.stages.length - 1;
  });

  const heldItems = new Set();
  for (const m of party || []) {
    const built = getBuildForMember(m, format);
    if (built?.item) heldItems.add(built.item);
  }

  let pool = TOWER_SHOP_ITEMS.filter((it) => !it.requiresNotFullyEvolved || hasPreEvo);
  const nonDuplicate = pool.filter((it) => !heldItems.has(it.name));
  if (nonDuplicate.length >= count) {
    pool = nonDuplicate;
  }

  // Embaralha com Fisher-Yates determinístico e prioriza diversidade de categorias competitivas
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const picked = [];
  const usedNames = new Set();
  const desiredCategories =
    format === 'doubles'
      ? ['Ofensivo', 'Doubles', 'Defensivo', 'Sustentação', 'Velocidade', 'Utilitário', 'Resistência']
      : ['Ofensivo', 'Defensivo', 'Sustentação', 'Velocidade', 'Utilitário', 'Suporte', 'Resistência'];

  for (const cat of desiredCategories) {
    if (picked.length >= count) break;
    const match = shuffled.find((it) => it.category === cat && !usedNames.has(it.name));
    if (match) {
      picked.push(match);
      usedNames.add(match.name);
    }
  }

  for (const it of shuffled) {
    if (picked.length >= count) break;
    if (!usedNames.has(it.name)) {
      picked.push(it);
      usedNames.add(it.name);
    }
  }

  return picked;
}

export function getTowerCoinsRewardForFloor(floorNumber, isMilestone = false) {
  const floor = Math.max(1, Number(floorNumber) || 1);
  return 75 + floor * 15 + (isMilestone ? 60 : 0);
}

export const TOWER_ENEMY_TIERS = ['easy', 'normal', 'hard'];

export const TOWER_SHOP_DIVISIONS = ['items', 'moves', 'abilities'];

export const TOWER_ENEMY_TIER_CONFIG = {
  easy: {
    tier: 'easy',
    label: 'Fácil',
    rewardMultiplier: 0.8,
    bstWeightDelta: -0.015,
    evoOffset: -1,
    difficulty: 'tactical',
    difficultyLabel: 'Tático',
    levelDelta: -1,
    difficultyNote: 'Elenco mais brando · 0,8x moedas',
  },
  normal: {
    tier: 'normal',
    label: 'Normal',
    rewardMultiplier: 1.0,
    bstWeightDelta: 0,
    evoOffset: 0,
    difficulty: 'advanced',
    difficultyLabel: 'Avançado',
    levelDelta: 0,
    difficultyNote: 'Equilíbrio padrão da Torre · 1,0x moedas',
  },
  hard: {
    tier: 'hard',
    label: 'Difícil',
    rewardMultiplier: 1.35,
    bstWeightDelta: 0.018,
    evoOffset: 1,
    difficulty: 'master',
    difficultyLabel: 'Mestre',
    levelDelta: 1,
    difficultyNote: 'Maior poder e sinergia · 1,35x moedas',
  },
  milestone: {
    tier: 'milestone',
    label: 'Chefe de Marco',
    rewardMultiplier: 1.0,
    bstWeightDelta: 0.01,
    evoOffset: 0,
    difficulty: 'master',
    difficultyLabel: 'Marco',
    levelDelta: 0,
    difficultyNote: 'Convergência do setor · recompensa de marco',
  },
};

export function getTowerCoinsRewardForTier(floorNumber, isMilestone = false, tier = 'normal') {
  const base = getTowerCoinsRewardForFloor(floorNumber, isMilestone);
  const cfg =
    TOWER_ENEMY_TIER_CONFIG[isMilestone ? 'milestone' : tier] || TOWER_ENEMY_TIER_CONFIG.normal;
  return Math.max(20, Math.round(base * cfg.rewardMultiplier));
}

const TOWER_TYPE_LABELS_PT = {
  Normal: 'Normal',
  Fire: 'Fogo',
  Water: 'Água',
  Electric: 'Elétrico',
  Grass: 'Grama',
  Ice: 'Gelo',
  Fighting: 'Lutador',
  Poison: 'Venenoso',
  Ground: 'Terra',
  Flying: 'Voador',
  Psychic: 'Psíquico',
  Bug: 'Inseto',
  Rock: 'Pedra',
  Ghost: 'Fantasma',
  Dragon: 'Dragão',
  Dark: 'Sombrio',
  Steel: 'Aço',
  Fairy: 'Fada',
};

const TOWER_TIER_TRAINER_POOLS = {
  easy: [
    { name: 'Novato Caio', title: 'Estudante da Torre' },
    { name: 'Escoteira Livia', title: 'Viajante Regional' },
    { name: 'Aprendiz Tomás', title: 'Desafiante em Treino' },
    { name: 'Técnica Bia', title: 'Pesquisadora Júnior' },
    { name: 'Corredor Igor', title: 'Velocista Amador' },
    { name: 'Guardiã Nina', title: 'Observadora do Setor' },
  ],
  normal: [
    { name: 'Estrategista Mateus', title: 'Competidor da Torre' },
    { name: 'Duelista Sofia', title: 'Especialista Tática' },
    { name: 'Capitão Diego', title: 'Veterano Regional' },
    { name: 'Analista Clara', title: 'Tática do Circuito' },
    { name: 'Mestre Rafael', title: 'Desafiante Avançado' },
    { name: 'Tática Camila', title: 'Comandante de Campo' },
  ],
  hard: [
    { name: 'Executor Viktor', title: 'Elite da Torre' },
    { name: 'Soberana Helena', title: 'Carrasco do Setor' },
    { name: 'Comandante Nereo', title: 'Estrategista Implacável' },
    { name: 'Oráculo Mirella', title: 'Mestra das Leituras' },
    { name: 'Inquisidor Solano', title: 'Vanguarda de Elite' },
    { name: 'General Íris', title: 'Líder de Alto Risco' },
  ],
};

export function getTowerTrainerForTier({
  floorNumber = 1,
  tier = 'normal',
  seedKey = '',
  baseBossName = 'Desafiante',
  baseBossTitle = 'Treinador da Torre',
}) {
  if (tier === 'milestone') {
    return { name: baseBossName, title: baseBossTitle };
  }
  const safeTier = TOWER_ENEMY_TIERS.includes(tier) ? tier : 'normal';
  if (safeTier === 'normal' && baseBossName) {
    return { name: baseBossName, title: baseBossTitle };
  }
  const pool = TOWER_TIER_TRAINER_POOLS[safeTier] || TOWER_TIER_TRAINER_POOLS.normal;
  const rng = createSeededRng(hashSeed(`trainer:${seedKey}:f${floorNumber}:${safeTier}`));
  const picked = pool[Math.floor(rng() * pool.length)];
  return picked || { name: baseBossName, title: baseBossTitle };
}

export function computeEnemyTeamSummary(members = [], format = 'singles', maxKeySprites = 3) {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const typeCounts = new Map();
  const roleCounts = { physical: 0, special: 0, bulky: 0, support: 0 };
  const keySprites = [];

  for (const member of members) {
    const line = getEvolutionLine(member.lineId);
    const resolved = getBuildForMember(member, normalizedFormat);
    if (!resolved) continue;
    const sp = Dex.species.get(resolved.stage.species);
    if (sp?.exists && Array.isArray(sp.types)) {
      sp.types.forEach((t, idx) => {
        const weight = idx === 0 ? 1.2 : 1;
        typeCounts.set(t, (typeCounts.get(t) || 0) + weight);
      });
    }
    if (line?.role && Object.prototype.hasOwnProperty.call(roleCounts, line.role)) {
      roleCounts[line.role] += 1;
    }
    if (keySprites.length < maxKeySprites) {
      keySprites.push({
        species: resolved.stage.species,
        spriteId: sp?.exists && sp.spriteid ? sp.spriteid : resolved.stage.species.toLowerCase(),
        dexNum: sp?.exists ? sp.num : 0,
      });
    }
  }

  let dominantType = 'Normal';
  let bestTypeScore = -1;
  for (const [typeName, score] of typeCounts.entries()) {
    if (score > bestTypeScore) {
      bestTypeScore = score;
      dominantType = typeName;
    }
  }

  const sortedRoles = Object.entries(roleCounts).sort((a, b) => b[1] - a[1]);
  const [topRole, topCount] = sortedRoles[0] || ['physical', 0];
  const [, secondCount] = sortedRoles[1] || ['special', 0];
  let specialty = 'Equilibrado';
  if (topCount >= secondCount + 1 && topCount >= 2) {
    if (topRole === 'physical') specialty = 'Ofensiva Física';
    else if (topRole === 'special') specialty = 'Pressão Especial';
    else if (topRole === 'bulky') specialty = 'Defensivo';
    else if (topRole === 'support') specialty = 'Controle & Suporte';
  }

  return {
    dominantType,
    dominantTypeLabel: TOWER_TYPE_LABELS_PT[dominantType] || dominantType,
    specialty,
    keySprites,
  };
}

export function getEvolutionLine(lineId) {
  return LINE_BY_ID.get(lineId) || null;
}

export function getStageBranches(line, stageIndex) {
  if (!line) return [];
  const clamped = Math.max(0, Math.min(line.stages.length - 1, Number(stageIndex) || 0));
  const entry = line.stages[clamped];
  if (!entry || !entry.isBranched || !entry.branches) return [];
  return Object.entries(entry.branches).map(([branchId, stage]) => ({ branchId, stage }));
}

export function resolveStageFromLine(line, stageIndex, branchId = null) {
  if (!line) return null;
  const clamped = Math.max(0, Math.min(line.stages.length - 1, Number(stageIndex) || 0));
  const entry = line.stages[clamped];
  if (!entry) return null;
  if (entry.isBranched && entry.branches) {
    if (branchId && entry.branches[branchId]) {
      return entry.branches[branchId];
    }
    return entry.branches[entry.defaultBranchId] || Object.values(entry.branches)[0] || null;
  }
  return entry;
}

export function getStageForMember(lineId, stageIndex, branchId = null) {
  const line = getEvolutionLine(lineId);
  if (!line) return null;
  return resolveStageFromLine(line, stageIndex, branchId);
}

const AI_FORBIDDEN_PROTECT_IDS = new Set([
  'protect',
  'detect',
  'spikyshield',
  'kingsshield',
  'banefulbunker',
  'obstruct',
  'silktrap',
  'burningbulwark',
  'maxguard',
  'endure',
]);

const CHOICE_OR_VEST_ITEMS = new Set([
  'Assault Vest',
  'Choice Band',
  'Choice Specs',
  'Choice Scarf',
]);

export function replaceProtectMovesForSpecies(speciesName, moves = [], format = 'singles', item = '') {
  const safeMoves = Array.isArray(moves) ? moves.slice(0, 4) : [];
  const hasProtect = safeMoves.some((mv) => AI_FORBIDDEN_PROTECT_IDS.has(Dex.toID(mv)));
  if (!hasProtect) return safeMoves;

  const sp = Dex.species.get(speciesName);
  const legalIds = getLearnsetMoveIdsForSpecies(speciesName);
  const usedIds = new Set(
    safeMoves
      .filter((mv) => !AI_FORBIDDEN_PROTECT_IDS.has(Dex.toID(mv)))
      .map((mv) => Dex.toID(mv))
  );
  const blockStatus = CHOICE_OR_VEST_ITEMS.has(item);
  const stats = sp?.baseStats || { atk: 80, spa: 80 };
  const preferPhysical = stats.atk >= stats.spa + 15;
  const preferSpecial = stats.spa >= stats.atk + 15;

  const scoredCandidates = [];
  for (const moveId of legalIds) {
    if (usedIds.has(moveId) || AI_FORBIDDEN_PROTECT_IDS.has(moveId)) continue;
    const mv = Dex.moves.get(moveId);
    if (!mv || !mv.exists || mv.isNonstandard || mv.isZ || mv.isMax || mv.id === 'terablast' || FORBIDDEN_COMPLEX_AI_MOVES.has(mv.id)) continue;
    if (mv.flags?.charge || mv.flags?.recharge || mv.ohko || mv.selfdestruct) continue;
    if (blockStatus && mv.category === 'Status') continue;

    let score = 0;
    const isStab = sp?.types?.includes(mv.type);

    if (mv.category === 'Status') {
      if (!HIGH_VALUE_UTILITY_MOVES.has(mv.id)) continue;
      score = 72;
      if (
        format === 'doubles' &&
        ['tailwind', 'trickroom', 'helpinghand', 'followme', 'taunt', 'encore', 'willowisp', 'thunderwave', 'yawn', 'haze'].includes(mv.id)
      ) {
        score += 24;
      } else if (
        format !== 'doubles' &&
        ['swordsdance', 'nastyplot', 'dragondance', 'calmmind', 'bulkup', 'roost', 'recover', 'slackoff', 'stealthrock', 'willowisp', 'thunderwave', 'encore', 'taunt', 'substitute'].includes(mv.id)
      ) {
        score += 22;
      }
    } else {
      if (mv.basePower < 40 && !HIGH_VALUE_PRIORITY_OR_MULTI_MOVES.has(mv.id)) continue;
      if (typeof mv.accuracy === 'number' && mv.accuracy < 75 && !['focusblast', 'hurricane', 'blizzard', 'hydropump', 'stoneedge'].includes(mv.id)) continue;
      score = (mv.basePower || 55) + (isStab ? 26 : 0) + (mv.priority > 0 ? 22 : 0);
      if (preferPhysical && mv.category === 'Special' && !['icywind', 'snarl', 'electroweb'].includes(mv.id)) score -= 35;
      if (preferSpecial && mv.category === 'Physical' && !['fakeout', 'uturn', 'knockoff', 'rapidspin', 'bodypress'].includes(mv.id)) score -= 35;
      if (['uturn', 'voltswitch', 'flipturn', 'knockoff', 'fakeout', 'icywind', 'snarl', 'electroweb'].includes(mv.id)) score += 24;
      if (format === 'doubles' && mv.target === 'allAdjacentFoes') score += 16;
    }

    scoredCandidates.push({ name: mv.name, id: mv.id, score });
  }

  scoredCandidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  // Fallback seguro caso a espécie (estágio base) tenha learnset muito curto
  if (scoredCandidates.length === 0) {
    for (const moveId of legalIds) {
      if (usedIds.has(moveId) || AI_FORBIDDEN_PROTECT_IDS.has(moveId)) continue;
      const mv = Dex.moves.get(moveId);
      if (!mv || !mv.exists || mv.isNonstandard || mv.id === 'terablast') continue;
      if (blockStatus && mv.category === 'Status') continue;
      scoredCandidates.push({ name: mv.name, id: mv.id, score: mv.basePower || 20 });
    }
    scoredCandidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }

  const nextMoves = safeMoves.map((mv) => {
    if (!AI_FORBIDDEN_PROTECT_IDS.has(Dex.toID(mv))) return mv;
    const replacement = scoredCandidates.find((c) => !usedIds.has(c.id));
    if (replacement) {
      usedIds.add(replacement.id);
      return replacement.name;
    }
    return mv;
  });

  return nextMoves;
}

export function getBuildForMember(member, format = 'singles', options = {}) {
  const line = getEvolutionLine(member.lineId);
  if (!line) return null;
  const stageIdx = Math.max(0, Math.min(line.stages.length - 1, Number(member.stageIndex) || 0));
  const stage = resolveStageFromLine(line, stageIdx, member.branchId);
  if (!stage) return null;

  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const sets = normalizedFormat === 'doubles'
    ? (Array.isArray(stage.doublesSets) && stage.doublesSets.length > 0 ? stage.doublesSets : [stage.doubles])
    : (Array.isArray(stage.singlesSets) && stage.singlesSets.length > 0 ? stage.singlesSets : [stage.singles]);

  const setIdx = Math.abs(Number(member.setIndex) || 0) % sets.length;
  const baseBuild = sets[setIdx] || sets[0];
  const isFinal = stageIdx >= line.stages.length - 1;

  let item = member.customItem || baseBuild.item;
  if (item === 'Eviolite' && isFinal) {
    item = baseBuild.item === 'Eviolite' ? 'Sitrus Berry' : baseBuild.item;
  }

  let moves = baseBuild.moves.slice(0, 4);
  if (Array.isArray(member.customMoves) && member.customMoves.length === 4) {
    moves = sanitizeCustomMovesForStage(stage.species, member.customMoves, baseBuild.moves);
  }

  if (options.forbidProtect || member.forbidProtect) {
    moves = replaceProtectMovesForSpecies(stage.species, moves, normalizedFormat, item);
  }

  // Assault Vest não permite golpes de Status — troca automaticamente para item seguro se houver conflito
  if (item === 'Assault Vest' && moves.some((mv) => Dex.moves.get(mv)?.category === 'Status')) {
    item = baseBuild.item !== 'Assault Vest' ? baseBuild.item : 'Sitrus Berry';
  }

  let ability = baseBuild.ability;
  if (member.customAbility && isAbilityLegalForSpecies(stage.species, member.customAbility)) {
    const canonicalAbility = Dex.abilities.get(member.customAbility);
    if (canonicalAbility?.exists) {
      ability = canonicalAbility.name;
    }
  }

  return {
    stage,
    stageIdx,
    setIndex: setIdx,
    setLabel: baseBuild.label || (setIdx === 0 ? 'Padrão' : 'Variante'),
    ability,
    item,
    teraType: null,
    nature: baseBuild.nature,
    evs: baseBuild.evs,
    moves,
  };
}

export function getLegalAbilitiesForSpecies(speciesName) {
  const sp = Dex.species.get(speciesName);
  if (!sp || !sp.exists || !sp.abilities) return [];
  const entries = [];
  const seen = new Set();
  for (const [slot, abName] of Object.entries(sp.abilities)) {
    if (!abName) continue;
    const ab = Dex.abilities.get(abName);
    if (!ab || !ab.exists || ab.isNonstandard) continue;
    if (seen.has(ab.id)) continue;
    seen.add(ab.id);
    entries.push({
      name: ab.name,
      slot,
      isHidden: slot === 'H',
      shortDesc: ab.shortDesc || ab.desc || '',
    });
  }
  return entries;
}

export function isAbilityLegalForSpecies(speciesName, abilityName) {
  const ab = Dex.abilities.get(abilityName);
  if (!ab || !ab.exists) return false;
  return getLegalAbilitiesForSpecies(speciesName).some((entry) => Dex.toID(entry.name) === ab.id);
}

export function getLegalAbilitiesForMember(member, format = 'singles') {
  const resolved = getBuildForMember(member, format);
  if (!resolved) return [];
  return getLegalAbilitiesForSpecies(resolved.stage.species);
}

export function sanitizeCustomMovesForStage(speciesName, customMoves, fallbackMoves) {
  const result = [];
  const used = new Set();
  for (const mv of customMoves || []) {
    const mvObj = Dex.moves.get(mv);
    if (mvObj && mvObj.exists && !FORBIDDEN_COMPLEX_AI_MOVES.has(mvObj.id) && isMoveLegalForSpecies(speciesName, mv)) {
      const id = Dex.toID(mv);
      if (!used.has(id)) {
        result.push(mvObj.name);
        used.add(id);
      }
    }
  }
  for (const fb of fallbackMoves || []) {
    if (result.length >= 4) break;
    const mvObj = Dex.moves.get(fb);
    if (!mvObj || !mvObj.exists || FORBIDDEN_COMPLEX_AI_MOVES.has(mvObj.id)) continue;
    const id = Dex.toID(fb);
    if (!used.has(id)) {
      result.push(mvObj.name);
      used.add(id);
    }
  }
  return result.slice(0, 4);
}

export function getCuratedShopMovesForMember(member, format = 'singles', limit = 18) {
  const resolved = getBuildForMember(member, format);
  if (!resolved) return [];
  const sp = Dex.species.get(resolved.stage.species);
  if (!sp || !sp.exists) return [];

  const legalIds = getLearnsetMoveIdsForSpecies(sp.name);
  const currentMoveIds = new Set(resolved.moves.map((m) => Dex.toID(m)));
  const stats = sp.baseStats || { atk: 80, spa: 80 };
  const preferPhysical = stats.atk >= stats.spa + 15;
  const preferSpecial = stats.spa >= stats.atk + 15;

  const list = [];
  for (const moveId of legalIds) {
    if (currentMoveIds.has(moveId)) continue;
    const mv = Dex.moves.get(moveId);
    if (!mv || !mv.exists || mv.isNonstandard || mv.isZ || mv.isMax || mv.id === 'terablast') continue;
    if (mv.flags?.charge || mv.flags?.recharge || mv.ohko || mv.selfdestruct) continue;

    let score = 0;
    const isStab = sp.types?.includes(mv.type);

    if (mv.category === 'Status') {
      if (!HIGH_VALUE_UTILITY_MOVES.has(mv.id)) continue;
      score = 82;
      if (format === 'doubles' && ['protect', 'tailwind', 'trickroom', 'helpinghand', 'followme', 'wideguard', 'taunt', 'encore', 'willowisp', 'thunderwave', 'yawn'].includes(mv.id)) {
        score += 24;
      } else if (format !== 'doubles' && ['swordsdance', 'nastyplot', 'dragondance', 'calmmind', 'bulkup', 'roost', 'recover', 'slackoff', 'stealthrock', 'spikes', 'willowisp', 'thunderwave', 'encore', 'taunt', 'substitute', 'trick'].includes(mv.id)) {
        score += 22;
      }
    } else {
      if (mv.basePower < 45 && !HIGH_VALUE_PRIORITY_OR_MULTI_MOVES.has(mv.id)) continue;
      if (typeof mv.accuracy === 'number' && mv.accuracy < 75 && !['focusblast', 'hurricane', 'blizzard', 'hydropump', 'stoneedge'].includes(mv.id)) continue;
      score = (mv.basePower || 55) + (isStab ? 26 : 0) + (mv.priority > 0 ? 22 : 0);
      if (preferPhysical && mv.category === 'Special' && !['icywind', 'snarl', 'electroweb'].includes(mv.id)) score -= 35;
      if (preferSpecial && mv.category === 'Physical' && !['fakeout', 'uturn', 'knockoff', 'rapidspin', 'bodypress'].includes(mv.id)) score -= 35;
      if (['uturn', 'voltswitch', 'flipturn', 'knockoff', 'fakeout', 'icywind', 'snarl', 'electroweb'].includes(mv.id)) score += 26;
      if (format === 'doubles' && mv.target === 'allAdjacentFoes') score += 16;
    }

    if (score < 58) continue;

    list.push({
      name: mv.name,
      type: mv.type,
      category: mv.category,
      basePower: mv.basePower || 0,
      accuracy: mv.accuracy === true ? 100 : (mv.accuracy || 100),
      priority: mv.priority || 0,
      shortDesc: mv.shortDesc || '',
      score,
    });
  }

  list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return list.slice(0, limit).map(({ score: _score, ...rest }) => rest);
}

/**
 * A partir do Andar 7 (ou antes com Augments), todas as ofertas de recrutamento são 100% estágio final evoluído.
 */
export function getRecruitStageForFloor(line, floorNumber, options = {}) {
  if (!line) return 0;
  const maxIdx = line.stages.length - 1;
  const forceFinalFloor = Math.max(1, Number(options.forceFinalFloor) || 7);
  if (options.forceFinal || floorNumber >= forceFinalFloor) return maxIdx;
  const baseStage = floorNumber <= 3 ? 0 : Math.min(maxIdx, maxIdx === 2 ? 1 : 0);
  const boost = Math.max(0, Number(options.stageBoost) || 0);
  return Math.min(maxIdx, baseStage + boost);
}

export function getNextEvolutionInfo(lineId, stageIndex, battlesWon) {
  const line = getEvolutionLine(lineId);
  if (!line) return null;
  const maxIdx = line.stages.length - 1;
  if (stageIndex >= maxIdx) return null;

  const targetStage = stageIndex + 1;
  const branches = getStageBranches(line, targetStage);
  const nextSpecies =
    branches.length > 0
      ? branches.map((b) => b.stage.species).join(' / ')
      : line.stages[targetStage].species;
  const requiredBattles = maxIdx === 2 ? (stageIndex === 0 ? 2 : 4) : 3;
  return {
    nextSpecies,
    branchSpecies: branches.map((b) => b.stage.species),
    isBranched: branches.length > 0,
    battlesRemaining: Math.max(0, requiredBattles - (Number(battlesWon) || 0)),
    requiredBattles,
  };
}

export function getSpeciesDexKey(speciesName) {
  const sp = Dex.species.get(speciesName);
  if (sp && sp.exists) {
    if (sp.num > 0) return `dex:${sp.num}`;
    return `base:${Dex.toID(sp.baseSpecies || sp.name)}`;
  }
  return `raw:${Dex.toID(speciesName)}`;
}

export function getLineDexKey(lineOrId) {
  const line = typeof lineOrId === 'string' ? getEvolutionLine(lineOrId) : lineOrId;
  if (!line || !Array.isArray(line.stages) || line.stages.length === 0) return null;
  const baseStage = resolveStageFromLine(line, 0);
  return baseStage?.species ? getSpeciesDexKey(baseStage.species) : null;
}

const CHOICE_ITEMS_SET = new Set(['choiceband', 'choicespecs', 'choicescarf']);

function pickSafeUniqueItemForBuild(member, resolved, usedItemIds) {
  const line = getEvolutionLine(member.lineId);
  const isFinal = line ? resolved.stageIdx >= line.stages.length - 1 : true;
  const hasStatus = Array.isArray(resolved.moves)
    ? resolved.moves.some((mv) => Dex.moves.get(mv)?.category === 'Status')
    : false;

  const isSafe = (itemName) => {
    const id = Dex.toID(itemName);
    if (!id || usedItemIds.has(id)) return false;
    if (id === 'eviolite' && isFinal) return false;
    if (id === 'assaultvest' && hasStatus) return false;
    if (CHOICE_ITEMS_SET.has(id) && hasStatus) return false;
    return true;
  };

  const preferred = SAFE_UNIQUE_ITEMS.find(isSafe);
  if (preferred) return preferred;
  return (
    SAFE_UNIQUE_ITEMS.find((item) => {
      const id = Dex.toID(item);
      if (!id || usedItemIds.has(id)) return false;
      if (id === 'eviolite' && isFinal) return false;
      if (id === 'assaultvest' && hasStatus) return false;
      return true;
    }) || resolved.item
  );
}

/**
 * Resolve builds de uma equipe inteira garantindo:
 * - Item Clause estrito (zero itens repetidos entre os Pokémon da equipe, Singles e Doubles)
 * - Prioriza itens comprados/customizados (customItem) antes de itens padrão que colidam
 * - Species Clause estrito (zero espécies repetidas, inclusive formas regionais)
 */
export function resolveUniqueTeamBuilds(party = [], format = 'singles') {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const rawBuilds = party
    .map((member, index) => {
      const resolved = getBuildForMember(member, normalizedFormat);
      if (!resolved) return null;
      return { member, resolved, index };
    })
    .filter(Boolean);

  // Deduplica espécies mantendo a primeira ocorrência
  const seenSpeciesKeys = new Set();
  const deduped = [];
  for (const entry of rawBuilds) {
    const speciesKey = getSpeciesDexKey(entry.resolved.stage.species);
    if (seenSpeciesKeys.has(speciesKey)) continue;
    seenSpeciesKeys.add(speciesKey);
    deduped.push(entry);
  }

  // Reserva itens customizados (comprados na Loja / Augments) primeiro para respeitar a escolha do jogador
  const usedItemIds = new Set();
  const assignedItems = new Map();

  for (const entry of deduped) {
    if (!entry.member.customItem) continue;
    const itemId = Dex.toID(entry.resolved.item);
    if (itemId && !usedItemIds.has(itemId)) {
      usedItemIds.add(itemId);
      assignedItems.set(entry.index, entry.resolved.item);
    }
  }

  // Depois atribui itens padrão ou fallbacks seguros únicos para o restante da equipe
  for (const entry of deduped) {
    if (assignedItems.has(entry.index)) continue;
    const itemId = Dex.toID(entry.resolved.item);
    let chosenItem = entry.resolved.item;
    if (!itemId || usedItemIds.has(itemId)) {
      chosenItem = pickSafeUniqueItemForBuild(entry.member, entry.resolved, usedItemIds);
    }
    usedItemIds.add(Dex.toID(chosenItem));
    assignedItems.set(entry.index, chosenItem);
  }

  return deduped.map((entry) => ({
    member: entry.member,
    resolved: {
      ...entry.resolved,
      item: assignedItems.get(entry.index) || entry.resolved.item,
    },
  }));
}

export function buildMemberPreview(member, format = 'singles', options = {}) {
  const line = getEvolutionLine(member.lineId);
  if (!line) return null;
  const resolved = getBuildForMember(member, format);
  if (!resolved) return null;
  const { stage, stageIdx } = resolved;
  const sp = Dex.species.get(stage.species);
  const nextEvo = getNextEvolutionInfo(member.lineId, stageIdx, member.battlesWon || 0);
  const explicitLevelBase =
    typeof options.explicitLevelBase === 'number' ? options.explicitLevelBase : null;
  const teamLevelBonus = Number(options.teamLevelBonus) || 0;
  const computedLevel =
    explicitLevelBase !== null
      ? Math.max(
          1,
          Math.min(100, explicitLevelBase + teamLevelBonus + (Number(member.levelOffset) || 0))
        )
      : undefined;

  return {
    lineId: line.lineId,
    role: line.role,
    stageIndex: stageIdx,
    maxStageIndex: line.stages.length - 1,
    isFinalStage: stageIdx >= line.stages.length - 1,
    branchId: member.branchId || null,
    setIndex: resolved.setIndex,
    setLabel: resolved.setLabel,
    battlesWon: member.battlesWon || 0,
    nextEvolutionSpecies: nextEvo?.nextSpecies || null,
    nextEvolutionIsBranched: Boolean(nextEvo?.isBranched),
    battlesUntilEvolution: nextEvo?.battlesRemaining ?? null,
    ...(typeof computedLevel === 'number' ? { level: computedLevel } : {}),
    species: sp && sp.exists ? sp.name : stage.species,
    speciesId: sp && sp.exists ? sp.id : stage.species.toLowerCase().replace(/[^a-z0-9]/g, ''),
    spriteId: sp && sp.exists && sp.spriteid ? sp.spriteid : stage.species.toLowerCase().replace(/[^a-z0-9-]/g, ''),
    dexNum: sp && sp.exists ? sp.num : 0,
    types: sp && sp.exists && sp.types ? sp.types : ['Normal'],
    item: options.overrideItem || resolved.item,
    ability: resolved.ability,
    teraType: null,
    moves: resolved.moves,
  };
}

export function buildRoguelikePartyPreviews(party = [], format = 'singles', options = {}) {
  return resolveUniqueTeamBuilds(party, format)
    .map(({ member, resolved }) =>
      buildMemberPreview(member, format, { ...options, overrideItem: resolved.item })
    )
    .filter(Boolean);
}

/**
 * Resolve as opções de draft/recrutamento garantindo que:
 * - Cada opção tenha um item ÚNICO entre todas as opções exibidas (ex.: 6 itens diferentes nos 6 iniciais)
 * - Nenhuma opção colida com os itens já equipados na equipe atual (party)
 * - Funciona também para runs antigas salvas sem `customItem` gravado em `pendingChoices`
 */
export function resolveUniqueChoicePreviews(
  choices = [],
  party = [],
  format = 'singles',
  options = {}
) {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const usedItemIds = new Set(
    resolveUniqueTeamBuilds(party, normalizedFormat).map(({ resolved }) => Dex.toID(resolved.item))
  );

  return choices
    .map((choice) => {
      const member = {
        lineId: choice.lineId,
        stageIndex: choice.stageIndex || 0,
        branchId: choice.branchId || null,
        setIndex: choice.setIndex || 0,
        levelOffset: Number(choice.levelOffset) || 0,
        customItem: choice.customItem || null,
        battlesWon: 0,
      };
      const resolved = getBuildForMember(member, normalizedFormat);
      if (!resolved) return null;

      let chosenItem = resolved.item;
      const itemId = Dex.toID(chosenItem);
      if (!itemId || usedItemIds.has(itemId)) {
        chosenItem = pickSafeUniqueItemForBuild(member, resolved, usedItemIds);
      }
      usedItemIds.add(Dex.toID(chosenItem));

      const preview = buildMemberPreview(member, normalizedFormat, {
        ...options,
        overrideItem: chosenItem,
      });
      if (!preview) return null;

      return {
        choiceId: choice.choiceId,
        lineId: choice.lineId,
        stageIndex: choice.stageIndex || 0,
        branchId: choice.branchId || null,
        setIndex: choice.setIndex || 0,
        levelOffset: Number(choice.levelOffset) || 0,
        customItem: chosenItem,
        preview,
      };
    })
    .filter(Boolean);
}

/**
 * Converte a equipe atual da run roguelike em PokéPaste válido para Showdown,
 * garantindo Item Clause (itens únicos) em Doubles e 0 Terastallization.
 * No modo Augments, aplica nível explícito por Pokémon (ex.: Nv. 50 + bônus de Augment).
 */
export function buildRoguelikePartyPokePaste(party, format = 'singles', options = {}) {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const explicitLevelBase =
    typeof options.explicitLevelBase === 'number' ? options.explicitLevelBase : null;
  const teamLevelBonus = Number(options.teamLevelBonus) || 0;

  const blocks = resolveUniqueTeamBuilds(party, normalizedFormat).map(({ member, resolved }) => {
    const { stage } = resolved;

    const lines = [
      `${stage.species} @ ${resolved.item}`,
      `Ability: ${resolved.ability}`,
    ];
    if (explicitLevelBase !== null) {
      const memberLevel = Math.max(
        1,
        Math.min(100, explicitLevelBase + teamLevelBonus + (Number(member.levelOffset) || 0))
      );
      lines.push(`Level: ${memberLevel}`);
    } else if (normalizedFormat === 'doubles') {
      lines.push('Level: 50');
    }
    lines.push(`EVs: ${resolved.evs}`);
    lines.push(`${resolved.nature} Nature`);
    for (const mv of resolved.moves) {
      lines.push(`- ${mv}`);
    }
    return lines.join('\n');
  });

  return blocks.join('\n\n');
}

/**
 * Random Seletivo: sorteia opções distintas de Pokémon garantindo:
 * - Nenhuma linha evolutiva repetida com a equipe atual
 * - Papéis variados (prioriza papéis que faltam na equipe)
 * - Tipos primários distintos entre as escolhas
 * - A partir do Andar 7 (ou antes com Augments), apenas Pokémon totalmente evoluídos (estágio final)
 * - Sorteia também variante de moveset (setIndex) e ramo evolutivo quando já no estágio final
 */
export function rollSelectiveRandomChoices({
  party = [],
  floorNumber = 1,
  format = 'singles',
  seedKey = '',
  count = 3,
  excludeLineIds = [],
  forceFinalFloor = 7,
  stageBoost = 0,
  forceFinal = false,
  bonusLevel = 0,
  explicitLevelBase = null,
  teamLevelBonus = 0,
}) {
  if (count <= 0) return [];
  const rng = createSeededRng(hashSeed(`${seedKey}:${floorNumber}:${party.length}`));
  const ownedLines = new Set([...party.map((m) => m.lineId), ...(excludeLineIds || [])]);
  const ownedDexKeys = new Set(
    [...party.map((m) => getLineDexKey(m.lineId)), ...(excludeLineIds || []).map((id) => getLineDexKey(id))]
      .filter(Boolean)
  );
  let available = ROGUELIKE_EVOLUTION_LINES.filter(
    (line) => !ownedLines.has(line.lineId) && !ownedDexKeys.has(getLineDexKey(line))
  );
  if (available.length < count) {
    const strictlyOwned = new Set(party.map((m) => m.lineId));
    const strictlyOwnedDex = new Set(party.map((m) => getLineDexKey(m.lineId)).filter(Boolean));
    available = ROGUELIKE_EVOLUTION_LINES.filter(
      (line) => !strictlyOwned.has(line.lineId) && !strictlyOwnedDex.has(getLineDexKey(line))
    );
  }

  const roleCount = { physical: 0, special: 0, bulky: 0, support: 0 };
  for (const m of party) {
    const line = getEvolutionLine(m.lineId);
    if (line && roleCount[line.role] !== undefined) {
      roleCount[line.role] += 1;
    }
  }

  const sortedRoles = Object.keys(roleCount).sort((a, b) => {
    if (roleCount[a] !== roleCount[b]) return roleCount[a] - roleCount[b];
    return rng() - 0.5;
  });

  const chosenLines = [];
  const chosenDexKeys = new Set();
  const chosenPrimaryTypes = new Set();
  const stageOpts = { forceFinalFloor, stageBoost, forceFinal };

  for (let i = 0; i < count; i++) {
    const preferredRole = sortedRoles[i % sortedRoles.length];
    const remaining = available.filter(
      (l) => !chosenLines.some((c) => c.lineId === l.lineId) && !chosenDexKeys.has(getLineDexKey(l))
    );
    if (remaining.length === 0) break;

    let best = null;
    let bestScore = -Infinity;
    for (const line of remaining) {
      const stageIdx = getRecruitStageForFloor(line, floorNumber, stageOpts);
      const stage = resolveStageFromLine(line, stageIdx);
      const sp = Dex.species.get(stage.species);
      const primaryType = sp?.types?.[0] || 'Normal';
      let score = rng() * 2.0;
      if (line.role === preferredRole) score += 2.5;
      if (!chosenPrimaryTypes.has(primaryType)) score += 1.8;
      if (score > bestScore) {
        bestScore = score;
        best = line;
      }
    }

    if (best) {
      chosenLines.push(best);
      const dk = getLineDexKey(best);
      if (dk) chosenDexKeys.add(dk);
      const stageIdx = getRecruitStageForFloor(best, floorNumber, stageOpts);
      const stage = resolveStageFromLine(best, stageIdx);
      const sp = Dex.species.get(stage.species);
      if (sp?.types?.[0]) chosenPrimaryTypes.add(sp.types[0]);
    }
  }

  const usedChoiceItemIds = new Set(
    resolveUniqueTeamBuilds(party, format).map(({ resolved }) => Dex.toID(resolved.item))
  );

  return chosenLines.map((line, idx) => {
    const stageIndex = getRecruitStageForFloor(line, floorNumber, stageOpts);
    const branches = getStageBranches(line, stageIndex);
    const branchId =
      branches.length > 0 ? branches[Math.floor(rng() * branches.length)].branchId : null;
    const setIndex = Math.floor(rng() * 2);
    const levelOffset = Number(bonusLevel) || 0;
    const memberDraft = {
      lineId: line.lineId,
      stageIndex,
      branchId,
      setIndex,
      battlesWon: 0,
      levelOffset,
    };
    const resolved = getBuildForMember(memberDraft, format);
    let chosenItem = resolved?.item || 'Sitrus Berry';
    const itemId = Dex.toID(chosenItem);
    if (resolved && (!itemId || usedChoiceItemIds.has(itemId))) {
      chosenItem = pickSafeUniqueItemForBuild(memberDraft, resolved, usedChoiceItemIds);
    }
    usedChoiceItemIds.add(Dex.toID(chosenItem));

    const preview = buildMemberPreview(
      { ...memberDraft, customItem: chosenItem },
      format,
      { explicitLevelBase, teamLevelBonus, overrideItem: chosenItem }
    );
    return {
      choiceId: `${line.lineId}-s${stageIndex}${branchId ? `-${branchId}` : ''}-v${setIndex}-${idx}`,
      lineId: line.lineId,
      stageIndex,
      branchId,
      setIndex,
      levelOffset,
      customItem: chosenItem,
      preview,
    };
  });
}

/**
 * Aplica XP de vitória à equipe atual e identifica evoluções OPCIONAIS elegíveis.
 * - Os Pokémon do jogador NUNCA evoluem automaticamente (nem no Andar 7, que se aplica aos inimigos).
 * - Sempre que um Pokémon atinge o marco de batalhas/andar (ou o marco antecipado por Augment),
 *   ele entra em `pendingBranchEvolutions` (tanto evoluções lineares quanto ramificadas) para que
 *   o jogador escolha se deseja evoluir ou manter a forma atual.
 */
export function advancePartyEvolutions({
  party = [],
  clearedFloor = 1,
  format = 'singles',
  forceFinalFloor = 7,
}) {
  const evolutions = [];
  const pendingBranchEvolutions = [];
  const safeForceFinalFloor = Math.max(1, Number(forceFinalFloor) || 7);
  // O marco padrão do Andar 7 aplica-se aos INIMIGOS; apenas Augments (< 7) liberam a opção final antecipada ao jogador
  const augmentUnlocksFinal = safeForceFinalFloor < 7 && clearedFloor >= safeForceFinalFloor - 1;

  const nextParty = party.map((member, partyIndex) => {
    const line = getEvolutionLine(member.lineId);
    if (!line) return member;

    const prevStage = Math.max(0, Math.min(line.stages.length - 1, member.stageIndex || 0));
    const maxStage = line.stages.length - 1;
    const nextBattles = (member.battlesWon || 0) + 1;
    let targetStage = prevStage;

    if (prevStage < maxStage) {
      if (augmentUnlocksFinal) {
        targetStage = maxStage;
      } else if (maxStage === 2) {
        if (prevStage === 0 && (nextBattles >= 2 || clearedFloor >= 3)) {
          targetStage = 1;
        } else if (prevStage === 1 && (nextBattles >= 4 || clearedFloor >= 5)) {
          targetStage = 2;
        }
      } else {
        if (nextBattles >= 3 || clearedFloor >= 5) {
          targetStage = 1;
        }
      }
    }

    if (targetStage > prevStage) {
      const branches = getStageBranches(line, targetStage);
      const fromStageObj = resolveStageFromLine(line, prevStage, member.branchId);
      const currentPreview = buildMemberPreview(member, format);
      const existingMoves = currentPreview?.moves || [];
      const fromSp = Dex.species.get(fromStageObj.species);
      const isBranched = branches.length > 0 && !member.branchId;

      const buildOptionPreview = (branchIdVal) => {
        const effectiveBranchId = branchIdVal === '__linear__' ? null : branchIdVal;
        const toStageObj = resolveStageFromLine(line, targetStage, effectiveBranchId);
        const targetBuild = format === 'doubles' ? toStageObj.doubles : toStageObj.singles;
        const preservedMoves = sanitizeCustomMovesForStage(
          toStageObj.species,
          existingMoves,
          targetBuild.moves
        );
        const isFinal = targetStage >= maxStage;
        const nextCustomItem =
          isFinal && member.customItem === 'Eviolite' ? null : member.customItem || null;
        const nextCustomAbility =
          member.customAbility && isAbilityLegalForSpecies(toStageObj.species, member.customAbility)
            ? member.customAbility
            : null;
        return buildMemberPreview(
          {
            ...member,
            stageIndex: targetStage,
            branchId: effectiveBranchId,
            battlesWon: nextBattles,
            customItem: nextCustomItem,
            customMoves: preservedMoves,
            customAbility: nextCustomAbility,
          },
          format
        );
      };

      const options = isBranched
        ? branches.map(({ branchId }) => ({
            branchId,
            preview: buildOptionPreview(branchId),
          }))
        : [
            {
              branchId: member.branchId || '__linear__',
              preview: buildOptionPreview(member.branchId || '__linear__'),
            },
          ];

      pendingBranchEvolutions.push({
        partyIndex,
        lineId: member.lineId,
        fromSpecies: fromStageObj.species,
        fromSpriteId:
          fromSp?.exists && fromSp.spriteid ? fromSp.spriteid : fromStageObj.species.toLowerCase(),
        fromDexNum: fromSp?.exists ? fromSp.num : 0,
        targetStageIndex: targetStage,
        isBranched,
        autoTriggeredByFloor7: false,
        options,
      });
    }

    return {
      ...member,
      battlesWon: nextBattles,
    };
  });

  return { nextParty, evolutions, pendingBranchEvolutions };
}

function getLineFinalBst(line) {
  const maxIdx = line.stages.length - 1;
  const branches = getStageBranches(line, maxIdx);
  if (branches.length > 0) {
    return Math.max(...branches.map((b) => Dex.species.get(b.stage.species)?.bst || 500));
  }
  const sp = Dex.species.get(line.stages[maxIdx].species);
  return sp?.bst || 500;
}

/**
 * Gera a equipe do chefe do andar escalada progressivamente em dificuldade na Torre Roguelike:
 * - Andar 1: 4 Pokémon Base (4v4)
 * - Andar 2: 5 Pokémon Base (5v5)
 * - Andar 3: 6 Pokémon (2 Interm. + 4 Base)
 * - Andar 4: 6 Pokémon (4 Interm. + 2 Base)
 * - Andar 5 (Marco): 6 Pokémon (2 Finais + 4 Interm.)
 * - Andar 6: 6 Pokémon (4 Finais + 2 Interm.)
 * - Andares 7–15: 6 Pokémon 100% ESTÁGIO FINAL (zero Pokémon não evoluídos),
 *   escalando BST médio e variedade de movesets competitivos até o topo (Andar 15).
 */
export function buildRoguelikeBossForFloor({
  floorNumber = 1,
  format = 'singles',
  seedKey = '',
  excludeLineIds = [],
  transformMembers = null,
  explicitLevelBase = null,
  teamLevelBonus = 0,
  tier = 'normal',
}) {
  const effectiveTier =
    tier === 'milestone'
      ? 'milestone'
      : TOWER_ENEMY_TIERS.includes(tier)
        ? tier
        : 'normal';
  const tierConfig = TOWER_ENEMY_TIER_CONFIG[effectiveTier] || TOWER_ENEMY_TIER_CONFIG.normal;
  const seedSuffix = effectiveTier === 'normal' || effectiveTier === 'milestone' ? '' : `:t-${effectiveTier}`;
  const rng = createSeededRng(hashSeed(`boss:${seedKey}:f${floorNumber}${seedSuffix}`));
  const teamSize = Math.min(6, Math.max(4, floorNumber + 3));
  const excluded = new Set(excludeLineIds);
  const roleOrder =
    effectiveTier === 'hard'
      ? ['physical', 'special', 'physical', 'support', 'special', 'bulky']
      : effectiveTier === 'easy'
        ? ['bulky', 'support', 'bulky', 'special', 'physical', 'support']
        : ['physical', 'special', 'bulky', 'support', 'physical', 'special'];

  // Escala peso de BST nos andares mais altos e diferencia as faixas Fácil/Normal/Difícil
  const baseBstWeight = floorNumber >= 12 ? 0.032 : floorNumber >= 9 ? 0.02 : floorNumber >= 7 ? 0.012 : 0;
  const bstWeight =
    floorNumber >= 7
      ? Math.max(-0.015, baseBstWeight + tierConfig.bstWeightDelta)
      : tierConfig.bstWeightDelta > 0
        ? tierConfig.bstWeightDelta
        : 0;

  let pickedMembers = [];
  const usedLineIds = new Set();
  const usedDexKeys = new Set();
  const excludedDexKeys = new Set(
    excludeLineIds.map((id) => getLineDexKey(id)).filter(Boolean)
  );

  for (let i = 0; i < teamSize; i++) {
    const desiredRole = roleOrder[i % roleOrder.length];
    let candidates = ROGUELIKE_EVOLUTION_LINES.filter(
      (l) =>
        !usedLineIds.has(l.lineId) &&
        !usedDexKeys.has(getLineDexKey(l)) &&
        !excluded.has(l.lineId) &&
        !excludedDexKeys.has(getLineDexKey(l))
    );
    if (candidates.length === 0) {
      candidates = ROGUELIKE_EVOLUTION_LINES.filter(
        (l) => !usedLineIds.has(l.lineId) && !usedDexKeys.has(getLineDexKey(l))
      );
    }
    const roleMatches = candidates.filter((l) => l.role === desiredRole);
    const pool = roleMatches.length > 0 ? roleMatches : candidates;

    let chosen = null;
    if (bstWeight !== 0) {
      let bestScore = -Infinity;
      for (const cand of pool) {
        const score = (getLineFinalBst(cand) - 480) * bstWeight + rng() * 2.2;
        if (score > bestScore) {
          bestScore = score;
          chosen = cand;
        }
      }
    } else {
      chosen = pool[Math.floor(rng() * pool.length)];
    }
    if (!chosen) break;

    usedLineIds.add(chosen.lineId);
    const chosenDexKey = getLineDexKey(chosen);
    if (chosenDexKey) usedDexKeys.add(chosenDexKey);

    const maxIdx = chosen.stages.length - 1;
    let stageIndex = 0;
    if (floorNumber <= 2) {
      stageIndex = effectiveTier === 'hard' && floorNumber === 2 && i === 0 && maxIdx >= 1 ? 1 : 0;
    } else if (floorNumber === 3) {
      stageIndex = i < 2 && maxIdx >= 1 ? 1 : 0;
    } else if (floorNumber === 4) {
      stageIndex = i < 4 && maxIdx >= 1 ? 1 : 0;
    } else if (floorNumber === 5) {
      stageIndex = i < 2 ? maxIdx : Math.min(maxIdx, 1);
    } else if (floorNumber === 6) {
      stageIndex = i < 4 ? maxIdx : Math.min(maxIdx, 1);
    } else {
      // Andar 7+: 100% Pokémon completamente evoluídos em todas as faixas!
      stageIndex = maxIdx;
    }

    if (floorNumber < 7 && floorNumber >= 3) {
      if (effectiveTier === 'easy' && i % 2 === 1 && stageIndex > 0) {
        stageIndex = Math.max(0, stageIndex - 1);
      } else if (effectiveTier === 'hard' && i % 2 === 0 && stageIndex < maxIdx) {
        stageIndex = Math.min(maxIdx, stageIndex + 1);
      }
    }

    const branches = getStageBranches(chosen, stageIndex);
    const branchId =
      branches.length > 0 ? branches[Math.floor(rng() * branches.length)].branchId : null;
    const setIndex = floorNumber === 1 && effectiveTier !== 'hard' ? 0 : Math.floor(rng() * 2);

    pickedMembers.push({
      lineId: chosen.lineId,
      stageIndex,
      branchId,
      setIndex,
      battlesWon: 0,
      forbidProtect: true,
    });
  }

  if (typeof transformMembers === 'function') {
    const transformed = transformMembers(pickedMembers);
    if (Array.isArray(transformed) && transformed.length > 0) {
      pickedMembers = transformed;
    }
  }

  const effectiveTeamLevelBonus =
    explicitLevelBase !== null && floorNumber >= 6
      ? teamLevelBonus + tierConfig.levelDelta
      : teamLevelBonus;

  const pokePasteText = buildRoguelikePartyPokePaste(pickedMembers, format, {
    explicitLevelBase,
    teamLevelBonus: effectiveTeamLevelBonus,
  });
  const preview = buildRoguelikePartyPreviews(pickedMembers, format, {
    explicitLevelBase,
    teamLevelBonus: effectiveTeamLevelBonus,
  });
  const summary = computeEnemyTeamSummary(pickedMembers, format, 3);

  return {
    tier: effectiveTier,
    tierLabel: tierConfig.label,
    rewardMultiplier: tierConfig.rewardMultiplier,
    difficulty: tierConfig.difficulty,
    difficultyLabel: tierConfig.difficultyLabel,
    difficultyNote: tierConfig.difficultyNote,
    teamSize: pickedMembers.length,
    members: pickedMembers,
    pokePasteText,
    preview,
    summary,
  };
}
