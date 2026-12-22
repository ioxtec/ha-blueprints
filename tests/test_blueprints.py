"""Run the blueprint actions in Home Assistant Core with simulated devices."""

import asyncio
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

from homeassistant.components.automation.config import (
    AUTOMATION_BLUEPRINT_SCHEMA,
    PLATFORM_SCHEMA,
)
from homeassistant.components.blueprint.models import Blueprint, BlueprintInputs
from homeassistant.components.homeassistant.triggers.state import (
    async_validate_trigger_config,
)
from homeassistant.components.mqtt.device_trigger import TRIGGER_SCHEMA
from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.helpers import device_registry, entity_registry
from homeassistant.helpers.script import Script
from homeassistant.util.yaml import load_yaml


def config(name, **kwargs):
    p = Path("automations/zigbee2mqtt") / (name + ".yaml")
    b = Blueprint(load_yaml(str(p)), schema=AUTOMATION_BLUEPRINT_SCHEMA)
    inputs = (
        {
            "presence_sensor": "binary_sensor.test",
            "bright_scene": "scene.bright",
            "night_scene": "scene.night",
        }
        if name.startswith("presence")
        else {
            "hue_switch": "a" * 32,
            "target_light": {"entity_id": ["light.test"]},
            "scene_1": "scene.one",
            "scene_2": "scene.two",
            "scene_3": "scene.three",
        }
    )
    i = BlueprintInputs(
        b, {"use_blueprint": {"input": dict(inputs, off_scene="scene.off", **kwargs)}}
    )
    i.validate()
    return PLATFORM_SCHEMA(i.async_substitute())


async def run(hass):
    calls = []

    @callback
    def capture(call):
        calls.append((call.service, dict(call.data)))

    for domain, service in [
        ("scene", "turn_on"),
        ("light", "turn_on"),
        ("input_boolean", "turn_on"),
        ("input_boolean", "turn_off"),
    ]:
        hass.services.async_register(domain, service, capture)

    async def execute(name, trigger, **options):
        calls.clear()
        c = config(name, **options)
        if name == "presence-sensor":
            for t in c["triggers"]:
                await async_validate_trigger_config(hass, t)
        else:
            for t in c["triggers"]:
                TRIGGER_SCHEMA(t)
        script = Script(
            hass, c["actions"], "test", "automation", variables=c.get("variables")
        )
        await script.async_run({"trigger": trigger}, Context())
        return list(calls)

    async def presence(state="on", night=False, **options):
        hass.states.async_set("binary_sensor.test", state)
        trigger = {
            "entity_id": "binary_sensor.test",
            "to_state": hass.states.get("binary_sensor.test"),
        }
        clock = datetime(2026, 1, 1, 1 if night else 12, tzinfo=UTC)
        with patch("homeassistant.util.dt.now", return_value=clock):
            return await execute(
                "presence-sensor",
                trigger,
                **dict(
                    {
                        "night_start": "22:00:00",
                        "night_end": "05:00:00",
                        "off_delay": {"seconds": 0},
                    },
                    **options,
                ),
            )

    def targets(result):
        return [data["entity_id"][0] for _, data in result]

    lux = "sensor.lux"
    legacy = {"illuminance_sensor": lux, "illuminance_threshold": 300}
    set_state = hass.states.async_set
    assert targets(await presence()) == ["scene.bright"]
    for value in ("unknown", "unavailable", "300", "1000"):
        set_state(lux, value)
        assert not await presence(**legacy)
        assert targets(await presence(**legacy, ignore_illuminance_threshold=True)) == [
            "scene.bright"
        ]
        assert targets(await presence(**legacy, night=True)) == ["scene.night"]
    set_state(lux, "299")
    assert targets(await presence(**legacy)) == ["scene.bright"]
    set_state(lux, "unknown")
    assert targets(await presence(**legacy, lux_fallback="activate")) == [
        "scene.bright"
    ]
    for minute, expected in [(56, ["scene.bright"]), (54, [])]:
        set_state(
            "sensor.saved", "100", {"sampled_at": f"2026-01-01T11:{minute}:00+00:00"}
        )
        assert (
            targets(
                await presence(
                    **legacy, lux_fallback="recent", recent_lux="sensor.saved"
                )
            )
            == expected
        )
    extra = "binary_sensor.second"
    set_state("binary_sensor.test", "off")
    set_state(extra, "on")
    assert not await presence(additional_sensors=[extra])
    assert not await presence("off", additional_sensors=[extra])
    set_state(extra, "unavailable")
    assert not await presence("off", additional_sensors=[extra])
    set_state(extra, "off")
    assert targets(await presence("off", additional_sensors=[extra])) == ["scene.off"]
    assert (await presence(on_transition=0.5))[0][1]["transition"] == 0.5
    assert (
        await presence(
            "off",
            night=True,
            separate_night_delay=True,
            night_off_delay={"seconds": 0},
            off_delay={"minutes": 1},
            off_transition=3,
        )
    )[0][1]["transition"] == 3
    set_state("light.test", "on", {"brightness": 25})
    assert not await presence(preserve_light="light.test")
    owner = "input_boolean.automatic"
    override = "input_boolean.manual"
    set_state(owner, "off")
    assert not await presence("off", auto_owned=owner)
    assert targets(await presence(auto_owned=owner)) == ["scene.bright", owner]
    set_state(owner, "on")
    assert targets(await presence("off", auto_owned=owner)) == ["scene.off", owner]
    set_state(override, "on")
    assert not await presence(manual_override=override)
    assert targets(await presence("off", manual_override=override)) == [
        "scene.off",
        override,
    ]
    assert await presence("off", manual_override=override, auto_owned=owner) == [
        ("turn_on", {"entity_id": ["scene.off"]}),
        ("turn_off", {"entity_id": [owner]}),
        ("turn_off", {"entity_id": [override]}),
    ]
    set_state(override, "off")
    # Re-entry should cancel a pending off action even if the lux check fails.
    cfg = config("presence-sensor", **legacy, off_delay={"milliseconds": 200})
    script = Script(
        hass,
        cfg["actions"],
        "return",
        "automation",
        variables=cfg["variables"],
        script_mode=cfg["mode"],
    )

    async def change(state):
        entity = "binary_sensor.test"
        set_state(entity, state)
        await script.async_run(
            {"trigger": {"entity_id": entity, "to_state": hass.states.get(entity)}},
            Context(),
        )

    calls.clear()
    with patch(
        "homeassistant.util.dt.now",
        return_value=datetime(2026, 1, 1, 12, tzinfo=UTC),
    ):
        pending = asyncio.create_task(change("off"))
        await asyncio.sleep(0.02)
        assert not pending.done()
        await change("on")
        await asyncio.gather(pending, return_exceptions=True)
        assert pending.cancelled()
        assert not calls
    print("Presence scenarios passed")
    events = []

    async def attach(hass, triggers, done, *args, **kwargs):
        for t in triggers:
            TRIGGER_SCHEMA(t)
        if events:
            key = events.pop(0)
            match = next(t for t in triggers if t["subtype"] == key)
            await done({"trigger": {"id": match["id"]}})
        return lambda: None

    async def hue(*keys, **options):
        events[:] = keys[1:]
        with patch("homeassistant.helpers.trigger.async_initialize_triggers", attach):
            result = await execute("hue-dimmer-switch", {"id": keys[0]}, **options)
        assert not events
        return result

    on = "on_press"
    for count, scene in enumerate(["scene.one", "scene.two", "scene.three"], 1):
        assert targets(await hue(*([on] * count))) == [scene]
    for prefix in [[], [on], [on, on]]:
        assert targets(await hue(*prefix, "off_press")) == ["scene.off"]
        for button, step in [
            ("up_press", 10),
            ("down_press", -10),
            ("up_hold", 10),
            ("down_hold", -10),
        ]:
            assert (await hue(*prefix, button))[0][1]["brightness_step_pct"] == step
    assert (await hue("down_hold", brightness_step=17))[0][1][
        "brightness_step_pct"
    ] == -17
    assert (await hue("up_hold", hold_step=5))[0][1]["brightness_step_pct"] == 5
    assert (await hue("down_press", minimum_brightness=5))[0][1]["brightness"] == 13
    set_state("light.test", "on", {"brightness": 8})
    assert not await hue("down_press", minimum_brightness=5)
    assert targets(await hue("off_press", manual_override=override)) == [
        override,
        "scene.off",
    ]
    action = [{"action": "scene.turn_on", "target": {"entity_id": "scene.custom"}}]
    assert targets(
        await hue(on, "on_hold", enable_on_hold=True, on_hold_action=action)
    ) == ["scene.custom"]
    assert targets(
        await hue(on, "on_press_release", enable_on_hold=True, on_hold_action=action)
    ) == ["scene.one"]
    assert targets(
        await hue("off_press", "off_hold", enable_off_hold=True, off_hold_action=action)
    ) == ["scene.off", "scene.custom"]
    print("Hue scenarios passed")


async def main():
    with TemporaryDirectory() as folder:
        hass = HomeAssistant(folder)
        hass.config_entries = AsyncMock()
        device_registry.async_setup(hass)
        await device_registry.async_load(hass, load_empty=True)
        await entity_registry.async_load(hass, load_empty=True)
        await asyncio.wait_for(run(hass), 15)


if __name__ == "__main__":
    asyncio.run(main())
