import { html, nothing } from "lit";
import { categories, type Item, type Category } from "../../types";
import { mdiCheck, mdiPlaylistPlus, mdiPlay } from "@mdi/js";
import { quickPlayShelf } from "../idle-view";
import { icon } from "../icons";

export function itemLabel(item: Item) {
  return html`${item.image ? html`<img src=${item.image} alt="" />` : nothing}
    <div class="summary">
      <strong>${item.name}</strong>
      <p>${item.subtitle}</p>
    </div>`;
}
export function searchOverlay(
  category: Category,
  query: string,
  results: Item[],
  loading: boolean,
  canQueue: boolean,
  added: Set<string>,
  search: (query: string, type: Category) => void,
  play: (uri: string) => void,
  add: (uri: string) => void,
  quickPlay: Item[] = [],
) {
  return html` <input
      type="search"
      autofocus
      aria-label="Search"
      placeholder="Search Spotify"
      .value=${query}
      @input=${(e: Event) => search((e.target as HTMLInputElement).value, category)}
    />
    <div class="filters">
      ${categories.map((type) => html`<button aria-pressed=${type === category} @click=${() => search(query, type)}>${type}</button>`)}
    </div>
    ${!query.trim() ? quickPlayShelf(quickPlay, play) : nothing}
    ${loading ? html`<p>Searching…</p>` : !results.length && query.trim() ? html`<p>No results</p>` : nothing}
    ${results.map(
      (item) =>
        html`<div class="row">
          ${itemLabel(item)}
          <button
            aria-label="Play now"
            title="Play now"
            @click=${() => play(item.uri)}
          >
            ${icon(mdiPlay)}
          </button>
          ${category === "tracks" ? html`<button aria-label="Add to queue" title=${canQueue ? "Add to queue" : "Start Spotify Connect first"} ?disabled=${!canQueue || added.has(item.uri)} @click=${() => add(item.uri)}>${icon(added.has(item.uri) ? mdiCheck : mdiPlaylistPlus)}</button>` : nothing}
        </div>`,
    )}`;
}
