# Spotify Sonos Card

A Home Assistant Lovelace dashboard card for controlling Spotify on Sonos speakers from wall panels, tablets, and desktop browsers.

In Home Assistant, Sonos and Spotify are split across two integrations: Sonos exposes speaker transport, volume, and multi-room grouping, while SpotifyPlus exposes search, queues, and library history, and sleeping Sonos speakers frequently disappear from Spotify Connect until woken. This card merges both into one player, keeps track metadata and playback progress in sync across external seeks, and automates waking idle Sonos rooms back into Spotify Connect (falling back to the Sonos local queue if handoff fails).

![Spotify Sonos Card](docs/screenshot.png)

## Features

- Full-bleed background audio visualizer (6 presets) with two built-in visual themes: **Album** (dynamic colors extracted from cover art) and **Dark Technical** (near-black blueprint grid with chrome/steel metallic visualizer rendering across all 6 presets, display & monospace typography).
- Per-track **Beat sync** (tap-to-sync and fine millisecond nudge in the Appearance overlay, remembered per track ID in `localStorage`) and optional **preset auto-rotate** on track changes.
- Optional **per-room theme memory** so each Sonos room can keep its own theme while other rooms fall back to your default theme resolution order.
- Unified Sonos + SpotifyPlus playback state with timeline sync across pauses, resumes, and external Spotify app seeks.
- Automated Spotify Connect handoff for waking sleeping Sonos speakers, with automatic Sonos local-queue fallback.
- Spotify search (tracks, albums, artists, playlists), recently played playlists, **Up next** queue viewer, and **Add to queue** for tracks.
- Multi-room Sonos management: room switching, join/unjoin, **Group all** / **Unjoin all**, per-room mute, and additive group volume.
- Sleep timer with `15` / `30` / `45` / `60 min` presets and custom `1–120 min` durations.
- Fullscreen kiosk mode using native fullscreen on desktop and a CSS viewport overlay on touch devices to avoid tablet keyboard lockups.

## Requirements

### Required
- **Home Assistant 2025.4 or newer** (required for variable scoping in `ha-config/scripts.yaml`).
- **Sonos integration** (built-in) for transport, volume, mute, grouping, and sleep timers.
- **SpotifyPlus integration** with a **Spotify Premium** account for search, Up Next queue, favorites, recently played playlists, and Spotify Connect transfers.

### Recommended (for waking sleeping speakers into Spotify Connect)
- **SpotifyPlus Desktop Player OAuth2 + librespot** so SpotifyPlus can wake and transfer to idle Sonos rooms (`force_activate_device: true`). See the [SpotifyPlus Desktop Player guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-desktop-player-authentication-configuration) and [librespot setup guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-connect-addon-librespot-support).
- **A muted Spotify Connect receiver** (default name `HA Bounce`, such as the HA OS Spotify Connect app) used to start playback cold before transferring to Sonos.

Without librespot auth or `HA Bounce`, already-active Spotify Connect sessions still work normally. Cold-starting a sleeping room falls back to **Sonos Local Queue** (amber badge) for tracks, albums, and playlists, where **Up next**, **Add to queue**, and artist URIs are unavailable until a Spotify Connect session is active.

### Optional
- **Internet access to `api.reccobeats.com`** for per-track audio features (tempo, energy, loudness, danceability, acousticness, speechiness). Set `audio_features_lookup: false` on offline networks to use the deterministic fallback without making external requests.
- **Optional `input_select` helpers** to sync the chosen visualizer style (`visualizer_select_entity`) or visual theme (`theme_select_entity`) across multiple tablets. Without them, each browser saves its choices in `localStorage`.

## How it works

### Controls and layout
- **Full-bleed visualizer and album colors:** The active cover art is centered over the visualizer background. Card tint, glow, border, and visualizer colors are extracted from the current artwork.
- **Top bar:** Shows the active source pill (`Spotify`, `Sonos`, `Sonos · <source>`, or amber `Local Queue`) on the left, and buttons on the right for **Search Spotify**, **Up next**, **Appearance** (theme & visualizer picker), **Speakers & groups** (with active room name and grouped room count), **Sleep timer** (with live countdown when active), and **Fullscreen**.
- **Search and recently played playlists:** Opening Search shows recently played playlists in rows (read from SpotifyPlus playback history, matched against your saved playlists, and merged with recent plays from this browser). Under **Tracks**, tap `+` to add a song to the active Spotify Connect queue.
- **Speakers and groups:** Switch the active room, join or unjoin individual speakers, use **Group all** / **Unjoin all**, and adjust individual or group volume. The group slider applies the same volume delta to every speaker in the group within `0–100%`.
- **Sleep timer:** Choose a preset (`15`, `30`, `45`, or `60 min`) or enter a custom duration (`1–120 min`, Sonos maximum is 7200 seconds).
- **Fullscreen kiosk:** Uses native browser fullscreen on desktop and a CSS viewport overlay on touch devices to avoid tablet WebView keyboard lockups.

### Themes
Two visual themes are built in:
- **`album`** (default): Extracts dominant primary, secondary, tint, glow, border, and visualizer colors from the active cover art, keeping white/monochrome covers readable on a dark surface.
- **`dark-technical`**: Near-black blueprint grid with chrome silver display headings, monospace technical labels, hairline borders, and metallic chrome/steel rendering ported across all six visualizer presets (with subtle low-alpha album-art tinting). Display (`Michroma`) and monospace (`IBM Plex Mono`) font subsets are bundled inline for offline LAN dashboards.

Switch themes live from the **Appearance** overlay in the top bar (saved per browser in `localStorage`), set `theme: dark-technical` in card YAML to choose a default, or configure `theme_select_entity` with an `input_select` helper containing options `album` and `dark-technical` to sync the active theme across tablets.

To remember a different theme per Sonos room entity, either set `per_room_theme: true` in card YAML or toggle **Remember for \<Room\>** in the Appearance overlay. Rooms without a saved per-room theme fall back to the standard resolution order.

Resolution order: per-room override (when set) → `theme_select_entity` state → `localStorage` → YAML `theme` → `album`. For users who do not use per-room memory, the resolution order is unchanged (`theme_select_entity` → `localStorage` → YAML `theme` → `album`).

### Visualizer behavior
Six presets are included: `mirrored_bars`, `classic_spectrum`, `mesh_grid`, `equalizer_rings`, `wavy_form`, and `particle_dance`.

The visualizer does not use a microphone or capture audio. It synthesizes 64 frequency bands from the track's ReccoBeats audio features (cached in `sessionStorage`), playback position, and volume, falling back to a track-seeded pattern when a track is unindexed or offline. Animation settles to a flat line when muted or at zero volume, respects `prefers-reduced-motion`, and pauses when the tab is hidden or an overlay is open.

- **Beat sync (per-track phase offset):** Because beat timestamps do not always align with `0:00`, open **Appearance → Beat sync** to tap along with the beat (**Tap on beat**) or fine-tune the phase with the `±25 ms` nudge buttons and millisecond slider. Offsets are normalized within one beat period and persisted per track ID in `localStorage`.
- **Preset auto-rotate:** Set `visualizer_auto_rotate: true` in card YAML (off by default) to automatically advance to the next visualizer preset on each track change.

## Screenshots

### Album theme
![Spotify Sonos Card — Album theme](docs/screenshot.png)

![Album theme — all 6 visualizer presets](docs/visualizers-album.png)

### Dark Technical theme
![Spotify Sonos Card — Dark Technical theme](docs/screenshot-dark-technical.png)

![Dark Technical theme — all 6 metallic visualizer presets](docs/visualizers-dark-technical.png)

### Spotify Connect handoff and fallback
When you start playback from the card, `script.spotify_play_on_sonos` checks whether the target Sonos coordinator is already the active Spotify Connect device:
1. **Already active:** Starts the track, album, artist, or playlist directly on Sonos.
2. **Cold start (sleeping speaker):** Starts playback on the muted `HA Bounce` receiver, verifies the requested URI is playing, and transfers the session to the Sonos coordinator.
3. **Fallback:** If verification fails for a track, album, or playlist, the script pauses `HA Bounce` and queues the Spotify URI directly on Sonos (`sonos_local_queue`), showing an amber `Local Queue` badge. Artist URIs retry Spotify Connect directly because Sonos share links do not support artist contexts.

When Sonos is playing a non-Spotify source (such as TV/HDMI or AirPlay), the card switches to Sonos transport controls and disables Spotify-only actions (**Up next**, **Shuffle**, **Repeat**).

## Installation

### 1. Install the card

**HACS / Home Assistant Marketplace (recommended)**
1. Open **HACS** (or **Settings → Marketplace**), open the top-right menu, and select **Custom repositories**.
2. Add `https://github.com/easilo/ha-spotify-visualizer-for-sonos` with category **Dashboard**.
3. Download **Spotify Sonos Card** and clear your browser or Companion App frontend cache.

**Manual installation**
1. Download `spotify-sonos-card.js` from the latest [GitHub Release](https://github.com/easilo/ha-spotify-visualizer-for-sonos/releases) (or build it locally with `npm run build`).
2. Copy it to `/config/www/spotify-sonos-card.js`.
3. In **Settings → Dashboards → ⋮ → Resources**, add `/local/spotify-sonos-card.js?v=1` as a **JavaScript module**. Increment `v` whenever you replace the file.

### 2. Add the playback script
Merge the `spotify_play_on_sonos` entry from [ha-config/scripts.yaml](ha-config/scripts.yaml) into your Home Assistant `scripts.yaml` (preserving existing scripts), then reload scripts under **Developer Tools → YAML → Scripts**.

Note: Home Assistant's UI Script Editor flattens YAML anchors on save; edit `scripts.yaml` in a file editor if you want to keep comments and anchors intact.

### 3. Add the card to a dashboard
Copy [ha-config/example-card.yaml](ha-config/example-card.yaml) into a manual dashboard card and replace the entity IDs and Spotify Connect speaker names with yours. Include every Sonos speaker that can act as a group coordinator. For a wall tablet, place the card in a Panel view.

```yaml
type: custom:spotify-sonos-card
spotifyplus_entity: media_player.spotifyplus_yourname
bounce_script: script.spotify_play_on_sonos
bounce_device_name: "HA Bounce"
# theme: album # album | dark-technical
# theme_select_entity: input_select.spotify_card_theme
# per_room_theme: false # remember theme per room entity
# visualizer_select_entity: input_select.spotify_visualizer_style
# visualizer_auto_rotate: false # cycle visualizer preset on each track change
# audio_features_lookup: true
default_speaker: media_player.living_room_sonos
poll_interval_seconds: 15
speakers:
  - entity_id: media_player.living_room_sonos
    spotify_name: "Living Room"
    label: "Living Room"
  - entity_id: media_player.kitchen_sonos
    spotify_name: "Kitchen"
    label: "Kitchen"
```

To sync the visualizer style across devices, create an `input_select` helper with the six preset IDs (`mirrored_bars`, `classic_spectrum`, `mesh_grid`, `equalizer_rings`, `wavy_form`, `particle_dance`) and set `visualizer_select_entity`. To sync the theme across devices, create an `input_select` helper with options `album` and `dark-technical` and set `theme_select_entity`.

## Local development

Requires Node.js 24 or newer.

```bash
npm ci
npm run dev    # local interactive demo with simulated rooms and artwork
npm test       # run Vitest unit and canvas tests
npm run build  # type-check and build dist/spotify-sonos-card.js
```
