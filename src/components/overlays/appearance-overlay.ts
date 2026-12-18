import { html } from "lit";
import type { ThemeId } from "../../themes/registry";
import { themes } from "../../themes/registry";
import type { VisualizerPalette } from "../../visualizers/types";
import { presets } from "../../visualizers/registry";

export function appearanceOverlay(
  theme: ThemeId,
  preset: string,
  palette: VisualizerPalette,
  onSelectTheme: (id: ThemeId) => void,
  onSelectPreset: (id: string) => void,
) {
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
    <h4 class="section-label">Visualizer</h4>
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
    </div>`;
}
