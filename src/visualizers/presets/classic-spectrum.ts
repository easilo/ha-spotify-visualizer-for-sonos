import type { VisualizerPlugin } from "../types";
import { CHROME_HIGHLIGHT, HAIRLINE_SILVER, STEEL_BLUE } from "./chrome";

const METALLIC_TOP_ACCENT = STEEL_BLUE;
const SILVER_LIGHT = "#d8e1e6";
const SILVER_DARK = "#8f9fa8";
const TOP_SEGMENT_INDEX = 13;

export function classicSpectrum(): VisualizerPlugin {
  const peaks = new Float32Array(32);
  const levels = new Float32Array(32);
  const metallicPeaks = new Float32Array(32);
  const metallicLevels = new Float32Array(32);
  let lastMetallic = false;
  return {
    id: "classic_spectrum",
    reset: () => {
      peaks.fill(0);
      levels.fill(0);
      metallicPeaks.fill(0);
      metallicLevels.fill(0);
      lastMetallic = false;
    },
    isSettled: () => {
      const activePeaks = lastMetallic ? metallicPeaks : peaks;
      const activeLevels = lastMetallic ? metallicLevels : levels;
      for (let i = 0; i < 32; i++) {
        if (Math.abs(activePeaks[i] - activeLevels[i]) > 0.05) return false;
      }
      return true;
    },
    label: "Classic Spectrum",
    render(ctx, w, h, f) {
      for (let i = 0; i < 32; i++) {
        const albumLevel = Math.ceil(f.bands[i * 2] * 19);
        levels[i] = albumLevel;
        peaks[i] = Math.max(albumLevel, peaks[i] - f.dt * 7);
      }
      if (f.palette.metallic) {
        if (!lastMetallic) {
          metallicPeaks.fill(0);
          metallicLevels.fill(0);
        }
        lastMetallic = true;
        const cols = 32;
        const rows = 20;
        const padX = f.preview ? 4 : Math.max(8, w * 0.02);
        const top = f.background ? h * 0.14 : 6;
        const bottom = f.background ? h * 0.86 : h - 4;
        const dx = (w - padX * 2) / cols;
        const barW = Math.max(1, dx * 0.74);
        const segStep = Math.max(2, (bottom - top) / rows);
        const segH = Math.max(1.5, segStep * 0.68);
        ctx.shadowBlur = 0;
        for (let i = 0; i < cols; i++) {
          const band = (f.bands[i * 2] + f.bands[i * 2 + 1]) * 0.5;
          const level = Math.round(band * (rows - 1));
          metallicLevels[i] = level;
          metallicPeaks[i] = Math.max(level, metallicPeaks[i] - f.dt * 7);
          const x = padX + i * dx + (dx - barW) * 0.5;
          for (let j = 0; j < level; j++) {
            const y = bottom - (j + 1) * segStep + (segStep - segH);
            if (j >= TOP_SEGMENT_INDEX) {
              ctx.fillStyle = METALLIC_TOP_ACCENT;
              ctx.globalAlpha = j % 2 === 0 ? 0.95 : 0.72;
            } else {
              ctx.fillStyle = j % 2 === 0 ? SILVER_LIGHT : SILVER_DARK;
              ctx.globalAlpha = 0.88;
            }
            ctx.fillRect(x, y, barW, segH);
          }
          if (metallicPeaks[i] > 0.2) {
            const peakY = Math.max(
              top,
              Math.min(bottom - 2, bottom - metallicPeaks[i] * segStep - 2),
            );
            ctx.globalAlpha = 0.96;
            ctx.fillStyle = CHROME_HIGHLIGHT;
            ctx.fillRect(x, peakY, barW, 2);
          }
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = HAIRLINE_SILVER;
        ctx.fillRect(0, bottom + 1, w, 1);
        return;
      }
      lastMetallic = false;
      const dx = w / 32,
        dy = h / 20;
      for (let i = 0; i < 32; i++) {
        const level = levels[i];
        ctx.fillStyle = f.palette.primary;
        for (let j = 0; j < level; j++)
          ctx.fillRect(i * dx, h - (j + 1) * dy, dx * 0.78, dy * 0.76);
        ctx.fillStyle = f.palette.secondary;
        ctx.fillRect(i * dx, h - (peaks[i] + 1) * dy, dx * 0.78, dy * 0.55);
      }
    },
  };
}
