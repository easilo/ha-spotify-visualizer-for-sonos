import { html } from "lit";

const DURATIONS: Array<{ label: string; seconds: number | null }> = [
  { label: "15 min", seconds: 900 },
  { label: "30 min", seconds: 1800 },
  { label: "60 min", seconds: 3600 },
  { label: "Cancel timer", seconds: null },
];

export function sleepOverlay(onSet: (seconds: number | null) => void) {
  return html`<div class="sleep-grid">
    ${DURATIONS.map(
      ({ label, seconds }) =>
        html`<button @click=${() => onSet(seconds)}>${label}</button>`,
    )}
  </div>`;
}
