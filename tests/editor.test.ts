// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { afterEach, expect, it, vi } from "vitest";
import "../src/index";
import { SpotifySonosCard } from "../src/card";
import type { SpotifySonosCardEditor } from "../src/components/card-editor";
import { validateConfig, type CardConfig, type Hass } from "../src/types";
import { presets } from "../src/visualizers/registry";

type Form = HTMLElement & {
  hass: Hass;
  data: Record<string, unknown>;
  schema: {
    name: string;
    selector: { select?: { options: { value: string }[] } };
  }[];
};

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function mount(config: CardConfig) {
  const editor = SpotifySonosCard.getConfigElement() as SpotifySonosCardEditor;
  const hass: Hass = { states: {}, callService: vi.fn(), callWS: vi.fn() };
  const changes: CardConfig[] = [];
  editor.addEventListener("config-changed", (event) => {
    expect(event.bubbles && event.composed).toBe(true);
    const next = (event as CustomEvent).detail.config;
    validateConfig(next);
    changes.push(next);
    editor.setConfig(next);
  });
  editor.setConfig(config);
  editor.hass = hass;
  document.body.append(editor);
  await editor.updateComplete;
  const root = editor.shadowRoot!;
  const form = (name: string, index = 0) =>
    Array.from(root.querySelectorAll<Form>("ha-form")).filter((f) =>
      f.schema.some((field) => field.name === name),
    )[index];
  async function edit(
    target: Form,
    patch: Record<string, unknown>,
    cleared: string[] = [],
  ) {
    expect(target.hass).toBe(editor.hass);
    // HA returns the form's fields and omits cleared keys.
    const value = Object.fromEntries(
      target.schema
        .filter(({ name }) => name in target.data)
        .map(({ name }) => [name, target.data[name]]),
    );
    Object.assign(value, patch);
    for (const name of cleared) delete value[name];
    target.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value },
      }),
    );
    await editor.updateComplete;
  }
  return { editor, root, changes, form, edit, hass };
}

it("round-trips YAML and HA metadata without changing the input or adding implicit defaults", async () => {
  const yaml = parse(readFileSync("ha-config/example-card.yaml", "utf8"));
  yaml.grid_options = { columns: 12 };
  yaml.speakers[0].extra = "retain";
  const original = structuredClone(yaml);
  const { changes, form, edit } = await mount(yaml);
  expect(changes).toHaveLength(0);
  expect(form("audio_features_lookup").data.audio_features_lookup).toBe(true);
  const spotifyplus_entity = "media_player.spotifyplus_me";
  await edit(form("spotifyplus_entity"), { spotifyplus_entity });
  expect(changes.at(-1)).toEqual({ ...original, spotifyplus_entity });

  const appearance = {
    theme: "dark-technical",
    visualizer_preset: "mesh_grid",
    theme_select_entity: "input_select.theme",
    visualizer_select_entity: "input_select.style",
  };
  const options = form("theme").schema.find(
    (s) => s.name === "visualizer_preset",
  )!.selector.select!.options;
  expect(options.map((o) => o.value)).toEqual(presets.map((p) => p.id));
  await edit(form("theme"), appearance);
  const playback = {
    audio_features_lookup: false,
    poll_interval_seconds: 8,
    bounce_script: "script.connect",
    bounce_device_name: "Office",
  };
  await edit(form("poll_interval_seconds"), playback);
  const expected = {
    ...original,
    spotifyplus_entity,
    ...appearance,
    ...playback,
  };
  expect(changes.at(-1)).toEqual(expected);
  await edit(form("theme"), {}, [
    "theme_select_entity",
    "visualizer_select_entity",
  ]);
  delete expected.theme_select_entity;
  delete expected.visualizer_select_entity;
  expect(changes.at(-1)).toStrictEqual(expected);
  await edit(form("poll_interval_seconds"), {}, [
    "poll_interval_seconds",
    "bounce_script",
    "bounce_device_name",
  ]);
  delete expected.poll_interval_seconds;
  delete expected.bounce_script;
  delete expected.bounce_device_name;
  expect(changes.at(-1)).toStrictEqual(expected);
  await edit(form("theme"), {}, ["theme", "visualizer_preset"]);
  delete expected.theme;
  delete expected.visualizer_preset;
  expect(changes.at(-1)).toStrictEqual(expected);
  expect(yaml).toEqual(original);
});

it.each(["entity_id", "label", "spotify_name"])(
  "clears a room's %s until repaired and preserves YAML metadata outside the schema",
  async (field) => {
    const stub = SpotifySonosCard.getStubConfig();
    const speaker = { ...stub.speakers[0], extra: { floor: 2 } };
    const { changes, root, form, edit } = await mount({
      ...stub,
      speakers: [speaker],
    });
    await edit(form(field), {}, [field]);
    expect(changes).toHaveLength(0);
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
    expect(form(field).data).not.toHaveProperty(field);
    const replacement = field === "entity_id" ? "media_player.den" : "Den";
    await edit(form(field), { [field]: replacement });
    expect(changes[0].speakers).toStrictEqual([
      { ...speaker, [field]: replacement },
    ]);
    expect(changes[0].default_speaker).toBe(changes[0].speakers[0].entity_id);
  },
);

it("keeps form data stable across hass updates during an incomplete edit", async () => {
  const { editor, hass, root, form, edit, changes } = await mount(
    SpotifySonosCard.getStubConfig(),
  );
  await edit(form("label"), {}, ["label"]);
  const forms = Array.from(root.querySelectorAll<Form>("ha-form"));
  const data = forms.map((f) => f.data);
  editor.hass = { ...hass, states: {} };
  await editor.updateComplete;
  forms.forEach((f, i) => {
    expect(f.data).toBe(data[i]);
    expect(f.hass).toBe(editor.hass);
  });
  expect(changes).toHaveLength(0);
});

it("shows null lookup as enabled, respects false and restores the default on clearing", async () => {
  const { form, edit, changes } = await mount({
    ...SpotifySonosCard.getStubConfig(),
    ...parse("audio_features_lookup: null"),
  });
  expect(form("audio_features_lookup").data.audio_features_lookup).toBe(true);
  await edit(form("audio_features_lookup"), { audio_features_lookup: false });
  expect(changes[0].audio_features_lookup).toBe(false);
  await edit(form("audio_features_lookup"), {}, ["audio_features_lookup"]);
  expect(changes[1]).not.toHaveProperty("audio_features_lookup");
  expect(form("audio_features_lookup").data.audio_features_lookup).toBe(true);
});

it("allows replacing a malformed speakers list and repairing a null room", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { editor, root, form, edit, changes } = await mount({
    ...stub,
    ...parse("speakers: invalid"),
  });
  expect(root.querySelector("fieldset")).toBeNull();
  root.querySelector("button")!.click();
  await editor.updateComplete;
  await edit(form("entity_id"), { ...stub.speakers[0] });
  expect(changes.at(-1)).toEqual(stub);

  editor.setConfig({
    ...stub,
    speakers: [null, ...stub.speakers],
  } as unknown as CardConfig);
  await editor.updateComplete;
  expect(root.querySelectorAll("fieldset")).toHaveLength(2);
  const den = {
    entity_id: "media_player.den",
    label: "Den",
    spotify_name: "Den",
  };
  await edit(form("entity_id"), den);
  expect(changes.at(-1)).toEqual({
    ...stub,
    speakers: [den, ...stub.speakers],
  });
});

it("leaves a mismatched default unselected so the only room can be selected", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { editor, root, changes } = await mount({
    ...stub,
    default_speaker: "media_player.missing",
  });
  const radio = root.querySelector("input")!;
  expect(radio.checked).toBe(false);
  radio.click();
  await editor.updateComplete;
  expect(changes).toEqual([stub]);
});

it("keeps the selected room when removing an earlier room", async () => {
  const yaml = parse(readFileSync("ha-config/example-card.yaml", "utf8"));
  const [first, , last] = yaml.speakers;
  yaml.default_speaker = last.entity_id;
  const { editor, root, changes, form } = await mount(yaml);
  root.querySelectorAll<HTMLButtonElement>("fieldset button")[1].click();
  await editor.updateComplete;
  expect(changes[0]).toEqual({ ...yaml, speakers: [first, last] });
  expect(form("entity_id", 1).data).toEqual(last);
  expect(root.querySelectorAll("input")[1].checked).toBe(true);
});

it("edits the stub, changes the default room, and keeps incomplete or duplicate rooms out of the preview", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { editor, root, changes, form, edit } = await mount(stub);
  const first = { ...stub.speakers[0], entity_id: "media_player.den" };
  await edit(form("entity_id"), first);
  expect(changes.at(-1)).toEqual({
    ...stub,
    speakers: [first],
    default_speaker: first.entity_id,
  });
  root.querySelector("button")!.click();
  await editor.updateComplete;
  expect(root.querySelector('[role="alert"]')).toBeTruthy();
  await edit(form("entity_id", 1), first);
  expect(changes).toHaveLength(1);
  const second = {
    entity_id: "media_player.bed",
    label: "Bedroom",
    spotify_name: "Upstairs",
  };
  await edit(form("entity_id", 1), second);
  expect(root.querySelector('[role="alert"]')).toBeNull();
  expect(changes.at(-1)?.default_speaker).toBe(first.entity_id);
  root.querySelectorAll("input")[1].click();
  await editor.updateComplete;
  expect(changes.at(-1)).toEqual({
    ...stub,
    speakers: [first, second],
    default_speaker: second.entity_id,
  });
  root.querySelectorAll<HTMLButtonElement>("fieldset button")[1].click();
  await editor.updateComplete;
  expect(changes.at(-1)).toEqual(changes[0]);
  expect(root.querySelector("fieldset button")).toBeNull();
  expect(stub.speakers[0].entity_id).toBe("media_player.living_room");
});

it("preserves all three room theme modes and explicit rotation settings", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { changes, form, edit } = await mount(stub);
  const appearance = form("per_room_theme");
  expect(appearance).toBe(form("visualizer_auto_rotate"));
  expect(appearance.data).toMatchObject({
    per_room_theme: "ask",
    visualizer_auto_rotate: false,
  });
  await edit(appearance, { per_room_theme: "always" });
  expect(changes.at(-1)).toStrictEqual({ ...stub, per_room_theme: true });
  expect(appearance.data.per_room_theme).toBe("always");
  await edit(appearance, {
    per_room_theme: "never",
    visualizer_auto_rotate: true,
  });
  expect(appearance.data.per_room_theme).toBe("never");
  await edit(appearance, { visualizer_auto_rotate: false });
  expect(changes.at(-1)).toStrictEqual({
    ...stub,
    per_room_theme: false,
    visualizer_auto_rotate: false,
  });
  await edit(appearance, { per_room_theme: "ask" }, ["visualizer_auto_rotate"]);
  expect(changes.at(-1)).toStrictEqual(stub);
});

it("starts rotation at the edited preset and advances on the next track", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { changes, form, edit, hass } = await mount(stub);
  await edit(form("visualizer_auto_rotate"), {
    visualizer_auto_rotate: true,
    visualizer_preset: "mesh_grid",
  });
  const card = document.createElement("spotify-sonos-card") as SpotifySonosCard;
  card.setConfig(changes[0]);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  document.body.append(card);
  async function play(title: string) {
    hass.states[stub.default_speaker] = {
      state: "playing",
      attributes: { source: "Spotify", media_title: title },
    };
    card.hass = { ...hass };
    await card.updateComplete;
    return card.shadowRoot!.querySelector("sonos-visualizer-canvas");
  }
  expect(await play("First")).toMatchObject({ preset: "mesh_grid" });
  expect(await play("Second")).toMatchObject({ preset: "equalizer_rings" });
});

it("uses the edited preset below the helper and browser preference", async () => {
  const stub = SpotifySonosCard.getStubConfig();
  const { changes, form, edit, hass } = await mount(stub);
  const helper = "input_select.style";
  await edit(form("visualizer_preset"), {
    visualizer_preset: "mesh_grid",
    visualizer_select_entity: helper,
  });
  const card = document.createElement("spotify-sonos-card") as SpotifySonosCard;
  expect(() => card.setConfig({ ...stub, visualizer_preset: "bad" })).toThrow(
    /visualizer_preset/,
  );
  card.setConfig(changes[0]);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  hass.states[stub.default_speaker] = {
    state: "playing",
    attributes: { source: "TV" },
  };
  document.body.append(card);
  async function expectPreset(preset: string) {
    card.hass = { ...hass };
    await card.updateComplete;
    expect(
      card.shadowRoot!.querySelector("sonos-visualizer-canvas"),
    ).toMatchObject({ preset });
  }
  await expectPreset("mesh_grid");
  localStorage.setItem("spotify-sonos-card:preset", "wavy_form");
  await expectPreset("wavy_form");
  hass.states[helper] = { state: "particle_dance", attributes: {} };
  await expectPreset("particle_dance");
});
