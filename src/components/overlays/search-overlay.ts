import { html, nothing } from "lit";
import { categories, type Item, type Category } from "../../types";
import { mdiCheck, mdiPlaylistPlus, mdiPlay } from "@mdi/js";
import { icon } from "../icons";

export function itemLabel(item: Item) {
  return html`${item.image ? html`<img loading="lazy" src=${item.image} alt="" />` : nothing}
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
  play: (uri: string, item?: Item) => void,
  add: (uri: string) => void,
  quickPlay: Item[] = [],
  recentPlaylists: Item[] = [],
) {
  const emptyQuery = !query.trim();
  const hasRecentPlaylists = recentPlaylists.length > 0;
  const idleRows = hasRecentPlaylists ? recentPlaylists : quickPlay;
  return html` <input
      type="search"
      inputmode="search"
      enterkeyhint="search"
      aria-label="Search"
      placeholder="Search Spotify"
      .value=${query}
      @input=${(e: Event) => search((e.target as HTMLInputElement).value, category)}
    />
    <div class="filters">
      ${categories.map((type) => html`<button aria-pressed=${type === category} @click=${() => search(query, type)}>${type}</button>`)}
    </div>
    ${
      emptyQuery && idleRows.length
        ? html`<h4 class="section-label">
              ${hasRecentPlaylists ? "Recently played playlists" : "Quick play"}
            </h4>
            ${idleRows.map(
              (item) => html`<div class="row">
                ${itemLabel(item)}
                <button
                  aria-label=${`Play ${item.name}`}
                  title="Play now"
                  @click=${() => play(item.uri, item)}
                >
                  ${icon(mdiPlay)}
                </button>
              </div>`,
            )}`
        : nothing
    }
    ${loading ? html`<p>Searching…</p>` : !results.length && !emptyQuery ? html`<p>No results</p>` : nothing}
    ${results.map(
      (item) =>
        html`<div class="row">
          ${itemLabel(item)}
          <button
            aria-label="Play now"
            title="Play now"
            @click=${() => play(item.uri, item)}
          >
            ${icon(mdiPlay)}
          </button>
          ${category === "tracks" ? html`<button aria-label="Add to queue" title=${canQueue ? "Add to queue" : "Start Spotify Connect first"} ?disabled=${!canQueue || added.has(item.uri)} @click=${() => add(item.uri)}>${icon(added.has(item.uri) ? mdiCheck : mdiPlaylistPlus)}</button>` : nothing}
        </div>`,
    )}`;
}
