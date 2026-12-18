export type PvEFormat = 'singles' | 'doubles';
export type PvEDifficulty = 'tactical' | 'advanced' | 'master';
export type PvEMode = 'daily' | 'tower';
export type PvETeamSource = 'rental' | 'own';
export type PvERoguelikeRole = 'physical' | 'special' | 'bulky' | 'support';
export type PvERoguelikePhase =
  | 'drafting_starter'
  | 'ready'
  | 'reward_draft'
  | 'defeated'
  | 'victory';

export interface PvEPokemonPreview {
  species: string;
  speciesId: string;
  spriteId?: string;
  dexNum: number;
  types: string[];
  item: string | null;
  ability: string | null;
  teraType: string | null;
  moves: string[];
}

export interface PvEDailyRentalOption {
  id: string;
  index: number;
  name: string;
  preview: PvEPokemonPreview[];
}

export interface PvEProfile {
  userId: string;
  currentStreak: number;
  bestStreak: number;
  lastDailyWinDate: string | null;
  unlockedTowerFloor: number;
  bestTowerFloor: number;
  totalWins: number;
  totalBattles: number;
  updatedAt: string;
}

export interface PvEDailyChallenge {
  dateKey: string;
  challengeId: string;
  title: string;
  subtitle: string;
  format: PvEFormat;
  formatLabel: string;
  difficulty: PvEDifficulty;
  difficultyLabel: string;
  opponentName: string;
  opponentTitle: string;
  archetype: string;
  briefing: string;
  rulesSummary: string[];
  maxRankedAttempts: number;
  opponentPreview: PvEPokemonPreview[];
  rentalTeamName: string;
  rentalPreview: PvEPokemonPreview[];
  rentalOptions: PvEDailyRentalOption[];
}

export interface PvEDailyEntry {
  userId: string;
  dateKey: string;
  attemptsUsed: number;
  completed: boolean;
  bestScore?: number;
  bestTurns: number | null;
  bestRemainingPokemon: number | null;
  updatedAt: string | null;
}

export interface PvELeaderboardRow {
  rank: number;
  userId: string;
  username: string;
  isSelf: boolean;
  completed: boolean;
  attemptsUsed: number;
  bestTurns: number | null;
  bestRemainingPokemon: number | null;
  currentStreak: number;
  bestStreak: number;
  bestTowerFloor: number;
  status: 'completed' | 'attempted' | 'pending';
}

export interface PvETowerSector {
  id: string;
  name: string;
  floorsRange: [number, number];
  difficulty: PvEDifficulty;
  description: string;
}

export interface PvERoguelikeMemberPreview extends PvEPokemonPreview {
  lineId: string;
  role: PvERoguelikeRole;
  stageIndex: number;
  maxStageIndex: number;
  isFinalStage: boolean;
  branchId?: string | null;
  setIndex?: number;
  setLabel?: string;
  battlesWon: number;
  nextEvolutionSpecies: string | null;
  nextEvolutionIsBranched?: boolean;
  battlesUntilEvolution: number | null;
}

export interface PvERoguelikeChoice {
  choiceId: string;
  lineId: string;
  stageIndex: number;
  branchId?: string | null;
  setIndex?: number;
  preview: PvERoguelikeMemberPreview;
}

export interface PvEEvolutionEvent {
  lineId: string;
  fromSpecies: string;
  toSpecies: string;
}

export interface PvEPendingBranchEvolutionOption {
  branchId: string;
  preview: PvERoguelikeMemberPreview;
}

export interface PvEPendingBranchEvolution {
  partyIndex: number;
  lineId: string;
  fromSpecies: string;
  fromSpriteId?: string;
  fromDexNum: number;
  targetStageIndex: number;
  autoTriggeredByFloor7?: boolean;
  options: PvEPendingBranchEvolutionOption[];
}

export interface PvETowerShopItemOption {
  name: string;
  category: string;
  description: string;
  requiresNotFullyEvolved?: boolean;
}

export interface PvETowerShopMoveOption {
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status' | string;
  basePower: number;
  accuracy: number;
  priority: number;
  shortDesc: string;
}

export interface PvETowerShopAbilityOption {
  name: string;
  slot: string;
  isHidden: boolean;
  shortDesc: string;
}

export interface PvETowerShopState {
  available: boolean;
  costs: {
    itemSwap: number;
    moveSwap: number;
    abilitySwap?: number;
  };
  items: PvETowerShopItemOption[];
  moveOptionsByPartyIndex: PvETowerShopMoveOption[][];
  abilityOptionsByPartyIndex?: PvETowerShopAbilityOption[][];
}

export interface PvERoguelikeBoss {
  floor: number;
  sectorId: string;
  sectorName: string;
  isMilestone: boolean;
  difficulty: PvEDifficulty;
  difficultyLabel: string;
  bossName: string;
  bossTitle: string;
  teamSize: number;
  preview: PvERoguelikeMemberPreview[];
}

export interface PvEWeeklyTowerInfo {
  weekKey: string;
  year: number;
  weekNumber: number;
  themeName: string;
  dateRangeLabel: string;
  resetLabel: string;
}

export interface PvETowerSavePartyMember {
  species: string;
  spriteId?: string;
  dexNum: number;
}

export interface PvETowerSaveSummary {
  runId: string;
  dateKey: string;
  dateLabel: string;
  isToday: boolean;
  themeName: string;
  format: PvEFormat;
  formatLabel: string;
  phase: PvERoguelikePhase;
  currentFloor: number;
  totalFloors: number;
  floorsCleared: number;
  coins: number;
  party: PvETowerSavePartyMember[];
  isActive: boolean;
  startedAt: string | null;
  updatedAt: string | null;
}

export interface PvERoguelikeRun {
  runId: string;
  dateKey?: string;
  dateLabel?: string;
  themeName?: string;
  isToday?: boolean;
  weekKey?: string;
  format: PvEFormat;
  formatLabel: string;
  phase: PvERoguelikePhase;
  currentFloor: number;
  totalFloors: number;
  floorsCleared: number;
  coins?: number;
  lastCoinsEarned?: number;
  starterTarget: number;
  starterPoolSize?: number;
  party: PvERoguelikeMemberPreview[];
  pendingChoices: PvERoguelikeChoice[];
  pendingBranchEvolutions?: PvEPendingBranchEvolution[];
  lastEvolutions: PvEEvolutionEvent[];
  shop?: PvETowerShopState;
  currentBoss: PvERoguelikeBoss | null;
  startedAt: string | null;
  updatedAt: string | null;
}

export interface PvEDailyFormatBundle {
  challenge: PvEDailyChallenge;
  todayEntry: PvEDailyEntry;
  friendsLeaderboard: PvELeaderboardRow[];
}

export interface PvEOverviewResponse {
  todayDateKey: string;
  profile: PvEProfile;
  dailyChallenge: PvEDailyChallenge;
  todayEntry: PvEDailyEntry;
  friendsLeaderboard: PvELeaderboardRow[];
  dailyByFormat?: Record<PvEFormat, PvEDailyFormatBundle>;
  tower: {
    sectors: PvETowerSector[];
    bestFloor: number;
    totalFloors: number;
    weekly?: PvEWeeklyTowerInfo;
    activeRun: PvERoguelikeRun | null;
    savedRuns?: PvETowerSaveSummary[];
    maxSaves?: number;
  };
}

export interface PvEActiveSession {
  sessionId: string;
  battleRoomId: string;
  battleUrl: string;
  mode: PvEMode;
  title: string;
  format: PvEFormat;
  formatLabel: string;
  difficulty: PvEDifficulty;
  difficultyLabel: string;
  playerAName: string;
  playerBName: string;
  opponentTitle: string;
  teamSource: PvETeamSource;
  teamName: string;
  floorNumber: number | null;
  isRankedAttempt: boolean;
}

export interface PvEResultSummary {
  sessionId: string;
  mode: PvEMode;
  title: string;
  playerWon: boolean;
  winnerName: string | null;
  turns: number;
  playerRemaining: number;
  aiRemaining: number;
  teamSource: PvETeamSource;
  teamName: string;
  difficulty: PvEDifficulty;
  difficultyLabel: string;
  streak: {
    previousStreak: number;
    currentStreak: number;
    bestStreak: number;
    incremented: boolean;
  };
  tower: {
    floorNumber: number;
    clearedNow: boolean;
    unlockedNextFloor: number | null;
    bestFloor: number;
    isMilestoneCleared: boolean;
    towerCompleted: boolean;
    evolutions: PvEEvolutionEvent[];
    coinsEarned?: number;
    pendingBranchEvolutionsCount?: number;
    needsRewardDraft: boolean;
    runEnded: boolean;
  } | null;
}
