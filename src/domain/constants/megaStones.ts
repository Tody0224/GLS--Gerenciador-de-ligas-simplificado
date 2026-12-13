import { TeamMember } from '../models/team';
import { normalizeItemSlug } from './competitiveItems';

export const MEGA_FORM_STONE_BY_SPECIES: Readonly<Record<string, string>> = {
  // Megas clássicas (46)
  'venusaur-mega': 'venusaurite',
  'charizard-mega-x': 'charizardite-x',
  'charizard-mega-y': 'charizardite-y',
  'blastoise-mega': 'blastoisinite',
  'alakazam-mega': 'alakazite',
  'gengar-mega': 'gengarite',
  'kangaskhan-mega': 'kangaskhanite',
  'pinsir-mega': 'pinsirite',
  'gyarados-mega': 'gyaradosite',
  'aerodactyl-mega': 'aerodactylite',
  'mewtwo-mega-x': 'mewtwonite-x',
  'mewtwo-mega-y': 'mewtwonite-y',
  'ampharos-mega': 'ampharosite',
  'scizor-mega': 'scizorite',
  'heracross-mega': 'heracronite',
  'houndoom-mega': 'houndoominite',
  'tyranitar-mega': 'tyranitarite',
  'blaziken-mega': 'blazikenite',
  'gardevoir-mega': 'gardevoirite',
  'mawile-mega': 'mawilite',
  'aggron-mega': 'aggronite',
  'medicham-mega': 'medichamite',
  'manectric-mega': 'manectite',
  'banette-mega': 'banettite',
  'absol-mega': 'absolite',
  'garchomp-mega': 'garchompite',
  'lucario-mega': 'lucarionite',
  'abomasnow-mega': 'abomasite',
  'latias-mega': 'latiasite',
  'latios-mega': 'latiosite',
  'swampert-mega': 'swampertite',
  'sceptile-mega': 'sceptilite',
  'sableye-mega': 'sablenite',
  'altaria-mega': 'altarianite',
  'gallade-mega': 'galladite',
  'audino-mega': 'audinite',
  'sharpedo-mega': 'sharpedonite',
  'slowbro-mega': 'slowbronite',
  'steelix-mega': 'steelixite',
  'pidgeot-mega': 'pidgeotite',
  'glalie-mega': 'glalitite',
  'diancie-mega': 'diancite',
  'metagross-mega': 'metagrossite',
  'camerupt-mega': 'cameruptite',
  'lopunny-mega': 'lopunnite',
  'salamence-mega': 'salamencite',
  'beedrill-mega': 'beedrillite',

  // Megas Legends Z-A (50)
  'clefable-mega': 'clefablite',
  'victreebel-mega': 'victreebelite',
  'starmie-mega': 'starminite',
  'dragonite-mega': 'dragoninite',
  'meganium-mega': 'meganiumite',
  'feraligatr-mega': 'feraligite',
  'skarmory-mega': 'skarmorite',
  'froslass-mega': 'froslassite',
  'emboar-mega': 'emboarite',
  'excadrill-mega': 'excadrite',
  'scolipede-mega': 'scolipite',
  'scrafty-mega': 'scraftinite',
  'eelektross-mega': 'eelektrossite',
  'chandelure-mega': 'chandelurite',
  'chesnaught-mega': 'chesnaughtite',
  'delphox-mega': 'delphoxite',
  'greninja-mega': 'greninjite',
  'pyroar-mega': 'pyroarite',
  'floette-mega': 'floettite',
  'malamar-mega': 'malamarite',
  'barbaracle-mega': 'barbaracite',
  'dragalge-mega': 'dragalgite',
  'hawlucha-mega': 'hawluchanite',
  'zygarde-mega': 'zygardite',
  'drampa-mega': 'drampanite',
  'falinks-mega': 'falinksite',
  'raichu-mega-x': 'raichunite-x',
  'raichu-mega-y': 'raichunite-y',
  'chimecho-mega': 'chimechite',
  'absol-mega-z': 'absolite-z',
  'staraptor-mega': 'staraptite',
  'garchomp-mega-z': 'garchompite-z',
  'lucario-mega-z': 'lucarionite-z',
  'heatran-mega': 'heatranite',
  'darkrai-mega': 'darkranite',
  'golurk-mega': 'golurkite',
  'meowstic-male-mega': 'meowsticite',
  'meowstic-female-mega': 'meowsticite',
  'crabominable-mega': 'crabominite',
  'golisopod-mega': 'golisopite',
  'magearna-mega': 'magearnite',
  'magearna-original-mega': 'magearnite',
  'zeraora-mega': 'zeraorite',
  'scovillain-mega': 'scovillainite',
  'glimmora-mega': 'glimmoranite',
  'tatsugiri-curly-mega': 'tatsugirinite',
  'tatsugiri-droopy-mega': 'tatsugirinite',
  'tatsugiri-stretchy-mega': 'tatsugirinite',
  'baxcalibur-mega': 'baxcalibrite',
};

export function normalizeSpeciesForMegaLookup(speciesName: string | null | undefined): string {
  return (speciesName ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export function getRequiredMegaStoneForSpecies(
  speciesName: string | null | undefined
): string | null {
  const normalized = normalizeSpeciesForMegaLookup(speciesName);
  if (!normalized || normalized === 'rayquaza-mega') return null;
  return MEGA_FORM_STONE_BY_SPECIES[normalized] ?? null;
}

export function isMegaStoneLockedSpecies(
  speciesName: string | null | undefined
): boolean {
  return getRequiredMegaStoneForSpecies(speciesName) !== null;
}

export function enforceMegaStoneOnMember(member: TeamMember): TeamMember {
  const requiredStone = getRequiredMegaStoneForSpecies(member.speciesName);
  if (!requiredStone) return member;
  const currentNormalized = member.heldItem ? normalizeItemSlug(member.heldItem) : null;
  if (currentNormalized === requiredStone && member.heldItem === requiredStone) {
    return member;
  }
  return {
    ...member,
    heldItem: requiredStone,
  };
}
