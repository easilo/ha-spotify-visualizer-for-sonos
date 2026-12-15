import { html, type TemplateResult } from "lit";
import { mdiClose } from "@mdi/js";
import { icon } from "../icons";
import type { Panel } from "../now-playing-view";

const titles = {
  search: "Search Spotify",
  queue: "Up next",
  speakers: "Speakers & groups",
  visualizers: "Audio visualizer",
};
export function overlayShell(
  panel: Panel,
  content: TemplateResult,
  close: () => void,
) {
  return html`<dialog
    aria-label=${titles[panel]}
    @cancel=${close}
    @click=${(e: Event) => {
      if (e.target === e.currentTarget) close();
    }}
  >
    <article>
      <header
        @touchstart=${(e: TouchEvent) => {
          (e.currentTarget as HTMLElement).dataset.y = String(
            e.touches[0].clientY,
          );
        }}
        @touchend=${(e: TouchEvent) => {
          if (
            e.changedTouches[0].clientY -
              Number((e.currentTarget as HTMLElement).dataset.y) >
            60
          )
            close();
        }}
      >
        <h2>${titles[panel]}</h2>
        <button aria-label="Close" @click=${close}>${icon(mdiClose)}</button>
      </header>
      ${content}
    </article>
  </dialog>`;
}
