const DAY = 86400000;
const modes = {
  auto: ["autorenew", "Auto"], sleep: ["weather-night", "Sen"], pet: ["paw", "Zwierzęta"],
  level_1: ["fan-speed-1", "Bieg 1"], level_2: ["fan-speed-2", "Bieg 2"], level_3: ["fan-speed-3", "Bieg 3"],
};
const quality = {
  excellent: ["Doskonała", "#69efd1"], good: ["Dobra", "#91e5ac"],
  moderate: ["Umiarkowana", "#ffda85"], fair: ["Przeciętna", "#ffda85"],
  poor: ["Słaba", "#ffa577"], bad: ["Zła", "#ff8297"], very_poor: ["Bardzo słaba", "#ff8297"],
};
const format = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });
const number = value => String(value ?? "").trim() && Number.isFinite(+value) && +value >= 0 ? +value : null;
const display = value => value == null ? "—" : format.format(value);

// Recorder returns state changes. Weight each measurement by its duration, skipping outages.
function summarize(rows, now) {
  const start = now - DAY;
  const samples = rows.map(row => [Date.parse(row.last_changed), number(row.state)])
    .filter(([time]) => time <= now).sort((a,b) => a[0] - b[0]);
  let duration = 0, sum = 0, min = Infinity, max = 0;
  const segments = [];
  let line;
  for (const [i, [time, value]] of samples.entries()) {
    const from = Math.max(start, time);
    const to = samples[i + 1]?.[0] ?? now;
    if (value === null) { line = null; continue; }
    if (to <= from) continue;
    if (!line) { line = []; segments.push(line); }
    line.push([(from - start) / DAY, value], [(to - start) / DAY, value]);
    duration += to - from;
    sum += value * (to - from);
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return duration ? { segments, min, max, mean: sum / duration, duration } : null;
}

function chart(data, now, zone) {
  const ceiling = Math.max(5, Math.ceil(data.max / 5) * 5);
  const clock = new Intl.DateTimeFormat("pl-PL", {hour:"2-digit", minute:"2-digit", timeZone:zone});
  const paths = data.segments.map(points => {
    const coords = points.map(([t,v]) => [(t * 320).toFixed(2), (94 - 86*v/ceiling).toFixed(2)]);
    const d = "M" + coords.join(" L");
    return `<path fill="url(#mist)" d="${d} V98 H${coords[0][0]} Z"/>
      <path d="${d}" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }).join("");
  return `<div class="plot"><div class="scale"><span>${ceiling}</span><span>0</span></div>
    <svg viewBox="0 0 320 100" preserveAspectRatio="none" aria-label="PM2.5 z ostatnich 24 godzin" role="img">
    <defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".45"/>
    <stop offset="100%" stop-color="currentColor" stop-opacity=".04"/></linearGradient></defs>
    <path d="M0 8H320 M0 51H320 M0 94H320" stroke="#ffffff22" stroke-dasharray="3 4"/>${paths}</svg></div>
    <div class="axis">${[24,18,12,6].map(h => "<span>"+clock.format(now-h*3600000)+"</span>").join("")}<span>Teraz</span></div>
    <div class="stats">${[["Min.",data.min],["Średnia",data.mean],["Maks.",data.max]].map(([label,v]) =>
      `<div>${label}<b>${display(v)}</b></div>`).join("")}</div>`;
}

const css = `
  ha-card { display:block; padding:19px; border:1px solid #ffffff15; border-radius:26px;
    background:radial-gradient(ellipse at 98% 0%,#17445a,transparent 52%),linear-gradient(155deg,#142f4b,#0d1b32 80%);
    color:#f2f8ff; font:500 14px/1.3 system-ui; container-type:inline-size }
  header,.row,.axis,.scale,.stats,footer { display:flex; align-items:center; justify-content:space-between; gap:6px }
  header b { font-size:17px } small,.axis,.scale,footer,.stats { font-size:12px; color:#aec6df }
  small { display:block; margin-top:3px }
  .badge { color:var(--air); background:#04162566; border:1px solid #ffffff24; border-radius:24px;
    padding:6px 10px; font-size:12px; text-align:center }
  .badge:before { content:""; display:inline-block; width:7px; height:7px; border-radius:50%; background:currentColor; margin-right:6px }
  .reading { margin:18px 0; color:#c3d6e8 }
  strong { font:400 56px/1.1 system-ui; letter-spacing:-2px; color:var(--air); margin-right:6px }
  button { cursor:pointer; font:inherit; border:none; display:flex; align-items:center; justify-content:center;
    color:#d5e6f7; background:#ffffff0b; border-radius:15px; min-height:46px; gap:5px; touch-action:manipulation }
  button:active { transform:scale(.97) } button:disabled { opacity:.4; cursor:default }
  button[aria-pressed=true] { background:#68eacf22; color:#85f5dd; box-shadow:inset 0 0 0 1px #73f5df55 }
  #power { width:80px; height:80px; border-radius:50%; flex:none; --mdc-icon-size:33px; border:4px solid #ffffff17 }
  #power[aria-pressed=true] { border-color:var(--air); color:var(--air); box-shadow:0 0 25px #61e8cf22,inset 0 0 0 5px #10263e }
  #history { cursor:pointer; margin:4px 0 16px; padding:12px 0; border-block:1px solid #ffffff19 }
  .plot { display:flex; margin-top:5px; color:var(--air); height:102px }
  svg { width:100%; min-width:0 }
  .scale { flex-direction:column; padding-right:6px; min-width:20px; align-items:end }
  .axis { margin-left:26px; font-size:11px }
  .stats { margin:14px 0 1px }
  .stats div { flex:1; text-align:center }
  .stats div+div { border-left:1px solid #ffffff24 }
  .stats b { display:block; font-size:18px; color:white; margin-top:2px; font-weight:550 }
  .grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; margin-top:10px; font-size:12px }
  .grid ha-icon { --mdc-icon-size:20px }
  .lamp { display:flex; align-items:center; gap:12px; margin-top:16px; padding:10px;
    background:#06132150; border:1px solid #ffffff13; border-radius:20px }
  .lamp button { flex:none; width:44px; min-height:44px; border-radius:50% }
  #light[aria-pressed=true] { color:var(--bulb); background:#ffffff12; box-shadow:inset 0 0 0 1px currentColor }
  .level { flex:1; min-width:0 }
  #details { width:100%; min-height:26px; border-radius:0; justify-content:space-between; background:none; font-size:13px }
  #percent { color:#bfd2ec; font-size:12px }
  #brightness { display:block; width:100%; height:27px; margin:0; cursor:pointer; accent-color:var(--bulb) }
  #color { background:conic-gradient(#ff829b,#ffcf78,#a7ec88,#56e4df,#7ea4ff,#de8cff,#ff829b); padding:4px }
  #color ha-icon { background:#152538; border-radius:50%; padding:8px; --mdc-icon-size:20px }
  footer { margin-top:13px; border-top:1px solid #ffffff19; padding-top:12px }
  footer b { color:white }
  [role=alert]:not(:empty) { margin-top:10px; color:#ffbcb9 }
  @container(max-width:325px) { .grid button { flex-direction:column; padding:7px 0 } strong { font-size:42px } }
`;

class SwitchBotAir extends HTMLElement {
  static getStubConfig() { return {entity:"fan.air_purifier_table"}; }
  getGridOptions() { return {columns:12, min_columns:9, rows:"auto"}; }
  getCardSize() { return 12; }

  setConfig(config) {
    if (!/^fan\.\w+$/.test(config.entity)) throw new Error("Specify a fan entity.");
    const id = config.entity.slice(4);
    this.ids = {
      power:config.entity, pm:config.pm25 || "sensor."+id+"_pm2_5",
      quality:config.quality || "sensor."+id+"_air_quality_level",
      filter:config.filter || "sensor."+id+"_filter_usage", light:config.light || "light."+id+"_swiatlo",
    };
    if (!/^sensor\.\w+$/.test(this.ids.pm)) throw new Error("Specify a PM2.5 sensor.");
    if (!this.shadowRoot) this.render();
    this.el("name").textContent = config.name || "SwitchBot";
    this.lastFetch = 0;
    this.previous = null;
    if (this._hass) this.hass = this._hass;
  }

  el(id) { return this.shadowRoot.getElementById(id); }

  render() {
    this.attachShadow({mode:"open"}).innerHTML = `<style>${css}</style><ha-card id="card">
      <header><div><b id="name"></b><small>Air Purifier Table</small></div><div class="badge" id="quality"></div></header>
      <div class="row reading"><div>PM2.5<br><strong id="pm"></strong> µg/m³<small id="state"></small></div>
      <button id="power" aria-label="Zasilanie oczyszczacza"><ha-icon icon="mdi:power"></ha-icon></button></div>
      <div id="history" role="button" tabindex="0" aria-label="Historia PM2.5">
        <div class="row">Ostatnie 24 godziny<small>PM2.5 · µg/m³</small></div><div id="plot">Wczytywanie…</div>
      </div>
      <b>Tryb pracy</b><div class="grid" id="modes"></div>
      <div class="lamp" id="lamp">
        <button id="light" aria-label="Włącz lub wyłącz lampkę"><ha-icon icon="mdi:lamp"></ha-icon></button>
        <div class="level">
          <button id="details" aria-label="Ustawienia lampki">Lampka<span id="percent"></span></button>
          <input type="range" id="brightness" min="0" max="100" aria-label="Jasność lampki">
        </div>
        <button id="color" aria-label="Kolor i jasność lampki"><ha-icon icon="mdi:palette-outline"></ha-icon></button>
      </div>
      <footer>Czas pracy filtra<b id="filter"></b></footer><div role="alert" id="error"></div></ha-card>`;
    this.el("power").onclick = () => this.send("power");
    this.el("light").onclick = () => this.send("light");
    this.el("color").onclick = this.el("details").onclick = () => this.moreInfo("light");
    const slider = this.el("brightness");
    slider.oninput = () => {
      this.adjusting = true;
      this.el("percent").textContent = slider.value + "%";
    };
    slider.onchange = async () => {
      this.adjusting = false;
      await this.send("brightness", Number(slider.value));
    };
    slider.onpointercancel = () => {
      this.adjusting = false;
      this.updateLamp(this.previous?.light);
    };
    for (const [id,[icon,label]] of Object.entries(modes)) {
      const button = document.createElement("button");
      button.id = id;
      button.innerHTML = `<ha-icon icon="mdi:${icon}"></ha-icon>${label}`;
      button.onclick = () => this.send(id);
      this.el("modes").append(button);
    }
    const history = this.el("history");
    history.onclick = () => this.moreInfo("pm");
    history.onkeydown = e => {
      if (["Enter"," "].includes(e.key)) { e.preventDefault(); history.click(); }
    };
  }

  moreInfo(key) {
    this.dispatchEvent(new CustomEvent("hass-more-info",
      {detail:{entityId:this.ids[key]},bubbles:true,composed:true}));
  }

  updateLamp(light) {
    const ready = ["on","off"].includes(light?.state);
    const on = light?.state === "on";
    const attrs = light?.attributes || {};
    const rgb = on && attrs.rgb_color;
    this.el("lamp").style.setProperty("--bulb", rgb ? "rgb("+rgb.join(",")+")" : "#ffd890");
    const slider = this.el("brightness");
    slider.disabled = !ready || attrs.supported_color_modes?.[0] === "onoff";
    this.el("color").disabled = this.el("details").disabled = !light;
    if (this.adjusting) return;
    const value = on ? Math.round((attrs.brightness ?? 255) * 100 / 255) : 0;
    slider.value = value;
    this.el("percent").textContent = !ready ? "—" : on ? value+"%" : "Wył.";
  }

  connectedCallback() {
    this.timer = setInterval(() => this.refresh(), 60000);
    this.refresh();
  }
  disconnectedCallback() { clearInterval(this.timer); }

  async refresh() {
    if (!this._hass || !this.ids || !this.isConnected || Date.now()-this.lastFetch < 290000) return;
    const now = this.lastFetch = Date.now();
    const sensor = this.ids.pm;
    const iso = time => new Date(time).toISOString();
    const url = "history/period/"+iso(now-DAY)+"?filter_entity_id="+sensor+
      "&end_time="+iso(now)+"&minimal_response&no_attributes";
    try {
      const rows = await this._hass.callApi("GET",url);
      if (this.lastFetch !== now || sensor !== this.ids.pm) return;
      const data = summarize(rows[0] || [], now);
      this.el("plot").innerHTML = data ? chart(data,now,this._hass.config.time_zone) : "<small>Brak historii PM2.5</small>";
    } catch {
      if (this.lastFetch === now) this.el("plot").textContent = "Historia PM2.5 niedostępna";
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.ids) return;
    const states = Object.fromEntries(Object.entries(this.ids).map(([k,id]) => [k,hass.states[id]]));
    if (this.previous && Object.keys(states).every(k => states[k] === this.previous[k])) return;
    this.previous = states;
    const [label,color] = quality[states.quality?.state] || ["Brak oceny","#b4cbe0"];
    this.el("card").style.setProperty("--air",color);
    this.el("quality").textContent = label;
    this.el("pm").textContent = display(number(states.pm?.state));
    const hours = number(states.filter?.state);
    this.el("filter").textContent = hours == null ? "—" : display(hours)+" h";
    const fan = states.power;
    const preset = fan?.attributes.preset_mode;
    const on = fan?.state === "on";
    this.el("state").textContent = on ? "Włączony · "+(modes[preset]?.[1] || "Praca") :
      fan?.state === "off" ? "Wyłączony" : "Niedostępny";
    this.updateLamp(states.light);
    for (const id of ["power","light",...Object.keys(modes)]) {
      const mode = id in modes;
      const entity = mode ? fan : states[id];
      const button = this.el(id);
      button.disabled = !["on","off"].includes(entity?.state) || (mode && !fan.attributes.preset_modes?.includes(id));
      button.setAttribute("aria-pressed", String(mode ? on && preset === id : entity?.state === "on"));
    }
    this.refresh();
  }

  async send(id, percent) {
    this.el("error").textContent = "";
    try {
      if (id === "brightness") {
        const entity_id = this.ids.light;
        if (percent === 0) await this._hass.callService("light","turn_off",{entity_id});
        else await this._hass.callService("light","turn_on",{entity_id,brightness_pct:percent});
      } else if (id in modes) {
        await this._hass.callService("fan","set_preset_mode",{entity_id:this.ids.power,preset_mode:id});
      } else {
        const entity_id = this.ids[id];
        await this._hass.callService(entity_id.split(".")[0],"toggle",{entity_id});
      }
    } catch {
      if (id === "brightness") this.updateLamp(this.previous?.light);
      this.el("error").textContent = "Nie udało się zmienić ustawienia.";
    }
  }
}

if (!customElements.get("iox-switchbot-air")) {
  customElements.define("iox-switchbot-air", SwitchBotAir);
  window.customCards = window.customCards || [];
  window.customCards.push({type:"iox-switchbot-air",name:"SwitchBot Air · IOX",description:"Air Purifier Table and 24-hour PM2.5 history"});
}
