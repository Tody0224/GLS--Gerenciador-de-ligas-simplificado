import showdownPkg from 'pokemon-showdown';
import {
  getLearnsetMoveIdsForSpecies,
  replaceProtectMovesForSpecies,
} from './roguelikeTowerEngine.js';

const { Dex } = showdownPkg;

// ======================================================
// GERADOR DE EQUIPES ALEATÓRIAS BALANCEADAS (NÃO-META)
// Builds individuais coerentes para Singles 6v6 e Doubles VGC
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

function hashSeedString(text) {
  let h = 2166136261;
  const str = String(text || 'gls-pve');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithRng(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Pool curado com 52 Pokémon variados (fora dos núcleos ultra-meta de VGC/OU)
// Cada entrada possui builds dedicadas e coerentes para Singles e Doubles.
export const BALANCED_POKEMON_POOL = [
  // ---------- PHYSICAL ATTACKERS ----------
  {
    species: 'Lucario',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Justified',
      item: 'Life Orb',
      altItems: ['Focus Sash', 'Expert Belt'],
      teraType: 'Normal',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Swords Dance'],
    },
    doubles: {
      ability: 'Inner Focus',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Clear Amulet'],
      teraType: 'Normal',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Close Combat', 'Extreme Speed', 'Meteor Mash', 'Protect'],
    },
  },
  {
    species: 'Scizor',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Technician',
      item: 'Choice Band',
      altItems: ['Life Orb', 'Heavy-Duty Boots'],
      teraType: 'Steel',
      nature: 'Adamant',
      evs: '248 HP / 252 Atk / 8 SpD',
      moves: ['Bullet Punch', 'U-turn', 'Close Combat', 'Knock Off'],
    },
    doubles: {
      ability: 'Technician',
      item: 'Clear Amulet',
      altItems: ['Life Orb', 'Metal Coat'],
      teraType: 'Fire',
      nature: 'Adamant',
      evs: '252 HP / 252 Atk / 4 SpD',
      moves: ['Bullet Punch', 'Pounce', 'Close Combat', 'Protect'],
    },
  },
  {
    species: 'Weavile',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Pressure',
      item: 'Heavy-Duty Boots',
      altItems: ['Life Orb', 'Focus Sash'],
      teraType: 'Ice',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Triple Axel', 'Knock Off', 'Ice Shard', 'Swords Dance'],
    },
    doubles: {
      ability: 'Pressure',
      item: 'Focus Sash',
      altItems: ['Never-Melt Ice', 'Life Orb'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Fake Out', 'Icicle Crash', 'Knock Off', 'Protect'],
    },
  },
  {
    species: 'Flygon',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Levitate',
      item: 'Choice Scarf',
      altItems: ['Life Orb', 'Loaded Dice'],
      teraType: 'Ground',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Earthquake', 'Outrage', 'U-turn', 'Stone Edge'],
    },
    doubles: {
      ability: 'Levitate',
      item: 'Clear Amulet',
      altItems: ['Soft Sand', 'Life Orb'],
      teraType: 'Steel',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Scorching Sands', 'Dragon Claw', 'Rock Slide', 'Protect'],
    },
  },
  {
    species: 'Krookodile',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Intimidate',
      item: 'Choice Scarf',
      altItems: ['Rocky Helmet', 'Expert Belt'],
      teraType: 'Dark',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Earthquake', 'Knock Off', 'Close Combat', 'Stone Edge'],
    },
    doubles: {
      ability: 'Intimidate',
      item: 'Assault Vest',
      altItems: ['Choice Scarf', 'Soft Sand'],
      teraType: 'Poison',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['High Horsepower', 'Knock Off', 'Rock Slide', 'Close Combat'],
    },
  },
  {
    species: 'Heracross',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Guts',
      item: 'Flame Orb',
      altItems: ['Choice Scarf', 'Life Orb'],
      teraType: 'Normal',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Close Combat', 'Megahorn', 'Facade', 'Knock Off'],
    },
    doubles: {
      ability: 'Guts',
      item: 'Flame Orb',
      altItems: ['Clear Amulet', 'Focus Sash'],
      teraType: 'Water',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Close Combat', 'Megahorn', 'Facade', 'Protect'],
    },
  },
  {
    species: 'Mamoswine',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Thick Fat',
      item: 'Life Orb',
      altItems: ['Focus Sash', 'Never-Melt Ice'],
      teraType: 'Ice',
      nature: 'Adamant',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Icicle Crash', 'Earthquake', 'Ice Shard', 'Knock Off'],
    },
    doubles: {
      ability: 'Oblivious',
      item: 'Focus Sash',
      altItems: ['Never-Melt Ice', 'Clear Amulet'],
      teraType: 'Grass',
      nature: 'Adamant',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Icicle Crash', 'High Horsepower', 'Ice Shard', 'Protect'],
    },
  },
  {
    species: 'Infernape',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Iron Fist',
      item: 'Choice Band',
      altItems: ['Life Orb', 'Expert Belt'],
      teraType: 'Fire',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Flare Blitz', 'Close Combat', 'U-turn', 'Mach Punch'],
    },
    doubles: {
      ability: 'Blaze',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Charcoal'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Fake Out', 'Flare Blitz', 'Close Combat', 'Protect'],
    },
  },
  {
    species: 'Staraptor',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Reckless',
      item: 'Choice Scarf',
      altItems: ['Choice Band', 'Heavy-Duty Boots'],
      teraType: 'Flying',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Brave Bird', 'Double-Edge', 'Close Combat', 'U-turn'],
    },
    doubles: {
      ability: 'Intimidate',
      item: 'Choice Scarf',
      altItems: ['Sharp Beak', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Brave Bird', 'Close Combat', 'U-turn', 'Final Gambit'],
    },
  },
  {
    species: 'Azumarill',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Huge Power',
      item: 'Choice Band',
      altItems: ['Sitrus Berry', 'Assault Vest'],
      teraType: 'Water',
      nature: 'Adamant',
      evs: '252 HP / 252 Atk / 4 SpD',
      moves: ['Liquidation', 'Play Rough', 'Aqua Jet', 'Knock Off'],
    },
    doubles: {
      ability: 'Huge Power',
      item: 'Sitrus Berry',
      altItems: ['Mystic Water', 'Clear Amulet'],
      teraType: 'Grass',
      nature: 'Adamant',
      evs: '252 HP / 252 Atk / 4 SpD',
      moves: ['Liquidation', 'Play Rough', 'Aqua Jet', 'Protect'],
    },
  },
  {
    species: 'Breloom',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Technician',
      item: 'Focus Sash',
      altItems: ['Loaded Dice', 'Life Orb'],
      teraType: 'Fighting',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Spore', 'Bullet Seed', 'Mach Punch', 'Rock Tomb'],
    },
    doubles: {
      ability: 'Technician',
      item: 'Focus Sash',
      altItems: ['Loaded Dice', 'Clear Amulet'],
      teraType: 'Ghost',
      nature: 'Adamant',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Spore', 'Bullet Seed', 'Mach Punch', 'Protect'],
    },
  },
  {
    species: 'Haxorus',
    role: 'physical',
    power: 3,
    singles: {
      ability: 'Mold Breaker',
      item: 'Loaded Dice',
      altItems: ['Life Orb', 'Lum Berry'],
      teraType: 'Steel',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Dragon Dance', 'Scale Shot', 'Earthquake', 'Iron Head'],
    },
    doubles: {
      ability: 'Mold Breaker',
      item: 'Clear Amulet',
      altItems: ['Life Orb', 'Lum Berry'],
      teraType: 'Steel',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Dragon Claw', 'Stomping Tantrum', 'Iron Head', 'Protect'],
    },
  },
  {
    species: 'Ceruledge',
    role: 'physical',
    power: 3,
    singles: {
      ability: 'Flash Fire',
      item: 'Heavy-Duty Boots',
      altItems: ['Focus Sash', 'Life Orb'],
      teraType: 'Grass',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Bitter Blade', 'Poltergeist', 'Shadow Sneak', 'Swords Dance'],
    },
    doubles: {
      ability: 'Flash Fire',
      item: 'Clear Amulet',
      altItems: ['Charcoal', 'Sitrus Berry'],
      teraType: 'Grass',
      nature: 'Adamant',
      evs: '196 HP / 252 Atk / 60 Spe',
      moves: ['Bitter Blade', 'Shadow Sneak', 'Bulk Up', 'Protect'],
    },
  },
  {
    species: 'Gallade',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Sharpness',
      item: 'Choice Scarf',
      altItems: ['Life Orb', 'Scope Lens'],
      teraType: 'Fighting',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Sacred Sword', 'Psycho Cut', 'Leaf Blade', 'Night Slash'],
    },
    doubles: {
      ability: 'Sharpness',
      item: 'Clear Amulet',
      altItems: ['Scope Lens', 'Focus Sash'],
      teraType: 'Grass',
      nature: 'Adamant',
      evs: '156 HP / 252 Atk / 100 Spe',
      moves: ['Sacred Sword', 'Psycho Cut', 'Wide Guard', 'Protect'],
    },
  },
  {
    species: 'Mimikyu',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Disguise',
      item: 'Life Orb',
      altItems: ['Red Card', 'Spell Tag'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Swords Dance', 'Play Rough', 'Shadow Claw', 'Shadow Sneak'],
    },
    doubles: {
      ability: 'Disguise',
      item: 'Life Orb',
      altItems: ['Mental Herb', 'Spell Tag'],
      teraType: 'Ghost',
      nature: 'Adamant',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Play Rough', 'Shadow Sneak', 'Will-O-Wisp', 'Protect'],
    },
  },
  {
    species: 'Kleavor',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Sharpness',
      item: 'Choice Scarf',
      altItems: ['Focus Sash', 'Heavy-Duty Boots'],
      teraType: 'Bug',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Stone Axe', 'X-Scissor', 'Close Combat', 'U-turn'],
    },
    doubles: {
      ability: 'Sharpness',
      item: 'Focus Sash',
      altItems: ['Clear Amulet', 'Hard Stone'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Stone Axe', 'X-Scissor', 'Close Combat', 'Protect'],
    },
  },
  {
    species: 'Mienshao',
    role: 'physical',
    power: 2,
    singles: {
      ability: 'Regenerator',
      item: 'Choice Scarf',
      altItems: ['Life Orb', 'Expert Belt'],
      teraType: 'Fighting',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Close Combat', 'U-turn', 'Knock Off', 'Triple Axel'],
    },
    doubles: {
      ability: 'Inner Focus',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Clear Amulet'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Fake Out', 'Close Combat', 'Wide Guard', 'Protect'],
    },
  },
  {
    species: 'Electivire',
    role: 'physical',
    power: 1,
    singles: {
      ability: 'Motor Drive',
      item: 'Expert Belt',
      altItems: ['Life Orb', 'Heavy-Duty Boots'],
      teraType: 'Ice',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Supercell Slam', 'Ice Punch', 'Earthquake', 'Volt Switch'],
    },
    doubles: {
      ability: 'Vital Spirit',
      item: 'Safety Goggles',
      altItems: ['Expert Belt', 'Magnet'],
      teraType: 'Grass',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Wild Charge', 'Ice Punch', 'Follow Me', 'Protect'],
    },
  },
  {
    species: 'Arcanine-Hisui',
    role: 'physical',
    power: 3,
    singles: {
      ability: 'Rock Head',
      item: 'Choice Band',
      altItems: ['Heavy-Duty Boots', 'Life Orb'],
      teraType: 'Fire',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Flare Blitz', 'Head Smash', 'Extreme Speed', 'Close Combat'],
    },
    doubles: {
      ability: 'Intimidate',
      item: 'Choice Band',
      altItems: ['Clear Amulet', 'Sitrus Berry'],
      teraType: 'Grass',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Flare Blitz', 'Rock Slide', 'Extreme Speed', 'Psychic Fangs'],
    },
  },
  {
    species: 'Samurott-Hisui',
    role: 'physical',
    power: 3,
    singles: {
      ability: 'Sharpness',
      item: 'Focus Sash',
      altItems: ['Choice Scarf', 'Heavy-Duty Boots'],
      teraType: 'Water',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Ceaseless Edge', 'Razor Shell', 'Aqua Jet', 'Sacred Sword'],
    },
    doubles: {
      ability: 'Sharpness',
      item: 'Focus Sash',
      altItems: ['Mystic Water', 'Assault Vest'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Ceaseless Edge', 'Razor Shell', 'Sacred Sword', 'Protect'],
    },
  },

  // ---------- SPECIAL ATTACKERS ----------
  {
    species: 'Gardevoir',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Trace',
      item: 'Choice Scarf',
      altItems: ['Choice Specs', 'Life Orb'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Moonblast', 'Psychic', 'Mystical Fire', 'Trick'],
    },
    doubles: {
      ability: 'Telepathy',
      item: 'Choice Specs',
      altItems: ['Pixie Plate', 'Focus Sash'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Dazzling Gleam', 'Moonblast', 'Psychic', 'Mystical Fire'],
    },
  },
  {
    species: 'Chandelure',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Flash Fire',
      item: 'Choice Specs',
      altItems: ['Heavy-Duty Boots', 'Choice Scarf'],
      teraType: 'Fire',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Fire Blast', 'Shadow Ball', 'Energy Ball', 'Trick'],
    },
    doubles: {
      ability: 'Flash Fire',
      item: 'Focus Sash',
      altItems: ['Charcoal', 'Life Orb'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Heat Wave', 'Shadow Ball', 'Trick Room', 'Protect'],
    },
  },
  {
    species: 'Hydreigon',
    role: 'special',
    power: 3,
    singles: {
      ability: 'Levitate',
      item: 'Life Orb',
      altItems: ['Choice Specs', 'Leftovers'],
      teraType: 'Steel',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Draco Meteor', 'Dark Pulse', 'Flash Cannon', 'Nasty Plot'],
    },
    doubles: {
      ability: 'Levitate',
      item: 'Life Orb',
      altItems: ['Safety Goggles', 'Choice Specs'],
      teraType: 'Steel',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Draco Meteor', 'Dark Pulse', 'Heat Wave', 'Protect'],
    },
  },
  {
    species: 'Magnezone',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Analytic',
      item: 'Choice Specs',
      altItems: ['Assault Vest', 'Leftovers'],
      teraType: 'Water',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Body Press'],
    },
    doubles: {
      ability: 'Sturdy',
      item: 'Assault Vest',
      altItems: ['Magnet', 'Air Balloon'],
      teraType: 'Flying',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Electroweb'],
    },
  },
  {
    species: 'Espeon',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Magic Bounce',
      item: 'Choice Specs',
      altItems: ['Life Orb', 'Twisted Spoon'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Psychic', 'Dazzling Gleam', 'Shadow Ball', 'Trick'],
    },
    doubles: {
      ability: 'Magic Bounce',
      item: 'Focus Sash',
      altItems: ['Twisted Spoon', 'Life Orb'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Psychic', 'Dazzling Gleam', 'Helping Hand', 'Protect'],
    },
  },
  {
    species: 'Jolteon',
    role: 'special',
    power: 1,
    singles: {
      ability: 'Volt Absorb',
      item: 'Heavy-Duty Boots',
      altItems: ['Choice Specs', 'Life Orb'],
      teraType: 'Ice',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Thunderbolt', 'Volt Switch', 'Shadow Ball', 'Alluring Voice'],
    },
    doubles: {
      ability: 'Volt Absorb',
      item: 'Focus Sash',
      altItems: ['Magnet', 'Life Orb'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Thunderbolt', 'Electroweb', 'Alluring Voice', 'Protect'],
    },
  },
  {
    species: 'Primarina',
    role: 'special',
    power: 3,
    singles: {
      ability: 'Liquid Voice',
      item: 'Leftovers',
      altItems: ['Choice Specs', 'Assault Vest'],
      teraType: 'Steel',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Hyper Voice', 'Moonblast', 'Psychic Noise', 'Calm Mind'],
    },
    doubles: {
      ability: 'Liquid Voice',
      item: 'Throat Spray',
      altItems: ['Mystic Water', 'Sitrus Berry'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Hyper Voice', 'Moonblast', 'Haze', 'Protect'],
    },
  },
  {
    species: 'Noivern',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Infiltrator',
      item: 'Heavy-Duty Boots',
      altItems: ['Choice Specs', 'Life Orb'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Draco Meteor', 'Hurricane', 'Flamethrower', 'Roost'],
    },
    doubles: {
      ability: 'Frisk',
      item: 'Focus Sash',
      altItems: ['Covert Cloak', 'Dragon Fang'],
      teraType: 'Steel',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Draco Meteor', 'Tailwind', 'Super Fang', 'Protect'],
    },
  },
  {
    species: 'Toxtricity',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Punk Rock',
      item: 'Choice Specs',
      altItems: ['Throat Spray', 'Life Orb'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Overdrive', 'Boomburst', 'Sludge Wave', 'Volt Switch'],
    },
    doubles: {
      ability: 'Punk Rock',
      item: 'Throat Spray',
      altItems: ['Focus Sash', 'Magnet'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Overdrive', 'Sludge Bomb', 'Snarl', 'Protect'],
    },
  },
  {
    species: 'Armarouge',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Flash Fire',
      item: 'Heavy-Duty Boots',
      altItems: ['Weakness Policy', 'Life Orb'],
      teraType: 'Grass',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Armor Cannon', 'Psyshock', 'Energy Ball', 'Calm Mind'],
    },
    doubles: {
      ability: 'Flash Fire',
      item: 'Safety Goggles',
      altItems: ['Charcoal', 'Life Orb'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Armor Cannon', 'Heat Wave', 'Psychic', 'Wide Guard'],
    },
  },
  {
    species: 'Typhlosion-Hisui',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Frisk',
      item: 'Choice Scarf',
      altItems: ['Heavy-Duty Boots', 'Choice Specs'],
      teraType: 'Fire',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Eruption', 'Shadow Ball', 'Flamethrower', 'Focus Blast'],
    },
    doubles: {
      ability: 'Frisk',
      item: 'Choice Scarf',
      altItems: ['Charcoal', 'Focus Sash'],
      teraType: 'Fire',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Eruption', 'Heat Wave', 'Shadow Ball', 'Overheat'],
    },
  },
  {
    species: 'Kilowattrel',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Volt Absorb',
      item: 'Heavy-Duty Boots',
      altItems: ['Choice Specs', 'Life Orb'],
      teraType: 'Electric',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Thunderbolt', 'Hurricane', 'Volt Switch', 'Roost'],
    },
    doubles: {
      ability: 'Competitive',
      item: 'Focus Sash',
      altItems: ['Magnet', 'Covert Cloak'],
      teraType: 'Ghost',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Thunderbolt', 'Air Slash', 'Tailwind', 'Protect'],
    },
  },
  {
    species: 'Zoroark-Hisui',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Illusion',
      item: 'Choice Specs',
      altItems: ['Life Orb', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Shadow Ball', 'Hyper Voice', 'Flamethrower', 'U-turn'],
    },
    doubles: {
      ability: 'Illusion',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Spell Tag'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Hyper Voice', 'Shadow Ball', 'Icy Wind', 'Protect'],
    },
  },
  {
    species: 'Gengar',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Cursed Body',
      item: 'Choice Scarf',
      altItems: ['Life Orb', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Shadow Ball', 'Sludge Wave', 'Focus Blast', 'Trick'],
    },
    doubles: {
      ability: 'Cursed Body',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Spell Tag'],
      teraType: 'Dark',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Shadow Ball', 'Sludge Bomb', 'Icy Wind', 'Protect'],
    },
  },
  {
    species: 'Porygon-Z',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Adaptability',
      item: 'Choice Scarf',
      altItems: ['Choice Specs', 'Life Orb'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Tri Attack', 'Ice Beam', 'Shadow Ball', 'Trick'],
    },
    doubles: {
      ability: 'Adaptability',
      item: 'Silk Scarf',
      altItems: ['Life Orb', 'Focus Sash'],
      teraType: 'Normal',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Hyper Beam', 'Tri Attack', 'Ice Beam', 'Protect'],
    },
  },
  {
    species: 'Inteleon',
    role: 'special',
    power: 2,
    singles: {
      ability: 'Torrent',
      item: 'Choice Specs',
      altItems: ['Heavy-Duty Boots', 'Life Orb'],
      teraType: 'Water',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Hydro Pump', 'Ice Beam', 'Dark Pulse', 'U-turn'],
    },
    doubles: {
      ability: 'Sniper',
      item: 'Scope Lens',
      altItems: ['Mystic Water', 'Focus Sash'],
      teraType: 'Water',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Snipe Shot', 'Ice Beam', 'Icy Wind', 'Protect'],
    },
  },

  // ---------- BULKY TANKS & WALLS ----------
  {
    species: 'Milotic',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Marvel Scale',
      item: 'Leftovers',
      altItems: ['Heavy-Duty Boots', 'Rocky Helmet'],
      teraType: 'Dragon',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Scald', 'Ice Beam', 'Recover', 'Haze'],
    },
    doubles: {
      ability: 'Competitive',
      item: 'Sitrus Berry',
      altItems: ['Leftovers', 'Safety Goggles'],
      teraType: 'Grass',
      nature: 'Bold',
      evs: '252 HP / 172 Def / 84 SpA',
      moves: ['Scald', 'Icy Wind', 'Recover', 'Protect'],
    },
  },
  {
    species: 'Hippowdon',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Sand Stream',
      item: 'Rocky Helmet',
      altItems: ['Leftovers', 'Heavy-Duty Boots'],
      teraType: 'Water',
      nature: 'Impish',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Stealth Rock', 'Earthquake', 'Slack Off', 'Whirlwind'],
    },
    doubles: {
      ability: 'Sand Stream',
      item: 'Sitrus Berry',
      altItems: ['Rocky Helmet', 'Safety Goggles'],
      teraType: 'Water',
      nature: 'Impish',
      evs: '252 HP / 156 Def / 100 SpD',
      moves: ['High Horsepower', 'Yawn', 'Slack Off', 'Protect'],
    },
  },
  {
    species: 'Gastrodon',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Storm Drain',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Fairy',
      nature: 'Calm',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Earth Power', 'Surf', 'Recover', 'Spikes'],
    },
    doubles: {
      ability: 'Storm Drain',
      item: 'Sitrus Berry',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Fire',
      nature: 'Modest',
      evs: '252 HP / 124 Def / 132 SpA',
      moves: ['Earth Power', 'Muddy Water', 'Yawn', 'Protect'],
    },
  },
  {
    species: 'Bronzong',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Levitate',
      item: 'Leftovers',
      altItems: ['Rocky Helmet', 'Mental Herb'],
      teraType: 'Water',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Stealth Rock', 'Iron Defense', 'Body Press', 'Psychic Noise'],
    },
    doubles: {
      ability: 'Levitate',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Mental Herb'],
      teraType: 'Fire',
      nature: 'Relaxed',
      evs: '252 HP / 156 Def / 100 SpD',
      moves: ['Gyro Ball', 'Body Press', 'Trick Room', 'Protect'],
    },
  },
  {
    species: 'Empoleon',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Competitive',
      item: 'Leftovers',
      altItems: ['Heavy-Duty Boots', 'Rocky Helmet'],
      teraType: 'Fairy',
      nature: 'Calm',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Surf', 'Flash Cannon', 'Roost', 'Stealth Rock'],
    },
    doubles: {
      ability: 'Competitive',
      item: 'Sitrus Berry',
      altItems: ['Leftovers', 'Assault Vest'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '252 HP / 180 SpA / 76 SpD',
      moves: ['Hydro Pump', 'Flash Cannon', 'Icy Wind', 'Protect'],
    },
  },
  {
    species: 'Umbreon',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Synchronize',
      item: 'Leftovers',
      altItems: ['Rocky Helmet', 'Heavy-Duty Boots'],
      teraType: 'Poison',
      nature: 'Calm',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Foul Play', 'Wish', 'Protect', 'Toxic'],
    },
    doubles: {
      ability: 'Inner Focus',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Leftovers'],
      teraType: 'Poison',
      nature: 'Calm',
      evs: '252 HP / 100 Def / 156 SpD',
      moves: ['Foul Play', 'Snarl', 'Yawn', 'Moonlight'],
    },
  },
  {
    species: 'Snorlax',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Thick Fat',
      item: 'Leftovers',
      altItems: ['Chesto Berry', 'Sitrus Berry'],
      teraType: 'Ghost',
      nature: 'Careful',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Curse', 'Body Slam', 'Earthquake', 'Rest'],
    },
    doubles: {
      ability: 'Thick Fat',
      item: 'Sitrus Berry',
      altItems: ['Leftovers', 'Clear Amulet'],
      teraType: 'Fairy',
      nature: 'Brave',
      evs: '244 HP / 180 Atk / 84 Def',
      moves: ['Body Slam', 'High Horsepower', 'Curse', 'Protect'],
    },
  },
  {
    species: 'Lapras',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Water Absorb',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Assault Vest'],
      teraType: 'Electric',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Freeze-Dry', 'Hydro Pump', 'Thunderbolt', 'Ice Shard'],
    },
    doubles: {
      ability: 'Shell Armor',
      item: 'Leftovers',
      altItems: ['Sitrus Berry', 'Assault Vest'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '244 HP / 180 SpA / 84 SpD',
      moves: ['Freeze-Dry', 'Hydro Pump', 'Icy Wind', 'Protect'],
    },
  },
  {
    species: 'Porygon2',
    role: 'bulky',
    power: 3,
    singles: {
      ability: 'Download',
      item: 'Eviolite',
      altItems: ['Eviolite'],
      teraType: 'Ghost',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Ice Beam', 'Discharge', 'Recover', 'Tri Attack'],
    },
    doubles: {
      ability: 'Download',
      item: 'Eviolite',
      altItems: ['Eviolite'],
      teraType: 'Flying',
      nature: 'Quiet',
      evs: '252 HP / 124 Def / 132 SpA',
      moves: ['Tri Attack', 'Ice Beam', 'Trick Room', 'Recover'],
    },
  },
  {
    species: 'Goodra-Hisui',
    role: 'bulky',
    power: 3,
    singles: {
      ability: 'Shell Armor',
      item: 'Leftovers',
      altItems: ['Assault Vest', 'Rocky Helmet'],
      teraType: 'Flying',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Shelter', 'Body Press', 'Heavy Slam', 'Dragon Tail'],
    },
    doubles: {
      ability: 'Shell Armor',
      item: 'Leftovers',
      altItems: ['Sitrus Berry', 'Assault Vest'],
      teraType: 'Flying',
      nature: 'Calm',
      evs: '252 HP / 156 Def / 100 SpD',
      moves: ['Heavy Slam', 'Body Press', 'Shelter', 'Protect'],
    },
  },
  {
    species: 'Bellibolt',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Electromorphosis',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Water',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Volt Switch', 'Muddy Water', 'Slack Off', 'Toxic'],
    },
    doubles: {
      ability: 'Electromorphosis',
      item: 'Sitrus Berry',
      altItems: ['Magnet', 'Rocky Helmet'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '252 HP / 132 Def / 124 SpA',
      moves: ['Parabolic Charge', 'Muddy Water', 'Slack Off', 'Protect'],
    },
  },
  {
    species: 'Clodsire',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Water Absorb',
      item: 'Heavy-Duty Boots',
      altItems: ['Black Sludge', 'Leftovers'],
      teraType: 'Dark',
      nature: 'Careful',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Earthquake', 'Poison Jab', 'Recover', 'Spikes'],
    },
    doubles: {
      ability: 'Water Absorb',
      item: 'Black Sludge',
      altItems: ['Sitrus Berry', 'Safety Goggles'],
      teraType: 'Poison',
      nature: 'Careful',
      evs: '252 HP / 124 Def / 132 SpD',
      moves: ['High Horsepower', 'Gunk Shot', 'Recover', 'Protect'],
    },
  },
  {
    species: 'Slowbro',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Regenerator',
      item: 'Rocky Helmet',
      altItems: ['Heavy-Duty Boots', 'Leftovers'],
      teraType: 'Fairy',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Scald', 'Psychic Noise', 'Slack Off', 'Thunder Wave'],
    },
    doubles: {
      ability: 'Oblivious',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Rocky Helmet'],
      teraType: 'Grass',
      nature: 'Bold',
      evs: '252 HP / 180 Def / 76 SpD',
      moves: ['Scald', 'Psychic', 'Trick Room', 'Protect'],
    },
  },
  {
    species: 'Mandibuzz',
    role: 'bulky',
    power: 2,
    singles: {
      ability: 'Overcoat',
      item: 'Heavy-Duty Boots',
      altItems: ['Rocky Helmet', 'Leftovers'],
      teraType: 'Steel',
      nature: 'Impish',
      evs: '248 HP / 244 Def / 16 Spe',
      moves: ['Foul Play', 'U-turn', 'Defog', 'Roost'],
    },
    doubles: {
      ability: 'Overcoat',
      item: 'Rocky Helmet',
      altItems: ['Sitrus Berry', 'Covert Cloak'],
      teraType: 'Steel',
      nature: 'Impish',
      evs: '252 HP / 180 Def / 76 SpD',
      moves: ['Foul Play', 'Tailwind', 'Snarl', 'Roost'],
    },
  },

  // ---------- SUPPORT, PIVOTS & SPEED CONTROL ----------
  {
    species: 'Tinkaton',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Mold Breaker',
      item: 'Air Balloon',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Water',
      nature: 'Jolly',
      evs: '252 HP / 4 Atk / 252 Spe',
      moves: ['Gigaton Hammer', 'Knock Off', 'Stealth Rock', 'Thunder Wave'],
    },
    doubles: {
      ability: 'Mold Breaker',
      item: 'Sitrus Berry',
      altItems: ['Assault Vest', 'Covert Cloak'],
      teraType: 'Water',
      nature: 'Adamant',
      evs: '252 HP / 156 Atk / 100 Spe',
      moves: ['Fake Out', 'Gigaton Hammer', 'Feint', 'Protect'],
    },
  },
  {
    species: 'Talonflame',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Flame Body',
      item: 'Heavy-Duty Boots',
      altItems: ['Rocky Helmet', 'Sharp Beak'],
      teraType: 'Ground',
      nature: 'Jolly',
      evs: '248 HP / 8 Atk / 252 Spe',
      moves: ['Brave Bird', 'Will-O-Wisp', 'U-turn', 'Roost'],
    },
    doubles: {
      ability: 'Gale Wings',
      item: 'Covert Cloak',
      altItems: ['Sharp Beak', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '4 HP / 252 Atk / 252 Spe',
      moves: ['Brave Bird', 'Tailwind', 'Will-O-Wisp', 'Protect'],
    },
  },
  {
    species: 'Grimmsnarl',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Prankster',
      item: 'Light Clay',
      altItems: ['Leftovers', 'Sitrus Berry'],
      teraType: 'Ghost',
      nature: 'Careful',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Reflect', 'Light Screen', 'Spirit Break', 'Parting Shot'],
    },
    doubles: {
      ability: 'Prankster',
      item: 'Light Clay',
      altItems: ['Sitrus Berry', 'Covert Cloak'],
      teraType: 'Ghost',
      nature: 'Careful',
      evs: '252 HP / 116 Def / 140 SpD',
      moves: ['Reflect', 'Light Screen', 'Spirit Break', 'Thunder Wave'],
    },
  },
  {
    species: 'Raichu',
    role: 'support',
    power: 1,
    singles: {
      ability: 'Lightning Rod',
      item: 'Heavy-Duty Boots',
      altItems: ['Life Orb', 'Focus Sash'],
      teraType: 'Ice',
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Thunderbolt', 'Surf', 'Volt Switch', 'Nasty Plot'],
    },
    doubles: {
      ability: 'Lightning Rod',
      item: 'Focus Sash',
      altItems: ['Air Balloon', 'Magnet'],
      teraType: 'Flying',
      nature: 'Timid',
      evs: '4 HP / 252 SpA / 252 Spe',
      moves: ['Fake Out', 'Nuzzle', 'Volt Switch', 'Protect'],
    },
  },
  {
    species: 'Hitmontop',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Intimidate',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Ghost',
      nature: 'Impish',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Rapid Spin', 'Close Combat', 'Triple Axel', 'Mach Punch'],
    },
    doubles: {
      ability: 'Intimidate',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Clear Amulet'],
      teraType: 'Steel',
      nature: 'Adamant',
      evs: '252 HP / 132 Atk / 124 SpD',
      moves: ['Fake Out', 'Close Combat', 'Wide Guard', 'Helping Hand'],
    },
  },
  {
    species: 'Farigiraf',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Armor Tail',
      item: 'Leftovers',
      altItems: ['Throat Spray', 'Heavy-Duty Boots'],
      teraType: 'Fairy',
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Hyper Voice', 'Psychic Noise', 'Dazzling Gleam', 'Nasty Plot'],
    },
    doubles: {
      ability: 'Armor Tail',
      item: 'Throat Spray',
      altItems: ['Sitrus Berry', 'Safety Goggles'],
      teraType: 'Fairy',
      nature: 'Modest',
      evs: '220 HP / 116 Def / 172 SpA',
      moves: ['Hyper Voice', 'Psychic', 'Trick Room', 'Protect'],
    },
  },
  {
    species: 'Rotom-Heat',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Levitate',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Choice Scarf'],
      teraType: 'Fairy',
      nature: 'Timid',
      evs: '252 HP / 4 SpA / 252 Spe',
      moves: ['Overheat', 'Volt Switch', 'Will-O-Wisp', 'Pain Split'],
    },
    doubles: {
      ability: 'Levitate',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Charcoal'],
      teraType: 'Grass',
      nature: 'Modest',
      evs: '252 HP / 156 SpA / 100 Spe',
      moves: ['Overheat', 'Thunderbolt', 'Will-O-Wisp', 'Protect'],
    },
  },
  {
    species: 'Tsareena',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Queenly Majesty',
      item: 'Heavy-Duty Boots',
      altItems: ['Assault Vest', 'Choice Band'],
      teraType: 'Water',
      nature: 'Adamant',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Power Whip', 'Triple Axel', 'Rapid Spin', 'U-turn'],
    },
    doubles: {
      ability: 'Queenly Majesty',
      item: 'Wide Lens',
      altItems: ['Miracle Seed', 'Sitrus Berry'],
      teraType: 'Fire',
      nature: 'Adamant',
      evs: '196 HP / 252 Atk / 60 Spe',
      moves: ['Power Whip', 'Triple Axel', 'Helping Hand', 'Protect'],
    },
  },
  {
    species: 'Sableye',
    role: 'support',
    power: 1,
    singles: {
      ability: 'Prankster',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Rocky Helmet'],
      teraType: 'Poison',
      nature: 'Impish',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Knock Off', 'Will-O-Wisp', 'Recover', 'Encore'],
    },
    doubles: {
      ability: 'Prankster',
      item: 'Covert Cloak',
      altItems: ['Sitrus Berry', 'Mental Herb'],
      teraType: 'Steel',
      nature: 'Careful',
      evs: '252 HP / 116 Def / 140 SpD',
      moves: ['Fake Out', 'Will-O-Wisp', 'Quash', 'Foul Play'],
    },
  },
  {
    species: 'Murkrow',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Prankster',
      item: 'Eviolite',
      altItems: ['Eviolite'],
      teraType: 'Ghost',
      nature: 'Calm',
      evs: '252 HP / 4 Def / 252 SpD',
      moves: ['Foul Play', 'Thunder Wave', 'Taunt', 'Haze'],
    },
    doubles: {
      ability: 'Prankster',
      item: 'Eviolite',
      altItems: ['Eviolite'],
      teraType: 'Ghost',
      nature: 'Calm',
      evs: '252 HP / 140 Def / 116 SpD',
      moves: ['Tailwind', 'Foul Play', 'Haze', 'Taunt'],
    },
  },
  {
    species: 'Clefable',
    role: 'support',
    power: 3,
    singles: {
      ability: 'Magic Guard',
      item: 'Leftovers',
      altItems: ['Life Orb', 'Sticky Barb'],
      teraType: 'Water',
      nature: 'Bold',
      evs: '252 HP / 252 Def / 4 SpD',
      moves: ['Moonblast', 'Moonlight', 'Stealth Rock', 'Thunder Wave'],
    },
    doubles: {
      ability: 'Unaware',
      item: 'Sitrus Berry',
      altItems: ['Safety Goggles', 'Rocky Helmet'],
      teraType: 'Water',
      nature: 'Bold',
      evs: '252 HP / 196 Def / 60 SpD',
      moves: ['Follow Me', 'Moonblast', 'Helping Hand', 'Protect'],
    },
  },
  {
    species: 'Maushold',
    role: 'support',
    power: 2,
    singles: {
      ability: 'Technician',
      item: 'Wide Lens',
      altItems: ['Heavy-Duty Boots', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Population Bomb', 'Tidy Up', 'Bite', 'Encore'],
    },
    doubles: {
      ability: 'Friend Guard',
      item: 'Safety Goggles',
      altItems: ['Wide Lens', 'Focus Sash'],
      teraType: 'Ghost',
      nature: 'Jolly',
      evs: '252 HP / 4 Def / 252 Spe',
      moves: ['Follow Me', 'Super Fang', 'Helping Hand', 'Protect'],
    },
  },
];

// Itens seguros universais de reserva caso os altItems entrem em conflito com Item Clause
const SAFE_FALLBACK_ITEMS_OFFENSIVE = [
  'Expert Belt',
  'Lum Berry',
  'Sitrus Berry',
  'Scope Lens',
  'Razor Claw',
  'Covert Cloak',
  'Safety Goggles',
  'Focus Band',
];

const SAFE_FALLBACK_ITEMS_DEFENSIVE = [
  'Sitrus Berry',
  'Leftovers',
  'Rocky Helmet',
  'Safety Goggles',
  'Covert Cloak',
  'Lum Berry',
  'Mental Herb',
  'Wiki Berry',
];

function getSpeciesTypes(speciesName) {
  const sp = Dex.species.get(speciesName);
  return sp && sp.exists && Array.isArray(sp.types) ? sp.types : ['Normal'];
}

function getBaseSpeciesKey(speciesName) {
  const sp = Dex.species.get(speciesName);
  if (sp && sp.exists) {
    return sp.baseSpecies || sp.name;
  }
  return speciesName;
}

const CURATED_ALT_SETS_BY_SPECIES = {
  Lucario: {
    singles: {
      ability: 'Inner Focus',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Expert Belt'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Aura Sphere', 'Flash Cannon', 'Vacuum Wave', 'Nasty Plot'],
    },
    doubles: {
      ability: 'Inner Focus',
      item: 'Life Orb',
      altItems: ['Focus Sash', 'Clear Amulet'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Aura Sphere', 'Flash Cannon', 'Vacuum Wave', 'Protect'],
    },
  },
  Scizor: {
    singles: {
      ability: 'Technician',
      item: 'Heavy-Duty Boots',
      altItems: ['Leftovers', 'Life Orb'],
      nature: 'Adamant',
      evs: '248 HP / 112 Atk / 148 SpD',
      moves: ['Bullet Punch', 'Close Combat', 'Swords Dance', 'Knock Off'],
    },
    doubles: {
      ability: 'Technician',
      item: 'Sitrus Berry',
      altItems: ['Clear Amulet', 'Life Orb'],
      nature: 'Adamant',
      evs: '252 HP / 252 Atk / 4 SpD',
      moves: ['Bullet Punch', 'U-turn', 'Swords Dance', 'Protect'],
    },
  },
  Gengar: {
    singles: {
      ability: 'Cursed Body',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Heavy-Duty Boots'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Shadow Ball', 'Sludge Wave', 'Nasty Plot', 'Destiny Bond'],
    },
    doubles: {
      ability: 'Cursed Body',
      item: 'Life Orb',
      altItems: ['Focus Sash', 'Covert Cloak'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Shadow Ball', 'Sludge Bomb', 'Dazzling Gleam', 'Protect'],
    },
  },
  Hydreigon: {
    singles: {
      ability: 'Levitate',
      item: 'Choice Scarf',
      altItems: ['Choice Specs', 'Heavy-Duty Boots'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Draco Meteor', 'Dark Pulse', 'Flamethrower', 'U-turn'],
    },
    doubles: {
      ability: 'Levitate',
      item: 'Life Orb',
      altItems: ['Safety Goggles', 'Choice Specs'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Draco Meteor', 'Snarl', 'Tailwind', 'Protect'],
    },
  },
  Gardevoir: {
    singles: {
      ability: 'Trace',
      item: 'Leftovers',
      altItems: ['Choice Specs', 'Focus Sash'],
      nature: 'Timid',
      evs: '252 SpA / 4 SpD / 252 Spe',
      moves: ['Moonblast', 'Psyshock', 'Focus Blast', 'Calm Mind'],
    },
    doubles: {
      ability: 'Telepathy',
      item: 'Focus Sash',
      altItems: ['Sitrus Berry', 'Covert Cloak'],
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Dazzling Gleam', 'Psychic', 'Trick Room', 'Protect'],
    },
  },
  Ceruledge: {
    singles: {
      ability: 'Weak Armor',
      item: 'Focus Sash',
      altItems: ['Life Orb', 'Heavy-Duty Boots'],
      nature: 'Adamant',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Bitter Blade', 'Shadow Claw', 'Close Combat', 'Swords Dance'],
    },
    doubles: {
      ability: 'Flash Fire',
      item: 'Focus Sash',
      altItems: ['Clear Amulet', 'Sitrus Berry'],
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Bitter Blade', 'Poltergeist', 'Shadow Sneak', 'Protect'],
    },
  },
  'Goodra-Hisui': {
    singles: {
      ability: 'Sap Sipper',
      item: 'Assault Vest',
      altItems: ['Leftovers', 'Sitrus Berry'],
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Draco Meteor', 'Flash Cannon', 'Flamethrower', 'Ice Beam'],
    },
    doubles: {
      ability: 'Sap Sipper',
      item: 'Assault Vest',
      altItems: ['Sitrus Berry', 'Leftovers'],
      nature: 'Modest',
      evs: '252 HP / 252 SpA / 4 SpD',
      moves: ['Dragon Pulse', 'Flash Cannon', 'Muddy Water', 'Ice Beam'],
    },
  },
  'Arcanine-Hisui': {
    singles: {
      ability: 'Rock Head',
      item: 'Heavy-Duty Boots',
      altItems: ['Choice Scarf', 'Life Orb'],
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Flare Blitz', 'Head Smash', 'Extreme Speed', 'Stealth Rock'],
    },
    doubles: {
      ability: 'Intimidate',
      item: 'Choice Band',
      altItems: ['Assault Vest', 'Focus Sash'],
      nature: 'Jolly',
      evs: '252 Atk / 4 SpD / 252 Spe',
      moves: ['Flare Blitz', 'Rock Slide', 'Extreme Speed', 'Close Combat'],
    },
  },
};

const POOL_UTILITY_MOVES = new Set([
  'protect', 'fakeout', 'swordsdance', 'nastyplot', 'dragondance', 'calmmind', 'bulkup',
  'tailwind', 'trickroom', 'willowisp', 'thunderwave', 'encore', 'taunt', 'recover', 'roost',
  'slackoff', 'synthesis', 'moonlight', 'stealthrock', 'spikes', 'uturn', 'voltswitch', 'flipturn',
  'partingshot', 'knockoff', 'helpinghand', 'followme', 'icywind', 'electroweb', 'snarl', 'haze',
  'clearsmog', 'trick', 'reflect', 'lightscreen', 'yawn', 'spore', 'substitute', 'rapidspin',
  'wideguard', 'quickguard',
]);

const POOL_VARIANT_CACHE = new Map();

function buildAutoAltPoolBuild(entry, format) {
  const base = format === 'doubles' ? entry.doubles : entry.singles;
  const sp = Dex.species.get(entry.species);
  if (!sp || !sp.exists) return base;

  const legalIds = getLearnsetMoveIdsForSpecies(entry.species);
  const primaryIds = new Set(base.moves.map((m) => Dex.toID(m)));
  const stats = sp.baseStats || { atk: 80, spa: 80 };
  const attackBias = stats.atk >= stats.spa + 10 ? 'Physical' : stats.spa >= stats.atk + 10 ? 'Special' : 'Mixed';

  const candidates = [];
  for (const moveId of legalIds) {
    if (primaryIds.has(moveId)) continue;
    const mv = Dex.moves.get(moveId);
    if (!mv || !mv.exists || mv.isNonstandard || mv.id === 'terablast') continue;
    if (mv.flags?.charge || mv.flags?.recharge || mv.ohko || mv.selfdestruct) continue;
    if (typeof mv.accuracy === 'number' && mv.accuracy < 75 && mv.id !== 'focusblast' && mv.id !== 'hurricane' && mv.id !== 'hydropump') continue;

    let score = 0;
    const isStab = sp.types?.includes(mv.type);
    if (mv.category === 'Status') {
      if (!POOL_UTILITY_MOVES.has(mv.id)) continue;
      score = 84;
    } else {
      if (mv.basePower < 45 && mv.priority <= 0 && mv.id !== 'bodypress' && mv.id !== 'foulplay' && mv.id !== 'scaleshot' && mv.id !== 'tripleaxel') continue;
      if (attackBias === 'Physical' && mv.category === 'Special' && !['icywind', 'snarl', 'electroweb'].includes(mv.id)) continue;
      if (attackBias === 'Special' && mv.category === 'Physical' && !['fakeout', 'uturn', 'knockoff', 'bodypress', 'rapidspin'].includes(mv.id)) continue;
      score = (mv.basePower || 55) + (isStab ? 26 : 0) + (mv.priority > 0 ? 22 : 0);
      if (format === 'doubles' && mv.target === 'allAdjacentFoes') score += 18;
      if (format === 'doubles' && mv.target === 'allAdjacent') score -= 18;
    }
    candidates.push({ name: mv.name, type: mv.type, category: mv.category, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  const nextMoves = base.moves.slice(0, 2);
  const usedIds = new Set(nextMoves.map((m) => Dex.toID(m)));
  const usedTypes = new Set(nextMoves.map((m) => Dex.moves.get(m).type));

  for (const cand of candidates) {
    if (nextMoves.length >= 4) break;
    const cid = Dex.toID(cand.name);
    if (usedIds.has(cid)) continue;
    if (cand.category !== 'Status' && usedTypes.has(cand.type) && nextMoves.length < 3) continue;
    nextMoves.push(cand.name);
    usedIds.add(cid);
    if (cand.category !== 'Status') usedTypes.add(cand.type);
  }
  for (const fb of base.moves) {
    if (nextMoves.length >= 4) break;
    const fid = Dex.toID(fb);
    if (!usedIds.has(fid)) {
      nextMoves.push(fb);
      usedIds.add(fid);
    }
  }

  const hasStatus = nextMoves.some((m) => Dex.moves.get(m)?.category === 'Status');
  const altItemCandidate = (base.altItems || []).find(
    (it) => it !== base.item && (it !== 'Assault Vest' || !hasStatus)
  );
  const chosenItem =
    altItemCandidate ||
    (base.item === 'Assault Vest' && hasStatus ? 'Sitrus Berry' : base.item);

  return {
    ...base,
    item: chosenItem,
    altItems: [base.item, ...(base.altItems || [])].filter((it) => it !== chosenItem && (it !== 'Assault Vest' || !hasStatus)),
    teraType: null,
    moves: nextMoves.slice(0, 4),
  };
}

export function getMovesetVariantsForPoolEntry(entry, format = 'singles') {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const cacheKey = `${entry.species}:${normalizedFormat}`;
  if (POOL_VARIANT_CACHE.has(cacheKey)) return POOL_VARIANT_CACHE.get(cacheKey);

  const primary = {
    ...(normalizedFormat === 'doubles' ? entry.doubles : entry.singles),
    teraType: null,
  };
  const curated = CURATED_ALT_SETS_BY_SPECIES[entry.species]?.[normalizedFormat];
  const secondary = curated
    ? { ...primary, ...curated, teraType: null }
    : buildAutoAltPoolBuild(entry, normalizedFormat);

  const variants = [primary, secondary];
  POOL_VARIANT_CACHE.set(cacheKey, variants);
  return variants;
}

function pickUniqueItemForBuild(entry, build, usedItems) {
  const hasStatusMove = (build.moves || []).some((m) => Dex.moves.get(m)?.category === 'Status');
  const candidates = [build.item, ...(build.altItems || [])].filter(
    (it) => Boolean(it) && (it !== 'Assault Vest' || !hasStatusMove)
  );

  for (const item of candidates) {
    if (!usedItems.has(item)) {
      usedItems.add(item);
      return item;
    }
  }

  const fallbackPool =
    entry.role === 'physical' || entry.role === 'special'
      ? SAFE_FALLBACK_ITEMS_OFFENSIVE
      : SAFE_FALLBACK_ITEMS_DEFENSIVE;

  for (const item of fallbackPool) {
    if (!usedItems.has(item)) {
      usedItems.add(item);
      return item;
    }
  }

  return build.item;
}

export function formatEntryToPokePasteBlock(entry, format, chosenItem, customBuild = null) {
  const build = customBuild || (format === 'doubles' ? entry.doubles : entry.singles);
  const lines = [
    `${entry.species} @ ${chosenItem}`,
    `Ability: ${build.ability}`,
  ];
  if (format === 'doubles') {
    lines.push('Level: 50');
  }
  lines.push(`EVs: ${build.evs}`);
  lines.push(`${build.nature} Nature`);
  for (const move of build.moves) {
    lines.push(`- ${move}`);
  }
  return lines.join('\n');
}

function getRoleQuotaForFormat(format) {
  if (format === 'doubles') {
    return ['support', 'bulky', 'physical', 'special', 'physical', 'special'];
  }
  return ['physical', 'special', 'bulky', 'support', 'physical', 'special'];
}

function pickBalancedSingleTeam({
  pool,
  format,
  rng,
  excludedSpecies,
  targetPowerSum = 12,
  forbidProtect = false,
}) {
  const roleQuota = getRoleQuotaForFormat(format);
  const picked = [];
  const typeCounts = new Map();
  let currentPower = 0;

  for (let slotIdx = 0; slotIdx < roleQuota.length; slotIdx++) {
    const desiredRole = roleQuota[slotIdx];
    const remainingSlots = roleQuota.length - slotIdx;
    const idealSlotPower = (targetPowerSum - currentPower) / remainingSlots;

    const available = pool.filter((p) => !excludedSpecies.has(getBaseSpeciesKey(p.species)));
    const roleMatches = available.filter((p) => p.role === desiredRole);
    const candidates = roleMatches.length > 0 ? roleMatches : available;

    let bestCandidate = null;
    let bestScore = -Infinity;

    for (const cand of candidates) {
      const types = getSpeciesTypes(cand.species);
      let typePenalty = 0;
      for (const t of types) {
        const count = typeCounts.get(t) || 0;
        if (count === 1) typePenalty += 1.4;
        if (count >= 2) typePenalty += 6.0;
      }

      const powerDiff = Math.abs(cand.power - idealSlotPower);
      const score = -typePenalty - powerDiff * 1.15 + rng() * 2.2;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = cand;
      }
    }

    if (!bestCandidate) break;

    picked.push(bestCandidate);
    excludedSpecies.add(getBaseSpeciesKey(bestCandidate.species));
    currentPower += bestCandidate.power;
    for (const t of getSpeciesTypes(bestCandidate.species)) {
      typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
    }
  }

  const usedItems = new Set();
  const blocks = picked.map((entry) => {
    const variants = getMovesetVariantsForPoolEntry(entry, format);
    const rawBuild = variants[Math.floor(rng() * variants.length)] || variants[0];
    const chosenItem = pickUniqueItemForBuild(entry, rawBuild, usedItems);
    const chosenBuild = forbidProtect
      ? {
          ...rawBuild,
          moves: replaceProtectMovesForSpecies(entry.species, rawBuild.moves, format, chosenItem),
        }
      : rawBuild;
    return formatEntryToPokePasteBlock(entry, format, chosenItem, chosenBuild);
  });

  return {
    entries: picked,
    totalPower: currentPower,
    pokePasteText: blocks.join('\n\n'),
  };
}

/**
 * Gera um par de equipes aleatórias balanceadas (Oponente + Rental) com:
 * - Zero espécies repetidas entre os 12 Pokémon
 * - Builds individuais coerentes para Singles ou Doubles VGC
 * - Equilíbrio de papéis (físico, especial, tank, suporte), tipos e poder total
 * - Item Clause garantido (6 itens únicos por equipe)
 */
export function generateBalancedRandomMatchup({
  seedKey,
  format = 'singles',
  powerTarget = 12,
}) {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const seed = typeof seedKey === 'number' ? seedKey >>> 0 : hashSeedString(`${seedKey}:${normalizedFormat}`);
  const rng = createSeededRng(seed);
  const shuffledPool = shuffleWithRng(BALANCED_POKEMON_POOL, rng);

  // Tenta algumas variações para garantir paridade de poder (diferença <= 1)
  let bestPair = null;
  let bestDiff = Infinity;

  for (let attempt = 0; attempt < 5; attempt++) {
    const attemptRng = createSeededRng((seed + attempt * 2654435761) >>> 0);
    const poolOrder = shuffleWithRng(shuffledPool, attemptRng);
    const excluded = new Set();

    const opponentTeam = pickBalancedSingleTeam({
      pool: poolOrder,
      format: normalizedFormat,
      rng: attemptRng,
      excludedSpecies: excluded,
      targetPowerSum: powerTarget,
      forbidProtect: true,
    });

    const rentalTeam = pickBalancedSingleTeam({
      pool: poolOrder,
      format: normalizedFormat,
      rng: attemptRng,
      excludedSpecies: excluded,
      targetPowerSum: opponentTeam.totalPower,
    });

    const diff = Math.abs(opponentTeam.totalPower - rentalTeam.totalPower);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestPair = { opponentTeam, rentalTeam };
      if (diff === 0) break;
    }
  }

  return {
    seed,
    format: normalizedFormat,
    opponentTeamPaste: bestPair.opponentTeam.pokePasteText,
    rentalTeamPaste: bestPair.rentalTeam.pokePasteText,
    opponentPower: bestPair.opponentTeam.totalPower,
    rentalPower: bestPair.rentalTeam.totalPower,
  };
}

const RENTAL_OPTION_LABELS = [
  'Opção 1 · Equilíbrio Tático',
  'Opção 2 · Pressão & Controle',
  'Opção 3 · Versatilidade',
];

/**
 * Gera 1 equipe adversária aleatória balanceada e 3 opções distintas de equipes emprestadas
 * para o Desafio Diário, todas balanceadas e sem espécies repetidas contra o oponente.
 */
export function generateDailyBalancedMatchup({
  seedKey,
  playerSeedKey = null,
  format = 'singles',
  rentalCount = 3,
  powerTarget = 12,
}) {
  const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
  const seed =
    typeof seedKey === 'number' ? seedKey >>> 0 : hashSeedString(`${seedKey}:${normalizedFormat}`);
  const playerSeed =
    playerSeedKey !== null && playerSeedKey !== undefined
      ? typeof playerSeedKey === 'number'
        ? playerSeedKey >>> 0
        : hashSeedString(`${playerSeedKey}:${normalizedFormat}`)
      : seed;
  const baseRng = createSeededRng(seed);
  const shuffledPool = shuffleWithRng(BALANCED_POKEMON_POOL, baseRng);

  const opponentExcluded = new Set();
  const opponentTeam = pickBalancedSingleTeam({
    pool: shuffledPool,
    format: normalizedFormat,
    rng: baseRng,
    excludedSpecies: opponentExcluded,
    targetPowerSum: powerTarget,
    forbidProtect: true,
  });

  const opponentBaseKeys = new Set(
    opponentTeam.entries.map((entry) => getBaseSpeciesKey(entry.species))
  );

  const rentalOptions = [];
  const usedRentalSignatures = new Set();

  for (let optIdx = 0; optIdx < rentalCount; optIdx++) {
    let bestOption = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 6; attempt++) {
      const optRng = createSeededRng(
        (playerSeed + (optIdx + 1) * 7919 + attempt * 2654435761) >>> 0
      );
      const poolOrder = shuffleWithRng(BALANCED_POKEMON_POOL, optRng);
      const excluded = new Set(opponentBaseKeys);

      // Incentiva variedade entre as 3 opções evitando repetir mais de 1 espécie entre elas
      const prevSpecies = new Set(
        rentalOptions.flatMap((o) => o.entries.map((e) => getBaseSpeciesKey(e.species)))
      );
      const prioritizedPool = [
        ...poolOrder.filter((p) => !prevSpecies.has(getBaseSpeciesKey(p.species))),
        ...poolOrder.filter((p) => prevSpecies.has(getBaseSpeciesKey(p.species))),
      ];

      const team = pickBalancedSingleTeam({
        pool: prioritizedPool,
        format: normalizedFormat,
        rng: optRng,
        excludedSpecies: excluded,
        targetPowerSum: opponentTeam.totalPower,
      });

      const sig = team.entries
        .map((e) => e.species)
        .sort()
        .join('|');
      if (usedRentalSignatures.has(sig)) continue;

      const overlapWithPrev = team.entries.filter((e) =>
        prevSpecies.has(getBaseSpeciesKey(e.species))
      ).length;
      const powerDiff = Math.abs(team.totalPower - opponentTeam.totalPower);
      const score = -powerDiff * 4 - overlapWithPrev * 2;
      if (score > bestScore) {
        bestScore = score;
        bestOption = { ...team, sig };
      }
      if (powerDiff === 0 && overlapWithPrev === 0) break;
    }

    if (bestOption) {
      usedRentalSignatures.add(bestOption.sig);
      rentalOptions.push({
        id: `rental-${optIdx + 1}`,
        index: optIdx,
        name:
          RENTAL_OPTION_LABELS[optIdx] || `Opção ${optIdx + 1}`,
        entries: bestOption.entries,
        totalPower: bestOption.totalPower,
        pokePasteText: bestOption.pokePasteText,
      });
    }
  }

  return {
    seed,
    format: normalizedFormat,
    opponentTeamPaste: opponentTeam.pokePasteText,
    opponentPower: opponentTeam.totalPower,
    rentalOptions: rentalOptions.map(({ id, index, name, totalPower, pokePasteText }) => ({
      id,
      index,
      name,
      totalPower,
      pokePasteText,
    })),
  };
}
