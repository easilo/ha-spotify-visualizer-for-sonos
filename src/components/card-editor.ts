import { LitElement, css, html, nothing } from "lit";
import { themes } from "../themes/registry";
import {
  validateConfig,
  type CardConfig,
  type Hass,
  type Speaker,
} from "../types";
import { presets } from "../visualizers/registry";

const entity = (domain: string) => ({ entity: { filter: { domain } } });
const dropdown = (entries: readonly { id: string; label: string }[]) => ({
  select: {
    mode: "dropdown",
    options: entries.map(({ id, label }) => ({ value: id, label })),
  },
});
const player = [
  {
    name: "spotifyplus_entity",
    label: "SpotifyPlus player",
    required: true,
    selector: entity("media_player"),
  },
] as const;
const room = [
  {
    name: "entity_id",
    label: "Sonos player",
    required: true,
    selector: entity("media_player"),
  },
  {
    name: "spotify_name",
    label: "Spotify Connect name",
    required: true,
    selector: { text: {} },
  },
  {
    name: "label",
    label: "Room label",
    required: true,
    selector: { text: {} },
  },
] as const;
const appearance = [
  { name: "theme", label: "Default theme", selector: dropdown(themes) },
  {
    name: "visualizer_preset",
    label: "Default visualizer preset",
    selector: dropdown(presets),
  },
  {
    name: "theme_select_entity",
    label: "Theme helper",
    selector: entity("input_select"),
  },
  {
    name: "visualizer_select_entity",
    label: "Visualizer helper",
    selector: entity("input_select"),
  },
] as const;
const playback = [
  {
    name: "audio_features_lookup",
    label: "Look up track features on ReccoBeats",
    selector: { boolean: {} },
  },
  {
    name: "poll_interval_seconds",
    label: "Queue polling interval (seconds)",
    default: 15,
    selector: { number: { mode: "box", min: 1, step: "any" } },
  },
  {
    name: "bounce_script",
    label: "Bounce script",
    default: "script.spotify_play_on_sonos",
    selector: entity("script"),
  },
  {
    name: "bounce_device_name",
    label: "Bounce device name",
    default: "HA Bounce",
    selector: { text: {} },
  },
] as const;

const computeLabel = (field: { label: string }) => field.label;
type FormChange<T> = CustomEvent<{ value: T }>;

export class SpotifySonosCardEditor extends LitElement {
  static properties = { hass: { attribute: false } };
  static styles = css`
    :host {
      display: grid;
      gap: 16px;
    }
    h3,
    p {
      margin: 0;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
    }
    .actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    button {
      color: var(--primary-color);
      background: transparent;
      border: 0;
      padding: 10px;
      font: inherit;
      cursor: pointer;
    }
    [role="alert"] {
      color: var(--error-color);
    }
  `;
  declare hass: Hass;
  private config!: CardConfig;
  // Entity IDs can be blank or duplicated while a room is being edited.
  private defaultIndex = 0;
  private error = "";

  setConfig(config: CardConfig) {
    this.config = { ...config, speakers: config.speakers ?? [] };
    this.defaultIndex = Math.max(
      0,
      this.config.speakers.findIndex(
        (speaker) => speaker.entity_id === config.default_speaker,
      ),
    );
    this.error = "";
    this.requestUpdate();
  }

  private change(config: CardConfig) {
    // Keep incomplete room edits local until the card can preview them.
    this.config = config;
    this.error = "";
    this.requestUpdate();
    try {
      validateConfig(config);
    } catch (error) {
      this.error = (error as Error).message;
      return;
    }
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private settings(schema: readonly { name: keyof CardConfig }[]) {
    const data = { audio_features_lookup: true, ...this.config };
    return html`<ha-form
      .hass=${this.hass}
      .schema=${schema}
      .data=${data}
      .computeLabel=${computeLabel}
      @value-changed=${(event: FormChange<CardConfig>) => {
        const next = { ...this.config };
        for (const field of schema) {
          const key = field.name;
          const value = event.detail.value[key];
          if (!(key in event.detail.value) || value === data[key]) continue;
          if (value == null || value === "") delete next[key];
          else Object.assign(next, { [key]: value });
        }
        this.change(next);
      }}
    ></ha-form>`;
  }

  private changeRoom(index: number, speaker?: Speaker) {
    const speakers = [...this.config.speakers];
    if (speaker) {
      speakers[index] = speaker;
    } else {
      speakers.splice(index, 1);
      if (index === this.defaultIndex) this.defaultIndex = 0;
      else if (index < this.defaultIndex) this.defaultIndex--;
    }
    this.change({
      ...this.config,
      speakers,
      default_speaker: speakers[this.defaultIndex].entity_id,
    });
  }

  render() {
    if (!this.config || !this.hass) return nothing;
    const { speakers } = this.config;
    return html`
      ${this.settings(player)}
      <h3>Sonos rooms</h3>
      <p>Use the exact device names shown in Spotify Connect.</p>
      ${speakers.map(
        (speaker, index) => html`
          <fieldset>
            <legend>Room ${index + 1}</legend>
            <ha-form
              .hass=${this.hass}
              .schema=${room}
              .data=${speaker}
              .computeLabel=${computeLabel}
              @value-changed=${(event: FormChange<Speaker>) =>
                this.changeRoom(index, { ...speaker, ...event.detail.value })}
            ></ha-form>
            <div class="actions">
              <label>
                <input
                  type="radio"
                  name="default_speaker"
                  .checked=${index === this.defaultIndex}
                  @change=${() => {
                    this.defaultIndex = index;
                    this.change({
                      ...this.config,
                      default_speaker: speaker.entity_id,
                    });
                  }}
                />
                Default room
              </label>
              ${
                speakers.length > 1
                  ? html`
                      <button
                        type="button"
                        @click=${() => this.changeRoom(index)}
                      >
                        Remove room
                      </button>
                    `
                  : nothing
              }
            </div>
          </fieldset>
        `,
      )}
      <button
        type="button"
        @click=${() =>
          this.changeRoom(speakers.length, {
            entity_id: "",
            spotify_name: "",
            label: "",
          })}
      >
        Add room
      </button>
      <h3>Appearance</h3>
      <p>Helpers and saved browser choices override these defaults.</p>
      ${this.settings(appearance)}
      <h3>Playback</h3>
      ${this.settings(playback)}
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
  }
}
