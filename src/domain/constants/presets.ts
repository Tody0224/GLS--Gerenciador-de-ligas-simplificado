import { Regulation } from '../models/regulation';
import { CHAMPIONS_VERSION_GROUP } from './versionGroups';

// Lendários restritos/especiais, Míticos, Ultra Beasts e Paradoxos excluídos no elenco M-A a M-D do Pokémon Champions
// Observação: Heatran (#485), Dondozo (#977) e Tatsugiri (#978) estão LIBERADOS na Regulation Set M-D.
export const CHAMPIONS_REG_MD_BANNED_IDS: number[] = [
  // Lendários Restritos (Box Legendaries)
  150, // Mewtwo
  249, // Lugia
  250, // Ho-Oh
  382, // Kyogre
  383, // Groudon
  384, // Rayquaza
  483, // Dialga
  484, // Palkia
  487, // Giratina
  643, // Reshiram
  644, // Zekrom
  646, // Kyurem
  716, // Xerneas
  717, // Yveltal
  718, // Zygarde
  789, // Cosmog
  790, // Cosmoem
  791, // Solgaleo
  792, // Lunala
  800, // Necrozma
  888, // Zacian
  889, // Zamazenta
  890, // Eternatus
  898, // Calyrex
  1007, // Koraidon
  1008, // Miraidon
  1024, // Terapagos

  // Demais Sub-Lendários ainda não introduzidos até a Reg M-D (Heatran #485 é o primeiro Lendário liberado)
  144, 145, 146, // Articuno, Zapdos, Moltres
  243, 244, 245, // Raikou, Entei, Suicune
  377, 378, 379, // Regirock, Regice, Registeel
  380, 381,      // Latias, Latios
  480, 481, 482, // Uxie, Mesprit, Azelf
  486, 488,      // Regigigas, Cresselia
  638, 639, 640, // Cobalion, Terrakion, Virizion
  641, 642, 645, // Tornadus, Thundurus, Landorus
  772, 773,      // Type: Null, Silvally
  785, 786, 787, 788, // Tapu Koko, Tapu Lele, Tapu Bulu, Tapu Fini
  891, 892,      // Kubfu, Urshifu
  894, 895,      // Regieleki, Regidrago
  896, 897,      // Glastrier, Spectrier
  905,           // Enamorus
  1001, 1002, 1003, 1004, // Wo-Chien, Chien-Pao, Ting-Lu, Chi-Yu
  1014, 1015, 1016, 1017, // Okidogi, Munkidori, Fezandipiti, Ogerpon

  // Pokémon Míticos
  151, 251, 385, 386, 489, 490, 491, 492, 493, 494,
  647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809, 893, 1025,

  // Ultra Beasts & Paradoxos
  793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806,
  984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995,
  1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023,
];

export function buildChampionsRegMDPresetData(): Omit<Regulation, 'id' | 'updatedAt'> {
  return {
    name: 'VGC — Pokémon Champions (Reg Set M-D)',
    description:
      'Formato oficial Doubles do Pokémon Champions (2 dez 2026 – 3 mar 2027). Libera Heatran / Mega Heatran, Dondozo, Tatsugiri / Mega Tatsugiri e o elenco M-A a M-D (máx. 1 Mega Evolução por batalha).',
    generation: 9,
    versionGroup: CHAMPIONS_VERSION_GROUP,
    battleFormat: 'doubles',
    ruleType: 'allow_all_except_banned',
    allowedPokemonIds: [],
    bannedPokemonIds: [...CHAMPIONS_REG_MD_BANNED_IDS],
  };
}
