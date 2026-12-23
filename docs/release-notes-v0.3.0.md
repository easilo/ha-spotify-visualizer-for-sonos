# v0.3.0

The Dark Technical theme now gives all six visualizer presets a chrome and steel finish. Switching themes keeps the Album visualizers' animation state separate.

## Highlights

- **Per-track beat sync** lets you align the animation with the music in **Appearance → Beat sync**. Tap along, then adjust the offset with the ±25 ms buttons or slider. The browser remembers the offset for each track.
- **Preset auto-rotate** advances to the next visualizer on each track change. Enable it in the editor or set `visualizer_auto_rotate: true`. It is off by default.
- **Per-room theme memory** lets you choose **Remember for &lt;Room&gt;** in Appearance. Set `per_room_theme: true` to always save choices by room or `false` to use one theme across rooms. Omit the setting to keep the toggle.
- **Visual configuration editor** lets you set up SpotifyPlus, Sonos rooms, appearance, and playback directly in Home Assistant. Set the default preset with `visualizer_preset`. A helper or saved browser choice takes precedence.
- **Persistent ReccoBeats cache** reuses up to 200 track lookups across browser sessions in `localStorage`. The cache evicts the oldest entries first. Confirmed misses expire after 24 hours. Set `audio_features_lookup: false` to skip the cache and ReccoBeats requests.
- **Offscreen pause** stops animation when the visualizer scrolls out of view. It resumes with a fresh frame clock when visible, so the animation skips the time spent offscreen.

## Changes

- Expire and clear auto-rotate claims, scope stream fallback keys by title, and roll back rejected helper writes (04c00cc)
- Stabilize track identity for auto-rotate and beat offset migration, fix slider bounds and helper rollback (4cea327)
- Honor cleared Home Assistant fields and handle incomplete room configuration (1aec6f1)
- Prepare v0.3.0 release with visualizer screenshots, README updates, and release notes (66a1301)
- Add preset auto-rotate and per-room theme memory (206586a)
- Add per-track beat phase offset with tap-to-sync and fine nudge (32b1022)
- Pause offscreen visualizers and resume with a fresh frame clock (8a5573a)
- Persist up to 200 ReccoBeats results with oldest-first eviction (2bfbf04)
- Add a Home Assistant card editor and a configurable visualizer default (854dc04)
- Keep album state isolated across theme switches and wrap particle angles (59c24b8)
- Port Dark Technical metallic rendering to all visualizer presets (30d3fd0)

[Full changelog](https://github.com/easilo/ha-spotify-visualizer-for-sonos/compare/v0.2.12...v0.3.0)
