export interface TrackAudioFeatures {
  tempo: number;
  energy: number;
  danceability: number;
  loudness: number;
  acousticness: number;
  speechiness: number;
}

const SPOTIFY_TRACK_ID_RE =
  /(?:spotify:track:|spotify%3atrack%3a)([A-Za-z0-9]{22})(?![A-Za-z0-9])/i;
const CACHE_KEY = "spotify-sonos-card:audio-features";
const FETCH_TIMEOUT_MS = 2500;
const MISS_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
  value: TrackAudioFeatures | null;
  expiresAt?: number;
}

interface InFlightEntry {
  promise: Promise<TrackAudioFeatures | null>;
  controller: AbortController;
  waiters: number;
}

const memoryCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightEntry>();

export function extractSpotifyTrackId(
  ...values: Array<string | undefined>
): string | undefined {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const match = SPOTIFY_TRACK_ID_RE.exec(value);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export function clearAudioFeaturesCache(): void {
  memoryCache.clear();
}

function readMemoryCache(
  trackId: string,
): { hit: true; value: TrackAudioFeatures | null } | { hit: false } {
  const entry = memoryCache.get(trackId);
  if (!entry) return { hit: false };
  if (entry.expiresAt !== undefined && Date.now() >= entry.expiresAt) {
    memoryCache.delete(trackId);
    return { hit: false };
  }
  return { hit: true, value: entry.value };
}

function setMemoryCache(trackId: string, entry: CacheEntry): void {
  if (memoryCache.has(trackId)) {
    memoryCache.delete(trackId);
  } else if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(trackId, entry);
}

function parseAudioFeatures(raw: unknown): TrackAudioFeatures | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const {
    tempo,
    energy,
    danceability,
    loudness,
    acousticness,
    speechiness,
  } = obj;

  if (
    typeof tempo !== "number" ||
    !Number.isFinite(tempo) ||
    tempo <= 0 ||
    typeof energy !== "number" ||
    !Number.isFinite(energy) ||
    typeof danceability !== "number" ||
    !Number.isFinite(danceability) ||
    typeof loudness !== "number" ||
    !Number.isFinite(loudness) ||
    typeof acousticness !== "number" ||
    !Number.isFinite(acousticness) ||
    typeof speechiness !== "number" ||
    !Number.isFinite(speechiness)
  ) {
    return null;
  }

  return {
    tempo,
    energy,
    danceability,
    loudness,
    acousticness,
    speechiness,
  };
}

// Keep insertion order and values together so eviction never touches other HA keys.
function readStoredCache(): Map<string, CacheEntry> {
  const cache = new Map<string, CacheEntry>();
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return cache;
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return cache;
    const now = Date.now();
    for (const row of rows.slice(-MAX_CACHE_ENTRIES)) {
      if (!Array.isArray(row)) continue;
      const [id, entry] = row;
      if (typeof id !== "string" || !entry) continue;
      if (entry.value === null) {
        if (Number.isFinite(entry.expiresAt) && entry.expiresAt > now)
          cache.set(id, { value: null, expiresAt: entry.expiresAt });
      } else {
        const value = parseAudioFeatures(entry.value);
        if (value) cache.set(id, { value });
      }
    }
  } catch {
    // Corrupt or unavailable storage is a cache miss.
  }
  return cache;
}

function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: unknown; code?: unknown };
  return (
    err.name === "QuotaExceededError" ||
    err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    err.name === "QUOTA_EXCEEDED_ERR" ||
    err.code === 22 ||
    err.code === 1014
  );
}

function writeStoredCache(trackId: string, entry: CacheEntry): void {
  // Other tracks or tabs may have populated the cache during the request.
  const cache = readStoredCache();
  cache.delete(trackId);
  cache.set(trackId, entry);
  let rows = Array.from(cache).slice(-MAX_CACHE_ENTRIES);
  while (rows.length) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(rows));
      return;
    } catch (error) {
      if (!isQuotaExceededError(error)) return;
      // Retry with only the newest half. Memory still works if nothing fits.
      rows = rows.slice(Math.ceil(rows.length / 2));
    }
  }
}

function startSharedFetch(trackId: string): InFlightEntry {
  const controller = new AbortController();
  let timedOut = false;

  const entry: InFlightEntry = {
    controller,
    waiters: 0,
    promise: Promise.resolve(null),
  };

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  inFlight.set(trackId, entry);
  entry.promise = (async (): Promise<TrackAudioFeatures | null> => {
    try {
      const res = await fetch(
        `https://api.reccobeats.com/v1/audio-features?ids=${encodeURIComponent(trackId)}`,
        { signal: controller.signal },
      );

      if (timedOut || controller.signal.aborted) return null;

      let value: TrackAudioFeatures | null = null;
      if (res.status !== 404) {
        if (!res.ok) return null;
        const data = (await res.json()) as { content?: unknown } | null;
        if (timedOut || controller.signal.aborted) return null;
        const content = data?.content;
        if (!Array.isArray(content)) return null;
        value = parseAudioFeatures(content[0]);
        // Only a successful, explicitly empty page is a definitive miss.
        if (!value && (res.status !== 200 || content.length)) return null;
      }

      const cached = value
        ? { value }
        : { value: null, expiresAt: Date.now() + MISS_TTL_MS };
      setMemoryCache(trackId, cached);
      writeStoredCache(trackId, cached);
      return value;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      if (inFlight.get(trackId) === entry) {
        inFlight.delete(trackId);
      }
    }
  })();

  return entry;
}

function attachCaller(
  trackId: string,
  entry: InFlightEntry,
  signal?: AbortSignal,
): Promise<TrackAudioFeatures | null> {
  entry.waiters++;

  if (!signal) {
    return entry.promise.then((result) => {
      entry.waiters--;
      return result;
    });
  }

  return new Promise<TrackAudioFeatures | null>((resolve) => {
    let settled = false;

    const onAbort = () => {
      if (settled) return;
      settled = true;
      entry.waiters--;
      if (entry.waiters <= 0) {
        if (inFlight.get(trackId) === entry) {
          inFlight.delete(trackId);
        }
        entry.controller.abort();
      }
      resolve(null);
    };

    signal.addEventListener("abort", onAbort, { once: true });

    void entry.promise.then((result) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      entry.waiters--;
      resolve(result);
    });
  });
}

export async function fetchAudioFeatures(
  trackId: string,
  signal?: AbortSignal,
): Promise<TrackAudioFeatures | null> {
  if (signal?.aborted) return null;
  const memoryHit = readMemoryCache(trackId);
  if (memoryHit.hit) {
    return memoryHit.value;
  }

  const stored = readStoredCache().get(trackId);
  if (stored) {
    setMemoryCache(trackId, stored);
    return stored.value;
  }

  const entry = inFlight.get(trackId) ?? startSharedFetch(trackId);
  return attachCaller(trackId, entry, signal);
}
