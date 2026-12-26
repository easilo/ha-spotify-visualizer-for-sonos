import { SpotifySonosCard } from "./card";
import { SpotifySonosCardEditor } from "./components/card-editor";
import { VisualizerCanvas } from "./components/visualizer-canvas";

if (!customElements.get("sonos-visualizer-canvas"))
  customElements.define("sonos-visualizer-canvas", VisualizerCanvas);
if (!customElements.get("spotify-sonos-card-editor"))
  customElements.define("spotify-sonos-card-editor", SpotifySonosCardEditor);
if (!customElements.get("spotify-sonos-card")) {
  customElements.define("spotify-sonos-card", SpotifySonosCard);
  const host = window as Window & {
    customCards?: Array<{ type: string; name: string; description: string }>;
  };
  (host.customCards ??= []).push({
    type: "spotify-sonos-card",
    name: "Spotify Sonos Card",
    description:
      "Sonos playback, Spotify Connect, animated visualizers, and Album & Dark Technical themes.",
  });
}
