import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Tournament, TournamentMatch, TournamentParticipant } from '../../../domain/models/tournament';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';

interface MatchRevealedAuctionLineupsProps {
  tournament: Tournament;
  match: TournamentMatch;
  playerA: TournamentParticipant | null | undefined;
  playerB: TournamentParticipant | null | undefined;
}

export const MatchRevealedAuctionLineups: React.FC<MatchRevealedAuctionLineupsProps> = ({
  tournament,
  match,
  playerA,
  playerB,
}) => {
  const { data: pokemonIndex = [] } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });

  const pokemonById = useMemo(
    () => new Map(pokemonIndex.map((pokemon) => [pokemon.id, pokemon])),
    [pokemonIndex]
  );

  if (tournament.format !== 'pokemon_auction' || !match.isCompleted || match.isBye) {
    return null;
  }

  const entries = [
    { player: playerA, lineup: match.playerAId ? match.pokemonAuctionLineups?.[match.playerAId] : undefined },
    { player: playerB, lineup: match.playerBId ? match.pokemonAuctionLineups?.[match.playerBId] : undefined },
  ].filter((entry) => entry.player && entry.lineup && entry.lineup.selectedPokemonIds.length > 0);

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="rounded-sm border border-[#28313C] bg-[#11151B] p-2.5 space-y-2">
      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
        Escalações reveladas (4 em campo • 2 no banco)
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {entries.map(({ player, lineup }) => {
          const activeSet = new Set(lineup!.activePokemonIds);
          return (
            <div
              key={player!.userId}
              className="rounded-sm border border-[#28313C] bg-[#080A0E] p-2 space-y-1.5"
            >
              <p className="font-display text-[11px] font-bold text-[#F0F2F5] truncate">{player!.username}</p>
              <div className="flex flex-wrap gap-1">
                {lineup!.selectedPokemonIds.map((pokemonId) => {
                  const isActive = activeSet.has(pokemonId);
                  const name = pokemonById.get(pokemonId)?.name ?? `#${pokemonId}`;
                  return (
                    <span
                      key={pokemonId}
                      className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${
                        isActive
                          ? 'bg-emerald-950/60 text-emerald-200 border border-emerald-700/60'
                          : 'bg-[#11151B] text-[#8793A1] border border-[#28313C]'
                      }`}
                      title={isActive ? 'Em campo (4)' : 'No banco (2)'}
                    >
                      {name}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
