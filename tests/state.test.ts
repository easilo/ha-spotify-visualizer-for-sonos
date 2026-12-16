import { it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import fixtures from "../fixtures/spotifyplus-responses.json";
import { validateConfig, type CardConfig, type Hass } from "../src/types";
import { playback } from "../src/state/hybrid-store";
import {
  command,
  setGroupVolume,
  toggleGroup,
} from "../src/state/sonos-service";
import { SpotifyService } from "../src/state/spotify-service";
const config: CardConfig = parse(
  readFileSync("ha-config/example-card.yaml", "utf8"),
);
const [a, b] = config.speakers.map((s) => s.entity_id);
const callService = vi.fn(),
  callWS = vi.fn();
const time = Date.parse("2026-01-01T00:00:00Z");
let hass: Hass;
beforeEach(() => {
  vi.resetAllMocks();
  hass = {
    callService,
    callWS,
    states: {
      [a]: {
        state: "playing",
        attributes: {
          volume_level: 0.25,
          group_members: [a, b],
          media_content_id: "x-sonos-spotify:spotify%3atrack%3aX",
          media_position: 12,
          media_position_updated_at: new Date(time - 5000).toISOString(),
          media_duration: 60,
        },
      },
      [b]: {
        state: "playing",
        attributes: { volume_level: 0.75, group_members: [a, b] },
      },
      [config.spotifyplus_entity]: {
        state: "playing",
        attributes: { source: "Living Room", media_title: "Track" },
      },
    },
  };
});
it("uses Connect receiver metadata and controls but retains physical Sonos volume", async () => {
  const bridge = "Living Room | Music Assistant";
  const cfg = {
    ...config,
    speakers: [
      { ...config.speakers[0], spotify_bridge: bridge },
      config.speakers[1],
    ],
  };
  hass.states[a]!.attributes.media_title = "Spotify Connect";
  hass.states[a]!.attributes.media_content_id = "http://receiver/stream";
  Object.assign(hass.states[config.spotifyplus_entity]!.attributes, {
    source: bridge,
    volume_level: 1,
    media_duration: 301,
  });
  const state = playback(hass, cfg, b, time);
  expect(state).toMatchObject({
    title: "Track",
    duration: 301,
    transport: config.spotifyplus_entity,
    mode: "spotify_connect",
    room: { average: 0.5 },
  });
  callWS.mockResolvedValueOnce({ response: { mode: "spotify_connect" } });
  const api = new SpotifyService(hass, cfg);
  await api.play(b, "spotify:track:x");
  expect(callWS.mock.calls[0][0].service_data.spotify_bridge).toBe(bridge);
  await api.add(b, "spotify:track:y");
  expect(callService.mock.calls[0][2].device_id).toBe(bridge);
  hass.states[a]!.attributes.source = "TV";
  expect(playback(hass, cfg, b, time)).toMatchObject({
    transport: a,
    mode: "sonos_other",
  });
});
it("validates example config and script mapping", () => {
  validateConfig(config);
  const scripts = parse(readFileSync("ha-config/scripts.yaml", "utf8"));
  expect(scripts[config.bounce_script!.split(".")[1]].mode).toBe("queued");
  expect(() =>
    validateConfig({ ...config, default_speaker: "missing" }),
  ).toThrow();
  expect(() => validateConfig({ ...config, speakers: [] })).toThrow();
});
it("seeks and joins through the coordinator, unjoins the member", async () => {
  await command(hass, b, "media_seek", { seek_position: 5 });
  await toggleGroup(hass, b, "media_player.third");
  await toggleGroup(hass, a, b);
  expect(callService.mock.calls).toEqual([
    ["media_player", "media_seek", { entity_id: a, seek_position: 5 }],
    [
      "media_player",
      "join",
      { entity_id: a, group_members: ["media_player.third"] },
    ],
    ["media_player", "unjoin", { entity_id: b }],
  ]);
});
it("scales group levels, clamps, and recovers from silence", async () => {
  await setGroupVolume(hass, b, 0.25);
  await setGroupVolume(hass, b, 1);
  hass.states[a]!.attributes.volume_level = hass.states[
    b
  ]!.attributes.volume_level = 0;
  await setGroupVolume(hass, b, 0.4);
  expect(callService.mock.calls.map((c) => c[2].volume_level)).toEqual([
    0.125, 0.375, 0.5, 1, 0.4, 0.4,
  ]);
});
it("interpolates position, caps it, and expires paused playback", () => {
  expect(playback(hass, config, b, time)).toMatchObject({
    position: 17,
    mode: "spotify_connect",
    title: "Track",
  });
  expect(playback(hass, config, b, time + 60000).position).toBe(60);
  hass.states[a]!.state = "paused";
  hass.states[a]!.last_changed = new Date(time).toISOString();
  expect(playback(hass, config, b, time + 1).position).toBe(12);
  expect(playback(hass, config, b, time + 300001).mode).toBe("idle");
});
it("keeps non-Spotify audio and fallback sessions separate from remote metadata", () => {
  expect(playback(hass, config, b, time, true).mode).toBe("sonos_local_queue");
  hass.states[config.spotifyplus_entity]!.attributes.source = "Elsewhere";
  expect(playback(hass, config, b, time).mode).toBe("sonos_local_queue");
  Object.assign(hass.states[a]!.attributes, {
    media_content_id: "tv",
    source: "TV",
  });
  expect(playback(hass, config, b, time)).toMatchObject({
    mode: "sonos_other",
    title: "TV",
  });
});
it("handles both SpotifyPlus envelopes, limits search and parses empty queue", async () => {
  const api = new SpotifyService(hass, config);
  callWS
    .mockResolvedValueOnce({ response: fixtures.search_tracks })
    .mockResolvedValueOnce(fixtures.get_player_queue_info);
  expect(await api.search("tracks", "Daft Punk")).toMatchObject([
    { name: "Digital Love", subtitle: "Daft Punk" },
  ]);
  expect(callWS).toHaveBeenCalledWith(
    expect.objectContaining({
      return_response: true,
      service: "search_tracks",
      service_data: expect.objectContaining({ limit_total: 10 }),
    }),
  );
  expect(await api.queue()).toEqual({ current: undefined, items: [] });
  const track = fixtures.search_tracks.result.items[0];
  callWS.mockResolvedValueOnce({
    response: { result: { queue: [track, null], currently_playing: track } },
  });
  expect(await api.queue()).toMatchObject({
    current: { name: track.name },
    items: [{ uri: track.uri }],
  });
  callWS.mockResolvedValueOnce({});
  await expect(api.queue()).rejects.toThrow();
});
it("routes playback and transfers through the configured coordinator", async () => {
  const api = new SpotifyService(hass, config);
  callWS.mockResolvedValue({ response: { mode: "sonos_local_queue" } });
  expect(await api.play(b, "spotify:track:x")).toBe("sonos_local_queue");
  expect(callWS).toHaveBeenCalledWith(
    expect.objectContaining({
      domain: "script",
      service: "spotify_play_on_sonos",
      return_response: true,
      service_data: expect.objectContaining({
        target_sonos_name: "Living Room",
        bounce_device_name: "HA Bounce",
      }),
    }),
  );
  await api.transfer(b);
  expect(callService).toHaveBeenCalledWith(
    "spotifyplus",
    "player_transfer_playback",
    expect.objectContaining({
      device_id: "Living Room",
      force_activate_device: true,
    }),
  );
  hass.states[b]!.attributes.group_members = ["media_player.unknown", b];
  await expect(api.play(b, "spotify:track:x")).rejects.toThrow(/coordinator/);
});
