import "./src/index";
import type { SpotifySonosCard } from "./src/card";
import type { CardConfig, Hass } from "./src/types";
import { parse } from "yaml";
import example from "./ha-config/example-card.yaml?raw";

const card = document.querySelector<SpotifySonosCard>("spotify-sonos-card")!;
const config: CardConfig = parse(example);
const songs = [
  "Neon Tides",
  "Lunar Arcade",
  "Soft Focus",
  "Sunroom",
  "Satellite",
  "Afterimage",
  "Daybreak",
  "Northbound",
].map((name, i) => {
  const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
 <defs><linearGradient id="sky" x2="0.3" y2="1"><stop stop-color="#1c123d"/><stop offset=".7" stop-color="#ff4785"/><stop offset="1" stop-color="#ffaf72"/></linearGradient></defs>
 <rect width="300" height="300" fill="url(#sky)"/>
 <circle cx="150" cy="132" r="76" fill="#ffde94"/>
 <path d="M0 190L72 144L119 181L196 127L255 166L300 140V300H0" fill="#492359"/>
 <path d="M0 155L90 207L222 170L300 201V300H0" fill="#170f33"/>
 ${Array.from({ length: 14 }, (_, j) => `<path d="M${88 - j * 5} ${207 + j * 7}h${124 + j * 10}" stroke="#ff6196" opacity="${0.72 - j * 0.05}"/>`).join("")}
 </svg>`;
  return {
    name,
    uri: "spotify:track:" + i,
    artists: [{ name: "Echo Harbor" }],
    image_url: "data:image/svg+xml," + encodeURIComponent(art),
  };
});
let index = 0;
let queue = songs.slice(1);
let active = config.default_speaker;
const states: Hass["states"] = {};
for (const speaker of config.speakers)
  states[speaker.entity_id] = {
    state: "idle",
    attributes: { volume_level: 0.4, group_members: [speaker.entity_id] },
  };
function show(mode = "Spotify") {
  const song = songs[index];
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
  index = Math.max(
    0,
    songs.findIndex((s) => s.uri === uri),
  );
  show();
}
const hass: Hass = {
  states,
  async callService(domain, action, data) {
    if (domain === "spotifyplus") {
      if (action === "add_player_queue_items")
        queue.push(songs.find((s) => s.uri === data.uris)!);
      else {
        active = config.speakers.find(
          (s) => s.spotify_name === data.device_id,
        )!.entity_id;
        show();
      }
      return;
    }
    const id = String(data.entity_id);
    const entity = states[id]!;
    const attrs = entity.attributes;
    switch (action) {
      case "media_play_pause":
        if (entity.state === "playing")
          attrs.media_position! +=
            (Date.now() - Date.parse(attrs.media_position_updated_at!)) / 1000;
        entity.state = entity.state === "playing" ? "paused" : "playing";
        attrs.media_position_updated_at = new Date().toISOString();
        break;
      case "media_next_track":
        play(queue.shift()?.uri);
        break;
      case "media_previous_track":
        play(songs[(index + songs.length - 1) % songs.length].uri);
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
        members([...attrs.group_members!, ...(data.group_members as string[])]);
        break;
      case "unjoin":
        members(attrs.group_members!.filter((m) => m !== id));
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
        ? { currently_playing: songs[index], queue }
        : {
            items: songs.filter((s) =>
              s.name
                .toLowerCase()
                .includes(String(data.criteria).toLowerCase()),
            ),
          };
    return { response: { result } };
  },
};
card.setConfig(config);
document
  .querySelectorAll("button")
  .forEach((btn) => (btn.onclick = () => show(btn.textContent!)));
show();
