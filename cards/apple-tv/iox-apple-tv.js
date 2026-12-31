const controls = [
  ["power", "power", "Zasilanie"], ["up", "chevron-up", "W górę"], ["home", "home-outline", "Ekran główny"],
  ["left", "chevron-left", "W lewo"], ["select", "", "OK"], ["right", "chevron-right", "W prawo"],
  ["menu", "arrow-u-left-top", "Wstecz"], ["down", "chevron-down", "W dół"], ["play", "play-pause", "Odtwórz lub wstrzymaj"],
  ["volume_down", "volume-minus", "Ciszej"], ["volume_up", "volume-plus", "Głośniej"],
];

const css = `
  ha-card { padding: 12px; }
  header { display:flex; align-items:center; gap:14px; padding:16px; color:white;
    background:linear-gradient(115deg,#514679,#272d4d 60%,#182035); border-radius:18px; }
  header ha-icon { padding:10px; background:#ffffff20; border-radius:50%; }
  header div { min-width:0; }
  strong, small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  strong { font-size:18px; } small { margin-top:4px; font-size:13px; opacity:.87; }
  section { display:grid; grid-template-columns:repeat(6,1fr); gap:7px; margin-top:10px; }
  button { grid-column:span 2; border:0; padding:0; min-height:54px; cursor:pointer;
    background:color-mix(in srgb,var(--primary-text-color) 7%,transparent);
    color:var(--primary-text-color); border-radius:16px; font:600 16px system-ui; touch-action:manipulation; }
  button[data-id^=volume] { grid-column:span 3; }
  button[data-id=select] { background:#61529b; color:white; }
  button[aria-pressed=true] { color:var(--success-color,#4caf50); }
  button:disabled { opacity:.38; cursor:default; }
  button:enabled:active { transform:scale(.94); background:var(--primary-color); color:white; }
  button:focus-visible { outline:2px solid var(--primary-color); }
  [role=alert] { color:var(--error-color); }
`;

class AppleTvCard extends HTMLElement {
  static getStubConfig() {
    return { entity: "media_player.apple_tv", remote: "remote.apple_tv", name: "Apple TV" };
  }

  getCardSize() { return 7; }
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
      <section></section><div role="alert"></div></ha-card>`;
    this.buttons = {};
    for (const [id, icon, label] of controls) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.id = id;
      button.title = label;
      button.setAttribute("aria-label", label);
      if (icon) {
        const glyph = document.createElement("ha-icon");
        glyph.setAttribute("icon", "mdi:" + icon);
        button.append(glyph);
      } else button.textContent = label;
      button.onclick = () => this.send(id);
      root.querySelector("section").append(button);
      this.buttons[id] = button;
    }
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
      button.disabled = id === "power" ? !available : id === "play" ? !active :
        !available || !pilot || ["unknown", "unavailable"].includes(pilot.state);
    }
    this.buttons.power.setAttribute("aria-pressed", String(active));
    this.buttons.play.querySelector("ha-icon").setAttribute("icon", state === "playing" ? "mdi:pause" : "mdi:play");
  }

  async send(id) {
    const { entity, remote } = this.config;
    const error = this.shadowRoot.querySelector("[role=alert]");
    error.textContent = "";
    try {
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
