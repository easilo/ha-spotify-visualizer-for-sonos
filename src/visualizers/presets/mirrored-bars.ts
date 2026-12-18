import type { VisualizerPlugin } from "../types";

const gradientCache = new WeakMap<
  CanvasRenderingContext2D,
  { base: number; primary: string; secondary: string; grad: CanvasGradient }
>();

export const mirroredBars: VisualizerPlugin = {
  id: "mirrored_bars",
  label: "Mirrored Bars",
  render(ctx, w, h, { bands, palette: p, preview }) {
    const base = h * 0.68,
      step = w / 64;
    ctx.strokeStyle = "#ffffff0c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      ctx.moveTo((w * i) / 8, 0);
      ctx.lineTo((w * i) / 8, h);
    }
    for (let i = 1; i < 6; i++) {
      ctx.moveTo(0, (base * i) / 5);
      ctx.lineTo(w, (base * i) / 5);
    }
    ctx.stroke();
    let cached = gradientCache.get(ctx);
    if (
      !cached ||
      cached.base !== base ||
      cached.primary !== p.primary ||
      cached.secondary !== p.secondary
    ) {
      const grad = ctx.createLinearGradient(0, 0, 0, base);
      grad.addColorStop(0, p.secondary);
      grad.addColorStop(1, p.primary);
      cached = { base, primary: p.primary, secondary: p.secondary, grad };
      gradientCache.set(ctx, cached);
    }
    ctx.fillStyle = cached.grad;
    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const barH = Math.max(1, bands[i] * base);
      ctx.roundRect(
        step * (i + 0.17),
        base - barH,
        step * 0.66,
        barH,
        step * 0.33,
      );
    }
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = preview ? 0 : 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.26;
    for (let i = 0; i < 64; i++)
      ctx.fillRect(
        step * (i + 0.17),
        base + 3,
        step * 0.66,
        bands[i] * base * 0.3,
      );
    if (w < 260) return;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "#ccc6dc";
    ctx.font = "10px monospace";
    ["20 Hz", "100", "500", "2k", "8k", "20 kHz"].forEach((tick, i) => {
      ctx.textAlign = i === 0 ? "left" : i === 5 ? "right" : "center";
      ctx.fillText(tick, (w * i) / 5, h - 4);
    });
  },
};
