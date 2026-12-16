import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import type { Speaker, Hass } from "../../types";
import type { Playback } from "../../state/hybrid-store";
export function speakersOverlay(
  hass: Hass,
  speakers: Speaker[],
  room: Playback["room"],
  select: (id: string) => void,
  toggle: (id: string) => void,
  volume: (id: string, value: number) => void,
) {
  return html`${speakers.map(({ entity_id: id, label }) => {
    const speaker = hass.states[id];
    const level = speaker?.attributes.volume_level;
    const disabled =
      !speaker || ["unavailable", "unknown"].includes(speaker.state);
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
      <input
        aria-label=${label + " volume"}
        type="range"
        min="0"
        max="100"
        .value=${live(String(Math.round((level ?? 0) * 100)))}
        ?disabled=${disabled || level === undefined}
        @change=${(e: Event) => volume(id, (e.target as HTMLInputElement).valueAsNumber / 100)}
      />
    </div>`;
  })}`;
}
