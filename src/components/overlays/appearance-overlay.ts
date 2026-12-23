import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import type { ThemeId } from "../../themes/registry";
import { themes } from "../../themes/registry";
import type { VisualizerPalette } from "../../visualizers/types";
import { presets } from "../../visualizers/registry";
import {
  BEAT_SLIDER_STEP_MS,
  beatSliderBoundsMs,
  formatBeatOffsetMs,
} from "../../visualizers/beat-sync";

export interface BeatSyncControls {
  enabled: boolean;
  playing: boolean;
  bpm: number;
  offsetSeconds: number;
  tapCount: number;
  onTap: () => void;
  onNudge: (deltaSeconds: number) => void;
  onSetOffset: (offsetSeconds: number) => void;
  onReset: () => void;
}

export interface RoomThemeControls {
  roomLabel: string;
  enabled: boolean;
  hasOverride: boolean;
  lockedToRoom: boolean;
  onToggle: (enabled: boolean) => void;
  onClear: () => void;
}

const NUDGE_STEP_MS = 25;

export function appearanceOverlay(
  theme: ThemeId,
  preset: string,
  palette: VisualizerPalette,
  onSelectTheme: (id: ThemeId) => void,
  onSelectPreset: (id: string) => void,
  beatSync?: BeatSyncControls,
  roomTheme?: RoomThemeControls,
  autoRotate = false,
) {
  const bounds = beatSliderBoundsMs(
    beatSync ? beatSync.bpm : 120,
    BEAT_SLIDER_STEP_MS,
  );
  const offsetMs = beatSync
    ? Math.max(
        bounds.min,
        Math.min(bounds.max, Math.round(beatSync.offsetSeconds * 1000)),
      )
    : 0;
  const pct = ((offsetMs - bounds.min) / (bounds.max - bounds.min)) * 100;
  const hasOffset = !!beatSync && Math.abs(beatSync.offsetSeconds) >= 0.0005;

  return html`<h4 class="section-label">Theme</h4>
    <div class="theme-options" role="group" aria-label="Theme">
      ${themes.map(
        (t) => html`<button
          class="theme-option"
          aria-pressed=${theme === t.id}
          @click=${() => onSelectTheme(t.id)}
        >
          <span class=${`theme-swatch ${t.id}`} aria-hidden="true"></span>
          <strong>${t.label}</strong>
          <small>${t.description}</small>
        </button>`,
      )}
    </div>
    ${
      roomTheme
        ? html`<div class="room-theme-bar">
            ${
              roomTheme.lockedToRoom
                ? html`<span class="room-theme-status">
                      Saved per room · ${roomTheme.roomLabel}
                    </span>
                    <button
                      class="room-theme-clear"
                      ?disabled=${!roomTheme.hasOverride}
                      @click=${() => roomTheme.onClear()}
                    >
                      Use default
                    </button>`
                : html`<button
                    class="room-theme-toggle"
                    aria-pressed=${roomTheme.enabled}
                    @click=${() => roomTheme.onToggle(!roomTheme.enabled)}
                  >
                    Remember for ${roomTheme.roomLabel}
                  </button>`
            }
          </div>`
        : nothing
    }
    <h4 class="section-label section-label-row">
      <span>Visualizer</span>
      ${
        autoRotate
          ? html`<span class="auto-rotate-tag">Auto-rotate on track</span>`
          : nothing
      }
    </h4>
    <div class="previews">
      ${presets.map(
        (p) =>
          html`<button
            aria-pressed=${preset === p.id}
            @click=${() => onSelectPreset(p.id)}
          >
            <sonos-visualizer-canvas
              .preset=${p.id}
              .preview=${true}
              .playing=${true}
              .palette=${palette}
              .theme=${theme}
            ></sonos-visualizer-canvas>
            ${p.label}
          </button>`,
      )}
    </div>
    ${
      beatSync
        ? html`<h4 class="section-label">Beat sync</h4>
            <div class="beat-sync">
              <div class="beat-sync-row">
                <button
                  class="beat-tap"
                  ?disabled=${!beatSync.enabled || !beatSync.playing}
                  @click=${() => beatSync.onTap()}
                >
                  ${beatSync.tapCount > 0
                    ? `Tap on beat (${beatSync.tapCount})`
                    : "Tap on beat"}
                </button>
                <span class="beat-readout" aria-live="polite">
                  <strong>${formatBeatOffsetMs(beatSync.offsetSeconds)}</strong>
                  <small>${Math.round(beatSync.bpm)} BPM</small>
                </span>
                <button
                  class="beat-reset"
                  aria-label="Reset beat offset"
                  ?disabled=${!beatSync.enabled || !hasOffset}
                  @click=${() => beatSync.onReset()}
                >
                  Reset
                </button>
              </div>
              <div class="beat-nudge">
                <button
                  aria-label="Nudge beat earlier"
                  ?disabled=${!beatSync.enabled}
                  @click=${() => beatSync.onNudge(-NUDGE_STEP_MS / 1000)}
                >
                  -${NUDGE_STEP_MS} ms
                </button>
                <input
                  aria-label="Beat offset"
                  aria-valuetext=${formatBeatOffsetMs(beatSync.offsetSeconds)}
                  type="range"
                  min=${bounds.min}
                  max=${bounds.max}
                  step=${bounds.step}
                  ?disabled=${!beatSync.enabled}
                  style=${`--pct:${pct}%`}
                  .value=${live(String(offsetMs))}
                  @input=${(e: Event) =>
                    beatSync.onSetOffset(
                      (e.target as HTMLInputElement).valueAsNumber / 1000,
                    )}
                />
                <button
                  aria-label="Nudge beat later"
                  ?disabled=${!beatSync.enabled}
                  @click=${() => beatSync.onNudge(NUDGE_STEP_MS / 1000)}
                >
                  +${NUDGE_STEP_MS} ms
                </button>
              </div>
              ${
                !beatSync.enabled
                  ? html`<p class="muted-note">
                      Start playback to sync beat offset for this track.
                    </p>`
                  : nothing
              }
            </div>`
        : nothing
    }`;
}
