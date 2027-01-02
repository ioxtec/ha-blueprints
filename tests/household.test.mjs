import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../cards/household/iox-household.js",import.meta.url),"utf8");
const {elapsed, locationFor, HouseholdCard} = runInNewContext(code+"\n({elapsed,locationFor,HouseholdCard})",
  {HTMLElement:class {}, customElements:{get:()=>true}});

test("preserves zones and distinguishes unavailable people from away", () => {
  for (const [state, label] of [["home","W domu"],["not_home","Poza domem"],["Office","Office"],
    [undefined,"Brak danych"],["unavailable","Brak danych"],["unknown","Brak danych"]]) {
    assert.equal(locationFor(state)[0],label);
  }
});
test("formats time since last state change", () => {
  const start = new Date(0).toISOString();
  for (const [minutes,text] of [[-1,"teraz"],[12,"12 min temu"],[60,"1 godz. temu"],[1440,"1 dzień temu"],[2880,"2 dni temu"]]) {
    assert.equal(elapsed(start,minutes*60000),text);
  }
  assert.equal(elapsed(null),"—");
});
test("rejects non-person entities", () => {
  assert.throws(()=>new HouseholdCard().setConfig({entities:["sensor.test"]}),/person/);
});
