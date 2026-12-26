// @vitest-environment happy-dom
import { createCanvas } from "@napi-rs/canvas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioSynth } from "../src/visualizers/audio-synth";
import {
  BEAT_SLIDER_STEP_MS,
  beatSliderBoundsMs,
  computeBeatOffsetFromTaps,
  formatBeatOffsetMs,
  normalizeBeatOffset,
  nudgeBeatOffset,
  resolveTrackBpm,
} from "../src/visualizers/beat-sync";
import { createPreset, presets } from "../src/visualizers/registry";
import { classicSpectrum } from "../src/visualizers/presets/classic-spectrum";
import { equalizerRings } from "../src/visualizers/presets/equalizer-rings";
import { meshGrid } from "../src/visualizers/presets/mesh-grid";
import { mirroredBars } from "../src/visualizers/presets/mirrored-bars";
import { particleDance } from "../src/visualizers/presets/particle-dance";
import { wavyForm } from "../src/visualizers/presets/wavy-form";
import { addChromeStops } from "../src/visualizers/presets/chrome";
import { resolveVisualizerPalette } from "../src/themes/palette";
import { VisualizerCanvas } from "../src/components/visualizer-canvas";
import { neutral, pink, scorePalette } from "../src/state/color-extractor";
it("seeds 64 stable bands and decays to the idle floor", () => {
  const a = new AudioSynth("track");
  const b = new AudioSynth("track");
  const frame = a.next(0.4, true, 0.7, neutral);
  expect(frame.dt).toBe(0.05);
  expect(frame.bands).toHaveLength(64);
  expect(frame.bands).toEqual(b.next(0.4, true, 0.7, neutral).bands);
  expect(frame.bands).not.toEqual(
    new AudioSynth("other").next(0.4, true, 0.7, neutral).bands,
  );
  for (let i = 0; i < 120; i++) a.next(1 / 60, false, 0.4, neutral);
  expect(a.next(0.02, false, 0.4, neutral).energy).toBeCloseTo(0.08, 2);
});
it.each(presets)("draws visible pixels for $id at 2x scale", ({ create }) => {
  const canvas = createCanvas(640, 360);
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const synth = new AudioSynth("track");
  const plugin = create();
  for (const playing of [true, false]) {
    ctx.clearRect(0, 0, 320, 180);
    ctx.save();
    plugin.render(
      ctx as unknown as CanvasRenderingContext2D,
      320,
      180,
      synth.next(0.05, playing, 1, neutral),
    );
    ctx.restore();
    expect(ctx.getImageData(0, 0, 640, 360).data.some((v) => v > 0)).toBe(true);
  }
});
it("extracts neutral monochrome tones with dark background and clamps lightness", () => {
  expect(scorePalette(new Uint8ClampedArray([10, 250, 5, 0]))).toBe(neutral);
  const mono = scorePalette(
    new Uint8ClampedArray([255, 255, 255, 255, 10, 250, 5, 0]),
  );
  expect(mono.primary).toBe("hsl(220 14% 78%)");
  expect(mono.surface).toBe("#0d0d16");
  expect(mono.tint).toBe("hsl(220 12% 9% / .88)");
  expect(scorePalette(new Uint8ClampedArray([0, 0, 255, 255])).primary).toBe(
    "hsl(240 88% 52%)",
  );
  expect(scorePalette(new Uint8ClampedArray([120, 130, 145, 255])).primary).toBe(
    "hsl(216 28% 54%)",
  );
});
it("chooses the dominant album hue over a single bright highlight", () => {
  const pixels = new Uint8ClampedArray([
    ...Array(30).fill([0, 0, 230, 255]).flat(),
    255,
    255,
    0,
    255,
  ]);
  expect(scorePalette(pixels).primary).toBe("hsl(240 88% 52%)");
});
it("extracts a real secondary color, preserves natural saturation, and keeps mostly-white covers dark", () => {
  // Two-tone cover (cyan + orange): secondary comes from orange, not cyan + 26deg
  const twoTone = new Uint8ClampedArray([
    ...Array(60).fill([0, 200, 220, 255]).flat(),
    ...Array(40).fill([235, 110, 20, 255]).flat(),
  ]);
  const twoTonePalette = scorePalette(twoTone);
  expect(twoTonePalette.primary).toMatch(/^hsl\(18[4-6] /);
  expect(twoTonePalette.secondary).toMatch(/^hsl\(2[4-8] /);

  // Earthy muted-vibrant cover keeps natural saturation instead of jumping to 88%
  const earthy = new Uint8ClampedArray(
    Array(20).fill([180, 125, 95, 255]).flat(),
  );
  const earthySat = Number(
    scorePalette(earthy).primary.match(/^hsl\(\d+ (\d+)%/)?.[1],
  );
  expect(earthySat).toBeGreaterThanOrEqual(36);
  expect(earthySat).toBeLessThan(65);

  // Mostly white cover with 2% red accent stays dark monochrome instead of turning neon red
  const mostlyWhite = new Uint8ClampedArray([
    ...Array(98).fill([252, 252, 252, 255]).flat(),
    ...Array(2).fill([220, 20, 20, 255]).flat(),
  ]);
  const whitePalette = scorePalette(mostlyWhite);
  expect(whitePalette.primary).toMatch(/^hsl\(220 14% 7[78]%\)$/);
  expect(whitePalette.tint).toBe("hsl(220 12% 9% / .88)");
  expect(whitePalette.surface).toBe("#0d0d16");
  // Subtle red accent is still preserved as secondary
  expect(whitePalette.secondary).toMatch(/^hsl\(0 /);
});

it("flatlines when silent while playing (muted, zero volume, or near-silent track)", () => {
  const silentFeatures = {
    tempo: 100,
    energy: 0.01,
    danceability: 0.1,
    loudness: -45,
    acousticness: 0.9,
    speechiness: 0.02,
  };
  const cases = [
    { volume: 0.7, options: { muted: true } },
    { volume: 0, options: {} },
    { volume: 0.7, options: { features: silentFeatures } },
  ];

  for (const { volume, options } of cases) {
    const synth = new AudioSynth("silent-seed");
    let frame = synth.next(1 / 60, true, 0.8, pink);
    for (let i = 0; i < 120; i++) {
      frame = synth.next(1 / 60, true, volume, pink, options);
    }
    expect(frame.beat).toBe(0);
    expect(frame.energy).toBeLessThan(0.01);
    expect(frame.energy).toBeCloseTo(0.005, 2);
    expect(Array.from(frame.bands).every((v) => v < 0.01)).toBe(true);
  }
});

it("differentiates acoustic, dance, and speechy audio features", () => {
  const acoustic = {
    tempo: 78,
    energy: 0.18,
    danceability: 0.3,
    loudness: -20,
    acousticness: 0.95,
    speechiness: 0.04,
  };
  const dance = {
    tempo: 128,
    energy: 0.92,
    danceability: 0.88,
    loudness: -4,
    acousticness: 0.03,
    speechiness: 0.05,
  };

  const acousticSynth = new AudioSynth("same-seed");
  const danceSynth = new AudioSynth("same-seed");
  let acousticFrame = acousticSynth.next(0, true, 0.6, pink, {
    features: acoustic,
  });
  let danceFrame = danceSynth.next(0, true, 0.6, pink, { features: dance });
  for (let i = 0; i < 60; i++) {
    acousticFrame = acousticSynth.next(1 / 60, true, 0.6, pink, {
      features: acoustic,
    });
    danceFrame = danceSynth.next(1 / 60, true, 0.6, pink, { features: dance });
  }

  expect(danceFrame.energy).toBeGreaterThan(acousticFrame.energy * 1.5);

  const avg = (bands: Float32Array, start: number, end: number) => {
    let sum = 0;
    for (let i = start; i <= end; i++) sum += bands[i];
    return sum / (end - start + 1);
  };
  const acousticTrebleRatio =
    avg(acousticFrame.bands, 44, 63) / avg(acousticFrame.bands, 12, 28);
  const danceTrebleRatio =
    avg(danceFrame.bands, 44, 63) / avg(danceFrame.bands, 12, 28);
  expect(danceTrebleRatio).toBeGreaterThan(acousticTrebleRatio);

  const baseFeatures = {
    tempo: 105,
    energy: 0.5,
    danceability: 0.5,
    loudness: -12,
    acousticness: 0.3,
    speechiness: 0.03,
  };
  const lowSpeechSynth = new AudioSynth("speech-seed");
  const highSpeechSynth = new AudioSynth("speech-seed");
  let lowSpeechFrame = lowSpeechSynth.next(0, true, 0.6, pink, {
    features: baseFeatures,
  });
  let highSpeechFrame = highSpeechSynth.next(0, true, 0.6, pink, {
    features: { ...baseFeatures, speechiness: 0.9 },
  });
  for (let i = 0; i < 60; i++) {
    lowSpeechFrame = lowSpeechSynth.next(1 / 60, true, 0.6, pink, {
      features: baseFeatures,
    });
    highSpeechFrame = highSpeechSynth.next(1 / 60, true, 0.6, pink, {
      features: { ...baseFeatures, speechiness: 0.9 },
    });
  }
  expect(avg(highSpeechFrame.bands, 16, 36)).toBeGreaterThan(
    avg(lowSpeechFrame.bands, 16, 36),
  );
});

it("locks beat phase to real BPM and resyncs on position seeks", () => {
  const makeFeatures = (tempo: number) => ({
    tempo,
    energy: 0.7,
    danceability: 0.7,
    loudness: -8,
    acousticness: 0.2,
    speechiness: 0.05,
  });

  const fast = new AudioSynth("bpm-seed");
  const slow = new AudioSynth("bpm-seed");
  fast.next(0, true, 0.7, pink, { features: makeFeatures(120), position: 0 });
  slow.next(0, true, 0.7, pink, { features: makeFeatures(60), position: 0 });

  let fastFrame = fast.next(0, true, 0.7, pink, {
    features: makeFeatures(120),
    position: 0,
  });
  let slowFrame = slow.next(0, true, 0.7, pink, {
    features: makeFeatures(60),
    position: 0,
  });
  for (let i = 0; i < 10; i++) {
    fastFrame = fast.next(0.05, true, 0.7, pink, {
      features: makeFeatures(120),
      position: 0,
    });
    slowFrame = slow.next(0.05, true, 0.7, pink, {
      features: makeFeatures(60),
      position: 0,
    });
  }

  expect(fastFrame.beat).toBeGreaterThan(0.8);
  expect(slowFrame.beat).toBeLessThan(0.1);

  // Small ticks with unchanged position advance smoothly without resetting
  const seeker = new AudioSynth("seek-seed");
  const f120 = makeFeatures(120);
  const start = seeker.next(0, true, 0.7, pink, {
    features: f120,
    position: 0.25,
  });
  const tick1 = seeker.next(0.05, true, 0.7, pink, {
    features: f120,
    position: 0.25,
  });
  const tick2 = seeker.next(0.05, true, 0.7, pink, {
    features: f120,
    position: 0.25,
  });
  expect(tick1.beat).toBeLessThan(start.beat);
  expect(tick2.beat).toBeLessThan(tick1.beat);

  // Seeking by > 1.5s re-syncs immediately to a beat peak at 4.0s (8th beat at 120 BPM)
  const afterSeek = seeker.next(0.05, true, 0.7, pink, {
    features: f120,
    position: 4.0,
  });
  expect(afterSeek.beat).toBeGreaterThan(0.8);
});

it("guards NaN delta/volume and clamps fallback volume", () => {
  const synth = new AudioSynth("nan-seed");
  const nanFrame = synth.next(Number.NaN, true, Number.NaN, neutral);
  expect(nanFrame.dt).toBe(0);
  expect(nanFrame.time).toBe(0);
  expect(Number.isFinite(nanFrame.energy)).toBe(true);
  expect(Array.from(nanFrame.bands).every(Number.isFinite)).toBe(true);

  const high = new AudioSynth("vol-seed");
  const clamped = new AudioSynth("vol-seed");
  const highFrame = high.next(0.05, true, 5, neutral);
  const clampedFrame = clamped.next(0.05, true, 1, neutral);
  expect(highFrame.bands).toEqual(clampedFrame.bands);

  const neg = new AudioSynth("vol-seed");
  const zero = new AudioSynth("vol-seed");
  expect(neg.next(0.05, true, -2, neutral).bands).toEqual(
    zero.next(0.05, true, 0, neutral).bands,
  );
});

it("converges beat drift gently when within 1.5s", () => {
  const f120 = {
    tempo: 120,
    energy: 0.7,
    danceability: 0.7,
    loudness: -8,
    acousticness: 0.2,
    speechiness: 0.05,
  };
  const synth = new AudioSynth("drift-seed");
  // Start at 0.0s (beat peak), then introduce a 0.25s drift (<= 1.5s, should nudge by 20% rather than snap)
  synth.next(0, true, 0.7, pink, { features: f120, position: 0 });
  const nudged = synth.next(0, true, 0.7, pink, {
    features: f120,
    position: 0.25,
  });
  // Snap to 0.25s at 120 BPM would give beatPhase = 0.5 -> exp(-3) ~= 0.05
  // Gentle 20% nudge moves beatTime to 0.05s -> beatPhase = 0.1 -> exp(-0.6) ~= 0.55
  expect(nudged.beat).toBeGreaterThan(0.45);
  expect(nudged.beat).toBeLessThan(0.65);

  // Repeated small position updates converge toward the target phase
  let prevBeat = nudged.beat;
  for (let i = 1; i <= 5; i++) {
    const f = synth.next(0, true, 0.7, pink, {
      features: f120,
      position: 0.25 + i * 0.001,
    });
    expect(f.beat).toBeLessThan(prevBeat);
    prevBeat = f.beat;
  }
});

it("reports isSettled() for idle, muted, zero-volume, and silent tracks", () => {
  const synth = new AudioSynth("settle-seed");
  synth.next(0.05, true, 0.8, neutral);
  expect(synth.isSettled(true, false, 0.8)).toBe(false);
  expect(synth.isSettled(false, false, 0.8)).toBe(false);

  for (let i = 0; i < 180; i++) synth.next(1 / 60, false, 0.8, neutral);
  expect(synth.isSettled(false, false, 0.8)).toBe(true);
  expect(synth.isSettled(true, false, 0.8)).toBe(false);

  for (let i = 0; i < 180; i++)
    synth.next(1 / 60, true, 0.8, neutral, { muted: true });
  expect(synth.isSettled(true, true, 0.8)).toBe(true);
  expect(synth.isSettled(true, false, 0)).toBe(true);

  const silentFeatures = {
    tempo: 100,
    energy: 0.01,
    danceability: 0.1,
    loudness: -45,
    acousticness: 0.9,
    speechiness: 0.02,
  };
  expect(synth.isSettled(true, false, 0.8, silentFeatures)).toBe(true);
});

it("resets stateful presets via particleDance().reset() and classicSpectrum().reset()", () => {
  const synth = new AudioSynth("reset-seed");
  const hotFrame = synth.next(0.05, true, 1, pink);
  const quietFrame = {
    ...hotFrame,
    dt: 0.016,
    energy: 0.05,
    beat: 0,
    bands: new Float32Array(64).fill(0.05),
  };

  const renderToData = (plugin: ReturnType<typeof particleDance>) => {
    const c = createCanvas(160, 90);
    const ctx = c.getContext("2d");
    plugin.render(ctx as unknown as CanvasRenderingContext2D, 160, 90, quietFrame);
    return ctx.getImageData(0, 0, 160, 90).data;
  };

  const pd = particleDance();
  const pdFresh = particleDance();
  const tmpCtx = createCanvas(160, 90).getContext("2d") as unknown as CanvasRenderingContext2D;
  for (let i = 0; i < 10; i++) pd.render(tmpCtx, 160, 90, hotFrame);
  pd.reset?.();
  expect(renderToData(pd)).toEqual(renderToData(pdFresh));

  const cs = classicSpectrum();
  const csFresh = classicSpectrum();
  for (let i = 0; i < 10; i++) cs.render(tmpCtx, 160, 90, hotFrame);
  cs.reset?.();
  expect(renderToData(cs)).toEqual(renderToData(csFresh));
});

it("falls back to presets[0] for unknown ids in createPreset", () => {
  expect(createPreset("unknown_preset_id").id).toBe(presets[0].id);
  expect(createPreset("mesh_grid").id).toBe("mesh_grid");
});

it("prevents mirroredBars 1px bleed below baseline and respects preview mode", () => {
  const roundRects: Array<[number, number, number, number]> = [];
  const createLinearGradient = vi.fn(() => ({ addColorStop: vi.fn() }));
  const ctx = {
    strokeStyle: "",
    lineWidth: 0,
    fillStyle: "",
    shadowColor: "",
    shadowBlur: -1,
    globalAlpha: 1,
    font: "",
    textAlign: "",
    globalCompositeOperation: "",
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    arc: vi.fn(),
    bezierCurveTo: vi.fn(),
    createLinearGradient,
    roundRect: vi.fn((x: number, y: number, w: number, h: number) => {
      roundRects.push([x, y, w, h]);
    }),
  } as unknown as CanvasRenderingContext2D;

  const baseFrame = {
    time: 1,
    dt: 1 / 60,
    isPlaying: true,
    energy: 0,
    beat: 0,
    bands: new Float32Array(64),
    palette: pink,
    preview: false,
  };

  mirroredBars.render(ctx, 320, 100, baseFrame);
  const base = 100 * 0.68;
  expect(roundRects).toHaveLength(64);
  for (const [, y, , h] of roundRects) {
    expect(h).toBe(1);
    expect(y + h).toBeCloseTo(base, 6);
  }
  expect(createLinearGradient).toHaveBeenCalledTimes(1);

  // Second render with same dimensions/palette reuses cached gradient
  mirroredBars.render(ctx, 320, 100, { ...baseFrame, preview: true });
  expect(createLinearGradient).toHaveBeenCalledTimes(1);

  // Preview mode disables shadowBlur on particleDance and wavyForm
  const pd = particleDance();
  pd.render(ctx, 320, 100, { ...baseFrame, preview: false });
  expect(ctx.shadowBlur).toBe(6);
  pd.render(ctx, 320, 100, { ...baseFrame, preview: true });
  expect(ctx.shadowBlur).toBe(0);

  wavyForm.render(ctx, 320, 100, { ...baseFrame, preview: false });
  expect(ctx.shadowBlur).toBe(10);
  wavyForm.render(ctx, 320, 100, { ...baseFrame, preview: true });
  expect(ctx.shadowBlur).toBe(0);

  // Preview mode steps meshGrid by 2, significantly reducing lineTo calls
  const lineToMock = ctx.lineTo as unknown as ReturnType<typeof vi.fn>;
  lineToMock.mockClear();
  meshGrid.render(ctx, 320, 100, { ...baseFrame, preview: false });
  const fullCalls = lineToMock.mock.calls.length;
  lineToMock.mockClear();
  meshGrid.render(ctx, 320, 100, { ...baseFrame, preview: true });
  const previewCalls = lineToMock.mock.calls.length;
  expect(previewCalls).toBeLessThan(fullCalls / 3);
});

describe("VisualizerCanvas", () => {
  if (!customElements.get("sonos-visualizer-canvas")) {
    customElements.define("sonos-visualizer-canvas", VisualizerCanvas);
  }

  let nextRafId = 1;
  let rafQueue: Map<number, FrameRequestCallback>;
  let resizeCallback: ResizeObserverCallback | null = null;
  let reducedMotion = false;
  let mockCtx: ReturnType<typeof createMockCtx>;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;
  const origResizeObserver = globalThis.ResizeObserver;
  const origMatchMedia = window.matchMedia;
  const origDpr = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");

  function createMockCtx() {
    return {
      strokeStyle: "",
      lineWidth: 0,
      fillStyle: "",
      shadowColor: "",
      shadowBlur: 0,
      globalAlpha: 1,
      font: "",
      textAlign: "",
      setTransform: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      fillText: vi.fn(),
      roundRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    };
  }

  function flushFrame(now: number) {
    const entries = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of entries) cb(now);
  }

  function triggerResize(width: number, height: number) {
    resizeCallback?.(
      [{ contentRect: { width, height } } as ResizeObserverEntry],
      {} as ResizeObserver,
    );
  }

  function mockIntersections() {
    class Observer {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(private callback: IntersectionObserverCallback) {
        observers.push(this);
      }
      notify(...states: boolean[]) {
        this.callback(
          states.map(
            (isIntersecting) => ({ isIntersecting }) as IntersectionObserverEntry,
          ),
          this as unknown as IntersectionObserver,
        );
      }
    }
    const observers: Observer[] = [];
    vi.stubGlobal("IntersectionObserver", Observer);
    return observers;
  }

  async function mountCanvas(
    props: Partial<VisualizerCanvas> = {},
  ): Promise<VisualizerCanvas> {
    const el = document.createElement(
      "sonos-visualizer-canvas",
    ) as VisualizerCanvas;
    Object.assign(el, props);
    document.body.appendChild(el);
    await el.updateComplete;
    await Promise.resolve();
    return el;
  }

  beforeEach(() => {
    // Exercise the fallback without viewport observation unless mocked below.
    vi.stubGlobal("IntersectionObserver", undefined);
    nextRafId = 1;
    rafQueue = new Map();
    resizeCallback = null;
    reducedMotion = false;
    mockCtx = createMockCtx();

    const rafMock = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    const cancelRafMock = vi.fn((id: number) => {
      rafQueue.delete(id);
    });
    globalThis.requestAnimationFrame = rafMock;
    window.requestAnimationFrame = rafMock;
    globalThis.cancelAnimationFrame = cancelRafMock;
    window.cancelAnimationFrame = cancelRafMock;

    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;

    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      value: 1,
    });

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    document.body.innerHTML = "";
    globalThis.requestAnimationFrame = origRaf;
    window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
    window.cancelAnimationFrame = origCancelRaf;
    globalThis.ResizeObserver = origResizeObserver;
    vi.unstubAllGlobals();
    window.matchMedia = origMatchMedia;
    if (origDpr) {
      Object.defineProperty(window, "devicePixelRatio", origDpr);
    }
    vi.restoreAllMocks();
  });

  it("caps DPR at 2 for normal mode and 1.5 for preview mode, and skips unchanged resizes", async () => {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      value: 3,
    });

    const el = await mountCanvas({ playing: true, preview: false });
    const canvas = el.renderRoot.querySelector("canvas")!;

    let widthSets = 0;
    let heightSets = 0;
    let rawW = canvas.width;
    let rawH = canvas.height;
    Object.defineProperty(canvas, "width", {
      configurable: true,
      get: () => rawW,
      set: (v: number) => {
        widthSets++;
        rawW = v;
      },
    });
    Object.defineProperty(canvas, "height", {
      configurable: true,
      get: () => rawH,
      set: (v: number) => {
        heightSets++;
        rawH = v;
      },
    });

    triggerResize(200, 100);
    expect(rawW).toBe(400);
    expect(rawH).toBe(200);
    expect(mockCtx.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
    expect(widthSets).toBe(1);
    expect(heightSets).toBe(1);

    // Repeating the same dimensions does not reassign canvas.width / canvas.height
    triggerResize(200, 100);
    expect(widthSets).toBe(1);
    expect(heightSets).toBe(1);

    // Switching to preview caps DPR at 1.5
    el.preview = true;
    await el.updateComplete;
    expect(rawW).toBe(300);
    expect(rawH).toBe(150);
    expect(mockCtx.setTransform).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);
  });

  it("throttles preview (<45ms), stops loop on reduced-motion, and runs normal 60Hz frames", async () => {
    const el = await mountCanvas({ playing: true, preview: false });
    triggerResize(300, 150);

    flushFrame(100);
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
    // 14.5ms later in normal mode still draws
    flushFrame(114.5);
    expect(mockCtx.save).toHaveBeenCalledTimes(2);

    // Preview mode throttles frames < 45ms
    el.preview = true;
    await el.updateComplete;
    mockCtx.save.mockClear();
    flushFrame(200);
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
    flushFrame(230); // 30ms < 45ms -> throttled, still reschedules rAF
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
    expect(rafQueue.size).toBe(1);
    flushFrame(250); // 50ms >= 45ms -> draws
    expect(mockCtx.save).toHaveBeenCalledTimes(2);

    // Reduced-motion renders a single static frame and stops scheduling rAF
    document.body.innerHTML = "";
    reducedMotion = true;
    mockCtx.save.mockClear();
    const rmEl = await mountCanvas({ playing: true, preview: false });
    triggerResize(300, 150);
    flushFrame(1000);
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
    expect(rafQueue.size).toBe(0);

    // Redraws one frame on seed change, then stops again
    rmEl.seed = "next-track";
    await rmEl.updateComplete;
    expect(rafQueue.size).toBe(1);
    flushFrame(1100);
    expect(mockCtx.save).toHaveBeenCalledTimes(2);
    expect(rafQueue.size).toBe(0);
  });

  it("pauses offscreen through resizes and updates, then resumes once with a fresh clock", async () => {
    const observers = mockIntersections();
    const next = vi.spyOn(AudioSynth.prototype, "next");
    const el = await mountCanvas({ playing: true, background: true });
    const [observer] = observers;
    expect(observer.observe).toHaveBeenCalledWith(el);
    triggerResize(300, 150);
    observer.notify(false);
    expect(rafQueue.size).toBe(0);
    observer.notify(true);
    flushFrame(100);
    expect(rafQueue.size).toBe(1);

    observer.notify(true, false);
    expect(rafQueue.size).toBe(0);
    triggerResize(400, 200);
    el.seed = "new-track";
    el.position = 38;
    await el.updateComplete;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(rafQueue.size).toBe(0);
    observer.notify(true);
    const pendingFrame = [...rafQueue.keys()];
    observer.notify(true);
    expect([...rafQueue.keys()]).toEqual(pendingFrame);
    expect(rafQueue.size).toBe(1);
    flushFrame(60000);
    expect(next).toHaveBeenCalledTimes(2);
    expect(next.mock.calls[1][0]).toBeCloseTo(1 / 60);
    expect(next.mock.calls[1][4]?.position).toBe(38);
    expect(rafQueue.size).toBe(1);
    el.remove();
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(rafQueue.size).toBe(0);
    document.body.append(el);
    await el.updateComplete;
    observer.notify(false);
    observer.notify(true);
    expect(rafQueue.size).toBe(0);
    observers[1].notify(true);
    expect(rafQueue.size).toBe(1);
  });

  it("disconnects the previous intersection observer when observation restarts", async () => {
    const observers = mockIntersections();
    const el = await mountCanvas({ playing: true });
    triggerResize(300, 150);
    el.connectedCallback();
    await el.updateComplete;
    expect(observers[0].disconnect).toHaveBeenCalledOnce();
    observers[0].notify(true);
    expect(rafQueue.size).toBe(0);
    observers[1].notify(true);
    expect(rafQueue.size).toBe(1);
  });

  it("waits for both the tab and viewport to be visible and respects popup suspension", async () => {
    const observers = mockIntersections();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const el = await mountCanvas({ playing: true });
    triggerResize(300, 150);
    const [observer] = observers;
    observer.notify(true);
    expect(rafQueue.size).toBe(0);
    observer.notify(false);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(rafQueue.size).toBe(0);
    el.suspended = true;
    await el.updateComplete;
    observer.notify(true);
    expect(rafQueue.size).toBe(0);
    el.suspended = false;
    await el.updateComplete;
    expect(rafQueue.size).toBe(1);
  });

  it("settles after returning muted and restarts on unmute", async () => {
    const observers = mockIntersections();
    const el = await mountCanvas({ playing: true });
    triggerResize(300, 150);
    const [observer] = observers;
    observer.notify(true);
    flushFrame(100);
    observer.notify(false);
    el.muted = true;
    await el.updateComplete;
    expect(rafQueue.size).toBe(0);
    observer.notify(true);
    expect(rafQueue.size).toBe(1);
    for (let i = 0; i < 200 && rafQueue.size; i++) flushFrame(2000 + i * 17);
    expect(rafQueue.size).toBe(0);
    el.muted = false;
    await el.updateComplete;
    expect(rafQueue.size).toBe(1);
  });

  it("draws one reduced-motion frame with the latest beat offset when visible", async () => {
    const observers = mockIntersections();
    const next = vi.spyOn(AudioSynth.prototype, "next");
    reducedMotion = true;
    const el = await mountCanvas({
      playing: true,
      seed: "reduced-motion-seed",
      position: 10.15,
      beatOffset: 0.15,
    });
    triggerResize(320, 180);
    expect(rafQueue.size).toBe(0);
    const [observer] = observers;
    observer.notify(true);
    expect(rafQueue.size).toBe(1);
    flushFrame(16);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][4]?.beatOffset).toBe(0.15);
    expect(rafQueue.size).toBe(0);

    observer.notify(false);
    el.beatOffset = -0.1;
    await el.updateComplete;
    expect(rafQueue.size).toBe(0);
    observer.notify(true);
    flushFrame(2000);
    expect(next).toHaveBeenCalledTimes(2);
    expect(next.mock.calls[1][4]?.beatOffset).toBe(-0.1);
    expect(rafQueue.size).toBe(0);
  });

  it("draws only one reduced-motion frame when a preview returns to view", async () => {
    const observers = mockIntersections();
    reducedMotion = true;
    const el = await mountCanvas({ playing: true, preview: true });
    triggerResize(160, 90);
    const [observer] = observers;
    observer.notify(true);
    flushFrame(100);
    observer.notify(true);
    expect(rafQueue.size).toBe(0);
    observer.notify(false);
    el.theme = "dark-technical";
    await el.updateComplete;
    expect(rafQueue.size).toBe(0);
    observer.notify(true);
    flushFrame(2000);
    expect(mockCtx.save).toHaveBeenCalledTimes(2);
    expect(rafQueue.size).toBe(0);
  });

  it("stops rAF when suspended and resumes when unsuspended", async () => {
    const el = await mountCanvas({ playing: true });
    triggerResize(300, 150);
    expect(rafQueue.size).toBe(1);

    el.suspended = true;
    await el.updateComplete;
    expect(rafQueue.size).toBe(0);

    el.suspended = false;
    await el.updateComplete;
    expect(rafQueue.size).toBe(1);
    flushFrame(100);
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
  });

  it("stops rAF once settled in non-preview mode, but keeps running in preview mode", async () => {
    const el = await mountCanvas({ playing: false, preview: false });
    triggerResize(300, 150);

    let t = 100;
    for (let i = 0; i < 200 && rafQueue.size > 0; i++) {
      flushFrame(t);
      t += 16.67;
    }
    expect(rafQueue.size).toBe(0);

    // Resuming playback restarts the animation loop
    el.playing = true;
    await el.updateComplete;
    expect(rafQueue.size).toBe(1);

    // Preview mode never stops on idle settle
    document.body.innerHTML = "";
    await mountCanvas({ playing: false, preview: true });
    triggerResize(160, 90);
    t = 100;
    for (let i = 0; i < 60; i++) {
      flushFrame(t);
      t += 50;
    }
    expect(rafQueue.size).toBe(1);
  });

  it("uses clearRect, 1.5x DPR cap, and 30ms throttle in background mode without axis labels", async () => {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      value: 3,
    });
    const el = await mountCanvas({ playing: true, background: true });
    triggerResize(400, 200);
    expect(mockCtx.setTransform).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);

    flushFrame(100);
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);
    expect(mockCtx.fillText).not.toHaveBeenCalled();

    flushFrame(115); // 15ms < 30ms -> throttled
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);

    flushFrame(135); // 35ms >= 30ms -> draws
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(2);
    el.remove();
  });
});

describe("Dark Technical metallic visualizers", () => {
  const metallicPalette = resolveVisualizerPalette(pink, "dark-technical");

  it.each(presets)(
    "renders distinct visible pixels in metallic background and preview modes for $id",
    ({ create }) => {
      for (const opts of [
        { background: true, preview: false },
        { background: false, preview: true },
      ]) {
        const synth = new AudioSynth("metallic-track");
        const frame = synth.next(0.05, true, 0.9, metallicPalette, opts);
        const albumFrame = { ...frame, palette: pink };

        const metallicCanvas = createCanvas(640, 360);
        const mCtx = metallicCanvas.getContext("2d");
        mCtx.scale(2, 2);
        const metallicPlugin = create();
        mCtx.save();
        metallicPlugin.render(
          mCtx as unknown as CanvasRenderingContext2D,
          320,
          180,
          frame,
        );
        mCtx.restore();
        const mData = mCtx.getImageData(0, 0, 640, 360).data;
        expect(mData.some((v) => v > 0)).toBe(true);

        const albumCanvas = createCanvas(640, 360);
        const aCtx = albumCanvas.getContext("2d");
        aCtx.scale(2, 2);
        const albumPlugin = create();
        aCtx.save();
        albumPlugin.render(
          aCtx as unknown as CanvasRenderingContext2D,
          320,
          180,
          albumFrame,
        );
        aCtx.restore();
        const aData = aCtx.getImageData(0, 0, 640, 360).data;
        expect(mData).not.toEqual(aData);
      }
    },
  );

  it.each(presets)(
    "keeps shadowBlur at 0 in metallic preview and background modes for $id",
    ({ create }) => {
      for (const opts of [
        { preview: true, background: false },
        { preview: false, background: true },
      ]) {
        const shadowValues: number[] = [];
        let shadowBlurVal = 0;
        const ctx = {
          strokeStyle: "",
          lineWidth: 1,
          lineCap: "butt",
          lineJoin: "miter",
          fillStyle: "",
          shadowColor: "",
          globalAlpha: 1,
          font: "",
          textAlign: "",
          globalCompositeOperation: "source-over",
          get shadowBlur() {
            return shadowBlurVal;
          },
          set shadowBlur(v: number) {
            shadowBlurVal = v;
            shadowValues.push(v);
          },
          translate: vi.fn(),
          beginPath: vi.fn(),
          closePath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          stroke: vi.fn(),
          fill: vi.fn(),
          fillRect: vi.fn(),
          fillText: vi.fn(),
          arc: vi.fn(),
          ellipse: vi.fn(),
          roundRect: vi.fn(),
          bezierCurveTo: vi.fn(),
          createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
        } as unknown as CanvasRenderingContext2D;

        const plugin = create();
        plugin.render(ctx, 320, 180, {
          time: 1.5,
          dt: 0.016,
          isPlaying: true,
          energy: 0.8,
          beat: 0.9,
          bands: new Float32Array(64).fill(0.92),
          palette: metallicPalette,
          ...opts,
        });
        expect(shadowValues.every((v) => v === 0)).toBe(true);
      }
    },
  );

  it("applies the shared four-stop chrome gradient with specular highlight at 0.62", () => {
    const stops: Array<[number, string]> = [];
    const grad = {
      addColorStop: vi.fn((offset: number, color: string) => {
        stops.push([offset, color]);
      }),
    } as unknown as CanvasGradient;

    addChromeStops(grad);
    expect(stops).toEqual([
      [0, "#f2f6f7"],
      [0.45, "#93a5ad"],
      [0.62, "#e6edef"],
      [1, "#46535a"],
    ]);

    stops.length = 0;
    addChromeStops(grad, metallicPalette);
    expect(stops.map(([o]) => o)).toEqual([0, 0.45, 0.62, 1]);
    for (const [, color] of stops) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("renders mirroredBars metallic caps outside bar ends, center hairline, and rounded preview chrome bars", () => {
    const stops: Array<[number, string]> = [];
    const fillRects: Array<{ fillStyle: unknown; x: number; y: number; w: number; h: number }> = [];
    const roundRects: Array<[number, number, number, number]> = [];
    const grad = {
      addColorStop: vi.fn((o: number, c: string) => stops.push([o, c])),
    };
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      fillStyle: "" as unknown,
      shadowColor: "",
      shadowBlur: 0,
      globalAlpha: 1,
      font: "",
      textAlign: "",
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
      createLinearGradient: vi.fn(() => grad),
      fillRect: vi.fn(function (
        this: { fillStyle: unknown },
        x: number,
        y: number,
        w: number,
        h: number,
      ) {
        fillRects.push({ fillStyle: this.fillStyle, x, y, w, h });
      }),
      roundRect: vi.fn((x: number, y: number, w: number, h: number) => {
        roundRects.push([x, y, w, h]);
      }),
    } as unknown as CanvasRenderingContext2D;

    const bands = new Float32Array(64).fill(0.5);
    mirroredBars.render(ctx, 320, 200, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.5,
      beat: 0,
      bands,
      palette: metallicPalette,
      background: true,
    });

    expect(stops.map(([o]) => o)).toEqual([0, 0.45, 0.62, 1]);
    const hairline = fillRects.find(
      (r) => r.fillStyle === "rgba(232, 237, 239, 0.35)" && r.h === 1,
    );
    expect(hairline).toBeDefined();
    expect(hairline!.w).toBe(320);

    const caps = fillRects.filter((r) => r.fillStyle === "#f8fbff" && r.h === 2);
    expect(caps).toHaveLength(128); // top + bottom 2px caps for all 64 bars
    const base = 200 * 0.48;
    const barH = 0.5 * (200 * 0.36);
    expect(caps[0]!.y + caps[0]!.h).toBeLessThan(base - barH);
    expect(caps[1]!.y).toBeGreaterThan(base + barH);

    // Preview mode retains rounded bars with chrome gradient
    stops.length = 0;
    roundRects.length = 0;
    mirroredBars.render(ctx, 160, 90, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.5,
      beat: 0,
      bands,
      palette: metallicPalette,
      preview: true,
      background: false,
    });
    expect(roundRects).toHaveLength(64);
    expect(stops.map(([o]) => o)).toEqual([0, 0.45, 0.62, 1]);
  });

  it("renders meshGrid metallic steel-blue middle-row dots only when band > 0.55", () => {
    const arcs: Array<{ fillStyle: unknown; r: number }> = [];
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      fillStyle: "" as unknown,
      shadowBlur: 0,
      globalAlpha: 1,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(function (this: { fillStyle: unknown }, _x: number, _y: number, r: number) {
        arcs.push({ fillStyle: this.fillStyle, r });
      }),
    } as unknown as CanvasRenderingContext2D;

    meshGrid.render(ctx, 320, 180, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.2,
      beat: 0,
      bands: new Float32Array(64).fill(0.4),
      palette: metallicPalette,
    });
    expect(arcs).toHaveLength(0);

    meshGrid.render(ctx, 320, 180, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.8,
      beat: 0,
      bands: new Float32Array(64).fill(0.8),
      palette: metallicPalette,
    });
    const coreDots = arcs.filter((a) => a.fillStyle === "#7fa6c9" && a.r === 2.4);
    expect(coreDots.length).toBeGreaterThan(0);
  });

  it("renders equalizerRings metallic with 3 rings, steel-blue middle ring, and center circle + 3px dot", () => {
    const strokeColors: string[] = [];
    const arcs: number[] = [];
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      lineCap: "butt",
      fillStyle: "",
      shadowBlur: 0,
      globalAlpha: 1,
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(function (this: { strokeStyle: string }) {
        strokeColors.push(this.strokeStyle);
      }),
      fill: vi.fn(),
      arc: vi.fn((_x: number, _y: number, r: number) => arcs.push(r)),
    } as unknown as CanvasRenderingContext2D;

    equalizerRings.render(ctx, 300, 200, {
      time: 2,
      dt: 0.016,
      isPlaying: true,
      energy: 0.6,
      beat: 0,
      bands: new Float32Array(64).fill(0.6),
      palette: metallicPalette,
    });

    // 3 * 64 ticks + 1 center circle
    expect(strokeColors).toHaveLength(193);
    expect(strokeColors.filter((c) => c === "#7fa6c9")).toHaveLength(64);
    const R = 0.4 * Math.min(300, 200);
    expect(arcs).toContain(0.3 * R);
    expect(arcs).toContain(3);
  });

  it("keeps metallic particleDance and classicSpectrum per-canvas, resettable, and settleable", () => {
    const hotFrame = {
      time: 1,
      dt: 0.05,
      isPlaying: true,
      energy: 0.95,
      beat: 0.9,
      bands: new Float32Array(64).fill(0.95),
      palette: metallicPalette,
      background: true,
    };
    const quietFrame = {
      ...hotFrame,
      time: 2,
      dt: 0.05,
      isPlaying: false,
      energy: 0.08,
      beat: 0,
      bands: new Float32Array(64).fill(0.08),
    };

    const renderToData = (
      plugin: ReturnType<typeof particleDance> | ReturnType<typeof classicSpectrum>,
      frame = quietFrame,
    ) => {
      const c = createCanvas(160, 90);
      const ctx = c.getContext("2d");
      plugin.render(ctx as unknown as CanvasRenderingContext2D, 160, 90, frame);
      return ctx.getImageData(0, 0, 160, 90).data;
    };

    const tmpCtx = createCanvas(160, 90).getContext(
      "2d",
    ) as unknown as CanvasRenderingContext2D;

    // particleDance: independent instances, reset reseeds identically, and settles
    const pd1 = particleDance();
    const pd2 = particleDance();
    for (let i = 0; i < 8; i++) pd1.render(tmpCtx, 160, 90, hotFrame);
    pd1.render(tmpCtx, 160, 90, quietFrame);
    expect(pd1.isSettled?.()).toBe(false);
    for (let i = 0; i < 40; i++) pd1.render(tmpCtx, 160, 90, quietFrame);
    expect(pd1.isSettled?.()).toBe(true);

    pd1.reset?.();
    expect(renderToData(pd1)).toEqual(renderToData(pd2));

    // classicSpectrum: metallic peak decay settles and reset matches fresh instance
    const cs1 = classicSpectrum();
    const cs2 = classicSpectrum();
    for (let i = 0; i < 8; i++) cs1.render(tmpCtx, 160, 90, hotFrame);
    cs1.render(tmpCtx, 160, 90, quietFrame);
    expect(cs1.isSettled?.()).toBe(false);
    for (let i = 0; i < 80; i++) cs1.render(tmpCtx, 160, 90, quietFrame);
    expect(cs1.isSettled?.()).toBe(true);

    cs1.reset?.();
    expect(renderToData(cs1)).toEqual(renderToData(cs2));
  });

  it("draws metallic particleDance spokes when v > 0.86 and omits them when calm", () => {
    const strokeCalls = vi.fn();
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      fillStyle: "",
      shadowBlur: 0,
      globalAlpha: 1,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: strokeCalls,
      fill: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    const pdCalm = particleDance();
    pdCalm.render(ctx, 320, 180, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.4,
      beat: 0,
      bands: new Float32Array(64).fill(0.4),
      palette: metallicPalette,
    });
    // Only the faint orbit ellipse is stroked
    expect(strokeCalls).toHaveBeenCalledTimes(1);

    strokeCalls.mockClear();
    const pdHot = particleDance();
    pdHot.render(ctx, 320, 180, {
      time: 1,
      dt: 0.016,
      isPlaying: true,
      energy: 0.95,
      beat: 0.8,
      bands: new Float32Array(64).fill(0.95),
      palette: metallicPalette,
    });
    // Faint orbit ellipse + spokes batch
    expect(strokeCalls).toHaveBeenCalledTimes(2);
  });

  it.each(presets)(
    "preserves pixel-identical album output after album -> metallic -> album theme switches for $id",
    ({ create }) => {
      for (const background of [true, false]) {
        const synth = new AudioSynth("switch-regression");
        const switched = create();
        const albumOnly = create();
        const cSwitched = createCanvas(320, 180);
        const ctxSwitched = cSwitched.getContext("2d");
        const cAlbum = createCanvas(320, 180);
        const ctxAlbum = cAlbum.getContext("2d");

        const renderStep = (
          ctx: ReturnType<typeof cSwitched.getContext>,
          plugin: ReturnType<typeof create>,
          frame: ReturnType<AudioSynth["next"]>,
        ) => {
          ctx.clearRect(0, 0, 320, 180);
          ctx.save();
          plugin.render(
            ctx as unknown as CanvasRenderingContext2D,
            320,
            180,
            frame,
          );
          ctx.restore();
        };

        for (let step = 0; step < 24; step++) {
          const playing = step < 18;
          const base = synth.next(1 / 30, playing, 0.85, pink, { background });
          // Clone bands so both plugins receive identical input
          const albumFrame = {
            ...base,
            bands: new Float32Array(base.bands),
            palette: pink,
          };
          const inMetallic = step >= 6 && step < 16;
          const switchedFrame = inMetallic
            ? { ...albumFrame, palette: metallicPalette }
            : albumFrame;

          renderStep(ctxSwitched, switched, switchedFrame);
          renderStep(ctxAlbum, albumOnly, albumFrame);

          if (step >= 16) {
            expect(ctxSwitched.getImageData(0, 0, 320, 180).data).toEqual(
              ctxAlbum.getImageData(0, 0, 320, 180).data,
            );
            expect(switched.isSettled?.() ?? true).toBe(
              albumOnly.isSettled?.() ?? true,
            );
          }
        }
      }
    },
  );

  it("settles muted metallic particleDance in the exact same frame count as album mode", () => {
    const synthAlbum = new AudioSynth("mute-settle");
    const synthMetallic = new AudioSynth("mute-settle");
    const pdAlbum = particleDance();
    const pdMetallic = particleDance();
    const ctx = createCanvas(160, 90).getContext(
      "2d",
    ) as unknown as CanvasRenderingContext2D;

    // Warm up with active playback
    for (let i = 0; i < 45; i++) {
      pdAlbum.render(
        ctx,
        160,
        90,
        synthAlbum.next(1 / 60, true, 0.8, pink, { background: true }),
      );
      pdMetallic.render(
        ctx,
        160,
        90,
        synthMetallic.next(1 / 60, true, 0.8, metallicPalette, {
          background: true,
        }),
      );
    }

    let albumSettleFrame = -1;
    let metallicSettleFrame = -1;
    let synthSettleFrame = -1;
    for (let i = 0; i < 180; i++) {
      pdAlbum.render(
        ctx,
        160,
        90,
        synthAlbum.next(1 / 60, true, 0.8, pink, {
          muted: true,
          background: true,
        }),
      );
      pdMetallic.render(
        ctx,
        160,
        90,
        synthMetallic.next(1 / 60, true, 0.8, metallicPalette, {
          muted: true,
          background: true,
        }),
      );

      const synthReady = synthMetallic.isSettled(true, true, 0.8);
      if (synthReady && synthSettleFrame === -1) synthSettleFrame = i;
      if (
        synthAlbum.isSettled(true, true, 0.8) &&
        pdAlbum.isSettled?.() &&
        albumSettleFrame === -1
      ) {
        albumSettleFrame = i;
      }
      if (synthReady && pdMetallic.isSettled?.() && metallicSettleFrame === -1) {
        metallicSettleFrame = i;
      }
    }

    expect(synthSettleFrame).toBeGreaterThan(0);
    expect(albumSettleFrame).toBe(synthSettleFrame);
    expect(metallicSettleFrame).toBe(albumSettleFrame);
  });

  it("renders wavyForm metallic ribbons, reflection fill gradient, and layered foreground chrome strokes", () => {
    const strokes: Array<{
      strokeStyle: string;
      globalAlpha: number;
      lineWidth: number;
    }> = [];
    const gradientStops: Array<[number, string]> = [];
    const gradient = {
      addColorStop: vi.fn((offset: number, color: string) => {
        gradientStops.push([offset, color]);
      }),
    };
    const fillCalls: unknown[] = [];
    const createLinearGradient = vi.fn(() => gradient);
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      lineCap: "butt",
      lineJoin: "miter",
      fillStyle: "" as unknown,
      shadowColor: "",
      shadowBlur: 0,
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      createLinearGradient,
      stroke: vi.fn(function (this: {
        strokeStyle: string;
        globalAlpha: number;
        lineWidth: number;
      }) {
        strokes.push({
          strokeStyle: this.strokeStyle,
          globalAlpha: this.globalAlpha,
          lineWidth: this.lineWidth,
        });
      }),
      fill: vi.fn(function (this: { fillStyle: unknown }) {
        fillCalls.push(this.fillStyle);
      }),
    } as unknown as CanvasRenderingContext2D;

    const frame = {
      time: 1.25,
      dt: 0.016,
      isPlaying: true,
      energy: 0.7,
      beat: 0.5,
      bands: new Float32Array(64).fill(0.65),
      palette: metallicPalette,
      background: true,
    };

    wavyForm.render(ctx, 320, 200, frame);

    // 4 back silver ribbons + 3 layered foreground chrome glow strokes
    expect(strokes).toHaveLength(7);
    const backStrokes = strokes.slice(0, 4);
    expect(backStrokes.every((s) => s.strokeStyle === "#d8e2e8")).toBe(true);
    expect(backStrokes[0]!.globalAlpha).toBeCloseTo(0.14, 5);
    expect(backStrokes[3]!.globalAlpha).toBeCloseTo(0.66, 5);
    for (let i = 1; i < backStrokes.length; i++) {
      expect(backStrokes[i]!.globalAlpha).toBeGreaterThan(
        backStrokes[i - 1]!.globalAlpha,
      );
    }

    // Filled silver reflection below front ribbon fading 0.16 -> 0
    expect(createLinearGradient).toHaveBeenCalledTimes(1);
    expect(createLinearGradient).toHaveBeenCalledWith(0, 100, 0, 200);
    expect(gradientStops).toEqual([
      [0, "rgba(220, 229, 234, 0.16)"],
      [1, "rgba(220, 229, 234, 0)"],
    ]);
    expect(fillCalls).toEqual([gradient]);

    // Foreground bright chrome ribbon: 3 layered alpha strokes, shadowBlur stays 0
    const frontStrokes = strokes.slice(4);
    expect(frontStrokes.every((s) => s.strokeStyle === "#f8fbff")).toBe(true);
    expect(frontStrokes.map((s) => s.lineWidth)).toEqual([8, 4.2, 2]);
    expect(frontStrokes.map((s) => s.globalAlpha)).toEqual([0.14, 0.3, 0.96]);
    expect(ctx.shadowBlur).toBe(0);
    expect(ctx.globalCompositeOperation).toBe("source-over");

    // Second render at same height reuses cached reflection gradient
    wavyForm.render(ctx, 320, 200, { ...frame, time: 1.5 });
    expect(createLinearGradient).toHaveBeenCalledTimes(1);

    // Album mode preserves composite behavior and skips metallic reflection fill
    fillCalls.length = 0;
    wavyForm.render(ctx, 320, 200, { ...frame, palette: pink });
    expect(ctx.globalCompositeOperation).toBe("screen");
    expect(fillCalls).toHaveLength(0);
  });

  it("wraps metallic particleDance angles cleanly over extended kiosk playback", () => {
    const noop = () => {};
    let record = false;
    const arcs: Array<[number, number, number]> = [];
    const ctx = {
      strokeStyle: "",
      lineWidth: 0,
      fillStyle: "",
      shadowBlur: 0,
      globalAlpha: 1,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      stroke: noop,
      fill: noop,
      ellipse: noop,
      arc(x: number, y: number, r: number) {
        if (record) arcs.push([x, y, r]);
      },
    } as unknown as CanvasRenderingContext2D;

    const pd = particleDance();
    const bands = new Float32Array(64).fill(0.8);
    // Simulate 5,000 frames at dt = 0.05 (250s -> dozens of full orbital wraps)
    for (let step = 0; step < 5000; step++) {
      record = step === 4999;
      pd.render(ctx, 400, 300, {
        time: step * 0.05,
        dt: 0.05,
        isPlaying: true,
        energy: 0.8,
        beat: 0,
        bands,
        palette: metallicPalette,
        background: true,
      });
    }

    // 190 particles (152 silver + 38 steel-blue halos + 38 steel-blue cores)
    expect(arcs).toHaveLength(152 + 38 * 2);
    for (const [x, y, r] of arcs) {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(Number.isFinite(r)).toBe(true);
      expect(x).toBeGreaterThan(-100);
      expect(x).toBeLessThan(500);
      expect(y).toBeGreaterThan(-100);
      expect(y).toBeLessThan(400);
    }
  });
});

describe("beat phase offset math and AudioSynth integration", () => {
  const bpm120Features = {
    tempo: 120,
    energy: 0.85,
    danceability: 0.8,
    loudness: -6,
    acousticness: 0.1,
    speechiness: 0.04,
  };

  it("normalizes and nudges beat offsets within [-period/2, +period/2)", () => {
    // At 120 BPM, period = 0.5s, half-period = 0.25s
    expect(normalizeBeatOffset(0, 120)).toBe(0);
    expect(normalizeBeatOffset(0.12, 120)).toBeCloseTo(0.12, 6);
    expect(normalizeBeatOffset(-0.12, 120)).toBeCloseTo(-0.12, 6);
    expect(normalizeBeatOffset(0.3, 120)).toBeCloseTo(-0.2, 6);
    expect(normalizeBeatOffset(10.12, 120)).toBeCloseTo(0.12, 6);
    expect(normalizeBeatOffset(-0.3, 120)).toBeCloseTo(0.2, 6);
    expect(normalizeBeatOffset(Number.NaN, 120)).toBe(0);
    expect(normalizeBeatOffset(0.1, 0)).toBe(0);

    expect(nudgeBeatOffset(0.23, 0.05, 120)).toBeCloseTo(-0.22, 3);
    expect(nudgeBeatOffset(-0.23, -0.05, 120)).toBeCloseTo(0.22, 3);
    expect(formatBeatOffsetMs(0)).toBe("0 ms");
    expect(formatBeatOffsetMs(0.125)).toBe("+125 ms");
    expect(formatBeatOffsetMs(-0.04)).toBe("-40 ms");
    expect(resolveTrackBpm("seed", bpm120Features)).toBe(120);
    expect(resolveTrackBpm("seed", null)).toBeGreaterThanOrEqual(92);
  });

  it("handles non-integral beat periods and keeps slider zero-reachable without positive half-period wrap", () => {
    const bpms = [55, 97.7, 113.3, 120, 128, 137.5, 200];
    for (const bpm of bpms) {
      const bounds = beatSliderBoundsMs(bpm, BEAT_SLIDER_STEP_MS);
      expect(bounds.min).toBe(-bounds.max);
      // 0 ms must always lie on an exact step from min
      expect((0 - bounds.min) % bounds.step).toBe(0);
      // Dragging to +max must stay strictly positive (never wrap to negative)
      const normalizedMax = normalizeBeatOffset(bounds.max / 1000, bpm);
      expect(normalizedMax).toBeCloseTo(bounds.max / 1000, 6);
      expect(normalizedMax).toBeGreaterThan(0);
      // Dragging to -max must stay strictly negative
      const normalizedMin = normalizeBeatOffset(bounds.min / 1000, bpm);
      expect(normalizedMin).toBeCloseTo(bounds.min / 1000, 6);
      expect(normalizedMin).toBeLessThan(0);
    }

    // Non-integral period math (113.3 BPM => period = 0.5295675s)
    const period113 = 60 / 113.3;
    const targetOffset = 0.085;
    const taps = [
      10 * period113 + targetOffset,
      11 * period113 + targetOffset + 0.002,
      12 * period113 + targetOffset - 0.002,
    ];
    expect(computeBeatOffsetFromTaps(taps, 113.3)).toBeCloseTo(targetOffset, 3);
    // Nudging across the non-integral half-period wraps cleanly within [-period/2, +period/2)
    const wrapped = nudgeBeatOffset(0.25, 0.05, 113.3);
    expect(wrapped).toBeLessThan(0);
    expect(wrapped).toBeCloseTo(0.3 - period113, 3);
  });

  it("computes beat offset from single, multi-tap, and boundary-straddling taps via circular mean", () => {
    // Single tap at 10.12s (120 BPM => period 0.5s) => +0.12s
    expect(computeBeatOffsetFromTaps([10.12], 120)).toBeCloseTo(0.12, 3);

    // Multiple taps with small human jitter around +0.11s
    expect(
      computeBeatOffsetFromTaps([10.1, 10.62, 11.11, 11.61], 120),
    ).toBeCloseTo(0.11, 2);

    // Taps straddling the 0 / period boundary (0.49s and 0.01s) must average to ~0, NOT 0.25
    expect(
      computeBeatOffsetFromTaps([10.49, 11.01, 11.49, 12.01], 120),
    ).toBeCloseTo(0, 3);

    // Taps straddling the ±period/2 boundary (0.24s and 0.76s) => ±0.25s
    const halfBoundary = computeBeatOffsetFromTaps([10.24, 10.76], 120)!;
    expect(Math.abs(halfBoundary)).toBeCloseTo(0.25, 2);

    // Empty / invalid inputs return null
    expect(computeBeatOffsetFromTaps([], 120)).toBeNull();
    expect(computeBeatOffsetFromTaps([Number.NaN, -1], 120)).toBeNull();
    expect(computeBeatOffsetFromTaps([1.0], 0)).toBeNull();
  });

  it("applies beatOffset in AudioSynth beat phase while keeping mute and settle behavior identical", () => {
    // At 120 BPM (period = 0.5s) with beatOffset = 0.15s:
    // peak beat (beat === 1) occurs at position = 0.15 + 0.5*k
    const shifted = new AudioSynth("offset-track");
    const onBeat = shifted.next(0, true, 0.8, pink, {
      features: bpm120Features,
      position: 10.15,
      beatOffset: 0.15,
    });
    expect(onBeat.beat).toBeCloseTo(1, 5);

    const offBeat = new AudioSynth("offset-track").next(0, true, 0.8, pink, {
      features: bpm120Features,
      position: 10.15,
      beatOffset: 0,
    });
    expect(offBeat.beat).toBeLessThan(0.25);

    // Negative offset: beatOffset = -0.1s => peak at position = 9.9s (10.0 - 0.1)
    const negPeak = new AudioSynth("offset-track").next(0, true, 0.8, pink, {
      features: bpm120Features,
      position: 9.9,
      beatOffset: -0.1,
    });
    expect(negPeak.beat).toBeCloseTo(1, 5);

    // Muted with non-zero beatOffset still yields beat === 0 and settles identically
    const mutedSynth = new AudioSynth("offset-track");
    let frame = mutedSynth.next(1 / 60, true, 0.8, pink, {
      features: bpm120Features,
      position: 10.15,
      beatOffset: 0.15,
    });
    for (let i = 0; i < 160; i++) {
      frame = mutedSynth.next(1 / 60, true, 0.8, pink, {
        features: bpm120Features,
        position: 10.15 + i / 60,
        beatOffset: 0.15,
        muted: true,
      });
    }
    expect(frame.beat).toBe(0);
    expect(mutedSynth.isSettled(true, true, 0.8, bpm120Features)).toBe(true);
  });
});
