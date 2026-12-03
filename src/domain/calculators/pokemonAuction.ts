import { Regulation } from '../models/regulation';
import {
  MatchPokemonLineup,
  PokemonAuctionLot,
  PokemonAuctionState,
} from '../models/tournament';
import { isPokemonAllowedInRegulation } from '../validators/regulationValidator';

export const POKEMON_AUCTION_ROSTER_SIZE = 10;
export const POKEMON_AUCTION_SELECTION_COUNT = 6;
export const POKEMON_AUCTION_FIELD_COUNT = 4;
export const POKEMON_AUCTION_DEFAULT_BUDGET = 1000;
export const POKEMON_AUCTION_DEFAULT_INCREMENT = 1;
export const POKEMON_AUCTION_DEFAULT_DURATION_SECONDS = 60;

export type PokemonAuctionResult =
  | { ok: true; auction: PokemonAuctionState }
  | { ok: false; error: string };

export type PokemonAuctionLineupResult =
  | { ok: true; lineup: MatchPokemonLineup }
  | { ok: false; error: string };

export function createPokemonAuctionState(
  initialBudget = POKEMON_AUCTION_DEFAULT_BUDGET,
  minBidIncrement = POKEMON_AUCTION_DEFAULT_INCREMENT,
  durationSeconds = POKEMON_AUCTION_DEFAULT_DURATION_SECONDS
): PokemonAuctionState {
  return {
    status: 'not_started',
    rosterSize: POKEMON_AUCTION_ROSTER_SIZE,
    selectionCount: POKEMON_AUCTION_SELECTION_COUNT,
    fieldCount: POKEMON_AUCTION_FIELD_COUNT,
    initialBudget,
    minBidIncrement,
    durationSeconds,
    currentRound: 1,
    participantOrder: [],
    nominatedUserIds: [],
    currentNominatorUserId: null,
    eligiblePokemonIds: [],
    rosters: {},
    balances: {},
    lots: [],
    activeLotId: null,
  };
}

export function startPokemonAuction(
  auction: PokemonAuctionState,
  participantOrder: string[],
  eligiblePokemonIds: number[]
): PokemonAuctionResult {
  if (auction.status !== 'not_started') {
    return { ok: false, error: 'O leilão já foi iniciado ou concluído.' };
  }
  if (new Set(participantOrder).size !== participantOrder.length || participantOrder.length < 2) {
    return { ok: false, error: 'São necessários pelo menos 2 participantes únicos.' };
  }
  if (
    !Number.isInteger(auction.initialBudget) ||
    auction.initialBudget < auction.rosterSize ||
    !Number.isInteger(auction.minBidIncrement) ||
    auction.minBidIncrement < 1 ||
    !Number.isInteger(auction.durationSeconds) ||
    auction.durationSeconds < 10 ||
    auction.durationSeconds > 3600
  ) {
    return { ok: false, error: 'As configurações de saldo, incremento ou duração são inválidas.' };
  }

  const eligibleIds = [...new Set(eligiblePokemonIds)];
  if (
    eligibleIds.some((pokemonId) => !Number.isInteger(pokemonId) || pokemonId < 1) ||
    eligibleIds.length < participantOrder.length * auction.rosterSize
  ) {
    return {
      ok: false,
      error: 'A regulação não possui Pokémon suficientes para todos os elencos.',
    };
  }

  return {
    ok: true,
    auction: {
      ...auction,
      status: 'in_progress',
      currentRound: 1,
      participantOrder: [...participantOrder],
      nominatedUserIds: [],
      currentNominatorUserId: participantOrder[0],
      eligiblePokemonIds: eligibleIds,
      rosters: Object.fromEntries(participantOrder.map((userId) => [userId, []])),
      balances: Object.fromEntries(
        participantOrder.map((userId) => [userId, auction.initialBudget])
      ),
      lots: [],
      activeLotId: null,
    },
  };
}

function isAffordable(
  auction: PokemonAuctionState,
  userId: string,
  amount: number
): boolean {
  const balance = auction.balances[userId] ?? 0;
  const ownedCount = auction.rosters[userId]?.length ?? 0;
  const slotsAfterWin = auction.rosterSize - ownedCount - 1;
  return slotsAfterWin >= 0 && amount + slotsAfterWin <= balance;
}

export function nominatePokemon(
  auction: PokemonAuctionState,
  regulation: Regulation,
  userId: string,
  pokemonId: number,
  openingBid: number,
  now = Date.now()
): PokemonAuctionResult {
  if (auction.status !== 'in_progress') {
    return { ok: false, error: 'O leilão não está em andamento.' };
  }
  if (auction.activeLotId) {
    return { ok: false, error: 'Aguarde o leilão atual terminar antes de indicar outro Pokémon.' };
  }
  if (auction.currentNominatorUserId !== userId) {
    return { ok: false, error: 'Ainda não é sua vez de indicar um Pokémon.' };
  }
  if (!auction.eligiblePokemonIds.includes(pokemonId) ||
      !isPokemonAllowedInRegulation(pokemonId, regulation)) {
    return { ok: false, error: 'Este Pokémon não está disponível na regulação.' };
  }
  if (auction.lots.some((lot) => lot.pokemonId === pokemonId)) {
    return { ok: false, error: 'Este Pokémon já foi indicado neste leilão.' };
  }
  if (!Number.isInteger(openingBid) || openingBid < 1) {
    return { ok: false, error: 'O lance inicial deve ser um inteiro positivo.' };
  }
  if (!isAffordable(auction, userId, openingBid)) {
    return {
      ok: false,
      error: 'Seu saldo precisa cobrir o lance e reservar ao menos 1 crédito por vaga restante.',
    };
  }

  const openedAt = new Date(now).toISOString();
  const lot: PokemonAuctionLot = {
    id: crypto.randomUUID(),
    round: auction.currentRound,
    pokemonId,
    nominatorUserId: userId,
    openingBid,
    highestBid: openingBid,
    highestBidderUserId: userId,
    openedAt,
    closesAt: new Date(now + auction.durationSeconds * 1000).toISOString(),
    bids: [{ userId, amount: openingBid, createdAt: openedAt }],
    status: 'open',
  };

  return {
    ok: true,
    auction: {
      ...auction,
      lots: [...auction.lots, lot],
      activeLotId: lot.id,
    },
  };
}

export function placePokemonAuctionBid(
  auction: PokemonAuctionState,
  regulation: Regulation,
  userId: string,
  amount: number,
  now = Date.now()
): PokemonAuctionResult {
  if (auction.status !== 'in_progress') {
    return { ok: false, error: 'O leilão não está em andamento.' };
  }
  const lot = auction.lots.find((item) => item.id === auction.activeLotId);
  if (!lot || lot.status !== 'open') {
    return { ok: false, error: 'Não há um Pokémon em leilão neste momento.' };
  }
  if (now >= Date.parse(lot.closesAt)) {
    return { ok: false, error: 'O prazo deste leilão terminou.' };
  }
  if (!auction.participantOrder.includes(userId)) {
    return { ok: false, error: 'Você não está inscrito neste leilão.' };
  }
  if ((auction.rosters[userId]?.length ?? 0) >= auction.rosterSize) {
    return { ok: false, error: 'Seu elenco já está completo.' };
  }
  if (lot.highestBidderUserId === userId) {
    return { ok: false, error: 'Você já possui o maior lance neste Pokémon.' };
  }
  if (!Number.isInteger(amount) || amount < lot.highestBid + auction.minBidIncrement) {
    return {
      ok: false,
      error: `O lance deve ser de pelo menos ${lot.highestBid + auction.minBidIncrement} créditos.`,
    };
  }
  if (!isAffordable(auction, userId, amount)) {
    return {
      ok: false,
      error: 'Seu saldo não cobre esse lance e a reserva mínima para completar o elenco.',
    };
  }
  if (!isPokemonAllowedInRegulation(lot.pokemonId, regulation)) {
    return { ok: false, error: 'Este Pokémon não está disponível na regulação.' };
  }

  const bid: PokemonAuctionLot['bids'][number] = {
    userId,
    amount,
    createdAt: new Date(now).toISOString(),
  };
  return {
    ok: true,
    auction: {
      ...auction,
      lots: auction.lots.map((item) =>
        item.id === lot.id
          ? {
              ...item,
              highestBid: amount,
              highestBidderUserId: userId,
              closesAt: new Date(now + auction.durationSeconds * 1000).toISOString(),
              bids: [...item.bids, bid],
            }
          : item
      ),
    },
  };
}

function nextNominator(
  auction: PokemonAuctionState,
  lastNominatorUserId: string
): Pick<PokemonAuctionState, 'currentRound' | 'nominatedUserIds' | 'currentNominatorUserId' | 'status'> {
  const activeUsers = auction.participantOrder.filter(
    (userId) => (auction.rosters[userId]?.length ?? 0) < auction.rosterSize
  );
  if (activeUsers.length === 0) {
    return {
      currentRound: auction.currentRound,
      nominatedUserIds: auction.nominatedUserIds,
      currentNominatorUserId: null,
      status: 'completed',
    };
  }

  let round = auction.currentRound;
  let nominatedUserIds = auction.nominatedUserIds;
  let nextCandidates = activeUsers.filter((userId) => !nominatedUserIds.includes(userId));
  if (nextCandidates.length === 0) {
    round += 1;
    nominatedUserIds = [];
    nextCandidates = activeUsers;
  }

  const lastIndex = auction.participantOrder.indexOf(lastNominatorUserId);
  const candidate = [...nextCandidates].sort((a, b) => {
    const aDistance = (auction.participantOrder.indexOf(a) - lastIndex + auction.participantOrder.length) %
      auction.participantOrder.length;
    const bDistance = (auction.participantOrder.indexOf(b) - lastIndex + auction.participantOrder.length) %
      auction.participantOrder.length;
    return aDistance - bDistance;
  })[0];

  return {
    currentRound: round,
    nominatedUserIds,
    currentNominatorUserId: candidate,
    status: 'in_progress',
  };
}

export function resolvePokemonAuctionLot(
  auction: PokemonAuctionState,
  now = Date.now()
): PokemonAuctionResult {
  if (auction.status !== 'in_progress') {
    return { ok: false, error: 'O leilão não está em andamento.' };
  }
  const lot = auction.lots.find((item) => item.id === auction.activeLotId);
  if (!lot || lot.status !== 'open') {
    return { ok: false, error: 'Não há um Pokémon aguardando encerramento.' };
  }
  if (now < Date.parse(lot.closesAt)) {
    return { ok: false, error: 'O prazo do leilão ainda não terminou.' };
  }

  const nextRosters = {
    ...auction.rosters,
    [lot.highestBidderUserId]: [
      ...(auction.rosters[lot.highestBidderUserId] ?? []),
      lot.pokemonId,
    ],
  };
  const nextAuction: PokemonAuctionState = {
    ...auction,
    rosters: nextRosters,
    balances: {
      ...auction.balances,
      [lot.highestBidderUserId]:
        (auction.balances[lot.highestBidderUserId] ?? 0) - lot.highestBid,
    },
    lots: auction.lots.map((item) =>
      item.id === lot.id
        ? {
            ...item,
            status: 'sold',
            winnerUserId: lot.highestBidderUserId,
            finalPrice: lot.highestBid,
          }
        : item
    ),
    activeLotId: null,
    nominatedUserIds: auction.nominatedUserIds.includes(lot.nominatorUserId)
      ? auction.nominatedUserIds
      : [...auction.nominatedUserIds, lot.nominatorUserId],
  };
  const next = nextNominator(nextAuction, lot.nominatorUserId);
  return {
    ok: true,
    auction: {
      ...nextAuction,
      ...next,
    },
  };
}

export function validateMatchPokemonLineup(
  roster: number[],
  selectedPokemonIds: number[],
  activePokemonIds: number[]
): PokemonAuctionLineupResult {
  if (new Set(roster).size !== roster.length) {
    return { ok: false, error: 'O elenco contém Pokémon duplicados.' };
  }
  if (
    selectedPokemonIds.length !== POKEMON_AUCTION_SELECTION_COUNT ||
    new Set(selectedPokemonIds).size !== POKEMON_AUCTION_SELECTION_COUNT ||
    selectedPokemonIds.some((pokemonId) => !roster.includes(pokemonId))
  ) {
    return { ok: false, error: 'Selecione 6 Pokémon únicos do seu elenco de 10.' };
  }
  if (
    activePokemonIds.length !== POKEMON_AUCTION_FIELD_COUNT ||
    new Set(activePokemonIds).size !== POKEMON_AUCTION_FIELD_COUNT ||
    activePokemonIds.some((pokemonId) => !selectedPokemonIds.includes(pokemonId))
  ) {
    return { ok: false, error: 'Escolha 4 Pokémon únicos entre os 6 selecionados para a partida.' };
  }
  return {
    ok: true,
    lineup: {
      selectedPokemonIds: [...selectedPokemonIds],
      activePokemonIds: [...activePokemonIds],
    },
  };
}
