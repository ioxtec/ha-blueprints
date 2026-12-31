const DAY = 86400000;
const metrics = ["temperature", "humidity"];
const fmt = new Intl.NumberFormat("pl-PL", {maximumFractionDigits: 1});
const numeric = value => String(value ?? "").trim() && Number.isFinite(+value) ? +value : null;
const display = value => value == null ? "—" : fmt.format(value);

function entities(config) {
  const match = /^sensor\.(\w+)_temperatura(_\d+)?$/.exec(config.entity);
  const related = (domain, suffix) => match && domain + "." + match[1] + "_" + suffix + (match[2] || "");
  const ids = {
    temperature: config.entity,
    humidity: config.humidity || related("sensor", "wilgotnosc"),
    illuminance: config.illuminance || related("sensor", "natezenie_oswietlenia"),
    occupancy: config.occupancy || related("binary_sensor", "zajetosc"),
  };
  for (const [key, id] of Object.entries(ids)) {
    const valid = key === "occupancy" ? /^binary_sensor\.\w+$/ : /^sensor\.\w+$/;
    if (!valid.test(id)) throw new Error("Specify a valid " + key + " entity.");
  }
  return ids;
}

// Each recorded state holds until the next event. Keep unknown intervals empty.
function series(rows, now) {
  const start = now - DAY;
  const samples = rows.map(r => [Date.parse(r.last_changed), numeric(r.state)])
    .filter(([t]) => t <= now).sort((a,b) => a[0] - b[0]);
  const segments = [];
  let line, min = Infinity, max = -Infinity;
  for (const [i, [time, value]] of samples.entries()) {
    const from = Math.max(start, time);
    const to = samples[i+1]?.[0] ?? now;
    if (value === null) { line = null; continue; }
    if (from >= to) continue;
    if (!line) { line = []; segments.push(line); }
    line.push([(from-start)/DAY, value], [(to-start)/DAY, value]);
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return segments.length ? {segments, min, max} : null;
}

function graph(data, key) {
  const span = Math.max(data.max - data.min, key === "humidity" ? 4 : 1);
  const mid = (data.max + data.min) / 2;
  const paths = data.segments.map(points => {
    const coords = points.map(([t,v]) => [(t*320).toFixed(2), (43-68*(v-mid)/span).toFixed(2)]);
    const d = "M" + coords.join(" L");
    return `<path fill="url(#fill-${key})" d="${d} V86 H${coords[0][0]} Z"/>
      <path d="${d}" stroke="currentColor" fill="none" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
  }).join("");
  return `<svg viewBox="0 0 320 86" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fill-${key}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".38"/>
    <stop offset="100%" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>
    <path d="M0 43H320 M80 0V86 M160 0V86 M240 0V86" stroke="#ffffff25" stroke-dasharray="3 4"/>${paths}</svg>`;
}

const styles = `
  ha-card { display:block; padding:18px; border-radius:25px; border:1px solid #ffffff19;
    background:radial-gradient(ellipse at 100% 0%,#1e465b,transparent 58%),linear-gradient(145deg,#172e4a,#101b31);
    color:#f2f7ff; font:500 14px/1.35 system-ui; container-type:inline-size }
  header,.row,.axis,.badge,footer,.metric { display:flex; align-items:center; justify-content:space-between; gap:6px }
  header b { font-size:18px }
  small,.axis,footer { color:#b5c8df; font-size:12px }
  small { display:block; margin-top:2px }
  button { font:inherit; border:0; color:inherit; background:none; cursor:pointer; padding:0; touch-action:manipulation }
  button:active { opacity:.78 }
  .badge { border-radius:24px; padding:9px 12px; background:#07192977; border:1px solid #ffffff20;
    font-size:12px; color:#c2d6e9; --mdc-icon-size:18px }
  .badge[data-state=on] { color:#7ff6cf; background:#124c49; border-color:#6bfbc955 }
  .reading { display:block; width:100%; margin-top:15px; padding-top:13px; border-top:1px solid #ffffff20;
    color:var(--tone); text-align:left }
  #temperature { --tone:#ffda8b }
  #humidity { --tone:#76dafa }
  .metric { justify-content:flex-start; font-size:13px; --mdc-icon-size:18px }
  strong { font-size:32px; font-weight:500; letter-spacing:-1px }
  .range { display:block; margin-top:5px; color:#b5c8df; font-size:12px; text-align:right }
  .plot { display:grid; grid-template-rows:82px; align-items:center; height:82px; margin-top:4px; font-size:12px }
  svg { width:100%; height:100%; min-width:0 }
  .axis { font-size:11px; margin-top:3px }
  footer { margin-top:15px; padding-top:13px; border-top:1px solid #ffffff20 }
  #illuminance { display:flex; align-items:center; gap:7px; color:white; min-height:36px }
  #illuminance ha-icon { color:#ffda8b; --mdc-icon-size:21px }
  #lux { font-size:16px }
  @container(max-width:290px) { .badge { padding:7px } .range { font-size:11px } strong { font-size:26px } }
`;

class AqaraFP300 extends HTMLElement {
  static getStubConfig() { return {entity:"sensor.aqara_presence_multisensor_fp300_temperatura"}; }
  getGridOptions() { return {columns:12, min_columns:9, rows:"auto"}; }
  getCardSize() { return 10; }
  el(id) { return this.shadowRoot.getElementById(id); }

  setConfig(config) {
    this.ids = entities(config);
    if (!this.shadowRoot) this.render();
    this.el("name").textContent = config.name || "Aqara FP300";
    this.lastFetch = 0;
    this.previous = null;
    for (const key of metrics) {
      this.el(key+"-plot").textContent = "Wczytywanie…";
      this.el(key+"-range").textContent = "";
    }
    if (this._hass) this.hass = this._hass;
  }

  render() {
    const reading = (key,icon,label) => `<button class="reading" id="${key}">
      <span class="row"><span class="metric"><ha-icon icon="mdi:${icon}"></ha-icon>${label}</span>
      <span><strong id="${key}-value"></strong> <span id="${key}-unit"></span></span></span>
      <span class="plot" id="${key}-plot"></span>
      <span class="axis" id="${key}-axis"></span>
      <span class="range" id="${key}-range"></span></button>`;
    this.attachShadow({mode:"open"}).innerHTML = `<style>${styles}</style><ha-card>
      <header><div><b id="name"></b><small>FP300 · Ostatnie 24 h</small></div>
      <button id="occupancy" class="badge"><ha-icon id="person"></ha-icon><span id="status"></span></button></header>
      ${reading("temperature","thermometer","Temperatura")}
      ${reading("humidity","water-percent","Wilgotność")}
      <footer>Natężenie światła<button id="illuminance"><ha-icon icon="mdi:weather-sunny"></ha-icon>
      <span id="lux"></span> lx</button></footer></ha-card>`;
    for (const key of Object.keys(this.ids)) {
      this.el(key).onclick = () => this.dispatchEvent(new CustomEvent("hass-more-info", {
        detail:{entityId:this.ids[key]}, bubbles:true, composed:true,
      }));
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.ids) return;
    const readings = Object.fromEntries(Object.entries(this.ids).map(([k,id]) => [k,hass.states[id]]));
    if (this.previous && Object.keys(readings).every(k => readings[k] === this.previous[k])) return;
    this.previous = readings;
    for (const key of metrics) {
      this.el(key+"-value").textContent = display(numeric(readings[key]?.state));
      this.el(key+"-unit").textContent = readings[key]?.attributes.unit_of_measurement || (key === "temperature" ? "°C" : "%");
    }
    this.el("lux").textContent = display(numeric(readings.illuminance?.state));
    const state = readings.occupancy?.state;
    this.el("occupancy").dataset.state = state || "unknown";
    this.el("person").setAttribute("icon",state === "on" ? "mdi:motion-sensor" : "mdi:motion-sensor-off");
    this.el("status").textContent = state === "on" ? "Obecność" : state === "off" ? "Brak obecności" : "Brak danych";
    this.refresh();
  }

  connectedCallback() {
    this.timer = setInterval(() => this.refresh(),60000);
    this.refresh();
  }
  disconnectedCallback() { clearInterval(this.timer); }

  async refresh() {
    if (!this.isConnected || !this._hass || !this.ids || Date.now()-this.lastFetch < 290000) return;
    const now = this.lastFetch = Date.now();
    const ids = this.ids;
    const iso = time => new Date(time).toISOString();
    const url = "history/period/"+iso(now-DAY)+"?filter_entity_id="+ids.temperature+","+ids.humidity+
      "&end_time="+iso(now)+"&minimal_response&no_attributes";
    try {
      const result = await this._hass.callApi("GET",url);
      if (this.ids !== ids || this.lastFetch !== now) return;
      const clock = new Intl.DateTimeFormat("pl-PL",{hour:"2-digit",minute:"2-digit",timeZone:this._hass.config.time_zone});
      const axis = [24,18,12,6].map(h => "<span>"+clock.format(now-h*3600000)+"</span>").join("")+"<span>Teraz</span>";
      for (const key of metrics) {
        const rows = result.find(group => group[0]?.entity_id === ids[key]);
        const data = series(rows || [],now);
        this.el(key+"-plot").innerHTML = data ? graph(data,key) : "Brak historii";
        this.el(key+"-axis").innerHTML = data ? axis : "";
        this.el(key+"-range").textContent = data ? "Min. "+display(data.min)+"  ·  Maks. "+display(data.max) : "";
      }
    } catch {
      if (this.ids !== ids || this.lastFetch !== now) return;
      for (const key of metrics) {
        this.el(key+"-plot").textContent = "Historia niedostępna";
        this.el(key+"-axis").textContent = this.el(key+"-range").textContent = "";
      }
    }
  }
}

if (!customElements.get("iox-aqara-fp300")) {
  customElements.define("iox-aqara-fp300",AqaraFP300);
  window.customCards = window.customCards || [];
  window.customCards.push({type:"iox-aqara-fp300",name:"Aqara FP300 · IOX",description:"Temperature, humidity, illuminance and occupancy"});
}
