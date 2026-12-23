# v0.3.0

## Highlights

- **Dark Technical metallic visualizers:** Ported chrome and steel metallic rendering across all six visualizer presets (`mirrored_bars`, `classic_spectrum`, `mesh_grid`, `equalizer_rings`, `wavy_form`, `particle_dance`), keeping Album theme rendering pixel-identical and state-isolated across live theme switches.
- **Per-track beat phase offset:** Added **Tap on beat** (circular-mean phase estimation) and millisecond fine-nudge controls in the Appearance overlay, persisted per track ID in `localStorage` and applied directly in `AudioSynth` while keeping mute, hidden-tab, and reduced-motion behavior unchanged.
- **Preset auto-rotate:** Added optional `visualizer_auto_rotate: true` config (off by default) to cycle to the next visualizer preset on each track change.
- **Per-room theme memory:** Remember themes per Sonos room entity via `per_room_theme: true` or the **Remember for \<Room\>** toggle in the Appearance overlay, falling back cleanly to the existing theme resolution order (`theme_select_entity` → `localStorage` → YAML `theme` → `album`).

## Changes

- Add preset auto-rotate and per-room theme memory (206586a)
- Add per-track beat phase offset with tap-to-sync and fine nudge (32b1022)
- Keep album state isolated across theme switches and wrap particle angles (59c24b8)
- Port Dark Technical metallic rendering to all visualizer presets (30d3fd0)

**Full Changelog**: https://github.com/easilo/ha-spotify-visualizer-for-sonos/compare/v0.2.12...v0.3.0
