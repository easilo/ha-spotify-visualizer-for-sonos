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
    const result = await this.request("spotifyplus", `search_${type}`, {
      entity_id: this.config.spotifyplus_entity,
      criteria,
      limit: 10,
      limit_total: 10,
    });
    return items(result.items ?? record(result[type]).items).slice(0, 10);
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
        ...(room.spotify_bridge ? { spotify_bridge: room.spotify_bridge } : {}),
        bounce_device_name: this.config.bounce_device_name || "HA Bounce",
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
      device_id: room.spotify_bridge || room.spotify_name,
      play: true,
      force_activate_device: !room.spotify_bridge,
    });
  }
  async add(target: string, uri: string) {
    const room = coordinatorRoom(this.hass, this.config, target);
    const source =
      this.hass.states[this.config.spotifyplus_entity]?.attributes.source;
    return this.hass.callService("spotifyplus", "add_player_queue_items", {
      entity_id: this.config.spotifyplus_entity,
      device_id:
        source === room.spotify_bridge && source ? source : room.spotify_name,
      uris: uri,
    });
  }
}
