import { Regulation } from './regulation';
import { CompetitiveTeam } from './team';

export type TournamentStatus =
  | 'inscricoes_abertas'
  | 'suico_em_andamento'
  | 'top_cut'
  | 'finalizado';

export type SeriesFormat = 'MD1' | 'MD3';
export type TopCutSize = 2 | 4 | 8 | 16;
export type TournamentPhase = 'swiss' | 'top_cut';
export type ParticipantTeamStatus = 'pending' | 'submitted';
export type TournamentFormat = 'standard' | 'snake_draft' | 'pokemon_auction';
export type SnakeDraftStatus = 'not_started' | 'in_progress' | 'completed';
export type PokemonAuctionStatus = 'not_started' | 'in_progress' | 'completed';

export interface PokemonBanProposal {
  id: string;
  pokemonId: number;
  action: 'ban' | 'unban';
  proposedByUserId: string;
  eligibleUserIds: string[];
  votes: Record<string, 'yes' | 'no'>;
  status: 'open' | 'approved' | 'rejected' | 'cancelled';
  cancellationReason?: 'tournament_started' | 'participants_changed' | 'regulation_changed' | 'proposer_cancelled';
  createdAt: string;
  closedAt?: string;
}

export interface PokemonAuctionBid {
  userId: string;
  amount: number;
  createdAt: string;
}

export interface PokemonAuctionLot {
  id: string;
  round: number;
  pokemonId: number;
  nominatorUserId: string;
  openingBid: number;
  highestBid: number;
  highestBidderUserId: string;
  openedAt: string;
  closesAt: string;
  bids: PokemonAuctionBid[];
  status: 'open' | 'sold';
  winnerUserId?: string;
  finalPrice?: number;
}

export interface PokemonAuctionState {
  status: PokemonAuctionStatus;
  rosterSize: number;
  selectionCount: number;
  fieldCount: number;
  initialBudget: number;
  minBidIncrement: number;
  durationSeconds: number;
  currentRound: number;
  participantOrder: string[];
  nominatedUserIds: string[];
  currentNominatorUserId: string | null;
  eligiblePokemonIds: number[];
  rosters: Record<string, number[]>;
  balances: Record<string, number>;
  lots: PokemonAuctionLot[];
  activeLotId: string | null;
}

export interface MatchPokemonLineup {
  selectedPokemonIds: number[];
  activePokemonIds: number[];
  submitted?: boolean;
}

export interface SnakeDraftState {
  status: SnakeDraftStatus;
  pickCount: number;
  currentRound: number;
  participantOrder: string[];
  eligiblePokemonIds: number[];
  picksByParticipant: Record<string, number[]>;
  currentRoundAcceptedUserIds: string[];
  currentRoundSubmittedUserIds: string[];
  /** O servidor não expõe os valores enquanto a rodada simultânea está aberta. */
  currentRoundSubmissions: Record<string, number>;
}

export interface TeamPreviewPokemon {
  slot: number;
  pokemonId: number;
  speciesName: string;
  spriteUrl: string;
}

export interface TournamentParticipant {
  userId: string;
  username: string;
  joinedAt: string;
  /** Indica se o treinador já vinculou uma equipe válida ou apenas garantiu a vaga */
  teamStatus?: ParticipantTeamStatus;
  teamName: string;
  /** Cópia completa da equipe mantida apenas para auditoria de conformidade com a regulação (null enquanto pendente) */
  teamSnapshot: CompetitiveTeam | null;
  /** Projeção pública: APENAS os 6 Pokémon (ID, espécie e sprite), sem builds */
  teamPreview: TeamPreviewPokemon[];
  /** Estatísticas acumuladas na Fase Suíça */
  matchPoints: number;
  wins: number;
  losses: number;
  ties: number;
  gamesWon: number;
  gamesLost: number;
  opponentIds: string[];
  hadBye: boolean;
  isKicked?: boolean;
  kickedAt?: string;
}

export function hasParticipantSubmittedTeam(participant: TournamentParticipant): boolean {
  if (participant.teamStatus === 'submitted') return true;
  if (participant.teamStatus === 'pending') return false;
  return Boolean(
    participant.teamSnapshot &&
      Array.isArray(participant.teamSnapshot.members) &&
      participant.teamSnapshot.members.some(Boolean)
  );
}

export interface TournamentMatch {
  id: string;
  phase: TournamentPhase;
  round: number;
  roundLabel: string;
  matchIndex: number;
  playerAId: string | null;
  playerBId: string | null;
  scoreA: number;
  scoreB: number;
  /** ID do vencedor, 'TIE' em caso de empate no Suíço, ou null enquanto pendente */
  winnerId: string | null;
  isBye: boolean;
  isCompleted: boolean;
  /** Vínculo para avanço automático no Top Cut */
  nextMatchId?: string | null;
  nextMatchSlot?: 'A' | 'B' | null;
  /** Seleções específicas do formato Leilão, por participante. */
  pokemonAuctionLineups?: Record<string, MatchPokemonLineup>;
  /** Metadados da batalha disputada no Pokémon Showdown embutido */
  showdownBattleRoomId?: string | null;
  showdownReplayLog?: string | null;
  lastGameWinnerId?: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  description: string;
  /** Torneios antigos sem formato são interpretados como standard. */
  format?: TournamentFormat;
  draft?: SnakeDraftState;
  pokemonAuction?: PokemonAuctionState;
  /** Imagem (Data URL comprimida ou URL externa) usada como logo do campeonato */
  logoUrl?: string | null;
  /** Quantidade máxima de pessoas/vagas escolhida pelo organizador */
  maxParticipants: number;
  organizerUserId: string;
  organizerUsername: string;
  status: TournamentStatus;
  inviteCode: string;
  seriesFormat: SeriesFormat;
  showdownFormat?: string;
  topCutSize: TopCutSize;
  totalSwissRounds: number;
  currentSwissRound: number;
  /** Cópia das regras da regulação, sincronizada quando o organizador a altera */
  regulationSnapshot: Regulation;
  pokemonBanProposals?: PokemonBanProposal[];
  pokemonVoteOverrides?: Record<string, 'ban' | 'unban'>;
  pokemonVoteOverrideVersions?: Record<string, string>;
  participants: TournamentParticipant[];
  matches: TournamentMatch[];
  championUserId: string | null;
  createdAt: string;
  updatedAt: string;
}
