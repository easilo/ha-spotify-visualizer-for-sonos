# Spotify-Sonos Custom Lovelace Card — Implementation Plan

> **Target Environment:** Home Assistant OS (HA OS)
> **Frontend Stack:** TypeScript + Lit + Vite (single drop-in ES module bundle: `/config/www/spotify-sonos-card.js`)
> **Backend Dependencies:** `SpotifyPlus` (HACS custom integration), Native Home Assistant `Sonos` integration, Official HA OS `Spotify Connect` Add-on (`librespot`)
> **Scope:** Personal household setup operating under Spotify Web API Development Mode limits (Premium account, max 10 search results/request).

## 1. Executive Summary & Core Requirements

This project delivers a dark-themed, responsive "Now Playing" Home Assistant Lovelace card (usable as both a dashboard card and a `panel: true` wall-tablet view) with:

1. **Frictionless Two-Way Sync (HA ↔ Spotify Phone App ↔ Sonos):**
   * Local LAN instant state and transport control via native HA `Sonos` entities.
   * Cold-start playback from Home Assistant routed through a reusable HA bounce script (`script.spotify_play_on_sonos`) using a muted HA OS `Spotify Connect` (`librespot`) add-on + `SpotifyPlus` transfer, ensuring sessions remain native Spotify Connect streams so the phone app can view and add to the queue.
   * Live playback-state verification after transfer, with automatic fallback to Sonos Local Queue and an amber UI warning if the bounce or OAuth2 token ever fails.

2. **Multi-Room Sonos Control & Universal Fallback:**
   * Proportional group volume on the main slider; join/unjoin toggles and per-room volume sliders in the Speakers overlay.
   * Automatic group-coordinator resolution (`group_members[0]`) before any Spotify Connect handoff so targeting a grouped follower speaker never fails.
   * Graceful display and control of non-Spotify Sonos sources (HDMI-ARC TV, AirPlay, Sonos Radio) with a live source badge, plus 1-tap takeover back to Spotify Connect via Search.

3. **Spotify Search & Synced Queue Overlays:**
   * Search filter pills (`Tracks`, `Albums`, `Artists`, `Playlists`) with `Play Now` and `+ Queue` actions.
   * Live "Up Next" queue drawer synced with Spotify Connect, smart sequential skip-forward for tracks 1–5 spots ahead, and a confirmation prompt before replacing the queue for tracks 6+ down.

4. **Pluggable 100% Procedural 2D Canvas Visualizer Engine:**
   * Zero microphone permissions, zero HTTPS requirement, zero heavy 3D/WebGL dependencies.
   * 6 v1 presets (`Mirrored Bars`, `Classic Spectrum`, `Mesh Grid`, `Equalizer Rings`, `Wavy Form`, `Particle Dance`) behind a clean plugin interface.
   * Dynamic accent color extraction from album art by default (with CORS-safe fallback), plus a toggle to lock the static hot-pink palette.
   * Per-device `localStorage` persistence with optional HA `input_select` entity binding for global sync/automations.

## 2. System Architecture & Data Flow

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                 spotify-sonos-card.js (TypeScript + Lit)                 │
│  ┌──────────────┐  ┌──────────────────────┐  ┌────────────────────────┐  │
│  │ Now Playing  │  │ 2D Canvas Visualizer │  │ Overlays:              │  │
│  │ + Scrubber   │  │ Engine (6 Plugins)   │  │ Search / Queue /       │  │
│  │ + Theme Art  │  │ (100% Procedural)    │  │ Speakers / Visualizers │  │
│  └──────┬───────┘  └──────────────────────┘  └───────────┬────────────┘  │
│         └────────────────────┬───────────────────────────┘               │
│                    Hybrid State Engine (Store)                           │
└───────────────┬──────────────────────────────────────────┬───────────────┘
                │ Local LAN Push (instant)                 │ WS Services (~15s poll + on-demand)
                ▼                                          ▼
┌───────────────────────────────┐        ┌─────────────────────────────────┐
│   Native HA Sonos Entities    │        │   SpotifyPlus Integration       │
│ • Play/Pause/Skip/Seek        │        │ • Search (Tracks/Albums/etc.)   │
│ • Proportional Group Volume   │        │ • Live "Up Next" Queue          │
│ • media_player.join / unjoin  │        │ • Transfer & Play Services      │
│ • Coordinator Resolution      │        │ • Live Playback State Check     │
│ • Non-Spotify fallback (TV)   │        │ • Desktop OAuth2 Token Cache    │
└───────────────────────────────┘        └────────────────┬────────────────┘
                                                          │ Cold-Start Bounce
                                                          ▼
                                         ┌─────────────────────────────────┐
                                         │ script.spotify_play_on_sonos    │
                                         │ 1. Skip if Sonos Connect active │
                                         │ 2. Start on muted HA librespot  │
                                         │ 3. Transfer session → Sonos     │
                                         │ 4. Verify via live API state    │
                                         │ 5. Fallback → Sonos Local Queue │
                                         └─────────────────────────────────┘
```

## 3. Home Assistant OS Backend Configuration

### 3.1 Prerequisites

1. Install `SpotifyPlus` (`thlucas1/homeassistantcomponent_spotifyplus`) via HACS and authorize with a Spotify Premium Developer App.
2. Complete SpotifyPlus's one-time **Spotify Desktop Player OAuth2 token** setup (`/config/.storage/spotifyplus_tokens.json`) so `spotifyplus.player_transfer_playback` can wake Sonos speakers into native Spotify Connect.
3. Install the official **HA OS Spotify Connect Add-on** configured as a silent bounce receiver on the same subnet as the Sonos speakers:

```yaml
name: HA Bounce
initial_volume: 0
bitrate: 160
```

### 3.2 Reusable Bounce Script (`scripts.yaml`)

> **Important:** After `player_transfer_playback`, this script calls `spotifyplus.get_player_playback_state` directly instead of reading the cached `state_attr(spotifyplus_entity, 'source')` attribute. This prevents false bounce-failure fallbacks caused by HA's 15–30s polling interval.

```yaml
spotify_play_on_sonos:
  alias: "Spotify Play on Sonos (Connect Bounce)"
  mode: queued
  fields:
    spotifyplus_entity:
      description: "SpotifyPlus media_player entity_id"
      example: "media_player.spotifyplus_yourname"
    target_sonos_name:
      description: "Exact Spotify Connect device name of the target Sonos coordinator room"
      example: "Living Room"
    bounce_device_name:
      description: "Name of the silent HA OS Spotify Connect add-on"
      default: "HA Bounce"
    uri:
      description: "Spotify URI (track, album, playlist, or artist)"
      example: "spotify:track:0U0ldCRmgCqhVvD6ksG63j"
    shuffle:
      description: "Optional shuffle state for context playback"
      default: false
  sequence:
    - variables:
        is_track: "{{ uri.startswith('spotify:track:') }}"
        active_source: "{{ state_attr(spotifyplus_entity, 'source') | default('') }}"
        is_already_active: >-
          {{ states(spotifyplus_entity) in ['playing', 'paused']
             and active_source | lower == target_sonos_name | lower }}

    - action: media_player.turn_on
      target:
        entity_id: "{{ spotifyplus_entity }}"

    - choose:
        # PATH 1: Sonos already holds an active Spotify Connect session — play directly
        - conditions:
            - condition: template
              value_template: "{{ is_already_active }}"
          sequence:
            - if: "{{ is_track }}"
              then:
                - action: spotifyplus.player_media_play_tracks
                  data:
                    entity_id: "{{ spotifyplus_entity }}"
                    uris: "{{ uri }}"
                    device_id: "{{ target_sonos_name }}"
              else:
                - action: spotifyplus.player_media_play_context
                  data:
                    entity_id: "{{ spotifyplus_entity }}"
                    context_uri: "{{ uri }}"
                    device_id: "{{ target_sonos_name }}"
                    shuffle: "{{ shuffle }}"
            - variables:
                sync_result:
                  mode: "spotify_connect"
                  bounced: false
                  warning: ""
            - stop: "Started directly on active Sonos Spotify Connect session"
              response_variable: sync_result

      # PATH 2: Cold start — bounce through muted HA librespot, then transfer to Sonos
      default:
        - action: "{{ 'spotifyplus.player_media_play_tracks' if is_track else 'spotifyplus.player_media_play_context' }}"
          continue_on_error: true
          data: >-
            {% if is_track %}
              {{ {'entity_id': spotifyplus_entity, 'uris': uri, 'device_id': bounce_device_name} }}
            {% else %}
              {{ {'entity_id': spotifyplus_entity, 'context_uri': uri, 'device_id': bounce_device_name, 'shuffle': shuffle} }}
            {% endif %}
        - delay:
            milliseconds: 900
        - action: spotifyplus.player_transfer_playback
          continue_on_error: true
          data:
            entity_id: "{{ spotifyplus_entity }}"
            device_id: "{{ target_sonos_name }}"
            play: true
            delay: 0.5
            refresh_device_list: true
            force_activate_device: true
        - delay:
            seconds: 1

        # Query live playback state directly (do not rely on stale polled state_attr)
        - action: spotifyplus.get_player_playback_state
          continue_on_error: true
          data:
            entity_id: "{{ spotifyplus_entity }}"
          response_variable: live_state

        - variables:
            live_device_name: >-
              {{ live_state.result.device.name | default('') if live_state is defined and live_state.result is defined and live_state.result.device is defined else '' }}

        - if:
            - condition: template
              value_template: "{{ live_device_name | lower == target_sonos_name | lower }}"
          then:
            - action: homeassistant.update_entity
              target:
                entity_id: "{{ spotifyplus_entity }}"
            - variables:
                sync_result:
                  mode: "spotify_connect"
                  bounced: true
                  warning: ""
            - stop: "Bounced to Sonos Spotify Connect"
              response_variable: sync_result
          else:
            # Fallback: play directly via SpotifyPlus (Sonos Local Queue) so music still plays
            - if: "{{ is_track }}"
              then:
                - action: spotifyplus.player_media_play_tracks
                  data:
                    entity_id: "{{ spotifyplus_entity }}"
                    uris: "{{ uri }}"
                    device_id: "{{ target_sonos_name }}"
              else:
                - action: spotifyplus.player_media_play_context
                  data:
                    entity_id: "{{ spotifyplus_entity }}"
                    context_uri: "{{ uri }}"
                    device_id: "{{ target_sonos_name }}"
                    shuffle: "{{ shuffle }}"
            - variables:
                sync_result:
                  mode: "sonos_local_queue"
                  bounced: false
                  warning: "Bounce failed"
            - stop: "Fell back to Sonos Local Queue"
              response_variable: sync_result
```

### 3.3 Optional Global Visualizer Helper (`configuration.yaml`)

```yaml
input_select:
  spotify_visualizer_style:
    name: "Spotify Visualizer Style"
    options:
      - mirrored_bars
      - classic_spectrum
      - mesh_grid
      - equalizer_rings
      - wavy_form
      - particle_dance
    initial: mirrored_bars
```

### 3.4 Lovelace Card YAML Configuration

```yaml
type: custom:spotify-sonos-card
spotifyplus_entity: media_player.spotifyplus_yourname
bounce_script: script.spotify_play_on_sonos
bounce_device_name: "HA Bounce"
visualizer_select_entity: input_select.spotify_visualizer_style # optional
default_speaker: media_player.living_room_sonos
poll_interval_seconds: 15
speakers:
  - entity_id: media_player.living_room_sonos
    spotify_name: "Living Room"
    label: "Living Room"
  - entity_id: media_player.kitchen_sonos
    spotify_name: "Kitchen"
    label: "Kitchen"
  - entity_id: media_player.bedroom_sonos
    spotify_name: "Bedroom"
    label: "Bedroom"
```

## 4. Repository & Frontend Module Tree

```text
spotify-sonos-card/
├── package.json
├── tsconfig.json
├── vite.config.ts                     # Single ES bundle -> dist/spotify-sonos-card.js
├── hacs.json                          # Ready for optional HACS distribution
├── fixtures/
│   └── spotifyplus-responses.json     # Captured live HA Developer Tools payloads (Search + Queue + State)
├── ha-config/
│   ├── scripts.yaml                   # Reference copy of script.spotify_play_on_sonos
│   └── example-card.yaml              # Reference Lovelace YAML
└── src/
    ├── index.ts                       # customElements.define + window.customCards registration
    ├── card.ts                        # Main <spotify-sonos-card> LitElement shell & responsive layout
    ├── types.ts                       # Config schema, HA state types, Queue/Search DTOs
    ├── styles/
    │   └── card.styles.ts             # Dark glass palette, dynamic CSS custom properties (--accent-*)
    ├── state/
    │   ├── hybrid-store.ts            # Merges native Sonos push state + SpotifyPlus metadata + scrubber
    │   ├── spotify-service.ts         # Typed wrappers around hass.callWS / callService (parsed against fixtures/)
    │   ├── sonos-service.ts           # Proportional group volume, join/unjoin, coordinator resolution
    │   ├── color-extractor.ts         # CORS-safe offscreen Canvas accent extractor + pink lock fallback
    │   └── preferences.ts             # localStorage + optional input_select two-way sync
    ├── components/
    │   ├── now-playing-view.ts        # Default mockup face (album art, title, scrubber, controls, footer)
    │   ├── idle-view.ts               # Dimmed last-played art, breathing baseline, 1-tap "Search Spotify"
    │   ├── visualizer-canvas.ts       # High-DPI Canvas host, 60 FPS loop, procedural beat/energy synth
    │   └── overlays/
    │       ├── overlay-shell.ts       # Reusable slide-over / modal backdrop with Esc & swipe close
    │       ├── search-overlay.ts      # Tracks/Albums/Artists/Playlists pills, Play Now & + Queue
    │       ├── queue-overlay.ts       # Synced "Up Next" list, smart skip (1–5) vs confirm (6+)
    │       ├── speakers-overlay.ts    # Active room selector, Sonos group join/unjoin, per-room sliders
    │       └── visualizer-overlay.ts  # 2-col thumbnail card grid + color lock toggle
    └── visualizers/
        ├── types.ts                   # VisualizerPlugin interface + VisualizerFrame payload
        ├── registry.ts                # Plugin map + preview generator for picker thumbnails
        ├── audio-synth.ts             # Deterministic organic multi-band energy & beat envelope generator
        └── presets/
            ├── mirrored-bars.ts       # Preset 1: Default mockup spectrum + reflection + Hz labels
            ├── classic-spectrum.ts    # Preset 2: Segmented LED equalizer bars
            ├── mesh-grid.ts           # Preset 3: 3D-projected undulating wireframe terrain
            ├── equalizer-rings.ts     # Preset 4: Concentric perspective tunnel rings
            ├── wavy-form.ts           # Preset 5: Layered neon horizon wave ribbons
            └── particle-dance.ts      # Preset 6: Velocity-pulsing reactive particle field
```

## 5. Hybrid State Engine & Home Assistant API Matrix

### 5.1 State Resolution Rules (`hybrid-store.ts`)

* **Mandatory Group Coordinator Resolution:** Whenever a user targets any configured Sonos speaker (for `Play Now`, `Switch Active Room`, or transport commands), `sonos-service.ts` **must** check `attributes.group_members`. If the speaker belongs to a multi-room Sonos group, resolve to `group_members[0]` (the group coordinator) and pass the coordinator's `spotify_name` to `script.spotify_play_on_sonos` / `spotifyplus.player_transfer_playback`. This avoids follower-speaker transfer failures.
* **Session Mode Classification:**
  * `spotify_connect`: Sonos plays Spotify AND `SpotifyPlus` active `source` matches the coordinator's `spotify_name`. Footer: `• Spotify Connect · N speakers`.
  * `sonos_local_queue`: Bounce script returned `mode: "sonos_local_queue"` OR Sonos plays Spotify without a matching active `SpotifyPlus` Connect source. Footer (amber): `• Sonos Local Queue · Bounce failed`.
  * `sonos_other`: Sonos plays non-Spotify audio (HDMI-ARC TV, AirPlay, Sonos Radio). Top-right badge swaps to `Sonos · <Source>`; Spotify-only controls (shuffle/repeat/queue) disable cleanly while transport, volume, grouping, and visualizer remain active.
  * `idle`: Active Sonos is `idle`/`off` or `paused` > 5 minutes. Renders `idle-view.ts`.
* **1-Second Client Scrubber:** Anchors to Sonos `media_position` + `media_position_updated_at`, interpolating every 1,000 ms while `playing`. Scrubbing debounces a single `media_player.media_seek` call.
* **Proportional Group Volume (`sonos-service.ts`):** Computes ratio delta against group average volume and scales each grouped member proportionally (clamped `[0.0, 1.0]`), dispatching parallel `media_player.volume_set` calls debounced at 120 ms.

### 5.2 Service Call Matrix & Response Envelope Contract

> **Important:**
> 1. Services returning data (Search, Queue, Bounce Script) **must** use `hass.callWS({ type: 'call_service', domain, service, service_data, return_response: true })`.
> 2. `SpotifyPlus` wraps Spotify Web API data inside its own response envelope (e.g., `response.response.result.items...`), **not** raw Spotify Web API root JSON. `spotify-service.ts` must parse defensively against `fixtures/spotifyplus-responses.json` (supporting both `res.response?.result` and `res.result` unwrapping).

| UI Action | Target | Service & Payload |
| :--- | :--- | :--- |
| **Play / Pause / Next / Prev** | Native Sonos (coordinator) | `media_player.media_play_pause`, `media_next_track`, `media_previous_track` |
| **Scrubber Seek** | Native Sonos (coordinator) | `media_player.media_seek` (`seek_position`) |
| **Shuffle / Repeat** | SpotifyPlus (or Sonos) | `media_player.shuffle_set` / `media_player.repeat_set` |
| **Main Volume Slider** | Native Sonos (`group_members`) | Proportional `media_player.volume_set` (`volume_level`) per member |
| **Join / Unjoin Sonos Room** | Native Sonos | `media_player.join` (`entity_id: coordinator`, `group_members`) / `media_player.unjoin` |
| **Search Spotify** | SpotifyPlus (`return_response: true`) | `spotifyplus.search_tracks` / `search_albums` / `search_artists` / `search_playlists` (`criteria`, `limit_total: 10`) |
| **Play Now (Search)** | Bounce Script (`return_response: true`) | `script.spotify_play_on_sonos` (`spotifyplus_entity`, `target_sonos_name` [coordinator], `uri`) |
| **+ Queue (Search)** | SpotifyPlus | `spotifyplus.add_player_queue_items` (`entity_id`, `uris`) |
| **Fetch Live Queue** | SpotifyPlus (`return_response: true`) | `spotifyplus.get_player_queue_info` (`entity_id`) |
| **Tap Queue Track (Pos 1–5)** | Native Sonos (coordinator) | Sequential `media_player.media_next_track` × *N* (350 ms spacing) |
| **Tap Queue Track (Pos 6+)** | Bounce Script (after confirm) | `script.spotify_play_on_sonos` with tapped track URI |
| **Switch Active Room** | SpotifyPlus | `spotifyplus.player_transfer_playback` (`device_id` [coordinator], `play: true`, `force_activate_device: true`) |

## 6. UI/UX & Overlay Specifications

### 6.1 Default Face Layout & Triggers

* **Top Bar:** `Now playing` headline (left); compact dark glass icon pills for **Search** and **Queue** beside the **`Spotify`** (or `Sonos · <Source>`) badge (right).
* **Left Pane:** Square rounded album artwork (`1:1`), bold track title, `Artist · Album` subtitle.
* **Right Pane (Visualizer Card):**
  * Tappable header (`~ AUDIO VISUALIZER` + `LIVE` pill) → opens **Visualizer Picker**.
  * 2D Canvas host.
  * Tappable footer (`Playing on <Room>` + `STEREO OUTPUT` / `GROUPED · N ROOMS`) → opens **Speakers & Groups**.
* **Transport & Scrubber:** Full-width thin scrubber with glowing thumb, elapsed/duration labels, status dot, centered `Shuffle · Prev · Play/Pause (accent circle) · Next · Repeat`, right-aligned volume slider.
* **Bottom Footer:** Live Sync Status pill (left) and `HOME ASSISTANT / MEDIA` label (right).

### 6.2 Responsive Breakpoints & Idle State

* **Landscape (`>= 760px`):** 2-column wall-tablet / desktop layout.
* **Portrait (`< 760px`):** Stacked mobile layout (compact header → art + metadata row → 180px visualizer → scrubber → transport + volume).
* **Idle State:** Faded last-played art (40% opacity), low-amplitude breathing visualizer baseline, centered glowing **"Search Spotify"** CTA button.

### 6.3 Overlays

* **Search Overlay:** Auto-focused input (350 ms debounce), filter pills (`Tracks`, `Albums`, `Artists`, `Playlists`), up to 10 results with thumbnail, title/subtitle, `Play Now`, and `+ Queue` (Tracks only, with checkmark feedback).
* **Queue Overlay:** "Now Playing" + synced "Up Next" list, `+ Add Songs` CTA to Search, smart skip-forward (positions 1–5), inline confirmation banner for positions 6+.
* **Speakers & Groups Overlay:** Configured Sonos rooms with active indicator, tap room to transfer Spotify Connect, join/unjoin toggle pill, individual per-room volume sliders.
* **Visualizer Picker Overlay:** 2-column visual preset grid with live miniature canvas previews + top toggle for **Dynamic Album Colors** vs. **Lock Hot-Pink Theme**.

## 7. Pluggable 2D Canvas Visualizer Engine

### 7.1 Plugin Interface (`src/visualizers/types.ts`)

```ts
export interface VisualizerPalette {
  primary: string;      // e.g., "#ff2d87" (locked pink or extracted vibrant)
  secondary: string;    // complementary/shifted hue for gradients
  glow: string;         // rgba glow tint
  surface: string;      // dark canvas backdrop
}

export interface VisualizerFrame {
  time: number;         // elapsed seconds
  dt: number;           // delta time (clamped <= 0.05s)
  isPlaying: boolean;
  energy: number;       // 0..1 overall smoothed energy
  beat: number;         // 0..1 decaying beat impulse
  bands: Float32Array;  // 64 normalized synthetic frequency bins (0..1)
  palette: VisualizerPalette;
}

export interface VisualizerPlugin {
  id: string;
  label: string;
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    frame: VisualizerFrame
  ): void;
  reset?(): void;
}
```

### 7.2 Procedural Synthesizer (`audio-synth.ts`)

* Hashes `track_uri` / title to seed a stable pseudo-BPM (`92–134 BPM`) and spectral profile.
* Combines 3 layered harmonic waves across 64 bins + downbeat bass impulses, attack `0.35`, decay `0.12`, scaled gently by volume.
* Smoothly eases to an 8% idle breathing floor when paused; pauses `requestAnimationFrame` when `document.hidden === true`.

### 7.3 v1 Presets

1. `mirrored_bars`: 48–64 rounded vertical bars with 30% downward reflection, subtle gridlines, and `20 Hz`–`20 kHz` ticks.
2. `classic_spectrum`: Segmented LED equalizer blocks with falling peak-hold caps.
3. `mesh_grid`: Perspective-projected 3D wireframe terrain displaced by radial `bands`.
4. `equalizer_rings`: 18 concentric perspective rings receding into a vanishing point, perturbed radially.
5. `wavy_form`: 12 layered translucent glowing Bezier ribbon waves with additive (`lighter`) blending.
6. `particle_dance`: 120 pooled particles orbiting and bursting radially on `frame.beat` peaks (zero per-frame GC).

### 7.4 Dynamic Color Extraction (`color-extractor.ts`)

* Draws active artwork onto a `24×24` offscreen Canvas via HA's `/api/media_player_proxy/...` URL with `img.crossOrigin = 'anonymous'`.
* Wraps `ctx.getImageData(...)` in a `try/catch` block so any CORS-tainted artwork URL safely falls back to the default hot-pink palette (`#ff2d87` / `#ff66b2`) without throwing.
* Scores pixels by `saturation * luminance`, clamping lightness to `[52%, 68%]` for dark-surface contrast.
* Writes `--accent-primary`, `--accent-secondary`, and `--accent-glow` to `:host`, or locks directly to `#ff2d87` / `#ff66b2` when pink lock is enabled.

## 8. Pre-Flight Smoke Test (Run Before Deploying Subagents)

Before pointing Astra 6.3 at this repository, run these 3 quick checks in Home Assistant **Developer Tools → Actions** (~10 minutes):

1. **Verify the Bounce on Hardware:** Start a track on `HA Bounce`, call `spotifyplus.player_transfer_playback` targeting a sleeping Sonos room, and confirm the Spotify phone app displays the track with **Add to Queue** active.
2. **Capture Live `SpotifyPlus` JSON Fixtures:** Run `spotifyplus.search_tracks` and `spotifyplus.get_player_queue_info` once in Developer Tools, and save the exact returned JSON into `fixtures/spotifyplus-responses.json` so Agent B parses the real response envelope on the first build.
3. **Verify `get_player_playback_state` Shape:** Run `spotifyplus.get_player_playback_state` and confirm `result.device.name` matches the path used in `scripts.yaml` (Section 3.2).

## 9. Orchestrator Subagent Workstreams (Parallel Execution Guide)

This project decomposes into **4 parallel subagent workstreams** followed by **1 integration/build pass**:

| Workstream | Files Owned | Dependencies | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **Agent A: Scaffold & Build** | `package.json`, `tsconfig.json`, `vite.config.ts`, `hacs.json`, `src/types.ts`, `ha-config/*` | None (run first) | `npm run build` outputs single ES bundle `dist/spotify-sonos-card.js` with zero TS errors. |
| **Agent B: Hybrid State & Services** | `src/state/hybrid-store.ts`, `spotify-service.ts`, `sonos-service.ts`, `color-extractor.ts`, `preferences.ts` | `src/types.ts`, `fixtures/spotifyplus-responses.json` | Coordinator resolution (`group_members[0]`), proportional group volume math, `callWS` response parsing against fixtures, CORS-safe color extraction fallback, and `localStorage` + `input_select` sync all unit-tested. |
| **Agent C: Visualizer Engine & Presets** | `src/visualizers/*`, `src/components/visualizer-canvas.ts` | `src/types.ts` | All 6 presets render at 60 FPS on HiDPI canvas, respect `palette` and `isPlaying`, pause on `document.hidden`, and expose preview rendering for the picker. |
| **Agent D: UI Shell & Overlays** | `src/styles/card.styles.ts`, `src/card.ts`, `src/index.ts`, `src/components/now-playing-view.ts`, `idle-view.ts`, `src/components/overlays/*` | `src/types.ts`, Store & Visualizer interfaces | Faithful dark mockup face, responsive `<760px` portrait layout, idle state, all 4 overlays wired to store actions, zero layout shift. |
| **Final Pass: Integration & QA** | Full repo | Agents A–D | `npm run build` succeeds cleanly; bundle size verified; manual checklist ready for HA OS `/config/www/` deployment. |

## 10. Build & HA OS Deployment

### `vite.config.ts`

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'spotify-sonos-card.js',
    },
    outDir: 'dist',
    minify: 'esbuild',
  },
});
```

### Deployment Checklist

1. Run `npm install && npm run build`.
2. Copy `dist/spotify-sonos-card.js` to `/config/www/spotify-sonos-card.js` on HA OS.
3. Add Lovelace Resource: `/local/spotify-sonos-card.js?v=1` (`JavaScript Module`).
4. Add `script.spotify_play_on_sonos` to `scripts.yaml` and reload Scripts.
5. Add the card YAML to a dashboard or `panel: true` view and verify:
   * Cold-start Search → `Play Now` bounces onto Sonos and syncs with the Spotify phone app.
   * Phone "Add to Queue" appears in the card's Queue drawer.
   * Multi-room Sonos grouping + proportional volume works smoothly.
   * Non-Spotify Sonos source (e.g., TV/AirPlay) degrades gracefully with a live source badge.