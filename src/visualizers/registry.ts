import type { VisualizerPlugin } from "./types";
import { mirroredBars } from "./presets/mirrored-bars";
import { classicSpectrum } from "./presets/classic-spectrum";
import { meshGrid } from "./presets/mesh-grid";
import { equalizerRings } from "./presets/equalizer-rings";
import { wavyForm } from "./presets/wavy-form";
import { particleDance } from "./presets/particle-dance";

export interface PresetEntry {
  id: string;
  label: string;
  create: () => VisualizerPlugin;
}

// Each canvas owns any mutable animation state, including picker previews.
export const presets: readonly PresetEntry[] = [
  { id: "mirrored_bars", label: "Mirrored Bars", create: () => mirroredBars },
  { id: "classic_spectrum", label: "Classic Spectrum", create: classicSpectrum },
  { id: "mesh_grid", label: "Mesh Grid", create: () => meshGrid },
  {
    id: "equalizer_rings",
    label: "Equalizer Rings",
    create: () => equalizerRings,
  },
  { id: "wavy_form", label: "Wavy Form", create: () => wavyForm },
  { id: "particle_dance", label: "Particle Dance", create: particleDance },
];

export const createPreset = (id: string): VisualizerPlugin =>
  (presets.find((p) => p.id === id) ?? presets[0]).create();

export function nextPresetId(currentId: string): string {
  const index = presets.findIndex((p) => p.id === currentId);
  return presets[(index + 1) % presets.length]!.id;
}
