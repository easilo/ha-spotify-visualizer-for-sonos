import { html } from "lit";
import type { VisualizerPalette } from "../../visualizers/types";
import { presets } from "../../visualizers/registry";
export function visualizerOverlay(
  id: string,
  palette: VisualizerPalette,
  locked: boolean,
  toggle: () => void,
  select: (id: string) => void,
) {
  return html`<button aria-pressed=${locked} @click=${toggle}>
      ${locked ? "Hot pink locked" : "Dynamic album colors"}
    </button>
    <div class="previews">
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
