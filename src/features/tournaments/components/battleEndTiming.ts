export interface BattleEndTimingContext {
  hasEnteredBattle: boolean;
  winSeenInFrame: boolean;
  frameAnimationDone: boolean;
  hasLiveRoom: boolean;
}

export function getBattleEndSyncDelayMs(ctx: BattleEndTimingContext): number {
  if (ctx.frameAnimationDone) return 350;
  if (ctx.hasEnteredBattle || ctx.winSeenInFrame || ctx.hasLiveRoom) {
    return 5200;
  }
  return 2200;
}

export function shouldShowBattleWaitingLobby(params: {
  seriesFinished: boolean;
  inviteCancelled: boolean;
  gameEndedBanner: string | null;
  hasEnteredBattle: boolean;
  winSeenInFrame: boolean;
  frameAnimationDone: boolean;
  liveBattleRoomId: string | null;
  currentTotalGames: number;
  initialTotalGames: number;
  mode: 'player' | 'spectator';
  bothPlayersReady: boolean;
}): boolean {
  if (
    params.seriesFinished ||
    params.inviteCancelled ||
    params.gameEndedBanner ||
    params.hasEnteredBattle ||
    params.winSeenInFrame ||
    params.frameAnimationDone ||
    params.liveBattleRoomId ||
    params.currentTotalGames > params.initialTotalGames
  ) {
    return false;
  }
  return params.mode === 'spectator' || !params.bothPlayersReady;
}
