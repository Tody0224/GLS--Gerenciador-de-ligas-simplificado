import { describe, expect, it } from 'vitest';
import {
  getBattleEndSyncDelayMs,
  shouldShowBattleWaitingLobby,
} from './battleEndTiming';

describe('battleEndTiming', () => {
  it('never drops delay to zero while a battle just ended or was active', () => {
    expect(
      getBattleEndSyncDelayMs({
        hasEnteredBattle: false,
        winSeenInFrame: false,
        frameAnimationDone: false,
        hasLiveRoom: false,
      })
    ).toBe(2200);

    expect(
      getBattleEndSyncDelayMs({
        hasEnteredBattle: true,
        winSeenInFrame: false,
        frameAnimationDone: false,
        hasLiveRoom: true,
      })
    ).toBe(5200);

    expect(
      getBattleEndSyncDelayMs({
        hasEnteredBattle: true,
        winSeenInFrame: true,
        frameAnimationDone: true,
        hasLiveRoom: true,
      })
    ).toBe(350);
  });

  it('never re-opens the waiting lobby overlay after battle started or win occurred', () => {
    expect(
      shouldShowBattleWaitingLobby({
        seriesFinished: false,
        inviteCancelled: false,
        gameEndedBanner: null,
        hasEnteredBattle: true,
        winSeenInFrame: false,
        frameAnimationDone: false,
        liveBattleRoomId: null,
        currentTotalGames: 1,
        initialTotalGames: 0,
        mode: 'player',
        bothPlayersReady: false,
      })
    ).toBe(false);

    expect(
      shouldShowBattleWaitingLobby({
        seriesFinished: false,
        inviteCancelled: false,
        gameEndedBanner: null,
        hasEnteredBattle: false,
        winSeenInFrame: false,
        frameAnimationDone: false,
        liveBattleRoomId: null,
        currentTotalGames: 0,
        initialTotalGames: 0,
        mode: 'player',
        bothPlayersReady: false,
      })
    ).toBe(true);
  });
});
