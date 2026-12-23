import type { VisualizerPlugin } from "../types";
import { CHROME_HIGHLIGHT, STEEL_BLUE } from "./chrome";

const METALLIC_RING_ACCENT = STEEL_BLUE;
const SILVER_TICK = "#dce5ea";
const RING_RADII = [0.45, 0.72, 0.99] as const;

export const equalizerRings: VisualizerPlugin = {
  id: "equalizer_rings",
  label: "Equalizer Rings",
  render(ctx, w, h, f) {
    ctx.translate(w / 2, h / 2);
    if (f.palette.metallic) {
      const R = 0.4 * Math.min(w, h);
      ctx.shadowBlur = 0;
      ctx.lineCap = "round";
      ctx.lineWidth = f.background ? 1.8 : 1.2;

      for (let r = 0; r < RING_RADII.length; r++) {
        const ringR = RING_RADII[r] * R;
        const rot = f.time * 0.05 * (r % 2 === 0 ? 1 : -1);
        ctx.strokeStyle = r === 1 ? METALLIC_RING_ACCENT : SILVER_TICK;
        for (let i = 0; i < 64; i++) {
          const band = f.bands[(i + r * 16) % 64];
          const a = (i * Math.PI * 2) / 64 + rot;
          const len = 4 + band * 0.3 * R;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          ctx.globalAlpha = Math.min(1, 0.35 + 0.6 * band);
          ctx.beginPath();
          ctx.moveTo(cos * ringR, sin * ringR);
          ctx.lineTo(cos * (ringR + len), sin * (ringR + len));
          ctx.stroke();
        }
      }

      ctx.strokeStyle = SILVER_TICK;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 0.3 * R, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = CHROME_HIGHLIGHT;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }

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
