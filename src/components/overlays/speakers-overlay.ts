import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { mdiMinus, mdiPlus } from "@mdi/js";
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
) {
  return html`${speakers.map(({ entity_id: id, label }) => {
    const speaker = hass.states[id];
    const level = pendingVolumes?.get(id) ?? speaker?.attributes.volume_level;
    const disabled =
      !speaker || ["unavailable", "unknown"].includes(speaker.state);
    const volumeDisabled = disabled || level === undefined;
    const current = level ?? 0;
    const active = room.coordinator === id;
    const grouped = room.ids.includes(id);
    return html`<div class="room">
      <button
        aria-pressed=${active}
        ?disabled=${disabled || grouped}
        @click=${() => select(id)}
      >
        ${label} ${active ? "· Active" : grouped ? "· Grouped" : ""}
      </button>
      ${active ? nothing : html`<button ?disabled=${disabled} @click=${() => toggle(id)}>${room.ids.includes(id) ? "Unjoin" : "Join"}</button>`}
      <div class="room-volume">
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
          type="range"
          min="0"
          max="100"
          .value=${live(String(Math.round(current * 100)))}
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
      </div>
    </div>`;
  })}`;
}
