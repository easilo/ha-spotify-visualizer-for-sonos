import type { TrackAudioFeatures } from "../state/audio-features";
import type { VisualizerFrame, VisualizerPalette } from "./types";
import { trackHash } from "./beat-sync";

export interface AudioSynthOptions {
  features?: TrackAudioFeatures | null;
  muted?: boolean;
  position?: number;
  beatOffset?: number;
  preview?: boolean;
  background?: boolean;
}

const IDLE_FLOOR = 0.08;
const SILENT_FLOOR = 0.005;
const SETTLE_EPSILON = 0.002;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function isSilentTrack(features: TrackAudioFeatures | null): boolean {
  return features != null && features.energy < 0.03 && features.loudness < -35;
}

export class AudioSynth {
  private phase: number;
  private baseBpm: number;
  private energy = 0;
  private bands = new Float32Array(64);
  private time = 0;
  private beatTime = 0;
  private lastPosition?: number;

  constructor(seed: string) {
    const hash = trackHash(seed);
    this.baseBpm = 92 + (hash % 43);
    this.phase = (hash % 628) / 100;
  }

  isSettled(
    isPlaying: boolean,
    muted = false,
    volume = 1,
    features: TrackAudioFeatures | null = null,
  ): boolean {
    const vol = Number.isFinite(volume) ? clamp(volume, 0, 1) : 0;
    const silent =
      isPlaying && (muted || vol <= 0 || isSilentTrack(features));
    if (isPlaying && !silent) return false;
    const rest = isPlaying ? SILENT_FLOOR : IDLE_FLOOR;
    for (let i = 0; i < 64; i++) {
      if (Math.abs(this.bands[i] - rest) > SETTLE_EPSILON) return false;
    }
    return true;
  }

  next(
    delta: number,
    isPlaying: boolean,
    volume: number,
    palette: VisualizerPalette,
    options?: AudioSynthOptions,
  ): VisualizerFrame {
    const dt = Number.isFinite(delta) ? clamp(delta, 0, 0.05) : 0;
    const vol = Number.isFinite(volume) ? clamp(volume, 0, 1) : 0;
    const t = (this.time += dt);

    const features = options?.features ?? null;
    const muted = options?.muted ?? false;
    const silent =
      isPlaying && (muted || vol <= 0 || isSilentTrack(features));

    const bpm = features ? clamp(features.tempo, 55, 200) : this.baseBpm;

    if (isPlaying) {
      this.beatTime += dt;
      if (
        typeof options?.position === "number" &&
        Number.isFinite(options.position) &&
        options.position >= 0
      ) {
        if (this.lastPosition === undefined) {
          this.beatTime = options.position;
          this.lastPosition = options.position;
        } else if (options.position !== this.lastPosition) {
          this.lastPosition = options.position;
          const drift = options.position - this.beatTime;
          if (Math.abs(drift) > 1.5) {
            this.beatTime = options.position;
          } else {
            this.beatTime += drift * 0.2;
          }
        }
      }
    }

    const beatOffset =
      typeof options?.beatOffset === "number" &&
      Number.isFinite(options.beatOffset)
        ? options.beatOffset
        : 0;
    const beatPhase =
      (((((this.beatTime - beatOffset) * bpm) / 60) % 1) + 1) % 1;
    const beat = isPlaying && !silent ? Math.exp(-6 * beatPhase) : 0;

    let energy = 0;
    let danceability = 0;
    let acousticness = 0;
    let speechiness = 0;
    let envelope = 0;
    let electronic = 0;
    let kickGain = 0;

    if (features != null) {
      energy = clamp(features.energy, 0, 1);
      danceability = clamp(features.danceability, 0, 1);
      acousticness = clamp(features.acousticness, 0, 1);
      speechiness = clamp(features.speechiness, 0, 1);
      const loudNorm = clamp((features.loudness + 32) / 32, 0, 1);
      const intensity = 0.55 * energy + 0.45 * loudNorm;
      envelope = (0.22 + 0.78 * intensity) * (0.8 + 0.2 * vol);
      electronic = (1 - acousticness) * energy;
      kickGain = 0.25 + 0.55 * danceability * (0.4 + 0.6 * energy);
    }

    let sum = 0;
    for (let i = 0; i < 64; i++) {
      const x = i / 63;
      let target: number;
      if (!isPlaying) {
        target = IDLE_FLOOR;
      } else if (silent) {
        target = SILENT_FLOOR;
      } else {
        const waves =
          0.46 +
          0.2 * Math.sin(x * 13 + t * 3 + this.phase) +
          0.16 * Math.sin(x * 31 - t * 4) +
          0.12 * Math.sin(x * 69 + t * 6 + this.phase);
        if (features == null) {
          target = clamp(
            (waves + 0.5 * beat * (1 - x) ** 4) * (0.8 + 0.2 * vol),
            0.02,
            1,
          );
        } else {
          const kick = kickGain * beat * (1 - x) ** 4;
          const tilt = clamp(
            1 +
              acousticness * 0.22 * Math.exp(-(((x - 0.26) / 0.22) ** 2)) -
              acousticness * 0.38 * x * x +
              speechiness * 0.45 * Math.exp(-(((x - 0.4) / 0.16) ** 2)) +
              electronic * (0.28 * (1 - x) ** 3 + 0.3 * x ** 2.5),
            0.35,
            1.65,
          );
          target = clamp((waves * tilt + kick) * envelope, 0.02, 1);
        }
      }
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
      preview: options?.preview,
      background: options?.background,
    };
  }
}
