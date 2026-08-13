interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

export function getCached<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCache<T>(key: string, data: T, ttlMs: number): void {
  store.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = getCached<T>(key);
  if (hit !== null) return hit;
  const data = await fn();
  setCache(key, data, ttlMs);
  return data;
}

export function clearCache(keyPrefix?: string): number {
  if (!keyPrefix) {
    const size = store.size;
    store.clear();
    return size;
  }
  let cleared = 0;
  for (const key of store.keys()) {
    if (key.includes(keyPrefix)) {
      store.delete(key);
      cleared++;
    }
  }
  return cleared;
}
