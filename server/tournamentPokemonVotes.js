import crypto from 'node:crypto';

function isAllowed(regulation, pokemonId) {
  return regulation.ruleType === 'only_selected'
    ? regulation.allowedPokemonIds.includes(pokemonId)
    : !regulation.bannedPokemonIds.includes(pokemonId);
}

function canVote(tournament) {
  return tournament.status === 'inscricoes_abertas' &&
    (tournament.format !== 'snake_draft' || tournament.draft?.status === 'not_started') &&
    (tournament.format !== 'pokemon_auction' || tournament.pokemonAuction?.status === 'not_started');
}

function applyOverrides(tournament) {
  const regulation = tournament.regulationSnapshot;
  for (const [id, action] of Object.entries(tournament.pokemonVoteOverrides ?? {})) {
    const pokemonId = Number(id);
    if (regulation.ruleType === 'only_selected') {
      regulation.allowedPokemonIds = regulation.allowedPokemonIds.filter((value) => value !== pokemonId);
      if (action === 'unban') regulation.allowedPokemonIds.push(pokemonId);
    } else {
      regulation.bannedPokemonIds = regulation.bannedPokemonIds.filter((value) => value !== pokemonId);
      if (action === 'ban') regulation.bannedPokemonIds.push(pokemonId);
    }
  }
}

function invalidateTeams(tournament) {
  for (const participant of tournament.participants) {
    if (participant.teamSnapshot?.members?.some(
      (member) => member && !isAllowed(tournament.regulationSnapshot, member.pokemonId)
    )) {
      participant.teamStatus = 'pending';
    }
  }
}

export function hasInvalidPokemonVoteTeams(tournament) {
  if (Object.keys(tournament.pokemonVoteOverrides ?? {}).length === 0) return false;
  return tournament.participants.some((participant) =>
    participant.teamSnapshot?.members?.some(
      (member) => member && !isAllowed(tournament.regulationSnapshot, member.pokemonId)
    )
  );
}

export function mergeTournamentVotes(incoming, existing) {
  const tournament = {
    ...incoming,
    pokemonBanProposals: structuredClone(existing?.pokemonBanProposals ?? []),
    pokemonVoteOverrides: { ...(existing?.pokemonVoteOverrides ?? {}) },
    regulationSnapshot: structuredClone(incoming.regulationSnapshot),
  };
  applyOverrides(tournament);
  const participantIds = new Set(tournament.participants.map((participant) => participant.userId));
  for (const proposal of tournament.pokemonBanProposals) {
    if (proposal.status !== 'open') continue;
    const sameParticipants = proposal.eligibleUserIds.length === participantIds.size &&
      proposal.eligibleUserIds.every((userId) => participantIds.has(userId));
    const regulationChanged =
      isAllowed(tournament.regulationSnapshot, proposal.pokemonId) !== (proposal.action === 'ban');
    if (!canVote(tournament) || !sameParticipants || regulationChanged) {
      proposal.status = 'cancelled';
      proposal.cancellationReason = !canVote(tournament)
        ? 'tournament_started'
        : !sameParticipants
          ? 'participants_changed'
          : 'regulation_changed';
      proposal.closedAt = new Date().toISOString();
    }
  }
  if (Object.keys(tournament.pokemonVoteOverrides).length > 0) invalidateTeams(tournament);
  return tournament;
}

export function cancelOpenPokemonVotes(tournament, cancellationReason = 'tournament_started') {
  const now = new Date().toISOString();
  for (const proposal of tournament.pokemonBanProposals ?? []) {
    if (proposal.status === 'open') {
      proposal.status = 'cancelled';
      proposal.cancellationReason = cancellationReason;
      proposal.closedAt = now;
    }
  }
}

export function proposePokemonVote(tournament, userId, pokemonId, action) {
  if (!canVote(tournament)) {
    return { ok: false, status: 409, error: 'As propostas só podem ser criadas antes do início do campeonato, draft ou leilão.' };
  }
  const participants = tournament.participants ?? [];
  if (!participants.some((participant) => participant.userId === userId)) {
    return { ok: false, status: 403, error: 'Somente participantes inscritos podem criar propostas.' };
  }
  if (participants.length < 2) {
    return { ok: false, status: 400, error: 'São necessários pelo menos dois participantes para uma votação.' };
  }
  if (!Number.isSafeInteger(pokemonId) || pokemonId < 1 || !['ban', 'unban'].includes(action)) {
    return { ok: false, status: 400, error: 'Pokémon ou tipo de proposta inválido.' };
  }
  if (isAllowed(tournament.regulationSnapshot, pokemonId) !== (action === 'ban')) {
    return { ok: false, status: 409, error: 'O Pokémon já está nessa situação na regulação.' };
  }
  tournament.pokemonBanProposals ??= [];
  if (tournament.pokemonBanProposals.some((proposal) => proposal.pokemonId === pokemonId && proposal.status === 'open')) {
    return { ok: false, status: 409, error: 'Já existe uma proposta aberta para este Pokémon.' };
  }
  const now = new Date().toISOString();
  tournament.pokemonBanProposals.unshift({
    id: crypto.randomUUID(),
    pokemonId,
    action,
    proposedByUserId: userId,
    eligibleUserIds: participants.map((participant) => participant.userId),
    votes: {},
    status: 'open',
    createdAt: now,
  });
  tournament.updatedAt = now;
  return { ok: true, tournament };
}

export function castPokemonVote(tournament, userId, proposalId, choice) {
  const proposal = (tournament.pokemonBanProposals ?? []).find((item) => item.id === proposalId);
  if (!proposal || proposal.status !== 'open' || !canVote(tournament)) {
    return { ok: false, status: 409, error: 'Esta votação não está aberta.' };
  }
  if (!proposal.eligibleUserIds.includes(userId) || !tournament.participants.some((participant) => participant.userId === userId)) {
    return { ok: false, status: 403, error: 'Somente participantes desta votação podem votar.' };
  }
  if (choice !== 'yes' && choice !== 'no') {
    return { ok: false, status: 400, error: 'Voto inválido.' };
  }
  if (Object.hasOwn(proposal.votes, userId)) {
    return { ok: false, status: 409, error: 'Você já votou nesta proposta.' };
  }
  const participantIds = new Set(tournament.participants.map((participant) => participant.userId));
  if (participantIds.size !== proposal.eligibleUserIds.length || !proposal.eligibleUserIds.every((id) => participantIds.has(id))) {
    return { ok: false, status: 409, error: 'Os participantes mudaram; esta votação precisa ser recriada.' };
  }
  if (isAllowed(tournament.regulationSnapshot, proposal.pokemonId) !== (proposal.action === 'ban')) {
    return { ok: false, status: 409, error: 'A situação do Pokémon mudou; esta votação precisa ser recriada.' };
  }

  proposal.votes[userId] = choice;
  const yes = Object.values(proposal.votes).filter((vote) => vote === 'yes').length;
  const no = Object.values(proposal.votes).filter((vote) => vote === 'no').length;
  const majority = Math.floor(proposal.eligibleUserIds.length / 2) + 1;
  const now = new Date().toISOString();
  if (yes >= majority) {
    proposal.status = 'approved';
    proposal.closedAt = now;
    tournament.pokemonVoteOverrides ??= {};
    tournament.pokemonVoteOverrides[proposal.pokemonId] = proposal.action;
    applyOverrides(tournament);
    tournament.regulationSnapshot.updatedAt = now;
    invalidateTeams(tournament);
  } else if (no > proposal.eligibleUserIds.length - majority) {
    proposal.status = 'rejected';
    proposal.closedAt = now;
  }
  tournament.updatedAt = now;
  return { ok: true, tournament };
}
