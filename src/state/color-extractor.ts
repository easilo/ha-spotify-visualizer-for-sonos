import type { VisualizerPalette } from "../visualizers/types";

export const pink: VisualizerPalette = {
  primary: "#ff2d87",
  secondary: "#ff66b2",
  glow: "rgba(255,45,135,.32)",
  surface: "#0d0d16",
};
export function scorePalette(pixels: Uint8ClampedArray): VisualizerPalette {
  // Accumulate neighboring hues so one bright logo cannot overpower the cover.
  const bins = Array.from({ length: 24 }, () => ({
    weight: 0,
    hue: 0,
    light: 0,
  }));
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const r = pixels[i] / 255,
      g = pixels[i + 1] / 255,
      b = pixels[i + 2] / 255;
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      delta = max - min,
      l = (max + min) / 2;
    if (delta < 0.12) continue;
    const s = delta / (1 - Math.abs(2 * l - 1));
    const weight = s * (0.2126 * r + 0.7152 * g + 0.0722 * b);
    const hue = Math.round(
      (360 +
        60 *
          (max === r
            ? (g - b) / delta
            : max === g
              ? (b - r) / delta + 2
              : (r - g) / delta + 4)) %
        360,
    );
    const bin = bins[Math.round(hue / 15) % bins.length];
    bin.weight += weight;
    bin.hue += (hue > 352 ? hue - 360 : hue) * weight;
    bin.light += l * weight;
  }
  const best = bins.reduce((a, b) => (a.weight >= b.weight ? a : b));
  if (!best.weight) return pink;
  const hue = (Math.round(best.hue / best.weight) + 360) % 360;
  const light = Math.max(
    52,
    Math.min(68, Math.round((100 * best.light) / best.weight)),
  );
  return {
    primary: `hsl(${hue} 88% ${light}%)`,
    secondary: `hsl(${(hue + 26) % 360} 98% 68%)`,
    glow: `hsl(${hue} 96% 56% / .32)`,
    surface: pink.surface,
  };
}
export async function extractPalette(src: string) {
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 24;
    const ctx = canvas.getContext("2d");
    if (!ctx) return pink;
    ctx.drawImage(image, 0, 0, 24, 24);
    return scorePalette(ctx.getImageData(0, 0, 24, 24).data);
  } catch {
    return pink;
  }
}
