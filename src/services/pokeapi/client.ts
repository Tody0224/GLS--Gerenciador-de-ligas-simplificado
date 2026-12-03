import { getCachedResource, setCachedResource } from '../storage/indexedDbCache';

const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2';
const inFlightRequests = new Map<string, Promise<unknown>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry<T>(url: string, normalizedPath: string, retries = 2): Promise<T> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        if ((response.status === 429 || response.status >= 500) && attempt < retries) {
          await sleep(250 * (attempt + 1));
          continue;
        }
        throw new Error(`Erro na PokéAPI (${response.status}): ${normalizedPath}`);
      }
      return (await response.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await sleep(250 * (attempt + 1));
        continue;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Falha ao consultar PokéAPI: ${normalizedPath}`);
}

export async function fetchPokeApi<T>(endpoint: string): Promise<T> {
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const cacheKey = `pokeapi:v1:${normalizedPath}`;

  const cached = await getCachedResource<T>(cacheKey);
  if (cached) {
    return cached;
  }

  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight as Promise<T>;
  }

  const requestPromise = (async () => {
    try {
      const data = await fetchWithRetry<T>(
        `${POKEAPI_BASE_URL}${normalizedPath}`,
        normalizedPath
      );
      await setCachedResource(cacheKey, data);
      return data;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}
