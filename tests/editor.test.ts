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
  async function edit(target: Form, patch: Record<string, unknown>) {
    expect(target).toHaveProperty("hass", hass);
    target.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: { ...target.data, ...patch } },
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
  await edit(form("theme"), {
    theme_select_entity: undefined,
    visualizer_select_entity: "",
  });
  delete expected.theme_select_entity;
  delete expected.visualizer_select_entity;
  expect(changes.at(-1)).toStrictEqual(expected);
  expect(yaml).toEqual(original);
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
