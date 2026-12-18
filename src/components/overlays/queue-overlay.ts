import { html, nothing } from "lit";
import type { Queue } from "../../types";
import { itemLabel } from "./search-overlay";

export function queueOverlay(
  queue: Queue | undefined,
  confirm: number | undefined,
  skip: (position: number) => void,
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
                html` <button class="row" @click=${() => skip(i + 1)}>
                    ${i + 1} ${itemLabel(item)}
                  </button>
                  ${
                    confirm === i + 1
                      ? html`<section class="confirm">
                          <p>Replace the queue with this track?</p>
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
