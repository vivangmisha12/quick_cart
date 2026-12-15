/**
 * Lightweight In-Memory TTL Cache with Stampede Protection (In-Flight Coalescing).
 *
 * When 100+ concurrent requests arrive for the same uncached key (e.g. /api/products),
 * only ONE database query executes while all concurrent callers await the same promise.
 * Subsequent calls within `ttlMs` are served directly from RAM in <1ms.
 */

const store = new Map();
const inFlight = new Map();

const MAX_CACHE_ENTRIES = 250;

const pruneIfNeeded = () => {
  if (store.size < MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
  // If still above cap, evict oldest entries (Map preserves insertion order)
  if (store.size >= MAX_CACHE_ENTRIES) {
    const excess = store.size - Math.floor(MAX_CACHE_ENTRIES * 0.8);
    let removed = 0;
    for (const k of store.keys()) {
      store.delete(k);
      removed += 1;
      if (removed >= excess) break;
    }
  }
};

/**
 * Returns cached value if fresh; otherwise runs `fetcher` once (coalescing concurrent calls)
 * and caches the resolved value for `ttlMs`.
 */
const getOrSet = async (key, ttlMs, fetcher) => {
  const now = Date.now();
  const cached = store.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((value) => {
      pruneIfNeeded();
      store.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
      });
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
};

/**
 * Invalidates all cache entries whose keys start with `prefix`.
 */
const invalidatePrefix = (prefix) => {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
};

const clearAll = () => {
  store.clear();
};

module.exports = {
  getOrSet,
  invalidatePrefix,
  clearAll,
};
