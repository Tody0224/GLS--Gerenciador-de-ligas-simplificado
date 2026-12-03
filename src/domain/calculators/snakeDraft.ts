import { Regulation } from '../models/regulation';
import { SnakeDraftState } from '../models/tournament';
import { isPokemonAllowedInRegulation } from '../validators/regulationValidator';

export const SNAKE_DRAFT_PICK_COUNT = 6;

export type SnakeDraftSubmissionResult =
  | { ok: true; draft: SnakeDraftState }
  | { ok: false; error: string };

export function createSnakeDraftState(
  participantOrder: string[],
  eligiblePokemonIds: number[]
): SnakeDraftState {
  return {
    status: 'in_progress',
    pickCount: SNAKE_DRAFT_PICK_COUNT,
    currentRound: 1,
    participantOrder: [...participantOrder],
    eligiblePokemonIds: [...new Set(eligiblePokemonIds)],
    picksByParticipant: Object.fromEntries(
      participantOrder.map((userId) => [userId, []])
    ),
    currentRoundAcceptedUserIds: [],
    currentRoundSubmittedUserIds: [],
    currentRoundSubmissions: {},
  };
}

export function getSnakeDraftPriority(participantOrder: string[], round: number): string[] {
  return round % 2 === 0 ? [...participantOrder].reverse() : [...participantOrder];
}

export function submitSnakeDraftPick(
  draft: SnakeDraftState,
  regulation: Regulation,
  userId: string,
  pokemonId: number
): SnakeDraftSubmissionResult {
  if (draft.status !== 'in_progress') {
    return { ok: false, error: 'O draft não está em andamento.' };
  }
  if (!draft.participantOrder.includes(userId)) {
    return { ok: false, error: 'Você não está inscrito neste draft.' };
  }
  if (!Number.isInteger(pokemonId) || !draft.eligiblePokemonIds.includes(pokemonId)) {
    return { ok: false, error: 'Este Pokémon não está disponível para o draft.' };
  }
  if (!isPokemonAllowedInRegulation(pokemonId, regulation)) {
    return { ok: false, error: 'Este Pokémon não é permitido pela regulação.' };
  }

  const existingSubmission = draft.currentRoundSubmissions[userId];
  if (existingSubmission !== undefined) {
    return existingSubmission === pokemonId
      ? { ok: true, draft }
      : { ok: false, error: 'Você já enviou sua escolha desta rodada.' };
  }

  const userPicks = draft.picksByParticipant[userId] ?? [];
  if (
    draft.currentRoundAcceptedUserIds.includes(userId) &&
    userPicks[userPicks.length - 1] === pokemonId
  ) {
    return { ok: true, draft };
  }
  if (userPicks.length >= draft.pickCount) {
    return { ok: false, error: 'Você já completou seus picks do draft.' };
  }
  if (draft.currentRoundAcceptedUserIds.includes(userId)) {
    return { ok: false, error: 'Seu pick desta rodada já foi confirmado.' };
  }

  const takenPokemonIds = new Set(
    Object.values(draft.picksByParticipant).flat()
  );
  if (takenPokemonIds.has(pokemonId)) {
    return { ok: false, error: 'Este Pokémon já foi escolhido em uma rodada anterior.' };
  }

  const submissions = {
    ...draft.currentRoundSubmissions,
    [userId]: pokemonId,
  };
  const activeUserIds = draft.participantOrder.filter(
    (participantId) =>
      (draft.picksByParticipant[participantId]?.length ?? 0) < draft.pickCount &&
      !draft.currentRoundAcceptedUserIds.includes(participantId)
  );

  if (!activeUserIds.every((participantId) => submissions[participantId] !== undefined)) {
    return {
      ok: true,
      draft: {
        ...draft,
        currentRoundSubmittedUserIds: Object.keys(submissions),
        currentRoundSubmissions: submissions,
      },
    };
  }

  const nextPicks = Object.fromEntries(
    Object.entries(draft.picksByParticipant).map(([participantId, picks]) => [
      participantId,
      [...picks],
    ])
  );
  const claimedPokemonIds = new Set(takenPokemonIds);

  for (const participantId of getSnakeDraftPriority(
    draft.participantOrder,
    draft.currentRound
  )) {
    if (!activeUserIds.includes(participantId)) continue;
    const proposedPokemonId = submissions[participantId];
    if (proposedPokemonId === undefined || claimedPokemonIds.has(proposedPokemonId)) {
      continue;
    }

    nextPicks[participantId].push(proposedPokemonId);
    claimedPokemonIds.add(proposedPokemonId);
  }

  const acceptedUserIds = draft.participantOrder.filter(
    (participantId) =>
      (nextPicks[participantId]?.length ?? 0) >= draft.currentRound
  );
  const isDraftComplete = draft.participantOrder.every(
    (participantId) => (nextPicks[participantId]?.length ?? 0) >= draft.pickCount
  );
  const isRoundComplete = draft.participantOrder.every(
    (participantId) => (nextPicks[participantId]?.length ?? 0) >= draft.currentRound
  );

  if (isDraftComplete) {
    return {
      ok: true,
      draft: {
        ...draft,
        status: 'completed',
        currentRound: draft.pickCount,
        picksByParticipant: nextPicks,
        currentRoundAcceptedUserIds: [...draft.participantOrder],
        currentRoundSubmittedUserIds: [],
        currentRoundSubmissions: {},
      },
    };
  }

  if (isRoundComplete) {
    return {
      ok: true,
      draft: {
        ...draft,
        currentRound: draft.currentRound + 1,
        picksByParticipant: nextPicks,
        currentRoundAcceptedUserIds: [],
        currentRoundSubmittedUserIds: [],
        currentRoundSubmissions: {},
      },
    };
  }

  return {
    ok: true,
    draft: {
      ...draft,
      picksByParticipant: nextPicks,
      currentRoundAcceptedUserIds: acceptedUserIds,
      currentRoundSubmittedUserIds: [],
      currentRoundSubmissions: {},
    },
  };
}
