import type { VisualizerPlugin } from "../types";
export const wavyForm: VisualizerPlugin = {
  id: "wavy_form",
  label: "Wavy Form",
  render(ctx, w, h, f) {
    ctx.globalCompositeOperation = f.background ? "screen" : "lighter";
    ctx.shadowColor = f.palette.glow;
    ctx.shadowBlur = f.preview || f.background ? 0 : 10;
    const count = f.background ? 6 : 12;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.strokeStyle = i % 2 ? f.palette.primary : f.palette.secondary;
      ctx.globalAlpha = f.background ? 0.24 : 0.5;
      let y = h / 2;
      for (let j = 1; j <= 8; j++) {
        const mid = (w * (j - 0.5)) / 8;
        const next =
          h *
          (0.5 +
            0.45 * f.bands[j * 7] * Math.sin(j * 2 + f.time * 2 + i * 0.25));
        ctx.bezierCurveTo(mid, y, mid, next, (w * j) / 8, next);
        y = next;
      }
      ctx.stroke();
    }
  },
};
