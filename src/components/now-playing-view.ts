import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import {
  mdiMagnify,
  mdiPlaylistMusic,
  mdiSpeakerMultiple,
  mdiPalette,
  mdiMusic,
  mdiPlay,
  mdiPause,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiShuffle,
  mdiRepeat,
  mdiRepeatOnce,
  mdiVolumeHigh,
  mdiVolumeOff,
  mdiFullscreen,
  mdiFullscreenExit,
  mdiTimerOutline,
  mdiMinus,
  mdiPlus,
  mdiDotsVertical,
} from "@mdi/js";
import type { Item, ThemeId } from "../types";
import type { Playback } from "../state/hybrid-store";
import type { TrackAudioFeatures } from "../state/audio-features";
import type { VisualizerPalette } from "../visualizers/types";
import { idleView } from "./idle-view";
import { icon } from "./icons";
import { formatClock } from "./format";

export type Panel = "search" | "queue" | "speakers" | "appearance" | "sleep";
export interface Actions {
  open: (panel: Panel) => void;
  command: (service: string, data?: Record<string, unknown>) => void;
  seek: (position: number, commit: boolean) => void;
  volume: (value: number) => void;
  stepVolume: (delta: number) => void;
  mute: () => void;
  toggleKiosk: () => void;
  toggleMenu?: () => void;
  closeMenu?: () => void;
  play: (uri: string, item?: Item) => void;
  artLoaded?: (image: HTMLImageElement) => void;
  artError?: (src?: string) => void;
}
export interface NowPlayingOptions {
  suspended?: boolean;
  kiosk?: boolean;
  menuOpen?: boolean;
  sleepSeconds?: number;
  quickPlay?: Item[];
  theme?: ThemeId;
  beatOffset?: number;
}
const VOLUME_STEP = 0.05;

export function nowPlayingView(
  p: Playback,
  art: string | undefined,
  preset: string,
  palette: VisualizerPalette,
  a: Actions,
  seek?: number,
  volume?: number,
  features: TrackAudioFeatures | null = null,
  options: NowPlayingOptions = {},
) {
  const {
    suspended = false,
    kiosk = false,
    menuOpen = false,
    sleepSeconds = 0,
    quickPlay = [],
    theme = "album",
    beatOffset = 0,
  } = options;
  const idle = p.mode === "idle";
  const connect = p.mode === "spotify_connect";
  const other = p.mode === "sonos_other";
  const fallback = p.mode === "sonos_local_queue";
  const count = p.room.ids.length;
  const repeat =
    p.repeat === "off" ? "all" : p.repeat === "all" ? "one" : "off";
  const value = volume ?? p.room.average;
  const effectiveVolume = volume ?? (p.room.levels.length ? p.room.average : 0.5);
  const muted = p.muted || (volume !== undefined && volume <= 0);
  const position = seek ?? p.position;
  const volumeDisabled = !p.room.levels.length;
  const seekPct =
    p.duration > 0
      ? Math.max(0, Math.min(100, (position / p.duration) * 100))
      : 0;
  const volPct = Math.max(0, Math.min(100, Math.round(value * 100)));
  const badgeState = idle
    ? p.unavailable
      ? " unavailable"
      : " idle"
    : other
      ? " other"
      : fallback
        ? " amber"
        : " spotify";
  const sourceLabel = idle
    ? p.unavailable
      ? "Unavailable"
      : "Sonos"
    : other
      ? `Sonos · ${p.source}`
      : fallback
        ? "Local Queue"
        : "Spotify";
  return html` <div class="viz-bg" aria-hidden="true">
      <sonos-visualizer-canvas
        .playing=${p.playing}
        .palette=${palette}
        .seed=${p.seed}
        .volume=${effectiveVolume}
        .muted=${muted}
        .position=${position}
        .beatOffset=${beatOffset}
        .features=${features}
        .preset=${preset}
        .theme=${theme}
        .suspended=${suspended}
        .background=${true}
      ></sonos-visualizer-canvas>
    </div>
    <div class="scrim" aria-hidden="true"></div>
    <header class="card-header">
      <span class=${`badge${badgeState}`} title=${sourceLabel}
        ><span class="dot"></span><span class="badge-label">${sourceLabel}</span></span
      >
      <div class="actions">
        <button aria-label="Search Spotify" @click=${() => a.open("search")}>
          ${icon(mdiMagnify)}
        </button>
        <button
          aria-label="Up next"
          ?disabled=${!connect}
          @click=${() => a.open("queue")}
        >
          ${icon(mdiPlaylistMusic)}
        </button>
        <button
          class="secondary-action"
          aria-label="Appearance"
          title="Appearance"
          @click=${() => a.open("appearance")}
        >
          ${icon(mdiPalette)}
        </button>
        <button
          class="speakers-btn"
          aria-label="Speakers & groups"
          @click=${() => a.open("speakers")}
        >
          ${icon(mdiSpeakerMultiple)}<span class="btn-label">${p.label}</span
          >${count > 1 ? html`<span class="count-badge">${count}</span>` : nothing}
        </button>
        <button
          class="secondary-action"
          aria-label="Sleep timer"
          aria-pressed=${sleepSeconds > 0}
          @click=${() => a.open("sleep")}
        >
          ${icon(mdiTimerOutline)}${sleepSeconds > 0 ? html`<span class="sleep-label">${formatClock(sleepSeconds)}</span>` : nothing}
        </button>
        <button
          class="secondary-action"
          aria-label=${kiosk ? "Exit fullscreen" : "Fullscreen"}
          aria-pressed=${kiosk}
          @click=${() => a.toggleKiosk()}
        >
          ${icon(kiosk ? mdiFullscreenExit : mdiFullscreen)}
        </button>
        <div class="more-wrap">
          <button
            class="more-btn"
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded=${menuOpen}
            @click=${() => a.toggleMenu?.()}
          >
            ${icon(mdiDotsVertical)}${sleepSeconds > 0 || kiosk ? html`<span class="more-dot" aria-hidden="true"></span>` : nothing}
          </button>
          ${
            menuOpen
              ? html`<div class="more-menu" role="menu">
                  <button
                    role="menuitem"
                    @click=${() => {
                      a.closeMenu?.();
                      a.open("appearance");
                    }}
                  >
                    ${icon(mdiPalette)}Appearance
                  </button>
                  <button
                    role="menuitem"
                    @click=${() => {
                      a.closeMenu?.();
                      a.open("sleep");
                    }}
                  >
                    ${icon(mdiTimerOutline)}Sleep timer${sleepSeconds > 0 ? html` <span class="sleep-label">· ${formatClock(sleepSeconds)}</span>` : nothing}
                  </button>
                  <button
                    role="menuitem"
                    @click=${() => {
                      a.closeMenu?.();
                      a.toggleKiosk();
                    }}
                  >
                    ${icon(kiosk ? mdiFullscreenExit : mdiFullscreen)}${kiosk ? "Exit fullscreen" : "Fullscreen"}
                  </button>
                </div>`
              : nothing
          }
        </div>
      </div>
    </header>
    <div class="main">
      ${
        idle
          ? idleView(art, () => a.open("search"), p.unavailable, quickPlay, a.play, a.artError)
          : html` <section class="metadata">
              <div class="cover">
                ${
                  art
                    ? html`<img
                        src=${art}
                        alt=""
                        @load=${(e: Event) => a.artLoaded?.(e.currentTarget as HTMLImageElement)}
                        @error=${(e: Event) => a.artError?.((e.currentTarget as HTMLImageElement).getAttribute("src") ?? undefined)}
                      />`
                    : icon(mdiMusic)
                }
              </div>
              <div class="track-meta">
                <h2 title=${p.title}>${p.title}</h2>
                <p title=${p.subtitle}>${p.subtitle}</p>
              </div>
            </section>`
      }
    </div>
    ${
      idle
        ? nothing
        : html` <div class="dock">
            <div class="progress">
              <span>${formatClock(position)}</span>
              <input
                aria-label="Seek"
                aria-valuetext="${formatClock(position)} of ${formatClock(p.duration)}"
                type="range"
                min="0"
                max=${p.duration}
                ?disabled=${!p.duration}
                style=${`--pct:${seekPct}%`}
                .value=${live(String(Math.floor(position)))}
                @input=${(e: Event) => a.seek((e.target as HTMLInputElement).valueAsNumber, false)}
                @change=${(e: Event) => a.seek((e.target as HTMLInputElement).valueAsNumber, true)}
              />
              <span>${formatClock(p.duration)}</span>
            </div>
            <div class="controls">
              <nav aria-label="Playback controls">
                <button
                  aria-label="Shuffle"
                  ?disabled=${other}
                  aria-pressed=${p.shuffle}
                  @click=${() => a.command("shuffle_set", { shuffle: !p.shuffle })}
                >
                  ${icon(mdiShuffle)}
                </button>
                <button
                  aria-label="Previous"
                  @click=${() => a.command("media_previous_track")}
                >
                  ${icon(mdiSkipPrevious)}
                </button>
                <button
                  class="primary play"
                  aria-label=${p.playing ? "Pause" : "Play"}
                  @click=${() => a.command("media_play_pause")}
                >
                  ${icon(p.playing ? mdiPause : mdiPlay)}
                </button>
                <button
                  aria-label="Next"
                  @click=${() => a.command("media_next_track")}
                >
                  ${icon(mdiSkipNext)}
                </button>
                <button
                  aria-label=${`Repeat: ${p.repeat}`}
                  aria-pressed=${p.repeat !== "off"}
                  ?disabled=${other}
                  @click=${() => a.command("repeat_set", { repeat })}
                >
                  ${icon(p.repeat === "one" ? mdiRepeatOnce : mdiRepeat)}
                </button>
              </nav>
              <div class="volume">
                <button
                  class="mute-btn"
                  aria-label=${muted ? "Unmute" : "Mute"}
                  aria-pressed=${muted}
                  ?disabled=${volumeDisabled}
                  @click=${() => a.mute()}
                >
                  ${icon(muted ? mdiVolumeOff : mdiVolumeHigh)}
                </button>
                <button
                  class="vol-step"
                  aria-label="Volume down"
                  ?disabled=${volumeDisabled || value <= 0}
                  @click=${() => a.stepVolume(-VOLUME_STEP)}
                >
                  ${icon(mdiMinus)}
                </button>
                <input
                  aria-label="Group volume"
                  aria-valuetext="${volPct}%"
                  type="range"
                  min="0"
                  max="100"
                  ?disabled=${volumeDisabled}
                  style=${`--pct:${volPct}%`}
                  .value=${live(String(volPct))}
                  @input=${(e: Event) => a.volume((e.target as HTMLInputElement).valueAsNumber / 100)}
                />
                <button
                  class="vol-step"
                  aria-label="Volume up"
                  ?disabled=${volumeDisabled || value >= 1}
                  @click=${() => a.stepVolume(VOLUME_STEP)}
                >
                  ${icon(mdiPlus)}
                </button>
              </div>
            </div>
          </div>`
    }`;
}
