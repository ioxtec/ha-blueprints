# Home Assistant blueprints and dashboard cards

## Dashboard cards

[Apple TV remote](cards/apple-tv/) is a standalone Lovelace card with directional navigation, selection, playback, volume and power controls. Install the JavaScript module once per Home Assistant instance. Each dashboard can target a different Apple TV.

## Lighting blueprints

Both blueprints use Home Assistant scenes. The dimmer also requires MQTT device actions from Zigbee2MQTT.

| Blueprint | Stable import | Development file |
| --- | --- | --- |
| Presence Sensor | [Import from main](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fioxtec%2Fha-blueprints%2Fblob%2Fmain%2Fautomations%2Fzigbee2mqtt%2Fpresence-sensor.yaml) | [YAML](automations/zigbee2mqtt/presence-sensor.yaml) |
| Hue Dimmer Switch | [Import from main](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fioxtec%2Fha-blueprints%2Fblob%2Fmain%2Fautomations%2Fzigbee2mqtt%2Fhue-dimmer-switch.yaml) | [YAML](automations/zigbee2mqtt/hue-dimmer-switch.yaml) |

To test development changes, back up your installed YAML and replace its contents in place, keeping the local path used by your automations. Reload automations. Both source URLs point to the stable branch, so re-importing before release restores the stable version. Remove development-only inputs before reverting.

## Presence Sensor 1.3.0

Existing sensor, scene, clock, threshold and delay inputs keep their names and defaults. An omitted illuminance sensor disables the lux check. In a windowless room you can also leave the sensor selected and enable **Ignore Illuminance Threshold**.

- Add zones to cover a larger room. The first detection selects a scene. A new detection cancels pending switch-off. All zones must report off for the full delay. An unavailable zone can therefore keep the lights on.
- Enable the separate night delay to use it when the last zone clears during night hours. Zero transition keeps the scene default. Fades depend on device support.
- **Preserve current lighting** skips activation when the selected light or group is already on. To protect manually lit rooms at switch-off too, select a dedicated **Only turn off automatically activated lights** toggle. The automation sets it after calling a scene and clears it after vacancy. It tracks scene calls, not physical lamp feedback.

### Optional shared manual override

Create a Toggle helper per room and select it as **Manual override** in both automations. Use a different helper for automatic ownership. The dimmer sets the override when it handles a command, including OFF. Presence cannot reactivate a scene until the room clears for the full delay. Normal switch-off rules still apply. If the dimmer is used with no occupancy cycle, reset the toggle manually or let the next occupied-to-clear cycle reset it. Other switches do not set it automatically.

### Missing lux readings

The default skips daytime activation on missing readings. You can instead activate the scene or use a recent reading. For the latter, add this trigger-based template sensor under your existing template configuration, replacing the source entity. Select the resulting sensor as **Last valid lux sensor**. Samples older than five minutes are ignored.

```yaml
template:
  - triggers:
      - trigger: state
        entity_id: sensor.room_illuminance
    conditions:
      - condition: template
        value_template: "{{ trigger.to_state is not none and is_number(trigger.to_state.state) }}"
    sensor:
      - name: Room last valid lux
        device_class: illuminance
        unit_of_measurement: lx
        state: "{{ trigger.to_state.state }}"
        attributes:
          sampled_at: "{{ trigger.to_state.last_updated.isoformat() }}"
```

## Hue Dimmer Switch 1.2.0

ON still selects one of three scenes. OFF or a brightness event cancels a pending selection. The default click window stays at 450 ms. Try 300 ms for quicker single clicks. A hold step of zero inherits the press step. Brightness changes once per Zigbee2MQTT event.

For a minimum brightness, target explicit light entities or a light group. Area and device targets retain standard dimming. DOWN leaves off lights and lights already below the floor alone.

Enable hold actions only if your remote emits the corresponding press, hold and press-release events. ON hold replaces the normal scene. OFF hold adds an action after immediate switch-off. The hold detection window is 900 ms. Keep custom actions short because the dimmer runs in single mode. Use a separate script for long routines.

## Local verification

With Python 3.14 in a virtual environment, run the following from the repository root.

```sh
python -m pip install homeassistant==2026.12.3 paho-mqtt==2.1.0
python tests/test_blueprints.py
```

Tests run Home Assistant's blueprint loader and script engine with simulated sensor states, MQTT events and service calls. They do not connect to a home or broker.
