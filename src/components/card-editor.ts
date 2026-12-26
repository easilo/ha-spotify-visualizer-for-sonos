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
    name: "per_room_theme",
    label: "Theme memory",
    selector: dropdown([
      { id: "ask", label: "Choose in Appearance" },
      { id: "always", label: "Remember per room" },
      { id: "never", label: "Use one theme for all rooms" },
    ]),
  },
  {
    name: "visualizer_preset",
    label: "Default visualizer preset",
    selector: dropdown(presets),
  },
  {
    name: "visualizer_auto_rotate",
    label: "Rotate visualizer preset on track change",
    selector: { boolean: {} },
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
const emptyRoom = (): Speaker => ({
  entity_id: "",
  spotify_name: "",
  label: "",
});
type FormChange<T> = CustomEvent<{ value: Partial<T> }>;

// An omitted room setting leaves the switch in Appearance available.
type Settings = Omit<CardConfig, "per_room_theme"> & {
  per_room_theme: "ask" | "always" | "never";
};

function configValues({
  per_room_theme,
  ...values
}: Partial<Settings>): Partial<CardConfig> {
  if (per_room_theme === "always") return { ...values, per_room_theme: true };
  if (per_room_theme === "never") return { ...values, per_room_theme: false };
  return values;
}

// HA omits cleared fields. Only the current form's schema owns those keys.
function applyForm<T extends object>(
  original: T,
  schema: readonly { name: keyof T }[],
  values: Partial<T>,
  displayed: Partial<T> = original,
): T {
  const next = { ...original };
  for (const { name } of schema) {
    const value = values[name];
    if (value == null || value === "") delete next[name];
    else if (value !== displayed[name]) next[name] = value;
  }
  return next;
}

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
  private formData!: Settings;
  // Entity IDs can be blank or duplicated while a room is being edited.
  private defaultIndex = -1;
  private error = "";

  setConfig(config: CardConfig) {
    const speakers = Array.isArray(config.speakers)
      ? config.speakers.map((speaker) =>
          speaker && typeof speaker === "object" && !Array.isArray(speaker)
            ? speaker
            : emptyRoom(),
        )
      : [];
    this.defaultIndex = speakers.findIndex(
      (speaker) =>
        speaker.entity_id && speaker.entity_id === config.default_speaker,
    );
    this.setDraft({ ...config, speakers });
  }

  private setDraft(config: CardConfig) {
    this.config = config;
    // Keep the same data object when only hass changes, including mid-edit.
    this.formData = {
      ...config,
      per_room_theme:
        config.per_room_theme === undefined
          ? "ask"
          : config.per_room_theme
            ? "always"
            : "never",
      visualizer_auto_rotate: config.visualizer_auto_rotate ?? false,
      audio_features_lookup: config.audio_features_lookup !== false,
    };
    this.error = "";
    this.requestUpdate();
  }

  private change(config: CardConfig) {
    // Keep incomplete room edits local until the card can preview them.
    this.setDraft(config);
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
    return html`<ha-form
      .hass=${this.hass}
      .schema=${schema}
      .data=${this.formData}
      .computeLabel=${computeLabel}
      @value-changed=${(event: FormChange<Settings>) =>
        this.change(
          applyForm(
            this.config,
            schema,
            configValues(event.detail.value),
            configValues(this.formData),
          ),
        )}
    ></ha-form>`;
  }

  private changeRoom(index: number, speaker?: Speaker) {
    const speakers = [...this.config.speakers];
    if (speaker) {
      if (!speakers.length) this.defaultIndex = 0;
      speakers[index] = speaker;
    } else {
      speakers.splice(index, 1);
      if (index === this.defaultIndex) this.defaultIndex = 0;
      else if (index < this.defaultIndex) this.defaultIndex--;
    }
    this.change({
      ...this.config,
      speakers,
      default_speaker: speakers[this.defaultIndex]?.entity_id ?? "",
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
                this.changeRoom(
                  index,
                  applyForm(speaker, room, event.detail.value),
                )}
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
        @click=${() => this.changeRoom(speakers.length, emptyRoom())}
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
