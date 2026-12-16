export type RegulationRuleType = 'allow_all_except_banned' | 'only_selected';
export type BattleFormat = 'singles' | 'doubles';

export interface Regulation {
  id: string;
  ownerUserId?: string;
  sourceTournamentId?: string;
  appliedTournamentVotes?: Record<string, Record<string, string>>;
  name: string;
  description: string;
  generation: number;
  versionGroup: string;
  battleFormat: BattleFormat;
  ruleType: RegulationRuleType;
  allowedPokemonIds: number[];
  bannedPokemonIds: number[];
  allowedMechanics?: string[];
  updatedAt: string;
}
