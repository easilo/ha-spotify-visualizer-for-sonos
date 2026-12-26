// @vitest-environment happy-dom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import "../src/index";
import type { SpotifySonosCard } from "../src/card";
import { SpotifySonosCard as SpotifySonosCardClass } from "../src/card";
import type { Hass } from "../src/types";
import { presetId, selectPreset } from "../src/state/preferences";
import {
  computeBeatOffsetFromTaps,
  formatBeatOffsetMs,
} from "../src/visualizers/beat-sync";
import {
  clearPaletteCache,
  extractPalette,
  isCrossOrigin,
  neutral,
} from "../src/state/color-extractor";
import { clearAudioFeaturesCache } from "../src/state/audio-features";
import fixtures from "../fixtures/spotifyplus-responses.json";

const id = "media_player.den";
const callService = vi.fn(),
  callWS = vi.fn();
let card: SpotifySonosCard, hass: Hass, root: ShadowRoot;
const button = (name: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  localStorage.clear();
  clearAudioFeaturesCache();
  clearPaletteCache();
  hass = {
    callService,
    callWS,
    states: {
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_title: "Title",
          media_duration: 60,
          volume_level: 0.25,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Title" },
      },
    },
  };
  card = document.createElement("spotify-sonos-card") as SpotifySonosCard;
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  root = card.shadowRoot!;
});
afterEach(() => {
  card.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.useRealTimers();
});
it("stops animation while hidden and disconnects observers on removal", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  let onResize: ResizeObserverCallback | undefined;
  const observe = vi.fn((target: Element) => {
    onResize?.(
      [
        {
          target,
          contentRect: { width: 320, height: 180 },
        } as ResizeObserverEntry,
      ],
      {} as ResizeObserver,
    );
  });
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: ResizeObserverCallback) {
        onResize = cb;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    setTransform: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const request = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(41);
  const cancel = vi.spyOn(window, "cancelAnimationFrame");
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const canvas = document.createElement("sonos-visualizer-canvas");
  document.body.append(canvas);
  await vi.advanceTimersByTimeAsync(0);
  expect(observe).toHaveBeenCalledWith(canvas);
  expect(request).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(cancel).toHaveBeenCalledWith(41);
  expect(request).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
  canvas.remove();
  expect(disconnect).toHaveBeenCalled();
});

it("renders a real card and disables Spotify-only controls on TV", async () => {
  expect(root.querySelector(".badge")!.textContent).toContain("Spotify");
  expect(root.querySelector("footer")).toBeNull();
  button("Pause").click();
  expect(callService).toHaveBeenCalledWith("media_player", "media_play_pause", {
    entity_id: id,
  });
  hass.states[id]!.attributes.source = "TV";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(button("Shuffle").disabled).toBe(true);
  expect(button("Up next").disabled).toBe(true);
  expect(button("Pause").disabled).toBe(false);
});
it("debounces volume and cancels pending writes when detached", async () => {
  const input = root.querySelector<HTMLInputElement>(
    '[aria-label="Group volume"]',
  )!;
  for (const value of ["40", "50", "70"]) {
    input.value = value;
    input.dispatchEvent(new Event("input"));
  }
  await vi.advanceTimersByTimeAsync(119);
  expect(callService).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(callService).toHaveBeenCalledExactlyOnceWith(
    "media_player",
    "volume_set",
    { entity_id: id, volume_level: 0.7 },
  );
  input.value = "60";
  input.dispatchEvent(new Event("input"));
  card.remove();
  await vi.advanceTimersByTimeAsync(200);
  expect(callService).toHaveBeenCalledTimes(1);
});
it("discards late results from a previous query", async () => {
  let resolveFirst!: (value: unknown) => void;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  callWS.mockImplementation((msg: { service?: string; service_data?: { criteria?: string } }) => {
    if (
      msg.service === "get_playlist_favorites" ||
      msg.service === "get_player_recent_tracks"
    ) {
      return Promise.resolve({ response: { result: { items: [] } } });
    }
    if (msg.service === "search_tracks") {
      return msg.service_data?.criteria === "daft"
        ? first
        : Promise.resolve({ response: { result: { items: [] } } });
    }
    return Promise.resolve({ response: { result: { items: [] } } });
  });
  button("Search Spotify").click();
  await card.updateComplete;
  const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  for (const value of ["daft", "new"]) {
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await vi.advanceTimersByTimeAsync(350);
  }
  resolveFirst({ response: fixtures.search_tracks });
  await vi.advanceTimersByTimeAsync(1);
  expect(root.textContent).toContain("No results");
  expect(root.textContent).not.toContain("Digital Love");
});
it("spaces skips and requires confirmation beyond five", async () => {
  const tracks = Array.from({ length: 6 }, (_, i) => ({
    uri: "spotify:track:" + (i % 5),
    name: "Song " + i,
  }));
  callWS.mockResolvedValue({ response: { result: { queue: tracks } } });
  button("Up next").click();
  await vi.advanceTimersByTimeAsync(0);
  const rows = root.querySelectorAll<HTMLButtonElement>("button.row");
  rows[5].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Replace the queue");
  expect(root.querySelectorAll("dialog section")).toHaveLength(1);
  expect(callWS).toHaveBeenCalledTimes(1);
  expect(callService).not.toHaveBeenCalled();
  rows[1].click();
  await vi.advanceTimersByTimeAsync(349);
  expect(callService).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(callService).toHaveBeenCalledTimes(2);
});
it("stores local preferences and honors changes to the global helper", async () => {
  const helper = "input_select.style";
  await selectPreset(hass, "particle_dance", helper);
  expect(callService).toHaveBeenCalledWith("input_select", "select_option", {
    entity_id: helper,
    option: "particle_dance",
  });
  expect(presetId(hass)).toBe("particle_dance");
  hass.states[helper] = { state: "wavy_form", attributes: {} };
  expect(presetId(hass, helper)).toBe("wavy_form");
});
it("returns the neutral fallback on a tainted canvas and only sets CORS for cross-origin artwork", async () => {
  const seen: Array<{ src: string; crossOrigin?: string }> = [];
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      crossOrigin?: string;
      async decode() {
        seen.push({ src: this.src, crossOrigin: this.crossOrigin });
      }
    },
  );
  const getImageData = vi.fn(() => {
    throw new DOMException("Tainted", "SecurityError");
  });
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData,
  } as unknown as CanvasRenderingContext2D);
  expect(isCrossOrigin("/api/media_player_proxy/test")).toBe(false);
  expect(isCrossOrigin("https://i.scdn.co/image/abc")).toBe(true);
  expect(await extractPalette("/api/media_player_proxy/test")).toEqual(neutral);
  expect(await extractPalette("https://i.scdn.co/image/abc")).toEqual(neutral);
  expect(seen).toEqual([
    { src: "/api/media_player_proxy/test", crossOrigin: undefined },
    { src: "https://i.scdn.co/image/abc", crossOrigin: "anonymous" },
  ]);
  expect(getImageData).toHaveBeenCalledTimes(2);
});
it("always follows album cover colors without hot pink lock and updates both host and card", async () => {
  localStorage.setItem("spotify-sonos-card:locked", "true");
  vi.stubGlobal(
    "Image",
    class {
      async decode() {}
    },
  );
  let data = new Uint8ClampedArray([255, 0, 0, 255]);
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => ({ data }),
  } as unknown as CanvasRenderingContext2D);
  const attrs = hass.states[id]!.attributes;
  attrs.entity_picture = "/api/media_player_proxy/media_player.den?token=test";
  for (const [title, hue] of [
    ["Red", "0"],
    ["Blue", "240"],
  ]) {
    attrs.media_title = title;
    card.hass = { ...hass };
    await vi.advanceTimersByTimeAsync(1);
    const expected = `hsl(${hue} 88% 52%)`;
    expect(root.querySelector("ha-card")!.getAttribute("style")).toBeNull();
    expect(card.style.getPropertyValue("--accent-primary")).toBe(expected);
    expect(card.style.getPropertyValue("--accent-tint")).toBeTruthy();
    expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
      palette: { primary: expected },
    });
    data = new Uint8ClampedArray([0, 0, 255, 255]);
  }
  button("Appearance").click();
  await card.updateComplete;
  expect(root.textContent).not.toContain("Hot pink");
  expect(root.textContent).not.toContain("Dynamic album colors");
});
it("falls back to SpotifyPlus cover URL when the Sonos proxy fails to load", async () => {
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      async decode() {
        if (this.src.startsWith("/api/media_player_proxy/"))
          throw new Error("proxy unavailable");
      }
    },
  );
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([0, 200, 100, 255]) }),
  } as unknown as CanvasRenderingContext2D);
  hass.states[id]!.attributes.entity_picture =
    "/api/media_player_proxy/media_player.den?token=bad";
  hass.states["media_player.sp"]!.attributes.media_title = "Title";
  hass.states["media_player.sp"]!.attributes.sp_nowplaying_image_url =
    "https://i.scdn.co/image/ok";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(1);
  expect(card.style.getPropertyValue("--accent-primary")).toBe(
    "hsl(150 88% 52%)",
  );
});
it("steps group and speaker volume with minus and plus buttons", async () => {
  button("Volume up").click();
  button("Volume up").click();
  await vi.advanceTimersByTimeAsync(120);
  expect(callService).toHaveBeenLastCalledWith("media_player", "volume_set", {
    entity_id: id,
    volume_level: 0.35,
  });
  await vi.advanceTimersByTimeAsync(1500);
  hass.states[id]!.attributes.volume_level = 0.03;
  card.hass = { ...hass };
  await card.updateComplete;
  button("Volume down").click();
  await vi.advanceTimersByTimeAsync(120);
  expect(callService).toHaveBeenLastCalledWith("media_player", "volume_set", {
    entity_id: id,
    volume_level: 0,
  });
  button("Speakers & groups").click();
  await card.updateComplete;
  button("Den volume up").click();
  await vi.advanceTimersByTimeAsync(120);
  expect(callService).toHaveBeenLastCalledWith("media_player", "volume_set", {
    entity_id: id,
    volume_level: 0.08,
  });
});

it("fetches ReccoBeats audio features on Spotify track change and passes them to canvas", async () => {
  const features = {
    tempo: 124.7,
    energy: 0.66,
    danceability: 0.64,
    loudness: -8.4,
    acousticness: 0.05,
    speechiness: 0.03,
  };
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ content: [features] }),
  });
  vi.stubGlobal("fetch", fetchMock);

  hass.states[id]!.attributes.media_content_id =
    "x-sonos-spotify:spotify%3atrack%3a4cOdK2wGLETKBW3PvgPWqT";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
    "4cOdK2wGLETKBW3PvgPWqT",
  );
  expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
    features,
  });
});

it("aborts stale feature fetches on fast track skips", async () => {
  const track1Features = {
    tempo: 100,
    energy: 0.5,
    danceability: 0.5,
    loudness: -10,
    acousticness: 0.2,
    speechiness: 0.04,
  };
  const track2Features = {
    tempo: 140,
    energy: 0.8,
    danceability: 0.75,
    loudness: -6,
    acousticness: 0.02,
    speechiness: 0.05,
  };

  let track1Signal: AbortSignal | undefined;
  let resolveTrack1!: (value: unknown) => void;
  const track1Pending = new Promise((resolve) => {
    resolveTrack1 = resolve;
  });

  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.includes("1111111111111111111111")) {
      track1Signal = init?.signal ?? undefined;
      return track1Pending;
    }
    return Promise.resolve({
      ok: true,
      json: async () => ({ content: [track2Features] }),
    });
  });
  vi.stubGlobal("fetch", fetchMock);

  hass.states[id]!.attributes.media_content_id =
    "spotify:track:1111111111111111111111";
  card.hass = { ...hass };
  await card.updateComplete;

  hass.states[id]!.attributes.media_content_id =
    "spotify:track:2222222222222222222222";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;

  expect(track1Signal?.aborted).toBe(true);

  resolveTrack1({
    ok: true,
    json: async () => ({ content: [track1Features] }),
  });
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;

  expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
    features: track2Features,
  });
});

it("clears features on non-Spotify source and skips fetch when audio_features_lookup is false", async () => {
  const features = {
    tempo: 120,
    energy: 0.7,
    danceability: 0.65,
    loudness: -7,
    acousticness: 0.1,
    speechiness: 0.04,
  };
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ content: [features] }),
  });
  vi.stubGlobal("fetch", fetchMock);

  hass.states[id]!.attributes.media_content_id =
    "spotify:track:3333333333333333333333";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
    features,
  });

  hass.states[id]!.attributes.source = "TV";
  hass.states[id]!.attributes.media_content_id = "tv";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
    features: null,
  });

  fetchMock.mockClear();
  clearAudioFeaturesCache();
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
  });
  hass.states[id]!.attributes.source = "Spotify";
  for (const track of ["3333333333333333333333", "4444444444444444444444"]) {
    hass.states[id]!.attributes.media_content_id = `spotify:track:${track}`;
    card.hass = { ...hass };
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
    expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
      features: null,
    });
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("renders visualizer in background mode without status label and updates canvas muted state", async () => {
  const canvas = () => root.querySelector("sonos-visualizer-canvas");

  expect(root.querySelector("button.edge")).toBeNull();
  expect(canvas()).toMatchObject({ muted: false, background: true });

  hass.states[id]!.attributes.is_volume_muted = true;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(canvas()).toMatchObject({ muted: true });

  hass.states[id]!.attributes.is_volume_muted = false;
  hass.states[id]!.attributes.volume_level = 0;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(canvas()).toMatchObject({ muted: true });

  hass.states[id]!.attributes.volume_level = 0.25;
  hass.states[id]!.state = "paused";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(canvas()).toMatchObject({ muted: false });

  hass.states[id]!.state = "idle";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(canvas()).toMatchObject({ muted: false });
});

it("preserves the playback timeline across pause and resume when Sonos resets position to 0", async () => {
  const startedAt = new Date(Date.now() - 45000).toISOString();
  hass.states[id]!.attributes.media_position = 0;
  hass.states[id]!.attributes.media_position_updated_at = startedAt;
  hass.states[id]!.attributes.media_duration = 180;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:45");

  hass.states[id]!.state = "paused";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:45");
  expect(
    root.querySelector<HTMLInputElement>('[aria-label="Seek"]')!.value,
  ).toBe("45");

  // Wait 10 seconds while paused, then resume with Sonos resetting position to 0
  await vi.advanceTimersByTimeAsync(10000);
  hass.states[id]!.state = "playing";
  hass.states[id]!.attributes.media_position = 0;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:45");

  // Advance 5 seconds of playback and confirm timeline continues from 0:45 -> 0:50
  await vi.advanceTimersByTimeAsync(5000);
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:50");

  // Second pause should hold 0:50, not drop back to 0:00 or 0:45
  hass.states[id]!.state = "paused";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:50");

  // Resume again, then Sonos reports a real non-zero seek position (1:15)
  hass.states[id]!.state = "playing";
  hass.states[id]!.attributes.media_position = 0;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:50");

  hass.states[id]!.attributes.media_position = 75;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("1:15");
});

it("syncs timeline when seeking backwards or forwards on the Spotify phone app", async () => {
  hass.states[id]!.attributes.media_duration = 180;
  hass.states[id]!.attributes.media_position = 90;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  hass.states["media_player.sp"]!.attributes.media_title = "Title";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("1:30");

  // Phone-app backwards seek: Sonos briefly pauses then resumes with new non-zero position (0:20)
  hass.states[id]!.state = "paused";
  hass.states[id]!.attributes.media_position = 90;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("1:30");

  hass.states[id]!.state = "playing";
  hass.states[id]!.attributes.media_position = 20;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:20");

  // Phone-app seek while paused (backwards from 0:20 to 0:08)
  hass.states[id]!.state = "paused";
  hass.states[id]!.attributes.media_position = 20;
  card.hass = { ...hass };
  await card.updateComplete;
  hass.states[id]!.attributes.media_position = 8;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:08");

  // Phone-app forward seek via fresher SpotifyPlus poll when Sonos hasn't pushed position
  hass.states[id]!.state = "playing";
  hass.states[id]!.attributes.media_position = 8;
  hass.states[id]!.attributes.media_position_updated_at = new Date(
    Date.now() - 5000,
  ).toISOString();
  hass.states["media_player.sp"]!.state = "playing";
  hass.states["media_player.sp"]!.attributes.media_position = 135;
  hass.states["media_player.sp"]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("2:15");
});

it("exposes getStubConfig and getGridOptions", () => {
  const stub = SpotifySonosCardClass.getStubConfig();
  expect(stub.type).toBe("custom:spotify-sonos-card");
  expect(stub.spotifyplus_entity).toBeTruthy();
  expect(stub.default_speaker).toBeTruthy();
  expect(stub.speakers.length).toBeGreaterThan(0);
  expect(card.getGridOptions()).toEqual({
    columns: 12,
    min_columns: 6,
    rows: 6,
    min_rows: 5,
  });
});

it("allows concurrent rapid actions like double Next and seek during an in-flight call", async () => {
  let resolveFirst!: () => void;
  callService.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        resolveFirst = resolve;
      }),
  );
  button("Next").click();
  button("Next").click();
  const seekInput = root.querySelector<HTMLInputElement>('[aria-label="Seek"]')!;
  seekInput.value = "30";
  seekInput.dispatchEvent(new Event("change"));
  expect(callService).toHaveBeenCalledWith("media_player", "media_next_track", {
    entity_id: id,
  });
  expect(
    callService.mock.calls.filter((c) => c[1] === "media_next_track"),
  ).toHaveLength(2);
  expect(callService).toHaveBeenCalledWith("media_player", "media_seek", {
    entity_id: id,
    seek_position: 30,
  });
  resolveFirst();
  await vi.advanceTimersByTimeAsync(0);
});

it("resets palette to neutral on setConfig and changeRoom", async () => {
  vi.stubGlobal(
    "Image",
    class {
      async decode() {}
    },
  );
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 255]) }),
  } as unknown as CanvasRenderingContext2D);
  const kitchen = "media_player.kitchen";
  hass.states[kitchen] = {
    state: "idle",
    attributes: { volume_level: 0.3 },
  };
  hass.states[id]!.attributes.entity_picture =
    "/api/media_player_proxy/media_player.den?token=red";
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(1);
  expect(card.style.getPropertyValue("--accent-primary")).toBe(
    "hsl(0 88% 52%)",
  );

  // changeRoom resets palette immediately
  button("Speakers & groups").click();
  await card.updateComplete;
  const kitchenBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".room button"),
  ).find((b) => b.textContent?.includes("Kitchen"))!;
  kitchenBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.style.getPropertyValue("--accent-primary")).toBe(neutral.primary);

  // Re-extract on Den, then setConfig resets palette immediately
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(1);
  expect(card.style.getPropertyValue("--accent-primary")).toBe(
    "hsl(0 88% 52%)",
  );
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  expect(card.style.getPropertyValue("--accent-primary")).toBe(neutral.primary);
});

it("holds group volume until HA confirms or 1500ms fallback expires", async () => {
  const input = root.querySelector<HTMLInputElement>(
    '[aria-label="Group volume"]',
  )!;
  input.value = "70";
  input.dispatchEvent(new Event("input"));
  await vi.advanceTimersByTimeAsync(120);
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("media_player", "volume_set", {
    entity_id: id,
    volume_level: 0.7,
  });
  // Still held at 70 while HA reports stale 0.25
  expect(input.value).toBe("70");
  await vi.advanceTimersByTimeAsync(1499);
  await card.updateComplete;
  expect(input.value).toBe("70");
  // Expires at 1500ms
  await vi.advanceTimersByTimeAsync(1);
  await card.updateComplete;
  expect(input.value).toBe("25");

  // Early release when HA confirms within tolerance
  input.value = "80";
  input.dispatchEvent(new Event("input"));
  await vi.advanceTimersByTimeAsync(120);
  await card.updateComplete;
  expect(input.value).toBe("80");
  hass.states[id]!.attributes.volume_level = 0.81;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(input.value).toBe("81");
});

it("preserves seek drag position across 1s ticks and commits on change", async () => {
  hass.states[id]!.attributes.media_duration = 180;
  hass.states[id]!.attributes.media_position = 10;
  hass.states[id]!.attributes.media_position_updated_at =
    new Date().toISOString();
  card.hass = { ...hass };
  await card.updateComplete;

  const seekInput = root.querySelector<HTMLInputElement>('[aria-label="Seek"]')!;
  seekInput.value = "42";
  seekInput.dispatchEvent(new Event("input"));
  await card.updateComplete;
  expect(root.querySelector(".progress span")!.textContent).toBe("0:42");

  // 1s tick must not clobber active drag
  await vi.advanceTimersByTimeAsync(2000);
  await card.updateComplete;
  expect(seekInput.value).toBe("42");
  expect(root.querySelector(".progress span")!.textContent).toBe("0:42");

  seekInput.dispatchEvent(new Event("change"));
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("media_player", "media_seek", {
    entity_id: id,
    seek_position: 42,
  });
});

it("keeps dialog open when dragging from inside to backdrop and closes on backdrop click", async () => {
  button("Speakers & groups").click();
  await card.updateComplete;
  const dialog = root.querySelector("dialog")!;
  const slider = root.querySelector<HTMLInputElement>(
    '[aria-label="Den volume"]',
  )!;
  expect(dialog).toBeTruthy();

  // Pointerdown inside dialog, click released on backdrop -> stays open
  slider.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await card.updateComplete;
  expect(root.querySelector("dialog")).toBeTruthy();

  // Pointerdown on backdrop + click on backdrop -> closes
  dialog.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await card.updateComplete;
  expect(root.querySelector("dialog")).toBeNull();
});

it("toggles group mute and per-room mute", async () => {
  button("Mute").click();
  expect(callService).toHaveBeenCalledWith("media_player", "volume_mute", {
    entity_id: [id],
    is_volume_muted: true,
  });

  hass.states[id]!.attributes.is_volume_muted = true;
  card.hass = { ...hass };
  await card.updateComplete;
  button("Unmute").click();
  expect(callService).toHaveBeenCalledWith("media_player", "volume_mute", {
    entity_id: [id],
    is_volume_muted: false,
  });

  button("Speakers & groups").click();
  await card.updateComplete;
  button("Den unmute").click();
  expect(callService).toHaveBeenCalledWith("media_player", "volume_mute", {
    entity_id: id,
    is_volume_muted: false,
  });
});

it("groups all and unjoins all speakers from the speakers overlay", async () => {
  const kitchen = "media_player.kitchen";
  hass.states[kitchen] = {
    state: "idle",
    attributes: { volume_level: 0.3 },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = { ...hass };
  await card.updateComplete;

  button("Speakers & groups").click();
  await card.updateComplete;
  const groupAllBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".group-actions button"),
  ).find((b) => b.textContent?.trim() === "Group all")!;
  groupAllBtn.click();
  expect(callService).toHaveBeenCalledWith("media_player", "join", {
    entity_id: id,
    group_members: [kitchen],
  });

  hass.states[id]!.attributes.group_members = [id, kitchen];
  card.hass = { ...hass };
  await card.updateComplete;
  const unjoinAllBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".group-actions button"),
  ).find((b) => b.textContent?.trim() === "Unjoin all")!;
  unjoinAllBtn.click();
  expect(callService).toHaveBeenCalledWith("media_player", "unjoin", {
    entity_id: kitchen,
  });
});

it("lazy-loads favorites and recent tracks into the search shelf once per session", async () => {
  callWS.mockImplementation((msg: { service?: string }) => {
    if (msg.service === "get_playlist_favorites") {
      return Promise.resolve({
        response: {
          result: {
            items: [
              {
                uri: "spotify:playlist:fav1",
                name: "Morning Mix",
                owner: { display_name: "Me" },
              },
            ],
          },
        },
      });
    }
    if (msg.service === "get_player_recent_tracks") {
      return Promise.resolve({
        response: {
          result: {
            items: [
              {
                track: {
                  uri: "spotify:track:rec1",
                  name: "Recent Track",
                  artists: [{ name: "Artist" }],
                },
              },
            ],
          },
        },
      });
    }
    if (msg.service === "spotify_play_on_sonos") {
      return Promise.resolve({
        response: { mode: "spotify_connect" },
      });
    }
    return Promise.resolve({ response: { result: { items: [] } } });
  });

  button("Search Spotify").click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.textContent).toContain("Morning Mix");
  expect(root.textContent).toContain("Recent Track");
  expect(root.querySelectorAll("dialog .row")).toHaveLength(2);

  button("Play Morning Mix").click();
  await vi.advanceTimersByTimeAsync(0);
  expect(callWS).toHaveBeenCalledWith(
    expect.objectContaining({
      domain: "script",
      service: "spotify_play_on_sonos",
      service_data: expect.objectContaining({
        uri: "spotify:playlist:fav1",
        sonos_entity_id: id,
      }),
    }),
  );

  // Reopening Search does not re-fetch favorites/recent
  const fetchCount = callWS.mock.calls.filter(
    (c) =>
      c[0]?.service === "get_playlist_favorites" ||
      c[0]?.service === "get_player_recent_tracks",
  ).length;
  button("Search Spotify").click();
  await vi.advanceTimersByTimeAsync(0);
  expect(
    callWS.mock.calls.filter(
      (c) =>
        c[0]?.service === "get_playlist_favorites" ||
        c[0]?.service === "get_player_recent_tracks",
    ).length,
  ).toBe(fetchCount);
});

it("keeps kiosk mode usable when fullscreen is denied", async () => {
  card.requestFullscreen = vi.fn().mockRejectedValue(new Error("Denied"));
  button("Fullscreen").click();
  await vi.advanceTimersByTimeAsync(0);
  expect(card.hasAttribute("kiosk")).toBe(true);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await card.updateComplete;
  expect(card.hasAttribute("kiosk")).toBe(false);
});

it("stops a pending volume hold even when the HA call stalls", async () => {
  callService.mockReturnValueOnce(new Promise(() => {}));
  button("Volume up").click();
  await vi.advanceTimersByTimeAsync(120);
  const slider = root.querySelector<HTMLInputElement>('[aria-label="Group volume"]')!;
  expect(slider.value).toBe("30");
  await vi.advanceTimersByTimeAsync(1500);
  expect(slider.value).toBe("25");
});

it("accepts different queue additions while the first one is pending", async () => {
  callWS.mockImplementation(async ({ service }) => ({
    response: { result: { items: service === "search_tracks"
      ? ["one", "two"].map((name) => ({ name, uri: "spotify:track:" + name }))
      : [] } },
  }));
  button("Search Spotify").click();
  await card.updateComplete;
  const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  input.value = "song";
  input.dispatchEvent(new Event("input"));
  await vi.advanceTimersByTimeAsync(350);
  callService.mockReturnValueOnce(new Promise(() => {}));
  const add = root.querySelectorAll<HTMLButtonElement>('[aria-label$="to queue"]');
  expect(add[0].getAttribute("aria-label")).toBe("Add one to queue");
  add[0].click();
  add[1].click();
  expect(callService.mock.calls.map(([, , data]) => data.uris)).toEqual([
    "spotify:track:one", "spotify:track:two",
  ]);
});

it("toggles kiosk fullscreen mode", async () => {
  const reqFs = vi.fn().mockResolvedValue(undefined);
  card.requestFullscreen = reqFs;
  button("Fullscreen").click();
  await card.updateComplete;
  expect(card.hasAttribute("kiosk")).toBe(true);
  expect(root.querySelector("ha-card")!.classList.contains("kiosk")).toBe(true);
  expect(reqFs).toHaveBeenCalledTimes(1);

  button("Exit fullscreen").click();
  await card.updateComplete;
  expect(card.hasAttribute("kiosk")).toBe(false);
  expect(root.querySelector("ha-card")!.classList.contains("kiosk")).toBe(
    false,
  );
});

it("sets and clears the Sonos sleep timer", async () => {
  button("Sleep timer").click();
  await card.updateComplete;
  const fifteenBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".sleep-grid button"),
  ).find((b) => b.textContent?.trim() === "15 min")!;
  fifteenBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("sonos", "set_sleep_timer", {
    entity_id: id,
    sleep_time: 900,
  });
  expect(button("Sleep timer").getAttribute("aria-pressed")).toBe("true");
  await vi.advanceTimersByTimeAsync(1000);
  expect(button("Sleep timer").textContent).toContain("14:59");

  button("Sleep timer").click();
  await card.updateComplete;
  expect(root.querySelector(".sleep-active")!.textContent).toContain("14:59");

  // Custom timer input (clamped to 120 min max)
  const customInput = root.querySelector<HTMLInputElement>(
    'input[name="minutes"]',
  )!;
  customInput.value = "25";
  root
    .querySelector<HTMLFormElement>("form.custom-sleep")!
    .dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("sonos", "set_sleep_timer", {
    entity_id: id,
    sleep_time: 1500,
  });

  button("Sleep timer").click();
  await card.updateComplete;
  const cancelBtn = root.querySelector<HTMLButtonElement>(".cancel-sleep")!;
  expect(cancelBtn.disabled).toBe(false);
  cancelBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("sonos", "clear_sleep_timer", {
    entity_id: id,
  });
  expect(button("Sleep timer").getAttribute("aria-pressed")).toBe("false");

  button("Sleep timer").click();
  await card.updateComplete;
  expect(root.querySelector<HTMLButtonElement>(".cancel-sleep")!.disabled).toBe(
    true,
  );
});

it("uses CSS-only kiosk and skips search auto-focus on touch devices", async () => {
  const origMatchMedia = window.matchMedia;
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes("pointer: coarse"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  try {
    const reqFs = vi.fn().mockResolvedValue(undefined);
    card.requestFullscreen = reqFs;
    button("Fullscreen").click();
    await card.updateComplete;
    expect(card.hasAttribute("kiosk")).toBe(true);
    expect(reqFs).not.toHaveBeenCalled();

    button("Search Spotify").click();
    await card.updateComplete;
    await Promise.resolve();
    const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(input.hasAttribute("autofocus")).toBe(false);
    expect(input.getAttribute("inputmode")).toBe("search");
    expect(root.activeElement).not.toBe(input);

    button("Exit fullscreen").click();
    await card.updateComplete;
    expect(card.hasAttribute("kiosk")).toBe(false);
    expect(root.querySelector("dialog")).toBeNull();
  } finally {
    window.matchMedia = origMatchMedia;
  }
});

it("exits native fullscreen if a double-tap closes kiosk before requestFullscreen resolves", async () => {
  let resolveFs!: () => void;
  card.requestFullscreen = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        resolveFs = resolve;
      }),
  );
  const exitFs = vi.fn().mockResolvedValue(undefined);
  document.exitFullscreen = exitFs;

  button("Fullscreen").click();
  await card.updateComplete;
  button("Exit fullscreen").click();
  await card.updateComplete;
  resolveFs();
  await vi.advanceTimersByTimeAsync(0);
  expect(exitFs).toHaveBeenCalledTimes(1);
});

it("debounces homeassistant.update_entity when SpotifyPlus metadata lags", async () => {
  hass.states[id]!.attributes.media_title = "New Track";
  hass.states["media_player.sp"]!.attributes.media_title = "Old Track";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(callService).toHaveBeenCalledWith("homeassistant", "update_entity", {
    entity_id: "media_player.sp",
  });
  const count = callService.mock.calls.filter(
    (c) => c[0] === "homeassistant" && c[1] === "update_entity",
  ).length;
  expect(count).toBe(1);

  // Re-rendering within 5s cooldown for the same title does not re-trigger
  await vi.advanceTimersByTimeAsync(2000);
  card.hass = { ...hass };
  await card.updateComplete;
  expect(
    callService.mock.calls.filter(
      (c) => c[0] === "homeassistant" && c[1] === "update_entity",
    ),
  ).toHaveLength(1);
});

it("omits crossorigin on display cover art and falls back to icon on load error", async () => {
  vi.stubGlobal(
    "Image",
    class {
      async decode() {
        throw new Error("CORS blocked");
      }
    },
  );
  hass.states[id]!.attributes.entity_picture = "https://example.com/no-cors.jpg";
  card.hass = { ...hass };
  await card.updateComplete;
  const img = root.querySelector<HTMLImageElement>(".cover img")!;
  expect(img).toBeTruthy();
  expect(img.hasAttribute("crossorigin")).toBe(false);

  img.dispatchEvent(new Event("error"));
  await card.updateComplete;
  expect(root.querySelector(".cover img")).toBeNull();
  expect(root.querySelector(".cover svg")).toBeTruthy();

  hass.states[id]!.attributes.entity_picture = "https://example.com/ok.jpg";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector<HTMLImageElement>(".cover img")?.getAttribute("src")).toBe(
    "https://example.com/ok.jpg",
  );
});

it("computes accessible --accent-on-primary foreground from palette luminance", async () => {
  vi.stubGlobal(
    "Image",
    class {
      async decode() {}
    },
  );
  let data = new Uint8ClampedArray([0, 0, 255, 255]);
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => ({ data }),
  } as unknown as CanvasRenderingContext2D);
  hass.states[id]!.attributes.entity_picture = "/api/media_player_proxy/den?t=1";
  hass.states[id]!.attributes.media_title = "Blue";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(1);
  expect(card.style.getPropertyValue("--accent-on-primary")).toBe("#fbfafe");

  data = new Uint8ClampedArray([0, 220, 100, 255]);
  hass.states[id]!.attributes.media_title = "Green";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(1);
  expect(card.style.getPropertyValue("--accent-on-primary")).toBe("#090810");
});

it("delays Working status in floating toast-stack and toggles visible class", async () => {
  let resolveCall!: () => void;
  callService.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      resolveCall = resolve;
    }),
  );
  button("Pause").click();
  await card.updateComplete;
  const feedback = root.querySelector(".toast-stack .feedback")!;
  expect(feedback.classList.contains("visible")).toBe(false);
  expect(feedback.textContent?.trim()).toBe("");

  await vi.advanceTimersByTimeAsync(349);
  await card.updateComplete;
  expect(feedback.classList.contains("visible")).toBe(false);

  await vi.advanceTimersByTimeAsync(1);
  await card.updateComplete;
  expect(feedback.classList.contains("visible")).toBe(true);
  expect(feedback.querySelector('[role="status"]')!.textContent).toBe("Working…");

  resolveCall();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(feedback.classList.contains("visible")).toBe(false);
});

it("applies semantic status badge classes and slider --pct fill variables", async () => {
  const badge = () => root.querySelector(".badge")!;
  expect(badge().classList.contains("spotify")).toBe(true);

  hass.states[id]!.attributes.media_position = 30;
  hass.states[id]!.attributes.media_position_updated_at = new Date().toISOString();
  hass.states[id]!.attributes.volume_level = 0.4;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(root.querySelector<HTMLInputElement>('[aria-label="Seek"]')!.getAttribute("style")).toBe(
    "--pct:50%",
  );
  expect(root.querySelector<HTMLInputElement>('[aria-label="Group volume"]')!.getAttribute("style")).toBe(
    "--pct:40%",
  );

  hass.states[id]!.attributes.source = "TV";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(badge().classList.contains("other")).toBe(true);

  hass.states[id]!.state = "idle";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(badge().classList.contains("idle")).toBe(true);

  hass.states[id]!.state = "unavailable";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(badge().classList.contains("unavailable")).toBe(true);
});

it("toggles overflow menu, opens overlay with drag handle, and closes on Escape", async () => {
  expect(root.querySelector(".more-menu")).toBeNull();
  button("More actions").click();
  await card.updateComplete;
  expect(root.querySelector(".more-menu")).toBeTruthy();
  expect(button("More actions").getAttribute("aria-expanded")).toBe("true");

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await card.updateComplete;
  expect(root.querySelector(".more-menu")).toBeNull();

  button("More actions").click();
  await card.updateComplete;
  const vizItem = Array.from(
    root.querySelectorAll<HTMLButtonElement>('.more-menu [role="menuitem"]'),
  ).find((b) => b.textContent?.includes("Appearance"))!;
  vizItem.click();
  await card.updateComplete;
  expect(root.querySelector(".more-menu")).toBeNull();
  expect(root.querySelector("dialog .drag-handle")).toBeTruthy();
  expect(root.querySelector("dialog")?.getAttribute("aria-labelledby")).toBe("overlay-title");
  expect(root.querySelector("dialog .overlay-body")).toBeTruthy();
});

it("searches immediately on category click, restores focus on dialog close, and dismisses errors", async () => {
  callWS.mockImplementation(async ({ service }) => ({
    response: {
      result: {
        items:
          service === "search_albums"
            ? [{ name: "Discovery", uri: "spotify:album:1", artists: [{ name: "Daft Punk" }] }]
            : [],
      },
    },
  }));
  const searchBtn = button("Search Spotify");
  searchBtn.focus();
  searchBtn.click();
  await card.updateComplete;
  const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  input.value = "daft";
  input.dispatchEvent(new Event("input"));
  await card.updateComplete;

  // Category switch fires immediately without waiting 350ms
  const albumsTab = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".filters button"),
  ).find((b) => b.textContent?.trim() === "albums")!;
  albumsTab.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.querySelector(".row-play")?.textContent).toContain("Discovery");

  // Closing restores focus to opener button
  button("Close").click();
  await card.updateComplete;
  expect(root.activeElement).toBe(searchBtn);

  // Error shows dismiss button and auto-clears after 8s
  callService.mockRejectedValueOnce(new Error("Speaker offline"));
  button("Pause").click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.querySelector('[role="alert"]')?.textContent).toContain("Speaker offline");
  button("Dismiss error").click();
  await card.updateComplete;
  expect(root.querySelector('[role="alert"]')?.textContent?.trim()).toBe("");

  callService.mockRejectedValueOnce(new Error("Transient timeout"));
  button("Pause").click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.querySelector('[role="alert"]')?.textContent).toContain("Transient timeout");
  await vi.advanceTimersByTimeAsync(8000);
  await card.updateComplete;
  expect(root.querySelector('[role="alert"]')?.textContent?.trim()).toBe("");
});

it("skips re-render on unrelated hass entity updates, persists sleep timer, and coalesces rapid seeks", async () => {
  const renderSpy = vi.spyOn(card, "render");
  renderSpy.mockClear();

  // Unrelated entity update with new states map -> shouldUpdate returns false
  card.hass = {
    ...hass,
    states: {
      ...hass.states,
      "sensor.living_room_temp": { state: "22", attributes: {} },
    },
  };
  await card.updateComplete;
  expect(renderSpy).not.toHaveBeenCalled();

  // Watched entity update -> re-renders
  card.hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: { ...hass.states[id]!, attributes: { ...hass.states[id]!.attributes, volume_level: 0.5 } },
    },
  };
  await card.updateComplete;
  expect(renderSpy).toHaveBeenCalledTimes(1);

  // Sleep timer persists across setConfig
  button("Sleep timer").click();
  await card.updateComplete;
  const fifteen = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".sleep-grid button"),
  ).find((b) => b.textContent?.trim() === "15 min")!;
  fifteen.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  await card.updateComplete;
  expect(button("Sleep timer").getAttribute("aria-pressed")).toBe("true");

  // Rapid seek commits coalesce within 150ms
  callService.mockClear();
  const seekInput = root.querySelector<HTMLInputElement>('[aria-label="Seek"]')!;
  seekInput.value = "10";
  seekInput.dispatchEvent(new Event("change"));
  seekInput.value = "15";
  seekInput.dispatchEvent(new Event("change"));
  seekInput.value = "20";
  seekInput.dispatchEvent(new Event("change"));
  expect(callService.mock.calls.filter((c) => c[1] === "media_seek")).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(150);
  expect(callService.mock.calls.filter((c) => c[1] === "media_seek")).toHaveLength(2);
  expect(callService).toHaveBeenLastCalledWith("media_player", "media_seek", {
    entity_id: id,
    seek_position: 20,
  });
});

it("disables Group all when all speakers are joined and shows volume percent and unavailable status", async () => {
  const kitchen = "media_player.kitchen";
  const bath = "media_player.bath";
  hass.states[kitchen] = { state: "playing", attributes: { volume_level: 0.45 } };
  hass.states[bath] = { state: "unavailable", attributes: {} };
  hass.states[id]!.attributes.group_members = [id, kitchen];
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
      { entity_id: bath, spotify_name: "Bath", label: "Bath" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = { ...hass };
  await card.updateComplete;

  button("Speakers & groups").click();
  await card.updateComplete;
  const groupAllBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".group-actions button"),
  ).find((b) => b.textContent?.trim() === "Group all")!;
  expect(groupAllBtn.disabled).toBe(true);
  expect(root.textContent).toContain("45%");
  expect(root.textContent).toContain("Bath · Unavailable");
});

it("applies default album theme, respects YAML theme, and switches live via Appearance overlay with helper sync", async () => {
  expect(card.dataset.theme).toBe("album");
  expect(root.querySelector("ha-card")!.getAttribute("data-theme")).toBe("album");

  const helper = "input_select.card_theme";
  hass.states[helper] = { state: "album", attributes: {} };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    theme_select_entity: helper,
  });
  card.hass = { ...hass };
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  button("Appearance").click();
  await card.updateComplete;
  const themeButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".theme-option"),
  );
  expect(themeButtons).toHaveLength(2);
  expect(themeButtons[0]!.getAttribute("aria-pressed")).toBe("true");
  expect(themeButtons[1]!.getAttribute("aria-pressed")).toBe("false");

  themeButtons[1]!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");
  expect(root.querySelector("ha-card")!.getAttribute("data-theme")).toBe(
    "dark-technical",
  );
  expect(document.getElementById("spotify-sonos-card-fonts")).toBeTruthy();
  expect(root.querySelector("dialog")).toBeTruthy();
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBe("dark-technical");
  expect(callService).toHaveBeenCalledWith("input_select", "select_option", {
    entity_id: helper,
    option: "dark-technical",
  });
  expect(
    (root.querySelector("sonos-visualizer-canvas") as unknown as { theme: string })
      .theme,
  ).toBe("dark-technical");

  // External helper update from another tablet syncs the card
  hass.states = { ...hass.states, [helper]: { state: "album", attributes: {} } };
  card.hass = { ...hass };
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  // Explicit YAML theme applies as default when localStorage is empty, and user pick overrides it
  localStorage.clear();
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    theme: "dark-technical",
  });
  card.hass = { ...hass };
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");

  localStorage.setItem("spotify-sonos-card:theme", "album");
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    theme: "dark-technical",
  });
  card.hass = { ...hass };
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
});

it("supports tap-to-sync, fine nudge, and per-track beat offset persistence in Appearance overlay", async () => {
  const trackA = "4cOdK2wGLETKBW3PvgPWqT";
  const trackB = "1111111111111111111111";
  const baseTime = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(baseTime);

  // Use deterministic 120 BPM audio features via fetch mock
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [
          {
            tempo: 120,
            energy: 0.8,
            danceability: 0.8,
            loudness: -6,
            acousticness: 0.1,
            speechiness: 0.03,
          },
        ],
      }),
    }),
  );

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: `spotify:track:${trackA}`,
          media_title: "Song A",
          media_duration: 180,
          media_position: 10.0,
          media_position_updated_at: new Date(baseTime).toISOString(),
          volume_level: 0.5,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Song A" },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;

  button("Appearance").click();
  await card.updateComplete;

  const tapBtn = () => root.querySelector<HTMLButtonElement>(".beat-tap")!;
  const nudgeLater = () => button("Nudge beat later");
  const nudgeEarlier = () => button("Nudge beat earlier");
  const resetBtn = () => button("Reset beat offset");
  const readout = () => root.querySelector(".beat-readout strong")!.textContent!;

  expect(readout()).toBe("0 ms");
  expect(resetBtn().disabled).toBe(true);

  // Tap twice on the beat: at +120ms and +620ms (120 BPM => period 500ms => offset +120 ms)
  vi.setSystemTime(baseTime + 120);
  tapBtn().click();
  await card.updateComplete;
  expect(readout()).toBe("+120 ms");
  expect(tapBtn().textContent).toContain("(1)");

  vi.setSystemTime(baseTime + 620);
  tapBtn().click();
  await card.updateComplete;
  expect(readout()).toBe("+120 ms");
  expect(tapBtn().textContent).toContain("(2)");
  expect(resetBtn().disabled).toBe(false);

  // Canvas receives the computed beatOffset
  expect(
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      beatOffset: number;
    }).beatOffset,
  ).toBeCloseTo(0.12, 3);

  // Fine nudge +25 ms => +145 ms, -25 ms => +120 ms
  nudgeLater().click();
  await card.updateComplete;
  expect(readout()).toBe("+145 ms");
  nudgeEarlier().click();
  await card.updateComplete;
  expect(readout()).toBe("+120 ms");

  // Fine slider input updates offset directly
  const slider = root.querySelector<HTMLInputElement>('[aria-label="Beat offset"]')!;
  slider.value = "-40";
  slider.dispatchEvent(new Event("input"));
  await card.updateComplete;
  expect(readout()).toBe("-40 ms");

  // Switching to Track B starts at 0 ms; switching back to Track A restores -40 ms
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          ...hass.states[id]!.attributes,
          media_content_id: `spotify:track:${trackB}`,
          media_title: "Song B",
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Song B" },
      },
    },
  };
  card.hass = hass;
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(readout()).toBe("0 ms");

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          ...hass.states[id]!.attributes,
          media_content_id: `spotify:track:${trackA}`,
          media_title: "Song A",
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Song A" },
      },
    },
  };
  card.hass = hass;
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(readout()).toBe("-40 ms");

  // Reset clears offset back to 0 ms
  resetBtn().click();
  await card.updateComplete;
  expect(readout()).toBe("0 ms");
  expect(resetBtn().disabled).toBe(true);
});

it("auto-rotates visualizer presets per track change only when visualizer_auto_rotate is enabled", async () => {
  const canvasPreset = () =>
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      preset: string;
    }).preset;

  // Off by default: track changes keep the same preset
  expect(canvasPreset()).toBe("mirrored_bars");
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          ...hass.states[id]!.attributes,
          media_title: "Second Track",
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");

  // Enabled via config: anchors on initial track without rotating, then rotates per track change
  const helper = "input_select.viz_style";
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "mirrored_bars", attributes: {} },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_select_entity: helper,
    visualizer_auto_rotate: true,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");
  expect(callService).not.toHaveBeenCalledWith(
    "input_select",
    expect.anything(),
    expect.anything(),
  );

  // Same track update (volume change) does not rotate
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        ...hass.states[id]!,
        attributes: { ...hass.states[id]!.attributes, volume_level: 0.6 },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");

  // Track change rotates mirrored_bars -> classic_spectrum and updates helper + localStorage
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        ...hass.states[id]!,
        attributes: {
          ...hass.states[id]!.attributes,
          media_title: "Third Track",
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("classic_spectrum");
  expect(callService).toHaveBeenCalledWith("input_select", "select_option", {
    entity_id: helper,
    option: "classic_spectrum",
  });

  // Next track change rotates classic_spectrum -> mesh_grid
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "classic_spectrum", attributes: {} },
      [id]: {
        ...hass.states[id]!,
        attributes: {
          ...hass.states[id]!.attributes,
          media_title: "Fourth Track",
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mesh_grid");

  // Idle state does not rotate
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "mesh_grid", attributes: {} },
      [id]: { state: "idle", attributes: { volume_level: 0.6 } },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mesh_grid");
});

it("remembers theme per room entity and falls back to existing resolution order for other rooms", async () => {
  const kitchen = "media_player.kitchen";
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [kitchen]: {
        state: "idle",
        attributes: { volume_level: 0.4, group_members: [kitchen] },
      },
    },
  };
  callWS.mockResolvedValue({ response: { mode: "spotify_connect" } });

  // Mode 1: per_room_theme: true in YAML
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    theme: "album",
    per_room_theme: true,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  // Pick dark-technical in Den -> saved only for Den, does not pollute global theme
  button("Appearance").click();
  await card.updateComplete;
  root.querySelectorAll<HTMLButtonElement>(".theme-option")[1]!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBeNull();
  button("Close").click();
  await card.updateComplete;

  // Switch to Kitchen -> Kitchen has no saved theme, falls back to YAML theme ("album")
  button("Speakers & groups").click();
  await card.updateComplete;
  const kitchenBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".room > button:first-child"),
  ).find((b) => b.textContent?.includes("Kitchen"))!;
  kitchenBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  // Switch back to Den -> restores remembered dark-technical theme
  button("Speakers & groups").click();
  await card.updateComplete;
  const denBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".room > button:first-child"),
  ).find((b) => b.textContent?.includes("Den"))!;
  denBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");

  // Resetting room override in Appearance falls back to default ("album")
  button("Appearance").click();
  await card.updateComplete;
  root.querySelector<HTMLButtonElement>(".room-theme-clear")!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
  button("Close").click();
  await card.updateComplete;

  // Mode 2: per_room_theme omitted -> global by default, opt-in toggle per room in Appearance
  localStorage.clear();
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
  });
  card.hass = hass;
  await card.updateComplete;

  button("Appearance").click();
  await card.updateComplete;
  const toggle = root.querySelector<HTMLButtonElement>(".room-theme-toggle")!;
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  toggle.click();
  await card.updateComplete;
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  root.querySelectorAll<HTMLButtonElement>(".theme-option")[1]!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBeNull();

  // Toggling off clears the per-room override and returns to global resolution ("album")
  toggle.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
  expect(JSON.parse(localStorage.getItem("spotify-sonos-card:room-themes")!)).toEqual({});
});

it("does not double-rotate on metadata enrichment, reanchors after idle, and prevents multi-card double-advance", async () => {
  const track1 = "1111111111111111111111";
  const track2 = "2222222222222222222222";
  const track3 = "3333333333333333333333";
  const track4 = "4444444444444444444444";
  const canvasPreset = (c: SpotifySonosCard) =>
    (c.shadowRoot!.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      preset: string;
    }).preset;

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: `spotify:track:${track1}`,
          media_title: "Track One",
          volume_level: 0.5,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Track One" },
      },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_auto_rotate: true,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("mirrored_bars");

  // Enriching artist/album/title while trackId stays track1 must NOT rotate
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: `spotify:track:${track1}`,
          media_title: "Track One (Remastered)",
          media_artist: "Artist One",
          media_album_name: "Album One",
          volume_level: 0.5,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("mirrored_bars");
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBeNull();

  // Track 2 on x-rincon-queue before SpotifyPlus catches up -> rotates ONCE
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "x-rincon-queue:RINCON_1#0",
          media_title: "Track Two",
          volume_level: 0.5,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("classic_spectrum");
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBe(
    "classic_spectrum",
  );

  // SpotifyPlus catches up with track2 ID + artist/album -> must NOT rotate a second time
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "x-rincon-queue:RINCON_1#0",
          media_title: "Track Two",
          media_artist: "Artist Two",
          media_album_name: "Album Two",
          volume_level: 0.5,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: {
          source: "Den",
          media_title: "Track Two",
          sp_track_uri_origin: `spotify:track:${track2}`,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("classic_spectrum");
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBe(
    "classic_spectrum",
  );

  // Going idle does not rotate; resuming from idle on Track 3 reanchors without rotating
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: { state: "idle", attributes: { volume_level: 0.5 } },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("classic_spectrum");

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: `spotify:track:${track3}`,
          media_title: "Track Three",
          volume_level: 0.5,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset(card)).toBe("classic_spectrum");

  // Mount a second card watching the same room + shared helper; Track 4 must advance ONCE, not twice
  const helper = "input_select.shared_viz";
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "classic_spectrum", attributes: {} },
    },
  };
  const cfg = {
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_select_entity: helper,
    visualizer_auto_rotate: true,
  };
  const card2 = document.createElement("spotify-sonos-card") as SpotifySonosCard;
  try {
    card.setConfig(cfg);
    card.hass = hass;
    card2.setConfig(cfg);
    card2.hass = hass;
    document.body.append(card2);
    await Promise.all([card.updateComplete, card2.updateComplete]);
    callService.mockClear();

    hass = {
      ...hass,
      states: {
        ...hass.states,
        [id]: {
          state: "playing",
          attributes: {
            source: "Spotify",
            media_content_id: `spotify:track:${track4}`,
            media_title: "Track Four",
            volume_level: 0.5,
          },
        },
      },
    };
    card.hass = hass;
    card2.hass = hass;
    await Promise.all([card.updateComplete, card2.updateComplete]);

    const selectCalls = callService.mock.calls.filter(
      (c) => c[0] === "input_select" && c[1] === "select_option",
    );
    expect(selectCalls).toHaveLength(1);
    expect(selectCalls[0]![2]).toEqual({
      entity_id: helper,
      option: "mesh_grid",
    });
    expect(localStorage.getItem("spotify-sonos-card:preset")).toBe("mesh_grid");
  } finally {
    card2.remove();
  }
});

it("migrates fallback beat offset and active taps when trackId and audio features resolve late, and keeps slider zero-reachable without wrap", async () => {
  const resolvedTrackId = "5cOdK2wGLETKBW3PvgPWqT";
  const baseTime = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(baseTime);

  let resolveFeatures!: (value: unknown) => void;
  const featurePromise = new Promise((resolve) => {
    resolveFeatures = resolve;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(() => featurePromise),
  );

  // Start on x-rincon-queue before SpotifyPlus catches up (no trackId, no audioFeatures yet)
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "x-rincon-queue:RINCON_9#0",
          media_title: "Late Track",
          media_duration: 200,
          media_position: 10.0,
          media_position_updated_at: new Date(baseTime).toISOString(),
          volume_level: 0.5,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Previous Song" },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;

  button("Appearance").click();
  await card.updateComplete;

  const tapBtn = () => root.querySelector<HTMLButtonElement>(".beat-tap")!;
  const readout = () => root.querySelector(".beat-readout strong")!.textContent!;

  // Tap twice on the beat at +100ms and +600ms (will align cleanly to +100 ms once 120 BPM resolves)
  vi.setSystemTime(baseTime + 100);
  tapBtn().click();
  await card.updateComplete;
  vi.setSystemTime(baseTime + 600);
  tapBtn().click();
  await card.updateComplete;
  expect(tapBtn().textContent).toContain("(2)");

  const fallbackStored = JSON.parse(
    localStorage.getItem("spotify-sonos-card:beat-offsets")!,
  );
  expect(Object.keys(fallbackStored)).toEqual(["x-rincon-queue:RINCON_9#0|late track"]);

  // SpotifyPlus catches up with canonical trackId -> offset & active taps migrate to trackId
  hass = {
    ...hass,
    states: {
      ...hass.states,
      "media_player.sp": {
        state: "playing",
        attributes: {
          source: "Den",
          media_title: "Late Track",
          sp_track_uri_origin: `spotify:track:${resolvedTrackId}`,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;

  // Tap sequence must still be active (count 2) and localStorage key migrated from fallback to trackId
  expect(tapBtn().textContent).toContain("(2)");
  const migratedStored = JSON.parse(
    localStorage.getItem("spotify-sonos-card:beat-offsets")!,
  );
  expect(Object.keys(migratedStored)).toEqual([resolvedTrackId]);

  // Delayed ReccoBeats features resolve at 128 BPM (non-integral half-period 234.375 ms)
  const beforeFeatureOffset = JSON.parse(
    localStorage.getItem("spotify-sonos-card:beat-offsets")!,
  )[resolvedTrackId] as number;
  resolveFeatures({
    ok: true,
    status: 200,
    json: async () => ({
      content: [
        {
          tempo: 128,
          energy: 0.85,
          danceability: 0.8,
          loudness: -6,
          acousticness: 0.1,
          speechiness: 0.03,
        },
      ],
    }),
  });
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;

  // Active taps immediately recompute at 128 BPM BEFORE any further tap
  const expectedRecomputed = computeBeatOffsetFromTaps([10.1, 10.6], 128)!;
  expect(expectedRecomputed).not.toBe(beforeFeatureOffset);
  expect(root.querySelector(".beat-readout small")!.textContent).toBe("128 BPM");
  expect(readout()).toBe(formatBeatOffsetMs(expectedRecomputed));
  expect(
    JSON.parse(localStorage.getItem("spotify-sonos-card:beat-offsets")!),
  ).toEqual({ [resolvedTrackId]: expectedRecomputed });
  expect(
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      beatOffset: number;
    }).beatOffset,
  ).toBeCloseTo(expectedRecomputed, 3);

  // 3rd tap continues the same migrated tap sequence
  const period128 = 60 / 128;
  vi.setSystemTime(baseTime + Math.round(100 + 2 * period128 * 1000));
  tapBtn().click();
  await card.updateComplete;
  expect(tapBtn().textContent).toContain("(3)");

  // Slider bounds at 128 BPM: min = -230, max = 230, step = 5 -> 0 is reachable and +max never wraps
  const slider = root.querySelector<HTMLInputElement>('[aria-label="Beat offset"]')!;
  expect(slider.min).toBe("-230");
  expect(slider.max).toBe("230");
  expect(slider.step).toBe("5");

  slider.value = "230";
  slider.dispatchEvent(new Event("input"));
  await card.updateComplete;
  expect(readout()).toBe("+230 ms");
  expect(
    JSON.parse(localStorage.getItem("spotify-sonos-card:beat-offsets")!),
  ).toEqual({ [resolvedTrackId]: 0.23 });

  slider.value = "0";
  slider.dispatchEvent(new Event("input"));
  await card.updateComplete;
  expect(readout()).toBe("0 ms");
  expect(
    JSON.parse(localStorage.getItem("spotify-sonos-card:beat-offsets")!),
  ).toEqual({});
});

it("clears optimistic preset override when visualizer_select_entity write rejects", async () => {
  const helper = "input_select.viz_fail";
  const canvasPreset = () =>
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      preset: string;
    }).preset;

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "mirrored_bars", attributes: {} },
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "spotify:track:1111111111111111111111",
          media_title: "Song 1",
          volume_level: 0.5,
        },
      },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_select_entity: helper,
    visualizer_auto_rotate: true,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");

  // Auto-rotate helper write fails -> must revert from optimistic classic_spectrum AND not persist rejected preset
  callService.mockImplementation(async (domain) => {
    if (domain === "input_select") throw new Error("helper write failed");
  });
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "spotify:track:2222222222222222222222",
          media_title: "Song 2",
          volume_level: 0.5,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBeNull();

  // Manual preset click helper write fails -> must revert AND not resurface if helper goes unavailable
  button("Appearance").click();
  await card.updateComplete;
  root.querySelectorAll<HTMLButtonElement>(".previews button")[2]!.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBeNull();

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [helper]: { state: "unavailable", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");
});

it("rotates A -> B -> idle -> A -> B properly, separates reused stream URLs, anchors on speaker switch, and rolls back failed theme helper writes", async () => {
  const trackA = "1111111111111111111111";
  const trackB = "2222222222222222222222";
  const trackC = "3333333333333333333333";
  const kitchen = "media_player.kitchen";
  const canvasPreset = () =>
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      preset: string;
    }).preset;

  const setTrack = (
    entity: string,
    attrs: Record<string, unknown>,
    state = "playing",
  ) => {
    hass = {
      ...hass,
      states: {
        ...hass.states,
        [entity]: { state, attributes: { volume_level: 0.5, ...attrs } },
      },
    };
    card.hass = hass;
  };

  // 1. Exact sequence: A -> B -> idle -> A -> B must rotate on BOTH A -> B transitions
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [
      { entity_id: id, spotify_name: "Den", label: "Den" },
      { entity_id: kitchen, spotify_name: "Kitchen", label: "Kitchen" },
    ],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_auto_rotate: true,
  });
  setTrack(id, {
    source: "Spotify",
    media_content_id: `spotify:track:${trackA}`,
    media_title: "Song A",
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("mirrored_bars");

  // First A -> B rotates mirrored_bars -> classic_spectrum
  setTrack(id, {
    source: "Spotify",
    media_content_id: `spotify:track:${trackB}`,
    media_title: "Song B",
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("classic_spectrum");

  // B -> idle does not rotate
  setTrack(id, {}, "idle");
  await card.updateComplete;
  expect(canvasPreset()).toBe("classic_spectrum");

  // idle -> A reanchors without rotating
  setTrack(id, {
    source: "Spotify",
    media_content_id: `spotify:track:${trackA}`,
    media_title: "Song A",
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("classic_spectrum");

  // Second A -> B MUST rotate classic_spectrum -> mesh_grid (not suppressed by stale B claim)
  setTrack(id, {
    source: "Spotify",
    media_content_id: `spotify:track:${trackB}`,
    media_title: "Song B",
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("mesh_grid");

  // 2. Reused Sonos stream URL: distinct titles rotate and keep beat offsets isolated
  setTrack(id, {
    source: "Radio",
    media_content_id: "x-sonosapi-stream:s25111?sid=254",
    media_title: "Stream Track 1",
    media_duration: 180,
    media_position: 10,
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("equalizer_rings");

  button("Appearance").click();
  await card.updateComplete;
  button("Nudge beat later").click();
  await card.updateComplete;
  expect(root.querySelector(".beat-readout strong")!.textContent).toBe("+25 ms");
  button("Close").click();
  await card.updateComplete;

  setTrack(id, {
    source: "Radio",
    media_content_id: "x-sonosapi-stream:s25111?sid=254",
    media_title: "Stream Track 2",
    media_duration: 180,
    media_position: 10,
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("wavy_form");
  expect(
    (root.querySelector(".viz-bg sonos-visualizer-canvas") as unknown as {
      beatOffset: number;
    }).beatOffset,
  ).toBe(0);

  // 3. Speaker switch anchors on target speaker's track without rotating, then rotates on next track change
  setTrack(kitchen, {
    source: "Spotify",
    group_members: [kitchen],
    media_content_id: `spotify:track:${trackA}`,
    media_title: "Kitchen Song A",
  });
  await card.updateComplete;
  button("Speakers & groups").click();
  await card.updateComplete;
  const kitchenBtn = Array.from(
    root.querySelectorAll<HTMLButtonElement>(".room > button:first-child"),
  ).find((b) => b.textContent?.includes("Kitchen"))!;
  kitchenBtn.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  // Switching from Den (Stream Track 2) to Kitchen (Kitchen Song A) must anchor without rotating
  expect(canvasPreset()).toBe("wavy_form");

  // Kitchen changing Song A -> Song C rotates once: wavy_form -> particle_dance
  setTrack(kitchen, {
    source: "Spotify",
    group_members: [kitchen],
    media_content_id: `spotify:track:${trackC}`,
    media_title: "Kitchen Song C",
  });
  await card.updateComplete;
  expect(canvasPreset()).toBe("particle_dance");

  // 4. Failed theme_select_entity write rolls back optimistic override AND localStorage so rejected theme never resurfaces
  const themeHelper = "input_select.theme_fail";
  localStorage.clear();
  callService.mockImplementation(async (domain) => {
    if (domain === "input_select") throw new Error("theme helper failed");
  });
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [themeHelper]: { state: "album", attributes: {} },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    theme_select_entity: themeHelper,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  button("Appearance").click();
  await card.updateComplete;
  root.querySelectorAll<HTMLButtonElement>(".theme-option")[1]!.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBeNull();

  // Even when helper later goes unavailable, the rejected dark-technical theme does NOT resurface
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [themeHelper]: { state: "unavailable", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
});

it("handles late theme helper rejections without clobbering newer local writes or locked clicks", async () => {
  const themeHelper = "input_select.theme_late";
  localStorage.clear();

  let rejectHelper!: (err: Error) => void;
  callService.mockImplementation((domain) => {
    if (domain === "input_select") {
      return new Promise((_resolve, reject) => {
        rejectHelper = reject;
      });
    }
    return Promise.resolve();
  });

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [themeHelper]: { state: "album", attributes: {} },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    theme_select_entity: themeHelper,
  });
  card.hass = hass;
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");

  // Click dark-technical (in-flight), then while locked click album
  button("Appearance").click();
  await card.updateComplete;
  const themeButtons = () =>
    root.querySelectorAll<HTMLButtonElement>(".theme-option");
  themeButtons()[1]!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");

  // Locked second click must not overwrite themeOverride and leave it stuck
  themeButtons()[0]!.click();
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");

  // Reject first call -> cleanly rolls back to album
  rejectHelper(new Error("helper timeout"));
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBeNull();

  // Late rejection after setConfig removes helper & user saves a new local theme
  themeButtons()[1]!.click();
  await card.updateComplete;
  const staleReject = rejectHelper;

  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
  });
  card.hass = { ...hass };
  await card.updateComplete;
  button("Appearance").click();
  await card.updateComplete;
  themeButtons()[0]!.click(); // saves "album" locally
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBe("album");

  // Now the old helper call rejects late — must NOT overwrite or delete localStorage
  staleReject(new Error("late helper failure"));
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(localStorage.getItem("spotify-sonos-card:theme")).toBe("album");
  expect(card.dataset.theme).toBe("album");
});

it("clears theme override when a previously missing theme helper entity appears", async () => {
  const themeHelper = "input_select.theme_delayed";
  localStorage.clear();
  callService.mockResolvedValue(undefined);
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    theme_select_entity: themeHelper,
  });
  card.hass = { ...hass };
  await card.updateComplete;

  button("Appearance").click();
  await card.updateComplete;
  root.querySelectorAll<HTMLButtonElement>(".theme-option")[1]!.click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(card.dataset.theme).toBe("dark-technical");

  // Helper entity comes online with "album" — must clear themeOverride and adopt helper state
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [themeHelper]: { state: "album", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(card.dataset.theme).toBe("album");
});

it("clears mid-drag seek on speaker disconnect and refreshes queue on Spotify reconnect", async () => {
  // Start dragging seek slider without firing change
  const seekSlider = root.querySelector<HTMLInputElement>('input[aria-label="Seek"]')!;
  seekSlider.value = "45";
  seekSlider.dispatchEvent(new Event("input"));
  await card.updateComplete;
  expect(seekSlider.value).toBe("45");

  // Speaker goes unavailable mid-drag (unmounting slider without change event)
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: { state: "unavailable", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(root.querySelector('input[aria-label="Seek"]')).toBeNull();

  // Speaker reconnects at position 15s — must NOT be stuck at 90s
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_title: "Recovered Song",
          media_artist: "Artist",
          media_duration: 180,
          media_position: 15,
          media_position_updated_at: new Date().toISOString(),
          volume_level: 0.4,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Recovered Song" },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  const resumedSlider = root.querySelector<HTMLInputElement>('input[aria-label="Seek"]')!;
  expect(Number(resumedSlider.value)).toBe(15);

  // Open queue overlay, then drop and reconnect Spotify Connect
  callWS.mockResolvedValueOnce({
    response: {
      result: {
        currently_playing: { uri: "spotify:track:1", name: "Old Track" },
        queue: [{ uri: "spotify:track:2", name: "Stale Queued" }],
      },
    },
  });
  button("Up next").click();
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(root.textContent).toContain("Stale Queued");

  // Spotify Connect drops
  hass = {
    ...hass,
    states: {
      ...hass.states,
      "media_player.sp": { state: "idle", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(root.textContent).toContain("Spotify Connect is no longer active");

  // Spotify Connect reconnects — stale queue cleared and fresh poll fires on next tick
  callWS.mockResolvedValueOnce({
    response: {
      result: {
        currently_playing: { uri: "spotify:track:1", name: "Recovered Song" },
        queue: [{ uri: "spotify:track:3", name: "Fresh Queued" }],
      },
    },
  });
  hass = {
    ...hass,
    states: {
      ...hass.states,
      "media_player.sp": {
        state: "playing",
        attributes: { source: "Den", media_title: "Recovered Song" },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(root.textContent).not.toContain("Stale Queued");
  await vi.advanceTimersByTimeAsync(1000);
  await card.updateComplete;
  expect(root.textContent).toContain("Fresh Queued");
});

it("falls back through artCandidates on cover error, retries on reconnect, and ignores stale errors", async () => {
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_title: "Cover Song",
          media_artist: "Artist",
          media_duration: 180,
          entity_picture: "/api/media_player_proxy/den?token=1",
          volume_level: 0.4,
        },
      },
      "media_player.sp": {
        state: "playing",
        attributes: {
          source: "Den",
          media_title: "Cover Song",
          sp_nowplaying_image_url: "https://i.scdn.co/image/fallback-cover",
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  const img = () => root.querySelector<HTMLImageElement>(".cover img");
  expect(img()?.getAttribute("src")).toContain("/api/media_player_proxy/den");

  // First candidate errors -> automatically falls back to sp_nowplaying_image_url
  img()!.dispatchEvent(new Event("error"));
  await card.updateComplete;
  expect(img()?.getAttribute("src")).toBe(
    "https://i.scdn.co/image/fallback-cover",
  );

  // Fallback candidate also errors -> shows music icon fallback
  img()!.dispatchEvent(new Event("error"));
  await card.updateComplete;
  expect(img()).toBeNull();
  expect(root.querySelector(".cover svg")).not.toBeNull();

  // Speaker disconnects and reconnects with same URL -> art retries cleanly
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: { state: "unavailable", attributes: {} },
    },
  };
  card.hass = hass;
  await card.updateComplete;

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_title: "Cover Song",
          media_artist: "Artist",
          media_duration: 180,
          entity_picture: "/api/media_player_proxy/den?token=1",
          volume_level: 0.4,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  expect(img()?.getAttribute("src")).toContain("/api/media_player_proxy/den");
});

it("cancels pending debounced seek on rapid track skip and preserves newer auto-rotate claim on late rejection", async () => {
  // Trigger first seek commit (immediate) then a second within 150ms (debounced)
  const seekSlider = root.querySelector<HTMLInputElement>('input[aria-label="Seek"]')!;
  seekSlider.value = "40";
  seekSlider.dispatchEvent(new Event("change"));
  await vi.advanceTimersByTimeAsync(0);
  expect(callService).toHaveBeenCalledWith("media_player", "media_seek", {
    entity_id: id,
    seek_position: 40,
  });

  callService.mockClear();
  seekSlider.value = "80";
  seekSlider.dispatchEvent(new Event("change"));

  // Immediately skip to next track before 150ms debounce fires
  button("Next").click();
  await vi.advanceTimersByTimeAsync(200);
  expect(callService).toHaveBeenCalledWith("media_player", "media_next_track", {
    entity_id: id,
  });
  expect(callService).not.toHaveBeenCalledWith(
    "media_player",
    "media_seek",
    expect.anything(),
  );

  // Rapid auto-rotate: Track B helper write rejects AFTER Track C succeeds
  const presetHelper = "input_select.viz_rapid";
  localStorage.clear();
  let rejectTrackB!: (err: Error) => void;
  let helperCallCount = 0;
  callService.mockImplementation((domain) => {
    if (domain === "input_select") {
      helperCallCount++;
      if (helperCallCount === 1) {
        return new Promise((_resolve, reject) => {
          rejectTrackB = reject;
        });
      }
      return Promise.resolve();
    }
    return Promise.resolve();
  });

  hass = {
    ...hass,
    states: {
      ...hass.states,
      [presetHelper]: { state: "mirrored_bars", attributes: {} },
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "spotify:track:1111111111111111111111",
          media_title: "Track A",
          volume_level: 0.4,
        },
      },
    },
  };
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
    visualizer_select_entity: presetHelper,
    visualizer_auto_rotate: true,
  });
  card.hass = hass;
  await card.updateComplete;

  // Skip to Track B (in-flight helper write -> classic_spectrum)
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "spotify:track:2222222222222222222222",
          media_title: "Track B",
          volume_level: 0.4,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;

  // Skip to Track C immediately (succeeds -> mesh_grid)
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: "Spotify",
          media_content_id: "spotify:track:3333333333333333333333",
          media_title: "Track C",
          volume_level: 0.4,
        },
      },
    },
  };
  card.hass = hass;
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBe("mesh_grid");

  // Now Track B's earlier helper call rejects late -> must NOT clobber Track C's preset or claim
  rejectTrackB(new Error("late B failure"));
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(localStorage.getItem("spotify-sonos-card:preset")).toBe("mesh_grid");
  const claims = JSON.parse(
    localStorage.getItem("spotify-sonos-card:auto-rotate-claim") ?? "{}",
  ) as Record<string, { trackId?: string }>;
  expect(claims[`helper:${presetHelper}`]?.trackId).toBe(
    "3333333333333333333333",
  );
});

it("wraps long source labels in .badge-label with title attribute for clean truncation", async () => {
  const longSource =
    "Extraordinarily Long Sonos Radio Station Name That Exceeds Badge Width";
  hass = {
    ...hass,
    states: {
      ...hass.states,
      [id]: {
        state: "playing",
        attributes: {
          source: longSource,
          media_title:
            "A Very Long Track Title That Should Truncate Cleanly With Ellipsis",
          media_artist: "A Very Long Artist Name",
          media_album_name: "A Very Long Album Name Deluxe Edition Remastered",
          volume_level: 0.4,
        },
      },
    },
  };
  card.hass = hass;
  await card.updateComplete;
  const badge = root.querySelector(".badge")!;
  const badgeLabel = root.querySelector(".badge-label")!;
  expect(badge.getAttribute("title")).toBe(`Sonos · ${longSource}`);
  expect(badgeLabel.textContent).toBe(`Sonos · ${longSource}`);
});
