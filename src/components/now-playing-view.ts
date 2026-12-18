import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import {
  mdiMagnify,
  mdiPlaylistMusic,
  mdiSpeakerMultiple,
  mdiWaveform,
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
} from "@mdi/js";
import type { Item } from "../types";
import type { Playback } from "../state/hybrid-store";
import type { TrackAudioFeatures } from "../state/audio-features";
import { isCrossOrigin } from "../state/color-extractor";
import type { VisualizerPalette } from "../visualizers/types";
import { idleView } from "./idle-view";
import { icon } from "./icons";

export type Panel = "search" | "queue" | "speakers" | "visualizers" | "sleep";
export interface Actions {
  open: (panel: Panel) => void;
  command: (service: string, data?: Record<string, unknown>) => void;
  seek: (position: number, commit: boolean) => void;
  volume: (value: number) => void;
  stepVolume: (delta: number) => void;
  mute: () => void;
  toggleKiosk: () => void;
  play: (uri: string) => void;
  artLoaded?: (image: HTMLImageElement) => void;
}
export interface NowPlayingOptions {
  suspended?: boolean;
  kiosk?: boolean;
  sleepSeconds?: number;
  quickPlay?: Item[];
}
const VOLUME_STEP = 0.05;
const clock = (seconds: number) => {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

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
    sleepSeconds = 0,
    quickPlay = [],
  } = options;
  const idle = p.mode === "idle";
  const connect = p.mode === "spotify_connect";
  const other = p.mode === "sonos_other";
  const count = p.room.ids.length;
  const status = idle
    ? p.unavailable
      ? "Unavailable"
      : "Idle"
    : connect
      ? "Spotify Connect"
      : other
        ? "Sonos"
        : "Sonos Local Queue";
  const repeat =
    p.repeat === "off" ? "all" : p.repeat === "all" ? "one" : "off";
  const value = volume ?? p.room.average;
  const effectiveVolume = volume ?? (p.room.levels.length ? p.room.average : 0.5);
  const muted = p.muted || (volume !== undefined && volume <= 0);
  const position = seek ?? p.position;
  const volumeDisabled = !p.room.levels.length;
  return html` <header>
      <h2>${idle ? "Ready to play" : "Now playing"}</h2>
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
        aria-label="Sleep timer"
        aria-pressed=${sleepSeconds > 0}
        @click=${() => a.open("sleep")}
      >
        ${icon(mdiTimerOutline)}
      </button>
      <button
        aria-label=${kiosk ? "Exit fullscreen" : "Fullscreen"}
        aria-pressed=${kiosk}
        @click=${() => a.toggleKiosk()}
      >
        ${icon(kiosk ? mdiFullscreenExit : mdiFullscreen)}
      </button>
      <span class="badge"
        >${other ? `Sonos · ${p.source}` : idle ? "Sonos" : "Spotify"}</span
      >
    </header>
    <div class="main">
      ${
        idle
          ? idleView(art, () => a.open("search"), p.unavailable, quickPlay, a.play)
          : html` <section class="metadata">
              <div class="cover">
                ${
                  art
                    ? html`<img
                        crossorigin=${isCrossOrigin(art) ? "anonymous" : nothing}
                        src=${art}
                        alt=""
                        @load=${(e: Event) => a.artLoaded?.(e.currentTarget as HTMLImageElement)}
                      />`
                    : icon(mdiMusic)
                }
              </div>
              <div>
                <h3 title=${p.title}>${p.title}</h3>
                <p>${p.subtitle}</p>
              </div>
            </section>`
      }
      <div class="visual">
        <button class="edge" @click=${() => a.open("visualizers")}>
          ${icon(mdiWaveform)}Audio visualizer
          <span>${p.playing ? (muted ? "Muted" : "Live") : idle ? "Idle" : "Paused"}</span>
        </button>
        <div class="screen">
          <sonos-visualizer-canvas
            .playing=${p.playing}
            .palette=${palette}
            .seed=${p.seed}
            .volume=${effectiveVolume}
            .muted=${muted}
            .position=${position}
            .features=${features}
            .preset=${preset}
            .suspended=${suspended}
          ></sonos-visualizer-canvas>
        </div>
        <button class="output" @click=${() => a.open("speakers")}>
          ${icon(mdiSpeakerMultiple)}
          <div>
            ${idle ? "Selected" : "Playing on"} ${p.label}<small
              >${count > 1 ? `Grouped · ${count} rooms` : "Sonos output"}</small
            >
          </div>
        </button>
      </div>
    </div>
    ${
      idle
        ? nothing
        : html` <div class="progress">
              <span>${clock(position)}</span>
              <input
                aria-label="Seek"
                aria-valuetext="${clock(position)} of ${clock(p.duration)}"
                type="range"
                min="0"
                max=${p.duration}
                ?disabled=${!p.duration}
                .value=${live(String(Math.floor(position)))}
                @input=${(e: Event) => a.seek((e.target as HTMLInputElement).valueAsNumber, false)}
                @change=${(e: Event) => a.seek((e.target as HTMLInputElement).valueAsNumber, true)}
              />
              <span>${clock(p.duration)}</span>
            </div>
            <div class="controls">
              <nav>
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
                  aria-valuetext="${Math.round(value * 100)}%"
                  type="range"
                  min="0"
                  max="100"
                  ?disabled=${volumeDisabled}
                  .value=${live(String(Math.round(value * 100)))}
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
            </div>`
    }
    <footer>
      <span class=${p.mode === "sonos_local_queue" ? "amber" : ""}
        >● ${status} · ${count} speaker${count === 1 ? "" : "s"}${sleepSeconds > 0 ? ` · Sleep ${clock(sleepSeconds)}` : ""}</span
      ><small>Home Assistant / Media</small>
    </footer>`;
}
