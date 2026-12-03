import { describe, expect, it } from 'vitest';
import { Regulation } from '../models/regulation';
import {
  createPokemonAuctionState,
  nominatePokemon,
  placePokemonAuctionBid,
  resolvePokemonAuctionLot,
  startPokemonAuction,
  validateMatchPokemonLineup,
} from './pokemonAuction';

const regulation: Regulation = {
  id: 'auction-test',
  name: 'Regulação de teste',
  description: '',
  generation: 9,
  versionGroup: 'scarlet-violet',
  battleFormat: 'doubles',
  ruleType: 'only_selected',
  allowedPokemonIds: Array.from({ length: 30 }, (_, index) => index + 1),
  bannedPokemonIds: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function startAuction(budget = 100) {
  const initial = createPokemonAuctionState(budget, 2, 30);
  const result = startPokemonAuction(
    initial,
    ['player-a', 'player-b'],
    regulation.allowedPokemonIds
  );
  if (!result.ok) throw new Error(result.error);
  return result.auction;
}

describe('Leilão de Pokémon', () => {
  it('restarts the timer on valid bids and charges only the winner after expiry', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    let auction = startAuction();
    const nomination = nominatePokemon(auction, regulation, 'player-a', 1, 5, now);
    expect(nomination.ok).toBe(true);
    if (!nomination.ok) return;
    auction = nomination.auction;
    const originalCloseTime = Date.parse(auction.lots[0].closesAt);

    const bid = placePokemonAuctionBid(auction, regulation, 'player-b', 7, now + 10_000);
    expect(bid.ok).toBe(true);
    if (!bid.ok) return;
    auction = bid.auction;
    expect(Date.parse(auction.lots[0].closesAt)).toBe(originalCloseTime + 10_000);

    const resolved = resolvePokemonAuctionLot(auction, originalCloseTime + 10_000);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.auction.rosters['player-b']).toEqual([1]);
    expect(resolved.auction.balances['player-b']).toBe(93);
    expect(resolved.auction.lots[0]).toMatchObject({
      status: 'sold',
      winnerUserId: 'player-b',
      finalPrice: 7,
    });
  });

  it('awards the lot to its nominator at the opening bid when nobody raises', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    const nomination = nominatePokemon(
      startAuction(),
      regulation,
      'player-a',
      1,
      5,
      now
    );
    expect(nomination.ok).toBe(true);
    if (!nomination.ok) return;

    const resolved = resolvePokemonAuctionLot(nomination.auction, now + 30_000);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.auction.rosters['player-a']).toEqual([1]);
    expect(resolved.auction.balances['player-a']).toBe(95);
    expect(resolved.auction.currentNominatorUserId).toBe('player-b');
  });

  it('rejects bids below the increment and bids that consume the minimum roster reserve', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    const nomination = nominatePokemon(
      startAuction(10),
      regulation,
      'player-a',
      1,
      1,
      now
    );
    expect(nomination.ok).toBe(true);
    if (!nomination.ok) return;

    expect(
      placePokemonAuctionBid(nomination.auction, regulation, 'player-b', 2, now + 1_000)
    ).toMatchObject({ ok: false, error: 'O lance deve ser de pelo menos 3 créditos.' });
    expect(
      placePokemonAuctionBid(nomination.auction, regulation, 'player-b', 3, now + 1_000)
    ).toMatchObject({
      ok: false,
      error: 'Seu saldo não cobre esse lance e a reserva mínima para completar o elenco.',
    });
  });

  it('enforces nomination turn order, prevents duplicate nominations, and blocks self-outbids', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    const auction = startAuction();

    expect(
      nominatePokemon(auction, regulation, 'player-b', 1, 2, now)
    ).toMatchObject({ ok: false });

    const firstNomination = nominatePokemon(auction, regulation, 'player-a', 1, 2, now);
    expect(firstNomination.ok).toBe(true);
    if (!firstNomination.ok) return;

    expect(
      placePokemonAuctionBid(firstNomination.auction, regulation, 'player-a', 4, now + 1_000)
    ).toMatchObject({ ok: false });

    const resolved = resolvePokemonAuctionLot(firstNomination.auction, now + 30_000);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;

    expect(
      nominatePokemon(resolved.auction, regulation, 'player-b', 1, 2, now + 31_000)
    ).toMatchObject({ ok: false });
  });

  it('completes the auction automatically once every trainer reaches a 10-Pokémon roster', () => {
    let now = Date.parse('2026-01-01T00:00:00.000Z');
    let auction = startAuction(100);

    for (let index = 0; index < 20; index += 1) {
      const nominator = auction.currentNominatorUserId!;
      const pokemonId = index + 1;
      const nom = nominatePokemon(auction, regulation, nominator, pokemonId, 1, now);
      expect(nom.ok).toBe(true);
      if (!nom.ok) return;
      now += 31_000;
      const res = resolvePokemonAuctionLot(nom.auction, now);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      auction = res.auction;
    }

    expect(auction.status).toBe('completed');
    expect(auction.currentNominatorUserId).toBeNull();
    expect(auction.rosters['player-a']).toHaveLength(10);
    expect(auction.rosters['player-b']).toHaveLength(10);
    expect(auction.balances['player-a']).toBe(90);
    expect(auction.balances['player-b']).toBe(90);
  });

  it('requires exactly six roster Pokémon and four active Pokémon selected from those six', () => {
    const roster = Array.from({ length: 10 }, (_, index) => index + 1);
    expect(
      validateMatchPokemonLineup(roster, [1, 2, 3, 4, 5, 6], [1, 2, 3, 4]).ok
    ).toBe(true);
    expect(
      validateMatchPokemonLineup(roster, [1, 2, 3, 4, 5], [1, 2, 3, 4])
    ).toMatchObject({ ok: false });
    expect(
      validateMatchPokemonLineup(roster, [1, 2, 3, 4, 5, 6], [1, 2, 3, 7])
    ).toMatchObject({ ok: false });
    expect(
      validateMatchPokemonLineup(roster, [1, 2, 3, 4, 5, 11], [1, 2, 3, 4])
    ).toMatchObject({ ok: false });
  });
});
