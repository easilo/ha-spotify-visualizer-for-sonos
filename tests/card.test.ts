// @vitest-environment happy-dom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import "../src/index";
import type { SpotifySonosCard } from "../src/card";
import type { Hass } from "../src/types";
import { presetId, selectPreset } from "../src/state/preferences";
import { extractPalette, pink } from "../src/state/color-extractor";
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
it("returns the pink palette on a tainted canvas", async () => {
  vi.stubGlobal(
    "Image",
    class {
      async decode() {}
    },
  );
  const getImageData = vi.fn(() => {
    throw new DOMException("Tainted", "SecurityError");
  });
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    drawImage: vi.fn(),
    getImageData,
  } as unknown as CanvasRenderingContext2D);
  expect(await extractPalette("/api/media_player_proxy/test")).toEqual(pink);
  expect(getImageData).toHaveBeenCalled();
});
it("updates both the card and canvas when a new song reuses the same artwork URL", async () => {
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
    expect(root.querySelector("sonos-visualizer-canvas")).toMatchObject({
      palette: { primary: expected },
    });
    data = new Uint8ClampedArray([0, 0, 255, 255]);
  }
});
