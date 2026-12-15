import { html, nothing } from "lit";
import { mdiMagnify } from "@mdi/js";
import { icon } from "./icons";

export function idleView(
  art: string | undefined,
  search: () => void,
  unavailable: boolean,
) {
  return html`<div class="idle">
    ${art ? html`<img src=${art} alt="" />` : nothing}
    ${unavailable ? html`<strong>Speaker unavailable</strong>` : html`<button class="primary" @click=${search}>${icon(mdiMagnify)}Search Spotify</button>`}
  </div>`;
}
