import { get, set, del, clear } from 'idb-keyval';

interface CacheEnvelope<T> {
  timestamp: number;
  data: T;
}

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 * 7;

export async function getCachedResource<T>(key: string, ttlMs = DEFAULT_TTL_MS): Promise<T | null> {
  try {
    const cached = await get<CacheEnvelope<T>>(key);
    if (!cached) return null;
    if (Date.now() - cached.timestamp > ttlMs) {
      await del(key);
      return null;
    }
    return cached.data;
  } catch {
    return null;
  }
}

export async function setCachedResource<T>(key: string, data: T): Promise<void> {
  try {
    await set(key, {
      timestamp: Date.now(),
      data,
    });
  } catch (err) {
    console.warn('Falha ao salvar no IndexedDB:', err);
  }
}

export async function clearApiCache(): Promise<void> {
  await clear();
}
