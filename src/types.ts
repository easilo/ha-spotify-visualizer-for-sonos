import { isThemeId, type ThemeId } from "./themes/registry";
import { presets } from "./visualizers/registry";

export type { ThemeId };

export interface Speaker {
  entity_id: string;
  spotify_name: string;
  label: string;
}
export interface CardConfig {
  type: string;
  spotifyplus_entity: string;
  bounce_script?: string;
  bounce_device_name?: string;
  visualizer_preset?: string;
  visualizer_select_entity?: string;
  visualizer_auto_rotate?: boolean;
  theme?: ThemeId;
  theme_select_entity?: string;
  per_room_theme?: boolean;
  default_speaker: string;
  poll_interval_seconds?: number;
  audio_features_lookup?: boolean;
  speakers: Speaker[];
}
export function validateConfig(config: CardConfig) {
  if (!config || typeof config !== "object")
    throw Error("Invalid card configuration.");
  const player = /^media_player\.[a-z0-9_]+$/;
  if (!player.test(config.spotifyplus_entity))
    throw Error("Set spotifyplus_entity to a media player.");
  if (
    !Array.isArray(config.speakers) ||
    !config.speakers.length ||
    config.speakers.some(
      (s) =>
        !s ||
        !player.test(s.entity_id) ||
        !s.spotify_name?.trim() ||
        !s.label?.trim(),
    ) ||
    new Set(config.speakers.map((s) => s.entity_id)).size !==
      config.speakers.length ||
    new Set(
      config.speakers.map((s) => s.spotify_name.trim().toLowerCase()),
    ).size !== config.speakers.length
  )
    throw Error(
      "Each speaker needs a unique media player entity_id, spotify_name and label.",
    );
  if (!config.speakers.some((s) => s.entity_id === config.default_speaker))
    throw Error("default_speaker must be in speakers.");
  if (
    !/^script\.[a-z0-9_]+$/.test(
      config.bounce_script ?? "script.spotify_play_on_sonos",
    )
  )
    throw Error("Invalid bounce_script.");
  if (
    config.bounce_device_name !== undefined &&
    (typeof config.bounce_device_name !== "string" ||
      !config.bounce_device_name.trim())
  )
    throw Error("Invalid bounce_device_name.");
  if (
    config.visualizer_preset !== undefined &&
    !presets.some((p) => p.id === config.visualizer_preset)
  )
    throw Error("Invalid visualizer_preset.");
  if (
    config.visualizer_select_entity &&
    !/^input_select\.[a-z0-9_]+$/.test(config.visualizer_select_entity)
  )
    throw Error("Invalid visualizer_select_entity.");
  if (
    config.visualizer_auto_rotate !== undefined &&
    typeof config.visualizer_auto_rotate !== "boolean"
  )
    throw Error("visualizer_auto_rotate must be a boolean.");
  if (config.theme !== undefined && !isThemeId(config.theme))
    throw Error("Invalid theme.");
  if (
    config.theme_select_entity !== undefined &&
    (typeof config.theme_select_entity !== "string" ||
      !/^input_select\.[a-z0-9_]+$/.test(config.theme_select_entity))
  )
    throw Error("Invalid theme_select_entity.");
  if (
    config.per_room_theme !== undefined &&
    typeof config.per_room_theme !== "boolean"
  )
    throw Error("per_room_theme must be a boolean.");
  const poll = config.poll_interval_seconds ?? 15;
  if (!Number.isFinite(poll) || poll < 1)
    throw Error("poll_interval_seconds must be at least 1.");
}

export interface Entity {
  state: string;
  last_changed?: string;
  attributes: {
    group_members?: string[];
    friendly_name?: string;
    volume_level?: number;
    is_volume_muted?: boolean;
    source?: string;
    media_content_id?: string;
    media_title?: string;
    media_artist?: string;
    media_album_name?: string;
    media_duration?: number;
    media_position?: number;
    media_position_updated_at?: string;
    entity_picture?: string;
    sp_nowplaying_image_url?: string;
    sp_track_uri_origin?: string;
    shuffle?: boolean;
    repeat?: string;
  };
}
export interface Hass {
  states: Record<string, Entity | undefined>;
  callService(
    domain: string,
    service: string,
    data: Record<string, unknown>,
  ): Promise<unknown>;
  callWS(message: Record<string, unknown>): Promise<unknown>;
}
export type Mode =
  "spotify_connect" | "sonos_local_queue" | "sonos_other" | "idle";
export const categories = ["tracks", "albums", "artists", "playlists"] as const;
export type Category = (typeof categories)[number];
export interface Item {
  name: string;
  uri: string;
  subtitle: string;
  image?: string;
}
export interface Queue {
  current?: Item;
  items: Item[];
}
