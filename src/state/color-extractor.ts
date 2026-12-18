import type { VisualizerPalette } from "../visualizers/types";

const DARK_TEXT = "#090810";
const LIGHT_TEXT = "#fbfafe";
const DARK_LUM = 0.0029;
const LIGHT_LUM = 0.961;

function linearize(channel: number): number {
  return channel <= 0.03928
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r + m, g + m, b + m];
}

export function contrastOnHsl(hue: number, saturation: number, light: number): string {
  const [r, g, b] = hslToRgb(((hue % 360) + 360) % 360, saturation, light);
  const lum = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  const darkRatio = (lum + 0.05) / (DARK_LUM + 0.05);
  const lightRatio = (LIGHT_LUM + 0.05) / (lum + 0.05);
  return darkRatio >= lightRatio ? DARK_TEXT : LIGHT_TEXT;
}

export const neutral: VisualizerPalette = {
  primary: "hsl(220 20% 72%)",
  onPrimary: contrastOnHsl(220, 20, 72),
  secondary: "hsl(220 26% 84%)",
  glow: "hsl(220 28% 66% / .32)",
  glowSecondary: "hsl(220 24% 58% / .18)",
  tint: "hsl(224 24% 10% / .82)",
  border: "hsl(220 28% 72% / .28)",
  surface: "#0d0d16",
};

// Kept as fallback export for CORS-tainted canvas compatibility.
export const pink: VisualizerPalette = {
  primary: "#ff2d87",
  onPrimary: DARK_TEXT,
  secondary: "#ff66b2",
  glow: "rgba(255,45,135,.32)",
  glowSecondary: "rgba(255,102,178,.18)",
  tint: "hsl(334 40% 10% / .82)",
  border: "hsl(334 72% 66% / .34)",
  surface: "#0d0d16",
};

function makePalette(
  hue: number,
  saturation: number,
  light: number,
): VisualizerPalette {
  const secondaryHue = (hue + 26) % 360;
  const secondarySat = Math.min(98, saturation + 10);
  const secondaryLight = Math.min(82, Math.max(68, light + 12));
  const tintSat = Math.min(48, Math.round(saturation * 0.55));
  const borderSat = Math.min(76, Math.round(saturation * 0.85));
  return {
    primary: `hsl(${hue} ${saturation}% ${light}%)`,
    onPrimary: contrastOnHsl(hue, saturation, light),
    secondary: `hsl(${secondaryHue} ${secondarySat}% ${secondaryLight}%)`,
    glow: `hsl(${hue} ${Math.min(96, saturation + 8)}% 56% / .40)`,
    glowSecondary: `hsl(${secondaryHue} ${Math.min(92, saturation + 4)}% 54% / .22)`,
    tint: `hsl(${hue} ${tintSat}% 10% / .82)`,
    border: `hsl(${hue} ${borderSat}% 66% / .36)`,
    surface: "#0d0d16",
  };
}

function accumulate(pixels: Uint8ClampedArray, minDelta: number) {
  // Accumulate neighboring hues so one bright logo cannot overpower the cover.
  const bins = Array.from({ length: 24 }, () => ({
    weight: 0,
    hue: 0,
    light: 0,
  }));
  let opaque = 0;
  let lumaSum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    opaque++;
    const r = pixels[i] / 255,
      g = pixels[i + 1] / 255,
      b = pixels[i + 2] / 255;
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      delta = max - min,
      l = (max + min) / 2;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumaSum += luma;
    if (delta < minDelta) continue;
    const s = delta / (1 - Math.abs(2 * l - 1));
    const weight = s * (0.25 + 0.75 * luma);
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
  return { best, opaque, avgLuma: opaque ? lumaSum / opaque : 0 };
}

export function scorePalette(pixels: Uint8ClampedArray): VisualizerPalette {
  const vibrant = accumulate(pixels, 0.12);
  if (vibrant.best.weight > 0) {
    const hue = (Math.round(vibrant.best.hue / vibrant.best.weight) + 360) % 360;
    const light = Math.max(
      52,
      Math.min(68, Math.round((100 * vibrant.best.light) / vibrant.best.weight)),
    );
    return makePalette(hue, 88, light);
  }
  const muted = accumulate(pixels, 0.04);
  if (muted.best.weight > 0) {
    const hue = (Math.round(muted.best.hue / muted.best.weight) + 360) % 360;
    const light = Math.max(
      54,
      Math.min(72, Math.round((100 * muted.best.light) / muted.best.weight)),
    );
    return makePalette(hue, 42, light);
  }
  if (!vibrant.opaque) return neutral;
  const light = Math.max(58, Math.min(78, Math.round(58 + vibrant.avgLuma * 20)));
  return makePalette(220, 14, light);
}

const DEFAULT_IMAGE_TIMEOUT_MS = 3500;

export function isCrossOrigin(src: string): boolean {
  if (
    (src.startsWith("/") && !src.startsWith("//")) ||
    src.startsWith("data:") ||
    src.startsWith("blob:")
  )
    return false;
  try {
    const base = globalThis.location?.href;
    if (!base || base === "about:blank") return true;
    return new URL(src, base).origin !== new URL(base).origin;
  } catch {
    return src.startsWith("//");
  }
}

async function loadImage(
  src: string,
  timeoutMs = DEFAULT_IMAGE_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<HTMLImageElement> {
  if (signal?.aborted) {
    throw new Error("Image load aborted");
  }

  const image = new Image();
  if (isCrossOrigin(src)) image.crossOrigin = "anonymous";

  return new Promise<HTMLImageElement>((resolve, reject) => {
    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
      signal?.removeEventListener("abort", onAbort);
      image.onload = null;
      image.onerror = null;
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) {
        image.src = "";
        reject(err);
      } else {
        resolve(image);
      }
    };

    const onAbort = () => finish(new Error("Image load aborted"));

    signal?.addEventListener("abort", onAbort, { once: true });

    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timerId = setTimeout(
        () => finish(new Error("Image load timed out")),
        timeoutMs,
      );
    }

    if (typeof image.decode === "function") {
      image.src = src;
      image.decode().then(
        () => finish(),
        (err) => {
          if (!settled && image.complete && image.naturalWidth > 0) {
            finish();
          } else {
            finish(err ?? new Error("Image load failed"));
          }
        },
      );
    } else {
      image.onload = () => finish();
      image.onerror = () => finish(new Error("Image load failed"));
      image.src = src;
    }
  });
}

export async function extractPaletteFromImage(
  image: HTMLImageElement,
): Promise<VisualizerPalette | null> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 24;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, 24, 24);
    return scorePalette(ctx.getImageData(0, 0, 24, 24).data);
  } catch {
    return null;
  }
}

export async function extractPaletteOrNull(
  src: string,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_IMAGE_TIMEOUT_MS,
): Promise<VisualizerPalette | null> {
  if (signal?.aborted) return null;
  try {
    const image = await loadImage(src, timeoutMs, signal);
    if (signal?.aborted) return null;
    return await extractPaletteFromImage(image);
  } catch {
    return null;
  }
}

export async function extractPalette(
  src: string,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_IMAGE_TIMEOUT_MS,
): Promise<VisualizerPalette> {
  return (await extractPaletteOrNull(src, signal, timeoutMs)) ?? neutral;
}

export async function extractPaletteFromSources(
  sources: string[],
  signal?: AbortSignal,
  timeoutMs = DEFAULT_IMAGE_TIMEOUT_MS,
): Promise<VisualizerPalette | null> {
  for (const src of sources) {
    if (signal?.aborted) return null;
    const palette = await extractPaletteOrNull(src, signal, timeoutMs);
    if (signal?.aborted) return null;
    if (palette) return palette;
  }
  return null;
}
