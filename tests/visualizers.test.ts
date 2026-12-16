import { createCanvas } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import { AudioSynth } from "../src/visualizers/audio-synth";
import { presets } from "../src/visualizers/registry";
import { pink, scorePalette } from "../src/state/color-extractor";
it("seeds 64 stable bands and decays to the idle floor", () => {
  const a = new AudioSynth("track");
  const b = new AudioSynth("track");
  const frame = a.next(0.4, true, 0.7, pink);
  expect(frame.dt).toBe(0.05);
  expect(frame.bands).toHaveLength(64);
  expect(frame.bands).toEqual(b.next(0.4, true, 0.7, pink).bands);
  expect(frame.bands).not.toEqual(
    new AudioSynth("other").next(0.4, true, 0.7, pink).bands,
  );
  for (let i = 0; i < 120; i++) a.next(1 / 60, false, 0.4, pink);
  expect(a.next(0.02, false, 0.4, pink).energy).toBeCloseTo(0.08, 2);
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
      synth.next(0.05, playing, 1, pink),
    );
    ctx.restore();
    expect(ctx.getImageData(0, 0, 640, 360).data.some((v) => v > 0)).toBe(true);
  }
});
it("skips transparent and gray pixels and clamps lightness", () => {
  expect(
    scorePalette(new Uint8ClampedArray([255, 255, 255, 255, 10, 250, 5, 0])),
  ).toBe(pink);
  expect(scorePalette(new Uint8ClampedArray([0, 0, 255, 255])).primary).toBe(
    "hsl(240 88% 52%)",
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
