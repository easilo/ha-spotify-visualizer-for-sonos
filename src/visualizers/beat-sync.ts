import type { TrackAudioFeatures } from "../state/audio-features";

const MIN_BPM = 55;
const MAX_BPM = 200;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundMs(seconds: number): number {
  const rounded = Math.round(seconds * 1000) / 1000;
  return Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

export function trackHash(seed: string): number {
  let hash = 2166136261;
  for (const c of seed) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  return hash;
}

export function trackBaseBpm(seed: string): number {
  return 92 + (trackHash(seed) % 43);
}

export function resolveTrackBpm(
  seed: string,
  features?: TrackAudioFeatures | null,
): number {
  return features ? clamp(features.tempo, MIN_BPM, MAX_BPM) : trackBaseBpm(seed);
}

/**
 * Wraps a beat offset in seconds into the canonical centered beat period
 * [-period/2, +period/2), where period = 60 / bpm.
 */
export function normalizeBeatOffset(offsetSeconds: number, bpm: number): number {
  if (!Number.isFinite(offsetSeconds) || !Number.isFinite(bpm) || bpm <= 0) {
    return 0;
  }
  const period = 60 / bpm;
  const half = period / 2;
  let wrapped = ((((offsetSeconds + half) % period) + period) % period) - half;
  if (Math.abs(wrapped) < 1e-9) wrapped = 0;
  return wrapped;
}

/**
 * Nudges an existing beat offset by deltaSeconds, wrapping cleanly around the
 * beat period and rounding to 1 ms precision.
 */
export function nudgeBeatOffset(
  currentOffsetSeconds: number,
  deltaSeconds: number,
  bpm: number,
): number {
  const base = Number.isFinite(currentOffsetSeconds) ? currentOffsetSeconds : 0;
  const delta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
  return roundMs(normalizeBeatOffset(base + delta, bpm));
}

/**
 * Computes a beat phase offset (in seconds, normalized to [-period/2, +period/2))
 * from one or more playback positions recorded when the user tapped on the beat.
 * Uses the circular mean on the beat cycle so taps straddling the period boundary
 * average accurately instead of jumping to anti-phase.
 */
export function computeBeatOffsetFromTaps(
  tapPositions: readonly number[],
  bpm: number,
): number | null {
  if (!Number.isFinite(bpm) || bpm <= 0) return null;
  const valid = tapPositions.filter(
    (pos) => typeof pos === "number" && Number.isFinite(pos) && pos >= 0,
  );
  if (!valid.length) return null;
  const period = 60 / bpm;
  let sinSum = 0;
  let cosSum = 0;
  for (const pos of valid) {
    const angle = ((pos / period) % 1) * 2 * Math.PI;
    sinSum += Math.sin(angle);
    cosSum += Math.cos(angle);
  }
  if (Math.hypot(sinSum, cosSum) < 1e-6) {
    return roundMs(normalizeBeatOffset(valid[valid.length - 1]!, bpm));
  }
  const meanAngle = Math.atan2(sinSum, cosSum);
  const offsetSeconds = (meanAngle / (2 * Math.PI)) * period;
  return roundMs(normalizeBeatOffset(offsetSeconds, bpm));
}

export const BEAT_SLIDER_STEP_MS = 5;

export function beatSliderBoundsMs(
  bpm: number,
  stepMs = BEAT_SLIDER_STEP_MS,
): { min: number; max: number; step: number } {
  const safeBpm = Number.isFinite(bpm) ? clamp(bpm, MIN_BPM, MAX_BPM) : 120;
  const safeStep =
    Number.isFinite(stepMs) && stepMs >= 1 ? Math.round(stepMs) : BEAT_SLIDER_STEP_MS;
  const exactHalfMs = 30000 / safeBpm;
  // Keep bounds strictly inside (-halfPeriod, +halfPeriod) and an exact multiple
  // of step so 0 ms is always reachable and dragging to +max never wraps.
  const bound = Math.max(
    safeStep,
    Math.floor((exactHalfMs - 1) / safeStep) * safeStep,
  );
  return { min: -bound, max: bound, step: safeStep };
}

export function formatBeatOffsetMs(offsetSeconds: number): string {
  const ms = Number.isFinite(offsetSeconds) ? Math.round(offsetSeconds * 1000) : 0;
  if (ms === 0) return "0 ms";
  return `${ms > 0 ? "+" : ""}${ms} ms`;
}
