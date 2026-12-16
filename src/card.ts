import { LitElement, html, nothing } from "lit";
import {
  validateConfig,
  type CardConfig,
  type Category,
  type Hass,
  type Item,
  type Queue,
} from "./types";
import { styles } from "./styles/card.styles";
import { playback, type Playback } from "./state/hybrid-store";
import {
  command,
  setGroupVolume,
  setVolume,
  toggleGroup,
  group,
} from "./state/sonos-service";
import { SpotifyService } from "./state/spotify-service";
import {
  extractPaletteFromImage,
  extractPaletteFromSources,
  neutral,
} from "./state/color-extractor";
import {
  fetchAudioFeatures,
  type TrackAudioFeatures,
} from "./state/audio-features";
import { presetId, selectPreset } from "./state/preferences";
import { nowPlayingView, type Panel } from "./components/now-playing-view";
import { overlayShell } from "./components/overlays/overlay-shell";
import { searchOverlay } from "./components/overlays/search-overlay";
import { speakersOverlay } from "./components/overlays/speakers-overlay";
import { visualizerOverlay } from "./components/overlays/visualizer-overlay";
import { queueOverlay } from "./components/overlays/queue-overlay";

export class SpotifySonosCard extends LitElement {
  static styles = styles;
  static properties = { hass: { attribute: false } };
  declare hass: Hass;
  private config!: CardConfig;
  private target = "";
  private fallback?: { coordinator: string; reportedAt: number };
  private timer?: number;
  private volumeTimer?: number;
  private searchTimer?: number;
  private seek?: number;
  private seekTimer?: number;
  private roomTimers = new Map<string, number>();
  private roomVolumes = new Map<string, number>();
  private volume?: number;
  private panel?: Panel;
  private busy = false;
  private error = "";
  private query = "";
  private category: Category = "tracks";
  private results: Item[] = [];
  private loading = false;
  private added = new Set<string>();
  private queue?: Queue;
  private nextPoll = 0;
  private polling = false;
  private confirm?: number;
  private revision = 0;
  private art?: string;
  private colorKey = "";
  private colorExtracted = false;
  private palette = neutral;
  private featureTrackId = "";
  private audioFeatures: TrackAudioFeatures | null = null;
  private featureAbort?: AbortController;
  private wasPlaying = false;
  private lastPlaying?: { seed: string; position: number };
  private pausedPosition?: { seed: string; position: number };
  private resumeAnchor?: {
    seed: string;
    position: number;
    resumedAt: number;
    rawPos: number;
  };

  setConfig(config: CardConfig) {
    validateConfig(config);
    this.close();
    this.clearInput();
    this.clearFeatures();
    this.config = config;
    this.target = config.default_speaker;
    this.fallback = undefined;
    this.art = undefined;
    this.colorKey = "";
    this.colorExtracted = false;
    this.resetTimeline();
    this.requestUpdate();
  }
  getCardSize() {
    return 9;
  }
  connectedCallback() {
    super.connectedCallback();
    this.timer = window.setInterval(() => {
      if (document.hidden || !this.hass || !this.config) return;
      this.requestUpdate();
      if (this.panel === "queue" && Date.now() >= this.nextPoll)
        void this.refreshQueue();
    }, 1000);
  }
  disconnectedCallback() {
    window.clearInterval(this.timer);
    this.clearInput();
    this.clearFeatures();
    this.close();
    super.disconnectedCallback();
  }
  private clearFeatures() {
    this.featureAbort?.abort();
    this.featureAbort = undefined;
    this.featureTrackId = "";
    this.audioFeatures = null;
  }
  private clearInput() {
    window.clearTimeout(this.seekTimer);
    this.roomTimers.forEach((timer) => window.clearTimeout(timer));
    this.roomTimers.clear();
    this.roomVolumes.clear();
    window.clearTimeout(this.volumeTimer);
    this.volume = undefined;
    this.seek = undefined;
  }
  private get spotify() {
    return new SpotifyService(this.hass, this.config);
  }
  private get state() {
    const id = group(this.hass, this.target).coordinator;
    const now = Date.now();
    // Allow Sonos and SpotifyPlus time to publish their first states after a bounce.
    const grace = Math.max(30, this.config.poll_interval_seconds ?? 15) * 1000;
    const forced =
      this.fallback?.coordinator === id &&
      now - this.fallback.reportedAt < grace;
    return playback(this.hass, this.config, this.target, now, forced);
  }
  private applyHostPalette() {
    const {
      primary,
      secondary,
      glow,
      glowSecondary = neutral.glowSecondary!,
      tint = neutral.tint!,
      border = neutral.border!,
    } = this.palette;
    this.style.setProperty("--accent-primary", primary);
    this.style.setProperty("--accent-secondary", secondary);
    this.style.setProperty("--accent-glow", glow);
    this.style.setProperty("--accent-glow-secondary", glowSecondary);
    this.style.setProperty("--accent-tint", tint);
    this.style.setProperty("--accent-border", border);
  }
  private updateArt(p: Playback) {
    if (p.art || p.mode !== "idle") this.art = p.art;
    const candidates = Array.from(
      new Set(
        [this.art, ...p.artCandidates].filter((url): url is string => !!url),
      ),
    );
    const key = candidates.length
      ? JSON.stringify([candidates, p.seed])
      : "";
    if (key === this.colorKey) return;
    this.colorKey = key;
    this.colorExtracted = false;
    if (!key) {
      this.palette = neutral;
      return;
    }
    void extractPaletteFromSources(candidates).then((palette) => {
      if (this.colorKey !== key || !palette) return;
      this.colorExtracted = true;
      this.palette = palette;
      this.requestUpdate();
    });
  }
  private handleArtLoad = (image: HTMLImageElement) => {
    if (this.colorExtracted || !this.colorKey) return;
    const key = this.colorKey;
    void extractPaletteFromImage(image).then((palette) => {
      if (this.colorKey !== key || !palette) return;
      this.colorExtracted = true;
      this.palette = palette;
      this.requestUpdate();
    });
  };
  private updateFeatures(p: Playback) {
    const nextId =
      this.config.audio_features_lookup !== false &&
      p.mode !== "idle" &&
      p.mode !== "sonos_other"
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
    void fetchAudioFeatures(nextId, controller.signal).then((features) => {
      if (this.featureTrackId !== nextId || controller.signal.aborted) return;
      this.featureAbort = undefined;
      this.audioFeatures = features;
      this.requestUpdate();
    });
  }
  private fail(error: unknown) {
    this.error =
      error instanceof Error
        ? error.message
        : String(
            (error as { message?: string })?.message ??
              "Home Assistant action failed.",
          );
    this.requestUpdate();
  }
  private async run(action: () => Promise<unknown>) {
    if (this.busy) return;
    this.busy = true;
    this.error = "";
    this.requestUpdate();
    try {
      await action();
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
      this.requestUpdate();
    }
  }
  private close = () => {
    this.renderRoot?.querySelector("dialog")?.close();
    this.panel = undefined;
    this.confirm = undefined;
    this.error = "";
    this.revision++;
    this.polling = false;
    this.loading = false;
    window.clearTimeout(this.searchTimer);
    this.requestUpdate();
  };
  private open = (panel: Panel) => {
    this.close();
    this.panel = panel;
    if (panel === "queue") {
      this.queue = undefined;
      void this.refreshQueue();
    }
    if (panel === "search") {
      this.query = "";
      this.results = [];
      this.added.clear();
    }
    this.requestUpdate();
    void this.updateComplete.then(() => {
      const dialog = this.renderRoot.querySelector("dialog");
      if (dialog && !dialog.open && this.isConnected) dialog.showModal();
    });
  };
  private search = (query: string, category: Category) => {
    window.clearTimeout(this.searchTimer);
    const revision = ++this.revision;
    this.error = "";
    this.query = query;
    this.category = category;
    this.results = [];
    this.loading = !!query.trim();
    this.requestUpdate();
    if (!this.loading) return;
    this.searchTimer = window.setTimeout(async () => {
      try {
        const results = await this.spotify.search(category, query.trim());
        if (revision === this.revision) this.results = results;
      } catch (e) {
        if (revision === this.revision) this.fail(e);
      } finally {
        if (revision === this.revision) {
          this.loading = false;
          this.requestUpdate();
        }
      }
    }, 350);
  };
  private async refreshQueue() {
    if (
      this.polling ||
      this.confirm ||
      this.busy ||
      this.state.mode !== "spotify_connect"
    )
      return;
    const revision = this.revision;
    this.polling = true;
    try {
      const queue = await this.spotify.queue();
      if (revision === this.revision && !this.confirm && !this.busy) {
        this.queue = queue;
        this.error = "";
      }
    } catch (e) {
      if (revision === this.revision) this.fail(e);
    } finally {
      if (revision === this.revision) {
        this.polling = false;
        this.nextPoll =
          Date.now() + (this.config.poll_interval_seconds ?? 15) * 1000;
        this.requestUpdate();
      }
    }
  }
  private play = (uri: string) =>
    this.run(async () => {
      const id = this.state.room.coordinator;
      const mode = await this.spotify.play(this.target, uri);
      this.fallback =
        mode === "sonos_local_queue"
          ? { coordinator: id, reportedAt: Date.now() }
          : undefined;
      this.close();
    });
  private skip = (position: number) => {
    if (position > 5) {
      this.confirm = position;
      this.requestUpdate();
      return;
    }
    const id = this.state.room.coordinator;
    const revision = this.revision;
    void this.run(async () => {
      for (let i = 0; i < position; i++) {
        if (i) await new Promise((resolve) => window.setTimeout(resolve, 350));
        if (
          revision !== this.revision ||
          this.state.room.coordinator !== id ||
          this.state.mode !== "spotify_connect"
        )
          return;
        await command(this.hass, this.state.transport, "media_next_track");
      }
      this.close();
    });
  };
  private changeRoom = (id: string) =>
    this.run(async () => {
      if (
        this.state.mode === "spotify_connect" &&
        !this.state.room.ids.includes(id)
      )
        await this.spotify.transfer(id);
      this.clearInput();
      this.target = id;
      this.art = undefined;
      this.colorKey = "";
      this.colorExtracted = false;
      this.resetTimeline();
      this.close();
    });
  private setRoom = (id: string, level: number) => {
    const clamped = Math.round(Math.max(0, Math.min(1, level)) * 100) / 100;
    this.roomVolumes.set(id, clamped);
    this.requestUpdate();
    window.clearTimeout(this.roomTimers.get(id));
    this.roomTimers.set(
      id,
      window.setTimeout(async () => {
        this.roomTimers.delete(id);
        try {
          await setVolume(this.hass, id, clamped);
        } catch (e) {
          this.fail(e);
        } finally {
          if (this.roomVolumes.get(id) === clamped) {
            this.roomVolumes.delete(id);
            this.requestUpdate();
          }
        }
      }, 120),
    );
  };
  private stepRoom = (id: string, delta: number) => {
    const current =
      this.roomVolumes.get(id) ?? this.hass.states[id]?.attributes.volume_level;
    if (current === undefined) return;
    this.setRoom(id, current + delta);
  };
  private setGroup = (value: number) => {
    const clamped = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
    this.volume = clamped;
    this.requestUpdate();
    window.clearTimeout(this.volumeTimer);
    const coordinator = this.state.room.coordinator;
    this.volumeTimer = window.setTimeout(async () => {
      try {
        if (this.state.room.coordinator === coordinator)
          await setGroupVolume(this.hass, this.target, clamped);
      } catch (e) {
        this.fail(e);
      } finally {
        if (this.volume === clamped) {
          this.volume = undefined;
          this.requestUpdate();
        }
      }
    }, 120);
  };
  private stepGroup = (delta: number) => {
    const room = this.state.room;
    if (!room.levels.length) return;
    this.setGroup((this.volume ?? room.average) + delta);
  };
  private overlay(p: Playback, preset: string) {
    switch (this.panel) {
      case "search":
        return searchOverlay(
          this.category,
          this.query,
          this.results,
          this.loading,
          p.mode === "spotify_connect",
          this.added,
          this.search,
          this.play,
          (uri) =>
            this.run(async () => {
              await this.spotify.add(this.target, uri);
              this.added.add(uri);
            }),
        );
      case "queue":
        return p.mode === "spotify_connect"
          ? queueOverlay(
              this.queue,
              this.confirm,
              this.skip,
              (uri) => {
                this.confirm = undefined;
                if (uri) void this.play(uri);
                this.requestUpdate();
              },
              () => this.open("search"),
            )
          : html`<p>Spotify Connect is no longer active.</p>`;
      case "speakers":
        return speakersOverlay(
          this.hass,
          this.config.speakers,
          p.room,
          this.changeRoom,
          (id) => this.run(() => toggleGroup(this.hass, this.target, id)),
          this.setRoom,
          this.stepRoom,
          this.roomVolumes,
        );
      case "visualizers":
        return visualizerOverlay(preset, this.palette, (id) =>
          this.run(async () => {
            await selectPreset(
              this.hass,
              id,
              this.config.visualizer_select_entity,
            );
            this.close();
          }),
        );
      default:
        return html``;
    }
  }
  protected willUpdate() {
    if (!this.config || !this.hass) return;
    const p = this.state;
    if (
      p.mode === "spotify_connect" ||
      (this.fallback &&
        Date.now() - this.fallback.reportedAt > 30000 &&
        p.mode !== "sonos_local_queue")
    )
      this.fallback = undefined;
    this.updateArt(p);
    this.updateFeatures(p);
    this.updateTimeline(p);
    this.applyHostPalette();
  }
  private resetTimeline() {
    this.wasPlaying = false;
    this.lastPlaying = undefined;
    this.pausedPosition = undefined;
    this.resumeAnchor = undefined;
  }
  private rawMediaPosition(p: Playback) {
    return this.hass.states[p.transport]?.attributes.media_position ?? 0;
  }
  private anchoredPosition(p: Playback, now: number) {
    const anchor = this.resumeAnchor;
    if (!anchor || anchor.seed !== p.seed) return undefined;
    const elapsed = Math.max(0, (now - anchor.resumedAt) / 1000);
    const pos = anchor.position + elapsed;
    return p.duration > 0 ? Math.min(p.duration, pos) : pos;
  }
  private updateTimeline(p: Playback) {
    if (p.mode === "idle") {
      this.resetTimeline();
      return;
    }
    const now = Date.now();
    const rawPos = this.rawMediaPosition(p);
    if (p.playing) {
      if (
        !this.wasPlaying &&
        this.pausedPosition?.seed === p.seed &&
        p.position < this.pausedPosition.position - 1.5
      ) {
        this.resumeAnchor = {
          seed: p.seed,
          position: this.pausedPosition.position,
          resumedAt: now,
          rawPos,
        };
      }
      this.pausedPosition = undefined;
      if (this.resumeAnchor) {
        const anchored = this.anchoredPosition(p, now);
        if (
          anchored === undefined ||
          (rawPos > 0 && rawPos !== this.resumeAnchor.rawPos) ||
          p.position >= anchored - 1.5
        ) {
          this.resumeAnchor = undefined;
        }
      }
      const effective = this.anchoredPosition(p, now) ?? p.position;
      this.lastPlaying = { seed: p.seed, position: effective };
      this.wasPlaying = true;
      return;
    }
    this.wasPlaying = false;
    this.resumeAnchor = undefined;
    if (this.pausedPosition?.seed !== p.seed) {
      const held =
        this.lastPlaying?.seed === p.seed
          ? Math.max(p.position, this.lastPlaying.position)
          : p.position;
      this.pausedPosition = { seed: p.seed, position: held };
    } else if (p.position > this.pausedPosition.position) {
      this.pausedPosition = { seed: p.seed, position: p.position };
    }
  }
  render() {
    if (!this.config || !this.hass) return nothing;
    const p = this.state;
    const preset = presetId(this.hass, this.config.visualizer_select_entity);
    const {
      primary,
      secondary,
      glow,
      glowSecondary = neutral.glowSecondary!,
      tint = neutral.tint!,
      border = neutral.border!,
    } = this.palette;
    const feedback = html`${this.busy ? html`<p role="status">Working…</p>` : nothing}
    ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}`;
    return html`<ha-card
      style=${`--accent-primary:${primary};--accent-secondary:${secondary};--accent-glow:${glow};--accent-glow-secondary:${glowSecondary};--accent-tint:${tint};--accent-border:${border}`}
    >
      ${nowPlayingView(
        p,
        this.art,
        preset,
        this.palette,
        {
          open: this.open,
          volume: this.setGroup,
          stepVolume: this.stepGroup,
          artLoaded: this.handleArtLoad,
          command: (service, data) => {
            if (
              service === "media_previous_track" ||
              service === "media_next_track"
            )
              this.resetTimeline();
            return this.run(() =>
              command(this.hass, p.transport, service, data),
            );
          },
          seek: (position, commit) => {
            window.clearTimeout(this.seekTimer);
            this.seek = position;
            this.resumeAnchor = undefined;
            if (this.pausedPosition?.seed === p.seed)
              this.pausedPosition = { seed: p.seed, position };
            if (this.lastPlaying?.seed === p.seed)
              this.lastPlaying = { seed: p.seed, position };
            this.requestUpdate();
            if (commit) {
              void this.run(() =>
                command(this.hass, p.transport, "media_seek", {
                  seek_position: position,
                }),
              );
              this.seekTimer = window.setTimeout(() => {
                this.seek = undefined;
                this.requestUpdate();
              }, 1200);
            }
          },
        },
        this.seek ??
          (p.playing
            ? this.anchoredPosition(p, Date.now())
            : this.pausedPosition?.seed === p.seed
              ? this.pausedPosition.position
              : undefined),
        this.volume,
        this.audioFeatures,
      )}
      ${this.fallback?.coordinator === p.room.coordinator ? html`<p class="amber">Bounce failed · Using Sonos Local Queue</p>` : nothing}
      ${this.panel ? overlayShell(this.panel, html`${feedback}${this.overlay(p, preset)}`, this.close) : feedback}
    </ha-card>`;
  }
}
