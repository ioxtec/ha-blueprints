# SwitchBot Air Purifier Table

Copy `iox-switchbot-air.js` to the Home Assistant www directory. Register `/local/iox-switchbot-air.js?v=1` once as a JavaScript module in Dashboard resources. Reload the browser and add a manual card.

```yaml
type: custom:iox-switchbot-air
entity: fan.air_purifier_table
name: SwitchBot
```

The card infers the other entity IDs from the fan name using Polish Home Assistant entity suffixes. Override any of these keys to match the device.

```yaml
pm25: sensor.air_purifier_table_pm2_5
quality: sensor.air_purifier_table_air_quality_level
filter: sensor.air_purifier_table_filter_usage
light: light.air_purifier_table_light
charging: switch.air_purifier_table_wireless_charging
lock: switch.air_purifier_table_child_lock
```

The PM2.5 sensor must report µg/m³ and be recorded in Home Assistant. The line shows state changes over the previous 24 hours, refreshed every five minutes. Tap the graph to inspect the sensor. The mean is weighted by recorded duration, excluding unknown and unavailable intervals. The quality badge reflects the device's own assessment. Filter usage is in hours.

Run `node --test tests/switchbot-air.test.mjs` to test without controlling a device.
