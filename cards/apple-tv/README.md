# Apple TV remote

Requires the Home Assistant [Apple TV integration](https://www.home-assistant.io/integrations/apple_tv/). The controls use Polish labels. No third-party card dependencies are required.

1. Copy `iox-apple-tv.js` to `/config/www/iox-apple-tv.js`. If you just created the www directory, restart Home Assistant.
2. In Settings → Dashboards → Resources, add `/local/iox-apple-tv.js?v=2` as a JavaScript module once. Increment the version query when replacing the file and reload the browser.
3. Add a manual card on any dashboard. Use the player and remote from the same Apple TV device.

```yaml
type: custom:iox-apple-tv
entity: media_player.apple_tv
remote: remote.apple_tv
name: Apple TV
```

The optional name defaults to the player friendly name. Select sends the Apple TV select command. Back sends menu. Volume support depends on the connected audio equipment and Apple TV configuration. Shortcuts wake the player and use its advertised source list for YouTube, Netflix, Prime Video and Apple TV. A missing app shows an inline message. Power uses the media player, not the remote connection switch.

Run `node --test tests/apple-tv.test.mjs` from the repository root to verify command routing without controlling a device.
