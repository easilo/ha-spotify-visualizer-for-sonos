import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { Playback } from "../state/hybrid-store";
import {
  extractPaletteFromImage,
  extractPaletteFromSources,
  neutral,
} from "../state/color-extractor";
import {
  fetchAudioFeatures,
  type TrackAudioFeatures,
} from "../state/audio-features";
import type { VisualizerPalette } from "../visualizers/types";

export class MediaEnrichmentController implements ReactiveController {
  art?: string;
  artFailed = false;
  palette: VisualizerPalette = neutral;
  audioFeatures: TrackAudioFeatures | null = null;

  private colorKey = "";
  private colorExtracted = false;
  private colorLoading = false;
  private artAbort?: AbortController;
  private featureTrackId = "";
  private featureAbort?: AbortController;
  private appliedPalette?: VisualizerPalette;

  constructor(private host: HTMLElement & ReactiveControllerHost) {
    host.addController(this);
  }

  hostDisconnected() {
    this.clear();
  }

  get displayArt(): string | undefined {
    return this.artFailed ? undefined : this.art;
  }

  clear() {
    this.clearFeatures();
    this.clearArt();
    this.applyHostPalette();
  }

  clearFeatures() {
    this.featureAbort?.abort();
    this.featureAbort = undefined;
    this.featureTrackId = "";
    this.audioFeatures = null;
  }

  clearArt() {
    this.artAbort?.abort();
    this.artAbort = undefined;
    this.art = undefined;
    this.artFailed = false;
    this.colorKey = "";
    this.colorExtracted = false;
    this.colorLoading = false;
    this.palette = neutral;
  }

  applyHostPalette() {
    if (this.appliedPalette === this.palette) return;
    this.appliedPalette = this.palette;
    const {
      primary,
      onPrimary = neutral.onPrimary!,
      secondary,
      glow,
      glowSecondary = neutral.glowSecondary!,
      tint = neutral.tint!,
      border = neutral.border!,
    } = this.palette;
    this.host.style.setProperty("--accent-primary", primary);
    this.host.style.setProperty("--accent-on-primary", onPrimary);
    this.host.style.setProperty("--accent-secondary", secondary);
    this.host.style.setProperty("--accent-glow", glow);
    this.host.style.setProperty("--accent-glow-secondary", glowSecondary);
    this.host.style.setProperty("--accent-tint", tint);
    this.host.style.setProperty("--accent-border", border);
  }

  update(p: Playback, lookupEnabled: boolean) {
    this.updateArt(p);
    this.updateFeatures(p, lookupEnabled);
    this.applyHostPalette();
  }

  private updateArt(p: Playback) {
    if (p.art || p.mode !== "idle") {
      if (this.art !== p.art) {
        this.art = p.art;
        this.artFailed = false;
      }
    }
    const candidates = Array.from(
      new Set(
        [this.art, ...p.artCandidates].filter((url): url is string => !!url),
      ),
    );
    const key = candidates.length
      ? JSON.stringify([candidates, p.seed])
      : "";
    if (key === this.colorKey) return;
    this.artAbort?.abort();
    this.artAbort = undefined;
    this.colorKey = key;
    this.colorExtracted = false;
    this.colorLoading = false;
    if (!key) {
      this.palette = neutral;
      return;
    }
    const controller = new AbortController();
    this.artAbort = controller;
    this.colorLoading = true;
    void extractPaletteFromSources(candidates, controller.signal).then(
      (palette) => {
        if (this.colorKey !== key || controller.signal.aborted) return;
        this.artAbort = undefined;
        this.colorLoading = false;
        if (!palette) return;
        this.colorExtracted = true;
        this.palette = palette;
        this.host.requestUpdate();
      },
      () => {
        if (this.colorKey !== key) return;
        this.artAbort = undefined;
        this.colorLoading = false;
      },
    );
  }

  handleArtError = () => {
    if (this.artFailed) return;
    this.artFailed = true;
    this.host.requestUpdate();
  };

  handleArtLoad = (image: HTMLImageElement) => {
    if (this.colorExtracted || this.colorLoading || !this.colorKey) return;
    const key = this.colorKey;
    this.colorLoading = true;
    void extractPaletteFromImage(image).then(
      (palette) => {
        if (this.colorKey !== key) return;
        this.colorLoading = false;
        if (!palette) return;
        this.colorExtracted = true;
        this.palette = palette;
        this.host.requestUpdate();
      },
      () => {
        if (this.colorKey !== key) return;
        this.colorLoading = false;
      },
    );
  };

  private updateFeatures(p: Playback, lookupEnabled: boolean) {
    const nextId =
      lookupEnabled && p.mode !== "idle" && p.mode !== "sonos_other"
        ? (p.trackId ?? "")
        : "";
    if (nextId === this.featureTrackId) return;
    this.featureAbort?.abort();
    this.featureAbort = undefined;
    this.featureTrackId = nextId;
    this.audioFeatures = null;
    if (!nextId) return;
    const controller = new AbortController();
    this.featureAbort = controller;
    void fetchAudioFeatures(nextId, controller.signal).then(
      (features) => {
        if (this.featureTrackId !== nextId || controller.signal.aborted) return;
        this.featureAbort = undefined;
        this.audioFeatures = features;
        this.host.requestUpdate();
      },
      () => {
        if (this.featureTrackId !== nextId) return;
        this.featureAbort = undefined;
      },
    );
  }
}
