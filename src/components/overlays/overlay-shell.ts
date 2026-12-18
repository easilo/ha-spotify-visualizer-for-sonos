import { html, type TemplateResult } from "lit";
import { mdiClose } from "@mdi/js";
import { icon } from "../icons";
import type { Panel } from "../now-playing-view";

const titles: Record<Panel, string> = {
  search: "Search Spotify",
  queue: "Up next",
  speakers: "Speakers & groups",
  appearance: "Appearance",
  sleep: "Sleep timer",
};
const indices: Record<Panel, string> = {
  search: "01",
  queue: "02",
  speakers: "03",
  appearance: "04",
  sleep: "05",
};
export function overlayShell(
  panel: Panel,
  content: TemplateResult,
  close: () => void,
) {
  return html`<dialog
    aria-labelledby="overlay-title"
    @cancel=${close}
    @close=${close}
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
          const y = e.touches[0]?.clientY;
          if (y !== undefined) {
            (e.currentTarget as HTMLElement).dataset.y = String(y);
          }
        }}
        @touchend=${(e: TouchEvent) => {
          const el = e.currentTarget as HTMLElement;
          const startY = el.dataset.y;
          delete el.dataset.y;
          const endY = e.changedTouches[0]?.clientY;
          if (startY !== undefined && endY !== undefined && endY - Number(startY) > 60)
            close();
        }}
        @touchcancel=${(e: TouchEvent) => {
          delete (e.currentTarget as HTMLElement).dataset.y;
        }}
      >
        <h2 id="overlay-title"><span class="overlay-index" aria-hidden="true">${indices[panel]} /</span>${titles[panel]}</h2>
        <span class="drag-handle" aria-hidden="true"></span>
        <button aria-label="Close" @click=${close}>${icon(mdiClose)}</button>
      </header>
      <div class="overlay-body">${content}</div>
    </article>
  </dialog>`;
}
