import showdownPkg from 'pokemon-showdown';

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

function makeStage({
  species,
  ability,
  teraType,
  nature,
  evs,
  singlesItem,
  doublesItem,
  singlesMoves,
  doublesMoves,
  doublesAbility,
  doublesEvs,
}) {
  return {
    species,
    singles: {
      ability,
      item: singlesItem,
      teraType,
      nature,
      evs,
      moves: singlesMoves,
    },
    doubles: {
      ability: doublesAbility || ability,
      item: doublesItem || singlesItem,
      teraType,
      nature,
      evs: doublesEvs || evs,
      moves: doublesMoves || singlesMoves,
    },
  };
}

// 30 linhas evolutivas variadas (fora do meta saturado) com estágios Base -> Interm. -> Final
// Todos os golpes, habilidades e itens são legais em Gen 9 Custom / Doubles Custom.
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
        teraType: 'Normal',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Life Orb',
        doublesItem: 'Focus Sash',
        singlesMoves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Swords Dance'],
        doublesMoves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Protect'],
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
        teraType: 'Flying',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dual Wingbeat', 'U-turn', 'Close Combat', 'Swords Dance'],
        doublesMoves: ['Dual Wingbeat', 'Pounce', 'Tailwind', 'Protect'],
      }),
      makeStage({
        species: 'Scizor',
        ability: 'Technician',
        teraType: 'Steel',
        nature: 'Adamant',
        evs: '248 HP / 252 Atk / 8 SpD',
        singlesItem: 'Choice Band',
        doublesItem: 'Clear Amulet',
        singlesMoves: ['Bullet Punch', 'U-turn', 'Close Combat', 'Knock Off'],
        doublesMoves: ['Bullet Punch', 'Pounce', 'Close Combat', 'Protect'],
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
        singlesMoves: ['Earthquake', 'Dragon Claw', 'U-turn', 'Roost'],
        doublesMoves: ['High Horsepower', 'Dragon Claw', 'Tailwind', 'Protect'],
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
        doublesMoves: ['High Horsepower', 'Dragon Claw', 'Rock Slide', 'Protect'],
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
        doublesMoves: ['High Horsepower', 'Crunch', 'Rock Slide', 'Protect'],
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
        doublesMoves: ['High Horsepower', 'Knock Off', 'Rock Slide', 'Protect'],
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
        singlesMoves: ['Brave Bird', 'Double-Edge', 'U-turn', 'Roost'],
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
      makeStage({
        species: 'Ceruledge',
        ability: 'Flash Fire',
        teraType: 'Grass',
        nature: 'Jolly',
        evs: '252 Atk / 4 SpD / 252 Spe',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Clear Amulet',
        singlesMoves: ['Bitter Blade', 'Poltergeist', 'Shadow Sneak', 'Swords Dance'],
        doublesMoves: ['Bitter Blade', 'Shadow Sneak', 'Bulk Up', 'Protect'],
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
        singlesMoves: ['Spore', 'Seed Bomb', 'Leech Seed', 'Synthesis'],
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
      makeStage({
        species: 'Gardevoir',
        ability: 'Trace',
        doublesAbility: 'Telepathy',
        teraType: 'Fairy',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Choice Scarf',
        doublesItem: 'Choice Specs',
        singlesMoves: ['Moonblast', 'Psychic', 'Mystical Fire', 'Trick'],
        doublesMoves: ['Dazzling Gleam', 'Moonblast', 'Psychic', 'Mystical Fire'],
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
        singlesMoves: ['Crunch', 'Outrage', 'Superpower', 'Thunder Wave'],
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
        doublesMoves: ['Crunch', 'Breaking Swipe', 'Taunt', 'Protect'],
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
        singlesMoves: ['Flamethrower', 'Extrasensory', 'Scorching Sands', 'Will-O-Wisp'],
        doublesMoves: ['Heat Wave', 'Eruption', 'Scorching Sands', 'Protect'],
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
        singlesMoves: ['Shadow Ball', 'Hyper Voice', 'Bitter Malice', 'U-turn'],
        doublesMoves: ['Hyper Voice', 'Shadow Ball', 'Icy Wind', 'Protect'],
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
        singlesMoves: ['Surf', 'Ice Beam', 'U-turn', 'Tearful Look'],
        doublesMoves: ['Muddy Water', 'Icy Wind', 'Tearful Look', 'Protect'],
      }),
      makeStage({
        species: 'Drizzile',
        ability: 'Torrent',
        teraType: 'Water',
        nature: 'Timid',
        evs: '252 SpA / 4 SpD / 252 Spe',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Ice Beam', 'U-turn', 'Haze'],
        doublesMoves: ['Muddy Water', 'Icy Wind', 'Haze', 'Protect'],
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
        singlesMoves: ['Surf', 'Ice Beam', 'Stealth Rock', 'Yawn'],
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
        singlesMoves: ['Surf', 'Ice Beam', 'Stealth Rock', 'Yawn'],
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
        teraType: 'Ghost',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Ice Beam', 'Discharge', 'Recover', 'Tri Attack'],
        doublesMoves: ['Tera Blast', 'Ice Beam', 'Trick Room', 'Recover'],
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
        teraType: 'Water',
        nature: 'Calm',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Dragon Pulse', 'Muddy Water', 'Sludge Bomb', 'Life Dew'],
        doublesMoves: ['Dragon Pulse', 'Muddy Water', 'Life Dew', 'Protect'],
      }),
      makeStage({
        species: 'Sliggoo-Hisui',
        ability: 'Shell Armor',
        teraType: 'Flying',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Shelter', 'Body Press', 'Dragon Pulse', 'Ice Beam'],
        doublesMoves: ['Shelter', 'Body Press', 'Muddy Water', 'Protect'],
      }),
      makeStage({
        species: 'Goodra-Hisui',
        ability: 'Shell Armor',
        teraType: 'Flying',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Leftovers',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Shelter', 'Body Press', 'Heavy Slam', 'Dragon Tail'],
        doublesMoves: ['Heavy Slam', 'Body Press', 'Shelter', 'Protect'],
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
        teraType: 'Dark',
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
        teraType: 'Dark',
        nature: 'Careful',
        evs: '252 HP / 4 Def / 252 SpD',
        singlesItem: 'Heavy-Duty Boots',
        doublesItem: 'Black Sludge',
        singlesMoves: ['Earthquake', 'Poison Jab', 'Recover', 'Spikes'],
        doublesMoves: ['High Horsepower', 'Gunk Shot', 'Recover', 'Protect'],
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
        teraType: 'Fairy',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Eviolite',
        doublesItem: 'Eviolite',
        singlesMoves: ['Surf', 'Psychic', 'Slack Off', 'Thunder Wave'],
        doublesMoves: ['Surf', 'Yawn', 'Trick Room', 'Protect'],
      }),
      makeStage({
        species: 'Slowbro',
        ability: 'Regenerator',
        doublesAbility: 'Oblivious',
        teraType: 'Fairy',
        nature: 'Bold',
        evs: '252 HP / 252 Def / 4 SpD',
        singlesItem: 'Rocky Helmet',
        doublesItem: 'Sitrus Berry',
        singlesMoves: ['Scald', 'Psychic Noise', 'Slack Off', 'Thunder Wave'],
        doublesMoves: ['Scald', 'Psychic', 'Trick Room', 'Protect'],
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
        doublesMoves: ['Body Slam', 'High Horsepower', 'Curse', 'Protect'],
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
        doublesMoves: ['Follow Me', 'Helping Hand', 'Icy Wind', 'Protect'],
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
        doublesMoves: ['Follow Me', 'Super Fang', 'Helping Hand', 'Protect'],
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
        singlesMoves: ['Leaf Blade', 'Play Rough', 'Rapid Spin', 'Synthesis'],
        doublesMoves: ['Leaf Blade', 'Helping Hand', 'Play Rough', 'Protect'],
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
];

const LINE_BY_ID = new Map(ROGUELIKE_EVOLUTION_LINES.map((l) => [l.lineId, l]));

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
];

export function getEvolutionLine(lineId) {
  return LINE_BY_ID.get(lineId) || null;
}

export function getStageForMember(lineId, stageIndex) {
  const line = getEvolutionLine(lineId);
  if (!line) return null;
  const clamped = Math.max(0, Math.min(line.stages.length - 1, Number(stageIndex) || 0));
  return line.stages[clamped];
}

export function getRecruitStageForFloor(line, floorNumber) {
  if (!line) return 0;
  const maxIdx = line.stages.length - 1;
  if (floorNumber <= 4) return 0;
  if (floorNumber <= 9) return Math.min(maxIdx, maxIdx === 2 ? 1 : 0);
  return maxIdx;
}

export function getNextEvolutionInfo(lineId, stageIndex, battlesWon) {
  const line = getEvolutionLine(lineId);
  if (!line) return null;
  const maxIdx = line.stages.length - 1;
  if (stageIndex >= maxIdx) return null;

  const targetStage = stageIndex + 1;
  const nextSpecies = line.stages[targetStage].species;
  // 3 estágios: 0->1 após 2 vitórias; 1->2 após 4 vitórias. 2 estágios: 0->1 após 3 vitórias.
  const requiredBattles = maxIdx === 2 ? (stageIndex === 0 ? 2 : 4) : 3;
  return {
    nextSpecies,
    battlesRemaining: Math.max(0, requiredBattles - (Number(battlesWon) || 0)),
    requiredBattles,
  };
}

export function buildMemberPreview(member, format = 'singles') {
  const line = getEvolutionLine(member.lineId);
  if (!line) return null;
  const stageIdx = Math.max(0, Math.min(line.stages.length - 1, Number(member.stageIndex) || 0));
  const stage = line.stages[stageIdx];
  const build = format === 'doubles' ? stage.doubles : stage.singles;
  const sp = Dex.species.get(stage.species);
  const nextEvo = getNextEvolutionInfo(member.lineId, stageIdx, member.battlesWon || 0);

  return {
    lineId: line.lineId,
    role: line.role,
    stageIndex: stageIdx,
    maxStageIndex: line.stages.length - 1,
    isFinalStage: stageIdx >= line.stages.length - 1,
    battlesWon: member.battlesWon || 0,
    nextEvolutionSpecies: nextEvo?.nextSpecies || null,
    battlesUntilEvolution: nextEvo?.battlesRemaining ?? null,
    species: sp && sp.exists ? sp.name : stage.species,
    speciesId: sp && sp.exists ? sp.id : stage.species.toLowerCase().replace(/[^a-z0-9]/g, ''),
    dexNum: sp && sp.exists ? sp.num : 0,
    types: sp && sp.exists && sp.types ? sp.types : ['Normal'],
    item: build.item,
    ability: build.ability,
    teraType: build.teraType,
    moves: build.moves,
  };
}

/**
 * Converte a equipe atual da run roguelike em PokéPaste válido para Showdown,
 * garantindo Item Clause (itens únicos) em Doubles.
 */
export function buildRoguelikePartyPokePaste(party, format = 'singles') {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const usedItems = new Set();

  const blocks = party
    .map((member) => {
      const stage = getStageForMember(member.lineId, member.stageIndex);
      if (!stage) return null;
      const build = normalizedFormat === 'doubles' ? stage.doubles : stage.singles;

      let chosenItem = build.item;
      if (usedItems.has(chosenItem)) {
        // Eviolite só faz sentido se não estiver no estágio final
        const line = getEvolutionLine(member.lineId);
        const isFinal = line ? member.stageIndex >= line.stages.length - 1 : true;
        const fallback = SAFE_UNIQUE_ITEMS.find(
          (item) => !usedItems.has(item) && (item !== 'Eviolite' || !isFinal)
        );
        if (fallback) chosenItem = fallback;
      }
      usedItems.add(chosenItem);

      const lines = [
        `${stage.species} @ ${chosenItem}`,
        `Ability: ${build.ability}`,
      ];
      if (normalizedFormat === 'doubles') {
        lines.push('Level: 50');
      }
      lines.push(`Tera Type: ${build.teraType}`);
      lines.push(`EVs: ${build.evs}`);
      lines.push(`${build.nature} Nature`);
      for (const mv of build.moves) {
        lines.push(`- ${mv}`);
      }
      return lines.join('\n');
    })
    .filter(Boolean);

  return blocks.join('\n\n');
}

/**
 * Random Seletivo: sorteia 3 opções distintas de Pokémon garantindo:
 * - Nenhuma linha evolutiva repetida com a equipe atual
 * - Papéis variados (prioriza papéis que faltam na equipe)
 * - Tipos primários distintos entre as 3 escolhas
 */
export function rollSelectiveRandomChoices({
  party = [],
  floorNumber = 1,
  format = 'singles',
  seedKey = '',
  count = 3,
}) {
  const rng = createSeededRng(hashSeed(`${seedKey}:${floorNumber}:${party.length}`));
  const ownedLines = new Set(party.map((m) => m.lineId));
  const available = ROGUELIKE_EVOLUTION_LINES.filter((line) => !ownedLines.has(line.lineId));

  // Conta papéis já presentes na equipe para oferecer opções complementares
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
  const chosenPrimaryTypes = new Set();

  for (let i = 0; i < count; i++) {
    const preferredRole = sortedRoles[i % sortedRoles.length];
    const remaining = available.filter((l) => !chosenLines.some((c) => c.lineId === l.lineId));
    if (remaining.length === 0) break;

    let best = null;
    let bestScore = -Infinity;
    for (const line of remaining) {
      const stageIdx = getRecruitStageForFloor(line, floorNumber);
      const sp = Dex.species.get(line.stages[stageIdx].species);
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
      const stageIdx = getRecruitStageForFloor(best, floorNumber);
      const sp = Dex.species.get(best.stages[stageIdx].species);
      if (sp?.types?.[0]) chosenPrimaryTypes.add(sp.types[0]);
    }
  }

  return chosenLines.map((line, idx) => {
    const stageIndex = getRecruitStageForFloor(line, floorNumber);
    const preview = buildMemberPreview(
      { lineId: line.lineId, stageIndex, battlesWon: 0 },
      format
    );
    return {
      choiceId: `${line.lineId}-s${stageIndex}-${idx}`,
      lineId: line.lineId,
      stageIndex,
      preview,
    };
  });
}

/**
 * Aplica XP de vitória à equipe atual e evolui Pokémon que atingiram o marco.
 */
export function advancePartyEvolutions({ party = [], clearedFloor = 1 }) {
  const evolutions = [];
  const nextParty = party.map((member) => {
    const line = getEvolutionLine(member.lineId);
    if (!line) return member;

    const prevStage = Math.max(0, Math.min(line.stages.length - 1, member.stageIndex || 0));
    const maxStage = line.stages.length - 1;
    const nextBattles = (member.battlesWon || 0) + 1;
    let nextStage = prevStage;

    if (prevStage < maxStage) {
      if (maxStage === 2) {
        // Linha de 3 estágios: evolui no estágio 0->1 após 2 vitórias (ou andar 4+), 1->2 após 4 vitórias (ou andar 8+)
        if (prevStage === 0 && (nextBattles >= 2 || clearedFloor >= 4)) {
          nextStage = 1;
        } else if (prevStage === 1 && (nextBattles >= 4 || clearedFloor >= 8)) {
          nextStage = 2;
        }
      } else {
        // Linha de 2 estágios: evolui após 3 vitórias (ou andar 6+)
        if (nextBattles >= 3 || clearedFloor >= 6) {
          nextStage = 1;
        }
      }
    }

    if (nextStage > prevStage) {
      evolutions.push({
        lineId: member.lineId,
        fromSpecies: line.stages[prevStage].species,
        toSpecies: line.stages[nextStage].species,
      });
    }

    return {
      ...member,
      stageIndex: nextStage,
      battlesWon: nextBattles,
    };
  });

  return { nextParty, evolutions };
}

/**
 * Gera a equipe do chefe do andar escalada ao estágio da Torre Roguelike semanal:
 * - Andar 1: 4 Pokémon Base (4v4 contra os 4 iniciais escolhidos)
 * - Andar 2: 5 Pokémon Base (5v5 após o 1º recrutamento)
 * - Andar 3: 6 Pokémon (2 Interm. + 4 Base · 6v6)
 * - Andar 4: 6 Pokémon (3 Interm. + 3 Base)
 * - Andar 5 (Marco): 6 Pokémon (Intermediários)
 * - Andares 6-9: 6 Pokémon (Intermediários -> Finais)
 * - Andares 10-15: 6 Pokémon Finais
 */
export function buildRoguelikeBossForFloor({
  floorNumber = 1,
  format = 'singles',
  seedKey = '',
  excludeLineIds = [],
}) {
  // Seed global por semana + andar (independente de usuário e formato),
  // mantendo os mesmos Pokémon da IA para todos os jogadores naquela semana
  const rng = createSeededRng(hashSeed(`boss:${seedKey}:f${floorNumber}`));
  const teamSize = Math.min(6, Math.max(4, floorNumber + 3));
  const excluded = new Set(excludeLineIds);
  const roleOrder = ['physical', 'special', 'bulky', 'support', 'physical', 'special'];

  const pickedMembers = [];
  const usedLineIds = new Set();

  for (let i = 0; i < teamSize; i++) {
    const desiredRole = roleOrder[i % roleOrder.length];
    let candidates = ROGUELIKE_EVOLUTION_LINES.filter(
      (l) => !usedLineIds.has(l.lineId) && !excluded.has(l.lineId)
    );
    if (candidates.length === 0) {
      candidates = ROGUELIKE_EVOLUTION_LINES.filter((l) => !usedLineIds.has(l.lineId));
    }
    const roleMatches = candidates.filter((l) => l.role === desiredRole);
    const pool = roleMatches.length > 0 ? roleMatches : candidates;
    const chosen = pool[Math.floor(rng() * pool.length)];
    if (!chosen) break;

    usedLineIds.add(chosen.lineId);

    const maxIdx = chosen.stages.length - 1;
    let stageIndex = 0;
    if (floorNumber <= 2) {
      stageIndex = 0;
    } else if (floorNumber === 3) {
      stageIndex = i < 2 && maxIdx >= 1 ? 1 : 0;
    } else if (floorNumber === 4) {
      stageIndex = i < 3 && maxIdx >= 1 ? 1 : 0;
    } else if (floorNumber === 5) {
      stageIndex = Math.min(maxIdx, 1);
    } else if (floorNumber <= 7) {
      stageIndex = i < 2 ? maxIdx : Math.min(maxIdx, 1);
    } else if (floorNumber <= 9) {
      stageIndex = i < 4 ? maxIdx : Math.min(maxIdx, 1);
    } else {
      stageIndex = maxIdx;
    }

    pickedMembers.push({
      lineId: chosen.lineId,
      stageIndex,
      battlesWon: 0,
    });
  }

  const pokePasteText = buildRoguelikePartyPokePaste(pickedMembers, format);
  const preview = pickedMembers
    .map((m) => buildMemberPreview(m, format))
    .filter(Boolean);

  return {
    teamSize: pickedMembers.length,
    pokePasteText,
    preview,
  };
}
