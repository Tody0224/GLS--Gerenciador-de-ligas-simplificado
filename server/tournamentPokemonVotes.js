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

function updateProposalParticipants(proposal, participantIds) {
  proposal.eligibleUserIds = [...participantIds];
  proposal.votes = Object.fromEntries(
    Object.entries(proposal.votes).filter(([userId]) => participantIds.has(userId))
  );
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
    pokemonVoteOverrideVersions: { ...(existing?.pokemonVoteOverrideVersions ?? {}) },
    regulationSnapshot: structuredClone(incoming.regulationSnapshot),
  };
  applyOverrides(tournament);
  const participantIds = new Set(tournament.participants.map((participant) => participant.userId));
  for (const proposal of tournament.pokemonBanProposals) {
    if (proposal.status !== 'open') continue;
    const regulationChanged =
      isAllowed(tournament.regulationSnapshot, proposal.pokemonId) !== (proposal.action === 'ban');
    if (!canVote(tournament) || regulationChanged) {
      proposal.status = 'cancelled';
      proposal.cancellationReason = !canVote(tournament)
        ? 'tournament_started'
        : 'regulation_changed';
      proposal.closedAt = new Date().toISOString();
    } else {
      updateProposalParticipants(proposal, participantIds);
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
  const participantIds = new Set(tournament.participants.map((participant) => participant.userId));
  if (!participantIds.has(userId)) {
    return { ok: false, status: 403, error: 'Somente participantes desta votação podem votar.' };
  }
  if (choice !== 'yes' && choice !== 'no') {
    return { ok: false, status: 400, error: 'Voto inválido.' };
  }
  updateProposalParticipants(proposal, participantIds);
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
    tournament.pokemonVoteOverrideVersions ??= {};
    const previousVersion = tournament.pokemonVoteOverrideVersions[proposal.pokemonId];
    const previousTime = previousVersion ? Date.parse(previousVersion.split('|')[0]) : 0;
    const versionTime = Math.max(Date.now(), Number.isFinite(previousTime) ? previousTime + 1 : 0);
    tournament.pokemonVoteOverrideVersions[proposal.pokemonId] = `${new Date(versionTime).toISOString()}|${proposal.id}`;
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

export function clearPokemonVoteHistory(tournament, userId) {
  if (tournament.organizerUserId !== userId) {
    return { ok: false, status: 403, error: 'Somente o organizador pode apagar o histórico de propostas.' };
  }
  tournament.pokemonBanProposals = (tournament.pokemonBanProposals ?? [])
    .filter((proposal) => proposal.status === 'open');
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

export function deletePokemonVote(tournament, userId, proposalId) {
  if (tournament.organizerUserId !== userId) {
    return { ok: false, status: 403, error: 'Somente o organizador pode excluir propostas.' };
  }
  const proposals = tournament.pokemonBanProposals ?? [];
  if (!proposals.some((proposal) => proposal.id === proposalId)) {
    return { ok: false, status: 404, error: 'Proposta não encontrada.' };
  }
  tournament.pokemonBanProposals = proposals.filter((proposal) => proposal.id !== proposalId);
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

export function cancelPokemonVote(tournament, userId, proposalId) {
  const proposal = (tournament.pokemonBanProposals ?? []).find((item) => item.id === proposalId);
  if (!proposal) return { ok: false, status: 404, error: 'Proposta não encontrada.' };
  if (proposal.proposedByUserId !== userId) {
    return { ok: false, status: 403, error: 'Somente quem criou a proposta pode cancelá-la.' };
  }
  if (proposal.status !== 'open') {
    return { ok: false, status: 409, error: 'Somente propostas abertas podem ser canceladas.' };
  }
  const now = new Date().toISOString();
  proposal.status = 'cancelled';
  proposal.cancellationReason = 'proposer_cancelled';
  proposal.closedAt = now;
  tournament.updatedAt = now;
  return { ok: true, tournament };
}

function sanitizePokemonIdArray(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const unique = new Set();
  for (const val of rawIds) {
    const id = Number(val);
    if (Number.isSafeInteger(id) && id > 0) {
      unique.add(id);
    }
  }
  return Array.from(unique);
}

export function applyOrganizerRegulationUpdate(tournament, organizerUserId, nextRegulation) {
  if (tournament.organizerUserId !== organizerUserId) {
    return {
      ok: false,
      status: 403,
      error: 'Somente o organizador pode editar a regulação do campeonato.',
    };
  }
  if (!canVote(tournament)) {
    return {
      ok: false,
      status: 409,
      error: 'A regulação só pode ser editada antes do início do campeonato, draft ou leilão.',
    };
  }
  if (!nextRegulation || typeof nextRegulation !== 'object') {
    return { ok: false, status: 400, error: 'Dados da regulação inválidos.' };
  }

  const base = tournament.regulationSnapshot ?? {};
  const trimmedName =
    typeof nextRegulation.name === 'string' ? nextRegulation.name.trim() : base.name;
  if (!trimmedName || trimmedName.length > 120) {
    return {
      ok: false,
      status: 400,
      error: 'Informe um nome válido para a regulação (1 a 120 caracteres).',
    };
  }

  const battleFormat =
    nextRegulation.battleFormat === 'singles' || nextRegulation.battleFormat === 'doubles'
      ? nextRegulation.battleFormat
      : base.battleFormat ?? 'doubles';

  const ruleType =
    nextRegulation.ruleType === 'only_selected' ||
    nextRegulation.ruleType === 'allow_all_except_banned'
      ? nextRegulation.ruleType
      : base.ruleType ?? 'allow_all_except_banned';

  const generation =
    Number.isInteger(nextRegulation.generation) &&
    nextRegulation.generation >= 1 &&
    nextRegulation.generation <= 9
      ? nextRegulation.generation
      : base.generation ?? 9;

  const versionGroup =
    typeof nextRegulation.versionGroup === 'string' && nextRegulation.versionGroup.trim()
      ? nextRegulation.versionGroup.trim()
      : base.versionGroup ?? 'scarlet-violet';

  const description =
    typeof nextRegulation.description === 'string'
      ? nextRegulation.description.trim()
      : base.description ?? '';

  const now = new Date().toISOString();
  const updatedSnapshot = {
    ...base,
    id: base.id || nextRegulation.id || crypto.randomUUID(),
    name: trimmedName,
    description,
    generation,
    versionGroup,
    battleFormat,
    ruleType,
    allowedPokemonIds: sanitizePokemonIdArray(
      nextRegulation.allowedPokemonIds ?? base.allowedPokemonIds
    ),
    bannedPokemonIds: sanitizePokemonIdArray(
      nextRegulation.bannedPokemonIds ?? base.bannedPokemonIds
    ),
    updatedAt: now,
  };

  tournament.regulationSnapshot = updatedSnapshot;

  if (tournament.pokemonVoteOverrides) {
    for (const [idStr, action] of Object.entries(tournament.pokemonVoteOverrides)) {
      const pid = Number(idStr);
      const allowedNow = isAllowed(updatedSnapshot, pid);
      const stillMatchesOverride = action === 'ban' ? !allowedNow : allowedNow;
      if (!stillMatchesOverride) {
        delete tournament.pokemonVoteOverrides[idStr];
        if (tournament.pokemonVoteOverrideVersions) {
          delete tournament.pokemonVoteOverrideVersions[idStr];
        }
      }
    }
  }

  for (const proposal of tournament.pokemonBanProposals ?? []) {
    if (proposal.status !== 'open') continue;
    const regulationChanged =
      isAllowed(updatedSnapshot, proposal.pokemonId) !== (proposal.action === 'ban');
    if (regulationChanged) {
      proposal.status = 'cancelled';
      proposal.cancellationReason = 'regulation_changed';
      proposal.closedAt = now;
    }
  }

  invalidateTeams(tournament);
  tournament.updatedAt = now;
  return { ok: true, tournament };
}

