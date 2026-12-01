import { getCachedResource, setCachedResource } from '../storage/indexedDbCache';

const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2';

export async function fetchPokeApi<T>(endpoint: string): Promise<T> {
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const cacheKey = `pokeapi:v1:${normalizedPath}`;

  const cached = await getCachedResource<T>(cacheKey);
  if (cached) {
    return cached;
  }

  const response = await fetch(`${POKEAPI_BASE_URL}${normalizedPath}`);
  if (!response.ok) {
    throw new Error(`Erro na PokéAPI (${response.status}): ${normalizedPath}`);
  }

  const data = (await response.json()) as T;
  await setCachedResource(cacheKey, data);
  return data;
}
