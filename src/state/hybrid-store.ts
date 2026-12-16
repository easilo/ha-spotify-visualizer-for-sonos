import type { Hass, CardConfig, Mode } from "../types";
import { group } from "./sonos-service";

export function playback(
  hass: Hass,
  config: CardConfig,
  target: string,
  now: number,
  fallback = false,
) {
  const room = group(hass, target);
  const speaker = config.speakers.find((s) => s.entity_id === room.coordinator);
  const sonos = hass.states[room.coordinator];
  const spotify = hass.states[config.spotifyplus_entity];
  const remote = spotify?.attributes;
  const unavailable =
    !sonos || ["unknown", "unavailable"].includes(sonos.state);
  // A Connect receiver feeds a generic HTTP stream into Sonos. The receiver
  // owns track metadata and transport. Sonos still owns grouping and volume.
  const viaBridge =
    !unavailable &&
    !!speaker?.spotify_bridge &&
    speaker.spotify_bridge === remote?.source &&
    ["playing", "paused"].includes(spotify?.state ?? "") &&
    (!sonos.attributes.source ||
      sonos.attributes.source === "Music Assistant") &&
    (sonos.attributes.media_title === "Spotify Connect" ||
      sonos.state === "idle");
  const entity = viaBridge ? spotify : sonos;
  const attrs = entity?.attributes ?? {};
  const playing = entity?.state === "playing";
  const paused = entity?.state === "paused";
  const idle =
    unavailable ||
    ["idle", "off", "standby"].includes(entity?.state ?? "") ||
    (paused && now - Date.parse(entity?.last_changed ?? "") > 300000);
  const matched =
    viaBridge ||
    (!!speaker &&
      remote?.source?.trim().toLowerCase() ===
        speaker.spotify_name.trim().toLowerCase() &&
      ["playing", "paused"].includes(spotify?.state ?? ""));
  const source = attrs.source || "";
  const content = attrs.media_content_id || "";
  const isSpotify =
    viaBridge ||
    /spotify/i.test(source) ||
    /spotify/i.test(content) ||
    (!source &&
      matched &&
      (!content ||
        /^x-rincon-queue:/i.test(content) ||
        (!!attrs.media_title && attrs.media_title === remote?.media_title)));
  const mode: Mode = idle
    ? "idle"
    : !isSpotify
      ? "sonos_other"
      : fallback || !matched
        ? "sonos_local_queue"
        : "spotify_connect";
  const metadata = mode === "spotify_connect" ? remote : undefined;
  const duration = attrs.media_duration ?? metadata?.media_duration ?? 0;
  const updated = Date.parse(attrs.media_position_updated_at ?? "");
  const elapsed =
    playing && Number.isFinite(updated)
      ? Math.max(0, (now - updated) / 1000)
      : 0;
  const position = Math.min(
    duration,
    Math.max(0, (attrs.media_position ?? 0) + elapsed),
  );
  return {
    room,
    transport: viaBridge ? config.spotifyplus_entity : room.coordinator,
    mode,
    playing,
    unavailable,
    duration,
    position,
    source: source || "Audio",
    label: speaker?.label ?? attrs.friendly_name ?? room.coordinator,
    title: attrs.media_title || metadata?.media_title || source || "Sonos",
    subtitle: [
      attrs.media_artist || metadata?.media_artist,
      attrs.media_album_name || metadata?.media_album_name,
    ]
      .filter(Boolean)
      .join(" · "),
    art: attrs.entity_picture || metadata?.entity_picture,
    seed: content || attrs.media_title || "",
    shuffle: attrs.shuffle ?? metadata?.shuffle ?? false,
    repeat: attrs.repeat ?? metadata?.repeat ?? "off",
  };
}
export type Playback = ReturnType<typeof playback>;
