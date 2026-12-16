# Spotify Sonos Card

Run `npm ci` and `npm run dev` to try the card in a local demo. Open the address Vite prints. Use Node.js 24 or newer.

The demo uses simulated rooms and a small fictional music catalog. Use **Album color** to switch between eight covers. The card theme, controls and visualizer always follow the active artwork. Search for `Neon` to try playback. The source buttons switch between Spotify, TV, idle and local queue. No commands go to your speakers.

## Build and test

1. Run `npm test` for the state, service, canvas and card tests.
2. Run `npm run build` to type-check the project and generate `dist/spotify-sonos-card.js`. Only that JavaScript module goes on Home Assistant.

The six visualizers shape motion from track audio features (tempo, energy, loudness, danceability, acousticness and speechiness) fetched from `https://api.reccobeats.com/v1/audio-features` and cached in `sessionStorage`, combined with playback position, volume and mute state. Unindexed tracks, non-Spotify sources, offline environments and `audio_features_lookup: false` fall back to a deterministic seeded profile. Muted groups, zero volume and near-silent tracks flatline the visualizer and show `Muted` in the header. They do not use a microphone or analyze the audio stream. Tap the visualizer header to pick a style. Tap the room name for grouping and volume.

## Install manually on Home Assistant OS

1. Set up native Sonos and SpotifyPlus with Spotify Premium. Complete the SpotifyPlus desktop player OAuth2 setup for Sonos transfers. Configure the Spotify Connect app as a muted receiver named `HA Bounce`. Confirm it is muted before testing playback.
2. Merge the top-level entry in [ha-config/scripts.yaml](ha-config/scripts.yaml) into your scripts and reload scripts. Preserve existing entries. The script checks the requested URI and device before transferring. SpotifyPlus needs its separate librespot authorization to wake a sleeping bounce receiver.
3. Copy the built module to `/config/www/spotify-sonos-card.js`. Add `/local/spotify-sonos-card.js?v=1` as a JavaScript module in dashboard resources. Increment `v` when replacing the bundle.
4. Copy [ha-config/example-card.yaml](ha-config/example-card.yaml) into a manual card. Replace the sample entity IDs, labels and Spotify Connect device names. Include every possible group coordinator. For a wall display, put the card alone in a panel view.
5. To sync visualizers across devices, create an input select with the options `mirrored_bars`, `classic_spectrum`, `mesh_grid`, `equalizer_rings`, `wavy_form` and `particle_dance`. Uncomment `visualizer_select_entity` and set its entity ID. Otherwise the preset is saved in the current browser.

## SpotifyPlus handoff

Use the [Desktop Player authorization guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-desktop-player-authentication-configuration) for Sonos and the [librespot setup guide](https://github.com/thlucas1/homeassistantcomponent_spotifyplus/wiki/Device-Configuration-Options#spotify-connect-addon-librespot-support) for unattended receiver activation. Keep credentials outside the repository. A cold start first verifies the requested media on the muted receiver, then transfers to the Sonos coordinator and checks live playback. An existing native session skips the receiver. Failed verification triggers the local queue fallback.

## Checks before household use

- With a sleeping room selected, play a search result. Verify the room in the Spotify phone app and add a track there. Open **Up next** and verify the track appears within the configured polling interval.
- Group two speakers. Check that transport targets the coordinator, volume scales both rooms and unjoining restores independent control.
- Play TV or AirPlay audio. Check the source badge and disabled Spotify controls. Return to Spotify through search.
- Verify transfer failure behavior and the amber warning on the actual hardware. The script checks the live device name and playing state after transfer. A failed verification triggers a direct SpotifyPlus playback attempt. If that service also fails the card shows an error.
- Check animation smoothness on the intended tablet. The canvas tests verify drawing at double resolution. Frame rate depends on the device.

[SpotifyPlus fixtures](fixtures/spotifyplus-responses.json) contain selected fields from a real search, an empty queue and idle playback. Profile and device identifiers are excluded. Tests use synthetic data for populated queues and grouped speakers.
