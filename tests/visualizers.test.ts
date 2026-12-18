// @vitest-environment happy-dom
import { createCanvas } from "@napi-rs/canvas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioSynth } from "../src/visualizers/audio-synth";
import { createPreset, presets } from "../src/visualizers/registry";
import { classicSpectrum } from "../src/visualizers/presets/classic-spectrum";
import { meshGrid } from "../src/visualizers/presets/mesh-grid";
import { mirroredBars } from "../src/visualizers/presets/mirrored-bars";
import { particleDance } from "../src/visualizers/presets/particle-dance";
import { wavyForm } from "../src/visualizers/presets/wavy-form";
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
