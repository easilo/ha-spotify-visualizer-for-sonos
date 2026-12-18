import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { mdiMinus, mdiPlus, mdiVolumeHigh, mdiVolumeOff } from "@mdi/js";
import type { Speaker, Hass } from "../../types";
import type { Playback } from "../../state/hybrid-store";
import { icon } from "../icons";

const VOLUME_STEP = 0.05;

export function speakersOverlay(
  hass: Hass,
  speakers: Speaker[],
  room: Playback["room"],
  select: (id: string) => void,
  toggle: (id: string) => void,
  volume: (id: string, value: number) => void,
  stepVolume: (id: string, delta: number) => void,
  pendingVolumes?: Map<string, number>,
  mute?: (id: string, muted: boolean) => void,
  groupAll?: () => void,
  unjoinAll?: () => void,
) {
  const availableUnjoined = speakers.some(({ entity_id: id }) => {
    const s = hass.states[id];
    return (
      s &&
      !["unavailable", "unknown"].includes(s.state) &&
      !room.ids.includes(id)
    );
  });
  return html`${
    speakers.length > 1
      ? html`<div class="group-actions">
          <button
            ?disabled=${!availableUnjoined}
            @click=${() => groupAll?.()}
          >
            Group all
          </button>
          <button
            ?disabled=${room.ids.length <= 1}
            @click=${() => unjoinAll?.()}
          >
            Unjoin all
          </button>
        </div>`
      : nothing
  }${speakers.map(({ entity_id: id, label }) => {
    const speaker = hass.states[id];
    const level = pendingVolumes?.get(id) ?? speaker?.attributes.volume_level;
    const disabled =
      !speaker || ["unavailable", "unknown"].includes(speaker.state);
    const volumeDisabled = disabled || level === undefined;
    const current = level ?? 0;
    const pct = Math.round(current * 100);
    const muted = speaker?.attributes.is_volume_muted === true;
    const active = room.coordinator === id;
    const grouped = room.ids.includes(id);
    const statusText = disabled
      ? "· Unavailable"
      : active
        ? "· Active"
        : grouped
          ? "· Grouped"
          : "";
    return html`<div class="room">
      <button
        aria-pressed=${active}
        ?disabled=${disabled || grouped}
        @click=${() => select(id)}
      >
        ${label}${statusText ? ` ${statusText}` : ""}
      </button>
      ${active ? nothing : html`<button ?disabled=${disabled} @click=${() => toggle(id)}>${room.ids.includes(id) ? "Unjoin" : "Join"}</button>`}
      <div class="room-volume">
        <button
          class="mute-btn"
          aria-label=${label + (muted ? " unmute" : " mute")}
          aria-pressed=${muted}
          ?disabled=${disabled}
          @click=${() => mute?.(id, !muted)}
        >
          ${icon(muted ? mdiVolumeOff : mdiVolumeHigh)}
        </button>
        <button
          class="vol-step"
          aria-label=${label + " volume down"}
          ?disabled=${volumeDisabled || current <= 0}
          @click=${() => stepVolume(id, -VOLUME_STEP)}
        >
          ${icon(mdiMinus)}
        </button>
        <input
          aria-label=${label + " volume"}
          aria-valuetext=${pct + "%"}
          type="range"
          min="0"
          max="100"
          style=${`--pct:${pct}%`}
          .value=${live(String(pct))}
          ?disabled=${volumeDisabled}
          @input=${(e: Event) => volume(id, (e.target as HTMLInputElement).valueAsNumber / 100)}
        />
        <button
          class="vol-step"
          aria-label=${label + " volume up"}
          ?disabled=${volumeDisabled || current >= 1}
          @click=${() => stepVolume(id, VOLUME_STEP)}
        >
          ${icon(mdiPlus)}
        </button>
        <span class="vol-pct" aria-hidden="true">${volumeDisabled ? "—" : `${pct}%`}</span>
      </div>
    </div>`;
  })}`;
}
