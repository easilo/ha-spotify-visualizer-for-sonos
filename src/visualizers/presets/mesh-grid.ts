import type { VisualizerPlugin } from "../types";
import { STEEL_BLUE } from "./chrome";

const METALLIC_NODE_ACCENT = STEEL_BLUE;
const MESH_SILVER = "#dce5ea";

export const meshGrid: VisualizerPlugin = {
  id: "mesh_grid",
  label: "Mesh Grid",
  render(ctx, w, h, f) {
    if (f.palette.metallic) {
      const cols = f.preview ? 18 : 36;
      const rows = f.preview ? 8 : 14;
      const midRow = rows >> 1;
      const padX = w * 0.04;
      const spanX = w - padX * 2;
      const topY = f.background ? h * 0.24 : h * 0.22;
      const bottomY = f.background ? h * 0.82 : h * 0.86;
      const spanY = bottomY - topY;

      const pointX = (c: number) => padX + (c / cols) * spanX;
      const bandAt = (c: number) =>
        f.bands[Math.min(63, Math.round((c / cols) * 63))];
      const pointY = (c: number, r: number) => {
        const v = r / rows;
        return topY + v * spanY - Math.sin(v * Math.PI) * bandAt(c) * 0.2 * h;
      };

      ctx.shadowBlur = 0;
      ctx.strokeStyle = MESH_SILVER;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.2;
      for (let c = 0; c <= cols; c++) {
        ctx.beginPath();
        const x = pointX(c);
        for (let r = 0; r <= rows; r++) {
          const y = pointY(c, r);
          if (r === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (let r = 0; r <= rows; r++) {
        ctx.globalAlpha = 0.16 + (r / rows) * 0.4;
        ctx.lineWidth = r === midRow ? 1.3 : 1;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const x = pointX(c);
          const y = pointY(c, r);
          if (c === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      ctx.fillStyle = METALLIC_NODE_ACCENT;
      for (let c = 0; c <= cols; c++) {
        if (bandAt(c) <= 0.55) continue;
        const x = pointX(c);
        const y = pointY(c, midRow);
        ctx.globalAlpha = 0.24;
        ctx.beginPath();
        ctx.arc(x, y, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.96;
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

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
