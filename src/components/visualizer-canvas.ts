import { LitElement, css, html } from "lit";
import { neutral } from "../state/color-extractor";
import type { TrackAudioFeatures } from "../state/audio-features";
import type { VisualizerPalette } from "../visualizers/types";
import type { ThemeId } from "../themes/registry";
import { resolveVisualizerPalette } from "../themes/palette";
import { AudioSynth } from "../visualizers/audio-synth";
import { createPreset } from "../visualizers/registry";

export class VisualizerCanvas extends LitElement {
  static styles = css`
    :host,
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
  `;
  static properties = {
    preset: { attribute: false },
    seed: { attribute: false },
    playing: { attribute: false },
    preview: { attribute: false },
    background: { attribute: false },
    volume: { attribute: false },
    muted: { attribute: false },
    position: { attribute: false },
    beatOffset: { attribute: false },
    features: { attribute: false },
    palette: { attribute: false },
    theme: { attribute: false },
    suspended: { attribute: false },
  };
  declare preset: string;
  declare seed: string;
  declare playing: boolean;
  declare preview: boolean;
  declare background: boolean;
  declare volume: number;
  declare muted: boolean;
  declare position: number | undefined;
  declare beatOffset: number;
  declare features: TrackAudioFeatures | null;
  declare palette: VisualizerPalette;
  declare theme: ThemeId;
  declare suspended: boolean;
  private frame = 0;
  private last = 0;
  private synth = new AudioSynth("");
  private track = "";
  private presetId = "mirrored_bars";
  private plugin = createPreset("mirrored_bars");
  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private resize?: ResizeObserver;
  private intersection?: IntersectionObserver;
  private inView = false;
  private dprQuery?: MediaQueryList;
  private motionQuery?: MediaQueryList;

  constructor() {
    super();
    this.preset = "mirrored_bars";
    this.seed = "";
    this.playing = false;
    this.preview = false;
    this.background = false;
    this.volume = 0.5;
    this.muted = false;
    this.position = undefined;
    this.beatOffset = 0;
    this.features = null;
    this.palette = neutral;
    this.theme = "album";
    this.suspended = false;
  }

  render() {
    return html`<canvas aria-hidden="true"></canvas>`;
  }

  override updated(changed: Map<PropertyKey, unknown>) {
    if (changed.has("preview") || changed.has("background")) {
      this.syncCanvasSize();
    }
    if (this.suspended) {
      this.stop();
      return;
    }
    if (
      changed.has("playing") ||
      changed.has("muted") ||
      changed.has("volume") ||
      changed.has("suspended") ||
      changed.has("preset") ||
      changed.has("seed") ||
      changed.has("beatOffset") ||
      changed.has("features") ||
      changed.has("palette") ||
      changed.has("theme") ||
      changed.has("preview") ||
      changed.has("background")
    ) {
      this.resume();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("visibilitychange", this.visibility);
    this.watchIntersection();
    this.watchDpr();
    this.watchMotion();
    void this.updateComplete.then(() => {
      if (!this.isConnected) return;
      const canvas = this.renderRoot.querySelector("canvas");
      if (!canvas) return;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d") ?? undefined;
      if (!this.ctx) return;
      this.resize?.disconnect();
      this.resize = new ResizeObserver(([entry]) => {
        if (!entry) return;
        const { width, height } = entry.contentRect;
        this.width = width;
        this.height = height;
        this.syncCanvasSize();
        this.resume();
      });
      this.resize.observe(this);
      if (this.width > 0 && this.height > 0) {
        this.syncCanvasSize();
      }
      this.resume();
    });
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this.visibility);
    this.resize?.disconnect();
    this.resize = undefined;
    this.intersection?.disconnect();
    this.intersection = undefined;
    this.dprQuery?.removeEventListener("change", this.onDprChange);
    this.dprQuery = undefined;
    this.motionQuery?.removeEventListener("change", this.onMotionChange);
    this.motionQuery = undefined;
    this.stop();
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.ctx = undefined;
    this.canvas = undefined;
    super.disconnectedCallback();
  }

  private stop() {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  private get paused() {
    return !this.isConnected || !this.inView || document.hidden || this.suspended;
  }

  private resume() {
    if (this.frame || this.paused || !this.ctx || !this.width || !this.height)
      return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.draw);
  }

  private syncCanvasSize() {
    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!canvas || !ctx || !this.width || !this.height) return;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      this.preview || this.background ? 1.5 : 2,
    );
    const nextWidth = Math.max(1, Math.round(this.width * scale));
    const nextHeight = Math.max(1, Math.round(this.height * scale));
    let resized = false;
    if (canvas.width !== nextWidth) {
      canvas.width = nextWidth;
      resized = true;
    }
    if (canvas.height !== nextHeight) {
      canvas.height = nextHeight;
      resized = true;
    }
    if (resized) this.last = 0;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  private watchIntersection() {
    this.intersection?.disconnect();
    this.intersection = undefined;
    if (typeof IntersectionObserver !== "function") {
      this.inView = true;
      return;
    }
    // Wait for the first observation, including when a dashboard reuses a canvas.
    this.inView = false;
    const observer = new IntersectionObserver((entries) => {
      const latest = entries.at(-1);
      if (!latest || observer !== this.intersection) return;
      if (this.inView === latest.isIntersecting) return;
      this.inView = latest.isIntersecting;
      this.visibility();
    });
    this.intersection = observer;
    observer.observe(this);
  }

  private watchDpr() {
    this.dprQuery?.removeEventListener("change", this.onDprChange);
    this.dprQuery = undefined;
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const dpr = window.devicePixelRatio || 1;
    const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
    if (!mq || typeof mq.addEventListener !== "function") return;
    this.dprQuery = mq;
    mq.addEventListener("change", this.onDprChange);
  }

  private onDprChange = () => {
    if (!this.isConnected) return;
    this.watchDpr();
    this.syncCanvasSize();
    this.resume();
  };

  private watchMotion() {
    this.motionQuery?.removeEventListener("change", this.onMotionChange);
    this.motionQuery = undefined;
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!mq || typeof mq.addEventListener !== "function") return;
    this.motionQuery = mq;
    mq.addEventListener("change", this.onMotionChange);
  }

  private onMotionChange = () => {
    this.resume();
  };

  private prefersReducedMotion(): boolean {
    if (this.motionQuery) return this.motionQuery.matches;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      return (
        window.matchMedia("(prefers-reduced-motion: reduce)")?.matches ?? false
      );
    }
    return false;
  }

  private visibility = () => {
    this.stop();
    this.last = 0;
    this.resume();
  };

  private draw = (now: number) => {
    this.frame = 0;
    const ctx = this.ctx;
    if (this.paused || !ctx || !this.width || !this.height) return;
    const reducedMotion = this.prefersReducedMotion();
    const minInterval = reducedMotion
      ? 0
      : this.preview
        ? 45
        : this.background
          ? 30
          : 14;
    if (minInterval > 0 && this.last > 0 && now - this.last < minInterval) {
      this.frame = requestAnimationFrame(this.draw);
      return;
    }
    if (this.track !== this.seed) {
      this.synth = new AudioSynth(this.seed);
      this.track = this.seed;
      this.plugin.reset?.();
    }
    if (this.presetId !== this.preset) {
      this.plugin = createPreset(this.preset);
      this.presetId = this.preset;
    }
    const activePalette = resolveVisualizerPalette(this.palette, this.theme);
    const f = this.synth.next(
      this.last ? (now - this.last) / 1000 : 1 / 60,
      this.playing,
      this.volume,
      activePalette,
      {
        features: this.features,
        muted: this.muted,
        position: this.position,
        beatOffset: this.beatOffset,
        preview: this.preview,
        background: this.background,
      },
    );
    this.last = now;
    ctx.save();
    if (this.background) {
      ctx.clearRect(0, 0, this.width + 1, this.height + 1);
    } else {
      ctx.fillStyle = activePalette.surface;
      ctx.fillRect(0, 0, this.width + 1, this.height + 1);
    }
    this.plugin.render(ctx, this.width, this.height, f);
    ctx.restore();
    const settled =
      reducedMotion ||
      (!this.preview &&
        this.synth.isSettled(
          this.playing,
          this.muted,
          this.volume,
          this.features,
        ) &&
        (this.plugin.isSettled?.() ?? true));
    if (!this.suspended && !settled) {
      this.frame = requestAnimationFrame(this.draw);
    }
  };
}
