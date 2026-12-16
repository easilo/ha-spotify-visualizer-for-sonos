import type { VisualizerPlugin } from "../types";
export function particleDance(): VisualizerPlugin {
  const radii = new Float32Array(120);
  return {
    id: "particle_dance",
    reset: () => radii.fill(0),
    label: "Particle Dance",
    render(ctx, w, h, f) {
      ctx.fillStyle = f.palette.secondary;
      ctx.shadowColor = f.palette.primary;
      ctx.shadowBlur = 6;
      for (let i = 0; i < 120; i++) {
        const angle = i * 2.4 + f.time * (0.1 + (i % 5) * 0.07);
        const target =
          0.08 + (i % 17) / 60 + f.bands[i % 64] * 0.12 + f.beat * 0.13;
        radii[i] += (target - radii[i]) * f.dt * 10;
        ctx.beginPath();
        ctx.arc(
          w * (0.5 + Math.cos(angle) * radii[i]),
          h * (0.5 + Math.sin(angle) * radii[i]),
          1 + (i % 4) * 0.6,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    },
  };
}
