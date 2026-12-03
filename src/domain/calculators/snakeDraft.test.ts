import { describe, expect, it } from 'vitest';
import {
  createSnakeDraftState,
  getSnakeDraftPriority,
  submitSnakeDraftPick,
} from './snakeDraft';
import { Regulation } from '../models/regulation';

const regulation: Regulation = {
  id: 'regulation-test',
  name: 'Regulação de teste',
  description: '',
  generation: 9,
  versionGroup: 'scarlet-violet',
  battleFormat: 'doubles',
  ruleType: 'only_selected',
  allowedPokemonIds: Array.from({ length: 20 }, (_, index) => index + 1),
  bannedPokemonIds: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('Draft Snake simultâneo', () => {
  it('resolves simultaneous duplicate picks by snake priority and lets the other player retry', () => {
    let draft = createSnakeDraftState(['player-a', 'player-b'], [1, 2, 3, 4, 5, 6]);

    const firstPick = submitSnakeDraftPick(draft, regulation, 'player-a', 1);
    expect(firstPick.ok).toBe(true);
    if (!firstPick.ok) return;
    draft = firstPick.draft;

    expect(draft.picksByParticipant['player-a']).toEqual([]);
    expect(draft.currentRoundSubmissions).toEqual({ 'player-a': 1 });

    const collision = submitSnakeDraftPick(draft, regulation, 'player-b', 1);
    expect(collision.ok).toBe(true);
    if (!collision.ok) return;
    draft = collision.draft;

    expect(draft.currentRound).toBe(1);
    expect(draft.picksByParticipant).toEqual({
      'player-a': [1],
      'player-b': [],
    });
    expect(draft.currentRoundAcceptedUserIds).toEqual(['player-a']);
    expect(draft.currentRoundSubmissions).toEqual({});

    const retry = submitSnakeDraftPick(draft, regulation, 'player-b', 2);
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;

    expect(retry.draft.currentRound).toBe(2);
    expect(retry.draft.picksByParticipant).toEqual({
      'player-a': [1],
      'player-b': [2],
    });

    const roundTwoFirst = submitSnakeDraftPick(
      retry.draft,
      regulation,
      'player-a',
      3
    );
    expect(roundTwoFirst.ok).toBe(true);
    if (!roundTwoFirst.ok) return;
    const roundTwoCollision = submitSnakeDraftPick(
      roundTwoFirst.draft,
      regulation,
      'player-b',
      3
    );
    expect(roundTwoCollision.ok).toBe(true);
    if (!roundTwoCollision.ok) return;

    expect(roundTwoCollision.draft.currentRound).toBe(2);
    expect(roundTwoCollision.draft.picksByParticipant).toEqual({
      'player-a': [1],
      'player-b': [2, 3],
    });
  });

  it('reverses priority each round', () => {
    expect(getSnakeDraftPriority(['a', 'b', 'c'], 1)).toEqual(['a', 'b', 'c']);
    expect(getSnakeDraftPriority(['a', 'b', 'c'], 2)).toEqual(['c', 'b', 'a']);
    expect(getSnakeDraftPriority(['a', 'b', 'c'], 3)).toEqual(['a', 'b', 'c']);
  });

  it('rejects picks outside the regulation pool and picks already drafted', () => {
    let draft = createSnakeDraftState(['player-a', 'player-b'], [1, 2, 3, 4, 5, 6]);

    const outsidePool = submitSnakeDraftPick(draft, regulation, 'player-a', 21);
    expect(outsidePool).toMatchObject({
      ok: false,
      error: 'Este Pokémon não está disponível para o draft.',
    });

    const playerAPick = submitSnakeDraftPick(draft, regulation, 'player-a', 1);
    expect(playerAPick.ok).toBe(true);
    if (!playerAPick.ok) return;
    const playerBPick = submitSnakeDraftPick(playerAPick.draft, regulation, 'player-b', 2);
    expect(playerBPick.ok).toBe(true);
    if (!playerBPick.ok) return;
    draft = playerBPick.draft;

    const alreadyDrafted = submitSnakeDraftPick(draft, regulation, 'player-a', 2);
    expect(alreadyDrafted).toMatchObject({
      ok: false,
      error: 'Este Pokémon já foi escolhido em uma rodada anterior.',
    });
  });

  it('completes after six accepted picks per participant', () => {
    let draft = createSnakeDraftState(
      ['player-a', 'player-b'],
      Array.from({ length: 12 }, (_, index) => index + 1)
    );

    for (let round = 0; round < 6; round += 1) {
      const firstPick = submitSnakeDraftPick(
        draft,
        regulation,
        'player-a',
        round * 2 + 1
      );
      expect(firstPick.ok).toBe(true);
      if (!firstPick.ok) return;
      const secondPick = submitSnakeDraftPick(
        firstPick.draft,
        regulation,
        'player-b',
        round * 2 + 2
      );
      expect(secondPick.ok).toBe(true);
      if (!secondPick.ok) return;
      draft = secondPick.draft;
    }

    expect(draft.status).toBe('completed');
    expect(draft.picksByParticipant['player-a']).toHaveLength(6);
    expect(draft.picksByParticipant['player-b']).toHaveLength(6);
  });
});
