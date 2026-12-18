import type { VisualizerPlugin } from "../types";
export function classicSpectrum(): VisualizerPlugin {
  const peaks = new Float32Array(32);
  const levels = new Float32Array(32);
  return {
    id: "classic_spectrum",
    reset: () => {
      peaks.fill(0);
      levels.fill(0);
    },
    isSettled: () => {
      for (let i = 0; i < 32; i++) {
        if (Math.abs(peaks[i] - levels[i]) > 0.05) return false;
      }
      return true;
    },
    label: "Classic Spectrum",
    render(ctx, w, h, f) {
      const dx = w / 32,
        dy = h / 20;
      for (let i = 0; i < 32; i++) {
        const level = Math.ceil(f.bands[i * 2] * 19);
        levels[i] = level;
        peaks[i] = Math.max(level, peaks[i] - f.dt * 7);
        ctx.fillStyle = f.palette.primary;
        for (let j = 0; j < level; j++)
          ctx.fillRect(i * dx, h - (j + 1) * dy, dx * 0.78, dy * 0.76);
        ctx.fillStyle = f.palette.secondary;
        ctx.fillRect(i * dx, h - (peaks[i] + 1) * dy, dx * 0.78, dy * 0.55);
      }
    },
  };
}
