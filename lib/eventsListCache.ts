// lib/eventsListCache.ts
type CacheEntry = { ts: number; payload: any };

const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 200;

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<any>>();

// Versjon per bruker (invalidering)
const userVersion = new Map<string, number>();

export function getUserVersion(userId: string) {
  return userVersion.get(userId) ?? 0;
}

export function bumpUserVersion(userId: string) {
  userVersion.set(userId, (userVersion.get(userId) ?? 0) + 1);
}

export function makeCacheKey(userId: string, calendarIds: string[], timeMin: string, timeMax: string) {
  const ids = calendarIds.slice().sort().join(",");
  const v = getUserVersion(userId);
  return `${userId}|v=${v}|${timeMin}|${timeMax}|${ids}`;
}

export function getCache(key: string) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.payload;
}

export function setCache(key: string, payload: any) {
  cache.set(key, { ts: Date.now(), payload });

  if (cache.size > MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
}

export function getInflight(key: string) {
  return inflight.get(key) ?? null;
}

export function setInflight(key: string, p: Promise<any>) {
  inflight.set(key, p);
}

export function deleteInflight(key: string) {
  inflight.delete(key);
}
