import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Tournament } from '../../../domain/models/tournament';
import { PokemonBanVotingPanel } from './PokemonBanVotingPanel';

describe('PokemonBanVotingPanel', () => {
  it('separates open and historical ban and unban suggestions into columns', () => {
    const proposal = {
      proposedByUserId: 'player', eligibleUserIds: ['player'], votes: {},
      createdAt: '2026-01-01T00:00:00Z',
    };
    const tournament: Tournament = {
      id: 't', name: 'Teste', description: '', maxParticipants: 8,
      organizerUserId: 'owner', organizerUsername: 'Organizador', status: 'inscricoes_abertas',
      inviteCode: 'PK-TEST', seriesFormat: 'MD1', topCutSize: 2, totalSwissRounds: 3,
      currentSwissRound: 0, participants: [], matches: [], championUserId: null,
      createdAt: proposal.createdAt, updatedAt: proposal.createdAt,
      regulationSnapshot: {
        id: 'reg', name: 'Regulação', description: '', generation: 9, versionGroup: 'scarlet-violet',
        battleFormat: 'doubles', ruleType: 'allow_all_except_banned', allowedPokemonIds: [],
        bannedPokemonIds: [], updatedAt: proposal.createdAt,
      },
      pokemonBanProposals: [
        { ...proposal, id: 'unban-open', pokemonId: 2, action: 'unban', status: 'open' },
        { ...proposal, id: 'ban-open', pokemonId: 1, action: 'ban', status: 'open' },
        { ...proposal, id: 'unban-closed', pokemonId: 4, action: 'unban', status: 'rejected' },
        { ...proposal, id: 'ban-closed', pokemonId: 3, action: 'ban', status: 'approved' },
      ],
    };
    const client = new QueryClient();
    client.setQueryData(['pokemon-index', 'catalog-v2'], []);
    const action = vi.fn().mockResolvedValue({ ok: true });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <PokemonBanVotingPanel
          tournament={tournament} currentUserId="owner" isOrganizer
          onPropose={action} onVote={action} onDelete={action} onCancel={action} onClearHistory={action}
        />
      </QueryClientProvider>
    );
    const open = html.slice(html.indexOf('Votações abertas'), html.indexOf('Histórico de propostas'));
    const history = html.slice(html.indexOf('Histórico de propostas'));
    for (const [section, banId, unbanId] of [[open, '1', '2'], [history, '3', '4']]) {
      expect(section).toContain('sm:grid-cols-2');
      expect(section.indexOf('Banimentos')).toBeLessThan(section.indexOf(`Pokémon #${banId}`));
      expect(section.indexOf(`Pokémon #${banId}`)).toBeLessThan(section.indexOf('Desbanimentos'));
      expect(section.indexOf('Desbanimentos')).toBeLessThan(section.indexOf(`Pokémon #${unbanId}`));
    }
  });
});
