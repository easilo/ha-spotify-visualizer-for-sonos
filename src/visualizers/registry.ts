import { mirroredBars } from "./presets/mirrored-bars";
import { classicSpectrum } from "./presets/classic-spectrum";
import { meshGrid } from "./presets/mesh-grid";
import { equalizerRings } from "./presets/equalizer-rings";
import { wavyForm } from "./presets/wavy-form";
import { particleDance } from "./presets/particle-dance";

// Each canvas owns any mutable animation state, including picker previews.
const factories = [
  () => mirroredBars,
  classicSpectrum,
  () => meshGrid,
  () => equalizerRings,
  () => wavyForm,
  particleDance,
];
export const presets = factories.map((create) => {
  const { id, label } = create();
  return { id, label, create };
});
export const createPreset = (id: string) =>
  (presets.find((p) => p.id === id) ?? presets[0]).create();
