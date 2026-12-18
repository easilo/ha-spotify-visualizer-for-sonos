import { html, type TemplateResult } from "lit";
import { mdiClose } from "@mdi/js";
import { icon } from "../icons";
import type { Panel } from "../now-playing-view";

const titles: Record<Panel, string> = {
  search: "Search Spotify",
  queue: "Up next",
  speakers: "Speakers & groups",
  visualizers: "Audio visualizer",
  sleep: "Sleep timer",
};
export function overlayShell(
  panel: Panel,
  content: TemplateResult,
  close: () => void,
) {
  return html`<dialog
    aria-label=${titles[panel]}
    @cancel=${close}
    @pointerdown=${(e: Event) => {
      const dialog = e.currentTarget as HTMLElement;
      dialog.dataset.backdrop = e.target === dialog ? "1" : "";
    }}
    @click=${(e: Event) => {
      const dialog = e.currentTarget as HTMLElement;
      const startedOnBackdrop = dialog.dataset.backdrop === "1";
      delete dialog.dataset.backdrop;
      if (e.target === dialog && startedOnBackdrop) close();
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
