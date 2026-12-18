export interface VisualizerPalette {
  primary: string; // extracted dominant album accent
  onPrimary?: string; // accessible foreground color over primary
  secondary: string; // complementary/shifted hue for gradients
  glow: string; // translucent glow tint
  glowSecondary?: string; // secondary ambient card glow
  tint?: string; // deep dark card glass tint derived from album art
  border?: string; // subtle album-tinted card border
  surface: string; // dark canvas backdrop
  metallic?: boolean; // enable metallic chrome specular highlights
}

export interface VisualizerFrame {
  time: number; // elapsed seconds
  dt: number; // delta time (clamped <= 0.05s)
  isPlaying: boolean;
  energy: number; // 0..1 overall smoothed energy
  beat: number; // 0..1 decaying beat impulse
  bands: Float32Array; // 64 normalized synthetic frequency bins (0..1)
  palette: VisualizerPalette;
  preview?: boolean;
  background?: boolean;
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
  isSettled?(): boolean;
}
