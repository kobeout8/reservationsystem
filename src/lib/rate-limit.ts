import { NextRequest } from "next/server";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 5000;

type RateLimitStore = Map<string, number[]>;

const globalForRateLimit = globalThis as unknown as {
  __mcRateLimitStore?: RateLimitStore;
};

function getStore(): RateLimitStore {
  if (!globalForRateLimit.__mcRateLimitStore) {
    globalForRateLimit.__mcRateLimitStore = new Map<string, number[]>();
  }
  return globalForRateLimit.__mcRateLimitStore;
}

function pruneStore(store: RateLimitStore, now: number, windowMs: number) {
  if (store.size <= MAX_TRACKED_KEYS) return;
  const cutoff = now - windowMs;
  for (const [key, timestamps] of store.entries()) {
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      store.delete(key);
    } else {
      store.set(key, active);
    }
  }
  // Hard cap fallback: evict oldest inserted keys if still over limit
  while (store.size > MAX_TRACKED_KEYS) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

export function getClientIp(request: NextRequest): string {
  const vercelForwardedFor = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwardedFor) {
    const firstIp = vercelForwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return "unknown";
}

export function consumeRateLimit(
  key: string,
  limit = 5,
  windowMs = FIFTEEN_MINUTES_MS
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const store = getStore();
  const cutoff = now - windowMs;
  const recent = (store.get(key) || []).filter((t) => t > cutoff);

  if (recent.length >= limit) {
    store.set(key, recent);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((recent[0] + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  store.set(key, recent);
  pruneStore(store, now, windowMs);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function peekRateLimit(
  key: string,
  limit = 5,
  windowMs = FIFTEEN_MINUTES_MS
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const store = getStore();
  const cutoff = now - windowMs;
  const recent = (store.get(key) || []).filter((t) => t > cutoff);

  if (recent.length === 0) {
    store.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  store.set(key, recent);
  if (recent.length >= limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((recent[0] + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordRateLimitHit(
  key: string,
  windowMs = FIFTEEN_MINUTES_MS
): void {
  const now = Date.now();
  const store = getStore();
  const cutoff = now - windowMs;
  const recent = (store.get(key) || []).filter((t) => t > cutoff);
  recent.push(now);
  store.set(key, recent);
  pruneStore(store, now, windowMs);
}

export function clearRateLimit(key: string): void {
  getStore().delete(key);
}
