import { it, expect, vi, beforeEach, afterEach, describe } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import fixtures from "../fixtures/spotifyplus-responses.json";
import { validateConfig, type CardConfig, type Hass } from "../src/types";
import {
  clearAudioFeaturesCache,
  extractSpotifyTrackId,
  fetchAudioFeatures,
} from "../src/state/audio-features";
import { playback } from "../src/state/hybrid-store";
import {
  command,
  group,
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
it("refreshes proxy artwork when Sonos reuses a stream URL across tracks", () => {
  const attrs = hass.states[a]!.attributes;
  attrs.entity_picture =
    "/api/media_player_proxy/media_player.den?token=fixture";
  attrs.media_title = "First";
  const first = playback(hass, config, b, time);
  attrs.media_title = "Second";
  const second = playback(hass, config, b, time);
  expect(second.art).not.toBe(first.art);
  expect(second.art).toContain("?token=fixture&track=");
  expect(second.transport).toBe(a);
  expect(playback(hass, config, b, time + 1000).art).toBe(second.art);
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
  expect(callWS.mock.calls[0][0].service_data).not.toHaveProperty(
    "spotify_bridge",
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

describe("extractSpotifyTrackId", () => {
  const validId = "4cOdK2wGLETKBW3PvgPWqT";

  it("parses raw and Sonos-encoded Spotify track URIs", () => {
    expect(extractSpotifyTrackId(`spotify:track:${validId}`)).toBe(validId);
    expect(
      extractSpotifyTrackId(
        `x-sonos-spotify:spotify%3atrack%3a${validId}?sid=9&flags=8232`,
      ),
    ).toBe(validId);
    expect(
      extractSpotifyTrackId(
        `x-sonos-spotify:spotify%3Atrack%3A${validId}?sid=9&flags=8232`,
      ),
    ).toBe(validId);
  });

  it("picks the first valid ID across multiple candidate values", () => {
    expect(
      extractSpotifyTrackId(
        undefined,
        "x-rincon-queue:RINCON_123#0",
        `spotify:track:${validId}`,
        "spotify:track:1111111111111111111111",
      ),
    ).toBe(validId);
  });

  it("returns undefined for non-Spotify URIs, short IDs, and 23-char IDs", () => {
    expect(extractSpotifyTrackId("tv", "https://example.com")).toBeUndefined();
    expect(extractSpotifyTrackId("spotify:track:short")).toBeUndefined();
    expect(extractSpotifyTrackId(`spotify:track:${validId}X`)).toBeUndefined();
  });
});

describe("fetchAudioFeatures", () => {
  const trackId = "4cOdK2wGLETKBW3PvgPWqT";
  const sampleFeatures = {
    tempo: 113.3,
    energy: 0.91,
    danceability: 0.72,
    loudness: -6.4,
    acousticness: 0.04,
    speechiness: 0.03,
  };

  afterEach(() => {
    clearAudioFeaturesCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.clear();
    }
  });

  it("parses valid ReccoBeats JSON and caches hits in memory", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [{ ...sampleFeatures, valence: 0.5 }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await fetchAudioFeatures(trackId);
    const second = await fetchAudioFeatures(trackId);

    expect(first).toEqual(sampleFeatures);
    expect(second).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses sessionStorage cache for both hits and cached null misses", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: [] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    clearAudioFeaturesCache();
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const missId = "1111111111111111111111";
    expect(await fetchAudioFeatures(missId)).toBeNull();
    clearAudioFeaturesCache();
    expect(await fetchAudioFeatures(missId)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null and caches miss on HTTP 500, empty content, and malformed fields", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ content: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          content: [{ ...sampleFeatures, tempo: Number.NaN }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const id500 = "aaaaaaaaaaaaaaaaaaaaaa";
    const idEmpty = "bbbbbbbbbbbbbbbbbbbbbb";
    const idMalformed = "cccccccccccccccccccccc";

    expect(await fetchAudioFeatures(id500)).toBeNull();
    expect(await fetchAudioFeatures(id500)).toBeNull();
    expect(await fetchAudioFeatures(idEmpty)).toBeNull();
    expect(await fetchAudioFeatures(idEmpty)).toBeNull();
    expect(await fetchAudioFeatures(idMalformed)).toBeNull();
    expect(await fetchAudioFeatures(idMalformed)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("returns null cleanly on timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchAudioFeatures(trackId);
    await vi.advanceTimersByTimeAsync(2501);

    expect(await pending).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null without caching when caller AbortSignal aborts an in-flight request", async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: [sampleFeatures] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchAudioFeatures(trackId, controller.signal);
    controller.abort();
    expect(await pending).toBeNull();

    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

it("computes group and playback mute state from member mute flags and volume average", () => {
  hass.states[a]!.attributes.is_volume_muted = true;
  hass.states[b]!.attributes.is_volume_muted = false;
  expect(group(hass, b).muted).toBe(false);
  expect(playback(hass, config, b, time).muted).toBe(false);

  hass.states[b]!.attributes.is_volume_muted = true;
  expect(group(hass, b).muted).toBe(true);
  expect(playback(hass, config, b, time).muted).toBe(true);

  hass.states[a]!.attributes.is_volume_muted = false;
  hass.states[b]!.attributes.is_volume_muted = false;
  hass.states[a]!.attributes.volume_level = 0.001;
  hass.states[b]!.attributes.volume_level = 0.001;
  expect(group(hass, b).muted).toBe(true);
  expect(playback(hass, config, b, time).muted).toBe(true);
});

it("resolves playback trackId from Sonos and SpotifyPlus metadata and clears on idle/other", () => {
  const sonosId = "4cOdK2wGLETKBW3PvgPWqT";
  const originId = "1111111111111111111111";
  const remoteId = "2222222222222222222222";

  hass.states[a]!.attributes.media_content_id = `x-sonos-spotify:spotify%3atrack%3a${sonosId}?sid=9`;
  expect(playback(hass, config, b, time).trackId).toBe(sonosId);

  hass.states[a]!.attributes.media_content_id = "x-rincon-queue:RINCON_123#0";
  hass.states[a]!.attributes.media_title = "Track";
  hass.states[config.spotifyplus_entity]!.attributes.sp_track_uri_origin = `spotify:track:${originId}`;
  expect(playback(hass, config, b, time).trackId).toBe(originId);

  delete hass.states[config.spotifyplus_entity]!.attributes.sp_track_uri_origin;
  hass.states[config.spotifyplus_entity]!.attributes.media_content_id = `spotify:track:${remoteId}`;
  expect(playback(hass, config, b, time).trackId).toBe(remoteId);

  hass.states[a]!.attributes.media_title = "Different Track";
  expect(playback(hass, config, b, time).trackId).toBeUndefined();

  hass.states[a]!.attributes.media_content_id = `spotify:track:${sonosId}`;
  hass.states[a]!.state = "idle";
  expect(playback(hass, config, b, time).trackId).toBeUndefined();

  hass.states[a]!.state = "playing";
  hass.states[a]!.attributes.media_content_id = "tv";
  hass.states[a]!.attributes.source = "TV";
  expect(playback(hass, config, b, time).trackId).toBeUndefined();
});

it("prefers fresher SpotifyPlus position for the same track when Sonos has not updated after an external seek", () => {
  hass.states[a]!.attributes.media_title = "Track";
  hass.states[a]!.attributes.media_duration = 180;
  hass.states[a]!.attributes.media_position = 10;
  hass.states[a]!.attributes.media_position_updated_at = new Date(
    time - 15000,
  ).toISOString();
  hass.states[config.spotifyplus_entity]!.attributes.media_position = 95;
  hass.states[config.spotifyplus_entity]!.attributes.media_position_updated_at =
    new Date(time - 2000).toISOString();

  const synced = playback(hass, config, b, time);
  expect(synced.position).toBe(97);
  expect(synced.rawPosition).toBe(95);

  // Ignore SpotifyPlus position if it is for a different track
  hass.states[config.spotifyplus_entity]!.attributes.media_title = "Old Track";
  expect(playback(hass, config, b, time).position).toBe(25);

  // Ignore SpotifyPlus position if Sonos has a fresher update
  hass.states[config.spotifyplus_entity]!.attributes.media_title = "Track";
  hass.states[a]!.attributes.media_position = 40;
  hass.states[a]!.attributes.media_position_updated_at = new Date(
    time - 1000,
  ).toISOString();
  expect(playback(hass, config, b, time).position).toBe(41);
});
