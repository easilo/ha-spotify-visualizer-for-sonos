import type { CardConfig, Category, Hass, Item, Queue } from "../types";
import { coordinatorRoom } from "./sonos-service";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
const string = (value: unknown) => (typeof value === "string" ? value : "");
function item(data: unknown): Item | undefined {
  const row = record(data);
  const uri = string(row.uri);
  const name = string(row.name);
  if (!uri || !name) return;
  const album = record(row.album);
  const images = row.images ?? album.images;
  const artists = Array.isArray(row.artists)
    ? row.artists
        .map((a) => string(record(a).name))
        .filter(Boolean)
        .join(", ")
    : "";
  return {
    uri,
    name,
    subtitle:
      artists || string(record(row.owner).display_name) || string(row.type),
    image:
      string(row.image_url) ||
      string(record(Array.isArray(images) ? images[0] : null).url),
  };
}
function items(value: unknown) {
  if (!Array.isArray(value)) throw Error("Unexpected SpotifyPlus response.");
  return value.map(item).filter((v): v is Item => !!v);
}

export class SpotifyService {
  constructor(
    private hass: Hass,
    private config: CardConfig,
  ) {}
  private async request(
    domain: string,
    service: string,
    service_data: Record<string, unknown>,
  ) {
    const res = record(
      await this.hass.callWS({
        type: "call_service",
        domain,
        service,
        service_data,
        return_response: true,
      }),
    );
    const envelope = record(res.response ?? res);
    return record(envelope.result ?? envelope);
  }
  async search(type: Category, criteria: string) {
    const query = criteria.trim();
    if (!query) return [];
    const result = await this.request("spotifyplus", `search_${type}`, {
      entity_id: this.config.spotifyplus_entity,
      criteria: query,
      limit: 10,
      limit_total: 10,
    });
    return items(result.items ?? record(result[type]).items).slice(0, 10);
  }
  async favorites(limit = 10): Promise<Item[]> {
    try {
      const result = await this.request(
        "spotifyplus",
        "get_playlist_favorites",
        {
          entity_id: this.config.spotifyplus_entity,
          limit,
        },
      );
      if (!Array.isArray(result.items)) return [];
      return result.items
        .map(item)
        .filter((v): v is Item => !!v)
        .slice(0, limit);
    } catch {
      return [];
    }
  }
  async recent(limit = 10): Promise<Item[]> {
    try {
      const result = await this.request(
        "spotifyplus",
        "get_player_recent_tracks",
        {
          entity_id: this.config.spotifyplus_entity,
          limit,
        },
      );
      if (!Array.isArray(result.items)) return [];
      const seen = new Set<string>();
      const list: Item[] = [];
      for (const entry of result.items) {
        const parsed = item(record(entry).track ?? entry);
        if (!parsed || seen.has(parsed.uri)) continue;
        seen.add(parsed.uri);
        list.push(parsed);
        if (list.length >= limit) break;
      }
      return list;
    } catch {
      return [];
    }
  }
  async fetchQuickPlay(perCategory = 4, playlistLimit = 8): Promise<{
    favorites: Item[];
    recent: Item[];
    recentPlaylists: Item[];
    ok: boolean;
  }> {
    const [favRes, recRes] = await Promise.allSettled([
      this.request("spotifyplus", "get_playlist_favorites", {
        entity_id: this.config.spotifyplus_entity,
        limit: Math.max(perCategory, 20),
      }),
      this.request("spotifyplus", "get_player_recent_tracks", {
        entity_id: this.config.spotifyplus_entity,
        limit: 50,
      }),
    ]);
    const ok = favRes.status === "fulfilled" || recRes.status === "fulfilled";
    const allFavorites =
      favRes.status === "fulfilled" && Array.isArray(favRes.value.items)
        ? favRes.value.items.map(item).filter((v): v is Item => !!v)
        : [];
    const recentEntries =
      recRes.status === "fulfilled" && Array.isArray(recRes.value.items)
        ? recRes.value.items
        : [];

    const seenTracks = new Set<string>();
    const recent: Item[] = [];
    const seenPlaylists = new Set<string>();
    const playlistUris: string[] = [];
    for (const raw of recentEntries) {
      const entry = record(raw);
      const parsed = item(entry.track ?? entry);
      if (parsed && !seenTracks.has(parsed.uri) && recent.length < perCategory) {
        seenTracks.add(parsed.uri);
        recent.push(parsed);
      }
      const ctx = record(entry.context);
      const ctxUri = string(ctx.uri);
      if (
        string(ctx.type) === "playlist" &&
        ctxUri.startsWith("spotify:playlist:") &&
        !seenPlaylists.has(ctxUri)
      ) {
        seenPlaylists.add(ctxUri);
        playlistUris.push(ctxUri);
      }
    }

    const favByUri = new Map(allFavorites.map((f) => [f.uri, f]));
    const recentPlaylists: Item[] = [];
    const toHydrate: string[] = [];
    for (const uri of playlistUris) {
      if (recentPlaylists.length + toHydrate.length >= playlistLimit) break;
      const match = favByUri.get(uri);
      if (match) recentPlaylists.push(match);
      else if (toHydrate.length < 6) toHydrate.push(uri);
    }

    if (toHydrate.length) {
      const hydrated = await Promise.allSettled(
        toHydrate.map(async (uri) => {
          const playlistId = uri.slice("spotify:playlist:".length).split("?")[0];
          if (!playlistId) return undefined;
          const res = await this.request("spotifyplus", "get_playlist", {
            entity_id: this.config.spotifyplus_entity,
            playlist_id: playlistId,
            exclude_items: true,
          });
          return item(res);
        }),
      );
      const hydratedMap = new Map<string, Item>();
      for (const h of hydrated) {
        if (h.status === "fulfilled" && h.value) {
          hydratedMap.set(h.value.uri, h.value);
        }
      }
      const ordered: Item[] = [];
      for (const uri of playlistUris) {
        const resolved = favByUri.get(uri) ?? hydratedMap.get(uri);
        if (resolved) ordered.push(resolved);
        if (ordered.length >= playlistLimit) break;
      }
      recentPlaylists.splice(0, recentPlaylists.length, ...ordered);
    }

    return {
      favorites: allFavorites.slice(0, perCategory),
      recent,
      recentPlaylists,
      ok,
    };
  }
  async queue(): Promise<Queue> {
    const result = await this.request("spotifyplus", "get_player_queue_info", {
      entity_id: this.config.spotifyplus_entity,
    });
    return {
      current: item(result.currently_playing),
      items: items(
        result.queue ?? ("currently_playing" in result ? [] : undefined),
      ),
    };
  }
  async play(target: string, uri: string) {
    const room = coordinatorRoom(this.hass, this.config, target);
    const response = await this.request(
      "script",
      (this.config.bounce_script ?? "script.spotify_play_on_sonos").slice(7),
      {
        spotifyplus_entity: this.config.spotifyplus_entity,
        target_sonos_name: room.spotify_name,
        sonos_entity_id: room.entity_id,
        bounce_device_name:
          this.config.bounce_device_name?.trim() || "HA Bounce",
        uri,
      },
    );
    if (
      response.mode !== "spotify_connect" &&
      response.mode !== "sonos_local_queue"
    )
      throw Error("Playback script returned no session mode.");
    return response.mode;
  }
  async transfer(target: string) {
    const room = coordinatorRoom(this.hass, this.config, target);
    return this.hass.callService("spotifyplus", "player_transfer_playback", {
      entity_id: this.config.spotifyplus_entity,
      device_id: room.spotify_name,
      play: true,
      force_activate_device: true,
    });
  }
  async add(target: string, uri: string) {
    const room = coordinatorRoom(this.hass, this.config, target);
    return this.hass.callService("spotifyplus", "add_player_queue_items", {
      entity_id: this.config.spotifyplus_entity,
      device_id: room.spotify_name,
      uris: uri,
    });
  }
}
