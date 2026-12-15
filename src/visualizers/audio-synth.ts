import type { VisualizerFrame, VisualizerPalette } from "./types";

export class AudioSynth {
  private phase: number;
  private bpm: number;
  private energy = 0;
  private bands = new Float32Array(64);
  private time = 0;
  constructor(seed: string) {
    let hash = 2166136261;
    for (const c of seed)
      hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
    this.bpm = 92 + (hash % 43);
    this.phase = (hash % 628) / 100;
  }
  next(
    delta: number,
    isPlaying: boolean,
    volume: number,
    palette: VisualizerPalette,
  ): VisualizerFrame {
    const dt = Math.min(0.05, Math.max(0, delta));
    const t = (this.time += dt);
    const beat = isPlaying ? Math.exp(-6 * (((t * this.bpm) / 60) % 1)) : 0;
    let sum = 0;
    for (let i = 0; i < 64; i++) {
      const x = i / 63;
      const waves =
        0.46 +
        0.2 * Math.sin(x * 13 + t * 3 + this.phase) +
        0.16 * Math.sin(x * 31 - t * 4) +
        0.12 * Math.sin(x * 69 + t * 6 + this.phase);
      const target = isPlaying
        ? Math.min(
            1,
            Math.max(
              0.02,
              (waves + 0.5 * beat * (1 - x) ** 4) * (0.8 + 0.2 * volume),
            ),
          )
        : 0.08 + 0.018 * Math.sin(2 * t + x * 9);
      const difference = target - this.bands[i];
      this.bands[i] +=
        difference * (1 - Math.pow(difference > 0 ? 0.65 : 0.88, dt * 60));
      sum += this.bands[i];
    }
    this.energy = sum / 64;
    return {
      time: t,
      dt,
      isPlaying,
      energy: this.energy,
      beat,
      bands: this.bands,
      palette,
    };
  }
}
