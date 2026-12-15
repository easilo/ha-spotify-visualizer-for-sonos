import { html, nothing } from "lit";
import type { Queue } from "../../types";
import { itemLabel } from "./search-overlay";

export function queueOverlay(
  queue: Queue | undefined,
  confirm: string | undefined,
  skip: (position: number, uri: string) => void,
  replace: (uri?: string) => void,
  search: () => void,
) {
  return html`<button @click=${search}>+ Add songs</button>
    ${
      queue?.current
        ? html`<h4>Now playing</h4>
            <div class="row">${itemLabel(queue.current)}</div>`
        : nothing
    }
    <h4>Up next</h4>
    ${
      !queue
        ? html`<p>Loading queue…</p>`
        : queue.items.length
          ? queue.items.map(
              (item, i) =>
                html` <button class="row" @click=${() => skip(i + 1, item.uri)}>
                    ${i + 1} ${itemLabel(item)}
                  </button>
                  ${
                    confirm === item.uri
                      ? html`<section>
                          Replace the queue with this track?
                          <button @click=${() => replace(item.uri)}>
                            Replace</button
                          ><button @click=${() => replace()}>Cancel</button>
                        </section>`
                      : nothing
                  }`,
            )
          : html`<p>Queue is empty</p>`
    }`;
}
