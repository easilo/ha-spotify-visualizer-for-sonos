// @vitest-environment happy-dom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import "../src/index";
import type { SpotifySonosCard } from "../src/card";
import type { Hass } from "../src/types";
import { presetId, selectPreset } from "../src/state/preferences";
import {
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
  sessionStorage.clear();
  clearAudioFeaturesCache();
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
      "media_player.sp": { state: "playing", attributes: { source: "Den" } },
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
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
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
  expect(root.textContent).toContain("Spotify Connect");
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
  button("Search Spotify").click();
  await card.updateComplete;
  const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  let resolveFirst!: (value: unknown) => void;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  callWS
    .mockReturnValueOnce(first)
    .mockResolvedValueOnce({ response: { result: { items: [] } } });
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
    expect(root.querySelector("ha-card")!.getAttribute("style")).toContain(
      "--accent-primary:" + expected,
    );
    expect(root.querySelector("ha-card")!.getAttribute("style")).toContain(
      "--accent-tint:",
    );
    expect(card.style.getPropertyValue("--accent-primary")).toBe(expected);
    expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
      palette: { primary: expected },
    });
    data = new Uint8ClampedArray([0, 0, 255, 255]);
  }
  root.querySelector<HTMLButtonElement>(".edge")!.click();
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
  hass.states[id]!.attributes.volume_level = 0.03;
  card.hass = { ...hass };
  await card.updateComplete;
  button("Volume down").click();
  await vi.advanceTimersByTimeAsync(120);
  expect(callService).toHaveBeenLastCalledWith("media_player", "volume_set", {
    entity_id: id,
    volume_level: 0,
  });
  root.querySelector<HTMLButtonElement>(".output")!.click();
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
  card.setConfig({
    type: "custom:spotify-sonos-card",
    speakers: [{ entity_id: id, spotify_name: "Den", label: "Den" }],
    default_speaker: id,
    spotifyplus_entity: "media_player.sp",
    audio_features_lookup: false,
  });
  hass.states[id]!.attributes.source = "Spotify";
  hass.states[id]!.attributes.media_content_id =
    "spotify:track:4444444444444444444444";
  card.hass = { ...hass };
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  expect(fetchMock).not.toHaveBeenCalled();
});

it("shows Muted, Live, Paused, and Idle status pills and updates canvas muted state", async () => {
  const statusPill = () =>
    root.querySelector("button.edge span")?.textContent?.trim();
  const canvas = () => root.querySelector("sonos-visualizer-canvas");

  expect(statusPill()).toBe("Live");
  expect(canvas()).toMatchObject({ muted: false });

  hass.states[id]!.attributes.is_volume_muted = true;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(statusPill()).toBe("Muted");
  expect(canvas()).toMatchObject({ muted: true });

  hass.states[id]!.attributes.is_volume_muted = false;
  hass.states[id]!.attributes.volume_level = 0;
  card.hass = { ...hass };
  await card.updateComplete;
  expect(statusPill()).toBe("Muted");
  expect(canvas()).toMatchObject({ muted: true });

  hass.states[id]!.attributes.volume_level = 0.25;
  hass.states[id]!.state = "paused";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(statusPill()).toBe("Paused");
  expect(canvas()).toMatchObject({ muted: false });

  hass.states[id]!.state = "idle";
  card.hass = { ...hass };
  await card.updateComplete;
  expect(statusPill()).toBe("Idle");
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
