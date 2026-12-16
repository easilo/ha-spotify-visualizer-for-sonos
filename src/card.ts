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
import { extractPalette, pink } from "./state/color-extractor";
import { presetId, read, save, selectPreset } from "./state/preferences";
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
  private locked = read("locked") === "true";
  private art?: string;
  private colorKey = "";
  private palette = pink;

  setConfig(config: CardConfig) {
    validateConfig(config);
    this.close();
    this.clearInput();
    this.config = config;
    this.target = config.default_speaker;
    this.fallback = undefined;
    this.art = undefined;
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
    this.close();
    super.disconnectedCallback();
  }
  private clearInput() {
    window.clearTimeout(this.seekTimer);
    this.roomTimers.forEach((timer) => window.clearTimeout(timer));
    this.roomTimers.clear();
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
  private updateArt(p: Playback) {
    if (p.art || p.mode !== "idle") this.art = p.art;
    const src = this.art;
    const alternate = p.alternateArt;
    const key =
      this.locked || !src ? "" : JSON.stringify([src, alternate, p.seed]);
    if (key === this.colorKey) return;
    this.colorKey = key;
    if (!key || !src) {
      this.palette = pink;
      return;
    }
    void extractPalette(src).then(async (palette) => {
      if (this.colorKey !== key) return;
      if (palette === pink && alternate && alternate !== src)
        palette = await extractPalette(alternate);
      if (this.colorKey !== key) return;
      this.palette = palette;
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
      this.close();
    });
  private setRoom = (id: string, level: number) => {
    window.clearTimeout(this.roomTimers.get(id));
    this.roomTimers.set(
      id,
      window.setTimeout(async () => {
        this.roomTimers.delete(id);
        try {
          await setVolume(this.hass, id, level);
        } catch (e) {
          this.fail(e);
        }
      }, 120),
    );
  };
  private setGroup = (value: number) => {
    this.volume = value;
    this.requestUpdate();
    window.clearTimeout(this.volumeTimer);
    const coordinator = this.state.room.coordinator;
    this.volumeTimer = window.setTimeout(async () => {
      try {
        if (this.state.room.coordinator === coordinator)
          await setGroupVolume(this.hass, this.target, value);
      } catch (e) {
        this.fail(e);
      } finally {
        if (this.volume === value) {
          this.volume = undefined;
          this.requestUpdate();
        }
      }
    }, 120);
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
        );
      case "visualizers":
        return visualizerOverlay(
          preset,
          this.palette,
          this.locked,
          () => {
            this.locked = !this.locked;
            save("locked", String(this.locked));
            this.requestUpdate();
          },
          (id) =>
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
  }
  render() {
    if (!this.config || !this.hass) return nothing;
    const p = this.state;
    const preset = presetId(this.hass, this.config.visualizer_select_entity);
    const { primary, secondary, glow } = this.palette;
    const feedback = html`${this.busy ? html`<p role="status">Working…</p>` : nothing}
    ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}`;
    return html`<ha-card
      style=${`--accent-primary:${primary};--accent-secondary:${secondary};--accent-glow:${glow}`}
    >
      ${nowPlayingView(
        p,
        this.art,
        preset,
        this.palette,
        {
          open: this.open,
          volume: this.setGroup,
          command: (service, data) =>
            this.run(() => command(this.hass, p.transport, service, data)),
          seek: (position, commit) => {
            window.clearTimeout(this.seekTimer);
            this.seek = position;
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
        this.seek,
        this.volume,
      )}
      ${this.fallback?.coordinator === p.room.coordinator ? html`<p class="amber">Bounce failed · Using Sonos Local Queue</p>` : nothing}
      ${this.panel ? overlayShell(this.panel, html`${feedback}${this.overlay(p, preset)}`, this.close) : feedback}
    </ha-card>`;
  }
}
