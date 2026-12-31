const controls = [
  ["power", "power", "Zasilanie"], ["up", "chevron-up", "W górę"], ["home", "home-outline", "Ekran główny"],
  ["left", "chevron-left", "W lewo"], ["select", "", "OK"], ["right", "chevron-right", "W prawo"],
  ["menu", "arrow-u-left-top", "Wstecz"], ["down", "chevron-down", "W dół"], ["play", "play-pause", "Odtwórz lub wstrzymaj"],
  ["volume_down", "volume-minus", "Ciszej"], ["volume_up", "volume-plus", "Głośniej"],
];

const apps = {
  youtube: ["YouTube"],
  netflix: ["Netflix"],
  prime: ["Prime Video", "Amazon Prime Video", "Amazon Video"],
  tv: ["Apple TV", "TV", "tv", "Apple TV+"],
};

function sourceFor(id, sources = []) {
  const normalize = value => value.toLowerCase().replace(/\s/g, "");
  const names = apps[id].map(normalize);
  return sources.find(source => names.includes(normalize(source)));
}

const css = `
  ha-card { display:block; padding:16px; color:#f4f6ff; border-radius:28px;
    background:radial-gradient(ellipse at 20% 0%,#303448,#171922 55%,#111219);
    border:1px solid #ffffff14; container-type:inline-size; }
  header,.transport,.apps,.volume { display:flex; align-items:center; gap:9px; }
  header div { min-width:0; flex:1; }
  header>ha-icon { --mdc-icon-size:30px; }
  strong,small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  strong { font-size:17px; } small { margin-top:2px; font-size:12px; color:#bec4d9; }
  button,.volume,.dial { background:linear-gradient(145deg,#383b49,#242631);
    box-shadow:inset 0 1px 1px #ffffff20,0 3px 7px #0006; }
  button { border:0; display:grid; place-items:center; cursor:pointer; padding:0;
    color:inherit; border-radius:50%; font:600 16px system-ui; touch-action:manipulation;
    width:46px; height:46px; -webkit-tap-highlight-color:transparent; }
  [data-id=power] { color:#ff988f; }
  [data-id=power][aria-pressed=true] { color:#7fefc7; }
  .dial { position:relative; margin:18px auto; width:min(94%,254px); aspect-ratio:1;
    border-radius:50%; background:radial-gradient(at 38% 20%,#3d4153,#242632 75%);
    box-shadow:0 0 0 4px #0f111a, inset 0 2px 3px #ffffff25,0 10px 24px #0006; }
  .dial button { position:absolute; inset:0; width:100%; height:100%; background:none;
    box-shadow:none; color:#d5dcf5; --mdc-icon-size:34px; }
  .dial button:not([data-id=select]) { clip-path:polygon(0 0,100% 0,50% 50%); }
  .dial ha-icon { position:absolute; top:6%; pointer-events:none; }
  [data-id=right] { rotate:90deg; }
  [data-id=down] { rotate:180deg; }
  [data-id=left] { rotate:270deg; }
  .dial [data-id=select] { inset:31%; width:38%; height:38%; z-index:1; color:white;
    background:linear-gradient(145deg,#565d81,#343951); font-size:19px;
    box-shadow:0 0 0 5px #171924,0 5px 12px #0009,inset 0 1px 2px #ffffff55; }
  .transport { justify-content:space-between; margin:20px auto 16px; max-width:342px; gap:5px; }
  .transport>button { flex-shrink:0; }
  .volume { gap:0; border-radius:30px; }
  .volume button { background:none; box-shadow:none; }
  .volume::before { content:""; width:1px; height:19px; background:#ffffff30; order:1; }
  [data-id=volume_up] { order:2; }
  .apps { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }
  .apps button { border-radius:14px; width:100%; height:54px; background:#08090d; }
  .apps [aria-pressed=true] { outline:2px solid #aebeff; }
  [data-id=youtube] span { background:#ff0033; width:35px; height:24px; border-radius:7px; display:grid; place-items:center; }
  [data-id=youtube] span::after { content:""; border-left:10px solid white; border-block:6px solid transparent; }
  [data-id=netflix] span { font:1000 29px/1 Arial,sans-serif; color:#fa1126; transform:scaleX(.8); }
  .apps [data-id=prime] { background:linear-gradient(145deg,#123463,#066fb0); }
  [data-id=prime] span { font:bold 17px/1 Arial; letter-spacing:-.7px; }
  [data-id=prime] span::after { content:""; display:block; height:6px; border-bottom:2px solid white; border-radius:50%; transform:rotate(5deg); }
  .apps [data-id=tv] { display:flex; justify-content:center; font:600 22px system-ui; letter-spacing:-1px; }
  [data-id=tv] ha-icon { margin-right:-2px; }
  button:disabled { opacity:.4; cursor:default; }
  button:enabled:active { background-color:#58638e; filter:brightness(1.35); }
  button:focus-visible { outline:2px solid #aacfff; background-color:#454c67; }
  [role=alert]:not(:empty) { color:#ffbcb9; margin-top:10px; font-size:13px; }
  @container (max-width:250px) {
    .transport { flex-wrap:wrap; justify-content:space-evenly; }
    .volume { flex-basis:100%; justify-content:space-evenly; }
    .apps { grid-template-columns:repeat(2,1fr); }
  }
`;

class AppleTvCard extends HTMLElement {
  static getStubConfig() {
    return { entity: "media_player.apple_tv", remote: "remote.apple_tv", name: "Apple TV" };
  }

  getCardSize() { return 10; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

  setConfig(config) {
    if (!/^media_player\.\w+$/.test(config.entity) || !/^remote\.\w+$/.test(config.remote)) {
      throw new Error("Specify an Apple TV media_player entity and its remote.");
    }
    this.config = config;
    if (!this.shadowRoot) this.render();
    if (this._hass) this.hass = this._hass;
  }

  render() {
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style><ha-card>
      <header><ha-icon icon="mdi:apple"></ha-icon><div><strong></strong><small></small></div></header>
      <div class="dial"></div>
      <div class="transport"></div>
      <div class="apps"></div><div role="alert"></div></ha-card>`;
    this.buttons = {};
    const shortcuts = Object.entries(apps).map(([id, names]) => [id, "", names[0]]);
    for (const [id, icon, label] of [...controls, ...shortcuts]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.id = id;
      button.title = label;
      button.setAttribute("aria-label", label);
      const direction = icon.startsWith("chevron-");
      if (id in apps) {
        const word = document.createElement("span");
        word.textContent = { youtube: "", netflix: "N", prime: "prime", tv: "tv" }[id];
        if (id === "tv") button.innerHTML = '<ha-icon icon="mdi:apple"></ha-icon>';
        button.append(word);
      } else if (icon) {
        const glyph = document.createElement("ha-icon");
        glyph.setAttribute("icon", "mdi:" + (direction ? "chevron-up" : icon));
        button.append(glyph);
      } else button.textContent = label;
      button.onclick = () => this.send(id);
      const target = id in apps ? ".apps" : id === "power" ? "header" :
        direction || id === "select" ? ".dial" : ".transport";
      root.querySelector(target).append(button);
      this.buttons[id] = button;
    }
    const volume = document.createElement("div");
    volume.className = "volume";
    volume.append(this.buttons.volume_down, this.buttons.volume_up);
    root.querySelector(".transport").append(volume);
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    if (!this.config) return;
    const { entity, remote, name } = this.config;
    const player = hass.states[entity];
    const pilot = hass.states[remote];
    if (previous !== hass && previous && previous.states[entity] === player &&
        previous.states[remote] === pilot) return;
    const state = player?.state;
    const attrs = player?.attributes || {};
    const available = state && !["unknown", "unavailable"].includes(state);
    const active = Boolean(available && !["off", "standby"].includes(state));
    const status = { off:"Wyłączone", standby:"Uśpione", on:"Włączone", idle:"Gotowe",
      playing:"Odtwarzanie", paused:"Pauza", buffering:"Buforowanie" };
    const title = name || attrs.friendly_name || "Apple TV";
    const media = active && (attrs.media_title || attrs.app_name);
    this.shadowRoot.querySelector("strong").textContent = media || title;
    this.shadowRoot.querySelector("small").textContent = [
      media && title, status[state] || "Niedostępne",
      (!pilot || ["unknown", "unavailable"].includes(pilot.state)) && "Pilot niedostępny"
    ].filter(Boolean).join(" · ");
    for (const [id, button] of Object.entries(this.buttons)) {
      if (id in apps) {
        button.disabled = !available;
        const current = sourceFor(id, [attrs.app_name, attrs.source].filter(Boolean));
        button.setAttribute("aria-pressed", String(Boolean(active && current)));
        continue;
      }
      button.disabled = id === "power" ? !available : id === "play" ? !active :
        !available || !pilot || ["unknown", "unavailable"].includes(pilot.state);
    }
    this.buttons.power.setAttribute("aria-pressed", String(active));
    this.buttons.play.querySelector("ha-icon").setAttribute("icon", state === "playing" ? "mdi:pause" : "mdi:play");
  }

  async launch(id) {
    const entity_id = this.config.entity;
    const player = () => this._hass.states[entity_id];
    const request = Symbol();
    this.pending = request;
    if (["off", "standby"].includes(player()?.state)) {
      await this._hass.callService("media_player", "turn_on", { entity_id });
    }
    // tvOS may publish its application list a few seconds after waking.
    for (let attempt = 0; attempt < 40; attempt++) {
      if (this.pending !== request || this.config.entity !== entity_id) return;
      const state = player();
      const sources = state?.attributes?.source_list || [];
      if (sources.length && !["off", "standby"].includes(state.state)) {
        const source = sourceFor(id, sources);
        if (!source) return "Brak aplikacji " + apps[id][0] + " na liście Apple TV.";
        await this._hass.callService("media_player", "select_source", { entity_id, source });
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    return "Apple TV nie udostępniło listy aplikacji.";
  }

  disconnectedCallback() { this.pending = null; }

  async send(id) {
    const { entity, remote } = this.config;
    const error = this.shadowRoot.querySelector("[role=alert]");
    error.textContent = "";
    try {
      if (id in apps) {
        const message = await this.launch(id);
        if (message) error.textContent = message;
        return;
      }
      this.pending = null;
      if (id === "power" || id === "play") {
        const service = id === "power" ? "toggle" : "media_play_pause";
        await this._hass.callService("media_player", service, { entity_id: entity });
      } else {
        await this._hass.callService("remote", "send_command", { entity_id: remote, command: id });
      }
    } catch {
      error.textContent = "Nie udało się wysłać polecenia.";
    }
  }
}

if (!customElements.get("iox-apple-tv")) {
  customElements.define("iox-apple-tv", AppleTvCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "iox-apple-tv", name: "Apple TV · IOX", description: "Apple TV remote with directional controls." });
}
