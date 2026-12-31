import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../cards/aqara-fp300/iox-aqara-fp300.js",import.meta.url),"utf8");
const {entities, series, graph, AqaraFP300} = runInNewContext(code+"\n({entities,series,graph,AqaraFP300})",
  {HTMLElement:class {}, customElements:{get:()=>true}});
const hour = 3600000;
const row = (h,state) => ({last_changed:new Date(h*hour).toISOString(),state});

test("supports Polish suffixes, numbered devices and custom entities", () => {
  for (const suffix of ["","_2","_3"]) {
    const ids = entities({entity:"sensor.fp_temperatura"+suffix});
    assert.equal(ids.occupancy,"binary_sensor.fp_zajetosc"+suffix);
    assert.equal(ids.humidity,"sensor.fp_wilgotnosc"+suffix);
    assert.equal(ids.illuminance,"sensor.fp_natezenie_oswietlenia"+suffix);
  }
  assert.equal(entities({entity:"sensor.temp",humidity:"sensor.rh",occupancy:"binary_sensor.room",illuminance:"sensor.lux"}).humidity,"sensor.rh");
  assert.throws(()=>entities({entity:"sensor.temp"}));
});

test("keeps gaps, negative values and zero, clips at 24 hours", () => {
  const d = series([row(-5,99),row(-1,-3),row(3,"unknown"),row(7,0),row(25,100)],24*hour);
  assert.equal(d.min,-3);
  assert.equal(d.max,0);
  assert.equal(d.segments.length,2);
  assert.equal(series([row(0,"unavailable")],24*hour),null);
  assert.doesNotMatch(graph(series([row(0,20)],24*hour),"temperature"),/NaN|Infinity/);
});

test("uses one request and matches reversed recorder results by entity", async () => {
  const card = new AqaraFP300();
  const elements = {};
  card.el = id => elements[id] ||= {};
  card.ids = entities({entity:"sensor.fp_temperatura"});
  card.isConnected = true;
  card.lastFetch = 0;
  let calls = 0;
  card._hass = {config:{time_zone:"Europe/Warsaw"},callApi:async () => {
    calls++;
    return ["humidity","temperature"].map((key,i)=>[{...row(0,i?21:44),entity_id:card.ids[key]}]);
  }};
  await card.refresh();
  await card.refresh();
  assert.equal(calls,1);
  assert.match(elements["humidity-range"].textContent,/44/);
  assert.match(elements["temperature-range"].textContent,/21/);
});
