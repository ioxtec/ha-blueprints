# Aqara FP300 dashboard card

Copy `iox-aqara-fp300.js` to Home Assistant's www directory. Register `/local/iox-aqara-fp300.js?v=1` as a JavaScript module under Dashboard resources. Reload and add a manual card.

```yaml
type: custom:iox-aqara-fp300
name: Kitchen
entity: sensor.kitchen_temperature
humidity: sensor.kitchen_humidity
illuminance: sensor.kitchen_illuminance
occupancy: binary_sensor.kitchen_occupancy
```

For Polish entity names ending in `_temperatura` or `_temperatura_2` and similar numeric suffixes, the last three fields are optional. The card substitutes `_wilgotnosc`, `_natezenie_oswietlenia` and `_zajetosc`, preserving the number. Use a lux sensor and a binary sensor whose on state indicates occupancy.

The card is read-only. Tap a measurement for its Home Assistant details. Temperature and humidity use independent vertical scales with a shared 24-hour time window. Recorder history refreshes every five minutes. Unavailable intervals appear as gaps. Live readings update independently.

Run `node --test tests/aqara-fp300.test.mjs` from the repository root.
