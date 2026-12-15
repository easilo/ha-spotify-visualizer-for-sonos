# Spotify Sonos Card

Run `npm ci` and `npm run dev` to try the card in a local demo. Open the address Vite prints. Use Node.js 24 or newer.

The demo uses simulated rooms and a small fictional music catalog. Search for `Neon` to try playback. The source buttons switch between Spotify, TV, idle and local queue. No commands go to your speakers.

## Build and test

1. Run `npm test` for the state, service, canvas and card tests.
2. Run `npm run build` to type-check the project and generate `dist/spotify-sonos-card.js`. Only that JavaScript module goes on Home Assistant.

The six visualizers generate motion from track identity, volume and playback state. They do not use a microphone or analyze the audio stream. Tap the visualizer header to pick a style or lock the hot-pink theme. Tap the room name for grouping and volume.

## Install manually on Home Assistant OS

1. Set up native Sonos and SpotifyPlus with Spotify Premium and the desktop player authorization described in [the plan](spotify_sonos_card_implementation_plan.md#31-prerequisites). Configure the Spotify Connect app as a muted receiver named `HA Bounce`. Confirm it is muted before testing playback.
2. Merge the top-level entry in [ha-config/scripts.yaml](ha-config/scripts.yaml) into your scripts and reload scripts. Preserve existing entries. The script expects SpotifyPlus to be available even on the direct Sonos fallback path.
3. Copy the built module to `/config/www/spotify-sonos-card.js`. Add `/local/spotify-sonos-card.js?v=1` as a JavaScript module in dashboard resources. Increment `v` when replacing the bundle.
4. Copy [ha-config/example-card.yaml](ha-config/example-card.yaml) into a manual card. Replace the sample entity IDs, labels and Spotify Connect device names. Include every possible group coordinator. For a wall display, put the card alone in a panel view.
5. Optionally create an input select with the six preset IDs in [the plan](spotify_sonos_card_implementation_plan.md#33-optional-global-visualizer-helper). Uncomment `visualizer_select_entity` and set its entity ID. Otherwise the preset is saved in the current browser.

## Checks before household use

- With a sleeping room selected, play a search result. Verify the room in the Spotify phone app and add a track there. Open **Up next** and verify the track appears within the configured polling interval.
- Group two speakers. Check that transport targets the coordinator, volume scales both rooms and unjoining restores independent control.
- Play TV or AirPlay audio. Check the source badge and disabled Spotify controls. Return to Spotify through search.
- Verify transfer failure behavior and the amber warning on the actual hardware. The script checks the live device name and playing state after transfer. A failed verification triggers a direct SpotifyPlus playback attempt. If that service also fails the card shows an error.
- Check animation smoothness on the intended tablet. The canvas tests verify drawing at double resolution. Frame rate depends on the device.

[SpotifyPlus fixtures](fixtures/spotifyplus-responses.json) contain selected fields from a real search, an empty queue and idle playback. Profile and device identifiers are excluded. Tests use synthetic data for populated queues and grouped speakers.
