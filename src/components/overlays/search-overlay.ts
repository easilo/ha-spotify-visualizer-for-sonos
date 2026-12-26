import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { categories, type Item, type Category } from "../../types";
import { mdiCheck, mdiPlaylistPlus, mdiPlay } from "@mdi/js";
import { icon } from "../icons";

export function itemLabel(item: Item) {
  return html`${item.image ? keyed(item.image, html`<img loading="lazy" src=${item.image} alt="" @error=${(e: Event) => { (e.currentTarget as HTMLImageElement).hidden = true; }} />`) : nothing}
    <div class="summary">
      <strong title=${item.name}>${item.name}</strong>
      <p title=${item.subtitle}>${item.subtitle}</p>
    </div>`;
}
export function searchOverlay(
  category: Category,
  query: string,
  results: Item[],
  loading: boolean,
  canQueue: boolean,
  added: Set<string>,
  search: (query: string, type: Category, immediate?: boolean) => void,
  play: (uri: string, item?: Item) => void,
  add: (uri: string) => void,
  quickPlay: Item[] = [],
  recentPlaylists: Item[] = [],
  quickPlayLoading = false,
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
      ${categories.map((type) => html`<button aria-pressed=${type === category} @click=${() => search(query, type, true)}>${type}</button>`)}
    </div>
    ${
      emptyQuery && idleRows.length
        ? html`<h4 class="section-label">
              ${hasRecentPlaylists ? "Recently played playlists" : "Quick play"}
            </h4>
            ${idleRows.map(
              (item) => html`<div class="row">
                <button
                  class="row-play"
                  aria-label=${`Play ${item.name}`}
                  title="Play now"
                  @click=${() => play(item.uri, item)}
                >
                  ${itemLabel(item)}
                  <span class="row-play-icon" aria-hidden="true">${icon(mdiPlay)}</span>
                </button>
              </div>`,
            )}`
        : emptyQuery && quickPlayLoading
          ? html`<p class="muted-note">Loading library…</p>`
          : nothing
    }
    ${loading ? html`<p class="muted-note">Searching…</p>` : !results.length && !emptyQuery ? html`<p class="muted-note">No results</p>` : nothing}
    ${results.map(
      (item) =>
        html`<div class="row">
          <button
            class="row-play"
            aria-label=${`Play ${item.name}`}
            title="Play now"
            @click=${() => play(item.uri, item)}
          >
            ${itemLabel(item)}
            <span class="row-play-icon" aria-hidden="true">${icon(mdiPlay)}</span>
          </button>
          ${category === "tracks" ? html`<button aria-label=${`Add ${item.name} to queue`} title=${canQueue ? "Add to queue" : "Start Spotify Connect first"} ?disabled=${!canQueue || added.has(item.uri)} @click=${() => add(item.uri)}>${icon(added.has(item.uri) ? mdiCheck : mdiPlaylistPlus)}</button>` : nothing}
        </div>`,
    )}`;
}
