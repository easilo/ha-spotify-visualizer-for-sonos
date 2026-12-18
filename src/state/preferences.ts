import type { Hass, Item } from "../types";
import { presets } from "../visualizers/registry";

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
export function presetId(hass: Hass, helper?: string) {
  const global = helper && hass.states[helper]?.state;
  return (
    presets.find((p) => p.id === global)?.id ??
    presets.find((p) => p.id === read("preset"))?.id ??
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
