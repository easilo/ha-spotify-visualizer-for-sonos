import type { VisualizerPlugin } from "../types";
export const meshGrid: VisualizerPlugin = {
  id: "mesh_grid",
  label: "Mesh Grid",
  render(ctx, w, h, f) {
    function point(x: number, z: number) {
      const scale = 1 / (1 + z * 0.13);
      const r = Math.hypot(x, z - 10);
      const height =
        f.bands[Math.floor(r * 2)] *
        (0.35 + 0.3 * Math.sin(r * 0.65 - f.time * 3));
      ctx.lineTo(
        w * (0.5 + x * 0.052 * scale),
        h * (0.14 + scale * (1.02 - height)),
      );
    }
    const step = f.preview ? 2 : 1;
    ctx.strokeStyle = f.palette.primary;
    for (let z = 0; z <= 24; z += step) {
      ctx.beginPath();
      for (let x = -28; x <= 28; x += step) point(x, z);
      ctx.stroke();
    }
    ctx.strokeStyle = f.palette.secondary;
    ctx.globalAlpha = 0.55;
    for (let x = -28; x <= 28; x += step) {
      ctx.beginPath();
      for (let z = 0; z <= 24; z += step) point(x, z);
      ctx.stroke();
    }
  },
};
