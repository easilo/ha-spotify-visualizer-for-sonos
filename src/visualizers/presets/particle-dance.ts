import type { VisualizerPlugin } from "../types";
export function particleDance(): VisualizerPlugin {
  const radii = new Float32Array(120);
  const targets = new Float32Array(120);
  let initialized = false;
  return {
    id: "particle_dance",
    reset: () => {
      radii.fill(0);
      targets.fill(0);
      initialized = false;
    },
    isSettled: () => {
      if (!initialized) return false;
      for (let i = 0; i < 120; i++) {
        if (Math.abs(radii[i] - targets[i]) > 0.008) return false;
      }
      return true;
    },
    label: "Particle Dance",
    render(ctx, w, h, f) {
      initialized = true;
      const damp = 1 - Math.exp(-10 * f.dt);
      const rx = f.background ? Math.max(w, h) : w;
      const ry = f.background ? Math.max(w, h) : h;
      const dotScale = f.background ? Math.max(1, Math.min(2, rx / 500)) : 1;
      ctx.fillStyle = f.palette.secondary;
      ctx.shadowColor = f.palette.primary;
      ctx.shadowBlur = f.preview || f.background ? 0 : 6;
      ctx.beginPath();
      for (let i = 0; i < 120; i++) {
        const angle = i * 2.4 + f.time * (0.1 + (i % 5) * 0.07);
        const target =
          0.08 + (i % 17) / 60 + f.bands[i % 64] * 0.12 + f.beat * 0.13;
        targets[i] = target;
        radii[i] += (target - radii[i]) * damp;
        const x = w * 0.5 + Math.cos(angle) * radii[i] * rx;
        const y = h * 0.5 + Math.sin(angle) * radii[i] * ry;
        const r = (1 + (i % 4) * 0.6) * dotScale;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    },
  };
}
