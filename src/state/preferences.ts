import type { Hass, Item } from "../types";
import { presets } from "../visualizers/registry";
import {
  DEFAULT_THEME,
  isThemeId,
  themes,
  type ThemeId,
} from "../themes/registry";

export { themes, type ThemeId };

const key = "spotify-sonos-card:";
export function read(keyName: string) {
  try {
    return localStorage.getItem(key + keyName);
  } catch {
    return null;
  }
}
export function save(keyName: string, value: string) {
  try {
    localStorage.setItem(key + keyName, value);
  } catch {
    /* Storage may be disabled in a kiosk. */
  }
}
export function remove(keyName: string) {
  try {
    localStorage.removeItem(key + keyName);
  } catch {
    /* Storage may be disabled in a kiosk. */
  }
}
export function presetId(hass: Hass, helper?: string, configPreset?: string) {
  const global = helper && hass.states[helper]?.state;
  const local = read("preset");
  return (
    presets.find((p) => p.id === global)?.id ??
    presets.find((p) => p.id === local)?.id ??
    presets.find((p) => p.id === configPreset)?.id ??
    presets[0].id
  );
}
export async function selectPreset(
  hass: Hass,
  id: string,
  helper?: string,
  persistOnError = true,
) {
  if (helper) {
    try {
      await hass.callService("input_select", "select_option", {
        entity_id: helper,
        option: id,
      });
    } catch (e) {
      if (persistOnError) save("preset", id);
      throw e;
    }
  }
  save("preset", id);
}

const ROOM_THEMES_KEY = "room-themes";

function readRoomThemeMap(): Record<string, ThemeId> {
  const raw = read(ROOM_THEMES_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, ThemeId> = {};
    for (const [room, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (room && isThemeId(val)) out[room] = val;
    }
    return out;
  } catch {
    return {};
  }
}

export function readRoomTheme(roomEntity?: string): ThemeId | undefined {
  if (!roomEntity) return undefined;
  return readRoomThemeMap()[roomEntity];
}

export function saveRoomTheme(roomEntity: string, id: ThemeId) {
  if (!roomEntity || !isThemeId(id)) return;
  const map = readRoomThemeMap();
  map[roomEntity] = id;
  save(ROOM_THEMES_KEY, JSON.stringify(map));
}

export function clearRoomTheme(roomEntity: string) {
  if (!roomEntity) return;
  const map = readRoomThemeMap();
  if (!(roomEntity in map)) return;
  delete map[roomEntity];
  save(ROOM_THEMES_KEY, JSON.stringify(map));
}

export function themeId(
  hass: Hass,
  helper?: string,
  configTheme?: ThemeId | string,
  roomEntity?: string,
): ThemeId {
  if (roomEntity) {
    const roomTheme = readRoomTheme(roomEntity);
    if (roomTheme) return roomTheme;
  }
  const global = helper ? hass.states[helper]?.state : undefined;
  if (isThemeId(global)) return global;
  const local = read("theme");
  if (isThemeId(local)) return local;
  if (isThemeId(configTheme)) return configTheme;
  return DEFAULT_THEME;
}

export async function selectTheme(
  hass: Hass,
  id: ThemeId,
  helper?: string,
  persistOnError = true,
): Promise<void> {
  if (helper) {
    try {
      await hass.callService("input_select", "select_option", {
        entity_id: helper,
        option: id,
      });
    } catch (e) {
      if (persistOnError) save("theme", id);
      throw e;
    }
  }
  save("theme", id);
}

const RECENT_PLAYLISTS_KEY = "recent-playlists";
const MAX_RECENT_PLAYLISTS = 10;

export function readRecentPlaylists(): Item[] {
  const raw = read(RECENT_PLAYLISTS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: Item[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const { uri, name, subtitle, image } = entry as Record<string, unknown>;
      if (
        typeof uri !== "string" ||
        !uri.startsWith("spotify:playlist:") ||
        typeof name !== "string" ||
        !name ||
        seen.has(uri)
      ) {
        continue;
      }
      seen.add(uri);
      out.push({
        uri,
        name,
        subtitle: typeof subtitle === "string" ? subtitle : "Playlist",
        image: typeof image === "string" ? image : undefined,
      });
      if (out.length >= MAX_RECENT_PLAYLISTS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function recordRecentPlaylist(playlist: Item): Item[] {
  if (!playlist.uri.startsWith("spotify:playlist:") || !playlist.name) {
    return readRecentPlaylists();
  }
  const existing = readRecentPlaylists().filter((p) => p.uri !== playlist.uri);
  const next: Item[] = [
    {
      uri: playlist.uri,
      name: playlist.name,
      subtitle: playlist.subtitle || "Playlist",
      image: playlist.image,
    },
    ...existing,
  ].slice(0, MAX_RECENT_PLAYLISTS);
  save(RECENT_PLAYLISTS_KEY, JSON.stringify(next));
  return next;
}

const SLEEP_ENDS_KEY = "sleep-ends";

export function readSleepEnds(now = Date.now()): Map<string, number> {
  const out = new Map<string, number>();
  const raw = read(SLEEP_ENDS_KEY);
  if (!raw) return out;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return out;
    for (const [id, end] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof end === "number" && Number.isFinite(end) && end > now) {
        out.set(id, end);
      }
    }
  } catch {
    return out;
  }
  return out;
}

export function saveSleepEnds(ends: Map<string, number>, now = Date.now()) {
  const active: Record<string, number> = {};
  for (const [id, end] of ends) {
    if (Number.isFinite(end) && end > now) active[id] = end;
  }
  save(SLEEP_ENDS_KEY, JSON.stringify(active));
}

const BEAT_OFFSETS_KEY = "beat-offsets";
const MAX_BEAT_OFFSETS = 200;
const ZERO_OFFSET_EPSILON = 0.0005;

function readBeatOffsetMap(): Record<string, number> {
  const raw = read(BEAT_OFFSETS_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, number> = {};
    for (const [id, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (id && typeof val === "number" && Number.isFinite(val)) {
        out[id] = val;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeBeatOffsetMap(map: Record<string, number>) {
  const entries = Object.entries(map);
  const trimmed =
    entries.length > MAX_BEAT_OFFSETS
      ? Object.fromEntries(entries.slice(entries.length - MAX_BEAT_OFFSETS))
      : map;
  save(BEAT_OFFSETS_KEY, JSON.stringify(trimmed));
}

export function readBeatOffset(trackId?: string): number {
  if (!trackId) return 0;
  const val = readBeatOffsetMap()[trackId];
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

export function saveBeatOffset(trackId: string, offsetSeconds: number) {
  if (!trackId || !Number.isFinite(offsetSeconds)) return;
  const map = readBeatOffsetMap();
  delete map[trackId];
  if (Math.abs(offsetSeconds) >= ZERO_OFFSET_EPSILON) {
    map[trackId] = Math.round(offsetSeconds * 1000) / 1000;
  }
  writeBeatOffsetMap(map);
}

export function clearBeatOffset(trackId: string) {
  if (!trackId) return;
  const map = readBeatOffsetMap();
  if (!(trackId in map)) return;
  delete map[trackId];
  writeBeatOffsetMap(map);
}

export function migrateBeatOffset(fromKey: string, toKey: string) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const map = readBeatOffsetMap();
  if (!(fromKey in map)) return;
  const value = map[fromKey]!;
  delete map[fromKey];
  delete map[toKey];
  if (Math.abs(value) >= ZERO_OFFSET_EPSILON) {
    map[toKey] = Math.round(value * 1000) / 1000;
  }
  writeBeatOffsetMap(map);
}

const AUTO_ROTATE_CLAIM_KEY = "auto-rotate-claim";
const AUTO_ROTATE_CLAIM_TTL_MS = 10_000;

interface AutoRotateClaim {
  coordinator: string;
  trackId?: string;
  fallbackKey?: string;
  preset: string;
  at: number;
}

function readAutoRotateClaims(now = Date.now()): Record<string, AutoRotateClaim> {
  const raw = read(AUTO_ROTATE_CLAIM_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, AutoRotateClaim> = {};
    for (const [scope, entry] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!entry || typeof entry !== "object") continue;
      const claim = entry as Partial<AutoRotateClaim>;
      if (
        typeof claim.coordinator === "string" &&
        typeof claim.preset === "string" &&
        typeof claim.at === "number" &&
        Number.isFinite(claim.at) &&
        now >= claim.at &&
        now - claim.at < AUTO_ROTATE_CLAIM_TTL_MS
      ) {
        out[scope] = {
          coordinator: claim.coordinator,
          trackId: typeof claim.trackId === "string" ? claim.trackId : undefined,
          fallbackKey:
            typeof claim.fallbackKey === "string"
              ? claim.fallbackKey
              : undefined,
          preset: claim.preset,
          at: claim.at,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function claimMatchesTrack(
  existing: AutoRotateClaim | undefined,
  coordinator: string,
  track: { trackId?: string; fallbackKey?: string },
): boolean {
  if (!existing || existing.coordinator !== coordinator) return false;
  if (existing.trackId && track.trackId) {
    return existing.trackId === track.trackId;
  }
  return Boolean(
    existing.fallbackKey &&
      track.fallbackKey &&
      existing.fallbackKey === track.fallbackKey,
  );
}

export function clearAutoRotateClaim(
  scope: string,
  coordinator: string,
  onlyIfDifferentFrom?: { trackId?: string; fallbackKey?: string },
  now = Date.now(),
) {
  const map = readAutoRotateClaims(now);
  const existing = map[scope];
  if (!existing || existing.coordinator !== coordinator) return;
  if (
    onlyIfDifferentFrom &&
    claimMatchesTrack(existing, coordinator, onlyIfDifferentFrom)
  ) {
    return;
  }
  delete map[scope];
  save(AUTO_ROTATE_CLAIM_KEY, JSON.stringify(map));
}

export function clearAutoRotateClaimIfMatching(
  scope: string,
  coordinator: string,
  track: { trackId?: string; fallbackKey?: string },
  now = Date.now(),
) {
  const map = readAutoRotateClaims(now);
  const existing = map[scope];
  if (!claimMatchesTrack(existing, coordinator, track)) return;
  delete map[scope];
  save(AUTO_ROTATE_CLAIM_KEY, JSON.stringify(map));
}

export function upgradeAutoRotateClaim(
  scope: string,
  coordinator: string,
  track: { trackId?: string; fallbackKey?: string },
  now = Date.now(),
) {
  const map = readAutoRotateClaims(now);
  const existing = map[scope];
  if (!claimMatchesTrack(existing, coordinator, track) || !existing) return;
  const nextTrackId = existing.trackId ?? track.trackId;
  const nextFallback = existing.fallbackKey ?? track.fallbackKey;
  if (
    nextTrackId === existing.trackId &&
    nextFallback === existing.fallbackKey
  ) {
    return;
  }
  map[scope] = {
    ...existing,
    trackId: nextTrackId,
    fallbackKey: nextFallback,
  };
  save(AUTO_ROTATE_CLAIM_KEY, JSON.stringify(map));
}

export function claimAutoRotate(
  scope: string,
  coordinator: string,
  track: { trackId?: string; fallbackKey?: string },
  computeNext: () => string,
  now = Date.now(),
): { claimed: boolean; preset: string } {
  const map = readAutoRotateClaims(now);
  const existing = map[scope];
  if (
    claimMatchesTrack(existing, coordinator, track) &&
    existing &&
    typeof existing.preset === "string" &&
    presets.some((p) => p.id === existing.preset)
  ) {
    const nextTrackId = existing.trackId ?? track.trackId;
    const nextFallback = existing.fallbackKey ?? track.fallbackKey;
    if (
      nextTrackId !== existing.trackId ||
      nextFallback !== existing.fallbackKey
    ) {
      map[scope] = {
        ...existing,
        trackId: nextTrackId,
        fallbackKey: nextFallback,
      };
      save(AUTO_ROTATE_CLAIM_KEY, JSON.stringify(map));
    }
    return { claimed: false, preset: existing.preset };
  }
  const preset = computeNext();
  map[scope] = {
    coordinator,
    trackId: track.trackId,
    fallbackKey: track.fallbackKey,
    preset,
    at: now,
  };
  save(AUTO_ROTATE_CLAIM_KEY, JSON.stringify(map));
  return { claimed: true, preset };
}
