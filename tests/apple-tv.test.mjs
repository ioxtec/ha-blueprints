import test from "node:test";
import assert from "node:assert/strict";

let Card;
globalThis.HTMLElement = class {};
globalThis.window = {};
globalThis.customElements = { get: () => Card, define: (_, type) => { Card = type; } };
await import("../cards/apple-tv/iox-apple-tv.js");

test("rejects swapped domains", () => {
  assert.throws(() => new Card().setConfig({ entity:"remote.tv", remote:"media_player.tv" }));
});

test("routes all buttons to configured entities without contacting a device", async () => {
  const calls = [];
  const card = new Card();
  const field = { setAttribute() {} };
  card.shadowRoot = { querySelector: () => field };
  card.buttons = { power: field, play: { querySelector: () => field }, select: {} };
  const config = { entity: "media_player.test", remote: "remote.test" };
  card.setConfig(config);
  const states = { "media_player.test": {state:"playing"}, "remote.test": {state:"on"} };
  card.hass = { states, callService: (...args) => calls.push(args) };
  assert.equal(card.buttons.select.disabled, false);
  for (const command of ["up","left","select","right","down","menu","home","volume_up","volume_down"]) {
    await card.send(command);
    assert.deepEqual(calls.pop(), ["remote","send_command",{entity_id:"remote.test",command}]);
  }
  for (const [id, service] of [["power","toggle"],["play","media_play_pause"]]) {
    await card.send(id);
    assert.deepEqual(calls.pop(), ["media_player",service,{entity_id:"media_player.test"}]);
  }
  card.hass = {states: {"media_player.test": states["media_player.test"]}};
  assert.equal(card.buttons.select.disabled, true);
  assert.equal(card.buttons.power.disabled, false);
});

test("uses exact advertised sources after wake and never substitutes YouTube Music", async () => {
  const calls = [];
  const card = new Card();
  const entity = "media_player.test";
  card.config = { entity };
  const player = { state: "off", attributes: {} };
  card._hass = {
    states: { [entity]: player },
    callService(domain, service, data) {
      calls.push([domain, service, data]);
      if (service === "turn_on") {
        player.state = "idle";
        player.attributes.source_list = ["YouTube Music", "YouTube", "NETFLIX", "Amazon Prime Video", "TV"];
      }
    },
  };
  for (const [id, source] of Object.entries({
    youtube: "YouTube", netflix: "NETFLIX", prime: "Amazon Prime Video", tv: "TV",
  })) {
    await card.launch(id);
    assert.deepEqual(calls.pop(), ["media_player", "select_source", {entity_id:entity, source}]);
  }
  assert.deepEqual(calls, [["media_player", "turn_on", {entity_id:entity}]]);
  player.attributes.source_list = ["YouTube Music"];
  assert.match(await card.launch("youtube"), /Brak aplikacji/);
  assert.equal(calls.length, 1);
});
