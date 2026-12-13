import { describe, expect, it } from 'vitest';
import {
  applyOrganizerRegulationUpdate,
  cancelOpenPokemonVotes,
  cancelPokemonVote,
  castPokemonVote,
  clearPokemonVoteHistory,
  deletePokemonVote,
  mergeTournamentVotes,
  proposePokemonVote,
} from './tournamentPokemonVotes.js';

function tournament(ruleType = 'allow_all_except_banned') {
  return {
    status: 'inscricoes_abertas',
    format: 'standard',
    organizerUserId: 'owner',
    regulationSnapshot: { ruleType, allowedPokemonIds: [25], bannedPokemonIds: [], updatedAt: '' },
    participants: [
      { userId: 'a', teamStatus: 'submitted', teamSnapshot: { members: [{ pokemonId: 25 }] } },
      { userId: 'b', teamStatus: 'submitted', teamSnapshot: { members: [{ pokemonId: 6 }] } },
      { userId: 'c', teamStatus: 'pending', teamSnapshot: null },
    ],
  };
}

describe('votação de Pokémon no campeonato', () => {
  it('aprova pela maioria e invalida equipes que usam o Pokémon banido', () => {
    const t = tournament();
    expect(proposePokemonVote(t, 'a', 25, 'ban').ok).toBe(true);
    const proposal = t.pokemonBanProposals[0];
    expect(castPokemonVote(t, 'a', proposal.id, 'yes').ok).toBe(true);
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([]);
    expect(castPokemonVote(t, 'b', proposal.id, 'yes').ok).toBe(true);
    expect(proposal.status).toBe('approved');
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([25]);
    expect(t.participants[0].teamStatus).toBe('pending');
    expect(t.participants[1].teamStatus).toBe('submitted');
    expect(castPokemonVote(t, 'c', proposal.id, 'no').ok).toBe(false);
  });

  it('permite mudar o voto enquanto aberta e conta apenas o voto mais recente', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    expect(castPokemonVote(t, 'a', proposal.id, 'yes').ok).toBe(true);
    expect(castPokemonVote(t, 'a', proposal.id, 'no').ok).toBe(true);
    expect(proposal.votes).toEqual({ a: 'no' });
    expect(castPokemonVote(t, 'b', proposal.id, 'yes').ok).toBe(true);
    expect(proposal.status).toBe('open');
    expect(castPokemonVote(t, 'a', proposal.id, 'yes').ok).toBe(true);
    expect(proposal.status).toBe('approved');
    expect(castPokemonVote(t, 'a', proposal.id, 'no').status).toBe(409);
  });

  it('permite cancelar apenas a própria proposta aberta e mantém o histórico', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    expect(cancelPokemonVote(t, 'b', proposal.id).status).toBe(403);
    expect(cancelPokemonVote(t, 'a', proposal.id).ok).toBe(true);
    expect(proposal.status).toBe('cancelled');
    expect(proposal.cancellationReason).toBe('proposer_cancelled');
    expect(proposal.closedAt).toBeTruthy();
    expect(cancelPokemonVote(t, 'a', proposal.id).status).toBe(409);
    expect(castPokemonVote(t, 'b', proposal.id, 'yes').status).toBe(409);
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([]);
    expect(proposePokemonVote(t, 'a', 25, 'ban').ok).toBe(true);
  });

  it('permite apenas ao organizador excluir propostas sem reverter decisões aprovadas', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    castPokemonVote(t, 'a', proposal.id, 'yes');
    castPokemonVote(t, 'b', proposal.id, 'yes');
    expect(deletePokemonVote(t, 'a', proposal.id).status).toBe(403);
    expect(deletePokemonVote(t, 'owner', proposal.id).ok).toBe(true);
    expect(t.pokemonBanProposals).toEqual([]);
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([25]);
    expect(t.pokemonVoteOverrides[25]).toBe('ban');
    expect(deletePokemonVote(t, 'owner', proposal.id).status).toBe(404);
  });

  it('rejeita quando não há mais votos suficientes para aprovar', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    castPokemonVote(t, 'a', proposal.id, 'no');
    castPokemonVote(t, 'b', proposal.id, 'no');
    expect(proposal.status).toBe('rejected');
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([]);
  });

  it('desbane também em regulações de lista permitida', () => {
    const t = tournament('only_selected');
    expect(proposePokemonVote(t, 'a', 6, 'unban').ok).toBe(true);
    const proposal = t.pokemonBanProposals[0];
    castPokemonVote(t, 'a', proposal.id, 'yes');
    castPokemonVote(t, 'c', proposal.id, 'yes');
    expect(t.regulationSnapshot.allowedPokemonIds).toEqual([25, 6]);
    expect(proposal.status).toBe('approved');
  });

  it('preserva decisões em atualizações antigas e atualiza inscritos de propostas abertas', () => {
    const t = tournament();
    const old = structuredClone(t);
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    castPokemonVote(t, 'a', proposal.id, 'yes');
    castPokemonVote(t, 'b', proposal.id, 'yes');
    proposePokemonVote(t, 'a', 6, 'ban');
    old.participants.pop();
    const merged = mergeTournamentVotes(old, t);
    expect(merged.regulationSnapshot.bannedPokemonIds).toEqual([25]);
    expect(merged.participants[0].teamStatus).toBe('pending');
    expect(merged.pokemonBanProposals.find((p) => p.pokemonId === 6).status).toBe('open');
    expect(merged.pokemonBanProposals.find((p) => p.pokemonId === 6).eligibleUserIds).toEqual(['a', 'b']);
    expect(merged.pokemonBanProposals.find((p) => p.pokemonId === 25).status).toBe('approved');
  });

  it('mantém a proposta quando alguém novo entra e recalcula a maioria', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const proposal = t.pokemonBanProposals[0];
    castPokemonVote(t, 'a', proposal.id, 'yes');

    const incoming = structuredClone(t);
    incoming.participants.push({
      userId: 'd', teamStatus: 'pending', teamSnapshot: null,
    });
    const merged = mergeTournamentVotes(incoming, t);
    const mergedProposal = merged.pokemonBanProposals[0];

    expect(mergedProposal.status).toBe('open');
    expect(mergedProposal.eligibleUserIds).toEqual(['a', 'b', 'c', 'd']);
    expect(Object.keys(mergedProposal.votes)).toEqual(['a']);
    expect(castPokemonVote(merged, 'b', mergedProposal.id, 'yes').ok).toBe(true);
    expect(mergedProposal.status).toBe('open');
    expect(castPokemonVote(merged, 'd', mergedProposal.id, 'yes').ok).toBe(true);
    expect(mergedProposal.status).toBe('approved');
    expect(merged.regulationSnapshot.bannedPokemonIds).toEqual([25]);
  });

  it('permite ao organizador limpar apenas o histórico, preservando propostas abertas', () => {
    const t = tournament();
    proposePokemonVote(t, 'a', 25, 'ban');
    const openProposal = t.pokemonBanProposals[0];
    const closedProposal = { ...openProposal, id: 'closed', status: 'rejected' };
    t.pokemonBanProposals.push(closedProposal);

    expect(clearPokemonVoteHistory(t, 'not-owner').status).toBe(403);
    expect(clearPokemonVoteHistory(t, 'owner').ok).toBe(true);
    expect(t.pokemonBanProposals).toEqual([openProposal]);
  });

  it('impede terceiros, propostas duplicadas, estados inválidos e votos após início', () => {
    const t = tournament();
    expect(proposePokemonVote(t, 'outside', 25, 'ban').status).toBe(403);
    expect(proposePokemonVote(t, 'a', 25, 'unban').status).toBe(409);
    expect(proposePokemonVote(t, 'a', 25, 'ban').ok).toBe(true);
    expect(proposePokemonVote(t, 'b', 25, 'ban').status).toBe(409);
    const proposal = t.pokemonBanProposals[0];
    expect(castPokemonVote(t, 'outside', proposal.id, 'yes').status).toBe(403);
    expect(castPokemonVote(t, 'a', proposal.id, 'invalid').status).toBe(400);
    cancelOpenPokemonVotes(t);
    expect(proposal.status).toBe('cancelled');
    expect(proposal.cancellationReason).toBe('tournament_started');
    expect(castPokemonVote(t, 'a', proposal.id, 'yes').status).toBe(409);
    t.status = 'suico_em_andamento';
    expect(proposePokemonVote(t, 'a', 6, 'ban').status).toBe(409);
  });

  it('permite apenas ao organizador editar e banir Pokémon na regulação antes do início', () => {
    const t = tournament();
    t.pokemonVoteOverrides = { 25: 'unban', 6: 'ban' };
    t.pokemonVoteOverrideVersions = { 25: 1, 6: 1 };
    proposePokemonVote(t, 'a', 25, 'ban');
    proposePokemonVote(t, 'a', 150, 'ban');

    expect(
      applyOrganizerRegulationUpdate(t, 'a', {
        ...t.regulationSnapshot,
        bannedPokemonIds: [25],
      }).status
    ).toBe(403);

    expect(
      applyOrganizerRegulationUpdate(t, 'owner', {
        ...t.regulationSnapshot,
        name: '   ',
      }).status
    ).toBe(400);

    const updated = applyOrganizerRegulationUpdate(t, 'owner', {
      ...t.regulationSnapshot,
      name: 'Regulação Editada',
      battleFormat: 'singles',
      bannedPokemonIds: [25, 25, 6],
    });
    expect(updated.ok).toBe(true);
    expect(t.regulationSnapshot.name).toBe('Regulação Editada');
    expect(t.regulationSnapshot.battleFormat).toBe('singles');
    expect(t.regulationSnapshot.bannedPokemonIds).toEqual([25, 6]);
    expect(t.participants[0].teamStatus).toBe('pending');
    expect(t.participants[1].teamStatus).toBe('pending');
    expect(t.pokemonVoteOverrides).toEqual({ 6: 'ban' });
    expect(t.pokemonVoteOverrideVersions).toEqual({ 6: 1 });

    const pikachuProposal = t.pokemonBanProposals.find((p) => p.pokemonId === 25);
    const mewtwoProposal = t.pokemonBanProposals.find((p) => p.pokemonId === 150);
    expect(pikachuProposal.status).toBe('cancelled');
    expect(pikachuProposal.cancellationReason).toBe('regulation_changed');
    expect(mewtwoProposal.status).toBe('open');

    t.status = 'suico_em_andamento';
    expect(
      applyOrganizerRegulationUpdate(t, 'owner', {
        ...t.regulationSnapshot,
        bannedPokemonIds: [],
      }).status
    ).toBe(409);
  });
});
