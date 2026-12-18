import "./src/index";
import type { SpotifySonosCard } from "./src/card";
import type { CardConfig, Hass, ThemeId } from "./src/types";
import { save as savePref } from "./src/state/preferences";
import { parse } from "yaml";
import example from "./ha-config/example-card.yaml?raw";

const card = document.querySelector<SpotifySonosCard>("spotify-sonos-card")!;
const config: CardConfig = parse(example);
const songs = [
  ["Neon Tides", "Rose", 338],
  ["Lunar Arcade", "Cyan", 183],
  ["Soft Focus", "Violet", 266],
  ["Sunroom", "Amber", 35],
  ["Satellite", "Blue", 215],
  ["Afterimage", "Mint", 152],
  ["Daybreak", "Coral", 9],
  ["Northbound", "Lime", 85],
] as const;
const artwork = document.querySelector<HTMLSelectElement>("#artwork")!;
const themeSelect = document.querySelector<HTMLSelectElement>("#theme");
const catalog = songs.map(([name, color, hue], i) => {
  const option = document.createElement("option");
  option.textContent = color;
  option.value = String(i);
  artwork.append(option);
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
 <defs><linearGradient id="sky" x2="0.3" y2="1"><stop stop-color="hsl(${hue},60%,14%)"/><stop offset=".7" stop-color="hsl(${hue},95%,57%)"/><stop offset="1" stop-color="hsl(${hue},91%,74%)"/></linearGradient></defs>
 <rect width="300" height="300" fill="url(#sky)"/>
 <circle cx="${104 + i * 13}" cy="132" r="76" fill="hsl(${hue},92%,85%)"/>
 <path d="M0 190L72 144L119 181L196 127L255 166L300 140V300H0" fill="hsl(${hue},55%,26%)"/>
 <path d="M0 155L90 207L222 170L300 201V300H0" fill="hsl(${hue},55%,10%)"/>
 ${Array.from({ length: 14 }, (_, j) => `<path d="M${88 - j * 5} ${207 + j * 7}h${124 + j * 10}" stroke="hsl(${hue},96%,68%)" opacity="${0.72 - j * 0.05}"/>`).join("")}
 </svg>`;
  return {
    name,
    uri: "spotify:track:" + i,
    artists: [{ name: "Echo Harbor" }],
    image_url: "data:image/svg+xml," + encodeURIComponent(art),
  };
});
let index = 0;
let queue = catalog.slice(1);
artwork.onchange = () => {
  index = Number(artwork.value);
  queue = [...catalog.slice(index + 1), ...catalog.slice(0, index)];
  show();
};
let active = config.default_speaker;
const states: Hass["states"] = {};
for (const speaker of config.speakers)
  states[speaker.entity_id] = {
    state: "idle",
    attributes: { volume_level: 0.4, group_members: [speaker.entity_id] },
  };
function show(mode = "Spotify") {
  artwork.value = String(index);
  const song = catalog[index];
  const player = states[active]!;
  player.state = mode === "Idle" ? "idle" : "playing";
  Object.assign(player.attributes, {
    source: mode === "TV" ? "TV" : "Spotify",
    media_title: mode === "TV" ? "Television" : song.name,
    media_artist: mode === "TV" ? "HDMI ARC" : "Echo Harbor",
    media_album_name: mode === "TV" ? "" : "Night Drive",
    media_duration: mode === "TV" ? 0 : 245,
    media_position: 24,
    media_position_updated_at: new Date().toISOString(),
    media_content_id: mode === "TV" ? "tv" : song.uri,
    entity_picture: mode === "TV" ? undefined : song.image_url,
  });
  states[config.spotifyplus_entity] = {
    state: mode === "Spotify" ? "playing" : "idle",
    attributes: {
      source: config.speakers.find((s) => s.entity_id === active)!.spotify_name,
      media_title: song.name,
    },
  };
  sync();
}
function sync() {
  card.hass = { ...hass };
}
function members(ids: string[]) {
  for (const id of ids) states[id]!.attributes.group_members = ids;
}
function play(uri: unknown) {
  if (uri === "spotify:playlist:night-drive") uri = catalog[0].uri;
  if (uri === "spotify:playlist:sunroom-chill") uri = catalog[3].uri;
  index = Math.max(
    0,
    catalog.findIndex((s) => s.uri === uri),
  );
  show();
}
const hass: Hass = {
  states,
  async callService(domain, action, data) {
    // Sonos accepts timer commands without publishing a countdown attribute.
    if (["input_select", "homeassistant", "sonos"].includes(domain)) return;
    if (domain === "spotifyplus") {
      if (action === "add_player_queue_items")
        queue.push(catalog.find((s) => s.uri === data.uris)!);
      else {
        active = config.speakers.find(
          (s) => s.spotify_name === data.device_id,
        )!.entity_id;
        show();
      }
      return;
    }
    const ids = Array.isArray(data.entity_id)
      ? data.entity_id.map(String)
      : [String(data.entity_id)];
    if (action === "volume_mute") {
      for (const targetId of ids) {
        const target = states[targetId];
        if (target)
          target.attributes.is_volume_muted = Boolean(data.is_volume_muted);
      }
      sync();
      return;
    }
    const id = ids[0];
    const entity = states[id];
    if (!entity) return;
    const attrs = entity.attributes;
    switch (action) {
      case "media_play_pause":
        if (entity.state === "playing")
          attrs.media_position! +=
            (Date.now() - Date.parse(attrs.media_position_updated_at!)) / 1000;
        entity.state = entity.state === "playing" ? "paused" : "playing";
        attrs.media_position_updated_at = new Date().toISOString();
        break;
      case "media_next_track": {
        if (!queue.length)
          queue = [...catalog.slice(index + 1), ...catalog.slice(0, index)];
        play(queue.shift()?.uri ?? catalog[(index + 1) % catalog.length].uri);
        break;
      }
      case "media_previous_track":
        play(catalog[(index + catalog.length - 1) % catalog.length].uri);
        break;
      case "media_seek":
        attrs.media_position = Number(data.seek_position);
        attrs.media_position_updated_at = new Date().toISOString();
        break;
      case "volume_set":
        attrs.volume_level = Number(data.volume_level);
        break;
      case "shuffle_set":
        attrs.shuffle = Boolean(data.shuffle);
        break;
      case "repeat_set":
        attrs.repeat = String(data.repeat);
        break;
      case "join":
        members([
          ...new Set([
            ...(attrs.group_members ?? [id]),
            ...(data.group_members as string[]),
          ]),
        ]);
        break;
      case "unjoin":
        members((attrs.group_members ?? []).filter((m) => m !== id));
        members([id]);
        break;
    }
    sync();
  },
  async callWS({ domain, service, service_data }) {
    const data = service_data as Record<string, unknown>;
    if (domain === "script") {
      active = config.speakers.find(
        (s) => s.spotify_name === data.target_sonos_name,
      )!.entity_id;
      play(data.uri);
      return { response: { mode: "spotify_connect" } };
    }
    const result =
      service === "get_player_queue_info"
        ? { currently_playing: catalog[index], queue }
        : service === "get_playlist_favorites"
          ? {
              items: [
                {
                  name: "Night Drive Mix",
                  uri: "spotify:playlist:night-drive",
                  image_url: catalog[0].image_url,
                },
                {
                  name: "Sunroom Chill",
                  uri: "spotify:playlist:sunroom-chill",
                  image_url: catalog[3].image_url,
                },
              ],
            }
          : service === "get_player_recent_tracks"
            ? {
                items: catalog.slice(0, 4).map((track) => ({ track })),
              }
            : {
                items: catalog.filter((s) =>
                  s.name
                    .toLowerCase()
                    .includes(String(data.criteria).toLowerCase()),
                ),
              };
    return { response: { result } };
  },
};
const initialTheme: ThemeId =
  themeSelect?.value === "album" ? "album" : "dark-technical";
savePref("theme", initialTheme);
card.setConfig({ ...config, theme: initialTheme });
if (themeSelect) {
  themeSelect.value = initialTheme;
  themeSelect.onchange = () => {
    const next = themeSelect.value === "album" ? "album" : "dark-technical";
    savePref("theme", next);
    card.setConfig({ ...config, theme: next });
    sync();
  };
}
document
  .querySelectorAll("button")
  .forEach((btn) => (btn.onclick = () => show(btn.textContent!)));
show();
