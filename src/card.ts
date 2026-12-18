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
  group,
  groupAll,
  setGroupVolume,
  setMute,
  setSleepTimer,
  setVolume,
  toggleGroup,
  unjoinAll,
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
import {
  presetId,
  readRecentPlaylists,
  recordRecentPlaylist,
  selectPreset,
} from "./state/preferences";
import { nowPlayingView, type Panel } from "./components/now-playing-view";
import { overlayShell } from "./components/overlays/overlay-shell";
import { searchOverlay } from "./components/overlays/search-overlay";
import { speakersOverlay } from "./components/overlays/speakers-overlay";
import { visualizerOverlay } from "./components/overlays/visualizer-overlay";
import { queueOverlay } from "./components/overlays/queue-overlay";
import { sleepOverlay } from "./components/overlays/sleep-overlay";

const VOLUME_TOLERANCE = 0.015;
const VOLUME_HOLD_MS = 1500;
const SEEK_HOLD_MS = 3000;
const SEEK_TOLERANCE_S = 1.5;
const METADATA_REFRESH_COOLDOWN_MS = 5000;
const IDLE_CHECK_TICKS = 15;
const QUICK_PLAY_PER_CATEGORY = 4;
const QUICK_PLAY_PLAYLIST_LIMIT = 8;
const QUICK_PLAY_TTL_MS = 5 * 60 * 1000;

type WebkitFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export class SpotifySonosCard extends LitElement {
  static styles = styles;
  static properties = { hass: { attribute: false } };
  declare hass: Hass;

  private config!: CardConfig;
  private target = "";
  private fallback?: { coordinator: string; reportedAt: number };
  private timer?: number;
  private tickCount = 0;
  private searchTimer?: number;
  private seek?: number;
  private seekSeed?: string;
  private seeking = false;
  private seekTimer?: number;
  private roomTimers = new Map<string, number>();
  private roomHoldTimers = new Map<string, number>();
  private roomVolumes = new Map<string, number>();
  private volume?: number;
  private panel?: Panel;
  private locks = new Map<string, number>();
  private lockSeq = 0;
  private activeActions = 0;
  private session = 0;
  private roomVersion = 0;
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
  private colorLoading = false;
  private artAbort?: AbortController;
  private palette = neutral;
  private featureTrackId = "";
  private audioFeatures: TrackAudioFeatures | null = null;
  private featureAbort?: AbortController;
  private quickPlay: Item[] = [];
  private recentPlaylists: Item[] = [];
  private quickPlayLoadedAt = 0;
  private quickPlayLoading = false;
  private sleepEnds = new Map<string, number>();
  private kiosk = false;
  private nativeFullscreen = false;
  private fullscreenToken = 0;
  private snapshot?: Playback;
  private spotifyCache?: {
    hass: Hass;
    config: CardConfig;
    service: SpotifyService;
  };
  private metadataRefresh = new Map<string, number>();
  private pendingMetadataTitle?: string;
  private wasPlaying = false;
  private lastPlaying?: { seed: string; position: number };
  private pausedPosition?: { seed: string; position: number };
  private resumeAnchor?: {
    seed: string;
    position: number;
    resumedAt: number;
    rawUpdated: string;
  };

  static getStubConfig(): CardConfig {
    return {
      type: "custom:spotify-sonos-card",
      spotifyplus_entity: "media_player.spotifyplus",
      default_speaker: "media_player.living_room",
      speakers: [
        {
          entity_id: "media_player.living_room",
          spotify_name: "Living Room",
          label: "Living Room",
        },
      ],
    };
  }

  getCardSize() {
    return 9;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: 6, min_rows: 5 };
  }

  setConfig(config: CardConfig) {
    validateConfig(config);
    this.session++;
    this.roomVersion++;
    this.locks.clear();
    this.activeActions = 0;
    this.close();
    this.clearInput();
    this.clearFeatures();
    this.clearArt();
    this.applyHostPalette();
    this.config = config;
    this.target = config.default_speaker;
    this.fallback = undefined;
    this.snapshot = undefined;
    this.spotifyCache = undefined;
    this.quickPlay = [];
    this.recentPlaylists = readRecentPlaylists();
    this.quickPlayLoadedAt = 0;
    this.quickPlayLoading = false;
    this.sleepEnds.clear();
    this.metadataRefresh.clear();
    this.pendingMetadataTitle = undefined;
    this.resetTimeline();
    this.requestUpdate();
  }

  connectedCallback() {
    super.connectedCallback();
    this.requestUpdate();
    window.clearInterval(this.timer);
    this.tickCount = 0;
    document.removeEventListener("fullscreenchange", this.handleFullscreenChange);
    document.addEventListener("fullscreenchange", this.handleFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", this.handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", this.handleFullscreenChange);
    document.removeEventListener("keydown", this.handleKeyDown);
    document.addEventListener("keydown", this.handleKeyDown);
    this.timer = window.setInterval(() => {
      if (document.hidden || !this.hass || !this.config) return;
      this.tickCount++;
      const now = Date.now();
      const p = this.snapshot ?? this.computeState(now);
      const sleepTick = this.sleepEnds.has(p.room.coordinator);
      if (
        p.playing ||
        this.panel === "queue" ||
        sleepTick ||
        (p.mode !== "idle" && this.tickCount % IDLE_CHECK_TICKS === 0)
      ) {
        this.requestUpdate();
      }
      if (this.panel === "queue" && now >= this.nextPoll) {
        void this.refreshQueue();
      }
    }, 1000);
  }

  disconnectedCallback() {
    this.session++;
    this.roomVersion++;
    this.locks.clear();
    this.activeActions = 0;
    this.quickPlayLoading = false;
    window.clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener("fullscreenchange", this.handleFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", this.handleFullscreenChange);
    document.removeEventListener("keydown", this.handleKeyDown);
    this.exitKiosk();
    this.clearInput();
    this.clearFeatures();
    this.clearArt();
    this.applyHostPalette();
    this.snapshot = undefined;
    this.close();
    super.disconnectedCallback();
  }

  private get busy() {
    return this.activeActions > 0;
  }

  private clearFeatures() {
    this.featureAbort?.abort();
    this.featureAbort = undefined;
    this.featureTrackId = "";
    this.audioFeatures = null;
  }

  private clearArt() {
    this.artAbort?.abort();
    this.artAbort = undefined;
    this.art = undefined;
    this.colorKey = "";
    this.colorExtracted = false;
    this.colorLoading = false;
    this.palette = neutral;
  }

  private clearInput() {
    window.clearTimeout(this.seekTimer);
    this.seekTimer = undefined;
    this.seeking = false;
    this.seek = undefined;
    this.seekSeed = undefined;
    this.roomTimers.forEach((timer) => window.clearTimeout(timer));
    this.roomTimers.clear();
    this.roomHoldTimers.forEach((timer) => window.clearTimeout(timer));
    this.roomHoldTimers.clear();
    this.roomVolumes.clear();
    this.volume = undefined;
  }

  private get spotify() {
    if (
      this.spotifyCache &&
      this.spotifyCache.hass === this.hass &&
      this.spotifyCache.config === this.config
    ) {
      return this.spotifyCache.service;
    }
    const service = new SpotifyService(this.hass, this.config);
    this.spotifyCache = { hass: this.hass, config: this.config, service };
    return service;
  }

  private computeState(now: number) {
    const id = group(this.hass, this.target).coordinator;
    // Allow Sonos and SpotifyPlus time to publish their first states after a bounce.
    const grace = Math.max(30, this.config.poll_interval_seconds ?? 15) * 1000;
    const forced =
      this.fallback?.coordinator === id &&
      now - this.fallback.reportedAt < grace;
    return playback(this.hass, this.config, this.target, now, forced);
  }

  private get state() {
    return this.computeState(Date.now());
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
        this.requestUpdate();
      },
      () => {
        if (this.colorKey !== key) return;
        this.artAbort = undefined;
        this.colorLoading = false;
      },
    );
  }

  private handleArtLoad = (image: HTMLImageElement) => {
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
        this.requestUpdate();
      },
      () => {
        if (this.colorKey !== key) return;
        this.colorLoading = false;
      },
    );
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
    void fetchAudioFeatures(nextId, controller.signal).then(
      (features) => {
        if (this.featureTrackId !== nextId || controller.signal.aborted) return;
        this.featureAbort = undefined;
        this.audioFeatures = features;
        this.requestUpdate();
      },
      () => {
        if (this.featureTrackId !== nextId) return;
        this.featureAbort = undefined;
      },
    );
  }

  private mergeRecentPlaylists(remote: Item[]): Item[] {
    const local = readRecentPlaylists();
    const seen = new Set<string>();
    const out: Item[] = [];
    for (const entry of [...local, ...remote]) {
      if (!entry.uri || seen.has(entry.uri)) continue;
      seen.add(entry.uri);
      out.push(entry);
      if (out.length >= QUICK_PLAY_PLAYLIST_LIMIT) break;
    }
    return out;
  }

  private ensureQuickPlay(force = false) {
    if (this.quickPlayLoading || !this.hass || !this.config) return;
    if (
      !force &&
      this.quickPlayLoadedAt > 0 &&
      Date.now() - this.quickPlayLoadedAt < QUICK_PLAY_TTL_MS
    ) {
      return;
    }
    this.quickPlayLoading = true;
    const session = this.session;
    const service = this.spotify;
    void service
      .fetchQuickPlay(QUICK_PLAY_PER_CATEGORY, QUICK_PLAY_PLAYLIST_LIMIT)
      .then(
        ({ favorites, recent, recentPlaylists, ok }) => {
          if (this.session !== session) return;
          const seen = new Set<string>();
          const combined: Item[] = [];
          for (const entry of [...favorites, ...recent]) {
            if (seen.has(entry.uri)) continue;
            seen.add(entry.uri);
            combined.push(entry);
          }
          if (ok) {
            this.quickPlay = combined;
            this.recentPlaylists = this.mergeRecentPlaylists(recentPlaylists);
            this.quickPlayLoadedAt = Date.now();
          } else {
            this.recentPlaylists = readRecentPlaylists();
          }
          this.quickPlayLoading = false;
          this.requestUpdate();
        },
        () => {
          if (this.session !== session) return;
          this.recentPlaylists = readRecentPlaylists();
          this.quickPlayLoading = false;
        },
      );
  }

  private async maybeRefreshMetadata(p: Playback, now: number) {
    const title = p.needsMetadataRefresh ? p.title.trim().toLowerCase() : undefined;
    if (this.pendingMetadataTitle === title) return;
    this.pendingMetadataTitle = title;
    if (!title) return;
    for (const [key, at] of this.metadataRefresh) {
      if (now - at >= METADATA_REFRESH_COOLDOWN_MS) this.metadataRefresh.delete(key);
    }
    if (this.metadataRefresh.has(title)) return;
    this.metadataRefresh.set(title, now);
    try {
      await this.hass.callService("homeassistant", "update_entity", {
        entity_id: this.config.spotifyplus_entity,
      });
    } catch {
      // Normal SpotifyPlus polling will still refresh the track.
    }
  }

  private getSleepSeconds(coordinator: string, now: number) {
    const end = this.sleepEnds.get(coordinator);
    if (end === undefined) return 0;
    const remaining = Math.ceil((end - now) / 1000);
    if (remaining <= 0) {
      this.sleepEnds.delete(coordinator);
      return 0;
    }
    return remaining;
  }

  private setSleep = (seconds: number | null) =>
    this.run("sleep", async () => {
      const roomVersion = this.roomVersion;
      const target = this.target;
      const coordinator = group(this.hass, target).coordinator;
      await setSleepTimer(this.hass, target, seconds);
      if (this.roomVersion !== roomVersion) return;
      if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
        this.sleepEnds.delete(coordinator);
      } else {
        this.sleepEnds.set(
          coordinator,
          Date.now() + Math.round(seconds) * 1000,
        );
      }
      this.close();
    });

  private isTouchDevice(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(pointer: coarse)")?.matches ?? false)
    );
  }

  private setKiosk(active: boolean) {
    const changed = this.kiosk !== active;
    this.kiosk = active;
    this.toggleAttribute("kiosk", active);
    if (changed) this.requestUpdate();
  }

  private get ownsFullscreen() {
    // HA nests cards in shadow roots. Document.fullscreenElement can be an ancestor.
    const root = this.getRootNode() as
      | (Document & { webkitFullscreenElement?: Element | null })
      | (ShadowRoot & { webkitFullscreenElement?: Element | null });
    const doc = document as WebkitFullscreenDocument;
    return (
      root.fullscreenElement === this ||
      root.webkitFullscreenElement === this ||
      doc.fullscreenElement === this ||
      doc.webkitFullscreenElement === this
    );
  }

  private blurActiveInput() {
    const active = (this.renderRoot as ShadowRoot | null)?.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  private exitNativeFullscreen() {
    const doc = document as WebkitFullscreenDocument;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    if (typeof exit !== "function") return;
    try {
      void Promise.resolve(exit.call(doc)).catch(() => {});
    } catch {
      /* Ignore fullscreen exit errors. */
    }
  }

  private exitKiosk() {
    this.fullscreenToken++;
    const hadNative = this.nativeFullscreen || this.ownsFullscreen;
    this.nativeFullscreen = false;
    this.blurActiveInput();
    if (this.panel) this.close();
    this.setKiosk(false);
    if (hadNative) this.exitNativeFullscreen();
  }

  private toggleKiosk = () => {
    if (this.kiosk) {
      this.exitKiosk();
      return;
    }
    const token = ++this.fullscreenToken;
    this.setKiosk(true);
    // Use CSS-only kiosk on touch devices to avoid WebView soft-keyboard lockups.
    if (this.isTouchDevice()) return;
    const el = this as unknown as WebkitFullscreenElement;
    const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (typeof request === "function") {
      try {
        void Promise.resolve(request.call(el)).then(
          () => {
            if (this.fullscreenToken !== token || !this.kiosk) {
              this.exitNativeFullscreen();
              return;
            }
            this.nativeFullscreen = true;
          },
          () => {
            /* Keep CSS kiosk fallback when fullscreen is denied. */
          },
        );
      } catch {
        /* Keep CSS kiosk fallback when fullscreen is unavailable. */
      }
    }
  };

  private handleFullscreenChange = () => {
    if (this.nativeFullscreen && !this.ownsFullscreen) {
      this.nativeFullscreen = false;
      this.blurActiveInput();
      if (this.kiosk) this.setKiosk(false);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.kiosk && !this.panel) {
      this.exitKiosk();
    }
  };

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

  private async run(
    scope: string | null,
    action: () => Promise<unknown>,
    roomScoped = true,
  ) {
    if (scope && this.locks.has(scope)) return;
    const session = this.session;
    const roomVersion = this.roomVersion;
    const lockId = ++this.lockSeq;
    if (scope) this.locks.set(scope, lockId);
    this.activeActions++;
    this.error = "";
    this.requestUpdate();
    try {
      await action();
    } catch (e) {
      if (
        this.session === session &&
        (!roomScoped || this.roomVersion === roomVersion)
      ) {
        this.fail(e);
      }
    } finally {
      if (this.session === session) {
        if (scope && this.locks.get(scope) === lockId) {
          this.locks.delete(scope);
        }
        this.activeActions = Math.max(0, this.activeActions - 1);
        this.requestUpdate();
      }
    }
  }

  private close = () => {
    const dialog = this.renderRoot?.querySelector("dialog");
    if (dialog?.open) dialog.close();
    if (!this.panel && this.confirm === undefined && !this.error) return;
    this.panel = undefined;
    this.confirm = undefined;
    this.error = "";
    this.revision++;
    this.polling = false;
    this.loading = false;
    window.clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    this.requestUpdate();
  };

  private open = (panel: Panel) => {
    this.close();
    this.panel = panel;
    if (panel === "queue") {
      this.queue = undefined;
      this.nextPoll = 0;
      void this.refreshQueue();
    }
    if (panel === "search") {
      this.query = "";
      this.results = [];
      this.added.clear();
      this.ensureQuickPlay();
    }
    this.requestUpdate();
    void this.updateComplete.then(() => {
      if (!this.isConnected || this.panel !== panel) return;
      const dialog = this.renderRoot.querySelector("dialog");
      if (dialog && !dialog.open) {
        try {
          dialog.showModal();
        } catch {
          this.close();
          return;
        }
      }
      if (panel === "search" && !this.isTouchDevice()) {
        this.renderRoot
          .querySelector<HTMLInputElement>('input[type="search"]')
          ?.focus();
      }
    });
  };

  private search = (query: string, category: Category) => {
    window.clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    const revision = ++this.revision;
    const session = this.session;
    this.error = "";
    this.query = query;
    this.category = category;
    this.results = [];
    this.loading = !!query.trim();
    this.requestUpdate();
    if (!this.loading) return;
    this.searchTimer = window.setTimeout(async () => {
      this.searchTimer = undefined;
      try {
        const results = await this.spotify.search(category, query.trim());
        if (this.session === session && revision === this.revision) {
          this.results = results;
        }
      } catch (e) {
        if (this.session === session && revision === this.revision) {
          this.fail(e);
        }
      } finally {
        if (this.session === session && revision === this.revision) {
          this.loading = false;
          this.requestUpdate();
        }
      }
    }, 350);
  };

  private get queueMutationLocked() {
    return (
      this.locks.has("play") ||
      this.locks.has("skip") ||
      Array.from(this.locks.keys()).some((key) => key.startsWith("add:")) ||
      this.locks.has("group")
    );
  }

  private async refreshQueue() {
    if (
      this.polling ||
      this.confirm ||
      this.queueMutationLocked ||
      this.state.mode !== "spotify_connect"
    ) {
      return;
    }
    const revision = this.revision;
    const session = this.session;
    const roomVersion = this.roomVersion;
    this.polling = true;
    try {
      const queue = await this.spotify.queue();
      if (
        this.session === session &&
        this.roomVersion === roomVersion &&
        revision === this.revision &&
        !this.confirm &&
        !this.queueMutationLocked
      ) {
        this.queue = queue;
        this.error = "";
      }
    } catch (e) {
      if (
        this.session === session &&
        this.roomVersion === roomVersion &&
        revision === this.revision
      ) {
        this.fail(e);
      }
    } finally {
      if (
        this.session === session &&
        this.roomVersion === roomVersion &&
        revision === this.revision
      ) {
        this.polling = false;
        this.nextPoll =
          Date.now() + (this.config.poll_interval_seconds ?? 15) * 1000;
        this.requestUpdate();
      }
    }
  }

  private play = (uri: string, item?: Item) =>
    this.run("play", async () => {
      const roomVersion = this.roomVersion;
      const target = this.target;
      const id = group(this.hass, target).coordinator;
      const revision = this.revision;
      const mode = await this.spotify.play(target, uri);
      if (this.roomVersion !== roomVersion) return;
      if (item && uri.startsWith("spotify:playlist:")) {
        recordRecentPlaylist(item);
        this.recentPlaylists = this.mergeRecentPlaylists(this.recentPlaylists);
      }
      this.fallback =
        mode === "sonos_local_queue"
          ? { coordinator: id, reportedAt: Date.now() }
          : undefined;
      if (revision === this.revision) this.close();
    });

  private skip = (position: number) => {
    if (position > 5) {
      this.confirm = position;
      this.requestUpdate();
      return;
    }
    if (this.confirm !== undefined) {
      this.confirm = undefined;
      this.requestUpdate();
    }
    const roomVersion = this.roomVersion;
    const revision = this.revision;
    const id = this.state.room.coordinator;
    void this.run("skip", async () => {
      this.resetTimeline();
      for (let i = 0; i < position; i++) {
        if (i) await new Promise((resolve) => window.setTimeout(resolve, 350));
        if (
          this.roomVersion !== roomVersion ||
          revision !== this.revision ||
          this.state.room.coordinator !== id ||
          this.state.mode !== "spotify_connect"
        ) {
          return;
        }
        await command(this.hass, this.state.transport, "media_next_track");
      }
      if (this.roomVersion === roomVersion && revision === this.revision) {
        this.close();
      }
    });
  };

  private changeRoom = (id: string) =>
    this.run("group", async () => {
      const session = this.session;
      const roomVersion = this.roomVersion;
      const current = this.state;
      if (
        current.mode === "spotify_connect" &&
        !current.room.ids.includes(id)
      ) {
        await this.spotify.transfer(id);
      }
      if (this.session !== session || this.roomVersion !== roomVersion) return;
      this.roomVersion++;
      this.locks.delete("play");
      for (const key of this.locks.keys()) {
        if (key.startsWith("add:")) this.locks.delete(key);
      }
      this.locks.delete("skip");
      this.locks.delete("sleep");
      this.clearInput();
      this.clearFeatures();
      this.clearArt();
      this.applyHostPalette();
      this.target = id;
      this.snapshot = undefined;
      this.metadataRefresh.clear();
      this.pendingMetadataTitle = undefined;
      this.resetTimeline();
      this.close();
    });

  private clearVolume(id: string) {
    window.clearTimeout(this.roomTimers.get(id));
    window.clearTimeout(this.roomHoldTimers.get(id));
    this.roomTimers.delete(id);
    this.roomHoldTimers.delete(id);
    if (id === "group") this.volume = undefined;
    else this.roomVolumes.delete(id);
  }

  private scheduleVolume(id: string, value: number) {
    const level = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
    const target = this.target;
    const coordinator = group(this.hass, target).coordinator;
    this.clearVolume(id);
    if (id === "group") this.volume = level;
    else this.roomVolumes.set(id, level);
    this.requestUpdate();

    const release = () => {
      this.clearVolume(id);
      this.requestUpdate();
    };
    const timer = window.setTimeout(async () => {
      this.roomTimers.delete(id);
      if (id === "group" && group(this.hass, target).coordinator !== coordinator) {
        release();
        return;
      }
      // Bound the optimistic value even if a service promise never resolves.
      const hold = window.setTimeout(release, VOLUME_HOLD_MS);
      this.roomHoldTimers.set(id, hold);
      try {
        if (id === "group") await setGroupVolume(this.hass, target, level);
        else await setVolume(this.hass, id, level);
        if (this.roomHoldTimers.get(id) === hold) this.requestUpdate();
      } catch (e) {
        if (this.roomHoldTimers.get(id) !== hold) return;
        release();
        this.fail(e);
      }
    }, 120);
    this.roomTimers.set(id, timer);
  }

  private setRoom = (id: string, level: number) => this.scheduleVolume(id, level);

  private stepRoom = (id: string, delta: number) => {
    const current =
      this.roomVolumes.get(id) ?? this.hass.states[id]?.attributes.volume_level;
    if (current !== undefined) this.setRoom(id, current + delta);
  };

  private setGroup = (value: number) => this.scheduleVolume("group", value);

  private stepGroup = (delta: number) => {
    const room = this.state.room;
    if (!room.levels.length) return;
    this.setGroup((this.volume ?? room.average) + delta);
  };

  private toggleGroupMute = () => {
    const current = this.state;
    const muted =
      current.muted || (this.volume !== undefined && this.volume <= 0);
    return this.run(null, () => setMute(this.hass, current.room.ids, !muted));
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
          (uri) => {
            const roomVersion = this.roomVersion;
            const revision = this.revision;
            const target = this.target;
            return this.run(`add:${uri}`, async () => {
              await this.spotify.add(target, uri);
              if (
                this.roomVersion === roomVersion &&
                this.revision === revision
              ) {
                this.added.add(uri);
              }
            });
          },
          this.quickPlay,
          this.recentPlaylists,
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
          (id) => this.run("group", () => toggleGroup(this.hass, this.target, id)),
          this.setRoom,
          this.stepRoom,
          this.roomVolumes,
          (id, muted) => this.run(null, () => setMute(this.hass, id, muted)),
          () =>
            this.run("group", () =>
              groupAll(
                this.hass,
                this.target,
                this.config.speakers.map((s) => s.entity_id),
              ),
            ),
          () => this.run("group", () => unjoinAll(this.hass, this.target)),
        );
      case "visualizers":
        return visualizerOverlay(preset, this.palette, (id) => {
          const session = this.session;
          return this.run(
            "preset",
            async () => {
              await selectPreset(
                this.hass,
                id,
                this.config.visualizer_select_entity,
              );
              if (this.session === session) this.close();
            },
            false,
          );
        });
      case "sleep":
        return sleepOverlay(
          this.setSleep,
          this.getSleepSeconds(p.room.coordinator, Date.now()),
        );
      default:
        return html``;
    }
  }

  private reconcilePendingInputs(p: Playback) {
    if (
      this.volume !== undefined &&
      this.roomHoldTimers.has("group") &&
      p.room.levels.length &&
      Math.abs(p.room.average - this.volume) <= VOLUME_TOLERANCE
    ) {
      this.clearVolume("group");
    }
    for (const [id, pending] of this.roomVolumes) {
      if (!this.roomHoldTimers.has(id)) continue;
      const current = this.hass.states[id]?.attributes.volume_level;
      if (
        typeof current === "number" &&
        Math.abs(current - pending) <= VOLUME_TOLERANCE
      ) {
        this.clearVolume(id);
      }
    }
    if (
      this.seek !== undefined &&
      !this.seeking &&
      (this.seekSeed !== p.seed ||
        Math.abs(p.position - this.seek) <= SEEK_TOLERANCE_S)
    ) {
      window.clearTimeout(this.seekTimer);
      this.seekTimer = undefined;
      this.seek = undefined;
      this.seekSeed = undefined;
    }
  }

  protected willUpdate() {
    if (!this.isConnected || !this.config || !this.hass) {
      this.snapshot = undefined;
      return;
    }
    const now = Date.now();
    const p = this.computeState(now);
    this.snapshot = p;
    if (
      p.mode === "spotify_connect" ||
      (this.fallback &&
        now - this.fallback.reportedAt > 30000 &&
        p.mode !== "sonos_local_queue")
    ) {
      this.fallback = undefined;
    }
    this.reconcilePendingInputs(p);
    this.updateArt(p);
    this.updateFeatures(p);
    this.updateTimeline(p);
    void this.maybeRefreshMetadata(p, now);
    if (p.mode === "idle" && !p.unavailable) this.ensureQuickPlay();
    this.applyHostPalette();
  }

  private resetTimeline() {
    this.wasPlaying = false;
    this.lastPlaying = undefined;
    this.pausedPosition = undefined;
    this.resumeAnchor = undefined;
    if (!this.seeking) {
      window.clearTimeout(this.seekTimer);
      this.seekTimer = undefined;
      this.seek = undefined;
      this.seekSeed = undefined;
    }
  }

  private anchoredPosition(p: Playback, now: number) {
    const anchor = this.resumeAnchor;
    if (!anchor || anchor.seed !== p.seed) return undefined;
    const elapsed = Math.max(0, (now - anchor.resumedAt) / 1000);
    const pos = anchor.position + elapsed;
    return p.duration > 0 ? Math.min(p.duration, pos) : pos;
  }

  private updateTimeline(p: Playback) {
    if (this.seeking) return;
    if (p.mode === "idle") {
      this.resetTimeline();
      return;
    }
    const now = Date.now();
    const rawPos = p.rawPosition;
    const rawUpdated = p.positionUpdatedAt ?? "";
    if (p.playing) {
      if (
        !this.wasPlaying &&
        rawPos <= 0 &&
        this.pausedPosition?.seed === p.seed &&
        p.position < this.pausedPosition.position - 1.5
      ) {
        this.resumeAnchor = {
          seed: p.seed,
          position: this.pausedPosition.position,
          resumedAt: now,
          rawUpdated,
        };
      }
      this.pausedPosition = undefined;
      if (this.resumeAnchor) {
        const anchored = this.anchoredPosition(p, now);
        if (
          anchored === undefined ||
          rawPos > 0 ||
          (rawUpdated !== "" && rawUpdated !== this.resumeAnchor.rawUpdated) ||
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
    if (rawPos > 0) {
      this.pausedPosition = { seed: p.seed, position: p.position };
    } else if (this.pausedPosition?.seed !== p.seed) {
      const held =
        this.lastPlaying?.seed === p.seed
          ? this.lastPlaying.position
          : p.position;
      this.pausedPosition = { seed: p.seed, position: held };
    }
  }

  private feedbackRegion(active: boolean) {
    return html`<div class="feedback"><p role="status">${active && this.busy ? "Working…" : nothing}</p><p role="alert">${active && this.error ? this.error : nothing}</p></div>`;
  }

  render() {
    if (!this.config || !this.hass) return nothing;
    const now = Date.now();
    const p = this.snapshot ?? this.computeState(now);
    const preset = presetId(this.hass, this.config.visualizer_select_entity);
    return html`<ha-card class=${this.kiosk ? "kiosk" : nothing}>
      ${nowPlayingView(
        p,
        this.art,
        preset,
        this.palette,
        {
          open: this.open,
          volume: this.setGroup,
          stepVolume: this.stepGroup,
          mute: this.toggleGroupMute,
          toggleKiosk: this.toggleKiosk,
          play: this.play,
          artLoaded: this.handleArtLoad,
          command: (service, data) => {
            const target = p.transport;
            return this.run(null, () => {
              if (
                service === "media_previous_track" ||
                service === "media_next_track"
              ) {
                this.resetTimeline();
              }
              return command(this.hass, target, service, data);
            });
          },
          seek: (position, commit) => {
            window.clearTimeout(this.seekTimer);
            this.seekTimer = undefined;
            this.seeking = !commit;
            this.seek = position;
            this.seekSeed = p.seed;
            this.resumeAnchor = undefined;
            if (this.pausedPosition?.seed === p.seed)
              this.pausedPosition = { seed: p.seed, position };
            if (this.lastPlaying?.seed === p.seed)
              this.lastPlaying = { seed: p.seed, position };
            this.requestUpdate();
            if (commit) {
              const roomVersion = this.roomVersion;
              const target = p.transport;
              void this.run(null, async () => {
                try {
                  await command(this.hass, target, "media_seek", {
                    seek_position: position,
                  });
                } catch (e) {
                  if (
                    this.roomVersion === roomVersion &&
                    this.seek === position
                  ) {
                    window.clearTimeout(this.seekTimer);
                    this.seekTimer = undefined;
                    this.seek = undefined;
                    this.seekSeed = undefined;
                  }
                  throw e;
                }
              });
              this.seekTimer = window.setTimeout(() => {
                this.seekTimer = undefined;
                if (this.roomVersion === roomVersion && this.seek === position) {
                  this.seek = undefined;
                  this.seekSeed = undefined;
                  this.requestUpdate();
                }
              }, SEEK_HOLD_MS);
            }
          },
        },
        this.seek ??
          (p.playing
            ? this.anchoredPosition(p, now)
            : this.pausedPosition?.seed === p.seed
              ? this.pausedPosition.position
              : undefined),
        this.volume,
        this.audioFeatures,
        {
          suspended: !!this.panel,
          kiosk: this.kiosk,
          sleepSeconds: this.getSleepSeconds(p.room.coordinator, now),
          quickPlay: this.quickPlay,
        },
      )}
      ${this.fallback?.coordinator === p.room.coordinator ? html`<p class="amber">Bounce failed · Using Sonos Local Queue</p>` : nothing}
      ${this.feedbackRegion(!this.panel)}
      ${this.panel ? overlayShell(this.panel, html`${this.feedbackRegion(true)}${this.overlay(p, preset)}`, this.close) : nothing}
    </ha-card>`;
  }
}
