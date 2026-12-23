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
export async function selectPreset(hass: Hass, id: string, helper?: string) {
  try {
    if (helper)
      await hass.callService("input_select", "select_option", {
        entity_id: helper,
        option: id,
      });
  } finally {
    save("preset", id);
  }
}

export function themeId(
  hass: Hass,
  helper?: string,
  configTheme?: ThemeId | string,
): ThemeId {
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
): Promise<void> {
  try {
    if (helper)
      await hass.callService("input_select", "select_option", {
        entity_id: helper,
        option: id,
      });
  } finally {
    save("theme", id);
  }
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
