import { html } from "lit";
import type { VisualizerPalette } from "../../visualizers/types";
import { presets } from "../../visualizers/registry";

export function visualizerOverlay(
  id: string,
  palette: VisualizerPalette,
  select: (id: string) => void,
) {
  return html`<div class="previews">
    ${presets.map(
      (p) =>
        html`<button aria-pressed=${id === p.id} @click=${() => select(p.id)}>
          <sonos-visualizer-canvas
            .preset=${p.id}
            .preview=${true}
            .playing=${true}
            .palette=${palette}
          ></sonos-visualizer-canvas>
          ${p.label}
        </button>`,
    )}
  </div>`;
}
