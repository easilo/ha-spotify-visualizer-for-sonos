import type { VisualizerPlugin } from "../types";
export function particleDance(): VisualizerPlugin {
  const radii = new Float32Array(120);
  return {
    id: "particle_dance",
    reset: () => radii.fill(0),
    label: "Particle Dance",
    render(ctx, w, h, f) {
      const damp = 1 - Math.exp(-10 * f.dt);
      ctx.fillStyle = f.palette.secondary;
      ctx.shadowColor = f.palette.primary;
      ctx.shadowBlur = f.preview ? 0 : 6;
      ctx.beginPath();
      for (let i = 0; i < 120; i++) {
        const angle = i * 2.4 + f.time * (0.1 + (i % 5) * 0.07);
        const target =
          0.08 + (i % 17) / 60 + f.bands[i % 64] * 0.12 + f.beat * 0.13;
        radii[i] += (target - radii[i]) * damp;
        const x = w * (0.5 + Math.cos(angle) * radii[i]);
        const y = h * (0.5 + Math.sin(angle) * radii[i]);
        const r = 1 + (i % 4) * 0.6;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    },
  };
}
