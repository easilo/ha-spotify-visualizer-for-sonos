import type { VisualizerPalette } from "../visualizers/types";
import type { ThemeId } from "./registry";

type Rgb = [number, number, number];

const STEEL_PRIMARY: Rgb = [76, 92, 109]; // #4c5c6d steel grey base
const CHROME_SECONDARY: Rgb = [248, 251, 255]; // #f8fbff bright chrome top edge
const DARK_TECHNICAL_SURFACE = "#05070a";
const PRIMARY_TINT_ALPHA = 0.04;
const SECONDARY_TINT_ALPHA = 0.02;

function hslToRgb255(h: number, s: number, l: number): Rgb {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r, g, b] =
    hn < 60
      ? [c, x, 0]
      : hn < 120
        ? [x, c, 0]
        : hn < 180
          ? [0, c, x]
          : hn < 240
            ? [0, x, c]
            : hn < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function parseColor(color: string): Rgb | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hsl =
    /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(
      color.trim(),
    );
  if (hsl) {
    return hslToRgb255(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]));
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(
    color.trim(),
  );
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

function blend(base: Rgb, tint: Rgb | null, alpha: number): Rgb {
  if (!tint) return base;
  return [
    Math.round(base[0] * (1 - alpha) + tint[0] * alpha),
    Math.round(base[1] * (1 - alpha) + tint[1] * alpha),
    Math.round(base[2] * (1 - alpha) + tint[2] * alpha),
  ];
}

function toHex([r, g, b]: Rgb): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Resolves the visualizer canvas palette for the active theme.
 * In `dark-technical`, uses a high-contrast metallic silver-to-steel palette
 * with near-zero album-art tint (<=4%) so bars read metallic chrome.
 */
export function resolveVisualizerPalette(
  palette: VisualizerPalette,
  theme: ThemeId,
): VisualizerPalette {
  if (theme !== "dark-technical") return palette;
  const primaryTint = parseColor(palette.primary);
  const secondaryTint = parseColor(palette.secondary) ?? primaryTint;
  const primaryRgb = blend(STEEL_PRIMARY, primaryTint, PRIMARY_TINT_ALPHA);
  const secondaryRgb = blend(
    CHROME_SECONDARY,
    secondaryTint,
    SECONDARY_TINT_ALPHA,
  );
  return {
    primary: toHex(primaryRgb),
    secondary: toHex(secondaryRgb),
    glow: `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.22)`,
    surface: DARK_TECHNICAL_SURFACE,
    metallic: true,
  };
}
