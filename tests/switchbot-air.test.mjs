import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../cards/switchbot-air/iox-switchbot-air.js", import.meta.url), "utf8");
const { summarize, chart, SwitchBotAir } = runInNewContext(source + "\n({summarize, chart, SwitchBotAir})", {
  HTMLElement: class {}, customElements:{get:()=>true},
});
const hour = 3600000;
const row = (h,state) => ({last_changed:new Date(h*hour).toISOString(),state});

test("clips to one day and weights by duration", () => {
  const data = summarize([row(-2,"2"),row(18,"10"),row(25,"99")],24*hour);
  assert.equal(data.mean,4);
  assert.equal(data.min,2);
  assert.equal(data.max,10);
  assert.equal(data.duration,24*hour);
  assert.doesNotMatch(chart(data,24*hour,"Europe/Warsaw"),/NaN|Infinity/);
});

test("keeps zeroes and leaves outages blank", () => {
  const data = summarize([row(0,"0"),row(8,"unknown"),row(16,"6")],24*hour);
  assert.equal(data.mean,3);
  assert.equal(data.segments.length,2);
  assert.equal(data.duration,16*hour);
  for (const state of ["unavailable",null,"",-1]) assert.equal(summarize([row(0,state)],24*hour),null);
});

test("routes controls and fetches just one 24-hour series", async () => {
  const card = new SwitchBotAir();
  card.shadowRoot = {};
  const output = {};
  card.el = () => output;
  card.setConfig({entity:"fan.test", pm25:"sensor.dust"});
  card.isConnected = true;
  const calls = [];
  let reads = 0;
  card._hass = {
    callService:(d,s,p) => calls.push([d,s,p.entity_id,p.preset_mode]),
    callApi:(method,path) => {
      reads++;
      assert.equal(method,"GET");
      const url = new URL(path,"https://example.test/");
      assert.equal(url.searchParams.get("filter_entity_id"),"sensor.dust");
      assert.equal(Date.parse(url.searchParams.get("end_time"))-Date.parse(url.pathname.split("/").pop()),24*hour);
      return [];
    },
  };
  await card.refresh();
  await card.refresh();
  assert.equal(reads,1);
  assert.match(output.innerHTML,/Brak historii/);
  for (const mode of ["auto","sleep","pet","level_1","level_2","level_3"]) {
    await card.send(mode);
    assert.deepEqual(calls.pop(),["fan","set_preset_mode","fan.test",mode]);
  }
  for (const id of ["power","light"]) {
    await card.send(id);
    assert.deepEqual(calls.pop(),[card.ids[id].split(".")[0],"toggle",card.ids[id],undefined]);
  }
});

test("brightness uses the configured lamp, including off at zero", async () => {
  const card = new SwitchBotAir();
  card.ids = {light:"light.test"};
  card.el = () => ({});
  const calls = [];
  card._hass = {callService:(domain,service,data) => calls.push([domain,service,data.entity_id,data.brightness_pct])};
  await card.send("brightness",37);
  await card.send("brightness",0);
  assert.deepEqual(calls, [
    ["light","turn_on","light.test",37],
    ["light","turn_off","light.test",undefined],
  ]);
});
