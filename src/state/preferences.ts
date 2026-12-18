import type { Hass } from "../types";
import { presets } from "../visualizers/registry";

const key = "spotify-sonos-card:";
export function read(keyName: string) {
  try {
    return localStorage.getItem(key + keyName);
  } catch {
    return null;
  }
}
export function save(keyName: string, value: string) {
  try {
    localStorage.setItem(key + keyName, value);
  } catch {
    /* Storage may be disabled in a kiosk. */
  }
}
export function presetId(hass: Hass, helper?: string) {
  const global = helper && hass.states[helper]?.state;
  return (
    presets.find((p) => p.id === global)?.id ??
    presets.find((p) => p.id === read("preset"))?.id ??
    presets[0].id
  );
}
export async function selectPreset(hass: Hass, id: string, helper?: string) {
  try {
    if (helper)
      await hass.callService("input_select", "select_option", {
        entity_id: helper,
        option: id,
      });
  } finally {
    save("preset", id);
  }
}
