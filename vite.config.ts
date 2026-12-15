import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "spotify-sonos-card.js",
    },
    target: "es2022",
    outDir: "dist",
  },
});
