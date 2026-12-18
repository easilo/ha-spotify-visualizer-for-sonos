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

interface HueCluster {
  hue: number;
  sat: number;
  light: number;
  weight: number;
  count: number;
}

function makePalette(
  hue: number,
  saturation: number,
  light: number,
  secondaryCluster?: { hue: number; sat: number; light: number },
  monochrome = false,
): VisualizerPalette {
  const secondaryHue = secondaryCluster
    ? secondaryCluster.hue
    : (hue + 26) % 360;
  const secondarySat = secondaryCluster
    ? secondaryCluster.sat
    : Math.min(98, saturation + 10);
  const secondaryLight = secondaryCluster
    ? secondaryCluster.light
    : Math.min(82, Math.max(68, light + 12));
  const tintSat = monochrome ? 12 : Math.min(48, Math.round(saturation * 0.55));
  const tintLight = monochrome ? 9 : 10;
  const tintAlpha = monochrome ? ".88" : ".82";
  const borderSat = Math.min(76, Math.round(saturation * 0.85));
  const glow = monochrome
    ? `hsl(${hue} 20% 42% / .16)`
    : `hsl(${hue} ${Math.min(96, saturation + 8)}% 56% / .40)`;
  const glowSecondary = monochrome
    ? `hsl(${secondaryHue} ${Math.min(40, secondarySat)}% 38% / .12)`
    : `hsl(${secondaryHue} ${Math.min(92, secondarySat + 4)}% 54% / .22)`;
  return {
    primary: `hsl(${hue} ${saturation}% ${light}%)`,
    onPrimary: contrastOnHsl(hue, saturation, light),
    secondary: `hsl(${secondaryHue} ${secondarySat}% ${secondaryLight}%)`,
    glow,
    glowSecondary,
    tint: `hsl(${hue} ${tintSat}% ${tintLight}% / ${tintAlpha})`,
    border: `hsl(${hue} ${borderSat}% 66% / .36)`,
    surface: "#0d0d16",
  };
}

const SAMPLE_SIZE = 32;
const BIN_COUNT = 24;
const MIN_SECONDARY_HUE_DIFF = 40;
const MIN_SECONDARY_WEIGHT_RATIO = 0.18;
const MIN_PRIMARY_COVERAGE = 0.04;

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function accumulate(pixels: Uint8ClampedArray, minDelta: number) {
  const bins = Array.from({ length: BIN_COUNT }, () => ({
    weight: 0,
    count: 0,
    sin: 0,
    cos: 0,
    sat: 0,
    light: 0,
  }));
  const isGrid = pixels.length === SAMPLE_SIZE * SAMPLE_SIZE * 4;
  let opaque = 0;
  let lumaSum = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    opaque++;
    const r = pixels[i] / 255;
    const g = pixels[i + 1] / 255;
    const b = pixels[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const l = (max + min) / 2;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumaSum += luma;

    if (delta < minDelta || l > 0.92 || l < 0.06) continue;

    let edgeWeight = 1;
    if (isGrid) {
      const idx = i / 4;
      const x = idx % SAMPLE_SIZE;
      const y = (idx - x) / SAMPLE_SIZE;
      if (x < 2 || x >= SAMPLE_SIZE - 2 || y < 2 || y >= SAMPLE_SIZE - 2) {
        edgeWeight = 0.5;
      }
    }

    const s = delta / (1 - Math.abs(2 * l - 1));
    // Weight by chroma (delta) rather than raw HSL s so near-white cream tones do not spike.
    const weight = edgeWeight * delta * (0.3 + 0.7 * luma);
    const hueDeg =
      (360 +
        60 *
          (max === r
            ? (g - b) / delta
            : max === g
              ? (b - r) / delta + 2
              : (r - g) / delta + 4)) %
      360;
    const rad = (hueDeg * Math.PI) / 180;
    const bin = bins[Math.round(hueDeg / 15) % BIN_COUNT];
    bin.weight += weight;
    bin.count += 1;
    bin.sin += Math.sin(rad) * weight;
    bin.cos += Math.cos(rad) * weight;
    bin.sat += s * weight;
    bin.light += l * weight;
  }

  // Score each bin with a 3-bin circular window so colors on 15deg boundaries do not split votes.
  const clusters: HueCluster[] = [];
  for (let i = 0; i < BIN_COUNT; i++) {
    const center = bins[i];
    if (center.weight <= 0) continue;
    const prev = bins[(i + BIN_COUNT - 1) % BIN_COUNT];
    const next = bins[(i + 1) % BIN_COUNT];
    const w = center.weight + 0.35 * (prev.weight + next.weight);
    const sin = center.sin + 0.35 * (prev.sin + next.sin);
    const cos = center.cos + 0.35 * (prev.cos + next.cos);
    const sat = (center.sat + 0.35 * (prev.sat + next.sat)) / w;
    const light = (center.light + 0.35 * (prev.light + next.light)) / w;
    const hue =
      (Math.round((Math.atan2(sin, cos) * 180) / Math.PI) + 360) % 360;
    const count = center.count + Math.round(0.35 * (prev.count + next.count));
    clusters.push({ hue, sat, light, weight: w, count });
  }
  clusters.sort((a, b) => b.weight - a.weight);

  const primary = clusters[0];
  const secondary = primary
    ? clusters.find(
        (c) =>
          hueDistance(c.hue, primary.hue) >= MIN_SECONDARY_HUE_DIFF &&
          c.weight >= primary.weight * MIN_SECONDARY_WEIGHT_RATIO,
      )
    : undefined;

  return {
    primary,
    secondary,
    opaque,
    avgLuma: opaque ? lumaSum / opaque : 0,
  };
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function scorePalette(pixels: Uint8ClampedArray): VisualizerPalette {
  const vibrant = accumulate(pixels, 0.12);
  const hasCoverage = (cluster: HueCluster | undefined, opaque: number) =>
    !!cluster &&
    cluster.weight > 0 &&
    (opaque <= 4 || cluster.count / opaque >= MIN_PRIMARY_COVERAGE);

  if (hasCoverage(vibrant.primary, vibrant.opaque)) {
    const p = vibrant.primary!;
    const sat = clampInt(p.sat * 100, 36, 88);
    const light = clampInt(p.light * 100, 52, 68);
    const sec = vibrant.secondary
      ? {
          hue: vibrant.secondary.hue,
          sat: clampInt(vibrant.secondary.sat * 100, 42, 92),
          light: clampInt(vibrant.secondary.light * 100 + 8, 64, 82),
        }
      : undefined;
    return makePalette(p.hue, sat, light, sec);
  }

  const muted = accumulate(pixels, 0.04);
  if (hasCoverage(muted.primary, muted.opaque)) {
    const p = muted.primary!;
    const sat = clampInt(p.sat * 100, 28, 46);
    const light = clampInt(p.light * 100, 54, 72);
    const sec = muted.secondary
      ? {
          hue: muted.secondary.hue,
          sat: clampInt(muted.secondary.sat * 100, 32, 54),
          light: clampInt(muted.secondary.light * 100 + 8, 64, 82),
        }
      : undefined;
    return makePalette(p.hue, sat, light, sec);
  }

  if (!vibrant.opaque) return neutral;
  // Monochrome or mostly-white cover: keep the background dark and use crisp silver-white accents.
  const light = clampInt(58 + vibrant.avgLuma * 20, 58, 78);
  const accentHint =
    vibrant.primary && vibrant.primary.count / vibrant.opaque >= 0.01
      ? {
          hue: vibrant.primary.hue,
          sat: clampInt(vibrant.primary.sat * 100, 36, 72),
          light: 74,
        }
      : undefined;
  return makePalette(220, 14, light, accentHint, true);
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

const PALETTE_CACHE_MAX = 50;
const paletteCache = new Map<string, VisualizerPalette>();

export function clearPaletteCache() {
  paletteCache.clear();
}

function readCachedPalette(src: string): VisualizerPalette | undefined {
  const hit = paletteCache.get(src);
  if (!hit) return undefined;
  paletteCache.delete(src);
  paletteCache.set(src, hit);
  return hit;
}

function writeCachedPalette(src: string, palette: VisualizerPalette) {
  paletteCache.delete(src);
  paletteCache.set(src, palette);
  if (paletteCache.size > PALETTE_CACHE_MAX) {
    const oldest = paletteCache.keys().next().value;
    if (oldest !== undefined) paletteCache.delete(oldest);
  }
}

export async function extractPaletteFromImage(
  image: HTMLImageElement,
): Promise<VisualizerPalette | null> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    return scorePalette(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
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
  const cached = readCachedPalette(src);
  if (cached) return cached;
  try {
    const image = await loadImage(src, timeoutMs, signal);
    if (signal?.aborted) return null;
    const palette = await extractPaletteFromImage(image);
    if (palette) writeCachedPalette(src, palette);
    return palette;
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
