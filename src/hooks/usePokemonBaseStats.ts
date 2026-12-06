import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BaseStats } from '../domain/models/pokemon';
import { fetchPokemonBaseStats } from '../services/pokeapi/endpoints';

export function usePokemonBaseStats(pokemon: readonly { id: number }[], enabled: boolean) {
  const queryClient = useQueryClient();
  const idsKey = pokemon.map((item) => item.id).join(',');
  const ids = useMemo(() => idsKey ? idsKey.split(',').map(Number) : [], [idsKey]);
  const query = useQuery({
    queryKey: ['pokemon-base-stats-list', idsKey],
    enabled: enabled && ids.length > 0,
    staleTime: 1000 * 60 * 60,
    queryFn: async ({ signal }) => {
      const result = new Map<number, BaseStats>();
      for (let i = 0; i < ids.length; i += 24) {
        if (signal.aborted) throw new DOMException('Busca cancelada', 'AbortError');
        const batch = ids.slice(i, i + 24);
        const stats = await Promise.all(batch.map((id) => queryClient.fetchQuery({
          queryKey: ['pokemon-base-stats', id],
          queryFn: () => fetchPokemonBaseStats(id),
          staleTime: 1000 * 60 * 60,
        })));
        batch.forEach((id, index) => result.set(id, stats[index]));
      }
      return result;
    },
  });

  return {
    statsById: enabled ? query.data : undefined,
    isLoading: enabled && ids.length > 0 && query.isLoading,
    isError: enabled && query.isError,
    refetch: query.refetch,
  };
}
