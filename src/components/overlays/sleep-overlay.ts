import { html, nothing } from "lit";
import { formatClock } from "../format";

const DURATIONS: Array<{ label: string; seconds: number }> = [
  { label: "15 min", seconds: 900 },
  { label: "30 min", seconds: 1800 },
  { label: "45 min", seconds: 2700 },
  { label: "60 min", seconds: 3600 },
];

export function sleepOverlay(
  onSet: (seconds: number | null) => void,
  activeSeconds = 0,
) {
  return html`${
      activeSeconds > 0
        ? html`<div class="sleep-active">
            <span>Active timer</span>
            <strong>${formatClock(activeSeconds)} left</strong>
          </div>`
        : nothing
    }
    <div class="sleep-grid">
      ${DURATIONS.map(
        ({ label, seconds }) =>
          html`<button @click=${() => onSet(seconds)}>${label}</button>`,
      )}
    </div>
    <h4 class="section-label">Custom duration (1–120 min)</h4>
    <form
      class="custom-sleep"
      @submit=${(e: SubmitEvent) => {
        e.preventDefault();
        const form = e.currentTarget as HTMLFormElement;
        const input = form.querySelector<HTMLInputElement>(
          'input[name="minutes"]',
        );
        const minutes = input ? Number(input.value) : NaN;
        if (!Number.isFinite(minutes) || minutes < 1) return;
        const clamped = Math.min(120, Math.round(minutes));
        onSet(clamped * 60);
      }}
    >
      <label class="custom-sleep-field">
        <input
          name="minutes"
          type="number"
          min="1"
          max="120"
          step="1"
          inputmode="numeric"
          aria-label="Custom minutes"
          placeholder="25"
          required
        />
        <span>min</span>
      </label>
      <button type="submit" class="primary">Set</button>
    </form>
    <button
      class="cancel-sleep"
      ?disabled=${activeSeconds <= 0}
      @click=${() => onSet(null)}
    >
      Cancel timer
    </button>`;
}
