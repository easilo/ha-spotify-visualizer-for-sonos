import type { VisualizerPalette } from "../visualizers/types";

export const pink: VisualizerPalette = {
  primary: "#ff2d87",
  secondary: "#ff66b2",
  glow: "rgba(255,45,135,.32)",
  surface: "#0d0d16",
};
export function scorePalette(pixels: Uint8ClampedArray): VisualizerPalette {
  let score = 0,
    palette = pink;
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
    if (weight <= score) continue;
    score = weight;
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
    const light = Math.max(52, Math.min(68, Math.round(l * 100)));
    palette = {
      primary: `hsl(${hue} 88% ${light}%)`,
      secondary: `hsl(${hue + 26} 98% 68%)`,
      glow: `hsl(${hue} 96% 56% / .32)`,
      surface: pink.surface,
    };
  }
  return palette;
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
