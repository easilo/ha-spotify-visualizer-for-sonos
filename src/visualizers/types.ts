export interface VisualizerPalette {
  primary: string; // e.g., "#ff2d87" (locked pink or extracted vibrant)
  secondary: string; // complementary/shifted hue for gradients
  glow: string; // rgba glow tint
  surface: string; // dark canvas backdrop
}

export interface VisualizerFrame {
  time: number; // elapsed seconds
  dt: number; // delta time (clamped <= 0.05s)
  isPlaying: boolean;
  energy: number; // 0..1 overall smoothed energy
  beat: number; // 0..1 decaying beat impulse
  bands: Float32Array; // 64 normalized synthetic frequency bins (0..1)
  palette: VisualizerPalette;
}

export interface VisualizerPlugin {
  id: string;
  label: string;
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    frame: VisualizerFrame,
  ): void;
  reset?(): void;
}
