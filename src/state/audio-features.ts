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
const SESSION_CACHE_PREFIX = "spotify-sonos-card:af:";
const FETCH_TIMEOUT_MS = 2500;

const memoryCache = new Map<string, TrackAudioFeatures | null>();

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

function readSessionCache(
  key: string,
): { hit: true; value: TrackAudioFeatures | null } | { hit: false } {
  if (typeof sessionStorage === "undefined") return { hit: false };
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return { hit: false };
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null) return { hit: true, value: null };
    const features = parseAudioFeatures(parsed);
    if (features) return { hit: true, value: features };
  } catch {
    // Ignore storage or JSON errors
  }
  return { hit: false };
}

function writeSessionCache(
  key: string,
  value: TrackAudioFeatures | null,
): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchAudioFeatures(
  trackId: string,
  signal?: AbortSignal,
): Promise<TrackAudioFeatures | null> {
  if (memoryCache.has(trackId)) {
    return memoryCache.get(trackId) ?? null;
  }

  const cacheKey = `${SESSION_CACHE_PREFIX}${trackId}`;
  const sessionHit = readSessionCache(cacheKey);
  if (sessionHit.hit) {
    memoryCache.set(trackId, sessionHit.value);
    return sessionHit.value;
  }

  if (signal?.aborted) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(
      `https://api.reccobeats.com/v1/audio-features?ids=${encodeURIComponent(trackId)}`,
      { signal: controller.signal },
    );

    if (signal?.aborted) {
      return null;
    }

    if (!res.ok) {
      memoryCache.set(trackId, null);
      writeSessionCache(cacheKey, null);
      return null;
    }

    const data: unknown = await res.json();

    if (signal?.aborted) {
      return null;
    }

    const item = (data as { content?: unknown[] } | null)?.content?.[0];
    const features = parseAudioFeatures(item);
    memoryCache.set(trackId, features);
    writeSessionCache(cacheKey, features);
    return features;
  } catch {
    if (signal?.aborted) {
      return null;
    }
    memoryCache.set(trackId, null);
    writeSessionCache(cacheKey, null);
    return null;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onAbort);
  }
}
