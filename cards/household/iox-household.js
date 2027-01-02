function locationFor(state) {
  if (!state || ["unknown", "unavailable"].includes(state)) return ["Brak danych","help-circle","unknown"];
  if (state === "home") return ["W domu","home","home"];
  if (state === "not_home") return ["Poza domem","home-export-outline","away"];
  return [state,"map-marker","zone"];
}

function elapsed(changed, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(changed)) / 60000));
  if (!Number.isFinite(minutes)) return "—";
  if (minutes < 1) return "teraz";
  if (minutes < 60) return minutes + " min temu";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + " godz. temu";
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 dzień temu" : days + " dni temu";
}

const css = `
  :host { display:block; container-type:inline-size }
  ha-card { display:grid; grid-template-columns:repeat(var(--columns),minmax(0,1fr));
    border-radius:21px; padding:8px 0; gap:5px 0; overflow:hidden }
  button { display:flex; gap:9px; align-items:center; justify-content:center;
    padding:3px 6px; border:0; color:var(--primary-text-color); background:transparent;
    font:500 12px/1.35 system-ui; cursor:pointer; touch-action:manipulation; min-width:0;
    --accent:#aebbd2; text-align:left }
  button+button { border-left:1px solid color-mix(in srgb,currentColor 12%,transparent) }
  button:active { opacity:.7 }
  button:focus-visible { outline:2px solid var(--primary-color); outline-offset:-2px }
  [data-state=home] { --accent:#54d9ae }
  [data-state=away] { --accent:#f0a8ba }
  [data-state=zone] { --accent:#80bfff }
  .portrait { flex:none; position:relative; border-radius:50%; width:39px; height:39px;
    background:#344261; color:white; display:grid; place-items:center; font-size:16px;
    box-shadow:0 0 0 2px var(--accent) }
  img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; border-radius:50% }
  ha-icon { position:absolute; bottom:-3px; right:-4px; background:var(--accent); color:#17263a;
    border-radius:50%; padding:3px; --mdc-icon-size:13px; line-height:13px;
    box-shadow:0 0 0 2px var(--card-background-color,#202435) }
  .info { min-width:0 }
  b,.status,small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  b { font-size:13px; font-weight:650 }
  .status { color:color-mix(in srgb,var(--accent) 72%,currentColor); font-size:12px }
  small { font-size:11px; color:var(--secondary-text-color) }
  @container (max-width:435px) {
    button { flex-direction:column; text-align:center; gap:6px; padding:2px 3px }
    .info { max-width:100% }
    .portrait { width:32px; height:32px }
    .status { font-size:11px }
  }
`;

class HouseholdCard extends HTMLElement {
  static getStubConfig(hass) {
    return {entities:Object.keys(hass.states).filter(id=>id.startsWith("person.")).slice(0,3)};
  }
  getCardSize() { return 2; }
  getGridOptions() { return {columns:12, min_columns:6, rows:"auto"}; }

  setConfig(config) {
    if (!Array.isArray(config.entities) || !config.entities.length ||
        config.entities.some(id=>!/^person\.\w+$/.test(id))) {
      throw new Error("Provide an array of person entities.");
    }
    const root = this.shadowRoot || this.attachShadow({mode:"open"});
    root.innerHTML = `<style>${css}</style><ha-card role="group" aria-label="Domownicy"></ha-card>`;
    const card = root.querySelector("ha-card");
    card.style.setProperty("--columns",Math.min(config.entities.length,3));
    this.items = config.entities.map(id => {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `<span class="portrait" aria-hidden="true"><span></span><img hidden alt=""><ha-icon></ha-icon></span>
        <span class="info"><b></b><span class="status"></span><small></small></span>`;
      const find = selector => button.querySelector(selector);
      const img = find("img");
      img.onerror = () => { img.hidden = true; };
      button.onclick = () => this.dispatchEvent(new CustomEvent("hass-more-info",{
        detail:{entityId:id}, bubbles:true, composed:true,
      }));
      card.append(button);
      return {id,button,img,initial:find(".portrait span"),name:find("b"),icon:find("ha-icon"),
        status:find(".status"),age:find("small"),previous:null};
    });
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    for (const item of this.items || []) {
      const person = hass.states[item.id];
      if (person === item.previous) continue;
      item.previous = person;
      const name = person?.attributes.friendly_name || item.id.slice(7);
      const [label,icon,state] = locationFor(person?.state);
      item.name.textContent = name;
      item.initial.textContent = name.slice(0,1).toUpperCase();
      item.status.textContent = label;
      item.button.dataset.state = state;
      item.icon.setAttribute("icon","mdi:"+icon);
      const picture = person?.attributes.entity_picture;
      if (picture !== item.picture) {
        item.picture = picture;
        item.img.hidden = !picture;
        if (picture) item.img.src = picture;
        else item.img.removeAttribute("src");
      }
      item.changed = state === "unknown" ? null : person.last_changed;
      item.age.textContent = elapsed(item.changed);
      const date = Date.parse(item.changed);
      item.button.title = name + " · " + label + (Number.isFinite(date) ?
        " · od " + new Date(date).toLocaleString("pl-PL",{timeZone:hass.config.time_zone}) : "");
    }
  }

  connectedCallback() {
    this.timer = setInterval(() => {
      for (const item of this.items || []) item.age.textContent = elapsed(item.changed);
    },30000);
  }
  disconnectedCallback() { clearInterval(this.timer); }
}

if (!customElements.get("iox-household")) {
  customElements.define("iox-household",HouseholdCard);
  window.customCards = window.customCards || [];
  window.customCards.push({type:"iox-household",name:"Domownicy · IOX",description:"Household avatars, current zones and time since last change"});
}
