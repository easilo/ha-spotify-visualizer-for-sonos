import type { VisualizerPlugin } from "../types";
export const equalizerRings: VisualizerPlugin = {
  id: "equalizer_rings",
  label: "Equalizer Rings",
  render(ctx, w, h, f) {
    ctx.translate(w / 2, h / 2);
    const rx = f.background ? Math.max(w, h) : w;
    const ry = f.background ? Math.max(w, h) : h;
    const alphaScale = f.background ? 0.8 : 1;
    ctx.lineWidth = f.background ? 2 : 1;
    for (let j = 0; j < 18; j++) {
      const depth = (j + (f.time % 1)) / 18;
      ctx.strokeStyle = j % 2 ? f.palette.primary : f.palette.secondary;
      ctx.globalAlpha = Math.sin(depth * Math.PI) * alphaScale;
      ctx.beginPath();
      for (let i = 0; i < 64; i++) {
        const a = (i * Math.PI) / 32 + depth * 2;
        const r = (0.05 + 0.57 * depth ** 2) * (1 + 0.28 * f.bands[i]);
        ctx.lineTo(rx * r * Math.cos(a), ry * r * Math.sin(a));
      }
      ctx.closePath();
      ctx.stroke();
    }
  },
};
