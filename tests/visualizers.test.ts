import { createCanvas } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import { AudioSynth } from "../src/visualizers/audio-synth";
import { presets } from "../src/visualizers/registry";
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
it("extracts neutral monochrome tones instead of hot pink and clamps lightness", () => {
  expect(scorePalette(new Uint8ClampedArray([10, 250, 5, 0]))).toBe(neutral);
  const mono = scorePalette(
    new Uint8ClampedArray([255, 255, 255, 255, 10, 250, 5, 0]),
  );
  expect(mono.primary).toBe("hsl(220 14% 78%)");
  expect(scorePalette(new Uint8ClampedArray([0, 0, 255, 255])).primary).toBe(
    "hsl(240 88% 52%)",
  );
  expect(scorePalette(new Uint8ClampedArray([120, 130, 145, 255])).primary).toBe(
    "hsl(216 42% 54%)",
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
