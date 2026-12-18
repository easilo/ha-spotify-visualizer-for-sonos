import { html, nothing } from "lit";
import { mdiMagnify } from "@mdi/js";
import type { Item } from "../types";
import { icon } from "./icons";

export function quickPlayShelf(
  items: Item[],
  play: (uri: string, item?: Item) => void,
) {
  if (!items.length) return nothing;
  return html`<div class="shelf" role="group" aria-label="Favorites and recent tracks">
    ${items.map(
      (item) => html`<button
        title=${item.subtitle ? `${item.name} · ${item.subtitle}` : item.name}
        @click=${() => play(item.uri, item)}
      >
        ${item.image ? html`<img loading="lazy" src=${item.image} alt="" />` : nothing}
        <span>${item.name}</span>
      </button>`,
    )}
  </div>`;
}

export function idleView(
  art: string | undefined,
  search: () => void,
  unavailable: boolean,
  quickPlay: Item[] = [],
  onPlay?: (uri: string, item?: Item) => void,
  artError?: () => void,
) {
  return html`<div class="idle">
    ${art ? html`<img src=${art} alt="" @error=${() => artError?.()} />` : nothing}
    <div class="idle-wordmark" aria-hidden="true">SPOTIFY / SONOS</div>
    ${unavailable ? html`<strong>Speaker unavailable</strong>` : html`<button class="primary" @click=${search}>${icon(mdiMagnify)}Search Spotify</button>`}
    ${!unavailable && onPlay ? quickPlayShelf(quickPlay, onPlay) : nothing}
  </div>`;
}
