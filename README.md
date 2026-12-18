# Spotify Sonos Card

Run `npm ci` and `npm run dev` to try the card in a local demo. Open the address Vite prints. Use Node.js 24 or newer.

The demo uses simulated rooms and a small fictional music catalog. Use **Album color** to switch between eight covers. The card theme, controls and visualizer always follow the active artwork. Search for `Neon` to try playback. The source buttons switch between Spotify, TV, idle and local queue. No commands go to your speakers.

## Build and test

1. Run `npm test` for the state, service, canvas and card tests.
2. Run `npm run build` to type-check the project and generate `dist/spotify-sonos-card.js`. Only that JavaScript module goes on Home Assistant.

The six visualizers shape motion from track audio features (tempo, energy, loudness, danceability, acousticness and speechiness) fetched from `https://api.reccobeats.com/v1/audio-features` and cached in `sessionStorage`, combined with playback position, volume and mute state. Unindexed tracks, non-Spotify sources, offline environments and `audio_features_lookup: false` fall back to a deterministic seeded profile. Muted groups, zero volume and near-silent tracks settle to a flat line. Animation stops when the display is hidden, behind a dialog or settled. They do not use a microphone or analyze the audio stream. Tap the visualizer header to pick a style. Tap the room name for grouping and volume.

## Tablet controls

- Tap a favorite playlist or recent track to play it from the idle screen or an empty search. The card loads the shelf on first use.
- Tap the speaker icon to mute the group. Open the room list to mute one room, **Group all** available rooms or **Unjoin all**. The group slider adds the same volume change to each room, within its limits.
- Choose **Sleep timer** for 15, 30 or 60 minutes. Sonos runs the timer. The countdown reflects commands from this card and may differ after a reload or changes in another app.
- Select **Fullscreen** for kiosk mode. If the browser blocks fullscreen, the card fills the dashboard viewport.

## Install via HACS or manually on Home Assistant OS

For HACS, add this repository as a custom Dashboard repository. Release maintainers must attach `spotify-sonos-card.js` to each GitHub Release. For manual installation, follow all five steps below. With HACS, skip step 3.

1. Set up native Sonos and SpotifyPlus with Spotify Premium. Complete the SpotifyPlus desktop player OAuth2 setup for Sonos transfers. Configure the Spotify Connect app as a muted receiver named `HA Bounce`. Confirm it is muted before testing playback.
2. Merge the top-level entry in [ha-config/scripts.yaml](ha-config/scripts.yaml) into your scripts and reload scripts. Preserve existing entries. The script checks the requested URI and device before transferring. SpotifyPlus needs its separate librespot authorization to wake a sleeping bounce receiver.
3. Copy the built module to `/config/www/spotify-sonos-card.js`. Add `/local/spotify-sonos-card.js?v=1` as a JavaScript module in dashboard resources. Increment `v` when replacing the bundle.
4. Copy [ha-config/example-card.yaml](ha-config/example-card.yaml) into a manual card. Replace the sample entity IDs, labels and Spotify Connect device names. Include every possible group coordinator. For a wall display, put the card alone in a panel view.
5. To sync visualizers across devices, create an input select with the options `mirrored_bars`, `classic_spectrum`, `mesh_grid`, `equalizer_rings`, `wavy_form` and `particle_dance`. Uncomment `visualizer_select_entity` and set its entity ID. Otherwise the preset is saved in the current browser.

## SpotifyPlus handoff

Use the [Desktop Player authorization guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-desktop-player-authentication-configuration) for Sonos and the [librespot setup guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-connect-addon-librespot-support) for unattended receiver activation. Keep credentials outside the repository. A cold start first verifies the requested media on the muted receiver, then transfers to the Sonos coordinator and checks live playback. An existing native session skips the receiver. If verification fails, the card supplies the coordinator’s `sonos_entity_id` so Sonos can queue the track, album or playlist locally. Artist contexts and older callers without a Sonos entity use a direct Spotify Connect retry. The script verifies the retry before reporting success.

## Checks before household use

- With a sleeping room selected, play a search result. Verify the room in the Spotify phone app and add a track there. Open **Up next** and verify the track appears within the configured polling interval.
- Group two speakers. Check that transport targets the coordinator, volume scales both rooms and unjoining restores independent control.
- Play TV or AirPlay audio. Check the source badge and disabled Spotify controls. Return to Spotify through search.
- Verify transfer failure behavior and the amber warning on the actual hardware. The amber warning should appear only when the local queue takes over.
- Check animation smoothness on the intended tablet. The canvas tests verify drawing at double resolution. Frame rate depends on the device.

[SpotifyPlus fixtures](fixtures/spotifyplus-responses.json) contain selected fields from a real search, an empty queue and idle playback. Profile and device identifiers are excluded. Tests use synthetic data for populated queues and grouped speakers.
