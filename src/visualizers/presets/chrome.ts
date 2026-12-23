import type { VisualizerPalette } from "../types";

export const CHROME_HIGHLIGHT = "#f8fbff";
export const STEEL_BLUE = "#7fa6c9";
export const HAIRLINE_SILVER = "rgba(232, 237, 239, 0.35)";

type Rgb = readonly [number, number, number];

const CHROME_STOP_0: Rgb = [0xf2, 0xf6, 0xf7]; // #f2f6f7
const CHROME_STOP_45: Rgb = [0x93, 0xa5, 0xad]; // #93a5ad
const CHROME_STOP_62: Rgb = [0xe6, 0xed, 0xef]; // #e6edef
const CHROME_STOP_100: Rgb = [0x46, 0x53, 0x5a]; // #46535a

function parseHex(color: string): Rgb | null {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(base: Rgb, tint: Rgb | null, weight: number): string {
  const r = tint
    ? Math.round(base[0] * (1 - weight) + tint[0] * weight)
    : base[0];
  const g = tint
    ? Math.round(base[1] * (1 - weight) + tint[1] * weight)
    : base[1];
  const b = tint
    ? Math.round(base[2] * (1 - weight) + tint[2] * weight)
    : base[2];
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Adds the shared four-stop brushed chrome gradient, subtly derived from the
 * active palette while preserving the bright specular reflection band at 0.62.
 */
export function addChromeStops(
  grad: CanvasGradient,
  palette?: Pick<VisualizerPalette, "primary" | "secondary">,
): CanvasGradient {
  const primaryRgb = palette ? parseHex(palette.primary) : null;
  const secondaryRgb = palette ? parseHex(palette.secondary) : null;
  grad.addColorStop(0, mixHex(CHROME_STOP_0, secondaryRgb, 0.25));
  grad.addColorStop(0.45, mixHex(CHROME_STOP_45, primaryRgb, 0.1));
  grad.addColorStop(0.62, mixHex(CHROME_STOP_62, secondaryRgb, 0.15));
  grad.addColorStop(1, mixHex(CHROME_STOP_100, primaryRgb, 0.25));
  return grad;
}
