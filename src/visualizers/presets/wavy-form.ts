import type { VisualizerPlugin } from "../types";
import { CHROME_HIGHLIGHT } from "./chrome";

const METALLIC_RIBBON_ACCENT = CHROME_HIGHLIGHT;
const BACK_RIBBON_SILVER = "#d8e2e8";
const RIBBON_COUNT = 5;

const reflectionCache = new WeakMap<
  CanvasRenderingContext2D,
  { h: number; grad: CanvasGradient }
>();

export const wavyForm: VisualizerPlugin = {
  id: "wavy_form",
  label: "Wavy Form",
  render(ctx, w, h, f) {
    if (f.palette.metallic) {
      const midY = h * 0.5;
      const steps = f.preview ? 48 : 96;
      ctx.shadowBlur = 0;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const sampleRibbonY = (layer: number, u: number) => {
        const pos = u * 63;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const b0 = f.bands[idx];
        const b1 = f.bands[Math.min(63, idx + 1)];
        const band = b0 + (b1 - b0) * frac;
        const env = 0.25 + 0.75 * Math.sin(u * Math.PI);
        const tLayer = layer / (RIBBON_COUNT - 1);
        const h1 = Math.sin(
          u * Math.PI * (2.6 + layer * 0.35) +
            f.time * (1.4 + layer * 0.22) +
            layer * 1.1,
        );
        const h2 =
          0.42 *
          Math.sin(
            u * Math.PI * (5.8 + layer * 0.6) -
              f.time * (2.3 + layer * 0.28) +
              layer * 0.7,
          );
        const amp = h * (0.24 + tLayer * 0.08) * band * env;
        return midY + (h1 + h2) * amp;
      };

      for (let layer = 0; layer < RIBBON_COUNT - 1; layer++) {
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = u * w;
          const y = sampleRibbonY(layer, u);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = BACK_RIBBON_SILVER;
        ctx.globalAlpha = 0.14 + (layer / (RIBBON_COUNT - 2)) * (0.66 - 0.14);
        ctx.lineWidth = f.preview ? 1 : 1.1 + layer * 0.25;
        ctx.stroke();
      }

      const frontLayer = RIBBON_COUNT - 1;
      let cached = reflectionCache.get(ctx);
      if (!cached || cached.h !== h) {
        const grad = ctx.createLinearGradient(0, midY, 0, h);
        grad.addColorStop(0, "rgba(220, 229, 234, 0.16)");
        grad.addColorStop(1, "rgba(220, 229, 234, 0)");
        cached = { h, grad };
        reflectionCache.set(ctx, cached);
      }

      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = u * w;
        const y = sampleRibbonY(frontLayer, u);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.globalAlpha = 1;
      ctx.fillStyle = cached.grad;
      ctx.fill();

      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = u * w;
        const y = sampleRibbonY(frontLayer, u);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = METALLIC_RIBBON_ACCENT;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = f.preview ? 4.5 : 8;
      ctx.stroke();
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = f.preview ? 2.6 : 4.2;
      ctx.stroke();
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = f.preview ? 1.4 : 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }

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
