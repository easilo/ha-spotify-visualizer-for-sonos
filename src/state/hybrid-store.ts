import type { Hass, CardConfig, Mode } from "../types";
import { extractSpotifyTrackId } from "./audio-features";
import { group } from "./sonos-service";

function normalizeTitle(title?: string) {
  return (title ?? "")
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .toLowerCase();
}

const TRACK_SPECIFIC_URI_RE =
  /^(?:x-sonos-spotify:)?spotify(?::|%3a)track(?::|%3a)[A-Za-z0-9_-]+(?:[?#].*)?$/i;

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
  const entity = sonos;
  const attrs = entity?.attributes ?? {};
  const playing = entity?.state === "playing";
  const paused = entity?.state === "paused";
  const idle =
    unavailable ||
    ["idle", "off", "standby"].includes(entity?.state ?? "") ||
    (paused && now - Date.parse(entity?.last_changed ?? "") > 300000);
  const matched =
    !!speaker &&
    remote?.source?.trim().toLowerCase() ===
      speaker.spotify_name.trim().toLowerCase() &&
    ["playing", "paused"].includes(spotify?.state ?? "");
  const source = attrs.source || "";
  const content = attrs.media_content_id || "";
  const sonosTitle = normalizeTitle(attrs.media_title);
  const remoteTitle = normalizeTitle(remote?.media_title);
  const titleMatch = !!sonosTitle && sonosTitle === remoteTitle;
  const isSpotify =
    /spotify/i.test(source) ||
    /spotify/i.test(content) ||
    (!source &&
      matched &&
      (!content ||
        (/^x-rincon-queue:/i.test(content) &&
          (spotify?.state === "playing" || titleMatch)) ||
        titleMatch));
  const mode: Mode = idle
    ? "idle"
    : !isSpotify
      ? "sonos_other"
      : fallback || !matched
        ? "sonos_local_queue"
        : "spotify_connect";
  const metadata = mode === "spotify_connect" ? remote : undefined;
  // A Sonos stream can keep the same proxy URL and content ID across tracks.
  // Keep stale SpotifyPlus metadata out of the art while its poll catches up.
  const sameTrack = !!metadata && titleMatch;
  const needsMetadataRefresh =
    mode === "spotify_connect" && !sameTrack && !!sonosTitle;
  const rawDuration =
    attrs.media_duration ??
    (sameTrack ? metadata?.media_duration : undefined);
  const duration =
    typeof rawDuration === "number" &&
    Number.isFinite(rawDuration) &&
    rawDuration > 0
      ? rawDuration
      : 0;
  const sonosUpdated = Date.parse(attrs.media_position_updated_at ?? "");
  const remotePos =
    sameTrack && spotify?.state === entity?.state
      ? metadata?.media_position
      : undefined;
  const remoteUpdated =
    typeof remotePos === "number" && Number.isFinite(remotePos)
      ? Date.parse(metadata?.media_position_updated_at ?? "")
      : Number.NaN;
  const useRemotePosition =
    typeof remotePos === "number" &&
    Number.isFinite(remotePos) &&
    Number.isFinite(remoteUpdated) &&
    (!Number.isFinite(sonosUpdated) || remoteUpdated > sonosUpdated);
  const sonosPos =
    typeof attrs.media_position === "number" &&
    Number.isFinite(attrs.media_position)
      ? attrs.media_position
      : 0;
  const rawPosition = useRemotePosition ? remotePos : sonosPos;
  const positionUpdatedAt = useRemotePosition
    ? metadata?.media_position_updated_at
    : attrs.media_position_updated_at;
  const updated = useRemotePosition ? remoteUpdated : sonosUpdated;
  const elapsed =
    playing && Number.isFinite(updated)
      ? Math.max(0, (now - updated) / 1000)
      : 0;
  const estimated = Math.max(0, rawPosition + elapsed);
  const position = duration > 0 ? Math.min(duration, estimated) : estimated;
  const trackId =
    mode === "idle" || mode === "sonos_other"
      ? undefined
      : extractSpotifyTrackId(
          attrs.media_content_id,
          sameTrack ? metadata?.sp_track_uri_origin : undefined,
          sameTrack ? metadata?.media_content_id : undefined,
        );
  const trimmedContent = content.trim();
  const isTrackSpecificUri = TRACK_SPECIFIC_URI_RE.test(trimmedContent);
  const fallbackTrackKey =
    mode === "idle"
      ? undefined
      : isTrackSpecificUri
        ? trimmedContent
        : sonosTitle
          ? `${trimmedContent}|${sonosTitle}`
          : undefined;
  const art =
    attrs.entity_picture ||
    (sameTrack
      ? metadata?.entity_picture || metadata?.sp_nowplaying_image_url
      : undefined);
  const seed = [
    content,
    attrs.media_title,
    attrs.media_artist,
    attrs.media_album_name,
  ].join("|");
  let artKey = 0;
  for (let i = 0; i < seed.length; i++)
    artKey = (Math.imul(31, artKey) + seed.charCodeAt(i)) >>> 0;
  const versionProxy = (url?: string) =>
    url?.startsWith("/api/media_player_proxy/")
      ? url + (url.includes("?") ? "&" : "?") + "track=" + artKey.toString(36)
      : url;
  const versionedArt = versionProxy(art);
  const artCandidates = Array.from(
    new Set(
      [
        versionedArt,
        sameTrack ? versionProxy(metadata?.entity_picture) : undefined,
        sameTrack ? metadata?.sp_nowplaying_image_url : undefined,
      ].filter((url): url is string => !!url),
    ),
  );
  return {
    room,
    transport: room.coordinator,
    mode,
    playing,
    muted: room.muted,
    unavailable,
    trackId,
    fallbackTrackKey,
    duration,
    position,
    rawPosition,
    positionUpdatedAt,
    source: source || "Audio",
    label: speaker?.label ?? attrs.friendly_name ?? room.coordinator,
    // A player that omits the title can still display a Connect title.
    // A blank title during a transition must not revive the previous track.
    title: (attrs.media_title ?? metadata?.media_title)?.trim() || source || "Sonos",
    subtitle: [
      attrs.media_artist || (sameTrack ? metadata?.media_artist : undefined),
      attrs.media_album_name ||
        (sameTrack ? metadata?.media_album_name : undefined),
    ]
      .filter(Boolean)
      .join(" · "),
    art: versionedArt,
    artCandidates,
    needsMetadataRefresh,
    seed,
    shuffle: attrs.shuffle ?? metadata?.shuffle ?? false,
    repeat: attrs.repeat ?? metadata?.repeat ?? "off",
  };
}
export type Playback = ReturnType<typeof playback>;
