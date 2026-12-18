import { html, nothing } from "lit";

const DURATIONS: Array<{ label: string; seconds: number }> = [
  { label: "15 min", seconds: 900 },
  { label: "30 min", seconds: 1800 },
  { label: "45 min", seconds: 2700 },
  { label: "60 min", seconds: 3600 },
];

const formatRemaining = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export function sleepOverlay(
  onSet: (seconds: number | null) => void,
  activeSeconds = 0,
) {
  return html`${
      activeSeconds > 0
        ? html`<div class="sleep-active">
            <span>Active timer</span>
            <strong>${formatRemaining(activeSeconds)} left</strong>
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
