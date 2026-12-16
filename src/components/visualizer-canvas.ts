import { LitElement, css, html } from "lit";
import { neutral } from "../state/color-extractor";
import type { TrackAudioFeatures } from "../state/audio-features";
import { AudioSynth } from "../visualizers/audio-synth";
import { createPreset } from "../visualizers/registry";

export class VisualizerCanvas extends LitElement {
  static styles = css`
    :host,
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;
  preset = "mirrored_bars";
  seed = "";
  playing = false;
  preview = false;
  volume = 0.5;
  muted = false;
  position?: number;
  features: TrackAudioFeatures | null = null;
  palette = neutral;
  private frame = 0;
  private last = 0;
  private synth = new AudioSynth("");
  private track = "";
  private plugin = createPreset(this.preset);
  private ctx?: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private resize?: ResizeObserver;
  render() {
    return html`<canvas aria-hidden="true"></canvas>`;
  }
  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("visibilitychange", this.visibility);
    void this.updateComplete.then(() => {
      if (!this.isConnected) return;
      const canvas = this.renderRoot.querySelector("canvas")!;
      this.ctx = canvas.getContext("2d") ?? undefined;
      if (!this.ctx) return;
      this.resize = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        this.width = width;
        this.height = height;
        const scale = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        this.ctx?.setTransform(scale, 0, 0, scale, 0, 0);
      });
      this.resize.observe(this);
      this.visibility();
    });
  }
  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this.visibility);
    this.resize?.disconnect();
    cancelAnimationFrame(this.frame);
    super.disconnectedCallback();
  }
  private visibility = () => {
    cancelAnimationFrame(this.frame);
    this.last = 0;
    if (!document.hidden && this.ctx)
      this.frame = requestAnimationFrame(this.draw);
  };
  private draw = (now: number) => {
    const ctx = this.ctx;
    if (!ctx || !this.isConnected || document.hidden) return;
    this.frame = requestAnimationFrame(this.draw);
    if (
      !this.width ||
      !this.height ||
      now - this.last < (this.preview ? 49 : 15)
    )
      return;
    if (this.track !== this.seed) {
      this.synth = new AudioSynth(this.seed);
      this.track = this.seed;
      this.plugin.reset?.();
    }
    if (this.plugin.id !== this.preset) this.plugin = createPreset(this.preset);
    const f = this.synth.next(
      this.last ? (now - this.last) / 1000 : 1 / 60,
      this.playing,
      this.volume,
      this.palette,
      {
        features: this.features,
        muted: this.muted,
        position: this.position,
      },
    );
    this.last = now;
    ctx.save();
    ctx.fillStyle = this.palette.surface;
    ctx.fillRect(0, 0, this.width, this.height);
    this.plugin.render(ctx, this.width, this.height, f);
    ctx.restore();
  };
}
