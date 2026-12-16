import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, LoaderCircle } from 'lucide-react';
import { Tournament, TournamentMatch } from '../../../domain/models/tournament';
import { fetchAllPokemonIndex } from '../../../services/pokeapi/endpoints';
import { useQuery } from '@tanstack/react-query';

interface MatchPokemonLineupSelectorProps {
  tournament: Tournament;
  match: TournamentMatch;
  userId: string;
  onSave: (
    matchId: string,
    selectedPokemonIds: number[],
    activePokemonIds: number[]
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const MatchPokemonLineupSelector: React.FC<MatchPokemonLineupSelectorProps> = ({
  tournament,
  match,
  userId,
  onSave,
}) => {
  const roster = tournament.pokemonAuction?.rosters[userId] ?? [];
  const savedLineup = match.pokemonAuctionLineups?.[userId];
  const hasSavedLineup = Boolean(
    savedLineup && (savedLineup.selectedPokemonIds.length > 0 || savedLineup.submitted)
  );
  const opponentId = match.playerAId === userId ? match.playerBId : match.playerAId;
  const opponentLineup = opponentId ? match.pokemonAuctionLineups?.[opponentId] : undefined;
  const hasOpponentLineup = Boolean(
    opponentLineup &&
      (opponentLineup.selectedPokemonIds.length > 0 || opponentLineup.submitted)
  );

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeIds, setActiveIds] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { data: pokemonIndex = [], isLoading } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
  });
  const pokemonById = useMemo(
    () => new Map(pokemonIndex.map((pokemon) => [pokemon.id, pokemon])),
    [pokemonIndex]
  );

  useEffect(() => {
    const nextSelected =
      savedLineup && savedLineup.selectedPokemonIds.length > 0
        ? savedLineup.selectedPokemonIds
        : roster.slice(0, 6);
    const nextActive =
      savedLineup && savedLineup.activePokemonIds.length > 0
        ? savedLineup.activePokemonIds
        : nextSelected.slice(0, 4);
    setSelectedIds([...nextSelected]);
    setActiveIds([...nextActive]);
  }, [match.id, savedLineup, roster]);

  if (
    tournament.format !== 'pokemon_auction' ||
    (match.playerAId !== userId && match.playerBId !== userId) ||
    match.isBye ||
    match.isCompleted
  ) {
    return null;
  }

  const toggleSelected = (pokemonId: number) => {
    setError('');
    setSaved(false);
    setSelectedIds((current) => {
      if (current.includes(pokemonId)) {
        const remaining = current.filter((id) => id !== pokemonId);
        setActiveIds((active) => active.filter((id) => remaining.includes(id)));
        return remaining;
      }
      if (current.length >= 6) return current;
      return [...current, pokemonId];
    });
  };

  const toggleActive = (pokemonId: number) => {
    setError('');
    setSaved(false);
    setActiveIds((current) => {
      if (current.includes(pokemonId)) return current.filter((id) => id !== pokemonId);
      if (current.length >= 4) return current;
      return [...current, pokemonId];
    });
  };

  const save = async () => {
    setError('');
    setIsSaving(true);
    try {
      const result = await onSave(match.id, selectedIds, activeIds);
      if (!result.ok) {
        setError(result.error ?? 'Não foi possível salvar a seleção.');
        return;
      }
      setSaved(true);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <p className="text-[11px] text-[#8793A1]">Carregando Pokémon do seu elenco...</p>;
  }

  return (
    <div className="rounded-sm border border-amber-700/40 bg-amber-950/15 p-3 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-amber-200">Sua seleção para esta partida</p>
          <p className="text-[11px] text-[#8793A1]">
            Selecione 6 do elenco e marque 4 desses para entrar em campo.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold ${
            hasOpponentLineup
              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/50'
              : 'bg-[#11151B] text-[#8793A1] border border-[#28313C]'
          }`}
        >
          {hasOpponentLineup ? (
            <>
              <CheckCircle2 className="h-3 w-3" />
              Oponente pronto
            </>
          ) : (
            <>
              <Clock className="h-3 w-3" />
              Oponente escolhendo
            </>
          )}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {roster.map((pokemonId) => {
          const isSelected = selectedIds.includes(pokemonId);
          const isActive = activeIds.includes(pokemonId);
          const name = pokemonById.get(pokemonId)?.name ?? `#${pokemonId}`;
          return (
            <div key={pokemonId} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleSelected(pokemonId)}
                aria-pressed={isSelected}
                className={`w-full truncate rounded-sm border px-2 py-1.5 text-[10px] font-medium transition-colors ${
                  isSelected
                    ? 'border-[#38C8E8] bg-[#38C8E8]/15 text-[#F0F2F5]'
                    : 'border-[#28313C] bg-[#080A0E] text-[#8793A1] hover:border-[#38C8E8]/40'
                }`}
              >
                {name}
              </button>
              {isSelected && (
                <button
                  type="button"
                  onClick={() => toggleActive(pokemonId)}
                  aria-pressed={isActive}
                  className={`w-full rounded-sm border px-1.5 py-1 font-mono text-[9px] font-semibold transition-colors ${
                    isActive
                      ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200'
                      : 'border-[#28313C] bg-[#1A2029] text-[#8793A1]'
                  }`}
                >
                  {isActive ? 'Em campo' : 'Selecionar campo'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-[#8793A1] tabular-nums">
          {selectedIds.length}/6 selecionados · {activeIds.length}/4 em campo
          {hasSavedLineup && !saved && ' · Seleção registrada (pode ajustar até o placar)'}
        </span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={isSaving || selectedIds.length !== 6 || activeIds.length !== 4}
          className="inline-flex items-center gap-1.5 rounded-sm bg-amber-500 px-3 py-1.5 font-mono text-[10px] font-bold text-[#080A0E] hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSaving ? (
            <LoaderCircle className="h-3 w-3 animate-spin" />
          ) : saved || hasSavedLineup ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : null}
          {isSaving ? 'Salvando...' : saved ? 'Seleção salva' : 'Salvar seleção'}
        </button>
      </div>
      {error && <p role="alert" className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
};
