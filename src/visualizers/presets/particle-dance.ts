import type { VisualizerPlugin } from "../types";
import { STEEL_BLUE } from "./chrome";

const METALLIC_PARTICLE_ACCENT = STEEL_BLUE;
const SILVER_PARTICLE = "#dce5ea";
const METALLIC_COUNT = 190;
const METALLIC_SEED = 0x51a7c3d9;

function nextRand(state: { value: number }): number {
  let t = (state.value += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function particleDance(): VisualizerPlugin {
  const radii = new Float32Array(120);
  const targets = new Float32Array(120);
  let initialized = false;

  const angles = new Float32Array(METALLIC_COUNT);
  const orbitScale = new Float32Array(METALLIC_COUNT);
  const baseSpeed = new Float32Array(METALLIC_COUNT);
  const sizeScale = new Float32Array(METALLIC_COUNT);
  const wobblePhase = new Float32Array(METALLIC_COUNT);
  const wobbleFreq = new Float32Array(METALLIC_COUNT);
  const smoothBands = new Float32Array(METALLIC_COUNT);
  const targetBands = new Float32Array(METALLIC_COUNT);
  const px = new Float32Array(METALLIC_COUNT);
  const py = new Float32Array(METALLIC_COUNT);
  const pr = new Float32Array(METALLIC_COUNT);
  let metallicInitialized = false;
  let lastMode: "none" | "album" | "metallic" = "none";

  function seedMetallic() {
    const rng = { value: METALLIC_SEED };
    for (let i = 0; i < METALLIC_COUNT; i++) {
      angles[i] = nextRand(rng) * Math.PI * 2;
      orbitScale[i] = 0.28 + 0.72 * nextRand(rng);
      baseSpeed[i] = 0.14 + 0.34 * nextRand(rng);
      sizeScale[i] = 0.45 + 0.55 * nextRand(rng);
      wobblePhase[i] = nextRand(rng) * Math.PI * 2;
      wobbleFreq[i] = 1.2 + 1.8 * nextRand(rng);
    }
    smoothBands.fill(0);
    targetBands.fill(0);
    metallicInitialized = false;
  }

  seedMetallic();

  return {
    id: "particle_dance",
    reset: () => {
      radii.fill(0);
      targets.fill(0);
      initialized = false;
      seedMetallic();
      lastMode = "none";
    },
    isSettled: () => {
      if (lastMode === "metallic") {
        if (!metallicInitialized) return false;
        for (let i = 0; i < METALLIC_COUNT; i++) {
          if (Math.abs(smoothBands[i] - targetBands[i]) > 0.008) return false;
        }
        return true;
      }
      if (!initialized) return false;
      for (let i = 0; i < 120; i++) {
        if (Math.abs(radii[i] - targets[i]) > 0.008) return false;
      }
      return true;
    },
    label: "Particle Dance",
    render(ctx, w, h, f) {
      if (f.palette.metallic) {
        lastMode = "metallic";
        const firstFrame = !metallicInitialized;
        metallicInitialized = true;
        const damp = firstFrame ? 1 : 1 - Math.exp(-10 * f.dt);
        const cx = w * 0.5;
        const cy = h * 0.5;
        const R = 0.46 * Math.min(w, h);
        const rx = 1.45 * R;
        const ry = 0.78 * R;

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(214, 224, 230, 0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (typeof ctx.ellipse === "function") {
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        } else {
          for (let s = 0; s <= 48; s++) {
            const a = (s * Math.PI * 2) / 48;
            const ex = cx + Math.cos(a) * rx;
            const ey = cy + Math.sin(a) * ry;
            if (s === 0) ctx.moveTo(ex, ey);
            else ctx.lineTo(ex, ey);
          }
        }
        ctx.stroke();

        ctx.strokeStyle = "rgba(220, 229, 234, 0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        let hasSpokes = false;
        for (let i = 0; i < METALLIC_COUNT; i++) {
          const target = f.bands[i % 64];
          targetBands[i] = target;
          smoothBands[i] += (target - smoothBands[i]) * damp;
          const v = smoothBands[i];
          angles[i] += baseSpeed[i] * (0.25 + v * 2.2) * f.dt;
          const wobble =
            Math.sin(f.time * wobbleFreq[i] + wobblePhase[i]) *
            0.045 *
            (0.2 + v);
          const mod = orbitScale[i] * (0.82 + 0.45 * v + wobble);
          const x = cx + Math.cos(angles[i]) * rx * mod;
          const y = cy + Math.sin(angles[i]) * ry * mod;
          px[i] = x;
          py[i] = y;
          pr[i] = 0.8 + 3.6 * v * sizeScale[i];
          if (i % 6 === 0 && v > 0.86) {
            ctx.moveTo(cx, cy);
            ctx.lineTo(x, y);
            hasSpokes = true;
          }
        }
        if (hasSpokes) ctx.stroke();

        ctx.fillStyle = SILVER_PARTICLE;
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        for (let i = 0; i < METALLIC_COUNT; i++) {
          if (i % 5 === 0) continue;
          const x = px[i];
          const y = py[i];
          const r = pr[i];
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.fillStyle = METALLIC_PARTICLE_ACCENT;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        for (let i = 0; i < METALLIC_COUNT; i += 5) {
          const x = px[i];
          const y = py[i];
          const halo = pr[i] * 2;
          ctx.moveTo(x + halo, y);
          ctx.arc(x, y, halo, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        for (let i = 0; i < METALLIC_COUNT; i += 5) {
          const x = px[i];
          const y = py[i];
          const r = pr[i];
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
      }

      lastMode = "album";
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
