import type { VisualizerPlugin } from "../types";
export const wavyForm: VisualizerPlugin = {
  id: "wavy_form",
  label: "Wavy Form",
  render(ctx, w, h, f) {
    ctx.globalCompositeOperation = f.background ? "screen" : "lighter";
    ctx.shadowColor = f.palette.glow;
    ctx.shadowBlur = f.preview || f.background ? 0 : 10;
    ctx.lineCap = "round";
    const count = f.background ? 8 : 12;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      const color = i % 2 ? f.palette.primary : f.palette.secondary;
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
      ctx.strokeStyle = color;
      if (f.background) {
        ctx.lineWidth = 6.5;
        ctx.globalAlpha = 0.18;
        ctx.stroke();
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.65;
        ctx.stroke();
      } else {
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.5;
        ctx.stroke();
      }
    }
  },
};
