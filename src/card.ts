import { LitElement, html, nothing } from "lit";
import { mdiClose } from "@mdi/js";
import {
  validateConfig,
  type CardConfig,
  type Category,
  type Entity,
  type Hass,
  type Item,
  type Queue,
  type ThemeId,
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
  claimAutoRotate,
  clearAutoRotateClaim,
  clearAutoRotateClaimIfMatching,
  clearBeatOffset,
  clearRoomTheme,
  migrateBeatOffset,
  presetId,
  readBeatOffset,
  readRecentPlaylists,
  readRoomTheme,
  readSleepEnds,
  recordRecentPlaylist,
  saveBeatOffset,
  saveRoomTheme,
  saveSleepEnds,
  selectPreset,
  selectTheme,
  themeId,
  upgradeAutoRotateClaim,
} from "./state/preferences";
import { nextPresetId } from "./visualizers/registry";
import {
  computeBeatOffsetFromTaps,
  normalizeBeatOffset,
  nudgeBeatOffset,
  resolveTrackBpm,
} from "./visualizers/beat-sync";
import { ensureDarkTechnicalFonts } from "./themes/fonts";
import { KioskController } from "./controllers/kiosk-controller";
import { MediaEnrichmentController } from "./controllers/media-enrichment-controller";
import { icon } from "./components/icons";
import { nowPlayingView, type Panel } from "./components/now-playing-view";
import { overlayShell } from "./components/overlays/overlay-shell";
import { searchOverlay } from "./components/overlays/search-overlay";
import { speakersOverlay } from "./components/overlays/speakers-overlay";
import { appearanceOverlay } from "./components/overlays/appearance-overlay";
import { queueOverlay } from "./components/overlays/queue-overlay";
import { sleepOverlay } from "./components/overlays/sleep-overlay";

const VOLUME_TOLERANCE = 0.015;
const VOLUME_HOLD_MS = 1500;
const SEEK_HOLD_MS = 3000;
const SEEK_DEBOUNCE_MS = 150;
const SEEK_TOLERANCE_S = 1.5;
const METADATA_REFRESH_COOLDOWN_MS = 5000;
const IDLE_CHECK_TICKS = 15;
const QUICK_PLAY_PER_CATEGORY = 4;
const QUICK_PLAY_PLAYLIST_LIMIT = 8;
const QUICK_PLAY_TTL_MS = 5 * 60 * 1000;
const BUSY_DELAY_MS = 350;
const ERROR_AUTO_DISMISS_MS = 8000;
const BEAT_TAP_TIMEOUT_MS = 4000;
const BEAT_TAP_WINDOW = 8;

interface TrackIdentity {
  trackId?: string;
  fallbackKey?: string;
}

function isSameTrackIdentity(
  prev: TrackIdentity | undefined,
  curr: TrackIdentity,
): boolean {
  if (!prev) return false;
  if (prev.trackId && curr.trackId) return prev.trackId === curr.trackId;
  return Boolean(
    prev.fallbackKey && curr.fallbackKey && prev.fallbackKey === curr.fallbackKey,
  );
}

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
  private seekCommitTimer?: number;
  private lastSeekCommit = 0;
  private roomTimers = new Map<string, number>();
  private roomHoldTimers = new Map<string, number>();
  private roomVolumes = new Map<string, number>();
  private volume?: number;
  private panel?: Panel;
  private returnFocus: HTMLElement | null = null;
  private menuOpen = false;
  private locks = new Map<string, number>();
  private lockSeq = 0;
  private activeActions = 0;
  private showBusy = false;
  private busyTimer?: number;
  private session = 0;
  private roomVersion = 0;
  private error = "";
  private errorTimer?: number;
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
  private quickPlay: Item[] = [];
  private recentPlaylists: Item[] = [];
  private quickPlayLoadedAt = 0;
  private quickPlayLoading = false;
  private sleepEnds = new Map<string, number>();
  private themeOverride?: ThemeId;
  private lastThemeHelperEntity?: Entity;
  private hasSeenThemeHelper = false;
  private activeTheme: ThemeId = "album";
  private roomThemeMode = false;
  private presetOverride?: string;
  private lastPresetHelperEntity?: Entity;
  private hasSeenPresetHelper = false;
  private lastAutoRotateTrack?: TrackIdentity;
  private activeTrack?: TrackIdentity;
  private beatTapTrack?: string;
  private beatTapPositions: number[] = [];
  private beatTapBpm?: number;
  private lastBeatTapAt = 0;
  private kiosk = new KioskController(this, () => {
    if (this.panel) this.close();
    this.menuOpen = false;
  });
  private media = new MediaEnrichmentController(this);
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

  static getConfigElement() {
    return document.createElement("spotify-sonos-card-editor");
  }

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
    this.clearBusy();
    this.clearError();
    this.menuOpen = false;
    this.close();
    this.clearInput();
    this.media.clear();
    this.config = config;
    this.target = config.default_speaker;
    this.fallback = undefined;
    this.snapshot = undefined;
    this.spotifyCache = undefined;
    this.quickPlay = [];
    this.recentPlaylists = readRecentPlaylists();
    this.quickPlayLoadedAt = 0;
    this.quickPlayLoading = false;
    this.sleepEnds = readSleepEnds();
    this.themeOverride = undefined;
    this.lastThemeHelperEntity = undefined;
    this.hasSeenThemeHelper = false;
    this.roomThemeMode = false;
    this.presetOverride = undefined;
    this.lastPresetHelperEntity = undefined;
    this.hasSeenPresetHelper = false;
    this.lastAutoRotateTrack = undefined;
    this.activeTrack = undefined;
    this.metadataRefresh.clear();
    this.pendingMetadataTitle = undefined;
    this.resetBeatTaps();
    this.resetTimeline();
    this.requestUpdate();
  }

  connectedCallback() {
    super.connectedCallback();
    this.requestUpdate();
    window.clearInterval(this.timer);
    this.tickCount = 0;
    document.removeEventListener("keydown", this.handleKeyDown);
    document.addEventListener("keydown", this.handleKeyDown);
    document.removeEventListener("pointerdown", this.handlePointerDown);
    document.addEventListener("pointerdown", this.handlePointerDown);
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
    this.clearBusy();
    this.clearError();
    this.menuOpen = false;
    this.quickPlayLoading = false;
    window.clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener("keydown", this.handleKeyDown);
    document.removeEventListener("pointerdown", this.handlePointerDown);
    this.clearInput();
    this.snapshot = undefined;
    this.close();
    super.disconnectedCallback();
  }

  protected override shouldUpdate(changed: Map<PropertyKey, unknown>): boolean {
    if (changed.size !== 1 || !changed.has("hass") || !this.config) return true;
    const prev = changed.get("hass") as Hass | undefined;
    if (!prev || !this.hass || prev.states === this.hass.states) return true;
    const watched = new Set<string>([
      this.config.spotifyplus_entity,
      this.target,
      ...this.config.speakers.map((s) => s.entity_id),
    ]);
    if (this.config.visualizer_select_entity) {
      watched.add(this.config.visualizer_select_entity);
    }
    if (this.config.theme_select_entity) {
      watched.add(this.config.theme_select_entity);
    }
    for (const src of [prev, this.hass]) {
      const members = src.states[this.target]?.attributes.group_members;
      if (members) for (const m of members) watched.add(m);
      const coord = members?.[0];
      const coordMembers = coord ? src.states[coord]?.attributes.group_members : undefined;
      if (coordMembers) for (const m of coordMembers) watched.add(m);
    }
    for (const id of watched) {
      if (prev.states[id] !== this.hass.states[id]) return true;
    }
    return false;
  }

  private clearBusy() {
    window.clearTimeout(this.busyTimer);
    this.busyTimer = undefined;
    this.showBusy = false;
  }

  private clearError() {
    window.clearTimeout(this.errorTimer);
    this.errorTimer = undefined;
    this.error = "";
  }

  private dismissError = () => {
    if (!this.error) return;
    this.clearError();
    this.requestUpdate();
  };

  private toggleMenu = () => {
    this.menuOpen = !this.menuOpen;
    this.requestUpdate();
  };

  private closeMenu = () => {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    this.requestUpdate();
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.menuOpen) return;
    const wrap = this.renderRoot?.querySelector(".more-wrap");
    if (wrap && e.composedPath().includes(wrap)) return;
    this.closeMenu();
  };

  private clearInput() {
    window.clearTimeout(this.seekTimer);
    this.seekTimer = undefined;
    window.clearTimeout(this.seekCommitTimer);
    this.seekCommitTimer = undefined;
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
      saveSleepEnds(this.sleepEnds, now);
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
      saveSleepEnds(this.sleepEnds);
      this.close();
    });

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (this.menuOpen) {
      this.closeMenu();
      return;
    }
    if (this.kiosk.active && !this.panel) {
      this.kiosk.exit();
    }
  };

  private fail(error: unknown) {
    window.clearTimeout(this.errorTimer);
    this.error =
      error instanceof Error
        ? error.message
        : String(
            (error as { message?: string })?.message ??
              "Home Assistant action failed.",
          );
    const session = this.session;
    this.errorTimer = window.setTimeout(() => {
      this.errorTimer = undefined;
      if (this.session === session && this.error) {
        this.error = "";
        this.requestUpdate();
      }
    }, ERROR_AUTO_DISMISS_MS);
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
    if (this.activeActions === 1) {
      window.clearTimeout(this.busyTimer);
      this.busyTimer = window.setTimeout(() => {
        this.busyTimer = undefined;
        if (this.session === session && this.activeActions > 0) {
          this.showBusy = true;
          this.requestUpdate();
        }
      }, BUSY_DELAY_MS);
    }
    const hadError = !!this.error;
    this.error = "";
    if (hadError) this.requestUpdate();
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
        if (this.activeActions === 0) this.clearBusy();
        this.requestUpdate();
      }
    }
  }

  private close = () => {
    const dialog = this.renderRoot?.querySelector("dialog");
    if (dialog?.open) dialog.close();
    const hadMenu = this.menuOpen;
    this.menuOpen = false;
    const returnFocus = this.returnFocus;
    this.returnFocus = null;
    if (!this.panel && this.confirm === undefined && !this.error && !hadMenu) return;
    this.panel = undefined;
    this.confirm = undefined;
    this.clearError();
    this.revision++;
    this.polling = false;
    this.loading = false;
    window.clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    this.requestUpdate();
    if (returnFocus?.isConnected) {
      returnFocus.focus();
    }
  };

  private open = (panel: Panel) => {
    const active = (this.renderRoot as ShadowRoot | null)?.activeElement;
    const opener =
      active instanceof HTMLElement && !active.closest("dialog")
        ? active
        : this.returnFocus;
    this.close();
    this.returnFocus = opener;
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
      if (panel === "search" && !this.kiosk.isTouchDevice()) {
        this.renderRoot
          .querySelector<HTMLInputElement>('input[type="search"]')
          ?.focus();
      }
    });
  };

  private search = (query: string, category: Category, immediate = false) => {
    window.clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    const revision = ++this.revision;
    const session = this.session;
    this.clearError();
    this.query = query;
    this.category = category;
    this.results = [];
    this.loading = !!query.trim();
    this.requestUpdate();
    if (!this.loading) return;
    const execute = async () => {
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
    };
    if (immediate) {
      void execute();
    } else {
      this.searchTimer = window.setTimeout(execute, 350);
    }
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
      this.media.clear();
      this.target = id;
      this.snapshot = undefined;
      this.themeOverride = undefined;
      this.roomThemeMode = false;
      this.lastAutoRotateTrack = undefined;
      this.activeTrack = undefined;
      this.metadataRefresh.clear();
      this.pendingMetadataTitle = undefined;
      this.resetBeatTaps();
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

  private resetBeatTaps() {
    this.beatTapTrack = undefined;
    this.beatTapPositions = [];
    this.beatTapBpm = undefined;
    this.lastBeatTapAt = 0;
  }

  private beatTrackKey(p: Playback): string | undefined {
    if (p.mode === "idle") return undefined;
    if (p.trackId) return p.trackId;
    if (
      this.activeTrack?.trackId &&
      p.fallbackTrackKey &&
      this.activeTrack.fallbackKey === p.fallbackTrackKey
    ) {
      return this.activeTrack.trackId;
    }
    return p.fallbackTrackKey;
  }

  private syncBeatTrack(p: Playback) {
    if (p.mode === "idle" || (!p.trackId && !p.fallbackTrackKey)) {
      this.activeTrack = undefined;
      this.resetBeatTaps();
      return;
    }
    const curr: TrackIdentity = {
      trackId: p.trackId,
      fallbackKey: p.fallbackTrackKey,
    };
    if (isSameTrackIdentity(this.activeTrack, curr)) {
      const prev = this.activeTrack!;
      if (!prev.trackId && curr.trackId && prev.fallbackKey) {
        migrateBeatOffset(prev.fallbackKey, curr.trackId);
        if (this.beatTapTrack === prev.fallbackKey) {
          this.beatTapTrack = curr.trackId;
        }
      }
      this.activeTrack = {
        trackId: curr.trackId ?? prev.trackId,
        fallbackKey: curr.fallbackKey ?? prev.fallbackKey,
      };
    } else {
      this.activeTrack = curr;
      this.resetBeatTaps();
    }

    const key = this.beatTrackKey(p);
    if (
      key &&
      this.beatTapTrack === key &&
      this.beatTapPositions.length > 0 &&
      this.beatTapBpm !== undefined
    ) {
      const bpm = resolveTrackBpm(p.seed, this.media.audioFeatures);
      if (Math.abs(bpm - this.beatTapBpm) > 1e-6) {
        this.beatTapBpm = bpm;
        const recomputed = computeBeatOffsetFromTaps(this.beatTapPositions, bpm);
        if (recomputed !== null) {
          saveBeatOffset(key, recomputed);
        }
      }
    }
  }

  private currentPosition(p: Playback, now: number): number {
    return (
      this.seek ??
      (p.playing
        ? this.anchoredPosition(p, now)
        : this.pausedPosition?.seed === p.seed
          ? this.pausedPosition.position
          : undefined) ??
      p.position
    );
  }

  private tapBeatSync = () => {
    if (!this.hass || !this.config) return;
    const now = Date.now();
    const p = this.computeState(now);
    const key = this.beatTrackKey(p);
    if (!key || !p.playing) return;
    if (
      this.beatTapTrack !== key ||
      (this.lastBeatTapAt > 0 && now - this.lastBeatTapAt > BEAT_TAP_TIMEOUT_MS)
    ) {
      this.beatTapTrack = key;
      this.beatTapPositions = [];
    }
    this.lastBeatTapAt = now;
    this.beatTapPositions = [
      ...this.beatTapPositions.slice(-(BEAT_TAP_WINDOW - 1)),
      this.currentPosition(p, now),
    ];
    const bpm = resolveTrackBpm(p.seed, this.media.audioFeatures);
    this.beatTapBpm = bpm;
    const offset = computeBeatOffsetFromTaps(this.beatTapPositions, bpm);
    if (offset !== null) {
      saveBeatOffset(key, offset);
    }
    this.requestUpdate();
  };

  private nudgeBeatSync = (deltaSeconds: number) => {
    if (!this.hass || !this.config) return;
    const p = this.snapshot ?? this.computeState(Date.now());
    const key = this.beatTrackKey(p);
    if (!key) return;
    this.resetBeatTaps();
    const bpm = resolveTrackBpm(p.seed, this.media.audioFeatures);
    const next = nudgeBeatOffset(readBeatOffset(key), deltaSeconds, bpm);
    saveBeatOffset(key, next);
    this.requestUpdate();
  };

  private setBeatSyncOffset = (offsetSeconds: number) => {
    if (!this.hass || !this.config) return;
    const p = this.snapshot ?? this.computeState(Date.now());
    const key = this.beatTrackKey(p);
    if (!key) return;
    this.resetBeatTaps();
    const bpm = resolveTrackBpm(p.seed, this.media.audioFeatures);
    const next = normalizeBeatOffset(offsetSeconds, bpm);
    saveBeatOffset(key, next);
    this.requestUpdate();
  };

  private resetBeatSync = () => {
    if (!this.hass || !this.config) return;
    const p = this.snapshot ?? this.computeState(Date.now());
    const key = this.beatTrackKey(p);
    this.resetBeatTaps();
    if (key) clearBeatOffset(key);
    this.requestUpdate();
  };

  private resolvePreset(): string {
    const helper = this.config.visualizer_select_entity;
    const helperEntity = helper ? this.hass.states[helper] : undefined;
    if (helper) {
      if (
        this.hasSeenPresetHelper &&
        helperEntity !== this.lastPresetHelperEntity
      ) {
        this.presetOverride = undefined;
      }
      this.hasSeenPresetHelper = true;
      this.lastPresetHelperEntity = helperEntity;
    }
    if (this.presetOverride) return this.presetOverride;
    return presetId(this.hass, helper, this.config.visualizer_preset);
  }

  private maybeAutoRotatePreset(p: Playback) {
    if (!this.config.visualizer_auto_rotate) return;
    const helper = this.config.visualizer_select_entity;
    const scope = helper ? `helper:${helper}` : "local";
    if (p.mode === "idle") {
      this.lastAutoRotateTrack = undefined;
      clearAutoRotateClaim(scope, p.room.coordinator);
      return;
    }
    const curr: TrackIdentity = {
      trackId: p.trackId,
      fallbackKey: p.fallbackTrackKey,
    };
    if (!curr.trackId && !curr.fallbackKey) return;
    if (!this.lastAutoRotateTrack) {
      this.lastAutoRotateTrack = curr;
      clearAutoRotateClaim(scope, p.room.coordinator, curr);
      return;
    }
    if (isSameTrackIdentity(this.lastAutoRotateTrack, curr)) {
      this.lastAutoRotateTrack = {
        trackId: curr.trackId ?? this.lastAutoRotateTrack.trackId,
        fallbackKey: curr.fallbackKey ?? this.lastAutoRotateTrack.fallbackKey,
      };
      upgradeAutoRotateClaim(
        scope,
        p.room.coordinator,
        this.lastAutoRotateTrack,
      );
      return;
    }
    this.lastAutoRotateTrack = curr;
    const claim = claimAutoRotate(scope, p.room.coordinator, curr, () =>
      nextPresetId(this.resolvePreset()),
    );
    if (!claim.claimed) return;
    const next = claim.preset;
    const session = this.session;
    if (helper) {
      this.presetOverride = next;
    }
    void selectPreset(this.hass, next, helper, !helper).catch(() => {
      if (helper) {
        clearAutoRotateClaimIfMatching(scope, p.room.coordinator, curr);
      }
      if (this.session === session && this.presetOverride === next) {
        this.presetOverride = undefined;
        this.requestUpdate();
      }
    });
  }

  private resolveTheme(): ThemeId {
    const helper = this.config.theme_select_entity;
    const helperEntity = helper ? this.hass.states[helper] : undefined;
    if (helper) {
      if (
        this.hasSeenThemeHelper &&
        helperEntity !== this.lastThemeHelperEntity
      ) {
        this.themeOverride = undefined;
      }
      this.hasSeenThemeHelper = true;
      this.lastThemeHelperEntity = helperEntity;
    }
    const roomEntity =
      this.config.per_room_theme === false ? undefined : this.target;
    if (this.themeOverride && (!roomEntity || !readRoomTheme(roomEntity))) {
      return this.themeOverride;
    }
    return themeId(this.hass, helper, this.config.theme, roomEntity);
  }

  private overlay(p: Playback, preset: string, theme: ThemeId) {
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
          this.quickPlayLoading,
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
      case "appearance": {
        const beatKey = this.beatTrackKey(p);
        const bpm = resolveTrackBpm(p.seed, this.media.audioFeatures);
        const offsetSeconds = beatKey ? readBeatOffset(beatKey) : 0;
        const tapCount =
          beatKey && this.beatTapTrack === beatKey
            ? this.beatTapPositions.length
            : 0;
        const perRoomAllowed = this.config.per_room_theme !== false;
        const lockedToRoom = this.config.per_room_theme === true;
        const hasRoomOverride = perRoomAllowed && !!readRoomTheme(this.target);
        const savePerRoom =
          lockedToRoom || (perRoomAllowed && (this.roomThemeMode || hasRoomOverride));
        const roomLabel =
          this.config.speakers.find((s) => s.entity_id === this.target)?.label ??
          p.label;
        return appearanceOverlay(
          theme,
          preset,
          this.media.palette,
          (id) => {
            if (savePerRoom) {
              saveRoomTheme(this.target, id);
              this.themeOverride = undefined;
              this.requestUpdate();
              return;
            }
            const session = this.session;
            const themeHelper = this.config.theme_select_entity;
            return this.run(
              "theme",
              async () => {
                if (themeHelper) {
                  this.themeOverride = id;
                  this.requestUpdate();
                }
                try {
                  await selectTheme(this.hass, id, themeHelper, !themeHelper);
                } catch (e) {
                  if (
                    this.session === session &&
                    this.themeOverride === id &&
                    themeHelper
                  ) {
                    this.themeOverride = undefined;
                  }
                  throw e;
                }
              },
              false,
            );
          },
          (id) => {
            const session = this.session;
            const presetHelper = this.config.visualizer_select_entity;
            return this.run(
              "preset",
              async () => {
                if (presetHelper) {
                  this.presetOverride = id;
                  this.requestUpdate();
                }
                try {
                  await selectPreset(this.hass, id, presetHelper, !presetHelper);
                  if (this.session === session) this.close();
                } catch (e) {
                  if (
                    this.session === session &&
                    this.presetOverride === id
                  ) {
                    this.presetOverride = undefined;
                  }
                  throw e;
                }
              },
              false,
            );
          },
          {
            enabled: !!beatKey,
            playing: p.playing,
            bpm,
            offsetSeconds,
            tapCount,
            onTap: this.tapBeatSync,
            onNudge: this.nudgeBeatSync,
            onSetOffset: this.setBeatSyncOffset,
            onReset: this.resetBeatSync,
          },
          perRoomAllowed
            ? {
                roomLabel,
                enabled: savePerRoom,
                hasOverride: hasRoomOverride,
                lockedToRoom,
                onToggle: (enabled) => {
                  this.roomThemeMode = enabled;
                  if (enabled) {
                    saveRoomTheme(this.target, this.activeTheme);
                    this.themeOverride = undefined;
                  } else {
                    clearRoomTheme(this.target);
                    this.themeOverride = undefined;
                  }
                  this.requestUpdate();
                },
                onClear: () => {
                  clearRoomTheme(this.target);
                  this.themeOverride = undefined;
                  this.requestUpdate();
                },
              }
            : undefined,
          !!this.config.visualizer_auto_rotate,
        );
      }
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
    if (p.mode === "idle") {
      window.clearTimeout(this.seekTimer);
      this.seekTimer = undefined;
      window.clearTimeout(this.seekCommitTimer);
      this.seekCommitTimer = undefined;
      this.seeking = false;
      this.seek = undefined;
      this.seekSeed = undefined;
    } else if (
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
    if (this.config && this.hass) {
      this.activeTheme = this.resolveTheme();
    }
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
    if (this.panel === "queue" && p.mode !== "spotify_connect") {
      this.queue = undefined;
      this.nextPoll = 0;
    }
    this.reconcilePendingInputs(p);
    this.media.update(p, this.config.audio_features_lookup !== false);
    this.syncBeatTrack(p);
    this.maybeAutoRotatePreset(p);
    this.updateTimeline(p);
    void this.maybeRefreshMetadata(p, now);
    if (p.mode === "idle" && !p.unavailable) this.ensureQuickPlay();
  }

  protected override updated() {
    if (!this.config || !this.hass) return;
    if (this.dataset.theme !== this.activeTheme) {
      this.dataset.theme = this.activeTheme;
    }
    if (this.activeTheme === "dark-technical") {
      ensureDarkTechnicalFonts();
    }
  }

  private resetTimeline() {
    this.wasPlaying = false;
    this.lastPlaying = undefined;
    this.pausedPosition = undefined;
    this.resumeAnchor = undefined;
    window.clearTimeout(this.seekCommitTimer);
    this.seekCommitTimer = undefined;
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
    const status = active && this.showBusy ? "Working…" : "";
    const error = active && this.error ? this.error : "";
    const visible = !!(status || error);
    return html`<div class=${`feedback${visible ? " visible" : ""}`}><p role="status">${status || nothing}</p><p role="alert">${error ? html`<span>${error}</span><button class="alert-dismiss" aria-label="Dismiss error" @click=${this.dismissError}>${icon(mdiClose)}</button>` : nothing}</p></div>`;
  }

  private commitSeek(position: number, target: string, roomVersion: number) {
    this.lastSeekCommit = Date.now();
    void this.run(null, async () => {
      try {
        await command(this.hass, target, "media_seek", {
          seek_position: position,
        });
      } catch (e) {
        if (this.roomVersion === roomVersion && this.seek === position) {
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

  render() {
    if (!this.config || !this.hass) return nothing;
    const now = Date.now();
    const p = this.snapshot ?? this.computeState(now);
    const preset = this.resolvePreset();
    const theme = this.activeTheme;
    const beatKey = this.beatTrackKey(p);
    const beatOffset = beatKey ? readBeatOffset(beatKey) : 0;
    return html`<ha-card
      data-theme=${theme}
      class=${this.kiosk.active ? "kiosk" : nothing}
    >
      ${nowPlayingView(
        p,
        this.media.displayArt,
        preset,
        this.media.palette,
        {
          open: this.open,
          volume: this.setGroup,
          stepVolume: this.stepGroup,
          mute: this.toggleGroupMute,
          toggleKiosk: this.kiosk.toggle,
          toggleMenu: this.toggleMenu,
          closeMenu: this.closeMenu,
          play: this.play,
          artLoaded: this.media.handleArtLoad,
          artError: this.media.handleArtError,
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
            window.clearTimeout(this.seekCommitTimer);
            this.seekCommitTimer = undefined;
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
              const seed = p.seed;
              const elapsed = Date.now() - this.lastSeekCommit;
              if (elapsed >= SEEK_DEBOUNCE_MS) {
                this.commitSeek(position, target, roomVersion);
              } else {
                this.seekCommitTimer = window.setTimeout(() => {
                  this.seekCommitTimer = undefined;
                  if (
                    this.roomVersion === roomVersion &&
                    this.seekSeed === seed &&
                    this.seek === position
                  ) {
                    this.commitSeek(position, target, roomVersion);
                  }
                }, SEEK_DEBOUNCE_MS - elapsed);
              }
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
        this.media.audioFeatures,
        {
          suspended: !!this.panel,
          kiosk: this.kiosk.active,
          menuOpen: this.menuOpen,
          sleepSeconds: this.getSleepSeconds(p.room.coordinator, now),
          quickPlay: this.quickPlay,
          theme,
          beatOffset,
        },
      )}
      <div class="toast-stack">
        ${this.fallback?.coordinator === p.room.coordinator ? html`<p class="amber">Bounce failed · Using Sonos Local Queue</p>` : nothing}
        ${this.feedbackRegion(!this.panel)}
      </div>
      ${this.panel ? overlayShell(this.panel, html`${this.feedbackRegion(true)}${this.overlay(p, preset, theme)}`, this.close) : nothing}
    </ha-card>`;
  }
}
