import showdownPkg from 'pokemon-showdown';

const { Dex } = showdownPkg;

const EFFECTIVENESS_MAP = {
  0: 1,
  1: 2,
  2: 0.5,
  3: 0,
};

const IMMUNITY_ABILITIES = {
  levitate: { type: 'Ground', heal: false, boost: false },
  eartheater: { type: 'Ground', heal: true, boost: false },
  flashfire: { type: 'Fire', heal: false, boost: true },
  wellbakedbody: { type: 'Fire', heal: false, boost: true },
  waterabsorb: { type: 'Water', heal: true, boost: false },
  dryskin: { type: 'Water', heal: true, boost: false },
  stormdrain: { type: 'Water', heal: false, boost: true, redirects: true },
  voltabsorb: { type: 'Electric', heal: true, boost: false },
  lightningrod: { type: 'Electric', heal: false, boost: true, redirects: true },
  motordrive: { type: 'Electric', heal: false, boost: true },
  sapsipper: { type: 'Grass', heal: false, boost: true },
};

const PRIORITY_BLOCK_ABILITIES = new Set(['dazzling', 'queenlymajesty', 'armortail']);
const STATUS_IMMUNE_ABILITIES = new Set(['goodasgold', 'magicbounce']);
const SLEEP_IMMUNE_ABILITIES = new Set(['insomnia', 'vitalspirit', 'sweetveil', 'comatose', 'purifyingsalt', 'goodasgold']);
const BURN_IMMUNE_ABILITIES = new Set(['waterveil', 'waterbubble', 'thermalexchange', 'purifyingsalt', 'comatose', 'goodasgold']);
const PARALYSIS_IMMUNE_ABILITIES = new Set(['limber', 'purifyingsalt', 'comatose', 'goodasgold']);
const POISON_IMMUNE_ABILITIES = new Set(['immunity', 'pastelveil', 'purifyingsalt', 'comatose', 'goodasgold']);
const STAT_DROP_PUNISH_ABILITIES = new Set(['defiant', 'competitive', 'contrary']);
const MOLD_BREAKER_ABILITIES = new Set(['moldbreaker', 'teravolt', 'turboblaze']);

const PROTECT_MOVES = new Set([
  'protect',
  'detect',
  'spikyshield',
  'kingsshield',
  'banefulbunker',
  'obstruct',
  'silktrap',
  'burningbulwark',
  'maxguard',
]);

const REDIRECTION_MOVES = new Set(['followme', 'ragepowder']);

const RECOVERY_MOVES = new Set([
  'recover',
  'roost',
  'slackoff',
  'softboiled',
  'milkdrink',
  'moonlight',
  'morningsun',
  'synthesis',
  'shoreup',
  'strengthsap',
  'wish',
  'rest',
]);

const PIVOT_MOVES = new Set([
  'uturn',
  'voltswitch',
  'flipturn',
  'partingshot',
  'chillyreception',
  'teleport',
  'batonpass',
]);

const HAZARD_MOVES = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const HAZARD_CLEAR_MOVES = new Set(['rapidspin', 'defog', 'mortalspin', 'tidyup', 'courtchange']);

const SETUP_MOVES = {
  swordsdance: { atk: 2 },
  nastyplot: { spa: 2 },
  dragondance: { atk: 1, spe: 1 },
  calmmind: { spa: 1, spd: 1 },
  bulkup: { atk: 1, def: 1 },
  quiverdance: { spa: 1, spd: 1, spe: 1 },
  shellsmash: { atk: 2, spa: 2, spe: 2 },
  irondefense: { def: 2 },
  agility: { spe: 2 },
  rockpolish: { spe: 2 },
  tailglow: { spa: 3 },
  bellydrum: { atk: 6 },
  coil: { atk: 1, def: 1 },
  victorydance: { atk: 1, def: 1, spe: 1 },
  curse: { atk: 1, def: 1 },
  workup: { atk: 1, spa: 1 },
  tidyup: { atk: 1, spe: 1 },
  clangoroussoul: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 },
};

const WEATHER_MOVES = {
  sunnyday: 'SunnyDay',
  raindance: 'RainDance',
  sandstorm: 'Sandstorm',
  snowscape: 'Snow',
  chillyreception: 'Snow',
};

const DIFFICULTY_PROFILES = {
  tactical: {
    lookaheadPlies: 1,
    maxThinkMs: 140,
    doublesSlotKeep: 5,
    randomnessMargin: 12,
    teraThreshold: 44,
    switchBias: 0.72,
  },
  advanced: {
    lookaheadPlies: 2,
    maxThinkMs: 220,
    doublesSlotKeep: 6,
    randomnessMargin: 4,
    teraThreshold: 32,
    switchBias: 0.92,
  },
  master: {
    lookaheadPlies: 2,
    maxThinkMs: 320,
    doublesSlotKeep: 7,
    randomnessMargin: 0,
    teraThreshold: 24,
    switchBias: 1.0,
  },
};

export function toId(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const speciesAbilityPoolCache = new Map();

/**
 * Retorna a lista pública de habilidades possíveis de uma espécie (sem consultar dados ocultos).
 */
export function getSpeciesPossibleAbilityIds(speciesName) {
  const key = toId(speciesName);
  if (!key) return [];
  if (speciesAbilityPoolCache.has(key)) return speciesAbilityPoolCache.get(key);
  const sp = Dex.species.get(speciesName);
  if (!sp || !sp.exists || !sp.abilities) {
    speciesAbilityPoolCache.set(key, []);
    return [];
  }
  const unique = Array.from(
    new Set(
      Object.values(sp.abilities)
        .map((a) => toId(a))
        .filter(Boolean)
    )
  );
  speciesAbilityPoolCache.set(key, unique);
  return unique;
}

/**
 * Retorna a habilidade garantida de uma espécie quando ela possui apenas 1 habilidade possível
 * (ex.: Gastly -> 'levitate', Mimikyu -> 'disguise', Gholdengo -> 'goodasgold').
 * Para espécies com 2+ habilidades, retorna '' (respeita informação oculta).
 */
export function getGuaranteedSpeciesAbilityId(speciesName) {
  const pool = getSpeciesPossibleAbilityIds(speciesName);
  return pool.length === 1 ? pool[0] : '';
}

/**
 * Resolve a habilidade legitimamente conhecida de um Pokémon:
 * 1) Própria habilidade da IA (mon.ability)
 * 2) Habilidade revelada ou aprendida por experiência nesta batalha (mon.revealedAbility)
 * 3) Habilidade única garantida pela espécie no catálogo público (ex.: Gastly -> Levitate)
 */
export function getKnownAbilityId(mon) {
  if (!mon) return '';
  if (mon.abilitySuppressed) return '';
  const direct = toId(mon.ability || mon.revealedAbility);
  if (direct) return direct;
  return getGuaranteedSpeciesAbilityId(mon.species);
}

export function getDifficultyProfile(difficulty = 'advanced') {
  return DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.advanced;
}

export function getStatStageMultiplier(stage) {
  const clamped = Math.max(-6, Math.min(6, Number(stage) || 0));
  if (clamped >= 0) return (2 + clamped) / 2;
  return 2 / (2 - clamped);
}

export function getTypeEffectiveness(moveType, defenderTypes) {
  if (!moveType || !Array.isArray(defenderTypes) || defenderTypes.length === 0) return 1;
  let multiplier = 1;
  for (const defType of defenderTypes) {
    const typeData = Dex.types.get(defType);
    if (!typeData || !typeData.exists) continue;
    const code = typeData.damageTaken?.[moveType] ?? 0;
    const factor = EFFECTIVENESS_MAP[code] ?? 1;
    multiplier *= factor;
  }
  return multiplier;
}

export function estimateSpeciesStats(speciesName, level = 50) {
  const sp = Dex.species.get(speciesName);
  const base = sp && sp.exists ? sp.baseStats : { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 };
  const lv = Math.max(1, Math.min(100, Number(level) || 50));
  const calcHp = (b, ev = 84) => Math.floor(((2 * b + 31 + Math.floor(ev / 4)) * lv) / 100) + lv + 10;
  const calcStat = (b, ev = 128) => Math.floor(((2 * b + 31 + Math.floor(ev / 4)) * lv) / 100) + 5;

  const isPhysical = base.atk >= base.spa;
  const isFast = base.spe >= 85;

  return {
    hp: calcHp(base.hp, isFast ? 4 : 180),
    atk: calcStat(base.atk, isPhysical ? 220 : 0),
    def: calcStat(base.def, isFast ? 20 : 100),
    spa: calcStat(base.spa, !isPhysical ? 220 : 0),
    spd: calcStat(base.spd, isFast ? 20 : 100),
    spe: calcStat(base.spe, isFast ? 236 : 44),
  };
}

function parseHpCondition(condition) {
  const raw = String(condition || '').trim();
  if (!raw || raw.startsWith('0 fnt') || raw === 'fnt') {
    return { hp: 0, maxHp: 100, hpFrac: 0, fainted: true, status: 'fnt' };
  }
  const [hpPart, statusPart] = raw.split(/\s+/);
  const [curStr, maxStr] = (hpPart || '100/100').split('/');
  const cur = Number(curStr);
  const max = Number(maxStr || 100);
  const hp = Number.isFinite(cur) ? cur : 100;
  const maxHp = Number.isFinite(max) && max > 0 ? max : 100;
  return {
    hp,
    maxHp,
    hpFrac: Math.max(0, Math.min(1, hp / maxHp)),
    fainted: hp <= 0,
    status: statusPart || '',
  };
}

function parseDetails(details) {
  const parts = String(details || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const species = parts[0] || 'Pikachu';
  let level = 100;
  for (const part of parts.slice(1)) {
    if (part.startsWith('L')) {
      const lv = Number(part.slice(1));
      if (Number.isFinite(lv) && lv > 0) level = lv;
    }
  }
  return { species, level };
}

function createEmptyBoosts() {
  return { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, accuracy: 0, evasion: 0 };
}

function createSideState() {
  return {
    previewSpecies: [],
    pokemon: new Map(), // speciesId -> tracked public state
    active: [], // slotIndex -> speciesId | null
    conditions: {
      stealthrock: false,
      spikes: 0,
      toxicspikes: 0,
      stickyweb: false,
      reflect: 0,
      lightscreen: 0,
      auroraveil: 0,
      tailwind: 0,
    },
    teraUsed: false,
  };
}

function getEffectiveTypes(mon, forcedTeraType = null) {
  const tera = forcedTeraType || mon?.teraTypeActive;
  if (tera && tera !== 'Stellar') {
    return [tera];
  }
  const sp = Dex.species.get(mon?.species || '');
  return sp && sp.exists && sp.types?.length ? sp.types : ['Normal'];
}

function getOriginalTypes(speciesName) {
  const sp = Dex.species.get(speciesName || '');
  return sp && sp.exists && sp.types?.length ? sp.types : ['Normal'];
}

export class PvEBattleStateTracker {
  constructor(aiSide = 'p2') {
    this.aiSide = aiSide;
    this.foeSide = aiSide === 'p2' ? 'p1' : 'p2';
    this.turn = 0;
    this.gameType = 'singles';
    this.weather = '';
    this.weatherTurns = 0;
    this.terrain = '';
    this.terrainTurns = 0;
    this.trickRoom = 0;
    this.sides = {
      p1: createSideState(),
      p2: createSideState(),
    };
    this.lastMoveBySlot = new Map();
    this.currentAction = null;
  }

  getSide(sideId) {
    return this.sides[sideId] || this.sides.p1;
  }

  parseSlot(ident) {
    const raw = String(ident || '').trim();
    const match = /^(p[12])([a-d])?:\s*(.*)$/.exec(raw);
    if (!match) return null;
    const sideId = match[1];
    const slotLetter = match[2] || 'a';
    const slotIdx = Math.max(0, slotLetter.charCodeAt(0) - 'a'.charCodeAt(0));
    const nickname = match[3] || '';
    return { sideId, slotIdx, slotKey: `${sideId}${slotLetter}`, nickname };
  }

  ensureMon(sideId, speciesName, level = 50, nickname = '') {
    const side = this.getSide(sideId);
    const sp = Dex.species.get(speciesName);
    const canonicalName = sp && sp.exists ? sp.name : speciesName;
    const id = toId(canonicalName);
    let mon = side.pokemon.get(id);
    if (!mon) {
      mon = {
        id,
        species: canonicalName,
        nickname: nickname || canonicalName,
        level,
        hpFrac: 1,
        hp: 100,
        maxHp: 100,
        fainted: false,
        status: '',
        boosts: createEmptyBoosts(),
        revealedMoves: new Set(),
        revealedAbility: '',
        revealedItem: '',
        itemConsumed: false,
        teraTypeActive: '',
        activeTurns: 0,
        consecutiveProtects: 0,
        usedMoveThisTurn: false,
        learnedImmuneTypes: new Set(),
        learnedImmunityFlags: new Set(),
        disguiseBroken: false,
        abilitySuppressed: false,
      };
      side.pokemon.set(id, mon);
    } else {
      if (level) mon.level = level;
      if (nickname) mon.nickname = nickname;
    }
    return mon;
  }

  learnAbilityFromTag(mon, parts) {
    if (!mon || !Array.isArray(parts)) return false;
    for (const part of parts) {
      const p = String(part || '').trim();
      if (p.startsWith('[from] ability:')) {
        const ab = p.replace('[from] ability:', '').trim();
        if (ab) {
          mon.revealedAbility = ab;
          if (toId(ab) === 'disguise') mon.disguiseBroken = true;
          return true;
        }
      } else if (p.startsWith('ability:')) {
        const ab = p.replace('ability:', '').trim();
        if (ab) {
          mon.revealedAbility = ab;
          if (toId(ab) === 'disguise') mon.disguiseBroken = true;
          return true;
        }
      }
    }
    return false;
  }

  inferAbilityFromObservedImmunity(mon, moveData) {
    if (!mon || !moveData || !moveData.exists) return;
    const possible = getSpeciesPossibleAbilityIds(mon.species);
    if (moveData.category !== 'Status') {
      const naturalEff = getTypeEffectiveness(moveData.type, getEffectiveTypes(mon));
      if (naturalEff > 0) {
        mon.learnedImmuneTypes.add(moveData.type);
        const typeCandidates = possible.filter((abId) => IMMUNITY_ABILITIES[abId]?.type === moveData.type);
        if (typeCandidates.length === 1 && !mon.revealedAbility) {
          mon.revealedAbility = typeCandidates[0];
        }
      }
      if (moveData.flags?.sound) {
        mon.learnedImmunityFlags.add('sound');
        if (possible.includes('soundproof') && !mon.revealedAbility) mon.revealedAbility = 'soundproof';
      }
      if (moveData.flags?.bullet) {
        mon.learnedImmunityFlags.add('bullet');
        if (possible.includes('bulletproof') && !mon.revealedAbility) mon.revealedAbility = 'bulletproof';
      }
      if ((moveData.priority || 0) > 0) {
        const prioCandidates = possible.filter((abId) => PRIORITY_BLOCK_ABILITIES.has(abId));
        if (prioCandidates.length === 1 && !mon.revealedAbility) {
          mon.revealedAbility = prioCandidates[0];
          mon.learnedImmunityFlags.add('priority');
        }
      }
    } else {
      if (moveData.flags?.powder) {
        const types = getEffectiveTypes(mon);
        if (!types.includes('Grass')) {
          mon.learnedImmunityFlags.add('powder');
          if (possible.includes('overcoat') && !mon.revealedAbility) mon.revealedAbility = 'overcoat';
        }
      }
      const statusImmCandidates = possible.filter((abId) => STATUS_IMMUNE_ABILITIES.has(abId));
      if (statusImmCandidates.length === 1 && !mon.revealedAbility) {
        mon.revealedAbility = statusImmCandidates[0];
        mon.learnedImmunityFlags.add('status');
      }
    }
  }

  getActiveMon(sideId, slotIdx = 0) {
    const side = this.getSide(sideId);
    const id = side.active[slotIdx];
    return id ? side.pokemon.get(id) || null : null;
  }

  getActiveMons(sideId) {
    const side = this.getSide(sideId);
    return side.active
      .map((id, slotIdx) => {
        const mon = id ? side.pokemon.get(id) : null;
        return mon && !mon.fainted ? { slotIdx, mon } : null;
      })
      .filter(Boolean);
  }

  countRemaining(sideId) {
    const side = this.getSide(sideId);
    if (side.pokemon.size > 0) {
      let alive = 0;
      for (const mon of side.pokemon.values()) {
        if (!mon.fainted) alive += 1;
      }
      const unseenCount = Math.max(0, side.previewSpecies.length - side.pokemon.size);
      return alive + unseenCount;
    }
    return side.previewSpecies.length;
  }

  observeProtocol(lines) {
    for (const rawLine of lines) {
      const line = String(rawLine || '').trim();
      if (!line.startsWith('|')) continue;
      const parts = line.split('|');
      const cmd = parts[1];

      if (cmd === 'gametype') {
        this.gameType = parts[2] || 'singles';
      } else if (cmd === 'turn') {
        this.turn = Number(parts[2]) || this.turn + 1;
        if (this.trickRoom > 0) this.trickRoom = Math.max(0, this.trickRoom - 1);
        for (const sideId of ['p1', 'p2']) {
          const s = this.getSide(sideId);
          for (const key of ['reflect', 'lightscreen', 'auroraveil', 'tailwind']) {
            if (s.conditions[key] > 0) s.conditions[key] = Math.max(0, s.conditions[key] - 1);
          }
          for (const id of s.active) {
            const mon = id ? s.pokemon.get(id) : null;
            if (mon && !mon.fainted) {
              mon.activeTurns += 1;
              mon.usedMoveThisTurn = false;
            }
          }
        }
      } else if (cmd === 'poke') {
        const sideId = parts[2];
        if (sideId !== 'p1' && sideId !== 'p2') continue;
        const { species, level } = parseDetails(parts[3]);
        const side = this.getSide(sideId);
        side.previewSpecies.push({ species, level });
        this.ensureMon(sideId, species, level);
      } else if (cmd === 'switch' || cmd === 'drag' || cmd === 'replace') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const { species, level } = parseDetails(parts[3]);
        const hpState = parseHpCondition(parts[4]);
        const mon = this.ensureMon(slot.sideId, species, level, slot.nickname);
        mon.hp = hpState.hp;
        mon.maxHp = hpState.maxHp;
        mon.hpFrac = hpState.hpFrac;
        mon.fainted = hpState.fainted;
        mon.status = hpState.status;
        mon.boosts = createEmptyBoosts();
        mon.activeTurns = 0;
        mon.consecutiveProtects = 0;
        const side = this.getSide(slot.sideId);
        side.active[slot.slotIdx] = mon.id;
      } else if (cmd === '-damage' || cmd === '-heal' || cmd === '-sethp') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (!mon) continue;
        const hpState = parseHpCondition(parts[3]);
        mon.hp = hpState.hp;
        mon.maxHp = hpState.maxHp;
        mon.hpFrac = hpState.hpFrac;
        mon.fainted = hpState.fainted;
        mon.status = hpState.status;
        const fromPart = parts.find((p) => p.startsWith('[from] item:'));
        if (fromPart) {
          mon.revealedItem = fromPart.replace('[from] item:', '').trim();
        }
        this.learnAbilityFromTag(mon, parts);
        if (cmd === '-heal' && this.currentAction?.moveData && !mon.revealedAbility) {
          const mv = this.currentAction.moveData;
          if (mv.category !== 'Status' && this.currentAction.actorSide !== slot.sideId) {
            this.inferAbilityFromObservedImmunity(mon, mv);
          }
        }
      } else if (cmd === 'faint') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) {
          mon.hp = 0;
          mon.hpFrac = 0;
          mon.fainted = true;
          mon.status = 'fnt';
        }
      } else if (cmd === 'move') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const moveName = parts[3] || '';
        const moveId = toId(moveName);
        const moveData = Dex.moves.get(moveId);
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        this.currentAction = {
          actorSide: slot.sideId,
          actorSlotKey: slot.slotKey,
          moveId,
          moveData,
        };
        if (mon && moveId) {
          mon.revealedMoves.add(moveId);
          mon.usedMoveThisTurn = true;
          if (PROTECT_MOVES.has(moveId)) {
            mon.consecutiveProtects += 1;
          } else {
            mon.consecutiveProtects = 0;
          }
          this.lastMoveBySlot.set(slot.slotKey, moveId);
        }
      } else if (cmd === '-immune' || cmd === '-block' || cmd === '-activate' || cmd === '-fail' || cmd === '-start') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (!mon) continue;
        const learnedDirect = this.learnAbilityFromTag(mon, parts);
        if (cmd === '-start' && parts.some((p) => /Gastro Acid/i.test(p))) {
          mon.abilitySuppressed = true;
        }
        if (cmd === '-activate' && parts.some((p) => /ability:\s*Disguise/i.test(p))) {
          mon.disguiseBroken = true;
          mon.revealedAbility = 'Disguise';
        }
        if (cmd === '-activate' && parts.some((p) => /ability:\s*Inner Focus/i.test(p))) {
          mon.revealedAbility = 'Inner Focus';
          mon.learnedImmunityFlags.add('flinch');
        }
        if (cmd === '-block' && parts.some((p) => /ability:/i.test(p))) {
          const abPart = parts.find((p) => /ability:/i.test(p));
          if (abPart) {
            const abName = abPart.replace(/^.*ability:\s*/i, '').trim();
            if (abName) mon.revealedAbility = abName;
            if (PRIORITY_BLOCK_ABILITIES.has(toId(abName))) {
              mon.learnedImmunityFlags.add('priority');
            }
          }
        }
        if (cmd === '-immune' && this.currentAction?.moveData) {
          const mv = this.currentAction.moveData;
          if (!learnedDirect) {
            this.inferAbilityFromObservedImmunity(mon, mv);
          } else if (mv.category !== 'Status') {
            const naturalEff = getTypeEffectiveness(mv.type, getEffectiveTypes(mon));
            if (naturalEff > 0) mon.learnedImmuneTypes.add(mv.type);
          }
        }
        if (cmd === '-fail' && this.currentAction?.moveData) {
          const mv = this.currentAction.moveData;
          if (mv.id === 'fakeout' && parts.some((p) => /flinch|Inner Focus/i.test(p))) {
            mon.learnedImmunityFlags.add('flinch');
          }
        }
      } else if (cmd === '-boost' || cmd === '-unboost') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        const stat = parts[3];
        const amount = Number(parts[4]) || 0;
        if (mon) {
          this.learnAbilityFromTag(mon, parts);
          if (cmd === '-boost' && this.currentAction?.moveData && this.currentAction.actorSide !== slot.sideId) {
            const mv = this.currentAction.moveData;
            if (parts.some((p) => /\[from\] ability:/i.test(p))) {
              const abId = toId(mon.revealedAbility);
              if (IMMUNITY_ABILITIES[abId]?.type) {
                mon.learnedImmuneTypes.add(IMMUNITY_ABILITIES[abId].type);
              }
            } else if (mv.category !== 'Status' && getTypeEffectiveness(mv.type, getEffectiveTypes(mon)) > 0) {
              // Ex.: Motor Drive / Sap Sipper / Storm Drain / Lightning Rod / Well-Baked Body
              const abPool = getSpeciesPossibleAbilityIds(mon.species);
              const boostImm = abPool.filter((a) => IMMUNITY_ABILITIES[a]?.type === mv.type && IMMUNITY_ABILITIES[a]?.boost);
              if (boostImm.length === 1) {
                mon.revealedAbility = boostImm[0];
                mon.learnedImmuneTypes.add(mv.type);
              }
            }
          }
        }
        if (mon && stat && stat in mon.boosts) {
          const delta = cmd === '-boost' ? amount : -amount;
          mon.boosts[stat] = Math.max(-6, Math.min(6, mon.boosts[stat] + delta));
        }
      } else if (cmd === '-setboost') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        const stat = parts[3];
        const amount = Number(parts[4]) || 0;
        if (mon && stat && stat in mon.boosts) {
          mon.boosts[stat] = Math.max(-6, Math.min(6, amount));
        }
      } else if (cmd === '-clearboost' || cmd === '-clearnegativeboost') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) {
          if (cmd === '-clearboost') {
            mon.boosts = createEmptyBoosts();
          } else {
            for (const k of Object.keys(mon.boosts)) {
              if (mon.boosts[k] < 0) mon.boosts[k] = 0;
            }
          }
        }
      } else if (cmd === '-clearallboost') {
        for (const sideId of ['p1', 'p2']) {
          for (const { mon } of this.getActiveMons(sideId)) {
            mon.boosts = createEmptyBoosts();
          }
        }
      } else if (cmd === '-status') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) mon.status = parts[3] || '';
      } else if (cmd === '-curestatus') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) mon.status = '';
      } else if (cmd === '-terastallize') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) {
          mon.teraTypeActive = parts[3] || '';
          this.getSide(slot.sideId).teraUsed = true;
        }
      } else if (cmd === '-ability') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon && parts[3]) mon.revealedAbility = parts[3].trim();
      } else if (cmd === '-item') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon && parts[3]) {
          mon.revealedItem = parts[3].trim();
          mon.itemConsumed = false;
        }
      } else if (cmd === '-enditem') {
        const slot = this.parseSlot(parts[2]);
        if (!slot) continue;
        const mon = this.getActiveMon(slot.sideId, slot.slotIdx);
        if (mon) {
          if (parts[3]) mon.revealedItem = parts[3].trim();
          mon.itemConsumed = true;
        }
      } else if (cmd === '-weather') {
        const w = parts[2] || '';
        this.weather = w === 'none' ? '' : w;
      } else if (cmd === '-fieldstart') {
        const eff = String(parts[2] || '').replace(/^move:\s*/i, '');
        if (/trick room/i.test(eff)) this.trickRoom = 5;
        else if (/terrain/i.test(eff)) this.terrain = eff;
      } else if (cmd === '-fieldend') {
        const eff = String(parts[2] || '').replace(/^move:\s*/i, '');
        if (/trick room/i.test(eff)) this.trickRoom = 0;
        else if (/terrain/i.test(eff)) this.terrain = '';
      } else if (cmd === '-sidestart') {
        const sideId = (parts[2] || '').slice(0, 2);
        const eff = toId(String(parts[3] || '').replace(/^move:\s*/i, ''));
        const side = this.sides[sideId];
        if (!side) continue;
        if (eff === 'stealthrock') side.conditions.stealthrock = true;
        else if (eff === 'spikes') side.conditions.spikes = Math.min(3, side.conditions.spikes + 1);
        else if (eff === 'toxicspikes') side.conditions.toxicspikes = Math.min(2, side.conditions.toxicspikes + 1);
        else if (eff === 'stickyweb') side.conditions.stickyweb = true;
        else if (eff === 'reflect') side.conditions.reflect = 5;
        else if (eff === 'lightscreen') side.conditions.lightscreen = 5;
        else if (eff === 'auroraveil') side.conditions.auroraveil = 5;
        else if (eff === 'tailwind') side.conditions.tailwind = 4;
      } else if (cmd === '-sideend') {
        const sideId = (parts[2] || '').slice(0, 2);
        const eff = toId(String(parts[3] || '').replace(/^move:\s*/i, ''));
        const side = this.sides[sideId];
        if (!side) continue;
        if (eff === 'stealthrock') side.conditions.stealthrock = false;
        else if (eff === 'spikes') side.conditions.spikes = 0;
        else if (eff === 'toxicspikes') side.conditions.toxicspikes = 0;
        else if (eff === 'stickyweb') side.conditions.stickyweb = false;
        else if (eff === 'reflect') side.conditions.reflect = 0;
        else if (eff === 'lightscreen') side.conditions.lightscreen = 0;
        else if (eff === 'auroraveil') side.conditions.auroraveil = 0;
        else if (eff === 'tailwind') side.conditions.tailwind = 0;
      }
    }
  }
}

function getEffectiveSpeed(mon, stats, sideConditions, tracker) {
  let speed = Number(stats?.spe) || 100;
  speed *= getStatStageMultiplier(mon?.boosts?.spe || 0);

  if (mon?.status === 'par') speed *= 0.5;
  if (sideConditions?.tailwind > 0) speed *= 2;

  const abilityId = toId(mon?.ability || mon?.revealedAbility);
  const weatherId = toId(tracker?.weather);
  const terrainId = toId(tracker?.terrain);

  if (abilityId === 'chlorophyll' && (weatherId === 'sunnyday' || weatherId === 'desolateland')) speed *= 2;
  if (abilityId === 'swiftswim' && (weatherId === 'raindance' || weatherId === 'primordialsea')) speed *= 2;
  if (abilityId === 'sandrush' && weatherId === 'sandstorm') speed *= 2;
  if (abilityId === 'slushrush' && (weatherId === 'snow' || weatherId === 'hail')) speed *= 2;
  if (abilityId === 'surgesurfer' && terrainId.includes('electric')) speed *= 2;

  const itemId = !mon?.itemConsumed ? toId(mon?.item || mon?.revealedItem) : '';
  if (itemId === 'choicescarf') speed *= 1.5;
  if (itemId === 'ironball') speed *= 0.5;

  return Math.max(1, Math.floor(speed));
}

export function estimateExpectedDamageFrac({
  moveId,
  attacker,
  attackerStats,
  defender,
  defenderStats,
  defenderSideConditions,
  tracker,
  isSpread = false,
  attackerTeraType = null,
  helpingHand = false,
}) {
  const move = Dex.moves.get(moveId);
  if (!move || !move.exists || move.category === 'Status') {
    return { frac: 0, koProb: 0, eff: 1, priority: move?.priority || 0 };
  }

  let basePower = move.basePower || 0;
  if (basePower <= 0) {
    if (move.id === 'seismictoss' || move.id === 'nightshade') {
      const fixedDmg = attacker.level || 50;
      const frac = fixedDmg / Math.max(1, defenderStats.hp);
      return { frac, koProb: frac >= (defender.hpFrac ?? 1) ? 1 : 0, eff: 1, priority: move.priority || 0 };
    }
    if (move.id === 'lowkick' || move.id === 'grassknot') basePower = 80;
    else if (move.id === 'heavyslam' || move.id === 'heatcrash') basePower = 90;
    else if (move.id === 'gyroball' || move.id === 'electroball') basePower = 80;
    else if (move.id === 'foulplay') basePower = 95;
    else if (move.id === 'bodypress') basePower = 80;
    else if (move.id === 'eruption' || move.id === 'waterspout') basePower = Math.max(20, Math.round(150 * (attacker.hpFrac ?? 1)));
    else if (move.id === 'storedpower' || move.id === 'powertrip') {
      const posBoosts = Object.values(attacker.boosts || {}).reduce((acc, v) => acc + Math.max(0, v), 0);
      basePower = 20 + posBoosts * 20;
    } else if (move.id === 'ruination' || move.id === 'superfang' || move.id === 'naturesmadness') {
      const frac = Math.max(0.01, (defender.hpFrac ?? 1) * 0.5);
      return { frac, koProb: 0, eff: 1, priority: move.priority || 0 };
    } else {
      basePower = 65;
    }
  }

  // Multi-hit moves approximation
  if (Array.isArray(move.multihit)) {
    const avgHits = toId(attacker.ability || attacker.revealedAbility) === 'skilllink'
      ? move.multihit[1]
      : (move.multihit[0] + move.multihit[1]) / 2;
    basePower *= avgHits;
  } else if (typeof move.multihit === 'number' && move.multihit > 1) {
    basePower *= move.multihit;
  }

  let moveType = move.type;
  const attackerAbility = getKnownAbilityId(attacker);
  const defenderAbility = getKnownAbilityId(defender);
  const attackerItem = !attacker.itemConsumed ? toId(attacker.item || attacker.revealedItem) : '';
  const defenderItem = !defender.itemConsumed ? toId(defender.item || defender.revealedItem) : '';
  const ignoresDefenderAbility = MOLD_BREAKER_ABILITIES.has(attackerAbility);

  if (moveId === 'terablast' && (attackerTeraType || attacker.teraTypeActive)) {
    moveType = attackerTeraType || attacker.teraTypeActive;
  } else if (moveType === 'Normal') {
    if (attackerAbility === 'pixilate') {
      moveType = 'Fairy';
      basePower *= 1.2;
    } else if (attackerAbility === 'refrigerate') {
      moveType = 'Ice';
      basePower *= 1.2;
    } else if (attackerAbility === 'aerilate') {
      moveType = 'Flying';
      basePower *= 1.2;
    }
  } else if (attackerAbility === 'liquidvoice' && move.flags?.sound) {
    moveType = 'Water';
  }

  // Ability/Item/Experiential immunities
  const immunity = !ignoresDefenderAbility ? IMMUNITY_ABILITIES[defenderAbility] : null;
  if (immunity && immunity.type === moveType) {
    return {
      frac: 0,
      koProb: 0,
      eff: 0,
      priority: move.priority || 0,
      healedTarget: Boolean(immunity.heal),
      boostedTarget: Boolean(immunity.boost),
    };
  }
  if (!ignoresDefenderAbility && defender.learnedImmuneTypes?.has(moveType)) {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0, learnedImmune: true };
  }
  if (!ignoresDefenderAbility && move.flags?.sound && (defenderAbility === 'soundproof' || defender.learnedImmunityFlags?.has('sound'))) {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }
  if (!ignoresDefenderAbility && move.flags?.bullet && (defenderAbility === 'bulletproof' || defender.learnedImmunityFlags?.has('bullet'))) {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }
  if (!ignoresDefenderAbility && (move.priority || 0) > 0 && (PRIORITY_BLOCK_ABILITIES.has(defenderAbility) || defender.learnedImmunityFlags?.has('priority'))) {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }
  if (moveType === 'Ground' && defenderItem === 'airballoon') {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }
  if (!ignoresDefenderAbility && defenderAbility === 'wonderguard') {
    const effCheck = getTypeEffectiveness(moveType, getEffectiveTypes(defender));
    if (effCheck <= 1) return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }

  const defTypes = getEffectiveTypes(defender);
  let eff = getTypeEffectiveness(moveType, defTypes);
  if (eff === 0 && (attackerAbility === 'scrappy' || attackerAbility === 'mindseye') && (moveType === 'Normal' || moveType === 'Fighting') && defTypes.includes('Ghost')) {
    eff = getTypeEffectiveness(moveType, defTypes.filter((t) => t !== 'Ghost'));
  }
  if (eff === 0) {
    return { frac: 0, koProb: 0, eff: 0, priority: move.priority || 0 };
  }

  const isPhys = move.category === 'Physical';
  const defStatKey = move.overrideDefensiveStat === 'def' ? 'def' : isPhys ? 'def' : 'spd';
  const atkStatKey = move.id === 'bodypress' ? 'def' : isPhys ? 'atk' : 'spa';

  const ignoreDefBoosts = Boolean(move.ignoreDefensive) || attackerAbility === 'unaware';
  const ignoreAtkBoosts = !ignoresDefenderAbility && defenderAbility === 'unaware';

  let atkVal =
    move.id === 'foulplay'
      ? (defenderStats.atk || 100) * getStatStageMultiplier(defender.boosts?.atk || 0)
      : (attackerStats[atkStatKey] || 100) *
        (ignoreAtkBoosts ? 1 : getStatStageMultiplier(attacker.boosts?.[atkStatKey] || 0));

  let defVal =
    (defenderStats[defStatKey] || 100) *
    (ignoreDefBoosts ? 1 : getStatStageMultiplier(defender.boosts?.[defStatKey] || 0));

  if (attackerAbility === 'hugepower' || attackerAbility === 'purepower') {
    if (isPhys) atkVal *= 2;
  }
  if (attackerAbility === 'technician' && basePower <= 60) basePower *= 1.5;
  if (attackerAbility === 'sharpness' && move.flags?.slicing) basePower *= 1.5;
  if (attackerAbility === 'ironfist' && move.flags?.punch) basePower *= 1.2;
  if (attackerAbility === 'strongjaw' && move.flags?.bite) basePower *= 1.5;
  if (attackerAbility === 'punkrock' && move.flags?.sound) basePower *= 1.3;
  if (attackerAbility === 'reckless' && move.recoil) basePower *= 1.2;
  if (attackerAbility === 'waterbubble' && moveType === 'Water') atkVal *= 2;
  if (attackerAbility === 'swordofruin' && isPhys) defVal *= 0.75;
  if (attackerAbility === 'beadsofruin' && !isPhys) defVal *= 0.75;
  if (defenderAbility === 'tabletsofruin' && isPhys) atkVal *= 0.75;
  if (defenderAbility === 'vesselofruin' && !isPhys) atkVal *= 0.75;
  if (!ignoresDefenderAbility && defenderAbility === 'furcoat' && isPhys) defVal *= 2;

  if (attackerItem === 'choiceband' && isPhys) atkVal *= 1.5;
  if (attackerItem === 'choicespecs' && !isPhys) atkVal *= 1.5;
  if (defenderItem === 'assaultvest' && !isPhys) defVal *= 1.5;
  if (defenderItem === 'eviolite') defVal *= 1.5;

  const lv = attacker.level || 50;
  let damage = Math.floor(Math.floor((Math.floor((2 * lv) / 5 + 2) * basePower * atkVal) / Math.max(1, defVal)) / 50) + 2;

  // STAB & Tera STAB
  const origTypes = getOriginalTypes(attacker.species);
  const activeTera = attackerTeraType || attacker.teraTypeActive;
  const hasOrigStab = origTypes.includes(moveType);
  const hasTeraStab = Boolean(activeTera) && activeTera === moveType;

  if (hasOrigStab && hasTeraStab) {
    damage *= attackerAbility === 'adaptability' ? 2.25 : 2.0;
  } else if (hasOrigStab || hasTeraStab) {
    damage *= attackerAbility === 'adaptability' ? 2.0 : 1.5;
  } else if (activeTera === 'Stellar') {
    damage *= 1.2;
  }

  damage *= eff;

  // Spread in Doubles
  if (isSpread) damage *= 0.75;

  // Weather modifiers
  const weatherId = toId(tracker?.weather);
  if (weatherId === 'sunnyday' || weatherId === 'desolateland') {
    if (moveType === 'Fire') damage *= 1.5;
    if (moveType === 'Water') damage *= weatherId === 'desolateland' ? 0 : 0.5;
  } else if (weatherId === 'raindance' || weatherId === 'primordialsea') {
    if (moveType === 'Water') damage *= 1.5;
    if (moveType === 'Fire') damage *= weatherId === 'primordialsea' ? 0 : 0.5;
  } else if (weatherId === 'sandstorm' && !isPhys && defTypes.includes('Rock')) {
    damage *= 0.67;
  } else if ((weatherId === 'snow' || weatherId === 'hail') && isPhys && defTypes.includes('Ice')) {
    damage *= 0.67;
  }

  // Terrain modifiers
  const terrainId = toId(tracker?.terrain);
  if (terrainId.includes('electric') && moveType === 'Electric') damage *= 1.3;
  if (terrainId.includes('grassy') && moveType === 'Grass') damage *= 1.3;
  if (terrainId.includes('psychic') && moveType === 'Psychic') damage *= 1.3;
  if (terrainId.includes('misty') && moveType === 'Dragon') damage *= 0.5;

  // Burn penalty
  if (isPhys && attacker.status === 'brn' && attackerAbility !== 'guts' && move.id !== 'facade') {
    damage *= 0.5;
  }
  if (move.id === 'facade' && attacker.status) {
    damage *= 2;
  }

  // Screens
  const screenMult = tracker?.gameType === 'doubles' ? 0.67 : 0.5;
  if (attackerAbility !== 'infiltrator' && !move.willCrit) {
    if (defenderSideConditions?.auroraveil > 0) damage *= screenMult;
    else if (isPhys && defenderSideConditions?.reflect > 0) damage *= screenMult;
    else if (!isPhys && defenderSideConditions?.lightscreen > 0) damage *= screenMult;
  }

  // Life Orb / Expert Belt / Multiscale / Filter / Defensive Abilities / Helping Hand
  if (attackerItem === 'lifeorb') damage *= 1.3;
  if (attackerItem === 'expertbelt' && eff > 1) damage *= 1.2;
  if (attackerAbility === 'tintedlens' && eff < 1) damage *= 2;
  if (!ignoresDefenderAbility) {
    if ((defenderAbility === 'multiscale' || defenderAbility === 'shadowshield') && (defender.hpFrac ?? 1) >= 0.99) {
      damage *= 0.5;
    }
    if ((defenderAbility === 'filter' || defenderAbility === 'solidrock' || defenderAbility === 'prismarmor') && eff > 1) {
      damage *= 0.75;
    }
    if (defenderAbility === 'thickfat' && (moveType === 'Fire' || moveType === 'Ice')) damage *= 0.5;
    if (defenderAbility === 'heatproof' && moveType === 'Fire') damage *= 0.5;
    if (defenderAbility === 'waterbubble' && moveType === 'Fire') damage *= 0.5;
    if (defenderAbility === 'purifyingsalt' && moveType === 'Ghost') damage *= 0.5;
    if (defenderAbility === 'icescales' && !isPhys) damage *= 0.5;
    if (defenderAbility === 'punkrock' && move.flags?.sound) damage *= 0.5;
    if (defenderAbility === 'dryskin' && moveType === 'Fire') damage *= 1.25;
    if (defenderAbility === 'fluffy') {
      if (move.flags?.contact) damage *= 0.5;
      if (moveType === 'Fire') damage *= 2;
    }
  }
  if (helpingHand) damage *= 1.5;

  // Average roll (0.925) and accuracy scaling
  const acc = move.accuracy === true ? 1 : Math.min(1, Math.max(0.25, (Number(move.accuracy) || 100) / 100));
  const avgDmg = damage * 0.925;
  const maxRollDmg = damage;
  const minRollDmg = damage * 0.85;

  const defenderMaxHp = Math.max(1, defenderStats.hp || 150);
  const rawFrac = avgDmg / defenderMaxHp;
  const targetCurHpFrac = Math.max(0.01, defender.hpFrac ?? 1);

  // Disguise (Mimikyu): absorve o primeiro golpe direto
  const hasIntactDisguise =
    !ignoresDefenderAbility &&
    defenderAbility === 'disguise' &&
    !defender.disguiseBroken &&
    targetCurHpFrac >= 0.99;

  // Focus Sash / Sturdy awareness if at full HP and single hit
  const hasSurviveOneHit =
    !move.multihit &&
    targetCurHpFrac >= 0.99 &&
    (defenderItem === 'focussash' || (!ignoresDefenderAbility && defenderAbility === 'sturdy'));

  const effectiveFrac = hasIntactDisguise
    ? 0.125
    : hasSurviveOneHit
      ? Math.min(rawFrac, 0.99)
      : rawFrac;

  let koProb = 0;
  if (!hasIntactDisguise && !hasSurviveOneHit) {
    if (minRollDmg / defenderMaxHp >= targetCurHpFrac) koProb = acc;
    else if (maxRollDmg / defenderMaxHp >= targetCurHpFrac) {
      const span = Math.max(0.001, (maxRollDmg - minRollDmg) / defenderMaxHp);
      const fracAbove = (maxRollDmg / defenderMaxHp - targetCurHpFrac) / span;
      koProb = Math.max(0, Math.min(1, fracAbove)) * acc;
    }
  }

  return {
    frac: effectiveFrac * acc,
    rawFrac: effectiveFrac,
    koProb,
    eff,
    acc,
    priority: move.priority || 0,
    isSpread,
  };
}

function getEntryHazardDamageFrac(mon, sideConditions) {
  if (!sideConditions) return 0;
  let dmg = 0;
  const types = getOriginalTypes(mon.species);
  const itemId = !mon.itemConsumed ? toId(mon.item || mon.revealedItem) : '';
  const abilId = toId(mon.ability || mon.revealedAbility);
  if (itemId === 'heavydutyboots' || abilId === 'magicguard') return 0;

  if (sideConditions.stealthrock) {
    dmg += 0.125 * getTypeEffectiveness('Rock', types);
  }
  const grounded = !types.includes('Flying') && abilId !== 'levitate' && itemId !== 'airballoon';
  if (grounded && sideConditions.spikes > 0) {
    const table = [0, 0.125, 0.167, 0.25];
    dmg += table[Math.min(3, sideConditions.spikes)] || 0;
  }
  return Math.min(0.95, dmg);
}

function inferThreatMoves(foeMon) {
  const revealed = Array.from(foeMon.revealedMoves || []);
  if (revealed.length >= 2) return revealed;
  // Infer STAB representative moves from species types when opponent moves are hidden (fair public info only!)
  const types = getEffectiveTypes(foeMon);
  const sp = Dex.species.get(foeMon.species);
  const isPhys = (sp?.baseStats?.atk || 80) >= (sp?.baseStats?.spa || 80);
  const fallbackByType = {
    Normal: isPhys ? 'doubleedge' : 'hypervoice',
    Fire: isPhys ? 'flareblitz' : 'flamethrower',
    Water: isPhys ? 'liquidation' : 'surf',
    Grass: isPhys ? 'woodhammer' : 'energyball',
    Electric: isPhys ? 'wildcharge' : 'thunderbolt',
    Ice: isPhys ? 'iciclecrash' : 'icebeam',
    Fighting: isPhys ? 'closecombat' : 'aurasphere',
    Poison: isPhys ? 'gunkshot' : 'sludgebomb',
    Ground: isPhys ? 'earthquake' : 'earthpower',
    Flying: isPhys ? 'bravebird' : 'hurricane',
    Psychic: isPhys ? 'psychicfangs' : 'psychic',
    Bug: isPhys ? 'uturn' : 'bugbuzz',
    Rock: isPhys ? 'stoneedge' : 'powergem',
    Ghost: isPhys ? 'poltergeist' : 'shadowball',
    Dragon: isPhys ? 'outrage' : 'dracometeor',
    Dark: isPhys ? 'knockoff' : 'darkpulse',
    Steel: isPhys ? 'ironhead' : 'flashcannon',
    Fairy: isPhys ? 'playrough' : 'moonblast',
  };

  const inferred = [...revealed];
  for (const t of types) {
    const m = fallbackByType[t];
    if (m && !inferred.includes(m)) inferred.push(m);
  }
  return inferred.length > 0 ? inferred : ['tackle'];
}

function estimateBestFoeDamageFrac(foeMon, aiMon, aiStats, aiSideConditions, tracker) {
  const foeStats = estimateSpeciesStats(foeMon.species, foeMon.level);
  const moves = inferThreatMoves(foeMon);
  let best = { frac: 0, koProb: 0, priority: 0, moveId: moves[0] };
  for (const moveId of moves) {
    const est = estimateExpectedDamageFrac({
      moveId,
      attacker: foeMon,
      attackerStats: foeStats,
      defender: aiMon,
      defenderStats: aiStats,
      defenderSideConditions: aiSideConditions,
      tracker,
      isSpread: false,
    });
    if (est.frac > best.frac) {
      best = { ...est, moveId };
    }
  }
  return best;
}

function buildAiPokemonSnapshot(sideMon, trackerSide) {
  const { species, level } = parseDetails(sideMon.details);
  const hpState = parseHpCondition(sideMon.condition);
  const tracked = trackerSide.pokemon.get(toId(species));
  return {
    id: toId(species),
    species,
    level,
    hp: hpState.hp,
    maxHp: hpState.maxHp,
    hpFrac: hpState.hpFrac,
    fainted: hpState.fainted,
    status: hpState.status,
    active: Boolean(sideMon.active),
    stats: {
      hp: hpState.maxHp || estimateSpeciesStats(species, level).hp,
      atk: sideMon.stats?.atk || 100,
      def: sideMon.stats?.def || 100,
      spa: sideMon.stats?.spa || 100,
      spd: sideMon.stats?.spd || 100,
      spe: sideMon.stats?.spe || 100,
    },
    moves: Array.isArray(sideMon.moves) ? sideMon.moves : [],
    ability: sideMon.baseAbility || sideMon.ability || '',
    item: sideMon.item || '',
    itemConsumed: !sideMon.item,
    teraType: sideMon.teraType || '',
    teraTypeActive: sideMon.terastallized || tracked?.teraTypeActive || '',
    boosts: tracked?.boosts || createEmptyBoosts(),
    activeTurns: tracked?.activeTurns ?? 0,
    consecutiveProtects: tracked?.consecutiveProtects ?? 0,
  };
}

export class CompetitiveBattleAI {
  constructor({ side = 'p2', difficulty = 'advanced', seed = 1337 } = {}) {
    this.side = side;
    this.foeSide = side === 'p2' ? 'p1' : 'p2';
    this.difficulty = difficulty;
    this.profile = getDifficultyProfile(difficulty);
    this.tracker = new PvEBattleStateTracker(side);
    this._rngState = Number(seed) || 1337;
  }

  nextRand() {
    this._rngState = (this._rngState * 1664525 + 1013904223) >>> 0;
    return this._rngState / 0x100000000;
  }

  observeProtocol(lines) {
    this.tracker.observeProtocol(lines);
  }

  chooseAction(request) {
    if (!request || request.wait) return null;

    if (request.teamPreview) {
      return this.chooseTeamPreview(request);
    }

    if (request.forceSwitch) {
      return this.chooseForceSwitch(request);
    }

    if (Array.isArray(request.active)) {
      if (request.active.length >= 2) {
        return this.chooseDoublesTurn(request);
      }
      return this.chooseSinglesTurn(request);
    }

    return 'default';
  }

  chooseTeamPreview(request) {
    const sidePokemon = request.side?.pokemon || [];
    const total = sidePokemon.length;
    if (total === 0) return 'default';

    const maxTeamSize =
      Number(request.maxChosenTeamSize) || Number(request.maxTeamSize) || total;
    const pickCount = Math.max(1, Math.min(total, maxTeamSize));
    const isDoubles = this.tracker.gameType === 'doubles' || pickCount === 4;

    const foeRoster = this.tracker.getSide(this.foeSide).previewSpecies;
    const scored = sidePokemon.map((mon, idx) => {
      const snap = buildAiPokemonSnapshot(mon, this.tracker.getSide(this.side));
      let matchScore = 0;
      let leadBonus = 0;

      // Score offensive & defensive matchup vs opponent's visible Team Preview
      for (const foe of foeRoster) {
        const foeSnap = {
          species: foe.species,
          level: foe.level,
          hpFrac: 1,
          boosts: createEmptyBoosts(),
          revealedMoves: new Set(),
        };
        const foeStats = estimateSpeciesStats(foe.species, foe.level);
        let bestOut = 0;
        for (const mId of snap.moves) {
          const est = estimateExpectedDamageFrac({
            moveId: mId,
            attacker: snap,
            attackerStats: snap.stats,
            defender: foeSnap,
            defenderStats: foeStats,
            defenderSideConditions: {},
            tracker: this.tracker,
          });
          if (est.frac > bestOut) bestOut = est.frac;
        }
        const bestIn = estimateBestFoeDamageFrac(foeSnap, snap, snap.stats, {}, this.tracker);
        matchScore += bestOut * 24 - bestIn.frac * 18;
      }

      // Lead utility bonuses
      const moveSet = new Set(snap.moves.map(toId));
      const abilId = toId(snap.ability);
      if (isDoubles) {
        if (moveSet.has('fakeout')) leadBonus += 24;
        if (moveSet.has('tailwind') || moveSet.has('trickroom')) leadBonus += 22;
        if (moveSet.has('followme') || moveSet.has('ragepowder')) leadBonus += 16;
        if (['intimidate', 'drizzle', 'drought', 'sandstream', 'snowwarning', 'electricsurge', 'grassysurge', 'psychicsurge'].includes(abilId)) {
          leadBonus += 20;
        }
      } else {
        if (moveSet.has('stealthrock') || moveSet.has('stickyweb') || moveSet.has('spikes')) {
          leadBonus += 22;
        }
        if (moveSet.has('uturn') || moveSet.has('voltswitch') || moveSet.has('flipturn')) {
          leadBonus += 12;
        }
        if (['drizzle', 'drought', 'sandstream', 'snowwarning', 'intimidate'].includes(abilId)) {
          leadBonus += 14;
        }
      }

      return {
        slotNum: idx + 1,
        matchScore,
        leadScore: matchScore + leadBonus,
      };
    });

    const leadCount = isDoubles ? Math.min(2, pickCount) : 1;
    const byLead = [...scored].sort((a, b) => b.leadScore - a.leadScore);
    const leads = byLead.slice(0, leadCount);
    const chosenSet = new Set(leads.map((x) => x.slotNum));

    const remaining = scored
      .filter((x) => !chosenSet.has(x.slotNum))
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, pickCount - leads.length);

    const order = [...leads, ...remaining].map((x) => x.slotNum);
    return `team ${order.join('')}`;
  }

  scoreSwitchCandidate(benchMon, foeMons, aiSideConditions) {
    if (!benchMon || benchMon.fainted || benchMon.active) return -9999;
    const hazardDmg = getEntryHazardDamageFrac(benchMon, aiSideConditions);
    if (benchMon.hpFrac - hazardDmg <= 0.02) return -500;

    let score = (benchMon.hpFrac - hazardDmg) * 38;
    const abilId = toId(benchMon.ability);
    const speed = getEffectiveSpeed(benchMon, benchMon.stats, aiSideConditions, this.tracker);

    for (const { mon: foe } of foeMons) {
      const foeStats = estimateSpeciesStats(foe.species, foe.level);
      const foeSpeed = getEffectiveSpeed(foe, foeStats, this.tracker.getSide(this.foeSide).conditions, this.tracker);
      const outspeeds = this.tracker.trickRoom > 0 ? speed < foeSpeed : speed > foeSpeed;

      let bestOut = 0;
      let bestKo = 0;
      for (const mId of benchMon.moves) {
        const est = estimateExpectedDamageFrac({
          moveId: mId,
          attacker: benchMon,
          attackerStats: benchMon.stats,
          defender: foe,
          defenderStats: foeStats,
          defenderSideConditions: this.tracker.getSide(this.foeSide).conditions,
          tracker: this.tracker,
        });
        if (est.frac > bestOut) bestOut = est.frac;
        if (est.koProb > bestKo) bestKo = est.koProb;
      }

      const incoming = estimateBestFoeDamageFrac(foe, benchMon, benchMon.stats, aiSideConditions, this.tracker);
      score += bestOut * 45 + bestKo * 30 - incoming.frac * 55;
      if (outspeeds && bestKo > 0.6) score += 28;
      if (incoming.frac >= benchMon.hpFrac - hazardDmg) score -= 65;

      // Intimidate bonus against physical foes (evita entrar em Defiant / Competitive / Clear Body)
      if (abilId === 'intimidate') {
        const foeAbil = getKnownAbilityId(foe);
        if (STAT_DROP_PUNISH_ABILITIES.has(foeAbil)) {
          score -= 48;
        } else if (foeAbil !== 'clearbody' && foeAbil !== 'whitesmoke' && foeAbil !== 'innerfocus') {
          const foeSp = Dex.species.get(foe.species);
          if ((foeSp?.baseStats?.atk || 0) >= (foeSp?.baseStats?.spa || 0)) score += 18;
        }
      }
    }

    return score;
  }

  chooseForceSwitch(request) {
    const forceFlags = Array.isArray(request.forceSwitch) ? request.forceSwitch : [true];
    const sidePokemon = (request.side?.pokemon || []).map((m, idx) => ({
      slotNum: idx + 1,
      snap: buildAiPokemonSnapshot(m, this.tracker.getSide(this.side)),
    }));
    const foeMons = this.tracker.getActiveMons(this.foeSide);
    const aiSideConditions = this.tracker.getSide(this.side).conditions;

    const usedSlots = new Set();
    const parts = [];

    for (const needsSwitch of forceFlags) {
      if (!needsSwitch) {
        parts.push('pass');
        continue;
      }
      const candidates = sidePokemon
        .filter((p) => !p.snap.fainted && !p.snap.active && !usedSlots.has(p.slotNum))
        .map((p) => ({
          slotNum: p.slotNum,
          score: this.scoreSwitchCandidate(p.snap, foeMons, aiSideConditions),
        }))
        .sort((a, b) => b.score - a.score);

      if (candidates.length > 0) {
        usedSlots.add(candidates[0].slotNum);
        parts.push(`switch ${candidates[0].slotNum}`);
      } else {
        parts.push('pass');
      }
    }

    return parts.join(', ');
  }

  evaluateMoveAction({
    slotIndex,
    moveEntry,
    moveIndex,
    aiMon,
    targetFoe,
    targetFoeSlot,
    foeMons,
    aiSideConditions,
    foeSideConditions,
    useTera = false,
    isDoubles = false,
    allyMon = null,
    allyProtects = false,
  }) {
    const moveId = toId(moveEntry.id || moveEntry.move);
    const move = Dex.moves.get(moveId);
    const teraType = useTera ? aiMon.teraType : null;
    const foeStats = targetFoe ? estimateSpeciesStats(targetFoe.species, targetFoe.level) : null;
    const aiSpeed = getEffectiveSpeed(aiMon, aiMon.stats, aiSideConditions, this.tracker);
    const foeSpeed = targetFoe
      ? getEffectiveSpeed(targetFoe, foeStats, foeSideConditions, this.tracker)
      : 100;

    let score = 0;
    const isStatusMove = Boolean(move && move.exists && move.category === 'Status');
    const meta = {
      type: 'move',
      moveIndex,
      moveId,
      targetSlot: targetFoeSlot,
      useTera,
      damageFrac: 0,
      koProb: 0,
      isProtect: PROTECT_MOVES.has(moveId),
      isStatus: isStatusMove,
      isHelpingHand: moveId === 'helpinghand',
      isRedirection: REDIRECTION_MOVES.has(moveId),
      isSetup: Boolean(SETUP_MOVES[moveId]),
      isWideGuard: moveId === 'wideguard',
      isSpread: false,
      hitsAlly: false,
    };

    const attackerAbility = getKnownAbilityId(aiMon);
    const ignoresDefenderAbility = MOLD_BREAKER_ABILITIES.has(attackerAbility);

    // Fake Out only works on active turn 0
    if (moveId === 'fakeout' && aiMon.activeTurns > 0) {
      return { score: -900, meta };
    }

    // Priority blocker check across active foes (Dazzling / Queenly Majesty / Armor Tail)
    const foeHasPriorityBlock =
      !ignoresDefenderAbility &&
      foeMons.some(({ mon }) => {
        const ab = getKnownAbilityId(mon);
        return PRIORITY_BLOCK_ABILITIES.has(ab) || mon.learnedImmunityFlags?.has('priority');
      });

    // Protect evaluation
    if (PROTECT_MOVES.has(moveId)) {
      if (aiMon.consecutiveProtects >= 1) return { score: -260, meta };
      let maxThreat = 0;
      for (const { mon: foe } of foeMons) {
        const inc = estimateBestFoeDamageFrac(foe, aiMon, aiMon.stats, aiSideConditions, this.tracker);
        if (inc.frac > maxThreat) maxThreat = inc.frac;
      }
      if (isDoubles) {
        // Protect em Doubles: útil sob ameaça real ou para evitar friendly-fire (ajustado no par)
        score = maxThreat * 55 - 16;
      } else {
        // Em Singles, Protect só compensa com ganho concreto (Leftovers, stall de Toxic/Burn, Speed Boost)
        const hasResidualGain =
          (toId(aiMon.item) === 'leftovers' && aiMon.hpFrac < 0.85) ||
          attackerAbility === 'speedboost' ||
          (attackerAbility === 'poisonheal' && (aiMon.status === 'psn' || aiMon.status === 'tox')) ||
          foeMons.some(({ mon }) => mon.status === 'tox' || mon.status === 'brn');
        score = hasResidualGain ? 18 + (aiMon.hpFrac < 0.6 ? 12 : 0) : -48;
      }
      if (isDoubles) {
        if (toId(aiMon.item) === 'leftovers' && aiMon.hpFrac < 0.85) score += 10;
        if (foeMons.some(({ mon }) => mon.status === 'tox' || mon.status === 'brn')) score += 12;
      }
      return { score, meta };
    }

    // Damaging moves
    if (move && move.exists && move.category !== 'Status') {
      const movePri = move.priority || 0;
      if (movePri > 0 && foeHasPriorityBlock) {
        return { score: -280, meta };
      }

      const spreadTargets =
        isDoubles && (move.target === 'allAdjacentFoes' || move.target === 'allAdjacent');
      meta.isSpread = spreadTargets;

      if (spreadTargets) {
        let totalDmgScore = 0;
        let maxKo = 0;
        let anyHit = false;
        let triggeredImmunityPenalty = 0;
        for (const { mon: foe } of foeMons) {
          const fStats = estimateSpeciesStats(foe.species, foe.level);
          const est = estimateExpectedDamageFrac({
            moveId,
            attacker: aiMon,
            attackerStats: aiMon.stats,
            defender: foe,
            defenderStats: fStats,
            defenderSideConditions: foeSideConditions,
            tracker: this.tracker,
            isSpread: foeMons.length > 1,
            attackerTeraType: teraType,
          });
          if (est.eff > 0 && est.frac > 0) {
            anyHit = true;
            totalDmgScore += Math.min(foe.hpFrac, est.frac) * 95 + est.koProb * 68;
          } else {
            if (est.healedTarget || est.boostedTarget) triggeredImmunityPenalty += 120;
            else triggeredImmunityPenalty += 25;
          }
          if (est.koProb > maxKo) maxKo = est.koProb;
          meta.damageFrac += est.frac;
        }
        meta.koProb = maxKo;
        score += totalDmgScore - triggeredImmunityPenalty;
        if (!anyHit) {
          score -= 240;
        }

        // Penalidade para golpes de queda de velocidade contra Defiant / Competitive / Contrary
        if (moveId === 'icywind' || moveId === 'electroweb' || moveId === 'snarl') {
          const punishesDrop = foeMons.some(({ mon }) => STAT_DROP_PUNISH_ABILITIES.has(getKnownAbilityId(mon)));
          if (punishesDrop) score -= 95;
          else if (isDoubles && anyHit) score += 20;
        }

        // Friendly fire check for Earthquake / Discharge / Lava Plume / Surf
        if (move.target === 'allAdjacent' && allyMon && !allyMon.fainted && !allyProtects) {
          const allyAbil = getKnownAbilityId(allyMon);
          if (allyAbil !== 'telepathy') {
            const allyEst = estimateExpectedDamageFrac({
              moveId,
              attacker: aiMon,
              attackerStats: aiMon.stats,
              defender: allyMon,
              defenderStats: allyMon.stats,
              defenderSideConditions: aiSideConditions,
              tracker: this.tracker,
              isSpread: true,
              attackerTeraType: teraType,
            });
            if (allyEst.frac > 0.05) {
              meta.hitsAlly = true;
              score -= allyEst.frac * 135 + allyEst.koProb * 95;
            }
          }
        }
      } else if (targetFoe) {
        // Redirecionamento por habilidade em Doubles (Storm Drain / Lightning Rod no outro oponente)
        let redirectedByOtherFoe = false;
        if (isDoubles && !ignoresDefenderAbility) {
          const moveType = move.type;
          for (const { mon: otherFoe } of foeMons) {
            if (otherFoe === targetFoe) continue;
            const otherAbil = getKnownAbilityId(otherFoe);
            const imm = IMMUNITY_ABILITIES[otherAbil];
            if (imm?.redirects && imm.type === moveType) {
              redirectedByOtherFoe = true;
              break;
            }
          }
        }

        if (redirectedByOtherFoe) {
          return { score: -310, meta };
        }

        const est = estimateExpectedDamageFrac({
          moveId,
          attacker: aiMon,
          attackerStats: aiMon.stats,
          defender: targetFoe,
          defenderStats: foeStats,
          defenderSideConditions: foeSideConditions,
          tracker: this.tracker,
          isSpread: false,
          attackerTeraType: teraType,
        });
        meta.damageFrac = est.frac;
        meta.koProb = est.koProb;

        if (est.eff === 0 || est.frac <= 0) {
          const extra = est.healedTarget || est.boostedTarget ? -85 : 0;
          return { score: -250 + extra, meta };
        }

        const effectiveDamage = Math.min(targetFoe.hpFrac, est.frac);
        score += effectiveDamage * 105 + est.koProb * 78;

        const outspeeds =
          (move.priority || 0) > 0 ||
          (this.tracker.trickRoom > 0 ? aiSpeed < foeSpeed : aiSpeed > foeSpeed);

        // Reward securing a KO before the threat moves
        if (outspeeds && est.koProb >= 0.7) {
          score += 38;
        }

        // Fake Out turn-1 disruption bonus (respeita Inner Focus / Shield Dust / Covert Cloak / Ghost)
        if (moveId === 'fakeout' && aiMon.activeTurns === 0 && est.eff > 0) {
          const targetAbil = getKnownAbilityId(targetFoe);
          const targetItem = !targetFoe.itemConsumed ? toId(targetFoe.revealedItem) : '';
          const flinchBlocked =
            targetAbil === 'innerfocus' ||
            targetAbil === 'shielddust' ||
            targetItem === 'covertcloak' ||
            targetFoe.learnedImmunityFlags?.has('flinch');
          if (flinchBlocked) {
            score -= 85;
          } else {
            score += isDoubles ? 52 : 24;
          }
        }

        // Speed-control attacking moves (Icy Wind, Electroweb)
        if ((moveId === 'icywind' || moveId === 'electroweb') && isDoubles) {
          const targetAbil = getKnownAbilityId(targetFoe);
          score += STAT_DROP_PUNISH_ABILITIES.has(targetAbil) ? -90 : 22;
        }

        // Pivot bonus when threatened or slower
        if (PIVOT_MOVES.has(moveId) && est.eff > 0) {
          score += 14;
        }

        // Knock Off bonus when foe still has item
        if (moveId === 'knockoff' && !targetFoe.itemConsumed && est.eff > 0) {
          score += 18;
        }
      }

      // Recoil / self-drop mild discipline when not securing a KO
      if (move.recoil && meta.koProb < 0.6 && aiMon.hpFrac < 0.45) {
        score -= 16;
      }
      if (move.self?.boosts && meta.koProb < 0.5 && (move.self.boosts.spa || 0) <= -2) {
        score -= 12;
      }
    } else if (move && move.exists) {
      // Status / Utility moves
      const incoming = targetFoe
        ? estimateBestFoeDamageFrac(targetFoe, aiMon, aiMon.stats, aiSideConditions, this.tracker)
        : { frac: 0, koProb: 0 };
      const targetAbil = targetFoe ? getKnownAbilityId(targetFoe) : '';
      const targetTypes = targetFoe ? getEffectiveTypes(targetFoe) : [];

      // Prankster contra tipo Dark falha
      const isPranksterBlocked =
        attackerAbility === 'prankster' &&
        targetFoe &&
        targetTypes.includes('Dark') &&
        move.target !== 'self' &&
        move.target !== 'allySide' &&
        move.target !== 'all';

      if (isPranksterBlocked) {
        return { score: -240, meta };
      }

      if (SETUP_MOVES[moveId]) {
        const boosts = SETUP_MOVES[moveId];
        const alreadyHigh = Object.entries(boosts).some(([k]) => (aiMon.boosts?.[k] || 0) >= 3);
        const foeUnaware = !ignoresDefenderAbility && targetAbil === 'unaware';
        if (alreadyHigh || foeUnaware) {
          score -= 80;
        } else if (aiMon.hpFrac <= 0.35 || incoming.koProb >= 0.55 || incoming.frac >= aiMon.hpFrac * 0.78) {
          // Nunca fazer setup sob ameaça direta de nocaute ou com HP crítico
          score -= 95;
        } else if (incoming.frac < aiMon.hpFrac * 0.52) {
          const boostMagnitude = Object.values(boosts).reduce((a, b) => a + b, 0);
          score += 36 + boostMagnitude * 14 - incoming.frac * 55;
        } else {
          score -= 45;
        }
      } else if (RECOVERY_MOVES.has(moveId)) {
        if (aiMon.hpFrac >= 0.78) {
          score -= 110;
        } else if (aiMon.hpFrac < 0.58 && incoming.frac < 0.52) {
          score += (0.85 - aiMon.hpFrac) * 115;
        } else {
          score -= 55;
        }
      } else if (moveId === 'tailwind') {
        if (aiSideConditions.tailwind > 0) score -= 160;
        else {
          const slowerCount = foeMons.filter(({ mon: f }) => {
            const fSpe = getEffectiveSpeed(f, estimateSpeciesStats(f.species, f.level), foeSideConditions, this.tracker);
            return fSpe > aiSpeed;
          }).length;
          score += (isDoubles ? 54 : 20) + slowerCount * 20;
        }
      } else if (moveId === 'trickroom') {
        const avgFoeSpe =
          foeMons.reduce((acc, { mon: f }) => acc + getEffectiveSpeed(f, estimateSpeciesStats(f.species, f.level), foeSideConditions, this.tracker), 0) /
          Math.max(1, foeMons.length);
        if (this.tracker.trickRoom > 0) {
          score += aiSpeed > avgFoeSpe ? 45 : -140;
        } else {
          score += aiSpeed < avgFoeSpe ? (isDoubles ? 68 : 34) : -65;
        }
      } else if (moveId === 'reflect' || moveId === 'lightscreen' || moveId === 'auroraveil') {
        const alreadyUp =
          (moveId === 'reflect' && aiSideConditions.reflect > 0) ||
          (moveId === 'lightscreen' && aiSideConditions.lightscreen > 0) ||
          (moveId === 'auroraveil' && aiSideConditions.auroraveil > 0);
        if (alreadyUp) score -= 140;
        else if (moveId === 'auroraveil' && toId(this.tracker.weather) !== 'snow' && toId(this.tracker.weather) !== 'hail') {
          score -= 220;
        } else {
          score += isDoubles ? 50 : 38;
        }
      } else if (HAZARD_MOVES.has(moveId)) {
        const foeAlive = this.tracker.countRemaining(this.foeSide);
        const foeMagicBounce = foeMons.some(({ mon }) => getKnownAbilityId(mon) === 'magicbounce');
        if (foeMagicBounce) score -= 180;
        else if (moveId === 'stealthrock' && foeSideConditions.stealthrock) score -= 170;
        else if (moveId === 'spikes' && foeSideConditions.spikes >= 3) score -= 170;
        else if (moveId === 'toxicspikes' && foeSideConditions.toxicspikes >= 2) score -= 170;
        else if (moveId === 'stickyweb' && foeSideConditions.stickyweb) score -= 170;
        else if (isDoubles) score += 6;
        else score += Math.max(0, foeAlive - 1) * 14 - incoming.frac * 35;
      } else if (HAZARD_CLEAR_MOVES.has(moveId)) {
        const hazardLoad =
          (aiSideConditions.stealthrock ? 28 : 0) +
          aiSideConditions.spikes * 14 +
          (aiSideConditions.stickyweb ? 22 : 0);
        score += hazardLoad > 0 ? hazardLoad + 14 : -55;
      } else if (REDIRECTION_MOVES.has(moveId)) {
        score += isDoubles && allyMon && !allyMon.fainted ? 34 : -140;
      } else if (moveId === 'helpinghand') {
        // Pontuação base neutra; o ganho real vem exclusivamente da sinergia em chooseDoublesTurn
        // quando o parceiro usa um golpe de dano efetivo (nunca com Protect/Switch/Status!)
        score += isDoubles && allyMon && !allyMon.fainted ? 8 : -200;
      } else if (moveId === 'wideguard') {
        score += isDoubles ? 22 : -150;
      } else if (
        moveId === 'spore' ||
        moveId === 'sleeppowder' ||
        moveId === 'hypnosis' ||
        moveId === 'yawn' ||
        moveId === 'willowisp' ||
        moveId === 'thunderwave' ||
        moveId === 'toxic'
      ) {
        if (!targetFoe || targetFoe.status) {
          score -= 140;
        } else {
          const foeItem = !targetFoe.itemConsumed ? toId(targetFoe.revealedItem) : '';
          const statusBlocked =
            STATUS_IMMUNE_ABILITIES.has(targetAbil) ||
            targetFoe.learnedImmunityFlags?.has('status');
          if (statusBlocked) {
            score -= 190;
          } else if (
            (moveId === 'spore' || moveId === 'sleeppowder') &&
            (targetTypes.includes('Grass') ||
              targetAbil === 'overcoat' ||
              foeItem === 'safetygoggles' ||
              targetFoe.learnedImmunityFlags?.has('powder') ||
              SLEEP_IMMUNE_ABILITIES.has(targetAbil))
          ) {
            score -= 180;
          } else if ((moveId === 'hypnosis' || moveId === 'yawn') && SLEEP_IMMUNE_ABILITIES.has(targetAbil)) {
            score -= 180;
          } else if (
            moveId === 'willowisp' &&
            (targetTypes.includes('Fire') ||
              BURN_IMMUNE_ABILITIES.has(targetAbil) ||
              targetAbil === 'flashfire' ||
              targetAbil === 'wellbakedbody' ||
              targetAbil === 'guts')
          ) {
            score -= 180;
          } else if (
            moveId === 'thunderwave' &&
            (targetTypes.includes('Ground') ||
              targetTypes.includes('Electric') ||
              PARALYSIS_IMMUNE_ABILITIES.has(targetAbil) ||
              targetAbil === 'voltabsorb' ||
              targetAbil === 'lightningrod' ||
              targetAbil === 'motordrive' ||
              targetAbil === 'quickfeet')
          ) {
            score -= 180;
          } else if (
            moveId === 'toxic' &&
            (targetTypes.includes('Poison') ||
              targetTypes.includes('Steel') ||
              POISON_IMMUNE_ABILITIES.has(targetAbil) ||
              targetAbil === 'guts' ||
              targetAbil === 'poisonheal')
          ) {
            score -= 180;
          } else if (moveId === 'willowisp') {
            const foeSp = Dex.species.get(targetFoe.species);
            score += (foeSp?.baseStats?.atk || 80) >= (foeSp?.baseStats?.spa || 80) ? 56 : 14;
          } else if (moveId === 'spore' || moveId === 'sleeppowder') {
            score += 68;
          } else if (moveId === 'yawn') {
            score += 42;
          } else if (moveId === 'thunderwave') {
            score += foeSpeed > aiSpeed ? 50 : 20;
          } else {
            score += 34;
          }
        }
      } else if (WEATHER_MOVES[moveId]) {
        score += toId(this.tracker.weather) === toId(WEATHER_MOVES[moveId]) ? -110 : 34;
      } else if (moveId === 'taunt' || moveId === 'encore' || moveId === 'partingshot') {
        const blocked =
          !targetFoe ||
          STATUS_IMMUNE_ABILITIES.has(targetAbil) ||
          targetFoe.learnedImmunityFlags?.has('status') ||
          (moveId === 'taunt' && (targetAbil === 'oblivious' || targetAbil === 'aromaveil')) ||
          (moveId === 'partingshot' && STAT_DROP_PUNISH_ABILITIES.has(targetAbil));
        score += blocked ? -130 : 32;
      } else if (moveId === 'haze') {
        const foeBoostSum = foeMons.reduce(
          (acc, { mon }) =>
            acc +
            Object.values(mon.boosts || {}).reduce((s, v) => s + Math.max(0, v), 0),
          0
        );
        score += foeBoostSum >= 2 ? 42 + foeBoostSum * 12 : -70;
      } else {
        score += 8;
      }
    }

    // Defensive Tera value + Tera conservation discipline
    if (useTera && teraType) {
      let threatBefore = 0;
      let threatAfter = 0;
      const teraMon = { ...aiMon, teraTypeActive: teraType };
      for (const { mon: foe } of foeMons) {
        threatBefore += estimateBestFoeDamageFrac(foe, aiMon, aiMon.stats, aiSideConditions, this.tracker).frac;
        threatAfter += estimateBestFoeDamageFrac(foe, teraMon, aiMon.stats, aiSideConditions, this.tracker).frac;
      }
      const defensiveSwing = (threatBefore - threatAfter) * 58;
      // Only spend Tera if offensive + defensive swing beats the difficulty threshold
      score += defensiveSwing - this.profile.teraThreshold;
    }

    return { score, meta };
  }

  chooseSinglesTurn(request) {
    const startTime = Date.now();
    const activeSlot = request.active[0];
    const sidePokemon = (request.side?.pokemon || []).map((m, idx) => ({
      slotNum: idx + 1,
      snap: buildAiPokemonSnapshot(m, this.tracker.getSide(this.side)),
    }));

    const aiEntry = sidePokemon.find((p) => p.snap.active) || sidePokemon[0];
    if (!aiEntry) return 'default';
    const aiMon = aiEntry.snap;

    const foeMons = this.tracker.getActiveMons(this.foeSide);
    const targetFoe = foeMons[0]?.mon || null;
    const aiSideConditions = this.tracker.getSide(this.side).conditions;
    const foeSideConditions = this.tracker.getSide(this.foeSide).conditions;
    const canTera = Boolean(activeSlot.canTerastallize) && !this.tracker.getSide(this.side).teraUsed;

    const candidates = [];

    // Legal moves (normal + Tera)
    const moves = activeSlot.moves || [];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m.disabled) continue;

      const baseEval = this.evaluateMoveAction({
        slotIndex: 0,
        moveEntry: m,
        moveIndex: i + 1,
        aiMon,
        targetFoe,
        targetFoeSlot: 1,
        foeMons,
        aiSideConditions,
        foeSideConditions,
        useTera: false,
        isDoubles: false,
      });

      // 2-ply opponent retaliation check (Singles minimax)
      let adjustedScore = baseEval.score;
      if (this.profile.lookaheadPlies >= 2 && targetFoe && Date.now() - startTime < this.profile.maxThinkMs) {
        const foeBest = estimateBestFoeDamageFrac(targetFoe, aiMon, aiMon.stats, aiSideConditions, this.tracker);
        const foeStats = estimateSpeciesStats(targetFoe.species, targetFoe.level);
        const aiSpeed = getEffectiveSpeed(aiMon, aiMon.stats, aiSideConditions, this.tracker);
        const foeSpeed = getEffectiveSpeed(targetFoe, foeStats, foeSideConditions, this.tracker);
        const moveData = Dex.moves.get(toId(m.id || m.move));
        const aiFirst =
          (moveData?.priority || 0) > (foeBest.priority || 0) ||
          ((moveData?.priority || 0) === (foeBest.priority || 0) &&
            (this.tracker.trickRoom > 0 ? aiSpeed < foeSpeed : aiSpeed > foeSpeed));

        const foeSurvivalProb = aiFirst ? Math.max(0, 1 - baseEval.meta.koProb) : 1;
        if (!baseEval.meta.isProtect) {
          adjustedScore -= foeSurvivalProb * Math.min(aiMon.hpFrac, foeBest.frac) * 48;
          if (!aiFirst && foeBest.koProb >= 0.75) {
            adjustedScore -= 42;
          }
        }
      }

      candidates.push({ command: `move ${i + 1}`, score: adjustedScore });

      if (canTera && Date.now() - startTime < this.profile.maxThinkMs) {
        const teraEval = this.evaluateMoveAction({
          slotIndex: 0,
          moveEntry: m,
          moveIndex: i + 1,
          aiMon,
          targetFoe,
          targetFoeSlot: 1,
          foeMons,
          aiSideConditions,
          foeSideConditions,
          useTera: true,
          isDoubles: false,
        });
        candidates.push({ command: `move ${i + 1} terastallize`, score: teraEval.score });
      }
    }

    // Legal switches (when not trapped)
    if (!activeSlot.trapped && !activeSlot.maybeTrapped) {
      const currentIncoming = targetFoe
        ? estimateBestFoeDamageFrac(targetFoe, aiMon, aiMon.stats, aiSideConditions, this.tracker).frac
        : 0;
      const bestStayMove = candidates.reduce((best, c) => Math.max(best, c.score), -999);

      for (const bench of sidePokemon) {
        if (bench.snap.fainted || bench.snap.active) continue;
        const switchBase = this.scoreSwitchCandidate(bench.snap, foeMons, aiSideConditions);
        // Switching gives the opponent a free hit on the incoming mon
        const freeHitPenalty = targetFoe
          ? estimateBestFoeDamageFrac(targetFoe, bench.snap, bench.snap.stats, aiSideConditions, this.tracker).frac * 46
          : 0;
        const escapeBonus = currentIncoming >= aiMon.hpFrac * 0.72 && bestStayMove < 45 ? 36 : 0;
        const switchScore = (switchBase - freeHitPenalty - 18 + escapeBonus) * this.profile.switchBias;
        candidates.push({ command: `switch ${bench.slotNum}`, score: switchScore });
      }
    }

    if (candidates.length === 0) return 'default';
    return this.pickBestCandidate(candidates);
  }

  buildDoublesSlotCandidates({
    slotIndex,
    activeSlot,
    aiMon,
    allyMon,
    foeMons,
    sidePokemon,
    aiSideConditions,
    foeSideConditions,
    canTera,
  }) {
    const out = [];
    if (!activeSlot || !aiMon || aiMon.fainted) {
      return [{ command: 'pass', score: 0, meta: { type: 'pass' } }];
    }

    const moves = activeSlot.moves || [];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m.disabled) continue;
      const moveId = toId(m.id || m.move);
      const move = Dex.moves.get(moveId);
      const targetSpec = m.target || move?.target || 'normal';

      const needsSingleTarget =
        targetSpec === 'normal' ||
        targetSpec === 'any' ||
        targetSpec === 'adjacentFoe' ||
        targetSpec === 'adjacentAlly' ||
        targetSpec === 'adjacentAllyOrSelf';

      if (targetSpec === 'adjacentAlly') {
        const allyTarget = slotIndex === 0 ? -2 : -1;
        if (allyMon && !allyMon.fainted) {
          const ev = this.evaluateMoveAction({
            slotIndex,
            moveEntry: m,
            moveIndex: i + 1,
            aiMon,
            targetFoe: foeMons[0]?.mon || null,
            targetFoeSlot: allyTarget,
            foeMons,
            aiSideConditions,
            foeSideConditions,
            useTera: false,
            isDoubles: true,
            allyMon,
          });
          out.push({
            command: `move ${i + 1} ${allyTarget}`,
            score: ev.score,
            meta: { ...ev.meta, isHelpingHand: moveId === 'helpinghand' },
          });
        }
        continue;
      }

      if (needsSingleTarget && foeMons.length > 0) {
        for (const { slotIdx: fIdx, mon: foe } of foeMons) {
          const targetNum = fIdx + 1;
          const ev = this.evaluateMoveAction({
            slotIndex,
            moveEntry: m,
            moveIndex: i + 1,
            aiMon,
            targetFoe: foe,
            targetFoeSlot: targetNum,
            foeMons,
            aiSideConditions,
            foeSideConditions,
            useTera: false,
            isDoubles: true,
            allyMon,
          });
          out.push({
            command: `move ${i + 1} ${targetNum}`,
            score: ev.score,
            meta: { ...ev.meta, targetFoeIdx: fIdx },
          });

          if (canTera) {
            const teraEv = this.evaluateMoveAction({
              slotIndex,
              moveEntry: m,
              moveIndex: i + 1,
              aiMon,
              targetFoe: foe,
              targetFoeSlot: targetNum,
              foeMons,
              aiSideConditions,
              foeSideConditions,
              useTera: true,
              isDoubles: true,
              allyMon,
            });
            out.push({
              command: `move ${i + 1} ${targetNum} terastallize`,
              score: teraEv.score,
              meta: { ...teraEv.meta, targetFoeIdx: fIdx },
            });
          }
        }
      } else {
        const ev = this.evaluateMoveAction({
          slotIndex,
          moveEntry: m,
          moveIndex: i + 1,
          aiMon,
          targetFoe: foeMons[0]?.mon || null,
          targetFoeSlot: null,
          foeMons,
          aiSideConditions,
          foeSideConditions,
          useTera: false,
          isDoubles: true,
          allyMon,
        });
        out.push({
          command: `move ${i + 1}`,
          score: ev.score,
          meta: ev.meta,
        });

        if (canTera && move && move.category !== 'Status') {
          const teraEv = this.evaluateMoveAction({
            slotIndex,
            moveEntry: m,
            moveIndex: i + 1,
            aiMon,
            targetFoe: foeMons[0]?.mon || null,
            targetFoeSlot: null,
            foeMons,
            aiSideConditions,
            foeSideConditions,
            useTera: true,
            isDoubles: true,
            allyMon,
          });
          out.push({
            command: `move ${i + 1} terastallize`,
            score: teraEv.score,
            meta: teraEv.meta,
          });
        }
      }
    }

    if (!activeSlot.trapped && !activeSlot.maybeTrapped) {
      for (const bench of sidePokemon) {
        if (bench.snap.fainted || bench.snap.active) continue;
        const swScore = (this.scoreSwitchCandidate(bench.snap, foeMons, aiSideConditions) - 26) * this.profile.switchBias;
        out.push({
          command: `switch ${bench.slotNum}`,
          score: swScore,
          meta: { type: 'switch', switchSlot: bench.slotNum, useTera: false },
        });
      }
    }

    out.sort((a, b) => b.score - a.score);
    return out.slice(0, this.profile.doublesSlotKeep);
  }

  chooseDoublesTurn(request) {
    const startTime = Date.now();
    const sidePokemon = (request.side?.pokemon || []).map((m, idx) => ({
      slotNum: idx + 1,
      snap: buildAiPokemonSnapshot(m, this.tracker.getSide(this.side)),
    }));
    const activeEntries = sidePokemon.filter((p) => p.snap.active);
    const monA = activeEntries[0]?.snap || null;
    const monB = activeEntries[1]?.snap || null;

    const slotA = request.active[0] || null;
    const slotB = request.active[1] || null;
    const foeMons = this.tracker.getActiveMons(this.foeSide);
    const aiSideConditions = this.tracker.getSide(this.side).conditions;
    const foeSideConditions = this.tracker.getSide(this.foeSide).conditions;
    const teraAvailable = !this.tracker.getSide(this.side).teraUsed;

    const candsA = this.buildDoublesSlotCandidates({
      slotIndex: 0,
      activeSlot: slotA,
      aiMon: monA,
      allyMon: monB,
      foeMons,
      sidePokemon,
      aiSideConditions,
      foeSideConditions,
      canTera: teraAvailable && Boolean(slotA?.canTerastallize),
    });

    const candsB = this.buildDoublesSlotCandidates({
      slotIndex: 1,
      activeSlot: slotB,
      aiMon: monB,
      allyMon: monA,
      foeMons,
      sidePokemon,
      aiSideConditions,
      foeSideConditions,
      canTera: teraAvailable && Boolean(slotB?.canTerastallize),
    });

    const pairs = [];

    for (const a of candsA) {
      for (const b of candsB) {
        if (Date.now() - startTime > this.profile.maxThinkMs && pairs.length > 0) break;

        // Illegal joint combinations
        if (a.meta.useTera && b.meta.useTera) continue;
        if (a.meta.type === 'switch' && b.meta.type === 'switch' && a.meta.switchSlot === b.meta.switchSlot) {
          continue;
        }

        let jointScore = a.score + b.score;

        // Avoid double-Protect on both slots simultaneously
        if (a.meta.isProtect && b.meta.isProtect) jointScore -= 95;

        // Avoid duplicate speed-control, redirection, Helping Hand or screens in the same turn
        if (a.meta.moveId && a.meta.moveId === b.meta.moveId) {
          if (['tailwind', 'trickroom', 'reflect', 'lightscreen', 'auroraveil', 'wideguard', 'helpinghand', 'followme', 'ragepowder'].includes(a.meta.moveId)) {
            jointScore -= 180;
          }
        }

        // Helping Hand discipline: NUNCA combinar Helping Hand com Protect, Switch, Status, Fake Out ou golpe sem dano!
        const evaluateHelpingHandPair = (hhSlot, partnerSlot) => {
          if (!hhSlot.meta.isHelpingHand) return 0;
          const partnerDealsRealDamage =
            partnerSlot.meta.type === 'move' &&
            !partnerSlot.meta.isProtect &&
            !partnerSlot.meta.isStatus &&
            !partnerSlot.meta.isHelpingHand &&
            partnerSlot.meta.moveId !== 'fakeout' &&
            (partnerSlot.meta.damageFrac || 0) > 0.15;

          if (!partnerDealsRealDamage) {
            return -260;
          }
          let bonus = partnerSlot.meta.damageFrac * 52;
          const target =
            typeof partnerSlot.meta.targetFoeIdx === 'number'
              ? foeMons.find((f) => f.slotIdx === partnerSlot.meta.targetFoeIdx)?.mon
              : foeMons[0]?.mon;
          if (target && partnerSlot.meta.damageFrac < target.hpFrac && partnerSlot.meta.damageFrac * 1.5 >= target.hpFrac) {
            bonus += 38; // Helping Hand converte em KO garantido
          }
          return bonus;
        };

        jointScore += evaluateHelpingHandPair(a, b);
        jointScore += evaluateHelpingHandPair(b, a);

        // Redirection (Follow Me / Rage Powder) discipline: não redirecionar enquanto parceiro dá Protect/Switch/Helping Hand
        if (a.meta.isRedirection) {
          if (b.meta.isProtect || b.meta.isHelpingHand || b.meta.isRedirection || b.meta.type === 'switch') {
            jointScore -= 150;
          } else if (b.meta.isSetup || b.meta.moveId === 'trickroom' || b.meta.moveId === 'tailwind') {
            jointScore += 36;
          }
        }
        if (b.meta.isRedirection) {
          if (a.meta.isProtect || a.meta.isHelpingHand || a.meta.isRedirection || a.meta.type === 'switch') {
            jointScore -= 150;
          } else if (a.meta.isSetup || a.meta.moveId === 'trickroom' || a.meta.moveId === 'tailwind') {
            jointScore += 36;
          }
        }

        // Evitar Wide Guard + Protect sem pressão ofensiva
        if ((a.meta.isWideGuard && b.meta.isProtect) || (b.meta.isWideGuard && a.meta.isProtect)) {
          jointScore -= 70;
        }

        // Friendly-fire mitigation: if one slot uses Protect while partner uses Earthquake/Discharge, remove friendly-fire penalty!
        if (a.meta.hitsAlly && b.meta.isProtect) jointScore += 115;
        if (b.meta.hitsAlly && a.meta.isProtect) jointScore += 115;

        // Double-target KO synergy (focus fire on a threatening foe)
        if (
          typeof a.meta.targetFoeIdx === 'number' &&
          a.meta.targetFoeIdx === b.meta.targetFoeIdx &&
          a.meta.type === 'move' &&
          b.meta.type === 'move'
        ) {
          const target = foeMons.find((f) => f.slotIdx === a.meta.targetFoeIdx)?.mon;
          if (target) {
            const combined = (a.meta.damageFrac || 0) + (b.meta.damageFrac || 0);
            if (a.meta.koProb < 0.7 && b.meta.koProb < 0.7 && combined >= target.hpFrac) {
              jointScore += 48; // Focus fire converts two non-KOs into a clean KO!
            } else if (a.meta.koProb >= 0.85 && b.meta.koProb >= 0.85 && foeMons.length > 1) {
              jointScore -= 28; // Avoid overkill waste when another foe is alive
            }
          }
        }

        // Fake Out + Speed Control / Setup synergy
        if (a.meta.moveId === 'fakeout' && ['tailwind', 'trickroom', 'swordsdance', 'nastyplot', 'dragondance', 'calmmind'].includes(b.meta.moveId)) {
          jointScore += 32;
        }
        if (b.meta.moveId === 'fakeout' && ['tailwind', 'trickroom', 'swordsdance', 'nastyplot', 'dragondance', 'calmmind'].includes(a.meta.moveId)) {
          jointScore += 32;
        }

        pairs.push({
          command: `${a.command}, ${b.command}`,
          score: jointScore,
        });
      }
    }

    if (pairs.length === 0) return 'default';
    return this.pickBestCandidate(pairs);
  }

  pickBestCandidate(candidates) {
    const sorted = [...candidates].sort((a, b) => b.score - a.score);
    const best = sorted[0];
    if (!best) return 'default';

    const margin = this.profile.randomnessMargin || 0;
    if (margin <= 0 || sorted.length === 1) {
      return best.command;
    }

    const nearTop = sorted.filter((c) => best.score - c.score <= margin);
    if (nearTop.length <= 1) return best.command;
    const idx = Math.floor(this.nextRand() * nearTop.length);
    return nearTop[idx]?.command || best.command;
  }
}
