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
import { isCrossOrigin } from "../src/state/color-extractor";
import { playback } from "../src/state/hybrid-store";
import {
  claimAutoRotate,
  clearAutoRotateClaim,
  clearBeatOffset,
  clearRoomTheme,
  migrateBeatOffset,
  read as readPref,
  readBeatOffset,
  readRoomTheme,
  saveBeatOffset,
  saveRoomTheme,
  selectPreset,
  selectTheme,
  themeId,
  upgradeAutoRotateClaim,
} from "../src/state/preferences";
import { nextPresetId, presets } from "../src/visualizers/registry";
import { resolveVisualizerPalette } from "../src/themes/palette";
import {
  command,
  group,
  groupAll,
  setGroupVolume,
  setMute,
  setSleepTimer,
  toggleGroup,
  unjoinAll,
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
it("validates example config, edge cases, and script mapping", () => {
  validateConfig(config);
  const scriptYaml = readFileSync("ha-config/scripts.yaml", "utf8");
  const scripts = parse(scriptYaml);
  const script = scripts[config.bounce_script!.split(".")[1]];
  expect(script.mode).toBe("queued");
  expect(script.fields).toHaveProperty("sonos_entity_id");
  expect(scriptYaml).toContain("fallback_sonos | length > 0 and not is_artist");
  expect(scriptYaml).toContain("action: media_player.play_media");
  expect(scriptYaml).toContain("mode: sonos_local_queue");
  expect(scriptYaml).toContain("Verified direct Spotify Connect fallback");
  expect(scriptYaml).toContain("Fallback playback verification failed");
  expect(scriptYaml).toContain("error: true");

  expect(() => validateConfig(null as unknown as CardConfig)).toThrow();
  expect(() => validateConfig(undefined as unknown as CardConfig)).toThrow();
  expect(() =>
    validateConfig({ ...config, default_speaker: "missing" }),
  ).toThrow();
  expect(() => validateConfig({ ...config, speakers: [] })).toThrow();
  expect(() =>
    validateConfig({
      ...config,
      speakers: [
        config.speakers[0]!,
        {
          ...config.speakers[1]!,
          spotify_name: config.speakers[0]!.spotify_name.toLowerCase(),
        },
      ],
    }),
  ).toThrow();
  expect(() =>
    validateConfig({ ...config, bounce_device_name: "   " }),
  ).toThrow();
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
it("scales group levels additively, clamps, and recovers from silence", async () => {
  await setGroupVolume(hass, b, 0.25);
  await setGroupVolume(hass, b, 1);
  hass.states[a]!.attributes.volume_level = hass.states[
    b
  ]!.attributes.volume_level = 0;
  await setGroupVolume(hass, b, 0.4);
  hass.states[a]!.attributes.volume_level = 0;
  hass.states[b]!.attributes.volume_level = 0.5;
  await setGroupVolume(hass, b, 0.5);
  expect(callService.mock.calls.map((c) => c[2].volume_level)).toEqual([
    0, 0.5, 0.75, 1, 0.4, 0.4, 0.25, 0.75,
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
        sonos_entity_id: a,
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

  const store = new Map<string, string>();
  const cacheKey = "spotify-sonos-card:audio-features";

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });

  afterEach(() => {
    clearAudioFeaturesCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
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

  it("uses localStorage for both hits and cached null misses after a reload", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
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

  it("evicts the oldest result after 200 tracks without touching other HA data", async () => {
    const id = (n: number) => String(n).padStart(22, "0");
    store.set("other", "unchanged");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [sampleFeatures] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    for (let i = 0; i <= 200; i++) await fetchAudioFeatures(id(i));
    expect(JSON.parse(store.get(cacheKey)!)).toHaveLength(200);
    clearAudioFeaturesCache();
    expect(await fetchAudioFeatures(id(1))).toEqual(sampleFeatures);
    expect(await fetchAudioFeatures(id(200))).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(201);
    await fetchAudioFeatures(id(0));
    expect(fetchMock).toHaveBeenCalledTimes(202);
    expect(store.get("other")).toBe("unchanged");
  });

  it("drops expired and malformed rows and shrinks the cache under quota pressure", async () => {
    store.set(
      cacheKey,
      JSON.stringify([
        ["expired", { value: null, expiresAt: Date.now() - 1 }],
        ["older", { value: sampleFeatures }],
        [trackId, { value: { tempo: -1 } }],
      ]),
    );
    const setItem = vi
      .spyOn(localStorage, "setItem")
      .mockImplementationOnce(() => {
        throw new DOMException("Storage full", "QuotaExceededError");
      });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ content: [sampleFeatures] }),
      }),
    );
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(setItem).toHaveBeenCalledTimes(2);
    expect(JSON.parse(setItem.mock.calls[0][1])).toHaveLength(2);
    expect(JSON.parse(store.get(cacheKey)!)).toEqual([
      [trackId, { value: sampleFeatures }],
    ]);
  });

  it("stops retrying at zero capacity and retains the new result in memory", async () => {
    const previous = JSON.stringify(
      ["one", "two", "three"].map((id) => [id, { value: sampleFeatures }]),
    );
    store.set(cacheKey, previous);
    const setItem = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [sampleFeatures] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(setItem.mock.calls.map(([, raw]) => JSON.parse(raw).length)).toEqual([
      4, 2, 1,
    ]);
    expect(store.get(cacheKey)).toBe(previous);
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uses memory when persistent storage is unavailable", async () => {
    const denied = () => {
      throw new Error("Disabled");
    };
    vi.stubGlobal("localStorage", { getItem: denied, setItem: denied });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [sampleFeatures] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("expires an in-memory miss at 24 hours without reloading", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: [sampleFeatures] }),
      });
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchAudioFeatures(trackId)).toBeNull();
    store.clear();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000 - 1);
    expect(await fetchAudioFeatures(trackId)).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("negative-caches 404 and 200 empty content with a 24h TTL", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const id404 = "aaaaaaaaaaaaaaaaaaaaaa";
    const idEmpty = "bbbbbbbbbbbbbbbbbbbbbb";

    expect(await fetchAudioFeatures(id404)).toBeNull();
    expect(await fetchAudioFeatures(id404)).toBeNull();
    expect(await fetchAudioFeatures(idEmpty)).toBeNull();
    expect(await fetchAudioFeatures(idEmpty)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    clearAudioFeaturesCache();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000 + 1);
    expect(await fetchAudioFeatures(id404)).toEqual(sampleFeatures);
    expect(await fetchAudioFeatures(idEmpty)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("does not cache HTTP 500, HTTP 429, malformed payloads, or network errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          content: [{ ...sampleFeatures, tempo: Number.NaN }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const id500 = "aaaaaaaaaaaaaaaaaaaaaa";
    const id429 = "bbbbbbbbbbbbbbbbbbbbbb";
    const idMalformed = "cccccccccccccccccccccc";
    const idNetwork = "dddddddddddddddddddddd";

    expect(await fetchAudioFeatures(id500)).toBeNull();
    expect(await fetchAudioFeatures(id500)).toEqual(sampleFeatures);

    expect(await fetchAudioFeatures(id429)).toBeNull();
    expect(await fetchAudioFeatures(id429)).toEqual(sampleFeatures);

    expect(await fetchAudioFeatures(idMalformed)).toBeNull();
    expect(await fetchAudioFeatures(idMalformed)).toEqual(sampleFeatures);

    expect(await fetchAudioFeatures(idNetwork)).toBeNull();
    expect(await fetchAudioFeatures(idNetwork)).toEqual(sampleFeatures);

    expect(fetchMock).toHaveBeenCalledTimes(8);
  });

  it("returns null cleanly on timeout without caching the failure", async () => {
    vi.useFakeTimers();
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
        status: 200,
        json: async () => ({ content: [sampleFeatures] }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchAudioFeatures(trackId);
    await vi.advanceTimersByTimeAsync(2501);

    expect(await pending).toBeNull();
    expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent in-flight requests and handles shared aborts", async () => {
    let resolveFetch!: (value: unknown) => void;
    let sharedSignal: AbortSignal | undefined;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce((_url: string, init?: RequestInit) => {
        sharedSignal = init?.signal ?? undefined;
        return new Promise((resolve) => {
          resolveFetch = resolve;
        });
      })
      .mockImplementationOnce(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            sharedSignal = init?.signal ?? undefined;
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const c1 = new AbortController();
    const c2 = new AbortController();
    const p1 = fetchAudioFeatures(trackId, c1.signal);
    const p2 = fetchAudioFeatures(trackId, c2.signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Aborting one caller must not abort the shared fetch for remaining callers.
    c1.abort();
    expect(await p1).toBeNull();
    expect(sharedSignal?.aborted).toBe(false);

    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({ content: [sampleFeatures] }),
    });
    expect(await p2).toEqual(sampleFeatures);

    // Aborting all callers aborts the shared fetch.
    const otherId = "eeeeeeeeeeeeeeeeeeeeee";
    const c3 = new AbortController();
    const c4 = new AbortController();
    const p3 = fetchAudioFeatures(otherId, c3.signal);
    const p4 = fetchAudioFeatures(otherId, c4.signal);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    c3.abort();
    expect(sharedSignal?.aborted).toBe(false);
    c4.abort();
    expect(sharedSignal?.aborted).toBe(true);
    expect(await p3).toBeNull();
    expect(await p4).toBeNull();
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

it("treats protocol-relative URLs as cross-origin and relative/data/blob URLs as same-origin", () => {
  expect(isCrossOrigin("//cdn.example.com/cover.jpg")).toBe(true);
  expect(isCrossOrigin("https://i.scdn.co/image/abc")).toBe(true);
  expect(isCrossOrigin("/api/media_player_proxy/media_player.den")).toBe(false);
  expect(isCrossOrigin("data:image/png;base64,AAAA")).toBe(false);
  expect(isCrossOrigin("blob:https://example.com/123")).toBe(false);
});

it("persists preset to localStorage even when input_select.select_option fails", async () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  });
  try {
    callService.mockRejectedValueOnce(new Error("service unavailable"));
    await expect(
      selectPreset(hass, "mesh_grid", "input_select.visualizer_preset"),
    ).rejects.toThrow("service unavailable");
    expect(readPref("preset")).toBe("mesh_grid");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("handles mixed/unavailable group mute state and coordinator service payloads", async () => {
  // Ignore unavailable/unknown members when computing group mute state.
  hass.states[a]!.attributes.is_volume_muted = true;
  hass.states[b]!.state = "unavailable";
  expect(group(hass, a).muted).toBe(true);

  hass.states[a]!.state = "unknown";
  expect(group(hass, a).muted).toBe(false);

  // Restore active states and add an extra available + offline speaker.
  hass.states[a]!.state = "playing";
  hass.states[b]!.state = "playing";
  hass.states["media_player.kitchen"] = {
    state: "idle",
    attributes: { volume_level: 0.3 },
  };
  hass.states["media_player.offline"] = {
    state: "unavailable",
    attributes: {},
  };

  // Solo unjoin is a no-op.
  hass.states["media_player.kitchen"]!.attributes.group_members = [
    "media_player.kitchen",
  ];
  await toggleGroup(hass, "media_player.kitchen", "media_player.kitchen");
  expect(callService).not.toHaveBeenCalled();

  // setMute filters out unavailable speakers and skips empty lists.
  await setMute(hass, ["media_player.offline"], true);
  expect(callService).not.toHaveBeenCalled();
  await setMute(hass, [a, b, "media_player.offline"], true);
  expect(callService).toHaveBeenLastCalledWith("media_player", "volume_mute", {
    entity_id: [a, b],
    is_volume_muted: true,
  });

  // groupAll joins only available speakers not yet in the group via coordinator.
  await groupAll(hass, b, [
    a,
    b,
    "media_player.kitchen",
    "media_player.offline",
  ]);
  expect(callService).toHaveBeenLastCalledWith("media_player", "join", {
    entity_id: a,
    group_members: ["media_player.kitchen"],
  });

  // unjoinAll unjoins non-coordinator members.
  await unjoinAll(hass, b);
  expect(callService).toHaveBeenLastCalledWith("media_player", "unjoin", {
    entity_id: b,
  });

  // setSleepTimer routes to coordinator for both set and clear.
  await setSleepTimer(hass, b, 900);
  expect(callService).toHaveBeenLastCalledWith("sonos", "set_sleep_timer", {
    entity_id: a,
    sleep_time: 900,
  });
  await setSleepTimer(hass, b, null);
  expect(callService).toHaveBeenLastCalledWith("sonos", "clear_sleep_timer", {
    entity_id: a,
  });
  // Clamps > 7200s and rounds < 0.5s to clear instead of 0.
  await setSleepTimer(hass, b, 9999);
  expect(callService).toHaveBeenLastCalledWith("sonos", "set_sleep_timer", {
    entity_id: a,
    sleep_time: 7200,
  });
  await setSleepTimer(hass, b, 0.2);
  expect(callService).toHaveBeenLastCalledWith("sonos", "clear_sleep_timer", {
    entity_id: a,
  });
});

it("normalizes sameTrack Unicode titles, blocks empty-title leaks, guards x-rincon-queue, and preserves duration === 0 position", () => {
  const remoteId = "2222222222222222222222";
  hass.states[a]!.attributes.media_content_id = "x-rincon-queue:RINCON_123#0";
  hass.states[a]!.attributes.media_title = "Don\u2019t Stop";
  hass.states[config.spotifyplus_entity]!.attributes = {
    source: "Living Room",
    media_title: "don't stop",
    media_artist: "Fleetwood Mac",
    media_album_name: "Rumours",
    media_duration: 193,
    media_content_id: `spotify:track:${remoteId}`,
    entity_picture: "/api/media_player_proxy/sp",
  };
  const matched = playback(hass, config, b, time);
  expect(matched.mode).toBe("spotify_connect");
  expect(matched.needsMetadataRefresh).toBe(false);
  expect(matched.trackId).toBe(remoteId);
  expect(matched.subtitle).toBe("Fleetwood Mac · Rumours");

  // Different title flags needsMetadataRefresh and blocks remote metadata leak.
  hass.states[a]!.attributes.media_title = "Next Song";
  const stale = playback(hass, config, b, time);
  expect(stale.mode).toBe("spotify_connect");
  expect(stale.needsMetadataRefresh).toBe(true);
  expect(stale.trackId).toBeUndefined();
  expect(stale.subtitle).toBe("");

  // Empty Sonos title must not match or leak stale SpotifyPlus metadata.
  hass.states[a]!.attributes.media_title = "   ";
  delete hass.states[a]!.attributes.media_duration;
  const emptyTitle = playback(hass, config, b, time);
  expect(emptyTitle.title).toBe("Sonos");
  expect(emptyTitle.needsMetadataRefresh).toBe(false);
  expect(emptyTitle.trackId).toBeUndefined();
  expect(emptyTitle.subtitle).toBe("");
  expect(emptyTitle.duration).toBe(0);
  expect(emptyTitle.art).toBeUndefined();

  // Paused SpotifyPlus must not hijack non-Spotify x-rincon-queue playback.
  hass.states[a]!.attributes.media_title = "Local Library Track";
  hass.states[config.spotifyplus_entity]!.state = "paused";
  expect(playback(hass, config, b, time).mode).toBe("sonos_other");

  // duration === 0 does not clamp interpolated position to 0.
  hass.states[a]!.attributes.media_duration = 0;
  hass.states[a]!.attributes.media_position = 12;
  hass.states[a]!.attributes.media_position_updated_at = new Date(
    time - 5000,
  ).toISOString();
  expect(playback(hass, config, b, time).position).toBe(17);
});

it("guards blank search and fetches favorites and deduplicated recent tracks", async () => {
  const api = new SpotifyService(hass, config);
  expect(await api.search("tracks", "   ")).toEqual([]);
  expect(callWS).not.toHaveBeenCalled();

  callWS.mockResolvedValueOnce({
    response: {
      result: {
        items: [
          {
            uri: "spotify:playlist:1",
            name: "Chill Mix",
            owner: { display_name: "Hiki" },
            images: [{ url: "https://img/1.jpg" }],
          },
          { uri: "", name: "Invalid" },
        ],
      },
    },
  });
  expect(await api.favorites(5)).toEqual([
    {
      uri: "spotify:playlist:1",
      name: "Chill Mix",
      subtitle: "Hiki",
      image: "https://img/1.jpg",
    },
  ]);
  expect(callWS).toHaveBeenLastCalledWith(
    expect.objectContaining({
      domain: "spotifyplus",
      service: "get_playlist_favorites",
      return_response: true,
      service_data: { entity_id: config.spotifyplus_entity, limit: 5 },
    }),
  );

  callWS.mockRejectedValueOnce(new Error("ws down"));
  expect(await api.favorites()).toEqual([]);

  const trackA = fixtures.search_tracks.result.items[0];
  callWS.mockResolvedValueOnce({
    response: {
      result: {
        items: [{ track: trackA }, { track: trackA }, { track: null }],
      },
    },
  });
  expect(await api.recent(5)).toMatchObject([
    { uri: trackA.uri, name: trackA.name, subtitle: "Daft Punk" },
  ]);
  expect(callWS).toHaveBeenLastCalledWith(
    expect.objectContaining({
      domain: "spotifyplus",
      service: "get_player_recent_tracks",
      return_response: true,
      service_data: { entity_id: config.spotifyplus_entity, limit: 5 },
    }),
  );

  callWS.mockRejectedValueOnce(new Error("ws down"));
  expect(await api.recent()).toEqual([]);
});

it("extracts recently played playlists from recent track contexts and hydrates misses", async () => {
  const api = new SpotifyService(hass, config);
  callWS.mockImplementation(async (msg) => {
    if (msg.service === "get_playlist_favorites") {
      return {
        response: {
          result: {
            items: [
              {
                uri: "spotify:playlist:fav1",
                name: "Saved Chill",
                owner: { display_name: "You" },
              },
            ],
          },
        },
      };
    }
    if (msg.service === "get_player_recent_tracks") {
      return {
        response: {
          result: {
            items: [
              {
                context: { type: "playlist", uri: "spotify:playlist:ext2" },
                track: { uri: "spotify:track:1", name: "T1" },
              },
              {
                context: { type: "playlist", uri: "spotify:playlist:fav1" },
                track: { uri: "spotify:track:2", name: "T2" },
              },
              {
                context: { type: "playlist", uri: "spotify:playlist:ext2" },
                track: { uri: "spotify:track:3", name: "T3" },
              },
            ],
          },
        },
      };
    }
    if (msg.service === "get_playlist") {
      return {
        response: {
          result: {
            uri: "spotify:playlist:ext2",
            name: "Synthwave Radio",
            owner: { display_name: "Spotify" },
          },
        },
      };
    }
    return { response: { result: {} } };
  });

  const qp = await api.fetchQuickPlay(4, 8);
  expect(qp.ok).toBe(true);
  expect(qp.recentPlaylists.map((p) => p.name)).toEqual([
    "Synthwave Radio",
    "Saved Chill",
  ]);
  expect(
    callWS.mock.calls.filter((c) => c[0]?.service === "get_playlist"),
  ).toHaveLength(1);
});

it("validates theme and theme_select_entity config fields", () => {
  expect(() => validateConfig({ ...config, theme: "album" })).not.toThrow();
  expect(() =>
    validateConfig({ ...config, theme: "dark-technical" }),
  ).not.toThrow();
  expect(() =>
    validateConfig({
      ...config,
      theme_select_entity: "input_select.spotify_theme",
    }),
  ).not.toThrow();
  expect(() =>
    validateConfig({ ...config, theme: "neon" as CardConfig["theme"] }),
  ).toThrow("Invalid theme.");
  expect(() =>
    validateConfig({ ...config, theme_select_entity: "sensor.theme" }),
  ).toThrow("Invalid theme_select_entity.");
  expect(() =>
    validateConfig({ ...config, theme_select_entity: "" }),
  ).toThrow("Invalid theme_select_entity.");
  expect(() =>
    validateConfig({
      ...config,
      visualizer_auto_rotate: true,
      per_room_theme: true,
    }),
  ).not.toThrow();
  expect(() =>
    validateConfig({
      ...config,
      visualizer_auto_rotate: "yes" as unknown as boolean,
    }),
  ).toThrow("visualizer_auto_rotate must be a boolean.");
  expect(() =>
    validateConfig({
      ...config,
      per_room_theme: "yes" as unknown as boolean,
    }),
  ).toThrow("per_room_theme must be a boolean.");
});

it("resolves themeId in order: helper > localStorage > config > default, falling through invalid values", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  });
  try {
    const helper = "input_select.card_theme";
    expect(themeId(hass)).toBe("album");

    // Config acts as default when no helper or localStorage is set
    expect(themeId(hass, helper, "dark-technical")).toBe("dark-technical");

    // localStorage overrides config so Appearance overlay picks persist
    storage.set("spotify-sonos-card:theme", "album");
    expect(themeId(hass, helper, "dark-technical")).toBe("album");

    // Invalid localStorage falls through to config
    storage.set("spotify-sonos-card:theme", "invalid");
    expect(themeId(hass, helper, "dark-technical")).toBe("dark-technical");
    expect(themeId(hass, helper)).toBe("album");

    // Helper overrides localStorage and config
    storage.set("spotify-sonos-card:theme", "album");
    hass.states[helper] = { state: "dark-technical", attributes: {} };
    expect(themeId(hass, helper, "album")).toBe("dark-technical");

    // Invalid helper falls through to localStorage
    storage.set("spotify-sonos-card:theme", "dark-technical");
    hass.states[helper] = { state: "unknown", attributes: {} };
    expect(themeId(hass, helper, "album")).toBe("dark-technical");

    // selectTheme calls input_select.select_option and saves to localStorage even if service fails
    await selectTheme(hass, "dark-technical", helper);
    expect(callService).toHaveBeenCalledWith("input_select", "select_option", {
      entity_id: helper,
      option: "dark-technical",
    });
    expect(readPref("theme")).toBe("dark-technical");

    callService.mockRejectedValueOnce(new Error("offline"));
    await expect(selectTheme(hass, "album", helper)).rejects.toThrow("offline");
    expect(readPref("theme")).toBe("album");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("resolves visualizer palette for album vs dark-technical themes", () => {
  const albumPalette = {
    primary: "hsl(340 85% 58%)",
    secondary: "hsl(10 90% 72%)",
    glow: "hsl(340 90% 56% / .40)",
    surface: "#0d0d16",
  };
  expect(resolveVisualizerPalette(albumPalette, "album")).toBe(albumPalette);
  const darkTech = resolveVisualizerPalette(albumPalette, "dark-technical");
  expect(darkTech.surface).toBe("#05070a");
  expect(darkTech.primary).not.toBe(albumPalette.primary);
  expect(darkTech.primary).toMatch(/^#[0-9a-f]{6}$/);
  expect(darkTech.secondary).toMatch(/^#[0-9a-f]{6}$/);
  expect(darkTech.glow).toContain("0.22");
});

it("persists, updates, clears, and bounds per-track beat offsets in localStorage", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  });
  try {
    expect(readBeatOffset("trackA")).toBe(0);
    expect(readBeatOffset(undefined)).toBe(0);

    saveBeatOffset("trackA", 0.1234);
    saveBeatOffset("trackB", -0.085);
    expect(readBeatOffset("trackA")).toBe(0.123);
    expect(readBeatOffset("trackB")).toBe(-0.085);

    // Saving ~0 prunes the track entry cleanly
    saveBeatOffset("trackA", 0);
    expect(readBeatOffset("trackA")).toBe(0);
    expect(JSON.parse(storage.get("spotify-sonos-card:beat-offsets")!)).toEqual({
      trackB: -0.085,
    });

    // Clearing removes the entry
    clearBeatOffset("trackB");
    expect(readBeatOffset("trackB")).toBe(0);

    // Handles malformed storage gracefully
    storage.set("spotify-sonos-card:beat-offsets", "{bad json");
    expect(readBeatOffset("trackA")).toBe(0);
    storage.set("spotify-sonos-card:beat-offsets", JSON.stringify(["array"]));
    expect(readBeatOffset("trackA")).toBe(0);

    // Bounds stored entries to max 200 (evicts oldest)
    storage.clear();
    for (let i = 0; i < 205; i++) {
      saveBeatOffset(`track-${i}`, 0.05);
    }
    expect(readBeatOffset("track-0")).toBe(0);
    expect(readBeatOffset("track-4")).toBe(0);
    expect(readBeatOffset("track-5")).toBe(0.05);
    expect(readBeatOffset("track-204")).toBe(0.05);

    // Migrates fallback offset to resolved canonical track ID and prunes fallback entry
    storage.clear();
    saveBeatOffset("x-rincon-queue:R#0|song a", 0.115);
    migrateBeatOffset("x-rincon-queue:R#0|song a", "4cOdK2wGLETKBW3PvgPWqT");
    expect(readBeatOffset("x-rincon-queue:R#0|song a")).toBe(0);
    expect(readBeatOffset("4cOdK2wGLETKBW3PvgPWqT")).toBe(0.115);
    expect(JSON.parse(storage.get("spotify-sonos-card:beat-offsets")!)).toEqual({
      "4cOdK2wGLETKBW3PvgPWqT": 0.115,
    });
    // No-op migration preserves existing canonical offset when fallback has no saved entry
    migrateBeatOffset("x-rincon-queue:R#0|song a", "4cOdK2wGLETKBW3PvgPWqT");
    expect(readBeatOffset("4cOdK2wGLETKBW3PvgPWqT")).toBe(0.115);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("deduplicates shared auto-rotate claims across cards including late trackId upgrades", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  });
  try {
    const first = claimAutoRotate(
      "local",
      "media_player.den",
      { fallbackKey: "x-rincon-queue:R#0|song b" },
      () => "classic_spectrum",
    );
    expect(first).toEqual({ claimed: true, preset: "classic_spectrum" });

    // Second card seeing the same fallback key does not claim again
    const second = claimAutoRotate(
      "local",
      "media_player.den",
      { fallbackKey: "x-rincon-queue:R#0|song b" },
      () => "mesh_grid",
    );
    expect(second).toEqual({ claimed: false, preset: "classic_spectrum" });

    // Upgrading claim with late-resolved trackId prevents a second card seeing trackId from double-advancing
    upgradeAutoRotateClaim("local", "media_player.den", {
      trackId: "2222222222222222222222",
      fallbackKey: "x-rincon-queue:R#0|song b",
    });
    const third = claimAutoRotate(
      "local",
      "media_player.den",
      {
        trackId: "2222222222222222222222",
        fallbackKey: "x-rincon-queue:R#0|song b",
      },
      () => "mesh_grid",
    );
    expect(third).toEqual({ claimed: false, preset: "classic_spectrum" });

    // A genuinely new track claims and advances
    const next = claimAutoRotate(
      "local",
      "media_player.den",
      {
        trackId: "3333333333333333333333",
        fallbackKey: "x-rincon-queue:R#0|song c",
      },
      () => "mesh_grid",
    );
    expect(next).toEqual({ claimed: true, preset: "mesh_grid" });

    // Claims expire after the dedupe TTL window so later repeats can rotate again
    const later = claimAutoRotate(
      "local",
      "media_player.den",
      {
        trackId: "3333333333333333333333",
        fallbackKey: "x-rincon-queue:R#0|song c",
      },
      () => "equalizer_rings",
      Date.now() + 15_000,
    );
    expect(later).toEqual({ claimed: true, preset: "equalizer_rings" });

    // Clearing claim on idle/anchor allows immediate repeat sequence without waiting for TTL
    clearAutoRotateClaim("local", "media_player.den");
    const afterClear = claimAutoRotate(
      "local",
      "media_player.den",
      {
        trackId: "3333333333333333333333",
        fallbackKey: "x-rincon-queue:R#0|song c",
      },
      () => "wavy_form",
    );
    expect(afterClear).toEqual({ claimed: true, preset: "wavy_form" });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps reused Sonos stream URLs distinct by title while treating track-specific Spotify URIs as stable", () => {
  const attrs = hass.states[a]!.attributes;
  attrs.source = "Radio";
  attrs.media_content_id = "x-sonosapi-stream:s25111?sid=254";
  attrs.media_title = "First Song";
  const first = playback(hass, config, a, time);

  attrs.media_artist = "Band One";
  const enriched = playback(hass, config, a, time);
  expect(enriched.fallbackTrackKey).toBe(first.fallbackTrackKey);

  attrs.media_title = "Second Song";
  const second = playback(hass, config, a, time);
  expect(second.fallbackTrackKey).not.toBe(first.fallbackTrackKey);
  expect(second.fallbackTrackKey).toBe(
    "x-sonosapi-stream:s25111?sid=254|second song",
  );

  // Track-specific URI (such as demo spotify:track:0) stays stable across title changes
  attrs.source = "Spotify";
  attrs.media_content_id = "spotify:track:0";
  attrs.media_title = "Neon Tides";
  const demoTrack = playback(hass, config, a, time);
  expect(demoTrack.fallbackTrackKey).toBe("spotify:track:0");
});

it("cycles presets cleanly in nextPresetId", () => {
  expect(nextPresetId(presets[0]!.id)).toBe(presets[1]!.id);
  expect(nextPresetId(presets[presets.length - 1]!.id)).toBe(presets[0]!.id);
  expect(nextPresetId("unknown_preset")).toBe(presets[0]!.id);
});

it("resolves per-room themes while falling back to existing resolution order for other rooms", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  });
  try {
    const helper = "input_select.card_theme";
    const living = "media_player.living_room_sonos";
    const kitchen = "media_player.kitchen_sonos";

    // Without any per-room entry, resolution matches existing order identically
    expect(themeId(hass, helper, "dark-technical", living)).toBe(
      "dark-technical",
    );
    storage.set("spotify-sonos-card:theme", "album");
    expect(themeId(hass, helper, "dark-technical", living)).toBe("album");
    hass.states[helper] = { state: "dark-technical", attributes: {} };
    expect(themeId(hass, helper, "album", living)).toBe("dark-technical");

    // Saving a per-room theme overrides only that room; other rooms fall back to existing order
    saveRoomTheme(living, "album");
    expect(readRoomTheme(living)).toBe("album");
    expect(readRoomTheme(kitchen)).toBeUndefined();
    expect(themeId(hass, helper, "dark-technical", living)).toBe("album");
    expect(themeId(hass, helper, "album", kitchen)).toBe("dark-technical");

    // Omitting roomEntity preserves existing 3-arg resolution
    expect(themeId(hass, helper, "album")).toBe("dark-technical");

    // Clearing the per-room theme restores existing resolution order
    clearRoomTheme(living);
    expect(readRoomTheme(living)).toBeUndefined();
    expect(themeId(hass, helper, "album", living)).toBe("dark-technical");

    // Corrupted room-themes JSON falls back cleanly
    storage.set("spotify-sonos-card:room-themes", "{corrupt");
    expect(readRoomTheme(living)).toBeUndefined();
    expect(themeId(hass, undefined, "dark-technical", living)).toBe("album");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("shrinks the audio-features cache for legacy quota error names and codes", async () => {
  const store = new Map<string, string>();
  const cacheKey = "spotify-sonos-card:audio-features";
  const sampleFeatures = {
    tempo: 120,
    energy: 0.7,
    danceability: 0.6,
    loudness: -6,
    acousticness: 0.1,
    speechiness: 0.05,
  };
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  });
  try {
    const legacyErrors: Array<unknown> = [
      Object.assign(new Error("Firefox quota"), {
        name: "NS_ERROR_DOM_QUOTA_REACHED",
      }),
      Object.assign(new Error("WebKit quota"), {
        name: "QUOTA_EXCEEDED_ERR",
      }),
      { name: "UnknownError", code: 22 },
      { name: "UnknownError", code: 1014 },
    ];
    for (let i = 0; i < legacyErrors.length; i++) {
      clearAudioFeaturesCache();
      store.set(
        cacheKey,
        JSON.stringify([
          ["older1", { value: sampleFeatures }],
          ["older2", { value: sampleFeatures }],
        ]),
      );
      const trackId = `4cOdK2wGLETKBW3PvgPWq${i}`;
      const setItem = vi
        .spyOn(localStorage, "setItem")
        .mockImplementationOnce(() => {
          throw legacyErrors[i];
        });
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ content: [sampleFeatures] }),
        }),
      );
      expect(await fetchAudioFeatures(trackId)).toEqual(sampleFeatures);
      expect(setItem).toHaveBeenCalledTimes(2);
      const saved = JSON.parse(store.get(cacheKey)!) as Array<[string, unknown]>;
      expect(saved.map(([k]) => k)).toEqual([trackId]);
      setItem.mockRestore();
    }
  } finally {
    clearAudioFeaturesCache();
    vi.unstubAllGlobals();
  }
});

it("ignores stale group_members on an offline speaker when coordinator no longer lists it", () => {
  // b went offline with stale group_members pointing to a, while a ungrouped b
  hass.states[a] = {
    state: "playing",
    attributes: { volume_level: 0.4, group_members: [a], media_title: "Live" },
  };
  hass.states[b] = {
    state: "unavailable",
    attributes: { group_members: [a, b] },
  };
  const g = group(hass, b);
  expect(g.coordinator).toBe(b);
  expect(g.ids).toEqual([b]);
  const p = playback(hass, config, b, time);
  expect(p.unavailable).toBe(true);
  expect(p.mode).toBe("idle");

  // If a still actively lists b in its group_members, a remains coordinator
  hass.states[a]!.attributes.group_members = [a, b];
  expect(group(hass, b).coordinator).toBe(a);
});

it("sanitizes non-finite and negative media_duration and media_position in playback()", () => {
  hass.states[a]!.attributes.media_duration = -10;
  hass.states[a]!.attributes.media_position = Number.NaN;
  const p1 = playback(hass, config, a, time);
  expect(p1.duration).toBe(0);
  expect(p1.rawPosition).toBe(0);
  expect(Number.isFinite(p1.position)).toBe(true);

  hass.states[a]!.attributes.media_duration = Number.NaN;
  hass.states[a]!.attributes.media_position = Number.POSITIVE_INFINITY;
  const p2 = playback(hass, config, a, time);
  expect(p2.duration).toBe(0);
  expect(p2.rawPosition).toBe(0);
  expect(Number.isFinite(p2.position)).toBe(true);
});
