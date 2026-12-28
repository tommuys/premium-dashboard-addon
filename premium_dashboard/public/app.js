// Frontend v0.2.0 (fase 3: hoofdscherm). Geen innerHTML: tekst via textContent, iconen via createElementNS.
// Geen tokens, geen stream-URL's. Alleen gegevens uit de allowlist van de backend.
'use strict';

const NL = {
  on: 'Aan', off: 'Uit', unavailable: 'Niet beschikbaar', unknown: 'Onbekend',
  playing: 'Speelt', paused: 'Gepauzeerd', idle: 'Inactief', standby: 'Stand-by',
  docked: 'In laadstation', mowing: 'Maait', returning: 'Keert terug', error: 'Storing',
  Available: 'Beschikbaar', Charging: 'Laadt', Preparing: 'Bereidt voor', Finishing: 'Afronden', Faulted: 'Storing',
  heat: 'Verwarmen', cool: 'Koelen', auto: 'Automatisch', heat_cool: 'Automatisch', dry: 'Ontvochtigen', fan_only: 'Ventilator',
  heating: 'Verwarmt', cooling: 'Koelt', idle_action: 'Inactief',
  clear_night: 'Helder', 'clear-night': 'Helder', cloudy: 'Bewolkt', fog: 'Mist', hail: 'Hagel', lightning: 'Onweer',
  'lightning-rainy': 'Onweer met regen', partlycloudy: 'Half bewolkt', pouring: 'Zware regen', rainy: 'Regen',
  snowy: 'Sneeuw', 'snowy-rainy': 'Natte sneeuw', sunny: 'Zonnig', windy: 'Winderig', 'windy-variant': 'Winderig', exceptional: 'Bijzonder',
  online: 'Online', offline: 'Offline'
};
const nl = (v) => (Object.prototype.hasOwnProperty.call(NL, v) ? NL[v] : String(v));
const WEATHER_ICON = {
  'clear-night': 'moon', cloudy: 'cloud', fog: 'cloud-fog', hail: 'cloud-snow', lightning: 'cloud-lightning',
  'lightning-rainy': 'cloud-lightning', partlycloudy: 'cloud-sun', pouring: 'cloud-rain', rainy: 'cloud-rain',
  snowy: 'cloud-snow', 'snowy-rainy': 'cloud-snow', sunny: 'sun', windy: 'wind', 'windy-variant': 'wind', exceptional: 'sparkles'
};
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const CAMERA_REFRESH_SECONDS = 10;   // configureerbaar; wordt pas actief zodra de camera-entiteit gekoppeld is

// Entiteiten (moeten op de allowlist van de backend staan).
const E = {
  laatsteSessie: 'sensor.laatste_laadsessie',
  weather: 'weather.thuis',
  climBeneden: 'climate.keuken_daikin_beneden',
  climBoven: 'climate.gang_daikin_boven',
  lampWoonkamer: 'light.woonkamer_staande_lamp',
  lampBureau: 'light.bureau_tom_bureau_tom',
  lampKerst: 'light.xmas_kerstboom',
  sonos: 'media_player.woonkamer_woonkamer',
  spotify: 'media_player.spotify_tom_muys',
  mower: 'lawn_mower.garden_gratien',
  mowerBat: 'sensor.garden_gratien_batterij',
  mowerTotal: 'sensor.garden_gratien_totale_maaitijd', mowerNext: 'sensor.garden_gratien_volgende_start', mowerUse: 'sensor.garden_gratien_gebruiksduur_maaimes', mowerFault: 'sensor.garden_gratien_fout', mowerHeight: 'number.garden_gratien_mijn_gazon_maaihoogte',
  laadpaal: 'sensor.laadpaal_status',
  dsmrPower: 'sensor.electricity_meter_verbruikt_vermogen', dsmrProd: 'sensor.electricity_meter_geproduceerd_vermogen',
  dsmrUse1: 'sensor.electricity_meter_energieverbruik_tarief_1', dsmrProd1: 'sensor.electricity_meter_energieproductie_tarief_1',
  dsmrUse2: 'sensor.electricity_meter_energieverbruik_tarief_2', dsmrProd2: 'sensor.electricity_meter_energieproductie_tarief_2',
  gasTotal: 'sensor.gas_meter_gasverbruik', waterTotal: 'sensor.water_meter_waterverbruik',
  bel: 'event.deurbel_deurbel',
  volvoBat: 'sensor.volvo_ex40_batterij',
  volvoRange: 'sensor.volvo_ex40_afstand_tot_lege_batterij',
  volvoCharge: 'sensor.volvo_ex40_oplaadstatus_2',
  volvoPower: 'sensor.volvo_ex40_oplaadvermogen',
  volvoConn: 'sensor.volvo_ex40_verbindingsstatus_oplader',
  volvoEta: 'sensor.volvo_ex40_verwachte_oplaadtijd',
  volvoLimit: 'sensor.volvo_ex40_oplaadlimiet'
};
const LIGHTS = [
  { id: E.lampWoonkamer, label: 'Woonkamer' },
  { id: E.lampBureau, label: 'Bureau' },
  { id: E.lampKerst, label: 'Kerstlicht' }
];

const states = new Map();
let forecast = [];
let agenda = { configured: false, events: [] };
let waste = { configured: false, events: [] };
let countdowns = [];
let rooms = {};
let tariffs = {};
let vehicles = {};
let cameraMelding = true;
let speakers = [];
let garden = {};
let agendaCals = [];
let currentPage = 'home';
let lightsDragging = false;
let roles = {};
let appVersion = '';
let connected = null;   // null = verbinden, true = verbonden, false = verbroken
let dirty = false;
let ws = null;
let retry = 0;

// ---------- DOM-hulpen (veilig: geen innerHTML) ----------
// Eigen iconen (lucide-stijl, 24×24) die niet in icons.js staan.
const EXTRA_ICONS = {
  heart: [['path', { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' }]],
  gift: [['rect', { x: 3, y: 8, width: 18, height: 4, rx: 1 }], ['path', { d: 'M12 8v13' }], ['path', { d: 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7' }], ['path', { d: 'M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5' }]],
  palmtree: [['path', { d: 'M12 22V10' }], ['path', { d: 'M12 10c-4 0-7-3-7-6 3 0 5 1 7 3 2-2 4-3 7-3 0 3-3 6-7 6Z' }]],
  ticket: [['path', { d: 'M2 9a3 3 0 0 1 0 6v3h20v-3a3 3 0 0 1 0-6V6H2v3Z' }]],
  star: [['path', { d: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z' }]],
  timer: [['circle', { cx: 12, cy: 13, r: 8 }], ['path', { d: 'M12 9v4l2 2' }], ['path', { d: 'M10 2h4' }]],
  'shopping-cart': [['circle', { cx: 8, cy: 21, r: 1 }], ['circle', { cx: 19, cy: 21, r: 1 }], ['path', { d: 'M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12' }]],
  maximize: [['path', { d: 'M8 3H5a2 2 0 0 0-2 2v3' }], ['path', { d: 'M21 8V5a2 2 0 0 0-2-2h-3' }], ['path', { d: 'M3 16v3a2 2 0 0 0 2 2h3' }], ['path', { d: 'M16 21h3a2 2 0 0 0 2-2v-3' }]],
  link: [['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }], ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }]],
  unlink: [['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }], ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }], ['path', { d: 'M3 3l18 18' }]],
  shuffle: [["path", { d: "M16 3h5v5" }], ["path", { d: "M4 20 21 3" }], ["path", { d: "M21 16v5h-5" }], ["path", { d: "M15 15l6 6" }], ["path", { d: "M4 4l5 5" }]],
  repeat: [["path", { d: "m17 2 4 4-4 4" }], ["path", { d: "M3 11v-1a4 4 0 0 1 4-4h14" }], ["path", { d: "m7 22-4-4 4-4" }], ["path", { d: "M21 13v1a4 4 0 0 1-4 4H3" }]],
  tv: [["rect", { x: 2, y: 7, width: 20, height: 15, rx: 2 }], ["path", { d: "m17 2-5 5-5-5" }]],
  alert: [["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" }], ["path", { d: "M12 9v4" }], ["path", { d: "M12 17h.01" }]],
  lock: [["rect", { x: 3, y: 11, width: 18, height: 11, rx: 2 }], ["path", { d: "M7 11V7a5 5 0 0 1 10 0v4" }]],
  unlock: [["rect", { x: 3, y: 11, width: 18, height: 11, rx: 2 }], ["path", { d: "M7 11V7a5 5 0 0 1 9.9-1" }]],
  user: [["circle", { cx: 12, cy: 8, r: 4 }], ["path", { d: "M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" }]],
  package: [["rect", { x: 3, y: 7, width: 18, height: 13, rx: 2 }], ["path", { d: "M3 12h18" }], ["path", { d: "M9 7V4h6v3" }]],
  motion: [["path", { d: "M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0" }], ["path", { d: "M2 18c2-3 4-3 6 0s4 3 6 0 4-3 6 0" }]],
  inject: [["path", { d: "M12 21V9" }], ["path", { d: "M7 13l5-5 5 5" }], ["path", { d: "M5 3h14" }]],
  // Huisje in doorsnede met één verdieping gemarkeerd (binnentemperatuur boven / beneden).
  'etage-boven': [["path", { d: "M2.5 10.5 12 2.5l9.5 8" }], ["path", { d: "M4.5 9v12.5h15V9" }], ["path", { d: "M4.5 15.5h15" }], ["rect", { x: 6.2, y: 10.7, width: 11.6, height: 3.5, rx: 0.8, fill: "currentColor", stroke: "none" }]],
  'etage-beneden': [["path", { d: "M2.5 10.5 12 2.5l9.5 8" }], ["path", { d: "M4.5 9v12.5h15V9" }], ["path", { d: "M4.5 15.5h15" }], ["rect", { x: 6.2, y: 16.9, width: 11.6, height: 3.2, rx: 0.8, fill: "currentColor", stroke: "none" }]],
};
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function icon(name, cls) {
  const wrap = el('span', 'ico' + (cls ? ' ' + cls : ''));
  const data = (typeof ICONS !== 'undefined' && ICONS[name]) || EXTRA_ICONS[name] || null;
  if (!data) return wrap;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const [tag, attrs] of data) {
    const node = document.createElementNS(svgNS, tag);
    for (const k of Object.keys(attrs)) node.setAttribute(k, attrs[k]);
    svg.appendChild(node);
  }
  wrap.appendChild(svg);
  return wrap;
}
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const fmt1 = (v) => (v === null ? '–' : v.toFixed(1).replace('.', ','));
const fmt0 = (v) => (v === null ? '–' : String(Math.round(v)));
const st = (id) => states.get(id) || null;
const unavailable = (s) => !s || s.state === 'unavailable' || s.state === 'unknown';

// ---------- Begroeting en boodschap (lokale logica, geen externe diensten) ----------
function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function holidayName(d) {
  const m = d.getMonth() + 1, dd = d.getDate(), y = d.getFullYear();
  const fixed = { '1-1': 'Nieuwjaar', '1-5': 'Feest van de Arbeid', '21-7': 'Nationale feestdag', '15-8': 'O.L.V.-Hemelvaart',
    '1-11': 'Allerheiligen', '11-11': 'Wapenstilstand', '25-12': 'Kerstmis' };
  const f = fixed[dd + '-' + m];
  if (f) return f;
  const easter = easterSunday(y);
  const delta = Math.round((new Date(y, m - 1, dd) - easter) / 86400000);
  return { 1: 'Paasmaandag', 39: 'Hemelvaart', 50: 'Pinkstermaandag' }[delta] || null;
}
function season(d) {
  const m = d.getMonth() + 1;
  return m >= 3 && m <= 5 ? 'lente' : m >= 6 && m <= 8 ? 'zomer' : m >= 9 && m <= 11 ? 'herfst' : 'winter';
}
function greetingFor(d) {
  const h = d.getHours();
  return h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond';
}
function sublineFor(d, cond) {
  const hol = holidayName(d);
  if (hol) return 'Fijne ' + hol.toLowerCase() + '!';
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  if (weekend) return d.getDay() === 0 ? 'Fijne zondag. Geniet van de rust.' : 'Fijne zaterdag!';
  // 's Avonds en 's nachts geen dagadvies meer (bijv. paraplu om 22 uur).
  const h = d.getHours();
  if (h >= 21 || h < 6) return h < 6 ? 'Slaap lekker.' : 'Rustige avond.';
  if (h >= 20) return 'Een rustige avond.';
  if (cond === 'rainy' || cond === 'pouring') return 'Neem vandaag een paraplu mee.';
  if (cond === 'sunny' || cond === 'clear-night') return 'Mooi weer vandaag.';
  if (cond === 'snowy' || cond === 'snowy-rainy') return 'Pas op voor sneeuw en gladheid.';
  const s = season(d);
  return s === 'winter' ? 'Warm blijven, het is koud buiten.' : s === 'lente' ? 'Lentekriebels in de lucht.' :
    s === 'zomer' ? 'Een zomerse dag in het verschiet.' : 'Een gezellige herfstdag.';
}

// ---------- Renderen ----------
function render() {
  dirty = false;
  pulseCheck();
  if (currentPage === 'lights' && !lightsDragging) renderLights();
  if (currentPage === 'climate') renderClimate();
  if (currentPage === 'energy') renderEnergyPage();
  const now = new Date();
  applyParty(now);
  // Weer nu (zijbalk)
  const w = st(E.weather);
  const wNow = document.getElementById('nowwx');
  wNow.replaceChildren();
  const wIcon = WEATHER_ICON[w && w.state] || 'cloud';
  wNow.appendChild(wxIcon(wIcon));
  const wt = el('div');
  wt.appendChild(el('div', 'deg', w && num(w.attrs && w.attrs.temperature) !== null ? fmt0(num(w.attrs.temperature)) + '°' : '–°'));
  wt.appendChild(el('div', 'co', w ? nl(w.state) : 'Weer laden…'));
  wNow.appendChild(wt);
  // Begroeting
  document.getElementById('greet').textContent = birthdayNames(now).length ? 'Hoera!' : greetingFor(now) + '!';
  document.getElementById('subline').textContent = boodschapFor(now, w && w.state);
  renderWeather();
  renderKostenHome();
  renderDoor();
  if (currentPage === 'garden') renderGarden();
  
  renderCars();
  renderBinnenTemp();
  renderEnergy();
  renderAgenda();
  renderQuick();
  renderMower();
  renderWaste();
  renderCountdowns();
  applyTiles();
  fitAgenda();
  checkNotifications();
  const status = document.getElementById('status');
  status.textContent = connected === false ? 'Verbinding met Home Assistant verbroken. Opnieuw verbinden…'
    : connected === null ? 'Verbinden…' : '';
}

function wxIcon(name) {
  const i = icon(name);
  i.classList.add(/lightning/.test(name) ? 'wx-bolt' : /snow/.test(name) ? 'wx-snow' : /sun/.test(name) ? 'wx-sun' : /rain|drizzle|shower/.test(name) ? 'wx-rain' : 'wx-cloud');
  // Subtiele animatie per weertype (één icoon-SVG per type, dus de hele icoon beweegt).
  const anim = /lightning/.test(name) ? 'wx-a-flicker' : /^sun$/.test(name) ? 'wx-a-sun' : /snow|rain|wind/.test(name) ? 'wx-a-sway' : /cloud-sun/.test(name) ? 'wx-a-float' : 'wx-a-float';
  i.classList.add(anim);
  return i;
}
function renderWeather() {
  const box = document.getElementById('weather');
  box.replaceChildren();
  const head = el('div', 'lbl');
  { const hi = icon('cloud-sun'); hi.classList.add('wx-sun'); head.appendChild(hi); }
  head.appendChild(document.createTextNode('Weer'));
  box.appendChild(head);
  const days = el('div', 'days');
  const labels = ['Vandaag', 'Morgen'];
  for (let i = 0; i < 2; i++) {
    const f = forecast[i];
    const d = el('div', 'day');
    d.appendChild(el('div', 'dn', labels[i]));
    const row = el('div', 'dayrow');
    row.appendChild(wxIcon(f ? (WEATHER_ICON[f.condition] || 'cloud') : 'cloud'));
    row.appendChild(el('div', 't', f && f.temperature !== null ? fmt0(f.temperature) + '°' : '–°'));
    d.appendChild(row);
    d.appendChild(el('div', 'mm', f && f.templow !== null ? 'min ' + fmt0(f.templow) + '° · max ' + fmt0(f.temperature) + '°' : 'min – · max –'));
    const meta = el('div', 'meta');
    const p = el('span'); p.appendChild(wxIcon('cloud-rain')); p.appendChild(document.createTextNode(f && f.precipitation_probability !== null ? fmt0(f.precipitation_probability) + ' %' : '– %'));
    const precip = f && f.precipitation_probability !== null ? fmt0(f.precipitation_probability) + ' %' : (f && f.precipitation !== null ? fmt1(f.precipitation) + ' mm' : '– %');
    p.lastChild.textContent = precip;
    const wd = el('span'); wd.appendChild(icon('wind')); wd.appendChild(document.createTextNode(f && f.wind_speed !== null ? fmt0(f.wind_speed) + ' km/u' : '– km/u'));
    meta.appendChild(p); meta.appendChild(wd);
    d.appendChild(meta);
    days.appendChild(d);
  }
  box.appendChild(days);
}

function renderClimateTile(boxId, entityId, title) {
  const box = document.getElementById(boxId);
  box.replaceChildren();
  const s = st(entityId);
  const head = el('div', 'lbl cc-head'); head.appendChild(icon('thermometer')); head.appendChild(document.createTextNode(title));
  box.appendChild(head);
  if (!s || unavailable(s)) {
    box.appendChild(el('div', 'empty', s ? 'Niet beschikbaar' : 'Gegevens laden…'));
    return;
  }
  const a = s.attrs || {};
  const cur = num(a.current_temperature), tgt = num(a.temperature);
  const mode = s.state;
  const action = a.hvac_action || '';
  const color = mode === 'off' ? '#5d6b86' : (action === 'heating' || (!action && mode === 'heat')) ? '#e89a4c' : (action === 'cooling' || (!action && mode === 'cool')) ? '#6fa6e6' : '#5d6b86';
  const frac = cur !== null ? Math.max(0, Math.min(1, (cur - 5) / 25)) : 0;
  const C = 2 * Math.PI * 74;
  box.appendChild(el('div', 'lbl cc-name', title));
  const ring = el('div', 'ring');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 176 176');
  const bg = document.createElementNS(NS, 'circle');
  bg.setAttribute('cx', '88'); bg.setAttribute('cy', '88'); bg.setAttribute('r', '74'); bg.setAttribute('fill', 'none');
  bg.setAttribute('stroke', 'rgba(150,190,255,.12)'); bg.setAttribute('stroke-width', '10');
  const fg = document.createElementNS(NS, 'circle');
  fg.setAttribute('cx', '88'); fg.setAttribute('cy', '88'); fg.setAttribute('r', '74'); fg.setAttribute('fill', 'none');
  fg.setAttribute('stroke', color); fg.setAttribute('stroke-width', '10'); fg.setAttribute('stroke-linecap', 'round');
  fg.setAttribute('stroke-dasharray', (C * frac).toFixed(1) + ' ' + C.toFixed(1));
  svg.appendChild(bg); svg.appendChild(fg);
  ring.appendChild(svg);
  const val = el('div', 'val');
  const c = el('div', 'cur');
  c.appendChild(document.createTextNode(fmt1(cur)));
  c.appendChild(el('sup', null, '°'));
  val.appendChild(c);
  if (tgt !== null) val.appendChild(el('div', 'tgt', fmt1(tgt) + '°'));
  ring.appendChild(val);
  box.appendChild(ring);
  const ctrl = el('div', 'ctrl');
  const minus = el('button', 'btn'); minus.type = 'button'; minus.appendChild(icon('minus')); minus.setAttribute('aria-label', 'Lager');
  const plus = el('button', 'btn'); plus.type = 'button'; plus.appendChild(icon('plus')); plus.setAttribute('aria-label', 'Hoger');
  const pillCls = mode === 'off' ? 'off' : (mode === 'heat' ? 'heat' : mode === 'cool' ? 'cool' : mode === 'auto' || mode === 'heat_cool' ? 'auto' : 'idle');
  const pill = el('button', 'pill ' + pillCls, nl(mode)); pill.type = 'button';
  const available = Array.isArray(a.hvac_modes) ? a.hvac_modes.filter((m) => m !== 'off') : [];
  pill.setAttribute('aria-label', 'Bedrijfsmodus wijzigen');
  minus.disabled = mode === 'off' || tgt === null;
  plus.disabled = mode === 'off' || tgt === null;
  minus.addEventListener('click', () => setTemp(entityId, tgt - 0.5));
  plus.addEventListener('click', () => setTemp(entityId, tgt + 0.5));
  pill.addEventListener('click', () => cycleMode(entityId, mode, available));
  const ctrlRow = el('div', 'ctrlrow'); ctrlRow.appendChild(minus); ctrlRow.appendChild(plus);
  // Bedrijfsmodus op het overzicht: verwarmen, koelen of uit (altijd beschikbaar als het toestel die modus heeft).
  const modes = el('div', 'modes');
  const hvModes = Array.isArray(a.hvac_modes) ? a.hvac_modes : [];
  for (const [m, lab] of [['heat', 'Verwarmen'], ['cool', 'Koelen'], ['off', 'Uit']]) {
    const b = el('button', 'mode-btn ' + m + (mode === m ? ' on' : ''), lab); b.type = 'button';
    b.disabled = !hvModes.includes(m);
    b.setAttribute('aria-pressed', String(mode === m));
    b.addEventListener('click', () => { if (mode !== m) send({ type: 'call_service', entity_id: entityId, service: 'climate.set_hvac_mode', data: { hvac_mode: m } }); });
    modes.appendChild(b);
  }
  ctrl.appendChild(modes); ctrl.appendChild(ctrlRow);
  box.appendChild(ctrl);
}

// Aanbel-signaal: de tegel licht 10 seconden op als event.deurbel_deurbel net is veranderd.
let lastBelSeen = null;
let ringUntil = 0;
let saverAfterRing = false;
let doorOkAt = 0;
function setDoorStatus(node, ok) {
  node.replaceChildren();
  const t = doorOkAt ? new Date(doorOkAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
  if (ok === true) { node.className = 'door-status ok'; node.appendChild(document.createTextNode('● Actueel · ' + t)); }
  else if (ok === false) { node.className = 'door-status off'; node.appendChild(document.createTextNode('● Offline' + (t ? ' · laatst ' + t : ''))); }
  else { node.className = 'door-status'; node.appendChild(document.createTextNode('Laden…')); }
}
function renderDoor() {
  const box = document.getElementById('door');
  const belNow = st(E.bel);
  const belVal = belNow && !unavailable(belNow) ? belNow.state : null;
  if (belVal !== null && belVal !== lastBelSeen) {
    if (lastBelSeen !== null) {
      const t = new Date(belVal).getTime();
      if (!isNaN(t) && Date.now() - t < 30000) { ringUntil = Date.now() + 10000; setTimeout(schedule, 10100); if (roles.camera_deurbel && cameraMelding) { const hadSaver = !!saverEl; hideSaver(); openOverlay('deurbel', 60); saverAfterRing = hadSaver; } }
    }
    lastBelSeen = belVal;
  }
  const ringing = Date.now() < ringUntil;
  box.replaceChildren();
  box.classList.toggle('ringing', ringing);
  // Label: 'Aanbel!' bij een aanbel; 'Niet gekoppeld' zolang de camera ontbreekt; geen label bij een gekoppelde camera (geen 'Live' zonder livestream).
  if (ringing) box.appendChild(el('span', 'tag ring', 'Aanbel!'));
  else if (!roles.camera_deurbel) box.appendChild(el('span', 'tag warn', 'Niet gekoppeld'));
  const head = el('div', 'lbl'); head.appendChild(icon('bell')); head.appendChild(document.createTextNode('Videodeurbel'));
  box.appendChild(head);
  const frame = el('div', 'frame');
  frame.setAttribute('role', 'button');
  const ph = el('div', 'ph', roles.camera_deurbel ? '' : 'Camerabeeld verschijnt zodra de videodeurbel-camera is gekoppeld. Tik om schermvullend te openen.');
  ph.hidden = !!roles.camera_deurbel; // beeld verschijnt; tekst alleen bij een fout
  frame.appendChild(ph);
  if (roles.camera_deurbel) {
    const im = document.createElement('img'); im.className = 'cam'; im.alt = 'Videodeurbel';
    im.onload = () => { im.hidden = false; ph.hidden = true; doorOkAt = Date.now(); setDoorStatus(right, true); };
    im.onerror = () => { im.hidden = true; ph.hidden = false; ph.textContent = 'Beeld tijdelijk niet beschikbaar'; setDoorStatus(right, false); };
    im.src = camUrl('deurbel');
    frame.appendChild(im);
    camImgs.set('deurbel', im);
    const bg = document.createElement('img'); bg.className = 'cam-bg'; bg.alt = ''; bg.src = camUrl('deurbel');
    frame.insertBefore(bg, frame.firstChild);
    camImgs.set('deurbel-bg', bg);
  }
  frame.addEventListener('click', () => openOverlay('deurbel'));
  box.appendChild(frame);
  const bel = st(E.bel);
  const foot = el('div', 'foot');
  const left = el('span'); left.appendChild(document.createTextNode('Laatst aangebeld: '));
  left.appendChild(el('b', null, bel && !unavailable(bel) ? formatTime(bel.state) : 'geen gegevens'));
  const right = el('span', 'door-status');
  setDoorStatus(right, doorOkAt ? true : null);
  foot.appendChild(left); foot.appendChild(right);
  box.appendChild(foot);
}
function formatTime(v) {
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
}

function kwFmt(x, digits) {
  return x.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
// Uitbreidingspunt: zonnepanelen en thuisbatterij komen in deze balk zodra de entiteiten gekoppeld zijn.
function renderEnergy() {
  const box = document.getElementById('energy');
  if (!box) return;
  box.replaceChildren();
  const v = (k) => { const s = st(k); return s && !unavailable(s) && num(s.state) !== null ? num(s.state) : null; };
  const imp = v(E.dsmrPower), exp = v(E.dsmrProd);
  const head = el('div', 'lbl'); head.appendChild(icon('zap')); head.appendChild(document.createTextNode('Energie'));
  box.appendChild(head);
  // Alleen betrouwbare actuele meterwaarden. Netafname en teruglevering zijn elk hun eigen meting (geen afleiding).
  // Zonneproductie en batterijpercentage komen erbij zodra die gekoppeld zijn.
  // Stroomrichting: afname loopt van het net naar de woning (↓), teruglevering van de woning naar het net (↑).
  const cells = [];
  if (imp !== null) cells.push(['Netafname', kwFmt(imp, 2) + ' kW', 'plug', '↓ van het net', imp > 0.02 ? 'imp' : '']);
  if (exp !== null) cells.push(['Teruglevering', kwFmt(exp, 2) + ' kW', 'sun', '↑ naar het net', exp > 0.02 ? 'exp' : '']);
  if (!cells.length) cells.push(['Status', 'Niet gekoppeld', 'zap', 'geen meting', 'off']);
  const bar = el('div', 'ebar');
  for (const [k, val, ico, dir, flow] of cells) {
    const c = el('div', 'ecell ' + (flow || ''));
    const top = el('div', 'ek-top'); top.appendChild(icon(ico)); top.appendChild(el('span', 'ek', k)); c.appendChild(top);
    c.appendChild(el('div', 'ev2', val));
    c.appendChild(el('div', 'ek-dir', dir));
    bar.appendChild(c);
  }
  box.appendChild(bar);
}

function statusNl(s) {
  const k = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  const map = {
    charging: 'Laadt', connected: 'Aangesloten', disconnected: 'Niet aangesloten', plugged: 'Aangesloten', unplugged: 'Niet aangesloten', chargingactive: 'Laadt', nocharging: 'Niet aan het laden', notcharging: 'Niet aan het laden',
    complete: 'Opgeladen', chargingended: 'Opgeladen', chargingpaused: 'Laden gepauzeerd', chargingerror: 'Laadfout',
    initialization: 'Laden voorbereiden', discharging: 'Levert stroom', idle: 'Niet aan het laden',
    on: 'Aan', off: 'Uit', available: 'Beschikbaar', unavailable: 'Niet beschikbaar', unknown: 'Onbekend'
  };
  return map[k] || String(s);
}
function batClass(p) {
  if (p === null) return '';
  if (p >= 40) return 'ok';
  if (p >= 20) return 'warn';
  return 'crit';
}
// Volvo-deuren en achterklep (binaire sensoren uit voertuig_entiteiten: aan = open).
function volvoDoors() {
  const keys = [['volvo.deur_lv', 'Voor links'], ['volvo.deur_rv', 'Voor rechts'], ['volvo.deur_la', 'Achter links'], ['volvo.deur_ra', 'Achter rechts'], ['volvo.achterklep', 'Achterklep']];
  const open = [], known = [];
  for (const [k, lab] of keys) {
    const id = vehicles[k]; if (!id) continue;
    const x = st(id); if (!x || unavailable(x)) continue;
    known.push(lab);
    if (x.state === 'on') open.push(lab);
  }
  return { known: known.length > 0, open };
}
function volvoKm() {
  const id = vehicles['volvo.km']; const x = id ? st(id) : null;
  return x && !unavailable(x) && num(x.state) !== null ? num(x.state) : null;
}
function vehicleBlock(name, img, pct, range, statusText, powerKw) {
  const v = el('div', 'veh');
  const pic = el('div', 'pic');
  const im = document.createElement('img'); im.src = img; im.alt = name; pic.appendChild(im);
  v.appendChild(pic);
  const info = el('div', 'info');
  info.appendChild(el('div', 'nm', name));
  const row = el('div', 'pctrow');
  row.appendChild(el('span', 'pct ' + batClass(pct), pct !== null ? fmt0(pct) + '%' : '–'));
  row.appendChild(el('span', 'rng', range !== null ? fmt0(range) + ' km' : '– km'));
  if (pct !== null && pct < 20) { const w = el('span', 'veh-warn'); w.appendChild(icon('alert')); w.appendChild(document.createTextNode('Batterij bijna leeg')); row.appendChild(w); }
  info.appendChild(row);
  const bat = el('div', 'bat ' + batClass(pct)); const fill = document.createElement('i');
  fill.style.width = (pct !== null ? Math.max(0, Math.min(100, pct)) : 0) + '%'; bat.appendChild(fill); info.appendChild(bat);
  let line = statusText || 'Geen gegevens';
  if (powerKw !== null && powerKw > 0) line += ' · ' + fmtKw(powerKw) + ' kW';
  // Statusregel in segmenten (gescheiden door ·): bij weinig breedte breekt de regel tussen segmenten, niet middenin.
  const row2 = el('div', 'row2');
  const segs = line.split(' · ');
  segs.forEach((seg, i) => { row2.appendChild(el('span', 'seg', seg + (i < segs.length - 1 ? ' ·' : ''))); if (i < segs.length - 1) row2.appendChild(document.createTextNode(' ')); });
  info.appendChild(row2);
  v.appendChild(info);
  return v;
}
function renderCars() {
  const box = document.getElementById('cars');
  box.replaceChildren();
  // BMW iX M70 (bovenaan), via add-on-opties (rollen)
  const bst = (k) => (roles[k] ? st(roles[k]) : null);
  const bBat = bst('bmw_battery'), bRange = bst('bmw_range'), bCh = bst('bmw_charge_status');
  const bOk = !!(bBat && !unavailable(bBat));
  const vBat = st(E.volvoBat), vRange = st(E.volvoRange), vCh = st(E.volvoCharge), vPow = st(E.volvoPower);
  const vOk = !!(vBat && !unavailable(vBat));
  const n = (bOk ? 1 : 0) + (vOk ? 1 : 0);
  const head = el('div', 'lbl'); head.appendChild(icon('car')); head.appendChild(document.createTextNode('Voertuigen en laden'));
  box.appendChild(head);
  const bmwPct = bOk ? num(bBat.state) : null;
  const bmwKm = bRange && !unavailable(bRange) ? num(bRange.state) : null;
  const bmwStatus0 = bCh && !unavailable(bCh) ? statusNl(bCh.state) : (bOk ? 'Status onbekend' : 'Niet gekoppeld');
  const bKm = bst('bmw_km');
  const bmwKmNum = bKm && !unavailable(bKm) ? num(bKm.state) : null;
  const bmwStatus = bmwStatus0 + (bmwKmNum !== null ? ' · ' + bmwKmNum.toLocaleString('nl-BE') + ' km' : '');
  box.appendChild(vehicleBlock('BMW iX M70', 'vehicles/bmw_ix_m70.png', bmwPct, bmwKm, bmwStatus, null));
  const vPct = vOk ? num(vBat.state) : null;
  const vKm = vRange && !unavailable(vRange) ? num(vRange.state) : null;
  const vStatus = vCh && !unavailable(vCh) ? statusNl(vCh.state) : (vOk ? 'Status onbekend' : 'Niet gekoppeld');
  const vKw = vPow && !unavailable(vPow) && num(vPow.state) !== null ? num(vPow.state) / 1000 : null;
  const vKmN = volvoKm();
  const vDr = volvoDoors();
  const vLine = vStatus + (vKmN !== null ? ' · ' + vKmN.toLocaleString('nl-BE') + ' km' : '') + (vDr.known ? ' · ' + (vDr.open.length ? 'deur open' : 'deuren dicht') : '');
  box.appendChild(vehicleBlock('Volvo EX40', 'vehicles/volvo_ex40.png', vPct, vKm, vLine, vKw));
  const lp = st(E.laadpaal);
  // Laadpaalstatus volgt de werkelijke laadstatus van de voertuigen.
  const vCharging = !!(vCh && !unavailable(vCh) && /charg/i.test(String(vCh.state)) && !/nocharg|notcharg/i.test(String(vCh.state)));
  const lpRaw = lp && !unavailable(lp) ? String(lp.state) : null;
  const lpKlasse = vCharging || /charg/i.test(lpRaw || '') ? 'lp-laadt' : /^(available|connected|free)$/i.test(lpRaw || '') ? 'lp-vrij' : /unplug|disconn|off|idle/i.test(lpRaw || '') ? 'lp-uit' : 'lp-onb';
  const lpTekst = vCharging ? 'Laadt (Volvo EX40)' : (lpRaw !== null ? statusNl(lpRaw) : 'Geen gegevens');
  const lpRij = el('div', 'lp-rij ' + lpKlasse);
  lpRij.appendChild(icon('plug'));
  lpRij.appendChild(el('span', null, 'Laadpaal: ' + lpTekst));
  box.appendChild(lpRij);
}

// Binnentemperaturen boven en beneden (0.2.162): eigen tegel naast de voertuigen; klikken opent de airco-pagina.
function renderBinnenTemp() {
  const box = document.getElementById('binnen-temp');
  if (!box) return;
  if (!box._bound) {
    box._bound = true;
    box.setAttribute('role', 'button'); box.tabIndex = 0;
    const open = () => showPage('climate');
    box.addEventListener('click', open);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  box.replaceChildren();
  const temp = (id) => { const s = st(id); return s && !unavailable(s) && s.attrs ? num(s.attrs.current_temperature) : null; };
  const rijen = [['boven', 'Boven', 'etage-boven', temp(E.climBoven)], ['beneden', 'Beneden', 'etage-beneden', temp(E.climBeneden)]];
  const head = el('div', 'lbl'); head.appendChild(icon('thermometer')); head.appendChild(document.createTextNode('Binnen'));
  box.appendChild(head);
  for (const [key, label, ico, t] of rijen) {
    const r = el('div', 'bt-rij'); r.dataset.etage = key;
    const k = el('div', 'bt-kop'); k.appendChild(icon(ico)); k.appendChild(el('span', null, label)); r.appendChild(k);
    const v = el('div', 'bt-temp');
    v.appendChild(document.createTextNode(t === null ? '–' : fmtNum(t, 1)));
    v.appendChild(el('span', 'bt-gr', '°'));
    r.appendChild(v);
    box.appendChild(r);
  }
  const tekst = (t) => (t === null ? 'onbekend' : fmtNum(t, 1).replace(',', ' komma ') + ' graden');
  box.setAttribute('aria-label', 'Binnentemperaturen: boven ' + tekst(rijen[0][3]) + ', beneden ' + tekst(rijen[1][3]) + '. Open de airco’s.');
}

function dayLabel(d, now) {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((d0 - t0) / 86400000);
  if (diff === 0) return 'Vandaag';
  if (diff === 1) return 'Morgen';
  const n = DAYS[d.getDay()];
  return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}
// Een dagtitel die onderaan in beeld staat terwijl zijn afspraken eronder vallen, verbergen we.
function markOrphanHeaders(list) {
  const lr = list.getBoundingClientRect();
  list.querySelectorAll('.aday').forEach((g) => {
    const h = g.querySelector('.dhead'), first = g.querySelector('.arow');
    if (!h || !first) return;
    const hb = h.getBoundingClientRect().bottom, fb = first.getBoundingClientRect().top;
    h.classList.toggle('orphan', hb <= lr.bottom && fb > lr.bottom - 2);
  });
}
// Controle op losse dagtitels: ook periodiek, omdat de meting pas klopt zodra de pagina op schaal staat.
setInterval(() => { const l = document.querySelector('.alist'); if (l) markOrphanHeaders(l); }, 1000);
// Toon alleen volledige afspraken: haal onderaan de laatste afspraak weg zolang de lijst niet past.
function trimAgendaToFit(list) {
  let guard = 0;
  while (list.clientHeight > 0 && list.scrollHeight > list.clientHeight + 1 && guard++ < 60) {
    const rows = list.querySelectorAll(".arow");
    if (!rows.length) break;
    const last = rows[rows.length - 1];
    const grp = last.parentElement;
    last.remove();
    if (grp && !grp.querySelector(".arow")) grp.remove();
  }
  markOrphanHeaders(list);
}
// Agenda inkorten op de definitieve hoogte: pas nadat alle tegels van de rechterkolom zijn opgebouwd (afval en robot bepalen de resterende hoogte).
function fitAgenda() {
  const list = document.querySelector('#agenda .alist');
  if (!list) return;
  markOrphanHeaders(list);
  trimAgendaToFit(list);
}
function renderAgenda() {
  const box = document.getElementById('agenda');
  box.replaceChildren();
  const now = new Date();
  box.appendChild(el('h2', null, 'Gezinsagenda'));
  box.appendChild(el('div', 'sub', DAYS[now.getDay()] + ' ' + now.getDate() + ' ' + MONTHS[now.getMonth()]));
  const list = el('div', 'alist');
  list.addEventListener('scroll', () => {
    markOrphanHeaders(list);
    list.classList.add('scrolling');
    clearTimeout(list._hideT);
    list._hideT = setTimeout(() => list.classList.remove('scrolling'), 900);
  }, { passive: true });
  if (agenda.configured && agenda.loaded === false) {
    list.appendChild(el('div', 'empty', 'Agenda laden…'));
  } else if (!agenda.configured) {
    list.appendChild(el('div', 'empty', 'Nog geen agenda gekoppeld. Zodra een gezinsagenda beschikbaar is, verschijnen hier de afspraken.'));
  } else {
    let lastKey = null, count = 0, group = null;
    const vandaag0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Lopend: meerdaagse afspraken die vóór vandaag begonnen en nog niet voorbij zijn.
    const lopend = agenda.events.filter((e) => {
      const d0 = e.allDay ? new Date(e.start + 'T00:00:00') : new Date(e.start);
      const e1 = e.allDay ? new Date(e.end + 'T00:00:00') : new Date(e.end);
      return !isNaN(d0.getTime()) && !isNaN(e1.getTime()) && d0 < vandaag0 && e1 >= now;
    });
    if (lopend.length) {
      const lg = el('div', 'aday lopend');
      lg.appendChild(el('div', 'dhead', 'Lopend'));
      for (const e of lopend.slice(0, 3)) {
        const e1 = e.allDay ? new Date(e.end + 'T00:00:00') : new Date(e.end);
        const eindLaatste = new Date(e1.getTime() - (e.allDay ? 864e5 : 0));
        const tot = eindLaatste.getDate() + '/' + (eindLaatste.getMonth() + 1);
        const row = el('div', 'arow');
        row.appendChild(el('div', 'atime', 't/m ' + tot));
        row.appendChild(el('div', 'atitle', e.title || '(zonder titel)'));
        lg.appendChild(row);
      }
      list.appendChild(lg);
      count += 1;
    }
    for (const e of agenda.events) {
      const d = e.allDay ? new Date(e.start + 'T00:00:00') : new Date(e.start);
      const endD = e.allDay ? new Date(e.end + 'T00:00:00') : new Date(e.end);
      if (isNaN(d.getTime()) || isNaN(endD.getTime()) || endD < now) continue;   // afgelopen afspraken weglaten
      if (d < vandaag0) continue;   // al begonnen: staat onder 'Lopend'
      const key = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      if (key !== lastKey) {
        // Elke dag is een groep: de dagtitel staat nooit alleen (zie markOrphanHeaders).
        group = el('div', 'aday');
        group.appendChild(el('div', 'dhead', dayLabel(d, now)));
        list.appendChild(group);
        lastKey = key;
      }
      const row = el('div', 'arow');
      row.appendChild(el('div', 'atime', e.allDay ? 'Hele dag' : d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })));
      row.appendChild(el('div', 'atitle', e.title || '(zonder titel)'));
      group.appendChild(row);
      if (++count >= 9) break;
    }
    if (!count) list.appendChild(el('div', 'empty', 'Geen afspraken de komende dagen.'));
  }
  box.appendChild(list);
  const b = el('div', 'abtn'); b.appendChild(document.createTextNode('Volledige agenda ')); b.appendChild(icon('arrow-right'));
  b.setAttribute('role', 'button'); b.tabIndex = 0;
  b.addEventListener('click', () => showPage('calendar'));
  box.appendChild(b);
  // Pas meten en inkorten nadat de knop onderaan staat: de lijst heeft dan zijn definitieve hoogte (anders valt de laatste afspraak half weg).
  markOrphanHeaders(list); // forceert de layout en verbergt losse dagtitels
  trimAgendaToFit(list);
}

// Overzicht: ruimte en status van de speaker die speelt (of gepauzeerd is). Geen artiest- of titelgegevens op de tegel.
function overviewMusic() {
  let paused = null;
  for (const s of speakerList()) {
    const x = st(s.id);
    if (!x) continue;
    const room = s.room || roomName(s.id);
    if (x.state === 'playing') return { playing: true, sub: room + ' · Speelt' };
    if (x.state === 'paused' && !paused) paused = { playing: false, sub: room + ' · Gepauzeerd' };
  }
  if (paused) return paused;
  const spot = st(E.spotify);
  if (spot && spot.state === 'playing') return { playing: true, sub: 'Spotify · Speelt' };
  return null;
}
function renderQuick() {

  const box = document.getElementById('quick');
  box.replaceChildren();
  for (const l of quickPicks()) {
    if (l.id.startsWith('scene.')) {
      const sc = st(l.id);
      box.appendChild(tile(sc && !unavailable(sc) ? 'qb off' : 'qb na', 'sparkles', l.label, sc && !unavailable(sc) ? 'Activeer scène' : 'Niet beschikbaar',
        sc && !unavailable(sc) ? () => send({ type: 'call_service', entity_id: l.id, service: 'scene.turn_on' }) : null));
      continue;
    }
    const s = st(l.id);
    const na = !s || unavailable(s);
    const on = s && s.state === 'on';
    const pct = on && num(s.attrs && s.attrs.brightness) !== null ? Math.round(s.attrs.brightness / 2.55) + ' %' : null;
    box.appendChild(tile(on ? 'qb on' : (na ? 'qb na' : 'qb off'), on ? 'lightbulb' : 'lightbulb-off', l.label,
      na ? 'Niet beschikbaar' : (on ? 'Aan' + (pct ? ' · ' + pct : '') : 'Uit'),
      na ? null : () => send({ type: 'call_service', entity_id: l.id, service: 'light.toggle' })));
  }
  const mu = overviewMusic();
  box.appendChild(tile(mu && mu.playing ? 'qb play' : 'qb off', 'speaker', 'Sonos', mu ? mu.sub : 'Stil', null));
}
// Grasrobot: eigen tegel met batterij, status en bediening (alleen toegestane acties via de backend).
// Afvalkalender: eerstvolgende ophaaldag per afvalsoort; morgen en overmorgen worden geaccentueerd.
const WASTE_LABEL = { rest: 'Restafval', karton: 'Karton', pmd: 'PMD', gft: 'GFT' };
const WASTE_COLOR = { rest: '#9aa7c2', karton: '#d9b382', pmd: '#ffd66b', gft: '#7fd39a' };
function renderWaste() {
  const box = document.getElementById('waste');
  if (!box) return;
  box.replaceChildren();
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const head = el('div', 'lbl'); head.appendChild(icon('calendar-days')); head.appendChild(document.createTextNode('Afvalkalender'));
  box.appendChild(head);
  if (!waste.configured) { box.appendChild(el('div', 'wnote', 'Nog geen afvalkalender gekoppeld.')); return; }
  // Per datum: afvaltypes die op dezelfde dag worden opgehaald, samen; chronologisch; geen herhaalde datums.
  const order = ['rest', 'karton', 'pmd', 'gft'];
  const byDate = new Map();
  for (const e of waste.events) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    if (!byDate.get(e.date).includes(e.type)) byDate.get(e.date).push(e.type);
  }
  const dates = [...byDate.keys()].sort().slice(0, 3);
  if (!dates.length) { box.appendChild(el('div', 'wnote', 'Geen ophaaldagen gevonden in de komende 60 dagen.')); return; }
  const list = el('div', 'wlist');
  for (const d of dates) {
    const types = byDate.get(d).slice().sort((x, y) => order.indexOf(x) - order.indexOf(y));
    const [y, m, dd] = d.split('-').map(Number);
    const dt = new Date(y, m - 1, dd);
    const diff = Math.round((dt - t0) / 86400000);
    const row = el('div', 'wrow' + (diff === 0 ? ' hot' : diff <= 2 ? ' soon' : ''));
    const dots = el('span', 'wdots');
    for (const t of types) { const dot = el('span', 'wdot'); dot.style.background = WASTE_COLOR[t]; dots.appendChild(dot); }
    const l1 = el('div', 'wline');
    l1.appendChild(el('span', 'wdate', diff === 2 ? 'Overmorgen' : dayLabel(dt, now)));
    row.appendChild(l1);
    const l2 = el('div', 'wline wsub');
    l2.appendChild(dots);
    l2.appendChild(el('span', 'wname', types.map((t) => WASTE_LABEL[t]).join(' · ')));
    row.appendChild(l2);
    list.appendChild(row);
  }
  box.appendChild(list);
}
function iconFor(c) {
  if (c.kind === 'verjaardag') return 'cake';
  return /reis|vlieg|vakantie|trip|lanzarote/i.test(c.title) ? 'plane' : 'calendar-days';
}
// Opent de agenda in de dagweergave op de datum van de aftelling of verjaardag.
function openCountdownDay(d) { showPage('calendar'); calView = 'day'; calAnchor = new Date(d.getFullYear(), d.getMonth(), d.getDate()); calDetail = null; calNew = null; calRequest(); renderCalendar(); }
function renderCountdowns() {
  const box = document.getElementById('countdowns');
  if (!box) return;
  box.replaceChildren();
  // Zelfde bron als de pagina Aftellen: vastgepinde eerst, daarna de eerstvolgende.
  const list = aftAll().filter((c) => !c.past);
  // De vier eerstvolgende aftellingen op datum, altijd.
  list.sort((a, b) => a.days - b.days);
  const pick = list.slice(0, 4);
  for (const c of pick) {
    const chip = el('div', 'cdchip' + (c.days === 0 ? ' today' : c.days <= 7 ? ' soon' : '') + ' clickable');
    const cdt = el('div', 'cdtitle');
    cdt.appendChild(icon(c.icon || (c.kind === 'verjaardag' ? 'cake' : 'calendar-days')));
    cdt.appendChild(document.createTextNode(' ' + (c.kind === 'verjaardag' ? String(c.title).split(' ')[0] : c.title)));
    chip.appendChild(cdt);
    const num = el('div', 'cdnum', c.days === 0 ? 'Vandaag' : c.days === 1 ? 'Morgen' : String(c.days));
    if (c.days > 1) num.appendChild(el('small', null, 'dagen'));
    chip.appendChild(num);
    chip.addEventListener('click', () => { aftDetailId = c.id; aftOverlay = 'detail'; showPage('aftel'); });
    box.appendChild(chip);
  }
}
function renderMower() {
  const box = document.getElementById('mower');
  if (!box) return;
  box.replaceChildren();
  const mw = st(E.mower), bat = st(E.mowerBat);
  const ok = !!(mw && !unavailable(mw));
  const pct = bat && !unavailable(bat) ? num(bat.state) : null;
  const head = el('div', 'lbl'); head.appendChild(icon('sprout')); head.appendChild(document.createTextNode('Grasrobot'));
  box.appendChild(head);
  const row = el('div', 'mhead');
  row.appendChild(el('span', 'mstate', ok ? nl(mw.state) : 'Niet beschikbaar'));
  row.appendChild(el('span', 'mpct ' + batClass(pct), pct !== null ? fmt0(pct) + '%' : '–'));
  box.appendChild(row);
  const bar = el('div', 'bat ' + batClass(pct)); const fill = document.createElement('i');
  fill.style.width = (pct !== null ? Math.max(0, Math.min(100, pct)) : 0) + '%'; bar.appendChild(fill);
  box.appendChild(bar);
  const btns = el('div', 'mbtns');
  const go = el('button', 'mbtn', 'Start maaien'); go.type = 'button';
  go.disabled = !ok || mw.state === 'mowing';
  go.addEventListener('click', () => send({ type: 'call_service', entity_id: E.mower, service: 'lawn_mower.start_mowing' }));
  const dock = el('button', 'mbtn sec', 'Naar lader'); dock.type = 'button';
  dock.disabled = !ok || mw.state === 'docked';
  dock.addEventListener('click', () => send({ type: 'call_service', entity_id: E.mower, service: 'lawn_mower.dock' }));
  btns.appendChild(go); btns.appendChild(dock);
  box.appendChild(btns);
}
function tile(cls, iconName, name, sub, onClick) {
  const t = el('div', cls);
  const qi = el('div', 'qi'); qi.appendChild(icon(iconName)); t.appendChild(qi);
  const txt = el('div', null); txt.style.minWidth = '0';
  txt.appendChild(el('div', 'qn', name)); txt.appendChild(el('div', 'qs', sub));
  t.appendChild(txt);
  if (onClick) t.addEventListener('click', onClick);
  return t;
}

// ---------- Bediening (alleen via de backend, alleen toegestane acties) ----------
function send(obj) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); }
function setTemp(entityId, value) {
  const v = Math.max(5, Math.min(30, Math.round(value * 2) / 2));
  send({ type: 'call_service', entity_id: entityId, service: 'climate.set_temperature', data: { temperature: v } });
}
function cycleMode(entityId, current, modes) {
  if (!modes.length) return;
  const i = modes.indexOf(current);
  const next = modes[(i + 1) % modes.length];
  send({ type: 'call_service', entity_id: entityId, service: 'climate.set_hvac_mode', data: { hvac_mode: next } });
}
// Camerabeelden: snapshot via de server, elke CAMERA_REFRESH_SECONDS ververst.
const camImgs = new Map();
function camUrl(name) {
  const dir = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1);
  return dir + 'camera/' + name + '.jpg?t=' + Date.now();
}
setInterval(() => {
  for (const [k, im] of camImgs) { if (im.isConnected) im.src = camUrl(k.replace(/^grid-/, '').replace(/-bg$/, '')); else camImgs.delete(k); }
}, CAMERA_REFRESH_SECONDS * 1000);
let liveTimer = null, liveStop = null, rtc = null;
function stopLive() {
  clearInterval(liveTimer); clearTimeout(liveStop); liveTimer = null; liveStop = null;
  if (rtc) {
    const r = rtc; rtc = null;
    clearTimeout(r.timeout);
    send({ type: 'webrtc_stop', rid: r.rid });
    try { r.pc.close(); } catch (e) { /* al gesloten */ }
  }
}
function closeOverlay() {
  document.getElementById('overlay').hidden = true;
  camImgs.delete('overlay');
  stopLive();
  recPending = null;
  document.getElementById('ov-frame').replaceChildren();
  if (saverAfterRing) { saverAfterRing = false; showSaver(); }
}
// Terugval: snapshot-beeld ongeveer elke 1,5 seconde; pas opnieuw aanvragen als het vorige geladen is.
function startSnapshot(name, f) {
  const im = document.createElement('img'); im.alt = name;
  const msg = el('div', null, 'Beeld tijdelijk niet beschikbaar'); msg.hidden = true;
  im.onload = () => { im.dataset.busy = ''; im.hidden = false; msg.hidden = true; };
  im.onerror = () => { im.dataset.busy = ''; im.hidden = true; msg.hidden = false; };
  im.dataset.busy = '1';
  im.src = camUrl(name);
  f.appendChild(im); f.appendChild(msg);
  camImgs.set('overlay', im);
  liveTimer = setInterval(() => {
    const o = camImgs.get('overlay');
    if (o && o.isConnected && !o.dataset.busy) { o.dataset.busy = '1'; o.src = camUrl(name); }
  }, 1500);
}
// Live-video via WebRTC: de browser maakt de verbinding, de server stuurt het signaal door naar Home Assistant.
function startWebrtc(name, f) {
  if (!window.RTCPeerConnection) return false;
  const rid = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pc = new RTCPeerConnection({ iceServers: [] });
  const r = { rid, name, pc, sid: null, queue: [], timeout: null };
  rtc = r;
  const vid = document.createElement('video');
  vid.autoplay = true; vid.muted = true; vid.playsInline = true; vid.className = 'cam';
  f.appendChild(vid);
  pc.ontrack = (e) => { vid.srcObject = e.streams[0] || new MediaStream([e.track]); clearTimeout(r.timeout); };
  pc.onicecandidate = (e) => {
    if (!e.candidate || rtc !== r) return;
    const c = e.candidate.toJSON();
    if (r.sid) send({ type: 'webrtc_candidate', cam: name, rid, session_id: r.sid, candidate: c });
    else r.queue.push(c);
  };
  pc.onconnectionstatechange = () => { if (rtc === r && pc.connectionState === 'failed') toSnapshot(); };
  r.timeout = setTimeout(() => { if (rtc === r) toSnapshot(); }, 10000);
  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.createOffer()
    .then((offer) => pc.setLocalDescription(offer))
    .then(() => send({ type: 'webrtc_offer', cam: name, rid, offer: pc.localDescription.sdp }))
    .catch(() => toSnapshot());
  return true;
}
function toSnapshot() {
  const r = rtc; if (!r) return;
  rtc = null;
  clearTimeout(r.timeout);
  send({ type: 'webrtc_stop', rid: r.rid });
  try { r.pc.close(); } catch (e) { /* al gesloten */ }
  if (document.getElementById('overlay').hidden) return;
  const f = document.getElementById('ov-frame');
  f.replaceChildren();
  startSnapshot(r.name, f);
}
function onRtcEvent(m) {
  const r = rtc; if (!r || m.rid !== r.rid) return;
  if (m.error) return toSnapshot();
  const ev = m.event || {};
  if (ev.type === 'session' && ev.session_id) {
    r.sid = ev.session_id;
    for (const c of r.queue) send({ type: 'webrtc_candidate', cam: r.name, rid: r.rid, session_id: r.sid, candidate: c });
    r.queue = [];
  } else if (ev.type === 'answer' && ev.answer) {
    r.pc.setRemoteDescription({ type: 'answer', sdp: ev.answer }).catch(() => toSnapshot());
  } else if (ev.type === 'candidate' && ev.candidate) {
    r.pc.addIceCandidate(ev.candidate).catch(() => {});
  }
}
// seconds: automatisch sluiten (bij aanbel 60 s); zonder seconds blijft het open tot "Sluiten".
function openOverlay(name, seconds) {
  stopLive();
  const f = document.getElementById('ov-frame');
  f.replaceChildren();
  const key = roles['camera_' + name];
  if (!key) {
    f.appendChild(el('div', null, 'Camerabeeld is nog niet beschikbaar.'));
  } else if (!startWebrtc(name, f)) {
    startSnapshot(name, f);
  }
  document.getElementById('overlay').hidden = false;
  if (seconds && key) liveStop = setTimeout(closeOverlay, seconds * 1000);
}
// ---------- Opnames bij een gebeurtenis (de server zoekt de clip; alleen gekoppelde camera's) ----------
let recPending = null;
function recShowMsg(f, text, off) { f.replaceChildren(); f.appendChild(el('div', off ? 'rec-msg rec-off' : 'rec-msg', text)); }
function openRecording(cam, t) {
  stopLive();
  const f = document.getElementById('ov-frame');
  document.getElementById('overlay').hidden = false;
  if (!roles['camera_' + cam]) { recShowMsg(f, 'Opname niet beschikbaar. Camera is niet gekoppeld.', true); return; }
  const token = {};
  recPending = { cam, t, token };
  recShowMsg(f, 'Opname wordt opgezocht…', false);
  send({ type: 'recording', cam, t });
  setTimeout(() => {
    if (recPending && recPending.token === token) { recPending = null; recShowMsg(f, 'Opname niet beschikbaar. Het zoeken naar de opname duurde te lang. Probeer het later nog eens.', true); }
  }, 75000);
}
function onRecording(m) {
  const p = recPending;
  if (!p || m.cam !== p.cam || m.t !== p.t) return;
  recPending = null;
  const f = document.getElementById('ov-frame');
  if (m.error || !m.id) { recShowMsg(f, 'Opname niet beschikbaar. ' + (m.error || 'Onbekende fout.'), true); return; }
  f.replaceChildren();
  f.appendChild(el('div', 'rec-cap', CAM_NAMES[p.cam] + ' · ' + camTimeSec(p.t)));
  const v = document.createElement('video');
  v.controls = true; v.autoplay = true; v.playsInline = true; v.className = 'rec-video';
  v.onerror = () => recShowMsg(f, 'Opname niet beschikbaar. Het afspelen is mislukt.', true);
  v.src = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1) + 'recording/' + m.id + '.mp4';
  f.appendChild(v);
}
document.getElementById('ov-close').addEventListener('click', closeOverlay);

// ---------- Batching ----------
function schedule() { if (dirty) return; dirty = true; requestAnimationFrame(render); }

// ---------- Verlichting (detailpagina, herwerkt 0.2.33) ----------
const FAV_KEY = 'pd.favorieten';
function getFavs() { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { return new Set(); } }
function saveFavs(set) { try { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); } catch (e) { /* opslaan niet beschikbaar */ } }
// Sfeermodi: alleen bestaande Hue-scènes en uitschakelen. Geen nieuwe automatiseringen.
const SFEER_MODI = [
  { name: 'Goedemorgen', icon: 'sun', scenes: ['scene.woonkamer_woonkamer_helder', 'scene.bureau_tom_bureau_tom_opkomen', 'scene.gang_beneden_gang_beneden_helder'] },
  { name: 'Filmavond', icon: 'sparkles', scenes: ['scene.woonkamer_woonkamer_ontspannen', 'scene.gang_beneden_gang_beneden_gedimd'], eerstUit: true },
  { name: 'Gezellig', icon: 'lightbulb', scenes: ['scene.woonkamer_woonkamer_blossom', 'scene.bureau_tom_bureau_tom_gouden_uren', 'scene.dressing_dressing_ontspannen'] },
  { name: 'Slaapwel', icon: 'moon', scenes: ['scene.gang_beneden_gang_beneden_gedimd'], eerstUit: true },
  { name: 'Iedereen weg', icon: 'house', scenes: [], eerstUit: true },
];
const LIGHT_FILTERS = [['alle', 'Alle ruimtes'], ['Beneden', 'Beneden'], ['Boven', 'Boven'], ['Buiten', 'Buiten'], ['Decoratie', 'Decoratie'], ['favorieten', 'Favorieten']];
const ROOM_ICON = { Woonkamer: 'house', Gang: 'navigation', 'Bureau Tom': 'plug', Dressing: 'sparkles', Oprit: 'map-pin', Kerstverlichting: 'tree-pine' };
const ROOM_ICON_CHOICES = ['house', 'navigation', 'plug', 'sparkles', 'map-pin', 'tree-pine', 'lightbulb', 'sun', 'moon'];
// Icoon per kamer: eigen keuze op dit scherm, anders de standaard hierboven.
function roomIconFor(room) { const o = settings().kamerIconen && settings().kamerIconen[room]; return o || ROOM_ICON[room] || 'lightbulb'; }
const COLOR_PRESETS = [[255, 255, 255], [255, 214, 170], [255, 150, 80], [120, 170, 255], [190, 120, 255], [120, 255, 170]];
let lightsFilter = 'alle';
let lightsDetail = null;   // kamernaam van de open detailweergave
// Alle lampen uit Home Assistant (ook verborgen); lightIds() laat de verborgen lampen weg.
function allLightIds() { return Object.keys(rooms).filter((id) => id.startsWith('light.') && st(id)); }
function lightIds() { const h = settings().verborgenLampen || []; return allLightIds().filter((id) => !h.includes(id)); }
function sceneIds() { return Object.keys(rooms).filter((id) => id.startsWith('scene.') && st(id)); }
function nameOf(id) { const ov = settings().namen && settings().namen[id]; if (ov) return ov; const r = rooms[id]; if (r && r.name) return r.name; const s = st(id); const fn = s && s.attrs && s.attrs.friendly_name; const base = fn ? String(fn) : id.split('.')[1].replace(/_/g, ' ');
  // Generieke namen (Lamp 2, Spot 5) krijgen de kamer erbij, zodat ze uniek en herkenbaar zijn.
  if (/^(lamp|spot|light|licht)\s*\d+$/i.test(base)) { const rm = roomInfo(id).room; return rm && rm !== 'Overige' ? rm + ' · ' + base : base; }
  return base; }
function roomInfo(id) {
  const k = settings().kamers && settings().kamers[id];
  if (k && k.room) return { room: k.room, floor: k.floor || 'Overige', name: (rooms[id] || {}).name };
  return rooms[id] || { room: 'Overige', floor: 'Overige' };
}
function sendLights(service, ids, data) {
  for (let i = 0; i < ids.length; i += 25) {
    const msg = { type: 'call_service', service, entity_ids: ids.slice(i, i + 25) };
    if (data) msg.data = data;
    send(msg);
  }
}
function setLight(id, data) { send({ type: 'call_service', entity_id: id, service: 'light.turn_on', data }); }
function toggleLight(id) { send({ type: 'call_service', entity_id: id, service: 'light.toggle' }); }
function runSfeer(mode) {
  if (mode.eerstUit) sendLights('light.turn_off', lightIds());
  for (const sc of sfeerScenes(mode)) send({ type: 'call_service', entity_id: sc, service: 'scene.turn_on' });
}
function roomsList() {
  const map = new Map();
  const ord = settings().ruimteVolgorde || [];
  for (const id of lightIds()) {
    const r = roomInfo(id);
    if (!map.has(r.room)) map.set(r.room, { room: r.room, floor: r.floor, ids: [], scenes: [] });
    map.get(r.room).ids.push(id);
  }
  for (const sc of sceneIds()) { const r = roomInfo(sc); if (map.has(r.room)) map.get(r.room).scenes.push(sc); }
  const out = [...map.values()];
  out.sort((a, b) => { const ia = ord.indexOf(a.room), ib = ord.indexOf(b.room); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
  return out;
}
function dimmable(a) { const m = Array.isArray(a.supported_color_modes) ? a.supported_color_modes : []; return m.length ? m.some((x) => x !== 'onoff') : a.brightness != null; }
// Schuifregelaar: tijdens het slepen alleen het getal bijwerken; het commando gaat pas bij loslaten (één bericht).
function lightSlider(label, min, max, value, onRelease, unit, cls) {
  const wrap = el('label', cls || 'lp-slider');
  if (label) wrap.appendChild(el('span', 'lp-scap', label));
  const inp = document.createElement('input');
  inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = unit === 'K' ? '50' : '1'; inp.value = String(value);
  const fmt = (v) => (unit === 'K' ? v + ' K' : v + '%');
  const out = el('span', 'lp-sval', fmt(value));
  const fill = () => inp.style.setProperty('--p', ((inp.value - inp.min) / (inp.max - inp.min) * 100) + '%');
  fill();
  inp.addEventListener('pointerdown', () => { lightsDragging = true; });
  inp.addEventListener('input', () => { out.textContent = fmt(inp.value); fill(); });
  inp.addEventListener('change', () => { onRelease(Number(inp.value)); setTimeout(() => { lightsDragging = false; }, 400); });
  wrap.appendChild(inp); wrap.appendChild(out);
  return wrap;
}
function favButton(id) {
  const on = getFavs().has(id);
  const b = el('button', 'lp-star' + (on ? ' on' : ''));
  b.type = 'button'; b.setAttribute('aria-label', 'Favoriet');
  b.appendChild(icon(on ? 'sparkles' : 'plus'));
  b.addEventListener('click', () => { const f = getFavs(); if (f.has(id)) f.delete(id); else f.add(id); saveFavs(f); renderLights(); });
  return b;
}
// Uitgebreide bediening van één lamp; alleen de regelaars die de lamp ondersteunt.
function lightCard(id) {
  const s = st(id); const a = s.attrs || {}; const isOn = s.state === 'on';
  const modes = Array.isArray(a.supported_color_modes) ? a.supported_color_modes : [];
  const card = el('div', 'lp-lcard' + (isOn ? ' on' : ''));
  const top = el('div', 'lp-lctop');
  top.appendChild(favButton(id));
  top.appendChild(el('div', 'lp-lname', nameOf(id)));
  const sw = el('button', 'lp-switch' + (isOn ? ' on' : ''), isOn ? 'Aan' : 'Uit'); sw.type = 'button';
  sw.addEventListener('click', () => toggleLight(id));
  top.appendChild(sw);
  card.appendChild(top);
  if (dimmable(a)) {
    const pct = isOn ? (a.brightness != null ? Math.round(a.brightness / 2.55) : 100) : 1;
    card.appendChild(lightSlider('Helderheid', 1, 100, Math.max(1, pct), (v) => setLight(id, { brightness_pct: v }), '%'));
  }
  if (modes.includes('color_temp') && a.min_color_temp_kelvin && a.max_color_temp_kelvin) {
    const k = a.color_temp_kelvin || a.min_color_temp_kelvin;
    card.appendChild(lightSlider('Kleur', a.min_color_temp_kelvin, a.max_color_temp_kelvin, k, (v) => setLight(id, { color_temp_kelvin: v }), 'K'));
  }
  if (modes.some((m) => ['rgb', 'rgbw', 'rgbww', 'hs', 'xy'].includes(m))) {
    const pr = el('div', 'lp-colors');
    for (const c of COLOR_PRESETS) {
      const b = el('button', 'lp-color'); b.type = 'button';
      b.style.background = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      b.setAttribute('aria-label', 'Kleur');
      b.addEventListener('click', () => setLight(id, { rgb_color: c }));
      pr.appendChild(b);
    }
    card.appendChild(pr);
  }
  return card;
}
// Kamerkaart: icoon, naam, aantal aan, centrale aan/uit en helderheid.
function roomTile(rm) {
  const on = rm.ids.filter((id) => st(id).state === 'on').length;
  const active = on > 0;
  const tile = el('div', 'lp-tile' + (active ? ' active' : ''));
  tile.addEventListener('click', (e) => { if (e.target.closest('button,input,label')) return; lightsDetail = rm.room; renderLights(); });
  const top = el('div', 'lp-ttop');
  const ic = el('div', 'lp-ticon' + (active ? ' on' : '')); ic.appendChild(icon(roomIconFor(rm.room))); top.appendChild(ic);
  const txt = el('div', 'lp-ttxt');
  txt.appendChild(el('div', 'lp-tname', rm.room));
  txt.appendChild(el('div', 'lp-tcount', on + ' van ' + rm.ids.length + ' aan'));
  top.appendChild(txt);
  const pw = el('button', 'lp-power' + (active ? ' on' : '')); pw.type = 'button';
  pw.setAttribute('aria-label', active ? 'Uitschakelen' : 'Inschakelen');
  pw.appendChild(icon('power'));
  pw.addEventListener('click', () => sendLights(active ? 'light.turn_off' : 'light.turn_on', rm.ids));
  top.appendChild(pw);
  const go = el('span', 'lp-go'); go.appendChild(el('span', 'lp-golab', 'Lampen')); go.appendChild(icon('arrow-right')); top.appendChild(go);
  tile.appendChild(top);
  const dimIds = rm.ids.filter((id) => dimmable(st(id).attrs || {}));
  if (dimIds.length && !active) { const s0 = lightSlider('', 1, 100, 1, () => {}, '%', 'lp-tbri off'); s0.querySelector('input').disabled = true; s0.querySelector('.lp-sval').textContent = ''; tile.appendChild(s0); }
  if (dimIds.length && active) {
    const vals = rm.ids.filter((id) => st(id).state === 'on').map((id) => st(id).attrs && st(id).attrs.brightness != null ? Math.round(st(id).attrs.brightness / 2.55) : 100);
    const bri = vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : 50;
    tile.appendChild(lightSlider('', 1, 100, Math.max(1, bri), (v) => sendLights('light.turn_on', dimIds, { brightness_pct: v }), '%', 'lp-tbri'));
  }
  return tile;
}
function roomDetail(room) {
  const rm = roomsList().find((r) => r.room === room);
  if (!rm) return null;
  const dlg = el('div', 'lp-dlg');
  dlg.addEventListener('click', (e) => { if (e.target === dlg) { lightsDetail = null; renderLights(); } });
  const panel = el('div', 'lp-dlg-panel');
  const top = el('div', 'lp-dlg-top');
  const on = rm.ids.filter((id) => st(id).state === 'on').length;
  const ttl = el('div', 'lp-dlg-title'); ttl.appendChild(el('h3', null, rm.room)); ttl.appendChild(el('div', 'lp-sub', on + ' van ' + rm.ids.length + ' aan'));
  top.appendChild(ttl);
  const close = el('button', 'lp-close'); close.type = 'button'; close.setAttribute('aria-label', 'Sluiten'); close.appendChild(icon('x'));
  close.addEventListener('click', () => { lightsDetail = null; renderLights(); });
  top.appendChild(close);
  panel.appendChild(top);
  if (rm.scenes.length) {
    const sr = el('div', 'lp-sc-row');
    for (const sc of rm.scenes) {
      const b = el('button', 'lp-sc', nameOf(sc)); b.type = 'button';
      b.addEventListener('click', () => send({ type: 'call_service', entity_id: sc, service: 'scene.turn_on' }));
      sr.appendChild(b);
    }
    panel.appendChild(sr);
  }
  const list = el('div', 'lp-dlg-lights');
  for (const id of rm.ids) list.appendChild(lightCard(id));
  panel.appendChild(list);
  dlg.appendChild(panel);
  return dlg;
}
function favGrid(all) {
  const favs = getFavs();
  const ids = all.filter((id) => favs.has(id));
  const grid = el('div', 'lp-grid');
  if (!ids.length) { grid.appendChild(el('div', 'lp-empty', 'Nog geen favorieten. Tik op ☆ bij een lamp om die toe te voegen.')); return grid; }
  for (const id of ids) {
    const on = st(id).state === 'on';
    const t = el('div', 'lp-tile' + (on ? ' active' : ''));
    const top = el('div', 'lp-ttop');
    const ic = el('div', 'lp-ticon' + (on ? ' on' : '')); ic.appendChild(icon('lightbulb')); top.appendChild(ic);
    const txt = el('div', 'lp-ttxt'); txt.appendChild(el('div', 'lp-tname', nameOf(id))); txt.appendChild(el('div', 'lp-tcount', on ? 'Aan' : 'Uit')); top.appendChild(txt);
    const pw = el('button', 'lp-power' + (on ? ' on' : '')); pw.type = 'button'; pw.appendChild(icon('power'));
    pw.addEventListener('click', () => toggleLight(id));
    top.appendChild(pw);
    t.appendChild(top);
    grid.appendChild(t);
  }
  return grid;
}
function renderLights() {
  const box = document.getElementById('lightspage');
  if (!box || lightsDragging) return;
  document.querySelectorAll('.lp-dlg').forEach((n) => n.remove());
  box.replaceChildren();
  const all = lightIds();
  const onAll = all.filter((id) => st(id).state === 'on');
  const head = el('div', 'lp-head');
  const t = el('div', 'lp-title');
  t.appendChild(el('h2', null, 'Verlichting'));
  t.appendChild(el('div', 'lp-sub', onAll.length + ' van ' + all.length + ' lampen aan'));
  head.appendChild(t);
  const off = el('button', 'lp-off'); off.type = 'button'; off.appendChild(icon('power')); off.appendChild(document.createTextNode(' Alles uit'));
  off.addEventListener('click', () => askConfirm('Alle verlichting uitschakelen?', 'Alle ' + all.length + ' lampen in de woning gaan uit.', () => sendLights('light.turn_off', all)));
  head.appendChild(off);
  box.appendChild(head);
  const modi = el('div', 'lp-modi-bar');
  for (const m of SFEER_MODI) {
    const b = el('button', 'lp-mode'); b.type = 'button';
    const mi = el('div', 'lp-mode-ico'); mi.appendChild(icon(m.icon)); b.appendChild(mi);
    b.appendChild(el('span', 'lp-mode-name', m.name));
    b.addEventListener('click', () => runSfeer(m));
    modi.appendChild(b);
  }
  box.appendChild(modi);
  const fr = el('div', 'lp-filters');
  for (const [key, label] of LIGHT_FILTERS) {
    const b = el('button', 'lp-filter' + (lightsFilter === key ? ' on' : ''), label); b.type = 'button';
    b.addEventListener('click', () => { lightsFilter = key; renderLights(); });
    fr.appendChild(b);
  }
  box.appendChild(fr);
  if (lightsFilter === 'favorieten') { box.appendChild(favGrid(all)); }
  else {
    const grid = el('div', 'lp-grid');
    for (const rm of roomsList()) {
      if (lightsFilter !== 'alle' && rm.floor !== lightsFilter) continue;
      grid.appendChild(roomTile(rm));
    }
    if (!grid.children.length) grid.appendChild(el('div', 'lp-empty', 'Geen lampen in deze selectie.'));
    box.appendChild(grid);
  }
  if (lightsDetail) {
    const d = roomDetail(lightsDetail);
    if (d) document.querySelector('.main').appendChild(d);
    else lightsDetail = null;
  }
}

// ---------- Klimaat (detailpagina, fase 2) ----------
const CLIMATE_UNITS = [
  { id: 'boven', name: 'Boven', climate: 'climate.gang_daikin_boven', streamer: 'switch.gang_daikin_boven_streamer',
    binnen: 'sensor.gang_daikin_boven_binnentemperatuur', buiten: 'sensor.gang_daikin_boven_buitentemperatuur',
    lucht: 'sensor.gang_daikin_boven_luchtvochtigheid', energie: 'sensor.gang_daikin_boven_energieverbruik_vandaag',
    vermogen: 'sensor.gang_daikin_boven_geschat_vermogen_compressor' },
  { id: 'beneden', name: 'Beneden', climate: 'climate.keuken_daikin_beneden', streamer: 'switch.keuken_daikin_beneden_streamer',
    binnen: 'sensor.keuken_daikin_beneden_binnentemperatuur', buiten: 'sensor.keuken_daikin_beneden_buitentemperatuur',
    lucht: 'sensor.keuken_daikin_beneden_luchtvochtigheid', energie: 'sensor.keuken_daikin_beneden_energieverbruik_vandaag',
    vermogen: 'sensor.keuken_daikin_beneden_geschat_vermogen_compressor' },
];
const HVAC_NL = { off: 'Uit', heat: 'Verwarmen', cool: 'Koelen', auto: 'Auto', heat_cool: 'Auto', fan_only: 'Ventileren', dry: 'Ontvochtigen' };
const ACTION_NL = { heating: 'Verwarmt', cooling: 'Koelt', idle: 'Standby', fan: 'Ventileert', drying: 'Ontvochtigt', off: 'Uit' };
const FAN_NL = { auto: 'Auto', silence: 'Stil', quiet: 'Stil', powerful: 'Krachtig', level_1: '1', level_2: '2', level_3: '3', level_4: '4', level_5: '5' };
const SWING_NL = { off: 'Vast', vertical: 'Verticaal', horizontal: 'Horizontaal', both: 'Beide', swing: 'Zwaai' };
const HIST = {};   // 'entity|uren' -> [[t,v],...] of { error }
let climateRange = 24;
let climateRequested = '';
function capFirst(t) { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); }
function numState(id) { const s = st(id); return s && !unavailable(s) && num(s.state) !== null ? num(s.state) : null; }
function requestClimateHistory() {
  const key = climateRange;
  if (climateRequested === key) return;
  climateRequested = key;
  for (const u of CLIMATE_UNITS) for (const ent of [u.binnen, u.buiten]) {
    send({ type: 'history', entity: ent, hours: climateRange });
  }
}
function onHistory(m) {
  HIST[m.entity + '|' + m.hours] = m.error ? { error: m.error } : (m.points || []);
  if (currentPage === 'climate') renderClimate();
  if (currentPage === 'energy') renderEnergyPage();
  if (currentPage === 'vehicles') renderVehicles();
  if (currentPage === 'music') renderMusic();
  if (currentPage === 'music') renderMusic();
  if (currentPage === 'garden') renderGarden();
  if (currentPage === 'cams') renderCams();
  if (currentPage === 'calendar') renderCalendar();
}
// Langetermijnstatistieken per meter, per periode-granulariteit (uur/dag/maand).
const STATS = {};
function statPeriod() { return energyRange <= 48 ? 'hour' : energyRange <= 720 ? 'day' : 'month'; }
function onStats(m) {
  STATS[m.entity + '|' + m.period] = m.error ? null : (m.points || []);
  if (currentPage === 'garden' && m.entity === E.mowerTotal) renderGarden();
  if (currentPage === 'energy') renderEnergyPage();
}
function nextStart(t, period) {
  const d = new Date(t);
  if (period === 'hour') return t + 3600e3;
  if (period === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
}
// Verbruik van één meter in een tijdvak: statistieken van de recorder; het nog niet berekende deel uit de historiek.
function bucketUse(ent, b) {
  const period = statPeriod();
  const sp = STATS[ent + '|' + period];
  const pts = HIST[ent + '|' + (METER_H[energyRange] || energyRange)];
  if (Array.isArray(sp) && sp.length) {
    let v = 0;
    for (const q of sp) if (q[0] >= b.t && q[0] < b.t1) v += q[1];
    const lastEnd = nextStart(sp[sp.length - 1][0], period);
    if (b.t1 > lastEnd) { const inc = meterInc(pts, Math.max(b.t, lastEnd), b.t1); if (inc !== null) v += inc; }
    return v;
  }
  return meterInc(pts, b.t, b.t1);
}
function histSeries(ent) { return HIST[ent + '|' + climateRange]; }
// SVG-lijndiagram zonder externe bibliotheek.
// Ronde Y-waarden: 2–4 streepjes op stappen van 0,5 / 1 / 2 / 5 / 10 graden.
function niceTicks(lo, hi) {
  const span = Math.max(hi - lo, 0.5);
  const step = [0.5, 1, 2, 5, 10].find((st) => span / st <= 4) || 10;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const out = []; for (let v = a; v <= b + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
function fmtDeg(v, unit) { return v.toFixed(Number.isInteger(v) ? 0 : 1).replace('.', ',') + (unit || '°'); }
function lineChart(series, hours, opts) {
  const o = opts || {};
  const NS = 'http://www.w3.org/2000/svg';
  const W = 760, H = o.h || 240, pl = 58, pr = o.endLabel ? 128 : 18, pt = 16, pb = 46;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'cl-svg');
  const mk = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]); if (text !== undefined) n.textContent = text; return n; };
  const all = series.flatMap((x) => x.pts || []);
  const now = Date.now();
  const t1 = o.t1 || (hours ? now : (all.length ? Math.max(...all.map((q) => q[0])) : now));
  const t0 = o.t0 || (hours ? now - hours * 3600e3 : (all.length ? Math.min(...all.map((q) => q[0])) : now - 86400e3));
  const inWin = all.filter((q) => q[0] >= t0 && q[0] <= t1);
  if (!inWin.length) { svg.appendChild(mk('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'cl-msg' }, 'Nog geen historiek in deze periode')); return svg; }
  let lo = Math.min(...inWin.map((q) => q[1])), hi = Math.max(...inWin.map((q) => q[1]));
  if (o.target !== null && o.target !== undefined && !Number.isNaN(o.target)) { lo = Math.min(lo, o.target); hi = Math.max(hi, o.target); }
  if (o.range) { lo = Math.min(lo, o.range.lo); hi = Math.max(hi, o.range.hi); }
  const ticks = (Array.isArray(o.ticks) && o.ticks.length) ? o.ticks : niceTicks(lo, hi);
  const v0 = ticks[0], v1 = ticks[ticks.length - 1];
  const x = (t) => pl + (t - t0) / Math.max(1, t1 - t0) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - v0) / Math.max(0.0001, v1 - v0)) * (H - pt - pb);
  for (const v of ticks) {
    svg.appendChild(mk('line', { x1: pl, x2: W - pr, y1: y(v), y2: y(v), class: 'cl-grid' }));
    svg.appendChild(mk('text', { x: pl - 10, y: y(v) + 5, 'text-anchor': 'end', class: 'cl-ax' }, fmtDeg(v, o.unit)));
  }
  // Gewenste temperatuur (nu) als subtiele stippellijn.
  if (o.target !== null && o.target !== undefined && !Number.isNaN(o.target)) {
    svg.appendChild(mk('line', { x1: pl, x2: W - pr, y1: y(o.target), y2: y(o.target), class: 'cl-target-line' }));

  }
  // Metingen: alleen echte waarden. Een waarde geldt tot de volgende meting (de sensor logt alleen veranderingen); pas na 24 uur zonder meting een onderbreking.
  const gap = o.gap || (o.step ? 24 * 3600e3 : (hours && hours > 24 ? 12 * 3600e3 : 3 * 3600e3));
  const ends = [];
  for (const sr of series) {
    const pts = (sr.pts || []).filter((q) => q[0] >= t0 && q[0] <= t1).sort((a, b) => a[0] - b[0]);
    if (!pts.length) continue;
    let d = '';
    pts.forEach((q, i) => {
      const prev = pts[i - 1];
      const brk = i === 0 || q[0] - prev[0] > gap;
      if (brk) d += 'M' + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1) + ' ';
      else if (o.step) d += 'L' + x(q[0]).toFixed(1) + ' ' + y(prev[1]).toFixed(1) + ' L' + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1) + ' ';
      else d += 'L' + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1) + ' ';
    });
    const last = pts[pts.length - 1];
    if (o.step && t1 - last[0] <= gap) d += 'L' + x(t1).toFixed(1) + ' ' + y(last[1]).toFixed(1) + ' ';
    if (pts.length > 1 || o.step) svg.appendChild(mk('path', { d: d.trim(), class: 'cl-line ' + sr.cls }));
    if (o.endLabel && t1 - last[0] <= gap) ends.push({ v: last[1], t: last[0], cls: sr.cls, name: sr.name || '', dy: series.indexOf(sr) > 0 ? -22 : 0 });
  }
  const tm = (t) => new Date(t).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
  // Eindlabels nooit over elkaar: minimaal 44 px tussen de labels, en binnen de grafiek.
  const minGap = 44;
  ends.sort((a, b) => y(a.v) - y(b.v));
  let prevY = -1e9;
  for (const e of ends) { e.ly = Math.max(y(e.v) + 6, prevY + minGap); prevY = e.ly; }
  const maxY = H - pb - 24;
  for (let i = ends.length - 1; i >= 0; i--) { const cap = i === ends.length - 1 ? maxY : ends[i + 1].ly - minGap; if (ends[i].ly > cap) ends[i].ly = cap; }
  for (const e of ends) {
    svg.appendChild(mk('text', { x: W - pr + 10, y: e.ly, class: 'cl-endv ' + e.cls }, fmtNum(e.v, 2) + (o.unit || '')));
    svg.appendChild(mk('text', { x: W - pr + 10, y: e.ly + 20, class: 'cl-endt' }, 'gemeten ' + tm(e.t)));
  }
  // Tijdaanduidingen: datum boven, tijd onder; vijf standen; geen overlap.
  const fmtD = (t) => new Date(t).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
  for (let i = 0; i <= 4; i++) {
    const t = t0 + (t1 - t0) * i / 4;
    const xx = i === 0 ? pl : i === 4 ? W - pr : x(t);
    const anchor = i === 0 ? 'start' : i === 4 ? 'end' : 'middle';
    const tx = mk('text', { x: xx, y: H - 24, 'text-anchor': anchor, class: 'cl-ax' });
    tx.appendChild(mk('tspan', { x: xx, dy: 0 }, fmtD(t)));
    tx.appendChild(mk('tspan', { x: xx, dy: 16, class: 'cl-axt' }, tm(t)));
    svg.appendChild(tx);
  }
  // Aanraken/aanwijzen: tijdstip en de laatst gemeten waarden.
  const cur = mk('g', { class: 'cl-cursor', style: 'display:none' });
  const cl = mk('line', { y1: pt, y2: H - pb, class: 'cl-cursor-line' }); cur.appendChild(cl);
  const info = mk('g', { class: 'cl-tip' }); const bg = mk('rect', { rx: 8, ry: 8, class: 'cl-tip-bg' }); info.appendChild(bg);
  const t1s = mk('text', { class: 'cl-tip-t' }); info.appendChild(t1s);
  const t2s = mk('text', { class: 'cl-tip-v' }); info.appendChild(t2s);
  cur.appendChild(info); svg.appendChild(cur);
  const valueAt = (pts, tt) => { let best = null; for (const q of pts) if (q[0] <= tt) best = q; return best; };
  svg.addEventListener('pointermove', (ev) => {
    const r = svg.getBoundingClientRect(); const px = (ev.clientX - r.left) / r.width * W;
    const tt = t0 + (Math.min(Math.max(px, pl), W - pr) - pl) / Math.max(1, W - pl - pr) * (t1 - t0);
    const xx = x(tt); cl.setAttribute('x1', xx); cl.setAttribute('x2', xx);
    const parts = []; let when = null;
    for (const sr of series) { const v = valueAt(sr.pts || [], tt); if (v && tt - v[0] <= gap) { parts.push((sr.name || '') + ' ' + fmtNum(v[1], 2) + (o.unit || '') + ' (gemeten ' + tm(v[0]) + ')'); } }
    t1s.textContent = fmtD(tt) + ' · ' + tm(tt);
    t2s.textContent = parts.length ? parts.join('  ·  ') : 'geen meting';
    const bw = Math.max(170, Math.max(t1s.textContent.length, t2s.textContent.length) * 8.2 + 20);
    const bx = xx > W / 2 ? xx - bw - 12 : xx + 12;
    bg.setAttribute('x', bx); bg.setAttribute('y', pt); bg.setAttribute('width', bw); bg.setAttribute('height', 52);
    t1s.setAttribute('x', bx + 10); t1s.setAttribute('y', pt + 19);
    t2s.setAttribute('x', bx + 10); t2s.setAttribute('y', pt + 40);
    cur.style.display = '';
  });
  svg.addEventListener('pointerleave', () => { cur.style.display = 'none'; });
  return svg;
}
function segmented(items, current, onPick, label) {
  const row = el('div', 'cl-seg');
  for (const [val, txt] of items) {
    const b = el('button', 'cl-segb' + (val === current ? ' on' : ''), txt); b.type = 'button';
    b.setAttribute('aria-label', label + ' ' + txt);
    b.addEventListener('click', () => onPick(val));
    row.appendChild(b);
  }
  return row;
}
// Herkenbare modi: icoon + Nederlands label (UX-ronde 2, stap 2).
const MODE_ICON = { heat: 'flame', cool: 'snowflake', auto: 'refresh-cw', heat_cool: 'refresh-cw', fan_only: 'fan', dry: 'droplets' };
function modeSeg(items, current, onPick) {
  const row = el('div', 'cl-modes');
  for (const [val, txt] of items) {
    const b = el('button', 'cl-modeb' + (val === current ? ' on' : ''));
    b.type = 'button'; b.setAttribute('aria-label', 'Modus ' + txt);
    b.appendChild(icon(MODE_ICON[val] || 'thermometer'));
    b.appendChild(el('span', null, txt));
    b.addEventListener('click', () => onPick(val));
    row.appendChild(b);
  }
  return row;
}
// Gedeeld bereik voor alle verdiepingen: dezelfde Y-as voor Beneden en Boven.
function climateSharedRange() {
  const vals = [];
  const t0 = Date.now() - climateRange * 3600e3;
  for (const u of CLIMATE_UNITS) {
    for (const ent of [u.binnen, u.buiten]) for (const q of (Array.isArray(histSeries(ent)) ? histSeries(ent) : [])) if (q[0] >= t0) vals.push(q[1]);
    const cs = st(u.climate); const tg = cs && cs.attrs ? num(cs.attrs.temperature) : null; if (tg !== null) vals.push(tg);
    const cu = cs && cs.attrs ? num(cs.attrs.current_temperature) : null; if (cu !== null) vals.push(cu);
  }
  if (!vals.length) return null;
  return { lo: Math.min(...vals), hi: Math.max(...vals) };
}
// Aan zetten: verwarmen of koelen, niet ventileren (fan_only heeft geen compressor en geen temperatuur).
function pickOnMode(modes) {
  const m = Array.isArray(modes) ? modes : [];
  return ['heat', 'auto', 'heat_cool', 'cool'].find((x) => m.includes(x)) || 'auto';
}
function climateUnitCard(u) {
  const s = st(u.climate);
  const a = (s && s.attrs) || {};
  const offline = !s || unavailable(s);
  const on = !offline && s.state !== 'off';
  const card = el('section', 'card cl-unit');
  const left = el('div', 'cl-left');
  // Kop: naam, één bedrijfsstatus en de aan-uitschakelaar (bediening, geen label).
  const head = el('div', 'cl-head');
  head.appendChild(el('div', 'cl-name', u.name));
  if (!offline && on) head.appendChild(el('span', 'cl-chip' + (a.hvac_action === 'heating' ? ' warm' : a.hvac_action === 'cooling' ? ' cool' : ''), ACTION_NL[a.hvac_action] || 'Aan'));
  if (!offline) {
    const sw = el('button', 'cl-switch' + (on ? ' on' : '')); sw.type = 'button';
    sw.setAttribute('aria-label', on ? u.name + ' uitschakelen' : u.name + ' inschakelen');
    sw.appendChild(el('span', 'cl-sw-track')); sw.appendChild(el('span', 'cl-sw-txt', on ? 'Aan' : 'Uit'));
    sw.addEventListener('click', () => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_hvac_mode', data: { hvac_mode: on ? 'off' : pickOnMode(a.hvac_modes) } }));
    head.appendChild(sw);
  }
  left.appendChild(head);
  if (offline) { left.appendChild(el('div', 'cl-msg2', 'Geen verbinding met dit toestel.')); card.appendChild(left); return card; }
  const cur = num(a.current_temperature), tgt = num(a.temperature);
  // Ronde weergave: actuele temperatuur centraal; ring toont de schaal 10–30 °C.
  const dial = el('div', 'cl-dial');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 240 240'); svg.setAttribute('class', 'cl-ring');
  const trk = document.createElementNS(NS, 'circle'); trk.setAttribute('cx', 120); trk.setAttribute('cy', 120); trk.setAttribute('r', 104); trk.setAttribute('class', 'cl-ring-trk'); svg.appendChild(trk);
  const frac = tgt !== null ? Math.max(0, Math.min(1, (tgt - 10) / 20)) : 0; // lijn en bolletje = gewenste temperatuur
  const arc = document.createElementNS(NS, 'circle'); arc.setAttribute('cx', 120); arc.setAttribute('cy', 120); arc.setAttribute('r', 104);
  arc.setAttribute('class', 'cl-ring-arc ' + (!on ? 'off' : a.hvac_action === 'heating' ? 'warm' : a.hvac_action === 'cooling' ? 'cool' : ''));
  arc.setAttribute('stroke-dasharray', (2 * Math.PI * 104).toFixed(1)); arc.setAttribute('stroke-dashoffset', (2 * Math.PI * 104 * (1 - frac)).toFixed(1));
  arc.setAttribute('transform', 'rotate(-90 120 120)'); svg.appendChild(arc);
  dial.appendChild(svg);
  // Uitstaande airco: grijs bolletje op de gewenste temperatuur (niet draaibaar, alleen zichtbaar).
  if (!(on && tgt !== null) && tgt !== null) {
    const kn = document.createElementNS(NS, 'circle'); kn.setAttribute('class', 'cl-knob off'); kn.setAttribute('r', 14);
    const th = (-90 + ((tgt - 10) / 20) * 360) * Math.PI / 180;
    kn.setAttribute('cx', (120 + 104 * Math.cos(th)).toFixed(1)); kn.setAttribute('cy', (120 + 104 * Math.sin(th)).toFixed(1));
    svg.appendChild(kn);
  }
  // Wieltje: slepen over de ring stelt de gewenste temperatuur in; pas bij loslaten wordt het verstuurd.
  if (on && tgt !== null) {
    const step = Number(a.target_temp_step) || 0.5;
    const lo = Math.max(10, Number(a.min_temp) || 10), hi = Math.min(30, Number(a.max_temp) || 30);
    const valueAt = (ev) => {
      const r = svg.getBoundingClientRect();
      let ang = Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180 / Math.PI + 90;
      if (ang < 0) ang += 360;
      let v = 10 + (ang / 360) * 20;
      v = Math.round(v / step) * step;
      return Math.min(hi, Math.max(lo, v));
    };
    // Zichtbaar bolletje op de gewenste temperatuur: laat zien dat je aan het wieltje kunt draaien.
    const knob = document.createElementNS(NS, 'circle'); knob.setAttribute('class', 'cl-knob'); knob.setAttribute('r', 14);
    const place = (v) => { const th = (-90 + ((v - 10) / 20) * 360) * Math.PI / 180; knob.setAttribute('cx', (120 + 104 * Math.cos(th)).toFixed(1)); knob.setAttribute('cy', (120 + 104 * Math.sin(th)).toFixed(1)); };
    place(tgt); svg.appendChild(knob);
    let drag = null;
    svg.style.touchAction = 'none'; svg.style.cursor = 'pointer';
    svg.addEventListener('pointerdown', (ev) => { drag = { v: tgt }; svg.setPointerCapture(ev.pointerId); });
    svg.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const v = valueAt(ev);
      if (v !== drag.v) { drag.v = v; place(v); const tvEl = card.querySelector('.cl-tval'); if (tvEl) tvEl.textContent = v.toFixed(1).replace('.', ',') + '°'; }
    });
    const endDrag = () => {
      if (!drag) return;
      const v = drag.v; const changed = v !== tgt; drag = null;
      if (changed) send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_temperature', data: { temperature: v } });
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', () => { drag = null; });
  }
  const center = el('div', 'cl-center');
  const curRow = el('div', 'cl-cur'); curRow.appendChild(document.createTextNode(cur !== null ? cur.toFixed(1).replace('.', ',') : '–'));
  if (cur !== null) curRow.appendChild(el('span', 'cl-cur-u', ' °C'));
  center.appendChild(curRow);

  dial.appendChild(center);
  left.appendChild(dial);
  // Doel met − en + direct ernaast.
  const tr = el('div', 'cl-target');
  const minus = el('button', 'cl-step', '−'); minus.type = 'button'; minus.setAttribute('aria-label', u.name + ' lager');
  minus.disabled = !on || tgt === null;
  minus.addEventListener('click', () => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_temperature', data: { temperature: Math.max(5, tgt - 0.5) } }));
  const tv = el('div', 'cl-tv'); tv.appendChild(el('span', 'cl-tlab', 'Gewenste temperatuur')); tv.appendChild(el('span', 'cl-tval', tgt !== null ? tgt.toFixed(1).replace('.', ',') + '°' : '–'));
  const plus = el('button', 'cl-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', u.name + ' hoger');
  plus.disabled = !on || tgt === null;
  plus.addEventListener('click', () => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_temperature', data: { temperature: Math.min(30, tgt + 0.5) } }));
  tr.appendChild(minus); tr.appendChild(tv); tr.appendChild(plus);
  left.appendChild(tr);
  // Vijf modi op één rij, gelijke knopmaten, met icoon.
  const MODE5 = [['heat', 'Verwarmen', 'flame'], ['cool', 'Koelen', 'snowflake'], ['auto', 'Auto', 'refresh-cw']];
  const modesAvail = Array.isArray(a.hvac_modes) ? a.hvac_modes : [];
  const row5 = el('div', 'cl-modes5');
  for (const [val, lab, ico] of MODE5) {
    const active = on && s.state === val || (on && val === 'auto' && s.state === 'heat_cool');
    const ok = modesAvail.includes(val) || (val === 'auto' && modesAvail.includes('heat_cool'));
    const b = el('button', 'cl-m5' + (active ? ' on' : '')); b.type = 'button'; b.disabled = !ok; b.setAttribute('aria-label', 'Modus ' + lab);
    b.appendChild(icon(ico)); b.appendChild(el('span', null, lab));
    b.addEventListener('click', () => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_hvac_mode', data: { hvac_mode: val === 'auto' && modesAvail.includes('heat_cool') && !modesAvail.includes('auto') ? 'heat_cool' : val } }));
    row5.appendChild(b);
  }
  left.appendChild(row5);
  // Kracht per toestel (ventilatorstand), zichtbaar onder de modi.
  const fansK = Array.isArray(a.fan_modes) ? a.fan_modes : [];
  if (fansK.length) left.appendChild(segmented(fansK.map((f) => [f, FAN_NL[f] || FAN_NL[String(f).toLowerCase()] || capFirst(String(f))]), a.fan_mode, (f) => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_fan_mode', data: { fan_mode: f } }), 'Kracht'));
  // Geavanceerd: ventilator, luchtstroom en streamer, standaard ingeklapt.
  const adv = el('details', 'cl-adv'); adv.appendChild(el('summary', 'cl-advs', 'Geavanceerde instellingen'));
  left.appendChild(adv);
  const fans = Array.isArray(a.fan_modes) ? a.fan_modes : [];
  const swings = Array.isArray(a.swing_modes) ? a.swing_modes : [];
  if (swings.length) adv.appendChild(segmented(swings.map((f) => [f, SWING_NL[f] || capFirst(f)]), a.swing_mode, (f) => send({ type: 'call_service', entity_id: u.climate, service: 'climate.set_swing_mode', data: { swing_mode: f } }), 'Luchtstroom'));
  const str = st(u.streamer);
  if (str && !unavailable(str)) {
    const sw = el('button', 'cl-toggle' + (str.state === 'on' ? ' on' : ''), 'Streamer ' + (str.state === 'on' ? 'aan' : 'uit')); sw.type = 'button';
    sw.addEventListener('click', () => send({ type: 'call_service', entity_id: u.streamer, service: str.state === 'on' ? 'switch.turn_off' : 'switch.turn_on' }));
    adv.appendChild(sw);
  }
  // Meetwaarden onder de bediening (geen grafieken meer op de klimaatpagina).
  const stats = el('div', 'cl-stats');
  const addStat = (lab, val) => { const c = el('div', 'cl-stat'); c.appendChild(el('div', 'cl-slab', lab)); c.appendChild(el('div', 'cl-sval', val)); stats.appendChild(c); };
  const fmt = (id, d, unit) => { const v = numState(id); return v !== null ? v.toFixed(d).replace('.', ',') + ' ' + unit : '–'; };
  addStat('Buiten', fmt(u.buiten, 1, '°'));
  addStat('Luchtvochtigheid', fmt(u.lucht, 0, '%'));
  const staleEnergie = isStale(u.energie, 90);
  if (staleEnergie) addStat('Energie vandaag · sinds ' + lastUpdText(staleEnergie), '–'); else addStat('Energie vandaag', fmt(u.energie, 1, 'kWh'));
  left.appendChild(stats);
  card.appendChild(left);
  return card;
}
function renderClimate() {
  const box = document.getElementById('climatepage');
  if (!box) return;
  box.replaceChildren();
  const head = el('div', 'cl-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, "Airco's")); t.appendChild(el('div', 'lp-sub', 'Daikin, per verdieping')); head.appendChild(t);
  box.appendChild(head);
  // Beneden eerst, daarna Boven (vaste volgorde op de klimaatpagina).
  const ordered = CLIMATE_UNITS.filter((u) => u.id === 'beneden').concat(CLIMATE_UNITS.filter((u) => u.id !== 'beneden'));
  for (const u of ordered) box.appendChild(climateUnitCard(u));
}

// ---------- Energie (detailpagina, fase 3) ----------
const EN = {
  vermogenNet: E.dsmrPower, vermogenInj: E.dsmrProd, t1: E.dsmrUse1, t2: E.dsmrUse2, p1: E.dsmrProd1, p2: E.dsmrProd2,
  gas: E.gasTotal, water: E.waterTotal, laden: 'sensor.volvo_ex40_oplaadvermogen', laadpaal: E.laadpaal,
  airco: [{ naam: 'Boven', c: 'climate.gang_daikin_boven', e: 'sensor.gang_daikin_boven_energieverbruik_vandaag', w: 'sensor.gang_daikin_boven_geschat_vermogen_compressor' },
          { naam: 'Beneden', c: 'climate.keuken_daikin_beneden', e: 'sensor.keuken_daikin_beneden_energieverbruik_vandaag', w: 'sensor.keuken_daikin_beneden_geschat_vermogen_compressor' }],
};
let energyRange = 24;
let energyRequested = '';
function requestEnergyHistory() {
  const key = String(energyRange);
  if (energyRequested === key) return;
  energyRequested = key;
  const extra = [SOLAR.power, BATT.power].filter(Boolean);
  for (const hh of [...new Set([energyRange, 24])]) for (const ent of [EN.vermogenNet, EN.vermogenInj, EN.laden, E.dsmrPower, ...extra]) send({ type: 'history', entity: ent, hours: hh });
  if (SOLAR.day) send({ type: 'history', entity: SOLAR.day, hours: 48 });
  for (const ent of [EN.t1, EN.t2, EN.p1, EN.p2, EN.gas, EN.water]) send({ type: 'stats', entity: ent, hours: energyRange, period: statPeriod() });
  for (const ent of [EN.gas, EN.water, EN.t1, EN.t2, EN.p1, EN.p2]) send({ type: 'history', entity: ent, hours: METER_H[energyRange] || energyRange });
}
function fmtKwh(v) { return v === null ? '–' : v.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
// Dagelijks verbruik uit een cumulatieve meterstand: laatste minus eerste waarde per dag.
function dailyDelta(pts) {
  const byDay = new Map();
  for (const [t, v] of pts) {
    const d = new Date(t); const k = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    if (!byDay.has(k)) byDay.set(k, { first: v, last: v, t });
    byDay.get(k).last = v;
  }
  return [...byDay.values()].map((r) => ({ t: r.t, value: Math.max(0, r.last - r.first) }));
}
function fmtNum(v, dec) { return Number(v).toLocaleString('nl-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
// Granulariteit van de grafieken: Vandaag/Gisteren per uur, Week/Maand per dag, Jaar per maand.
function energyGrain() { return energyRange <= 48 ? 'uur' : energyRange <= 720 ? 'dag' : 'maand'; }
function energyChartH() { return Math.max(300, Math.min(560, Math.round(window.innerHeight - 740))); }
// Tijdvakken binnen de periode. Vakken lopen aaneen van begin tot eind, zodat de som gelijk is aan de periodetotaal-tegel.
function energyBounds() {
  const w = energyWindow(); const g = energyGrain();
  const next = (t) => { const d = new Date(t); if (g === 'uur') return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime(); if (g === 'dag') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(); };
  const cuts = [w.t0];
  let c = next(w.t0);
  while (c < w.t1 && cuts.length < 800) { cuts.push(c); c = next(c); }
  cuts.push(w.t1);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1];
    const d = new Date(a);
    const label = g === 'uur' ? String(d.getHours()).padStart(2, '0') : g === 'dag' ? d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric' }) : d.toLocaleDateString('nl-BE', { month: 'short' });
    out.push({ t: a, t1: b, label });
  }
  return out;
}
// Verbruik per tijdvak = stand aan het einde − stand aan het begin, voor een of meer meters samen.
function energyBucketValues(ents) {
  return energyBounds().map((b) => {
    let sum = null;
    for (const ent of ents) {
      const v = bucketUse(ent, b);
      if (v === null) continue;
      sum = (sum || 0) + v;
    }
    return { t: b.t, label: b.label, value: sum };
  });
}
function periodBars(ents) { return energyBucketValues(ents); }
function periodBarsSum(a, b) { return energyBucketValues([a, b]); }
function barChart(items, cls, unit, H0) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 620, H = H0 || 240, pl = 84, pb = 30, pt = 14;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'cl-svg');
  if (!items.length) { const t = document.createElementNS(NS, 'text'); t.setAttribute('x', W / 2); t.setAttribute('y', H / 2); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'cl-msg'); t.textContent = 'Nog geen historiek'; svg.appendChild(t); return svg; }
  const vals = items.map((i) => (typeof i.value === 'number' && isFinite(i.value) ? Math.max(0, i.value) : 0));
  const tks = niceTicks(0, Math.max(...vals, 0.0001));
  const max = tks[tks.length - 1] || 1;
  const dec = unit === 'l' ? 0 : 2;
  const uTxt = unit ? ' ' + unit : '';
  for (const tv of tks) {
    const yy = H - pb - (tv / max) * (H - pb - pt);
    const gl = document.createElementNS(NS, 'line'); gl.setAttribute('x1', pl); gl.setAttribute('x2', W - 6); gl.setAttribute('y1', yy); gl.setAttribute('y2', yy); gl.setAttribute('class', 'cl-grid'); svg.appendChild(gl);
    const tl = document.createElementNS(NS, 'text'); tl.setAttribute('x', pl - 8); tl.setAttribute('y', yy + 5); tl.setAttribute('text-anchor', 'end'); tl.setAttribute('class', 'cl-ax'); tl.textContent = fmtNum(tv, tv % 1 ? 1 : 0) + uTxt; svg.appendChild(tl);
  }
  const n = items.length;
  const bw = (W - pl - 6) / n;
  const barW = Math.min(bw * 0.64, 34); // maximale staafbreedte
  const showVal = n <= 12;
  const step = n > 12 ? Math.ceil(n / 12) : 1;
  items.forEach((it, i) => {
    const cx = pl + i * bw + bw / 2;
    const h = (vals[i] / max) * (H - pb - pt);
    if (it.value !== null && it.value !== undefined) {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', cx - barW / 2); r.setAttribute('y', H - pb - h); r.setAttribute('width', barW); r.setAttribute('height', h); r.setAttribute('rx', 4);
      r.setAttribute('class', 'en-bar ' + (cls || '') + (i === n - 1 ? ' today' : ''));
      svg.appendChild(r);
    }
    if (showVal) {
      const v = document.createElementNS(NS, 'text'); v.setAttribute('x', cx); v.setAttribute('y', H - pb - h - 6); v.setAttribute('text-anchor', 'middle'); v.setAttribute('class', 'cl-ax');
      v.textContent = it.value === null || it.value === undefined ? '–' : fmtNum(it.value, dec); svg.appendChild(v);
    }
    if (i % step === 0) {
      const lab = document.createElementNS(NS, 'text'); lab.setAttribute('x', cx); lab.setAttribute('y', H - 8); lab.setAttribute('text-anchor', 'middle'); lab.setAttribute('class', 'cl-ax');
      lab.textContent = it.label; svg.appendChild(lab);
    }
  });
  const ro = document.createElementNS(NS, 'text'); ro.setAttribute('x', W - 6); ro.setAttribute('y', 12); ro.setAttribute('text-anchor', 'end'); ro.setAttribute('class', 'cl-tip-v'); svg.appendChild(ro);
  const show = (ev) => { const r = svg.getBoundingClientRect(); const px = (ev.clientX - r.left) / r.width * W; const k = Math.floor((px - pl) / bw); if (k < 0 || k >= n) return; const q = items[k]; ro.textContent = q.label + ': ' + (q.value === null || q.value === undefined ? 'geen gegevens' : fmtNum(q.value, dec) + uTxt); };
  svg.addEventListener('pointerdown', show); svg.addEventListener('pointermove', show);
  return svg;
}
// Stroomschema: alleen gemeten knooppunten. Zonnepanelen en batterij staan als "niet gekoppeld".
// Grafisch energiestroomschema (UX-ronde 2, stap 3). Alleen betrouwbare meetwaarden:
// zonnepanelen en thuisbatterij zijn niet gekoppeld en worden grijs en gestippeld getoond.
function svgIcon(name, x, y, size) {
  const NS = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + (size / 24) + ')');
  g.setAttribute('class', 'en-ico');
  for (const [tag, attrs] of (ICONS[name] || [])) {
    const n = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]);
    g.appendChild(n);
  }
  return g;
}
function flowDiagram(pwNet, pwInj, pwAirco, pwLaden) {
  const NS = 'http://www.w3.org/2000/svg';
  const box = el('div', 'en-flow');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 840 340'); svg.setAttribute('class', 'en-svg');
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Energiestroomschema');
  const SVG = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]); if (text !== undefined) n.textContent = text; return n; };
  const kwNet = pwNet !== null ? (pwNet - (pwInj || 0)) / 1000 : null;
  const kwLaden = pwLaden !== null ? pwLaden / 1000 : null;
  const kwAirco = pwAirco !== null ? pwAirco / 1000 : null;
  // Verbindingen (paden) eerst, zodat de knooppunten erbovenop liggen
  const paths = [
    { d: 'M240,75 C280,75 280,170 310,170', cls: 'off' },   // zon -> woning (niet gekoppeld)
    { d: 'M240,265 C280,265 280,170 310,170', cls: 'off' }, // batterij -> woning (niet gekoppeld)
  ];
  if (kwNet !== null && Math.abs(kwNet) > 0.02) {
    const imp = kwNet >= 0;
    paths.push({ d: 'M600,75 C560,75 560,170 530,170', cls: (imp ? 'imp' : 'exp') + (imp ? '' : ' rev') });
  } else {
    paths.push({ d: 'M600,75 C560,75 560,170 530,170', cls: 'idle' });
  }
  if (kwLaden !== null && kwLaden > 0.05) paths.push({ d: 'M530,170 C560,170 560,265 600,265', cls: 'laad' });
  else paths.push({ d: 'M530,170 C560,170 560,265 600,265', cls: 'idle' });
  for (const pth of paths) svg.appendChild(SVG('path', { d: pth.d, class: 'en-line ' + pth.cls }));
  // Knooppunten
  const node = (x, y, cls, ico, title, value, sub) => {
    const g = SVG('g', { class: 'en-node ' + cls });
    g.appendChild(SVG('rect', { x, y, width: 220, height: 110, rx: 22, class: 'en-box' }));
    g.appendChild(svgIcon(ico, x + 16, y + 14, 26));
    g.appendChild(SVG('text', { x: x + 52, y: y + 34, class: 'en-t' }, title));
    g.appendChild(SVG('text', { x: x + 18, y: y + 74, class: 'en-v' }, value));
    if (sub) g.appendChild(SVG('text', { x: x + 18, y: y + 100, class: 'en-s' }, sub));
    return g;
  };
  svg.appendChild(node(20, 20, 'sun off', 'sun', 'Zonnepanelen', 'Niet gekoppeld', 'productie nog onbekend'));
  svg.appendChild(node(600, 20, 'grid', 'zap', 'Net', kwNet === null ? '–' : fmtKw(Math.abs(kwNet)) + ' kW', kwNet === null ? 'geen gegevens' : (kwNet >= 0 ? 'afname van het net' : 'teruglevering')));
  svg.appendChild(node(310, 115, 'home', 'house', 'Woning', '–', kwAirco !== null ? 'Airco ' + fmtKw(kwAirco) + ' kW · verbruik niet volledig bekend' : 'verbruik niet volledig bekend'));
  svg.appendChild(node(600, 210, 'car', 'car', 'Laadpaal', kwLaden === null ? '–' : fmtKw(kwLaden) + ' kW', kwLaden !== null && kwLaden > 0.05 ? 'Volvo laadt' : 'Volvo EX40'));
  svg.appendChild(node(20, 210, 'batt off', 'battery-full', 'Thuisbatterij', 'Niet gekoppeld', 'niveau nog onbekend'));
  box.appendChild(svg);
  return box;
}
function fmtKw(v) { return v === null || v === undefined ? '–' : Number(v).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function energyCard(title, cls) { const c = el('section', 'card en-card ' + (cls || '')); c.appendChild(el('div', 'lbl', title)); return c; }
function energyRow(lab, v, unit) { const r = el('div', 'en-row'); r.appendChild(el('span', 'ek', lab)); r.appendChild(el('span', 'evv', v + (unit ? ' ' + unit : ''))); return r; }
// Meters: ruim genoeg ophalen om de beginstand van de periode te kennen (anders geen verbruik).
const METER_H = { 24: 48, 48: 48, 168: 720, 720: 2160, 8760: 8760 };
// Periode: Gisteren is het volledige vorige kalenderdag; de overige periodes lopen tot nu.
const ENERGY_PERIODS = [[24, 'Vandaag'], [48, 'Gisteren'], [168, 'Week'], [720, 'Maand'], [8760, 'Jaar']];
function energyWindow() {
  const now = Date.now();
  if (energyRange === 48) {
    const d = new Date(); const today = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return { t0: today - 86400e3, t1: today };
  }
  if (energyRange === 24) { const d = new Date(); return { t0: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), t1: now }; }
  return { t0: now - energyRange * 3600e3, t1: now };
}
// Waarde van een meter op een tijdstip: de laatste meting op of voor dat tijdstip.
function meterAt(pts, t) { let v = null; for (const q of pts) { if (q[0] <= t) v = q[1]; else break; } return v; }
// Verbruik over de periode = stand aan het einde − stand aan het begin (alleen met echte metingen).
function meterInc(pts, t0, t1) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const start = meterAt(pts, t0), end = meterAt(pts, t1);
  if (start === null || end === null) return null;
  let prev = start, sum = 0;
  for (const q of pts) { if (q[0] <= t0) continue; if (q[0] > t1) break; if (q[1] >= prev) sum += q[1] - prev; prev = q[1]; }
  return sum;
}
// Eén berekening voor alle netafname/teruglevering (0.2.160): verschil van de meterstand begin−eind van de gekozen periode,
// over dezelfde historiekreeks als de overzichtskaart. Geen tijdvakken meer die afwijken van de meterstanden.
function netVerbruik(ents) {
  const w = energyWindow();
  const h = METER_H[energyRange] || energyRange;
  const vals = ents.map((e) => meterInc(HIST[e + '|' + h], w.t0, w.t1)).filter((x) => x !== null && x !== undefined);
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
}
function periodDelta(ent) {
  // Periodetotaal = som van de tijdvakken (zelfde berekening als de grafieken).
  let s = null;
  for (const b of energyBounds()) { const v = bucketUse(ent, b); if (v === null) return null; s = (s || 0) + v; }
  return s;
}
function kpiTile(label, value, unit, sub, cls, ico) {
  const t = el('section', 'card en-kpi ' + (cls || ''));
  const top = el('div', 'en-kpi-top'); if (ico) top.appendChild(icon(ico)); top.appendChild(el('span', 'en-kpi-lab', label)); t.appendChild(top);
  if (String(value).length > 7) t.classList.add('long');
  const v = el('div', 'en-kpi-val'); v.appendChild(document.createTextNode(value)); if (unit) v.appendChild(el('span', 'en-kpi-u', ' ' + unit)); t.appendChild(v);
  if (sub) t.appendChild(el('div', 'en-kpi-sub', sub));
  return t;
}
function energyCardV3(title, cls, icoName) {
  const c = el('section', 'card en-card3 ' + (cls || ''));
  const h = el('div', 'en-c3-head'); if (icoName) h.appendChild(icon(icoName)); h.appendChild(el('span', 'en-c3-title', title)); c.appendChild(h);
  return c;
}
// ---------- Energiestromen (0.2.61): volledige breedte, woning centraal, alle onderdelen ----------
// Koppelingen voor zonnepanelen en thuisbatterij (SolarEdge): vul de sleutels in zodra de sensoren bestaan.
// aanwezig: true = gekoppeld, false = er is geen zonnepaneel/batterij, null = onbekend (geen woningtotaal).
// Conventie batterijvermogen (te bevestigen): positief = ontladen naar de woning, negatief = laden.
const SOLAR = { power: null, day: null, aanwezig: null };
const BATT = { soc: null, power: null, aanwezig: null };
// Lees een sensor in kW: 'nc' = niet gekoppeld, 'unk' = gekoppeld maar geen waarde, 'ok' = waarde.
// Eenheid van een status (uit de door de server gestuurde attributen).
// Verouderde meting: vermogen langer dan 10 minuten, energie vandaag langer dan 90 minuten (die wordt maar ongeveer elk uur bijgewerkt). Geeft de tijd van de laatste update, anders null.
function isStale(id, maxMin) {
  const s = st(id);
  if (!s || !s.last_updated) return null;
  const t = Date.parse(s.last_updated);
  if (!Number.isFinite(t)) return null;
  return Date.now() - t > (maxMin || 10) * 60e3 ? t : null;
}
function lastUpdText(t) { return new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function unitOf(s) { if (!s) return ''; const at = s.attrs || s.attributes || {}; return String(at.unit_of_measurement || ''); }
function sensorKw(id, scale) {
  if (!id) return { k: 'nc' };
  const s = st(id);
  if (unavailable(s)) return { k: 'unk' };
  const v = num(s.state);
  if (v === null) return { k: 'unk' };
  const unit = unitOf(s);
  const kw = unit === 'kW' ? v : unit === 'W' ? v / 1000 : (Math.abs(v) > 50 ? v / 1000 : v);
  return { k: 'ok', v: kw * (scale || 1) };
}
// Historiekpunten van een vermogenssensor omrekenen naar kW (zelfde regel als sensorKw).
function kwPts(ent, pts) {
  if (!Array.isArray(pts)) return [];
  const unit = unitOf(st(ent));
  const maxAbs = pts.reduce((m, q) => Math.max(m, Math.abs(q[1])), 0);
  const div = unit === 'kW' ? 1 : unit === 'W' ? 1000 : (maxAbs > 50 ? 1000 : 1);
  return pts.map((q) => [q[0], q[1] / div]);
}
// Integratie van een vermogensreeks (kW) over een tijdvak → kWh. Gaten langer dan 1 uur tellen niet mee.
function integrateKwh(pts, t0, t1, signed) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const p = pts.filter((q) => q[0] >= t0 - 3600e3 && q[0] <= t1).sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return null;
  let kwh = 0;
  for (let i = 0; i < p.length; i++) {
    const a = Math.max(p[i][0], t0), b = i + 1 < p.length ? Math.min(p[i + 1][0], t1) : t1;
    if (b <= a) continue;
    if (i + 1 < p.length && p[i + 1][0] - p[i][0] > 3600e3) continue;
    kwh += (signed ? p[i][1] : Math.max(0, p[i][1])) * (b - a) / 3600e3;
  }
  return kwh;
}
function startOfToday() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
// Dagverbruik uit cumulatieve meters (zelfde berekening als de tegels): som van de meters, of null als er geen data is.
function dagMeter(ents) {
  const vals = ents.map((e) => meterInc(HIST[e + '|48'], startOfToday(), Date.now())).filter((x) => x !== null && x !== undefined);
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
}
function histKey(id, h) { return HIST[id + '|' + (h || 24)]; }
function fmtKwNode(v) { return v === null || v === undefined ? '–' : fmtNum(v, 2) + ' kW'; }
function fmtKwhNode(v) { return v === null || v === undefined ? '–' : fmtNum(v, 2) + ' kWh'; }
const STATUS_NL = { available: 'Beschikbaar', charging: 'Laadt', connected: 'Aangesloten', unplugged: 'Niet aangesloten', finished: 'Klaar', idle: 'Inactief', unavailable: 'Niet beschikbaar' };
function flowDiagramV3() {
  const NS = 'http://www.w3.org/2000/svg';
  const box = el('div', 'en-flow3');
  const W = 1400, H = 446;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'en-svg');
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Energiestromen en onderdelen');
  const mk = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]); if (text !== undefined) n.textContent = text; return n; };
  const COL = { imp: '#f5a524', exp: '#3fd6c2', sun: '#4ee08a', bat: '#8fb4ff', laad: '#ffb35c', air: '#7fd8ff', off: '#3b4a6b' };
  const defs = mk('defs', {});
  for (const k of Object.keys(COL)) {
    const m = mk('marker', { id: 'arr-' + k, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' });
    m.appendChild(mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: COL[k] })); defs.appendChild(m);
  }
  svg.appendChild(defs);
  // Meetwaarden (kW); onbekend blijft onbekend
  const imp = sensorKw(E.dsmrPower), exp = sensorKw(E.dsmrProd);
  const sol = sensorKw(SOLAR.power), bat = sensorKw(BATT.power), soc = sensorKw(BATT.soc, 1);
  const airA = sensorKw(EN.airco[0].w), airB = sensorKw(EN.airco[1].w);
  const laad = sensorKw(E.volvoPower);
  const v = (r) => (r.k === 'ok' ? r.v : null);
  const air = [airA, airB].filter((r) => r.k === 'ok');
  const airSum = air.length ? air.reduce((x, r) => x + r.v, 0) : null;
  const laadStatus = st(E.laadpaal) && !unavailable(st(E.laadpaal)) ? st(E.laadpaal).state : null;
  // Dagtotalen (kWh)
  const impDag = dagMeter([E.dsmrUse1, E.dsmrUse2]), expDag = dagMeter([E.dsmrProd1, E.dsmrProd2]);
  const solDag = SOLAR.day ? meterInc(HIST[SOLAR.day + '|48'], startOfToday(), Date.now()) : null;
  const batDag = BATT.power ? integrateKwh(kwPts(BATT.power, histKey(BATT.power)), startOfToday(), Date.now(), true) : null;
  const laadDag = integrateKwh(kwPts(E.volvoPower, histKey(E.volvoPower)), startOfToday(), Date.now());
  // Woning: alleen als netmeting, zon en batterij bekend zijn (laadpaal en airco zitten al in de netmeting: niet dubbel tellen).
  const pvOk = SOLAR.aanwezig === false || (SOLAR.aanwezig === true && sol.k === 'ok');
  const batOk = BATT.aanwezig === false || (BATT.aanwezig === true && bat.k === 'ok');
  const homeKw = imp.k === 'ok' && exp.k === 'ok' && pvOk && batOk
    ? imp.v - exp.v + (SOLAR.aanwezig === true ? sol.v : 0) + (BATT.aanwezig === true ? bat.v : 0) : null;
  const homeDag = impDag !== null && expDag !== null && pvOk && batOk
    ? impDag - expDag + (SOLAR.aanwezig === true ? (solDag || 0) : 0) + (BATT.aanwezig === true ? (batDag || 0) : 0) : null;
  // Stromen: pijlrichting volgt het teken van het vermogen
  const link = (ax, ay, bx, by, kind, on) => {
    const dx = (bx - ax) / 2;
    const d = (ax === bx || ay === by) ? 'M' + ax + ' ' + ay + ' L' + bx + ' ' + by : 'M' + ax + ' ' + ay + ' C' + (ax + dx) + ' ' + ay + ' ' + (bx - dx) + ' ' + by + ' ' + bx + ' ' + by;
    const attrs = { d, class: 'en-flow-l ' + (on ? 'on ' + kind : 'idle'), stroke: on ? COL[kind] : COL.off };
    if (on) attrs['marker-end'] = 'url(#arr-' + kind + ')';
    svg.appendChild(mk('path', attrs));
  };
  // Woningankers (links en rechts) en knooppunten (links en rechts van de woning)
  const WL = 535, WR = 865;
  const netOn = (v(imp) || 0) > 0.02, expOn = (v(exp) || 0) > 0.02;
  if (netOn) link(1050, 76, WR, 190, 'imp', true); else if (expOn) link(WR, 190, 1050, 76, 'exp', true); else link(1050, 76, WR, 190, 'imp', false);
  link(350, 76, WL, 190, 'sun', sol.k === 'ok' && sol.v > 0.02);
  const bv = v(bat);
  if (bv !== null && bv > 0.02) link(350, 222, WL, 222, 'bat', true);
  else if (bv !== null && bv < -0.02) link(WL, 222, 350, 222, 'bat', true);
  else link(350, 222, WL, 222, 'bat', false);
  link(WR, 222, 1050, 222, 'laad', (v(laad) || 0) > 0.05);
  // Airco-pijl beweegt zolang de airco verwarmt of koelt (status van de airco zelf, niet de vermogensschatting).
  const acActief = (c) => { const cs = c ? st(c) : null; const act = cs && cs.attrs ? cs.attrs.hvac_action : null; return act === 'heating' || act === 'cooling'; };
  const acW = (r, id, c) => (r.k === 'ok' && r.v > 0.05 && !isStale(id)) || acActief(c);
  link(WL, 254, 350, 368, 'air', acW(airA, EN.airco[0].w, EN.airco[0].c));
  link(WR, 254, 1050, 368, 'air', acW(airB, EN.airco[1].w, EN.airco[1].c));
  // Knooppunt: titel, grote waarde, twee regels status
  const node = (x, y, cls, ico, title, value, sub1, sub2, extra, s1y) => {
    const g = mk('g', { class: 'en-node ' + cls });
    g.style.cursor = 'pointer'; g.addEventListener('click', () => openEnergyDetail(title));
    g.appendChild(mk('rect', { x, y, width: 330, height: 140, rx: 22, class: 'en-box' }));
    g.appendChild(svgIcon(ico, x + 16, y + 14, 38));
    g.appendChild(mk('text', { x: x + 64, y: y + 42, class: 'en-t' }, title));
    g.appendChild(mk('text', { x: x + 18, y: y + 88, class: 'en-v' + (value.small ? ' sm' : '') }, value.text));
    if (extra) extra(g, x, y);
    if (sub1) g.appendChild(mk('text', { x: x + 18, y: y + (s1y || 114), class: 'en-s' }, sub1));
    if (sub2) g.appendChild(mk('text', { x: x + 18, y: y + 134, class: 'en-s2' }, sub2));
    return g;
  };
  const val = (r, fmt) => (r.k === 'nc' ? { text: 'Niet gekoppeld', small: true } : r.k === 'unk' ? { text: '–' } : { text: fmt(r.v) });
  // Zonnepanelen
  const solOff = sol.k === 'nc';
  svg.appendChild(node(20, 6, solOff ? 'off' : sol.k === 'unk' ? 'unk' : 'sun', 'sun', 'Zonnepanelen', val(sol, fmtKwNode),
    solOff ? 'nog niet gekoppeld' : 'vandaag ' + fmtKwhNode(solDag),
    solOff ? '' : (sol.k === 'ok' && sol.v > 0.02 ? 'productie actief' : 'geen productie')));
  // Thuisbatterij met percentagebalk
  const socPct = soc.k === 'ok' ? Math.max(0, Math.min(100, soc.v)) : null;
  const barCol = socPct === null ? '#3b4a6b' : socPct < 20 ? '#ff7a6b' : socPct < 50 ? '#f5c24a' : '#5fe39a';
  const batExtra = (g, x, y) => {
    g.appendChild(mk('rect', { x: x + 18, y: y + 100, width: 294, height: 12, rx: 6, class: 'en-bat-track' }));
    if (socPct !== null) g.appendChild(mk('rect', { x: x + 18, y: y + 100, width: Math.max(4, 294 * socPct / 100), height: 12, rx: 6, fill: barCol }));
  };
  const batSub = bat.k === 'nc' ? 'niet gekoppeld' : bat.k === 'unk' ? 'geen vermogensgegevens' : (bv > 0.02 ? 'ontlaadt ' + fmtNum(bv, 2) + ' kW' : bv < -0.02 ? 'laadt ' + fmtNum(-bv, 2) + ' kW' : 'inactief');
  const batOff = bat.k === 'nc' && soc.k === 'nc';
  svg.appendChild(node(20, 152, batOff ? 'off' : 'batt', 'battery-full', 'Thuisbatterij',
    soc.k === 'ok' ? { text: fmtNum(socPct, 0) + ' %' } : val(soc, (x) => fmtNum(x, 0) + ' %'), batSub, '', batExtra, 130));
  // Airco boven en beneden
  const airoNode = (x, y, a, r) => {
    const stP = isStale(a.w), staleE = isStale(a.e, 90);
    const dag = numState(a.e);
    const cs = a.c ? st(a.c) : null;
    const act = cs && cs.attrs ? cs.attrs.hvac_action : null;
    const status = cs && cs.state === 'off' ? 'uit' : (ACTION_NL[act] || 'status onbekend');
    const actief = act === 'heating' || act === 'cooling';
    const pwVal = r.k === 'nc' ? { text: 'Niet gekoppeld', small: true } : (r.k !== 'ok' || stP) ? (actief ? { text: ACTION_NL[act], small: true } : { text: '–' }) : { text: fmtKwNode(r.v) };
    svg.appendChild(node(x, y, r.k === 'nc' ? 'off' : (r.k !== 'ok' || stP) ? 'unk' : 'air', 'snowflake', 'Airco ' + a.naam.toLowerCase(), pwVal,
      staleE ? 'energie sinds ' + lastUpdText(staleE) : 'vandaag ' + (dag !== null ? fmtNum(dag, 1) + ' kWh' : '–'), status));
  };
  airoNode(20, 298, EN.airco[0], airA);
  airoNode(1050, 298, EN.airco[1], airB);
  // Woning centraal
  svg.appendChild(node(535, 152, homeKw === null ? 'unk' : 'home', 'house', 'Woning',
    { text: fmtKwNode(homeKw) },
    homeDag !== null ? 'vandaag ' + fmtKwhNode(homeDag) : 'nog niet berekend',
    homeKw === null ? 'zon en batterij nodig' : 'incl. laadpaal en airco'));
  // Elektriciteitsnet
  const impStatus = netOn ? 'afname' : expOn ? 'teruglevering' : 'neutraal';
  svg.appendChild(node(1050, 6, imp.k === 'unk' ? 'unk' : 'grid', 'zap', 'Elektriciteitsnet', val(imp, fmtKwNode),
    exp.k === 'ok' ? 'teruglevering ' + fmtNum(exp.v, 2) + ' kW' : 'terug: geen gegevens',
    'vandaag afname ' + fmtKwhNode(impDag)));
  // Laadpaal
  svg.appendChild(node(1050, 152, laad.k === 'nc' ? 'off' : laad.k === 'unk' ? 'unk' : 'car', 'plug', 'Laadpaal',
    val(laad, fmtKwNode), 'vandaag ' + fmtKwhNode(laadDag), laadStatus ? (STATUS_NL[String(laadStatus).toLowerCase()] || laadStatus) : 'status onbekend'));
  box.appendChild(svg);
  return box;
}
// ---------- Energie: historiek, vergelijking, detail en aanvullende statistieken (0.2.160) ----------
let energyView = 'overzicht';        // 'overzicht' | 'historiek'
let energyHistPeriode = 'week';      // 'week' | 'maand' | 'jaar' | 'alles'
let energyHistMeter = 'elec';        // 'elec' | 'gas' | 'water'
let energyDetail = null;             // titel van geklikt onderdeel of null
const EK_DETAIL_OF = { 'Zonnepanelen': 'zon', 'Thuisbatterij': 'batterij', 'Elektriciteitsnet': 'net', 'Laadpaal': 'laadpaal', 'Woning': 'woning', 'Airco boven': 'airco0', 'Airco beneden': 'airco1' };
function openEnergyDetail(titel) { energyDetail = EK_DETAIL_OF[titel] || null; energyView = 'historiek'; renderEnergyPage(); }
function ekLocalKey(d) { const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function ekAddDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function ekRange(a, b) { const out = []; for (let d = new Date(a); d <= b; d = ekAddDays(d, 1)) out.push(ekLocalKey(d)); return out; }
// Venster per periode: huidige en vorige periode (dagsleutels). Alles heeft geen vergelijking.
function ekVensters(dagen) {
  const vandaag = new Date(); const vk = ekLocalKey(vandaag);
  if (energyHistPeriode === 'week') return { cur: ekRange(ekAddDays(vandaag, -6), vandaag), prev: ekRange(ekAddDays(vandaag, -13), ekAddDays(vandaag, -7)), label: 'Week' };
  if (energyHistPeriode === 'maand') {
    const eerste = new Date(vandaag.getFullYear(), vandaag.getMonth(), 1);
    const vorigeEerste = new Date(vandaag.getFullYear(), vandaag.getMonth() - 1, 1);
    const vorigeLaatste = ekAddDays(eerste, -1);
    return { cur: ekRange(eerste, vandaag), prev: ekRange(vorigeEerste, vorigeLaatste), label: 'Maand' };
  }
  if (energyHistPeriode === 'jaar') {
    const jan = new Date(vandaag.getFullYear(), 0, 1);
    return { cur: ekRange(jan, vandaag), prev: ekRange(new Date(vandaag.getFullYear() - 1, 0, 1), new Date(vandaag.getFullYear() - 1, 11, 31)), label: 'Jaar' };
  }
  const alle = dagen.map((x) => x.d).sort();
  return { cur: alle, prev: null, label: 'Alles' };
}
function ekMeter(dag, meter) {
  if (!dag) return { kwh: null, eur: null };
  if (meter === 'elec') return { kwh: dag.kwh.dag + dag.kwh.nacht, eur: dag.eur.elec, inj: dag.kwh.inj, injEur: dag.eur.inj, netto: dag.eur.netto };
  if (meter === 'gas') return { kwh: dag.kwh.gas, eur: dag.eur.gas };
  return { kwh: dag.kwh.water, eur: dag.eur.water };
}
function ekSom(keys, map, meter, veld) { let s = null; for (const k of keys) { const v = ekMeter(map.get(k), meter)[veld]; if (v !== null && v !== undefined) s = (s || 0) + v; } return s; }
// Staafdiagram: huidige periode vol, vorige periode licht erachter. Null = geen data (geen staaf).
function ekStaafGrafiek(cur, prev, kleur, eenheid) {
  const NS = 'http://www.w3.org/2000/svg';
  const n = Math.max(cur.length, prev ? prev.length : 0, 1);
  const W = 1000, H = 250, pad = 28;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'hk-svg'); svg.setAttribute('role', 'img');
  const alles = [...cur.map((c) => c.v), ...(prev || []).map((c) => c && c.v)].filter((v) => v !== null && v !== undefined);
  const max = alles.length ? Math.max(...alles, 0.0001) : 1;
  const slot = (W - 2 * pad) / n;
  const bw = Math.max(2, slot * 0.36);
  const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
  const bar = (x, v, fill, titel) => {
    if (v === null || v === undefined) return;
    const h = Math.max(1, (v / max) * (H - 50));
    const r = mk('rect', { x, y: H - 26 - h, width: bw, height: h, rx: 3, fill });
    r.appendChild(mk('title', {}, titel)); svg.appendChild(r);
  };
  for (let i = 0; i < n; i++) {
    const x0 = pad + i * slot;
    if (prev && prev[i]) bar(x0 + slot * 0.1, prev[i].v, 'rgba(160,180,220,.35)', 'Vorige periode: ' + fmtNum(prev[i].v, 2) + ' ' + eenheid + ' (' + prev[i].d + ')');
    if (cur[i]) bar(x0 + slot * 0.1 + bw + 2, cur[i].v, kleur, cur[i].d + ': ' + fmtNum(cur[i].v, 2) + ' ' + eenheid);
    const every = Math.ceil(n / 12);
    if (i % every === 0 && cur[i]) svg.appendChild(mk('text', { x: x0 + slot * 0.1, y: H - 6, class: 'hk-x' }, cur[i].d.includes(':') ? cur[i].d : cur[i].d.slice(8, 10) + '/' + cur[i].d.slice(5, 7)));
  }
  svg.appendChild(mk('line', { x1: pad, x2: W - pad, y1: H - 26, y2: H - 26, class: 'hk-base' }));
  return svg;
}
// Aanvullende statistieken: alleen tonen met echte bron; anders "Niet gekoppeld". Geraamde kosten zijn gemarkeerd.
function ekExtraStats(box) {
  const T = (kostenState && kostenState.tarief) || {};
  const piek = T.stroom_piek, inj = T.injectie;
  const sec = el('section', 'card hk-extra');
  sec.appendChild(el('div', 'lbl', 'Aanvullende statistieken (vandaag)'));
  const grid = el('div', 'hk-xgrid');
  const tile = (titel, waarde, sub, cls) => { const t = el('div', 'hk-xtile ' + (cls || '')); t.appendChild(el('div', 'hk-xt', titel)); t.appendChild(el('div', 'hk-xv' + (waarde === NC_LABEL ? ' hk-nc' : ''), waarde)); if (sub) t.appendChild(el('div', 'hk-xs', sub)); grid.appendChild(t); };
  const NC = 'Niet gekoppeld'; const NC_LABEL = NC;
  const impDag = dagMeter([E.dsmrUse1, E.dsmrUse2]), expDag = dagMeter([E.dsmrProd1, E.dsmrProd2]);
  const solOk = SOLAR.aanwezig === true && SOLAR.day;
  const solDag = solOk ? meterInc(HIST[SOLAR.day + '|48'], startOfToday(), Date.now()) : null;
  const laadDag = integrateKwh(kwPts(E.volvoPower, histKey(E.volvoPower)), startOfToday(), Date.now());
  const batOk = BATT.aanwezig === true;
  // 1 Zelfvoorzieningsgraad en 2 eigen verbruik zon
  if (solOk && solDag !== null && impDag !== null && expDag !== null) {
    const eigen = Math.max(0, solDag - expDag);
    const huis = impDag - expDag + solDag;
    tile('Zelfvoorzieningsgraad', huis > 0 ? fmtNum(Math.max(0, Math.min(100, (huis - impDag) / huis * 100)), 0) + ' %' : '–', 'deel van het verbruik uit eigen zon');
    tile('Eigen verbruik zon', fmtNum(eigen, 2) + ' kWh', 'zonne-energie direct verbruikt');
    if (piek !== undefined && inj !== undefined) tile('Besparing zon (geraamd)', '€ ' + fmtNum(eigen * piek + expDag * inj, 2), 'eigen verbruik × dagtarief + injectie · geraamd');
    else tile('Besparing zon (geraamd)', 'Tarieven ontbreken', 'vul de tarieven in bij Instellingen');
  } else { tile('Zelfvoorzieningsgraad', NC, 'zonnepanelen niet gekoppeld'); tile('Eigen verbruik zon', NC, ''); tile('Besparing zon (geraamd)', NC, ''); }
  // 3 Laadkosten voertuigen
  if (laadDag !== null && piek !== undefined) tile('Laadkosten voertuigen (geraamd)', '€ ' + fmtNum(laadDag * piek, 2), fmtNum(laadDag, 2) + ' kWh · op dagtarief geraamd');
  else tile('Laadkosten voertuigen', laadDag === null ? NC : 'Tarieven ontbreken', laadDag === null ? 'geen laadvermogen-historiek' : '');
  // 4 Huishoudelijk verbruik zonder laadpaal
  const huisDag = impDag !== null && expDag !== null ? impDag - expDag + (solDag || 0) : null;
  if (huisDag !== null && laadDag !== null) tile('Huishouden excl. laadpaal', fmtNum(Math.max(0, huisDag - laadDag), 2) + ' kWh', 'totaal verbruik min laadpaal');
  else tile('Huishouden excl. laadpaal', NC, 'laadpaal-energie niet beschikbaar');
  // 5 Airco per toestel (energie vandaag van de airco zelf)
  EN.airco.forEach((a, i) => {
    const kwh = numState(a.e);
    if (kwh !== null && !isStale(a.e, 90)) tile('Airco ' + a.naam.toLowerCase() + ' (geraamd)', '€ ' + fmtNum(piek !== undefined ? kwh * piek : 0, 2), fmtNum(kwh, 2) + ' kWh vandaag' + (piek === undefined ? ' · tarief ontbreekt' : ''));
    else tile('Airco ' + a.naam.toLowerCase(), NC, 'energiemeter niet beschikbaar');
  });
  // 6 Batterij
  if (batOk) {
    const soc = sensorKw(BATT.soc, 1), bp = sensorKw(BATT.power);
    tile('Batterij', soc.k === 'ok' ? fmtNum(soc.v, 0) + ' %' : '–', bp.k === 'ok' ? (bp.v > 0.02 ? 'ontlaadt ' + fmtNum(bp.v, 2) + ' kW' : bp.v < -0.02 ? 'laadt ' + fmtNum(-bp.v, 2) + ' kW' : 'inactief') : 'geen vermogensgegevens');
  } else tile('Batterij', NC, 'laadpercentage, laad- en ontlaadvermogen');
  sec.appendChild(grid);
  sec.appendChild(el('div', 'hk-note', 'Geraamde kosten gebruiken de ingestelde tarieven en zijn indicatief. Waarden verschijnen pas als de bron gekoppeld en actueel is.'));
  box.appendChild(sec);
}
// Historiek 0.2.161: uur (Vandaag/Gisteren), dag (Week/Maand/Jaar/Alles), gelijkwaardige vergelijking, dekking, kwartierpieken.
let energyUur = null;   // { uren: [...] } van de server
let energyUurReq = 0;
const EK_PERIODE_LABEL = { vandaag: 'Vandaag', gisteren: 'Gisteren', week: 'Week', maand: 'Maand', jaar: 'Jaar', alles: 'Alles' };
function ekUurHeeftData() { return energyUur && Array.isArray(energyUur.uren); }
function ekUurReeks(meter, dag) {
  // dag: 0 = vandaag, 1 = gisteren; geeft 24 (of minder) uurwaarden, lege uren zijn null
  const d = new Date(); const basis = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dag).getTime();
  const eind = dag === 0 ? Date.now() : basis + 864e5;
  const out = [];
  for (let u = 0; u < 24; u++) {
    const t = basis + u * 3600e3;
    if (t > eind) break;
    const rij = ekUurHeeftData() ? energyUur.uren.find((x) => Math.abs(x.t - t) < 1800e3) : null;
    const v = rij ? ekMeter({ kwh: rij.kwh, eur: rij.eur }, meter) : null;
    out.push({ d: String(new Date(t).getHours()).padStart(2, '0') + ':00', v: v ? v.kwh : null, eur: v ? v.eur : null, t, inj: v ? v.inj : null, injEur: v ? v.injEur : null, netto: v ? v.netto : null });
  }
  return out;
}
// Kwartierpieken uit het vermogensverloop (DSMR) van het gekozen venster; gemiddelde per 15 minuten.
function ekKwartier(t0, t1, h) {
  const pts = HIST[E.dsmrPower + '|' + h];
  if (!Array.isArray(pts)) { send({ type: 'history', entity: E.dsmrPower, hours: h }); return { laden: true }; }
  const kw = kwPts(E.dsmrPower, pts).filter((q) => q[0] >= t0 && q[0] <= t1);
  if (kw.length < 2) return { leeg: true };
  const buckets = new Map();
  for (const [t, v] of kw) { const k = Math.floor(t / 900e3); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(v); }
  let piek = null, piekT = null;
  for (const [k, vals] of buckets) { const gem = vals.reduce((a, b) => a + b, 0) / vals.length; if (piek === null || gem > piek) { piek = gem; piekT = k * 900e3; } }
  const verwacht = Math.max(1, Math.floor((Math.min(t1, Date.now()) - t0) / 900e3));
  return { piek, piekT, dekking: Math.min(100, Math.round(buckets.size / verwacht * 100)), n: buckets.size };
}
function renderHistoriekView(box) {
  box.replaceChildren();
  const head = el('div', 'en-top hk-top');
  const back = el('button', 'hk-btn hk-back', '← Energie'); back.type = 'button';
  back.addEventListener('click', () => { energyView = 'overzicht'; energyDetail = null; renderEnergyPage(); });
  head.appendChild(back);
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Historiek & kosten')); t.appendChild(el('div', 'lp-sub', 'Verbruik en kosten uit de HA-statistieken, met de ingestelde tarieven. Vergelijking uitsluitend met een gelijke periode.'));
  head.appendChild(t);
  const tabs = el('div', 'cl-tabs hk-tabs');
  for (const k of ['vandaag', 'gisteren', 'week', 'maand', 'jaar', 'alles']) {
    const b = el('button', 'cl-tab' + (energyHistPeriode === k ? ' on' : ''), EK_PERIODE_LABEL[k]); b.type = 'button';
    b.addEventListener('click', () => { energyHistPeriode = k; renderEnergyPage(); }); tabs.appendChild(b);
  }
  for (const [k, lab] of [['elec', 'Elektriciteit'], ['gas', 'Gas'], ['water', 'Water']]) {
    const b = el('button', 'cl-tab hk-m' + (energyHistMeter === k ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { energyHistMeter = k; renderEnergyPage(); }); tabs.appendChild(b);
  }
  head.appendChild(tabs);
  box.appendChild(head);
  if (energyDetail) {
    const dt = el('section', 'card hk-detail');
    dt.appendChild(el('div', 'lbl', 'Details: ' + ({ zon: 'Zonnepanelen', batterij: 'Thuisbatterij', net: 'Elektriciteitsnet', laadpaal: 'Laadpaal', woning: 'Woning', airco0: 'Airco boven', airco1: 'Airco beneden' }[energyDetail] || '')));
    const txt = { net: 'Netafname en teruglevering van het net. Historiek hieronder.', woning: 'Woning = netafname − teruglevering + zon ± batterij. Laadpaal en airco zitten in de netmeting.', zon: SOLAR.aanwezig === true ? 'Zonnepanelen gekoppeld: productie in de tegels en aanvullende statistieken.' : 'Zonnepanelen zijn nog niet gekoppeld. Zodra de meting beschikbaar is, verschijnen de productiecijfers hier.', batterij: BATT.aanwezig === true ? 'Batterijgegevens staan in de aanvullende statistieken.' : 'Thuisbatterij is nog niet gekoppeld.', laadpaal: 'Laadpaal-energie komt uit het laadvermogen van de auto; zie aanvullende statistieken.', airco0: 'Airco-energie komt uit de energiemeter van dit toestel (vandaag).', airco1: 'Airco-energie komt uit de energiemeter van dit toestel (vandaag).' };
    dt.appendChild(el('div', 'hk-note', txt[energyDetail] || ''));
    const term = el('button', 'hk-btn', 'Detail sluiten'); term.type = 'button';
    term.addEventListener('click', () => { energyDetail = null; renderEnergyPage(); });
    dt.appendChild(term);
    box.appendChild(dt);
  }
  const meter = energyHistMeter;
  const eenheid = meter === 'elec' ? 'kWh' : 'm³';
  const kleur = meter === 'elec' ? '#8fb4ff' : meter === 'gas' ? '#ffb35c' : '#7fd8ff';
  const periode = energyHistPeriode;
  const vandaag = new Date();
  let cur, prev, label, dekking, uitleg;
  if (periode === 'vandaag' || periode === 'gisteren') {
    if (!ekUurHeeftData()) { if (energyUurReq < Date.now() - 5000) { energyUurReq = Date.now(); send({ type: 'energie_uur' }); } box.appendChild(el('div', 'hk-note', 'Uurgegevens laden…')); return; }
    cur = ekUurReeks(meter, periode === 'vandaag' ? 0 : 1);
    prev = periode === 'vandaag' ? ekUurReeks(meter, 1).slice(0, cur.length) : null;
    label = EK_PERIODE_LABEL[periode];
    const verwacht = periode === 'vandaag' ? vandaag.getHours() + 1 : 24;
    const gevuld = cur.filter((x) => x.v !== null).length;
    dekking = { gevuld, verwacht };
    uitleg = periode === 'vandaag' ? 'Vergelijking: dezelfde uren van gisteren.' : 'Geen vergelijking: de uurstatistiek bevat alleen de laatste twee dagen.';
    if (periode === 'gisteren') prev = null;
  } else {
    const dagen = kostenState && kostenState.dagen ? kostenState.dagen : null;
    if (!dagen) { send({ type: 'kosten_req' }); box.appendChild(el('div', 'hk-note', 'Historiek laden…')); return; }
    const map = new Map(dagen.map((x) => [x.d, x]));
    const v = ekVensters(dagen);
    // Gelijkwaardig: vorige periode even lang als het huidige deel van de periode.
    const keysCur = v.cur;
    const keysPrev = v.prev ? v.prev.slice(0, keysCur.length) : null;
    cur = keysCur.map((d) => { const m = ekMeter(map.get(d), meter); return { d, v: m.kwh, eur: m.eur, inj: m.inj, injEur: m.injEur, netto: m.netto }; });
    prev = keysPrev ? keysPrev.map((d) => { const m = ekMeter(map.get(d), meter); return { d, v: m.kwh, eur: m.eur, inj: m.inj, injEur: m.injEur, netto: m.netto }; }) : null;
    label = v.label;
    dekking = { gevuld: cur.filter((x) => x.v !== null).length, verwacht: keysCur.length };
    uitleg = prev ? 'Vergelijking: de eerste ' + keysCur.length + ' dagen van de vorige periode.' : 'Geen vergelijking voor "Alles".';
  }
  const curG = cur.filter((x) => x.v !== null), prevG = prev ? prev.filter((x) => x.v !== null) : null;
  const sec = el('section', 'card hk-grafiek');
  const titel = label + ' · ' + (meter === 'elec' ? 'Elektriciteit' : meter === 'gas' ? 'Gas' : 'Water') + (periode === 'vandaag' || periode === 'gisteren' ? ' per uur' : ' per dag') + ' (' + eenheid + ')';
  sec.appendChild(el('div', 'lbl', titel));
  const onvolledig = dekking.gevuld < dekking.verwacht;
  const badge = el('div', 'hk-badge' + (onvolledig ? ' warn' : ' ok'), onvolledig ? 'Onvolledig: ' + dekking.gevuld + ' van ' + dekking.verwacht + ' ' + (periode === 'vandaag' || periode === 'gisteren' ? 'uren' : 'dagen') + ' met gegevens' : 'Volledig: ' + dekking.gevuld + ' van ' + dekking.verwacht + ' ' + (periode === 'vandaag' || periode === 'gisteren' ? 'uren' : 'dagen') + ' met gegevens');
  sec.appendChild(badge);
  sec.appendChild(el('div', 'hk-leg', 'Helder = huidige periode · licht = vorige periode (gelijke lengte)'));
  sec.appendChild(ekStaafGrafiek(cur, prev, kleur, eenheid));
  box.appendChild(sec);
  // Totalen en vergelijking (alleen gelijkwaardige periodes)
  const somVeld = (rij, veld) => rij.reduce((a, x) => (x[veld] !== null && x[veld] !== undefined ? (a || 0) + x[veld] : a), null);
  const cK = somVeld(cur, 'v'), pK = prev ? somVeld(prev, 'v') : null;
  const cE = somVeld(cur, 'eur'), pE = prev ? somVeld(prev, 'eur') : null;
  const pct = (a, b) => (a === null || b === null || b === 0) ? '–' : (a - b >= 0 ? '▲ +' : '▼ ') + fmtNum(Math.abs((a - b) / b * 100), 1) + ' %';
  const tot = el('section', 'card hk-tot');
  tot.appendChild(el('div', 'lbl', 'Totalen en vergelijking'));
  const tbl = el('div', 'ek-tbl');
  const kop = el('div', 'ek-row ek-kop'); for (const t2 of ['', label, 'Vorige periode', 'Verschil']) kop.appendChild(el('span', 'ek-val', t2)); tbl.appendChild(kop);
  const rij = (lab, a, b, cls, fa, fb) => { const r = el('div', 'ek-row ' + (cls || '')); r.appendChild(el('span', 'ek-lab', lab)); r.appendChild(el('span', 'ek-val', a === null ? '–' : fa(a))); r.appendChild(el('span', 'ek-val', b === null ? '–' : fb(b))); r.appendChild(el('span', 'ek-val', pct(a, b))); tbl.appendChild(r); };
  const f2 = (x) => fmtNum(x, 2), eu = (x) => '€ ' + fmtNum(x, 2);
  rij('Verbruik (' + eenheid + ')', cK, pK, '', f2, f2);
  rij('Kosten (€)', cE, pE, '', eu, eu);
  if (meter === 'elec') {
    const cI = somVeld(cur, 'injEur'), pI = prev ? somVeld(prev, 'injEur') : null;
    const cIn = somVeld(cur, 'inj'), pIn = prev ? somVeld(prev, 'inj') : null;
    rij('Injectie (kWh)', cIn, pIn, 'ek-inj', f2, f2);
    rij('Injectievergoeding (−€)', cI, pI, 'ek-inj', (x) => '− € ' + fmtNum(x, 2), (x) => '− € ' + fmtNum(x, 2));
    rij('Netto elektriciteit (€)', somVeld(cur, 'netto'), prev ? somVeld(prev, 'netto') : null, 'ek-totaal', eu, eu);
  }
  tot.appendChild(tbl);
  tot.appendChild(el('div', 'hk-note', uitleg + ' Kosten zijn geraamd op de ingestelde tarieven.'));
  box.appendChild(tot);
  // Kwartierpieken (uit vermogensverloop) voor het gekozen venster
  const kw = el('section', 'card hk-kw');
  kw.appendChild(el('div', 'lbl', 'Kwartierpieken (geschat uit het vermogensverloop)'));
  const vanT = periode === 'vandaag' ? startOfToday() : periode === 'gisteren' ? startOfToday() - 864e5 : periode === 'week' ? Date.now() - 7 * 864e5 : periode === 'maand' ? new Date(vandaag.getFullYear(), vandaag.getMonth(), 1).getTime() : periode === 'jaar' ? new Date(vandaag.getFullYear(), 0, 1).getTime() : 0;
  const totT = periode === 'gisteren' ? startOfToday() : Date.now();
  const hVenster = { vandaag: 24, gisteren: 48, week: 168, maand: 720, jaar: 8760, alles: 8760 }[periode];
  const kq = periode === 'alles' ? { leeg: true } : ekKwartier(vanT, totT, hVenster);
  if (kq.laden) kw.appendChild(el('div', 'hk-note', 'Vermogensverloop laden…'));
  else if (kq.leeg || kq.piek === null) kw.appendChild(el('div', 'hk-note', 'Geen vermogensverloop voor deze periode; kwartierpieken niet te bepalen.'));
  else {
    const d = new Date(kq.piekT);
    kw.appendChild(el('div', 'hk-xv hk-kwv', fmtNum(kq.piek, 2) + ' kW'));
    kw.appendChild(el('div', 'hk-note', 'Hoogste kwartiergemiddelde op ' + d.toLocaleDateString('nl-BE') + ' om ' + d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) + ' · dekking vermogensdata ' + kq.dekking + '%. Het capaciteitstarief zelf wordt niet berekend; dit is de basis ervoor.'));
  }
  box.appendChild(kw);
  ekExtraStats(box);
}

function renderEnergyPage() {
  const box = document.getElementById('energypage');
  if (!box) return;
  box.replaceChildren();
  if (energyView === 'historiek') { renderHistoriekView(box); return; }
  const per = (ENERGY_PERIODS.find((p) => p[0] === energyRange) || [0, ''])[1];
  // Kop met periodekeuze
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Energie')); t.appendChild(el('div', 'lp-sub', 'Actueel vermogen (kW) en verbruik over de gekozen periode (kWh)')); head.appendChild(t);
  const range = el('div', 'cl-tabs en-periods');
  for (const [h, lab] of ENERGY_PERIODS) {
    const b = el('button', 'cl-tab' + (energyRange === h ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { energyRange = h; energyRequested = ''; requestEnergyHistory(); renderEnergyPage(); });
    range.appendChild(b);
  }
  const hb = el('button', 'cl-tab hk-open', 'Historiek & kosten'); hb.type = 'button'; hb.addEventListener('click', () => { energyView = 'historiek'; renderEnergyPage(); });
  head.appendChild(hb);
  head.appendChild(range);
  box.appendChild(head);
  // Periodetotalen (tegels) en grafieken gebruiken dezelfde meterberekening en afronding.
  const dImp = netVerbruik([EN.t1, EN.t2]);
  const dExp = netVerbruik([EN.p1, EN.p2]);
  const dGas = periodDelta(EN.gas);
  const dWater = periodDelta(EN.water);
  const meterSub = (v, u) => v !== null ? 'stand ' + fmtKwh(v) + ' ' + u : 'stand onbekend';
  const kpis = el('div', 'en-kpis');
  kpis.appendChild(kpiTile('Netafname', dImp !== null ? fmtKwh(dImp) : '–', 'kWh', per + ' · ' + meterSub(numState(EN.t1) !== null ? (numState(EN.t1) + (numState(EN.t2) || 0)) : null, 'kWh'), 'kpi-imp', 'plug'));
  kpis.appendChild(kpiTile('Teruglevering', dExp !== null ? fmtKwh(dExp) : '–', 'kWh', per + ' · ' + meterSub(numState(EN.p1) !== null ? (numState(EN.p1) + (numState(EN.p2) || 0)) : null, 'kWh'), 'kpi-exp', 'inject'));
  kpis.appendChild(kpiTile('Gasverbruik', dGas !== null ? fmtKwh(dGas) : '–', 'm³', per + ' · ' + meterSub(numState(EN.gas), 'm³'), 'kpi-gas', 'flame'));
  { const pk = EK_RANGE_KEY[energyRange]; const nv = kostenState && kostenState.rijen && pk ? kostenState.rijen.netto[pk] : null; kpis.appendChild(kpiTile('Netto kosten', nv === null || nv === undefined ? '–' : nv.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '€', per + ' · geraamd, na injectie', 'kpi-kosten', 'zap')); }
  kpis.appendChild(kpiTile('Waterverbruik', dWater !== null ? Math.round(dWater * 1000).toLocaleString('nl-BE') : '–', 'liter', per + ' · ' + meterSub(numState(EN.water), 'm³'), 'kpi-water', 'droplets'));
  box.appendChild(kpis);
  box.appendChild(kostenCard());
  // 1) Energiestromen over de volle breedte
  const mid = el('div', 'en-row2 en-wide');
  const sc = energyCardV3('Energiestromen en onderdelen', 'en-schema', 'zap');
  sc.appendChild(flowDiagramV3());
  mid.appendChild(sc);
  box.appendChild(mid);
  // 2) Grafieken: netafname (live aangevuld, zodat het schema en de grafiek dezelfde actuele waarde tonen) en teruglevering (eigen schaal)
  const w = energyWindow();
  const series = (ent) => {
    const pts = kwPts(ent, HIST[ent + '|' + energyRange]).slice();
    const live = sensorKw(ent);
    if (live.k === 'ok' && (!pts.length || Date.now() - pts[pts.length - 1][0] > 60e3)) pts.push([Date.now(), live.v]);
    return pts;
  };
  const ptsN = series(EN.vermogenNet), ptsI = series(EN.vermogenInj);
  const bot = el('div', 'en-bottom');
  const pc = energyCardV3('Netafname (kW)', 'en-power', 'zap');
  const peakPts = ptsN.filter((q) => q[0] >= w.t0 && q[0] <= w.t1);
  if (peakPts.length) pc.querySelector('.en-c3-head').appendChild(el('span', 'en-c3-peak', 'Piek ' + fmtKw(Math.max(...peakPts.map((q) => q[1]))) + ' kW'));
  const mkPc = (hh) => lineChart([{ pts: ptsN, cls: 'gold', name: 'Netafname' }], energyRange, { step: false, endLabel: true, h: hh, unit: ' kW', t0: w.t0, t1: w.t1 });
  let pcSvg = mkPc(300); pc.appendChild(pcSvg);
  const lg = el('div', 'cl-legend'); lg.appendChild(el('span', 'cl-lg gold', 'Netafname')); pc.appendChild(lg);
  bot.appendChild(pc);
  const tc = energyCardV3('Teruglevering (kW)', 'en-exp-chart', 'inject');
  const pe = ptsI.filter((q) => q[0] >= w.t0 && q[0] <= w.t1);
  if (pe.length) tc.querySelector('.en-c3-head').appendChild(el('span', 'en-c3-peak', 'Piek ' + fmtKw(Math.max(...pe.map((q) => q[1]))) + ' kW'));
  const mkTc = (hh) => lineChart([{ pts: ptsI, cls: 'green', name: 'Teruglevering' }], energyRange, { step: false, endLabel: true, h: hh, unit: ' kW', t0: w.t0, t1: w.t1 });
  let tcSvg = mkTc(300); tc.appendChild(tcSvg);
  const lgE = el('div', 'cl-legend'); lgE.appendChild(el('span', 'cl-lg green', 'Teruglevering')); tc.appendChild(lgE);
  bot.appendChild(tc);
  box.appendChild(bot);
  // Grafiek vult de resterende hoogte van het scherm; breedte bepaalt de viewBox-verhouding.
  const fitPc = () => { try { const headH = pc.querySelector('.en-c3-head').offsetHeight; const avail = (window.innerHeight - 32) - pc.getBoundingClientRect().top - headH - lg.offsetHeight - 52; const wdt = Math.max(300, pc.clientWidth - 48); const hh = Math.max(240, Math.min(640, Math.floor(avail * 760 / wdt))); pc.replaceChild(mkPc(hh), pcSvg); pcSvg = pc.querySelector('svg.cl-svg'); tc.replaceChild(mkTc(hh), tcSvg); tcSvg = tc.querySelector('svg.cl-svg'); } catch (e) { console.error(e); } };
  fitPc();
  // 3) Staafdiagrammen: gas, water, netafname en teruglevering per tijdvak
  const row5 = el('div', 'en-row5');
  const gC = energyCardV3('Gas (m³) per ' + energyGrain(), 'en-gas', 'flame');
  gC.appendChild(barChart(periodBars([EN.gas]), 'gas', 'm³'));
  row5.appendChild(gC);
  const wC = energyCardV3('Water (liter) per ' + energyGrain(), 'en-water', 'droplets');
  wC.appendChild(barChart(periodBars([EN.water]).map((it) => Object.assign({}, it, { value: it.value === null ? null : Math.round(it.value * 1000) })), 'water', 'l'));
  row5.appendChild(wC);
  const impC = energyCardV3('Netafname per ' + energyGrain() + ' (kWh)', 'en-imp-bars', 'plug');
  impC.appendChild(barChart(periodBarsSum(EN.t1, EN.t2), 'imp', 'kWh'));
  row5.appendChild(impC);
  const expC = energyCardV3('Teruglevering per ' + energyGrain() + ' (kWh)', 'en-exp-bars', 'inject');
  expC.appendChild(barChart(periodBarsSum(EN.p1, EN.p2), 'exp', 'kWh'));
  row5.appendChild(expC);
  box.appendChild(row5);
}

// ---------- Voertuigen (detailpagina, fase 4) ----------
const VEH_ORDER = ['bmw', 'volvo'];
const VEH_DEF = {
  bmw: { name: 'BMW iX M70', img: 'vehicles/bmw_ix_m70.png', bat: () => roles.bmw_battery, range: () => roles.bmw_range, charge: () => roles.bmw_charge_status, plug: () => roles.bmw_plug, power: () => null, eta: () => null },
  volvo: { name: 'Volvo EX40', img: 'vehicles/volvo_ex40.png', bat: () => E.volvoBat, range: () => E.volvoRange, charge: () => E.volvoCharge, plug: () => E.volvoConn, power: () => E.volvoPower, eta: () => E.volvoEta },
};
let vehRange = 24;
let vehRequested = '';
function requestVehicleHistory() {
  const key = String(vehRange);
  if (vehRequested === key) return;
  vehRequested = key;
  for (const k of VEH_ORDER) { const b = VEH_DEF[k].bat(); if (b) send({ type: 'history', entity: b, hours: vehRange }); }
  const vp = VEH_DEF.volvo.power(); if (vp) send({ type: 'history', entity: vp, hours: 168 });
}
// Laadsessies uit het vermogen: een sessie loopt zolang het vermogen boven 50 W blijft; energie via tijdsintegratie.
function chargeSessions(pts) {
  const out = []; let cur = null;
  for (let i = 0; i < pts.length; i++) {
    const [t, p] = pts[i];
    if (p > 50) {
      if (!cur) cur = { start: t, end: t, kwh: 0, peak: p };
      else { const dt = Math.max(0, t - cur.end) / 3600000; cur.kwh += (p / 1000) * dt; cur.end = t; cur.peak = Math.max(cur.peak, p); }
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter((s) => s.kwh > 0.1 && s.end - s.start >= 5 * 60 * 1000).reverse();
}
function fmtDur(ms) { const m = Math.round(ms / 60000); return Math.floor(m / 60) + ' u ' + String(m % 60).padStart(2, '0') + ' min'; }
// Bevestiging voor gevoelige acties; de actie gebeurt pas na "Bevestigen".
function askConfirm(title, text, onOk) {
  const main = document.querySelector('.main');
  document.querySelectorAll('.veh-confirm').forEach((n) => n.remove());
  const dlg = el('div', 'lp-dlg veh-confirm');
  const panel = el('div', 'lp-dlg-panel veh-cpanel');
  panel.appendChild(el('h3', null, title));
  panel.appendChild(el('p', 'veh-ctext', text));
  const row = el('div', 'veh-cbtns');
  const no = el('button', 'lp-chip', 'Annuleren'); no.type = 'button';
  no.addEventListener('click', () => dlg.remove());
  const yes = el('button', 'lp-chip on', 'Bevestigen'); yes.type = 'button';
  yes.addEventListener('click', () => { dlg.remove(); onOk(); });
  row.appendChild(no); row.appendChild(yes); panel.appendChild(row);
  dlg.appendChild(panel); main.appendChild(dlg);
}
function plugNl(v) { const m = { connected: 'Aangesloten', disconnected: 'Niet aangesloten', on: 'Aangesloten', off: 'Niet aangesloten' }; return m[String(v).toLowerCase()] || nlState(v); }
function nlState(v) { const map = { locked: 'Vergrendeld', unlocked: 'Ontgrendeld', open: 'Open', closed: 'Dicht', on: 'Aan', off: 'Uit', unknown: 'Onbekend' }; return map[v] || capFirst(v); }
// Bediening alleen als de koppeling in de opties staat.
function vehicleControls(k) {
  const box = el('div', 'veh-ctrl');
  box.appendChild(el('div', 'lbl', 'Bediening'));
  const ex = vehicles && vehicles[k + '.klimaat'], exL = vehicles && vehicles[k + '.laden'], exS = vehicles && vehicles[k + '.slot'];
  const row = el('div', 'veh-btns');
  if (ex && bedienOn('klimaat')) {
    const b = el('button', 'veh-act', 'Klimaat vooraf starten'); b.type = 'button'; b.prepend(icon('thermometer'));
    b.addEventListener('click', () => askConfirm('Klimaat starten?', 'Het voertuig start de klimaatregeling. Bevestig om door te gaan.', () => send({ type: 'call_service', entity_id: ex, service: 'button.press' })));
    row.appendChild(b);
  }
  if (exL) {
    const s = st(exL); const on = !!(s && s.state === 'on');
    const b = el('button', 'veh-act', on ? 'Laden stoppen' : 'Laden starten'); b.type = 'button';
    b.addEventListener('click', () => askConfirm(on ? 'Laden stoppen?' : 'Laden starten?', 'Bevestig om het laden te wijzigen.', () => send({ type: 'call_service', entity_id: exL, service: on ? 'switch.turn_off' : 'switch.turn_on' })));
    row.appendChild(b);
  }
  if (exS && bedienOn('slot')) {
    const sSl = st(exS); const lockedNow = !!(sSl && sSl.state === 'locked' && !isStale(exS, 30));
    const b = el('button', 'veh-act' + (lockedNow ? ' done' : ''), lockedNow ? 'Vergrendeld' : 'Vergrendelen'); b.type = 'button'; b.prepend(icon('lock')); b.disabled = lockedNow;
    b.addEventListener('click', () => askConfirm('Voertuig vergrendelen?', 'Het voertuig wordt vergrendeld. Ontgrendelen is niet via het dashboard mogelijk.', () => send({ type: 'call_service', entity_id: exS, service: 'lock.lock' })));
    row.appendChild(b);
  }
  box.appendChild(row);
  if (!ex && !exL && !exS) return null;
  return box;
}
function vehicleCard(k) {
  const d = VEH_DEF[k];
  const card = el('section', 'card veh-card');
  const bS = d.bat() ? st(d.bat()) : null, rS = d.range() ? st(d.range()) : null, cS = d.charge() ? st(d.charge()) : null;
  const pS = d.plug() ? st(d.plug()) : null, pwS = d.power() ? st(d.power()) : null, eS = d.eta() ? st(d.eta()) : null;
  const head = el('div', 'veh-head');
  head.appendChild(el('div', 'veh-name', d.name));
  if (cS && !unavailable(cS)) head.appendChild(el('span', 'cl-chip' + (/charg|laad/i.test(cS.state) && !/nocharg/i.test(cS.state) ? ' warm' : ''), statusNl(cS.state)));
  card.appendChild(head);
  const pic = el('div', 'veh-pic'); const im = document.createElement('img'); im.src = d.img; im.alt = d.name; pic.appendChild(im); card.appendChild(pic);
  const bat = bS && !unavailable(bS) && num(bS.state) !== null ? num(bS.state) : null;
  const big = el('div', 'veh-bat');
  big.appendChild(el('span', 'veh-pct ' + batClass(bat), bat !== null ? fmt0(bat) + '%' : '–'));
  big.appendChild(el('span', 'veh-rng', rS && !unavailable(rS) && num(rS.state) !== null ? fmt0(num(rS.state)) + ' km' : '– km'));
  card.appendChild(big);
  const barLvl = bat === null ? 'none' : batClass(bat);
  const bar = el('div', 'bat vbar ' + barLvl); const fill = document.createElement('i'); fill.style.width = (bat !== null ? Math.max(0, Math.min(100, bat)) : 0) + '%'; bar.appendChild(fill); card.appendChild(bar);
  const facts = el('div', 'veh-facts');
  const pw = pwS && !unavailable(pwS) && num(pwS.state) !== null ? num(pwS.state) / 1000 : null;
  // Vaste rijen voor beide voertuigen (zelfde volgorde, horizontaal uitgelijnd).
  const kmS = k === 'bmw' ? (roles.bmw_km ? st(roles.bmw_km) : null) : (vehicles['volvo.km'] ? st(vehicles['volvo.km']) : null);
  const kmN = kmS && !unavailable(kmS) && num(kmS.state) !== null ? num(kmS.state) : null;
  const drs = k === 'volvo' ? volvoDoors() : { known: false, open: [] };
  facts.appendChild(energyRow('Laadvermogen', pw !== null ? fmtKw(pw) + ' kW' : '–', ''));
  facts.appendChild(energyRow('Laadkabel', pS && !unavailable(pS) ? plugNl(pS.state) : '–', ''));
  // Resterende laadtijd en verwacht einduur alleen tijdens het laden.
  if (pw !== null && pw > 0.05 && eS && !unavailable(eS) && num(eS.state) !== null) {
    const mins = num(eS.state); const end = new Date(Date.now() + mins * 60000);
    facts.appendChild(energyRow('Laadtijd', fmt0(mins) + ' min · klaar om ' + end.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }), ''));
  }
  facts.appendChild(energyRow('Kilometerstand', kmN !== null ? kmN.toLocaleString('nl-BE') + ' km' : '–', ''));
  { const dR = energyRow('Deuren', drs.known ? (drs.open.length ? 'Open: ' + drs.open.join(', ') : 'Alle dicht') : '–', ''); if (drs.open.length) { dR.classList.add('veh-warn'); dR.prepend(icon('alert')); } facts.appendChild(dR); }
  if (k === 'volvo') {
    const ach = vehicles['volvo.achterklep'] ? st(vehicles['volvo.achterklep']) : null;
    if (ach && !unavailable(ach)) { const open = ach.state === 'on'; const r = energyRow('Achterklep', open ? 'Open' : 'Dicht', ''); if (open) { r.classList.add('veh-warn'); r.prepend(icon('alert')); } facts.appendChild(r); }
    const sl = vehicles['volvo.slot'] ? st(vehicles['volvo.slot']) : null;
    if (sl && !unavailable(sl)) { const un = sl.state === 'unlocked'; const r = energyRow('Slot', un ? 'Ontgrendeld' : 'Vergrendeld', ''); if (un) { r.classList.add('veh-warn'); r.prepend(icon('unlock')); } facts.appendChild(r); }
  }
  card.appendChild(facts);
  const ctrl = vehicleControls(k);
  if (ctrl) card.appendChild(ctrl);
  // Laatste update van de batterijmeting.
  const lastU = bS && bS.last_updated ? new Date(bS.last_updated) : null;
  const staleBat = d.bat() ? isStale(d.bat(), 30) : null;
  if (lastU && !isNaN(lastU)) card.appendChild(el('div', 'veh-upd' + (staleBat ? ' stale' : ''), (staleBat ? 'Verouderd · ' : '') + 'Laatst bijgewerkt ' + lastU.toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
  return card;
}
// Compacte laadpalentegel: status, laadvermogen, sessies en geladen energie (7 dagen).
// Eén lijst met laadsessies: Plugchoice (exact) eerst; Volvo-schattingen die overlappen worden weggelaten.
function homeSessions() {
  const out = [];
  const ls = st(E.laatsteSessie); const la = ls && ls.attrs ? ls.attrs : null;
  let win = null;
  if (ls && !unavailable(ls) && num(ls.state) !== null && la && la.started_at && la.stopped_at) {
    const s0 = Date.parse(la.started_at), e0 = Date.parse(la.stopped_at);
    if (Number.isFinite(s0) && Number.isFinite(e0)) { out.push({ start: s0, end: e0, kwh: num(ls.state), src: 'Plugchoice' }); win = [s0 - 30 * 60e3, e0 + 30 * 60e3]; }
  }
  for (const s of chargeSessions(Array.isArray(HIST[E.volvoPower + '|168']) ? HIST[E.volvoPower + '|168'] : [])) {
    if (win && s.start >= win[0] && s.start <= win[1]) continue;
    out.push({ start: s.start, end: s.end, kwh: s.kwh, src: 'Volvo (schatting)' });
  }
  return out.sort((x, y) => y.start - x.start);
}
function laadpaalCard() {
  const c = el('section', 'card lp-card');
  const top = el('div', 'lp-card-top');
  top.appendChild(el('div', 'lbl', 'Laadpaal'));
  const ps = st(E.laadpaal);
  c.appendChild(top);
  const pwS = st(E.volvoPower);
  const pw = pwS && !unavailable(pwS) && num(pwS.state) !== null ? num(pwS.state) / 1000 : null;
  const sess7 = homeSessions().filter((q) => q.start >= Date.now() - 7 * 86400e3);
  const kwh7 = sess7.reduce((x, q) => x + (q.kwh || 0), 0);
  const kpis = el('div', 'en-kpis lp-kpis');
  kpis.appendChild(kpiTile('Status', ps && !unavailable(ps) ? statusNl(ps.state) : 'Niet gekoppeld', '', '', 'kpi-status', 'plug'));
  kpis.appendChild(kpiTile('Laadvermogen', pw !== null ? fmtKw(pw) : '–', pw !== null ? 'kW' : '', 'actueel', 'kpi-imp', 'zap'));
  kpis.appendChild(kpiTile('Laadsessies', String(sess7.length), '', '7 dagen', 'kpi-gas', 'clock'));
  kpis.appendChild(kpiTile('Geladen energie', sess7.length ? fmtKwh(kwh7) : '–', sess7.length ? 'kWh' : '', '7 dagen', 'kpi-exp', 'flame'));
  const facts = kpis;
  c.appendChild(facts);
  return c;
}
const STOP_NL = { EVDisconnected: 'Voertuig losgekoppeld', Local: 'Lokaal gestopt', Remote: 'Op afstand gestopt', EmergencyStop: 'Noodstop', PowerLoss: 'Stroomuitval' };
function batteryRow() {
  const wrap = el('div', 'veh-batrow');
  const rh = el('div', 'cl-rhead'); rh.appendChild(el('span', 'cl-rtitle', 'Batterij'));
  const tabs = el('div', 'cl-tabs');
  for (const [h, lab] of [[24, '24 uur'], [168, '7 dagen']]) {
    const b = el('button', 'cl-tab' + (vehRange === h ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { vehRange = h; vehRequested = ''; requestVehicleHistory(); renderVehicles(); });
    tabs.appendChild(b);
  }
  rh.appendChild(tabs); wrap.appendChild(rh);
  const pair = el('div', 'veh-batpair');
  for (const k of VEH_ORDER) {
    const d = VEH_DEF[k];
    const c = el('section', 'card veh-batcard'); c.appendChild(el('div', 'lbl', d.name + ' · batterijpercentage'));
    const bh = d.bat() ? HIST[d.bat() + '|' + vehRange] : null;
    if (Array.isArray(bh) && bh.length > 1) c.appendChild(lineChart([{ pts: bh, cls: 'gold' }], vehRange, { unit: '%', h: 250, range: { lo: 0, hi: 100 }, ticks: [0, 25, 50, 75, 100], step: true, gap: 24 * 3600e3 }));
    else c.appendChild(el('div', 'note', 'Batterijgeschiedenis verschijnt na enkele uren.'));
    pair.appendChild(c);
  }
  wrap.appendChild(pair);
  return wrap;
}
function historyCard() {
  const c = el('section', 'card veh-histcard'); c.appendChild(el('div', 'lbl', 'Laadhistoriek (7 dagen)'));
  const sess = homeSessions().filter((q) => q.start >= Date.now() - 7 * 86400e3);
  if (!sess.length) { c.appendChild(el('div', 'note', 'Geen laadsessies gevonden in de afgelopen 7 dagen.')); return c; }
  const tbl = el('div', 'veh-tbl');
  const hd = el('div', 'veh-tr veh-th'); for (const t of ['Datum', 'kWh', 'Laadduur', 'Bron']) hd.appendChild(el('span', null, t)); tbl.appendChild(hd);
  for (const q of sess.slice(0, 8)) {
    const r = el('div', 'veh-tr');
    r.appendChild(el('span', null, new Date(q.start).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
    r.appendChild(el('span', null, fmtKwh(q.kwh))); r.appendChild(el('span', null, fmtDur(q.end - q.start))); r.appendChild(el('span', null, q.src));
    tbl.appendChild(r);
  }
  c.appendChild(tbl);
  return c;
}
function renderVehicles() {
  const box = document.getElementById('carpage');
  if (!box) return;
  box.replaceChildren();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Voertuigen')); t.appendChild(el('div', 'lp-sub', 'BMW iX M70 en Volvo EX40')); head.appendChild(t);
  box.appendChild(head);
  const row = el('div', 'veh-row');
  for (const k of VEH_ORDER) row.appendChild(vehicleCard(k));
  box.appendChild(row);
  box.appendChild(laadpaalCard());
  box.appendChild(batteryRow());
  box.appendChild(historyCard());
}

// ---------- Muziek (detailpagina, fase 5) ----------
const MUSIC_DEFAULT = 'media_player.woonkamer_woonkamer';
const SPOTIFY = 'media_player.spotify_tom_muys';
let musicSel = MUSIC_DEFAULT;
function speakerList() {
  const out = (speakers || []).slice();
  if (!out.some((s) => s.id === MUSIC_DEFAULT)) out.unshift({ id: MUSIC_DEFAULT, room: 'Woonkamer' });
  return out.filter((s) => st(s.id));
}
function musicStateNl(s) { const m = { playing: 'Speelt', paused: 'Gepauzeerd', idle: 'Inactief', off: 'Uit', standby: 'Stand-by', on: 'Aan', buffering: 'Laadt' }; return m[s] || capFirst(s || '–'); }
function artUrl(id) { const dir = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1); return dir + 'media/art?e=' + encodeURIComponent(id) + '&t=' + Math.floor(Date.now() / 60000); }
function mediaCmd(id, service, extra) { send(Object.assign({ type: 'call_service', entity_id: id, service }, extra || {})); }
function fmtMin(sec) { if (!Number.isFinite(sec)) return '–'; const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return m + ':' + String(s).padStart(2, '0'); }
let nowEnt = null; // welke speler de centrale kaart bestuurt (ruimte of Spotify)
function nowTarget() { return nowEnt || musicSel; }
// Afspeelknop reageert meteen: de verwachte status wordt getoond tot Home Assistant die bevestigt (of na 4 seconden).
const optPlay = {};
function playingNow(id, s) {
  const real = !!(s && s.state === 'playing');
  const o = optPlay[id];
  if (!o) return real;
  if (real === o.playing || Date.now() >= o.until) { delete optPlay[id]; return real; }
  return o.playing;
}
function togglePlay(id, s) {
  const cur = playingNow(id, s);
  optPlay[id] = { playing: !cur, until: Date.now() + 4000 };
  mediaCmd(id, cur ? 'media_player.media_pause' : 'media_player.media_play');
  renderMusic();
  setTimeout(() => { if (optPlay[id] && Date.now() >= optPlay[id].until) renderMusic(); }, 4100);
}
function nowPlayingCard(id) {
  const s = st(id); const a = (s && s.attrs) || {};
  const card = el('section', 'card mu-now');
  const top = el('div', 'mu-top');
  top.appendChild(el('div', 'lbl', 'Nu speelt'));
  const tgl = el('div', 'cl-tabs');
  for (const [ent, lab] of [[musicSel, 'Ruimte'], [SPOTIFY, 'Spotify']]) {
    const b = el('button', 'cl-tab' + (id === ent ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { nowEnt = ent; renderMusic(); });
    tgl.appendChild(b);
  }
  top.appendChild(tgl);
  top.appendChild(el('span', 'cl-chip' + (s && s.state === 'playing' ? ' warm' : ''), musicStateNl(s && s.state)));
  card.appendChild(top);
  const body = el('div', 'mu-body');
  const art = el('div', 'mu-art');
  const im = document.createElement('img'); im.alt = ''; im.src = artUrl(id);
  im.onerror = () => { im.hidden = true; art.appendChild(el('div', 'mu-noart', '♪')); };
  if (a.source === 'TV') { art.appendChild(icon('tv', 'mu-tvico')); }
  art.appendChild(im);
  body.appendChild(art);
  const meta = el('div', 'mu-meta');
  meta.appendChild(el('div', 'mu-title', a.media_title || 'Niets geselecteerd'));
  meta.appendChild(el('div', 'mu-artist', a.media_artist || '–'));
  if (a.media_album_name) meta.appendChild(el('div', 'mu-album', a.media_album_name));
  const dur = Number(a.media_duration), pos = Number(a.media_position);
  if (Number.isFinite(dur) && dur > 0 && Number.isFinite(pos)) {
    const bar = el('div', 'mu-prog'); const f = document.createElement('i'); f.style.width = Math.min(100, pos / dur * 100) + '%'; bar.appendChild(f); meta.appendChild(bar);
    meta.appendChild(el('div', 'mu-times', fmtMin(pos) + ' / ' + fmtMin(dur)));
  }
  body.appendChild(meta);
  card.appendChild(body);
  const ctl = el('div', 'mu-ctl');
  const prev = el('button', 'mu-btn', '⏮'); prev.type = 'button'; prev.setAttribute('aria-label', 'Vorige');
  prev.addEventListener('click', () => mediaCmd(id, 'media_player.media_previous_track'));
  const playing = playingNow(id, s);
  const play = el('button', 'mu-btn big' + (optPlay[id] ? ' pending' : ''), playing ? '⏸' : '▶'); play.type = 'button'; play.setAttribute('aria-label', playing ? 'Pauzeer' : 'Speel af');
  play.addEventListener('click', () => togglePlay(id, s));
  const next = el('button', 'mu-btn', '⏭'); next.type = 'button'; next.setAttribute('aria-label', 'Volgende');
  next.addEventListener('click', () => mediaCmd(id, 'media_player.media_next_track'));
  ctl.appendChild(prev); ctl.appendChild(play); ctl.appendChild(next);
  card.appendChild(ctl);
  card.classList.toggle('is-tv', a.source === 'TV');
  card.classList.toggle('is-playing', playingNow(id, s));
  card.classList.toggle('is-spotify', a.source === 'Spotify');
  const sec = el('div', 'mu-ctl2');
  const shB = el('button', 'mu-mode' + (a.shuffle ? ' on' : '')); shB.type = 'button'; shB.setAttribute('aria-label', 'Willekeurig'); shB.appendChild(icon('shuffle'));
  shB.addEventListener('click', () => mediaCmd(id, 'media_player.shuffle_set', { data: { shuffle: !a.shuffle } }));
  const rp = a.repeat || 'off';
  const rpB = el('button', 'mu-mode' + (rp !== 'off' ? ' on' : '')); rpB.type = 'button'; rpB.setAttribute('aria-label', 'Herhalen'); rpB.appendChild(icon('repeat'));
  if (rp === 'one') rpB.appendChild(el('span', 'mu-rep1', '1'));
  rpB.addEventListener('click', () => mediaCmd(id, 'media_player.repeat_set', { data: { repeat: rp === 'off' ? 'all' : (rp === 'all' ? 'one' : 'off') } }));
  sec.appendChild(shB); sec.appendChild(rpB); card.appendChild(sec);
  const vol = num(a.volume_level) !== null ? Math.round(num(a.volume_level) * 100) : 30;
  // Bronkeuze (tv, Spotify, radio): alleen de bronnen die de speaker zelf aanbiedt.
  const srcs = Array.isArray(a.source_list) ? a.source_list : [];
  if (srcs.length) {
    card.appendChild(el('div', 'mu-srclbl', 'Muziekbron'));
    card.appendChild(segmented(srcs.map((x) => [x, x]), a.source || null, (x) => mediaCmd(id, 'media_player.select_source', { data: { source: x } }), 'Muziekbron'));
  }
  card.appendChild(lightSlider('Geluid', 0, 100, vol, (v) => mediaCmd(id, 'media_player.volume_set', { data: { volume_level: v / 100 } }), '%', 'lp-slider mu-vol'));
  return card;
}
function speakerCard(sp) {
  const s = st(sp.id); const a = (s && s.attrs) || {};
  const sel = sp.id === musicSel;
  const card = el('div', 'mu-spk' + (sel ? ' sel' : '') + (s && s.state === 'playing' ? ' on' : ''));
  card.addEventListener('click', (e) => { if (e.target.closest('button,input,label')) return; musicSel = sp.id; renderMusic(); });
  const head = el('div', 'mu-spk-head');
  head.appendChild(el('div', 'mu-spk-name', sp.room));
  head.appendChild(el('span', 'mu-spk-state', musicStateNl(s && s.state)));
  card.appendChild(head);
  if (a.media_title) card.appendChild(el('div', 'mu-spk-now', a.media_title));
  const row = el('div', 'mu-spk-row');
  const pp = el('button', 'mu-mini' + (optPlay[sp.id] ? ' pending' : ''), playingNow(sp.id, s) ? '⏸' : '▶'); pp.type = 'button'; pp.setAttribute('aria-label', 'Afspelen of pauzeren');
  pp.addEventListener('click', () => togglePlay(sp.id, s));
  row.appendChild(pp);
  const vol = num(a.volume_level) !== null ? Math.round(num(a.volume_level) * 100) : 30;
  row.appendChild(lightSlider('', 0, 100, vol, (v) => mediaCmd(sp.id, 'media_player.volume_set', { data: { volume_level: v / 100 } }), '%', 'lp-slider mu-vol-sm'));
  card.appendChild(row);
  // groeperen: alleen binnen het geselecteerde speaker-groep (master)
  const master = st(musicSel); const members = (master && master.attrs && Array.isArray(master.attrs.group_members)) ? master.attrs.group_members : [];
  if (sp.id !== musicSel) {
    const inGroup = members.includes(sp.id);
    const g = el('button', 'mu-grp' + (inGroup ? ' on' : '')); g.type = 'button'; g.setAttribute('aria-label', inGroup ? 'Ontkoppelen' : 'Groeperen'); g.title = inGroup ? 'Ontkoppelen' : 'Groeperen'; g.appendChild(icon(inGroup ? 'unlink' : 'link'));
    g.addEventListener('click', () => inGroup ? mediaCmd(sp.id, 'media_player.unjoin') : mediaCmd(musicSel, 'media_player.join', { data: { group_members: [sp.id] } }));
    row.appendChild(g);
  }
  return card;
}
// Bladeren (favorieten, afspeellijsten, radio) via de mediabron van een speaker of Spotify.
const BROWSE = { entity: '', stack: [], items: null, title: '', err: '' };
function browseEntity() { return nowTarget(); }
function requestBrowse(id, ctype) { send({ type: 'browse', entity: browseEntity(), id: id || '', ctype: ctype || '' }); }
function requestBrowseRoot() { BROWSE.stack = []; BROWSE.items = null; BROWSE.err = ''; requestBrowse(''); }
function onBrowse(m) {
  if (m.entity !== browseEntity()) return;
  if (m.error) { BROWSE.err = 'Bladeren is nu niet beschikbaar.'; BROWSE.items = null; }
  else { BROWSE.err = ''; BROWSE.items = Array.isArray(m.items) ? m.items : []; BROWSE.title = m.title || ''; }
  if (currentPage === 'music') renderMusic();
}
function browseCard() {
  const c = el('section', 'card mu-browse');
  const top = el('div', 'mu-br-top');
  top.appendChild(el('div', 'lbl', 'Bladeren'));
  c.appendChild(top);
  if (BROWSE.stack.length) {
    const back = el('button', 'mu-br-back', '← Terug'); back.type = 'button';
    back.addEventListener('click', () => { BROWSE.stack.pop(); const prev = BROWSE.stack[BROWSE.stack.length - 1]; BROWSE.items = null; if (prev) requestBrowse(prev.id, prev.ctype); else requestBrowseRoot(); renderMusic(); });
    c.appendChild(back);
  }
  if (BROWSE.err) { c.appendChild(el('div', 'note', BROWSE.err)); return c; }
  if (!BROWSE.items) { c.appendChild(el('div', 'note', 'Laden…')); return c; }
  if (!BROWSE.items.length) { c.appendChild(el('div', 'note', 'Niets gevonden in dit onderdeel.')); return c; }
  const grid = el('div', 'mu-br-grid');
  for (const it of BROWSE.items) {
    const b = el('button', 'mu-br-item', it.title || '(zonder titel)'); b.type = 'button';
    if (it.img) { const dir = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1); const im = document.createElement('img'); im.className = 'mu-br-cover'; im.alt = ''; im.src = dir + 'ma/img?u=' + encodeURIComponent(it.img); im.onerror = () => { im.hidden = true; }; b.prepend(im); }
    b.setAttribute('aria-label', it.expand ? it.title + ', openen' : it.title + ', afspelen');
    b.addEventListener('click', () => {
      if (it.expand) { BROWSE.stack.push({ id: it.id, ctype: it.ctype }); requestBrowse(it.id, it.ctype); BROWSE.items = null; renderMusic(); }
      else if (it.play) mediaCmd(browseEntity(), 'media_player.play_media', { data: { media_content_id: it.id, media_content_type: it.ctype } });
    });
    grid.appendChild(b);
  }
  c.appendChild(grid);
  return c;
}
// Artiest zoeken (Music Assistant via Home Assistant), ruimte kiezen, afspelen en volume per ruimte.
const maState = { query: '', results: [], loading: false, error: '', room: 'media_player.woonkamer', status: '', kind: 'artist' };
const MA_KINDS_NL = [['artist', 'Artiest'], ['track', 'Nummer'], ['album', 'Album'], ['playlist', 'Playlist'], ['radio', 'Radio']];
const MA_ROOMS = [['media_player.woonkamer', 'Woonkamer'], ['media_player.keuken', 'Keuken'], ['media_player.gang', 'Gang'], ['media_player.badkamer', 'Badkamer']];
function roomName(id) { const r = MA_ROOMS.find((x) => x[0] === id); return r ? r[1] : id; }
function onMaMsg(m) {
  if (m.type === 'ma_search') {
    maState.loading = false;
    if (m.error) { maState.error = m.error; maState.results = []; }
    else { maState.results = m.results || []; maState.error = maState.results.length ? '' : 'Geen artiesten gevonden.'; }
  }
  if (m.type === 'ma_play') maState.status = m.error ? m.error : 'Speelt af in ' + roomName(m.player) + '.';
  if (currentPage === 'music') renderMusic();
}
function maSearchCard() {
  const c = el('section', 'card ma-card');
  c.appendChild(el('div', 'lbl', 'Zoeken en afspelen'));
  const row = el('div', 'ma-row');
  const inp = document.createElement('input'); inp.type = 'search'; inp.placeholder = 'Artiest, bv. Queen'; inp.className = 'ma-input'; inp.value = maState.query;
  const doSearch = () => {
    const q = inp.value.trim();
    if (q.length < 2) { maState.error = 'Zoek op minimaal 2 tekens.'; renderMusic(); return; }
    maState.query = q; maState.loading = true; maState.error = ''; maState.results = [];
    send({ type: 'ma_search', query: q, kind: maState.kind }); renderMusic();
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
  const btn = el('button', 'mu-btn ma-go', 'Zoek'); btn.type = 'button'; btn.addEventListener('click', doSearch);
  row.appendChild(inp); row.appendChild(btn); c.appendChild(row);
  const kinds = el('div', 'ma-rooms');
  for (const [k, lab] of MA_KINDS_NL) {
    const b = el('button', 'cl-tab' + (maState.kind === k ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { maState.kind = k; maState.results = []; renderMusic(); });
    kinds.appendChild(b);
  }
  c.appendChild(kinds);
  const sel = document.createElement('select'); sel.className = 'ma-room-select'; sel.setAttribute('aria-label', 'Ruimte');
  for (const [id, lab] of MA_ROOMS) { const o = document.createElement('option'); o.value = id; o.textContent = lab; if (id === maState.room) o.selected = true; sel.appendChild(o); }
  sel.addEventListener('change', () => { maState.room = sel.value; renderMusic(); });
  row.appendChild(sel);
  if (maState.loading) c.appendChild(el('div', 'note', 'Zoeken…'));
  if (maState.error) c.appendChild(el('div', 'note', maState.error));
  if (maState.results.length) {
    const list = el('div', 'ma-list');
    for (const r of maState.results) {
      const item = el('div', 'ma-item');
      if (r.image) { const dir = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1); const im = document.createElement('img'); im.className = 'ma-cover'; im.alt = ''; im.src = dir + 'ma/img?u=' + encodeURIComponent(r.image); im.onerror = () => { im.hidden = true; }; item.appendChild(im); }
      item.appendChild(el('span', 'ma-name', r.name));
      const play = el('button', 'mu-btn ma-play', 'Afspelen in ' + roomName(maState.room)); play.type = 'button';
      play.addEventListener('click', () => { maState.status = 'Bezig met starten…'; send({ type: 'ma_play', player: maState.room, uri: r.uri, kind: maState.kind }); renderMusic(); });
      item.appendChild(play); list.appendChild(item);
    }
    c.appendChild(list);
  }
  if (maState.status) c.appendChild(el('div', 'note', maState.status));
  return c;
}
function renderMusic() {
  const box = document.getElementById('musicpage');
  if (!box || lightsDragging) return;
  box.replaceChildren();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Muziek')); t.appendChild(el('div', 'lp-sub', 'Sonos en Spotify')); head.appendChild(t);
  box.appendChild(head);
  box.appendChild(maSearchCard());
  const row = el('div', 'mu-row');
  row.appendChild(nowPlayingCard(nowTarget()));
  const rooms = el('section', 'card mu-rooms');
  rooms.appendChild(el('div', 'lbl', 'Ruimtes'));
  { const mS = st(musicSel); const mem = mS && mS.attrs && Array.isArray(mS.attrs.group_members) ? mS.attrs.group_members : []; if (mem.length > 1) { const mv = mS.attrs && num(mS.attrs.volume_level) !== null ? Math.round(num(mS.attrs.volume_level) * 100) : 30; rooms.appendChild(lightSlider('Groepsvolume', 0, 100, mv, (v) => mediaCmd(musicSel, 'media_player.volume_set', { data: { volume_level: v / 100 } }), '%', 'lp-slider mu-vol-sm')); } }
  const grid = el('div', 'mu-grid');
  for (const sp of speakerList()) grid.appendChild(speakerCard(sp));
  rooms.appendChild(grid);
  row.appendChild(rooms);
  box.appendChild(row);
}

// ---------- Tuin (detailpagina, fase 6) ----------
const GM = E.mower, GB = E.mowerBat;
const GM_NL = { mowing: 'Maait', docked: 'In laadstation', returning: 'Keert terug', paused: 'Gepauzeerd', error: 'Storing', idle: 'Inactief', charging: 'Laadt' };
let gardenRequested = false;
let gardenRange = 168; // uren: 168 = 7 dagen, 720 = 30 dagen, 2160 = 90 dagen (seizoen)
let gardenStatsRequested = false;
function requestGardenHistory() {
  if (gardenRequested === gardenRange) return;
  gardenRequested = gardenRange;
  send({ type: 'history', entity: GM, hours: gardenRange });
  if (!gardenStatsRequested) { gardenStatsRequested = true; send({ type: 'stats', entity: E.mowerTotal, hours: 2160, period: 'day' }); }
}
const GARDEN_RANGES = [[168, '7 dagen'], [720, '30 dagen'], [2160, '90 dagen']];
// Maaisessies uit de statusgeschiedenis: van "maait" tot de volgende statuswijziging.
function mowSessions(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const [t, s] = pts[i];
    if (s !== 'mowing') continue;
    const end = i + 1 < pts.length ? pts[i + 1][0] : t;
    out.push({ start: t, end });
  }
  return out;
}
function gardenWeather() {
  const days = Array.isArray(forecast) ? forecast : [];
  const w = st(E.weather);
  return { temp: w && num(w.attrs && w.attrs.temperature) !== null ? num(w.attrs.temperature) : null, hum: w && num(w.attrs && w.attrs.humidity) !== null ? num(w.attrs.humidity) : null, d0: days[0] || null, d1: days[1] || null, days };
}
// Weerregel met icoon (temperatuur, neerslag, luchtvochtigheid, wind).
const WX_ICON = { 'Buitentemperatuur': 'thermometer', 'Luchtvochtigheid': 'droplets', 'Neerslag vandaag': 'cloud-rain', 'Neerslag morgen': 'cloud-rain', 'Wind vandaag': 'wind' };
function wxRow(lab, val) { const r = energyRow(lab, val, ''); if (WX_ICON[lab]) r.prepend(icon(WX_ICON[lab])); return r; }
function frostRow(frost, text) { const d = el('div', 'gd-frost' + (frost ? ' on' : ''), text); d.prepend(icon('snowflake')); return d; }
// ---------- Tuin: grasrobot, maaigeschiedenis, weekverwachting en bediening ----------
const GARDEN_CONDITION_NL = { sunny: 'Zonnig', clear: 'Helder', 'clear-night': 'Helder', partlycloudy: 'Half bewolkt', cloudy: 'Bewolkt', fog: 'Mist', rainy: 'Regen', pouring: 'Hevige regen', 'lightning-rainy': 'Onweer', lightning: 'Onweer', hail: 'Hagel', snowy: 'Sneeuw', 'snowy-rainy': 'Natte sneeuw', windy: 'Winderig', exceptional: 'Uitzonderlijk' };
const GARDEN_CONDITION_ICON = { sunny: 'sun', clear: 'sun', 'clear-night': 'sun', partlycloudy: 'cloud-sun', cloudy: 'cloud', fog: 'cloud', rainy: 'cloud-rain', pouring: 'cloud-rain', 'lightning-rainy': 'cloud-rain', lightning: 'cloud-rain', hail: 'cloud-rain', snowy: 'snowflake', 'snowy-rainy': 'snowflake', windy: 'wind' };
const GARDEN_NO_FAULT = ['', 'none', 'no_error', 'geen', 'unknown', 'unavailable', 'off', 'ok', '0', 'false'];
function gardenDT(v) { if (v === null || v === undefined) return '–'; const d = new Date(v); return isNaN(d) ? '–' : d.toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function gardenDay(iso) { if (!iso) return '–'; const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? '–' : d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'numeric' }); }
function gardenNumber(ent) { const s = st(ent); return s && !unavailable(s) ? num(s.state) : null; }
function gardenText(ent) { const s = st(ent); return s && !unavailable(s) ? String(s.state) : null; }
function gardenUnit(ent) { const s = st(ent); return s && s.attrs && s.attrs.unit_of_measurement ? String(s.attrs.unit_of_measurement) : ''; }
// Maaitijd naar minuten; onbekende eenheid wordt niet omgerekend (geen gok).
function gardenMinutes(v, unit) {
  if (v === null || v === undefined) return null;
  const u = String(unit || '').toLowerCase();
  if (u === 'h') return v * 60;
  if (u === 'min') return v;
  if (u === 's') return v / 60;
  return null;
}
function gardenFmtMin(mins) { const m = Math.round(mins); const h = Math.floor(m / 60); const r = m % 60; return h ? h + ' u ' + r + ' min' : r + ' min'; }
// Dagtotalen maaitijd uit de langetermijnstatistiek (periode dag). Null zolang er geen statistiek is.
function gardenBars(days) {
  const pts = Array.isArray(STATS[E.mowerTotal + '|day']) ? STATS[E.mowerTotal + '|day'] : null;
  const u = gardenUnit(E.mowerTotal);
  if (!pts || gardenMinutes(1, u) === null) return null;
  const sumBy = new Map();
  for (const [t, c] of pts) { const mins = gardenMinutes(c, u); if (mins === null) continue; const k = new Date(t).toDateString(); sumBy.set(k, (sumBy.get(k) || 0) + mins); }
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
  const items = [];
  if (days <= 30) {
    for (let i = 0; i < days; i++) { const d = new Date(start); d.setDate(start.getDate() + i); items.push({ t: 0, value: sumBy.get(d.toDateString()) || 0, label: d.getDate() + '/' + (d.getMonth() + 1) }); }
  } else {
    for (let w = 0; w * 7 < days; w++) {
      let sum = 0; let first = null;
      for (let i = w * 7; i < Math.min(days, w * 7 + 7); i++) { const d = new Date(start); d.setDate(start.getDate() + i); if (!first) first = d; sum += sumBy.get(d.toDateString()) || 0; }
      items.push({ t: 0, value: sum, label: first.getDate() + '/' + (first.getMonth() + 1) });
    }
  }
  return { items, total: items.reduce((x, it) => x + it.value, 0) };
}
// Lege dagtegel: de weekstrip toont altijd zeven dagen; ontbreekt een dag in de verwachting, dan geen waarden verzinnen.
function gardenEmptyTile(i) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
  const tile = el('div', 'gd-day gd-day-empty');
  tile.appendChild(el('div', 'gd-dname', d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'numeric' })));
  tile.appendChild(el('div', 'gd-dcond', 'Geen gegevens'));
  tile.appendChild(el('div', 'gd-dtemp', '– / –'));
  tile.appendChild(el('div', 'gd-drain', 'Neerslag –'));
  tile.appendChild(el('div', 'gd-verdict', 'Onbekend'));
  return tile;
}
function gardenVerdict(f) {
  if (f.templow !== null && f.templow <= 0) return { cls: 'cold', text: 'Vorst: niet maaien' };
  if ((f.precipitation !== null && f.precipitation >= 2) || (f.precipitation_probability !== null && f.precipitation_probability >= 60)) return { cls: 'wet', text: 'Nat: liever niet' };
  return { cls: 'ok', text: 'Geschikt om te maaien' };
}
function gardenDayTile(f) {
  const tile = el('div', 'gd-day');
  tile.appendChild(el('div', 'gd-dname', gardenDay(f.datetime)));
  const ic = el('div', 'gd-dicon'); ic.appendChild(icon(GARDEN_CONDITION_ICON[f.condition] || 'cloud')); tile.appendChild(ic);
  tile.appendChild(el('div', 'gd-dcond', GARDEN_CONDITION_NL[f.condition] || '–'));
  tile.appendChild(el('div', 'gd-dtemp', (f.temperature !== null ? fmt0(f.temperature) + '°' : '–') + ' / ' + (f.templow !== null ? fmt0(f.templow) + '°' : '–')));
  tile.appendChild(el('div', 'gd-drain', 'Neerslag ' + (f.precipitation !== null ? fmtKw(f.precipitation) + ' mm' : '–') + ' · kans ' + (f.precipitation_probability !== null ? fmt0(f.precipitation_probability) + '%' : '–')));
  const v = gardenVerdict(f);
  tile.appendChild(el('div', 'gd-verdict ' + v.cls, v.text));
  return tile;
}
function renderGarden() {
  const box = document.getElementById('gardenpage');
  if (!box || lightsDragging) return;
  box.replaceChildren();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Tuin')); t.appendChild(el('div', 'lp-sub', 'Grasrobot, maaigeschiedenis en weersverwachting')); head.appendChild(t);
  box.appendChild(head);

  const m = st(GM); const b = st(GB);
  const ok = !!m && !unavailable(m);
  const state = m ? m.state : null;
  const hEntry = HIST[GM + '|' + gardenRange];
  const pts = Array.isArray(hEntry) ? hEntry : [];
  const sess = mowSessions(pts);
  const lastSess = sess.length ? sess[sess.length - 1] : null;
  const fault = gardenText(E.mowerFault);
  const faultOn = fault !== null && !GARDEN_NO_FAULT.includes(fault.trim().toLowerCase());
  const storing = state === 'error' || faultOn;

  const row = el('div', 'gd-row');
  // Grasrobot
  const card = el('section', 'card gd-mow');
  const top = el('div', 'gd-top');
  top.appendChild(el('div', 'lbl', 'Grasrobot'));
  top.appendChild(el('span', 'cl-chip' + (state === 'mowing' ? ' warm' : state === 'error' ? ' cool' : ''), ok ? (GM_NL[state] || capFirst(state)) : 'Niet beschikbaar'));
  card.appendChild(top);
  const pic = document.createElement('img'); pic.className = 'gd-img'; pic.alt = 'Husqvarna grasrobot'; pic.src = 'img/grasrobot.png'; card.appendChild(pic);
  const bat = b && !unavailable(b) && num(b.state) !== null ? num(b.state) : null;
  const big = el('div', 'gd-big');
  big.appendChild(el('span', 'veh-pct ' + batClass(bat), bat !== null ? fmt0(bat) + '%' : '–'));
  big.appendChild(el('span', 'veh-rng', 'batterij'));
  card.appendChild(big);
  const bar = el('div', 'bat gd-bat ' + batClass(bat)); const fill = document.createElement('i'); fill.style.width = (bat !== null ? Math.max(0, Math.min(100, bat)) : 0) + '%'; bar.appendChild(fill); card.appendChild(bar);

  const ctl = el('div', 'gd-ctl');
  const start = el('button', 'veh-act'); start.type = 'button'; start.appendChild(icon('play')); start.appendChild(el('span', null, 'Start maaien'));
  start.disabled = !ok || state === 'mowing' || state === 'error';
  start.addEventListener('click', () => send({ type: 'call_service', entity_id: GM, service: 'lawn_mower.start_mowing' }));
  const pause = el('button', 'veh-act'); pause.type = 'button'; pause.appendChild(icon('pause')); pause.appendChild(el('span', null, 'Pauzeren'));
  pause.disabled = !ok || state !== 'mowing';
  pause.addEventListener('click', () => send({ type: 'call_service', entity_id: GM, service: 'lawn_mower.pause' }));
  const dock = el('button', 'veh-act'); dock.type = 'button'; dock.appendChild(icon('plug')); dock.appendChild(el('span', null, 'Naar lader'));
  dock.disabled = !ok || state === 'docked';
  dock.addEventListener('click', () => send({ type: 'call_service', entity_id: GM, service: 'lawn_mower.dock' }));
  ctl.appendChild(start); ctl.appendChild(pause); ctl.appendChild(dock);
  card.appendChild(ctl);

  if (storing) {
    const sb = el('div', 'gd-storing'); sb.appendChild(icon('zap')); sb.appendChild(el('span', null, 'Storing: ' + (faultOn ? fault : 'controleer de grasrobot.'))); card.appendChild(sb);
  }

  // Maaihoogte: −/+ met de grenzen en stap van de maaier zelf (attributen min/max/step).
  const hs = st(E.mowerHeight);
  const hv = gardenNumber(E.mowerHeight);
  const hmin = hs && hs.attrs ? num(hs.attrs.min) : null;
  const hmax = hs && hs.attrs ? num(hs.attrs.max) : null;
  const hstep = hs && hs.attrs && num(hs.attrs.step) ? num(hs.attrs.step) : 1;
  const hunit = gardenUnit(E.mowerHeight);
  const canSet = hv !== null && hmin !== null && hmax !== null;
  const hrow = el('div', 'gd-height');
  hrow.appendChild(el('span', 'ek', 'Maaihoogte'));
  const hctl = el('div', 'gd-hctl');
  const hm = el('button', 'gd-stepbtn', '−'); hm.type = 'button'; hm.setAttribute('aria-label', 'Maaihoogte lager');
  const hval = el('span', 'gd-hval', hv !== null ? String(hv).replace('.', ',') + (hunit ? ' ' + hunit : '') : '–');
  const hp = el('button', 'gd-stepbtn', '+'); hp.type = 'button'; hp.setAttribute('aria-label', 'Maaihoogte hoger');
  hm.disabled = !canSet || hv <= hmin; hp.disabled = !canSet || hv >= hmax;
  const setH = (v) => send({ type: 'call_service', entity_id: E.mowerHeight, service: 'number.set_value', data: { value: v } });
  hm.addEventListener('click', () => setH(Math.max(hmin, hv - hstep)));
  hp.addEventListener('click', () => setH(Math.min(hmax, hv + hstep)));
  hctl.appendChild(hm); hctl.appendChild(hval); hctl.appendChild(hp); hrow.appendChild(hctl);

  const info = el('div', 'gd-facts');
  info.appendChild(energyRow('Volgende maaibeurt', gardenDT(gardenText(E.mowerNext)), ''));
  info.appendChild(energyRow('Laatste maaibeurt', lastSess ? gardenDT(lastSess.start) : '–', ''));
  info.appendChild(energyRow('Storing', storing ? 'Ja' : 'Geen', ''));
  const use = gardenNumber(E.mowerUse);
  const useUnit = gardenUnit(E.mowerUse);
  info.appendChild(energyRow('Gebruiksduur maaimes', use !== null ? use.toLocaleString('nl-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ' + (useUnit === 'h' ? 'uur' : useUnit) : '–', ''));
  info.appendChild(hrow);
  card.appendChild(info);
  row.appendChild(card);

  // Maaigeschiedenis
  const act = el('section', 'card gd-act');
  const days = gardenRange / 24;
  act.appendChild(el('div', 'lbl', 'Maaigeschiedenis (' + (GARDEN_RANGES.find((r) => r[0] === gardenRange) || [0, ''])[1] + ')'));
  const gTabs = el('div', 'cl-tabs gd-tabs');
  for (const [h, lab] of GARDEN_RANGES) {
    const tb = el('button', 'cl-tab' + (gardenRange === h ? ' on' : ''), lab); tb.type = 'button';
    tb.addEventListener('click', () => { gardenRange = h; gardenRequested = 0; requestGardenHistory(); renderGarden(); });
    gTabs.appendChild(tb);
  }
  act.appendChild(gTabs);
  const bars = gardenBars(days);
  const avgMin = sess.length ? sess.reduce((x, s) => x + (s.end - s.start) / 60000, 0) / sess.length : null;
  act.appendChild(energyRow('Totale maaitijd', bars && bars.total > 0 ? gardenFmtMin(bars.total) : (bars ? '0 min' : '–'), ''));
  act.appendChild(energyRow('Aantal maaibeurten', pts.length ? String(sess.length) : '–', ''));
  act.appendChild(energyRow('Gemiddelde duur', avgMin !== null ? gardenFmtMin(avgMin) : '–', ''));
  if (bars) act.appendChild(barChart(bars.items, '', '', 320));
  else { const missing = STATS[E.mowerTotal + '|day'] === null; act.appendChild(el('div', 'gd-empty' + (missing ? ' gd-missing' : ''), missing ? 'Meetgegevens ontbreken voor de maaitijd per dag.' : 'Maaitijd per dag laden…')); }
  for (const s of sess.slice(-3).reverse()) {
    const dt = new Date(s.start);
    act.appendChild(energyRow(dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + dt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }), Math.round((s.end - s.start) / 60000) + ' min', ''));
  }
  if (hEntry === undefined) act.appendChild(el('div', 'gd-empty', 'Maaigeschiedenis laden…'));
  else if (!Array.isArray(hEntry)) act.appendChild(el('div', 'gd-empty gd-missing', 'Meetgegevens ontbreken: de maaigeschiedenis kon niet worden opgehaald.'));
  else if (!sess.length) act.appendChild(el('div', 'gd-empty', 'Geen maaibeurten in deze periode'));
  if (days > 30 && bars) act.appendChild(el('div', 'note', 'Bij 90 dagen per week samengevat.'));
  row.appendChild(act);

  // Weer voor de tuin
  const wx = gardenWeather();
  const wc = el('section', 'card gd-wx');
  wc.appendChild(el('div', 'lbl', 'Weer voor de tuin'));
  wc.appendChild(wxRow('Buitentemperatuur', wx.temp !== null ? fmtKw(wx.temp) + ' °C' : '–', ''));
  wc.appendChild(wxRow('Luchtvochtigheid', wx.hum !== null ? fmt0(wx.hum) + ' %' : '–', ''));
  const rainTxt = (d) => d && d.precipitation !== null ? fmtKw(d.precipitation) + ' mm' : '–';
  wc.appendChild(wxRow('Neerslag vandaag', rainTxt(wx.d0), ''));
  wc.appendChild(wxRow('Neerslag morgen', rainTxt(wx.d1), ''));
  wc.appendChild(wxRow('Wind vandaag', wx.d0 && wx.d0.wind_speed !== null ? fmt0(wx.d0.wind_speed) + ' km/u' : '–', ''));
  const frostDay = wx.days.find((d) => d.templow !== null && d.templow <= 0);
  wc.appendChild(frostRow(!!frostDay, frostDay ? 'Vorst verwacht ' + gardenDay(frostDay.datetime) + ' (min. ' + fmtKw(frostDay.templow) + ' °C)' : 'Geen vorst verwacht de komende dagen'));
  row.appendChild(wc);
  box.appendChild(row);

  // Weekverwachting
  const strip = el('section', 'card gd-strip');
  const sh = el('div', 'gd-strip-top');
  sh.appendChild(el('div', 'lbl', 'Weekverwachting en maaigeschiktheid'));
  sh.appendChild(el('span', 'gd-strip-note', 'Indicatie op basis van vorst en verwachte neerslag.'));
  strip.appendChild(sh);
  {
    const grid = el('div', 'gd-days');
    for (let i = 0; i < 7; i++) { const f = wx.days[i]; grid.appendChild(f ? gardenDayTile(f) : gardenEmptyTile(i)); }
    strip.appendChild(grid);
  }
  box.appendChild(strip);
}

// ---------- Gezinsagenda (detailpagina, fase 8) ----------
// ---------- Gezinsagenda (0.2.95): dagtijdlijn, weekkalender, maand met balken, details en nieuwe afspraak ----------
// ---------- Gezinsagenda (0.2.96): tijdlijn 07–22, weekkalender, maandgrid, details, nieuwe afspraak, swipe ----------
const CAL_COLORS = ['#ffc86b', '#7fa6dc', '#7fe0a0', '#c59bff'];   // per agenda (vaste volgorde uit de opties)
let calView = 'month';
let calAnchor = new Date();
let calCache = {};          // startISO -> afspraken van dat bereik
let calPending = {};
let calErr = {};            // startISO -> true als het ophalen mislukte
let calNew = null;          // formulier voor nieuwe afspraak
let calDetail = null;       // geopende afspraak
let calSaving = false;      // voorkomt een tweede schrijfactie bij een dubbele tik
const CAL_H0 = 7, CAL_H1 = 22;          // zichtbare tijdlijn: 07:00 tot 22:00
const CAL_SPAN = (CAL_H1 - CAL_H0) * 60; // minuten in de tijdlijn
function calDayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function calStartOfWeek(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
// Aantal kalenderweken (ma–zo) dat deze maand nodig heeft: 4, 5 of 6.
function calMonthWeeks(anchor) {
  const f = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const offset = (f.getDay() + 6) % 7;
  const days = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  return Math.ceil((offset + days) / 7);
}
function calRangeFor() {
  if (calView === 'month') { const f = new Date(calAnchor.getFullYear(), calAnchor.getMonth(), 1); const s = calStartOfWeek(f); const weeks = calMonthWeeks(calAnchor); return { s, n: weeks * 7, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + weeks * 7) }; }
  if (calView === 'week') { const s = calStartOfWeek(calAnchor); return { s, n: 7, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7) }; }
  const s = new Date(calAnchor.getFullYear(), calAnchor.getMonth(), calAnchor.getDate()); return { s, n: 1, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1) };
}
function calRequest() {
  const r = calRangeFor(); const key = r.s.toISOString();
  if (calCache[key] || calPending[key]) return;
  calPending[key] = true;
  send({ type: 'agenda_range', start: key, end: r.e.toISOString() });
}
function onAgendaRange(m) {
  if (!m.start) return;
  calPending[m.start] = false;
  calErr[m.start] = !!m.error;
  calCache[m.start] = Array.isArray(m.events) ? m.events : [];
  if (currentPage === 'calendar') renderCalendar();
}
// Belgische feestdagen: vaste data + paasafhankelijke (berekend uit Pasen).
function easterDate(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function beHolidays(y) {
  const out = new Map();
  const fixed = [[1, 1, 'Nieuwjaar'], [5, 1, 'Dag van de Arbeid'], [7, 21, 'Nationale feestdag'], [8, 15, 'O.L.V. Hemelvaart'], [11, 1, 'Allerheiligen'], [11, 11, 'Wapenstilstand'], [12, 25, 'Kerstmis']];
  for (const [m, d, n] of fixed) out.set(calDayKey(new Date(y, m - 1, d)), n);
  const e = easterDate(y);
  const off = [[1, 'Paasmaandag'], [39, 'Hemelvaart'], [50, 'Pinkstermaandag']];
  for (const [o, n] of off) { const x = new Date(e.getFullYear(), e.getMonth(), e.getDate() + o); out.set(calDayKey(x), n); }
  return out;
}
// Begin- en einddag (einddag inclusief). Hele-dag-einddatum is exclusief; een timed einde om middernacht telt niet als extra dag.
function calParts(e) {
  if (e.allDay) {
    const sKey = String(e.start).slice(0, 10);
    const p = String(e.end || e.start).slice(0, 10).split('-').map(Number);
    let endKey = sKey;
    if (p[0]) endKey = calDayKey(new Date(p[0], p[1] - 1, p[2] - 1));
    if (endKey < sKey) endKey = sKey;
    return { startKey: sKey, endKey, allDay: true, s: null, en: null };
  }
  const s = new Date(e.start);
  let en = e.end ? new Date(e.end) : null;
  if (!en || isNaN(en) || en <= s) en = new Date(s.getTime() + 3600e3);
  const startKey = calDayKey(s);
  let endKey = calDayKey(en);
  if (en.getHours() === 0 && en.getMinutes() === 0 && en > s) endKey = calDayKey(new Date(en.getTime() - 1));
  if (endKey < startKey) endKey = startKey;
  return { startKey, endKey, allDay: false, s, en };
}
// Alle afspraken uit de opgevraagde bereiken, zonder dubbelen (een afspraak die in twee bereiken voorkomt telt één keer).
function calAllEvents() {
  const seen = new Set(); const out = [];
  for (const evs of Object.values(calCache)) for (const e of evs || []) {
    const id = [e.start, e.end, e.title].join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(Object.assign({}, e, calParts(e), { id }));
  }
  return out;
}
// Overlappende tijdsblokken naast elkaar: per blok een kolom en het aantal kolommen in de overlap.
function calColumns(items) {
  const sorted = items.slice().sort((a, b) => a.from - b.from || b.to - a.to);
  const colEnd = []; const out = [];
  for (const it of sorted) {
    let c = colEnd.findIndex((end) => end <= it.from);
    if (c < 0) { c = colEnd.length; colEnd.push(it.to); } else colEnd[c] = it.to;
    out.push({ it, col: c });
  }
  for (const o of out) {
    let max = o.col + 1;
    for (const p of out) if (p.it.from < o.it.to && o.it.from < p.it.to) max = Math.max(max, p.col + 1);
    o.cols = max;
  }
  return out;
}
// Afspraken over meerdere dagen (of hele dag) binnen één reeks van dagen: kolom-bereik en lane zonder overlap.
function calSegments(all, days, onlyMulti) {
  const segs = [];
  const first = days[0], last = days[days.length - 1];
  const laneEnd = [];
  for (const e of all) {
    if (!e.allDay && e.startKey === e.endKey) continue;
    if (onlyMulti && e.startKey === e.endKey) continue;
    if (e.endKey < first || e.startKey > last) continue;
    let c0 = days.findIndex((k) => k >= e.startKey);
    if (c0 < 0) c0 = 0;
    let c1 = -1;
    days.forEach((k, i) => { if (k <= e.endKey) c1 = i; });
    if (c1 < c0) continue;
    let lane = laneEnd.findIndex((end) => end < c0);
    if (lane < 0) { lane = laneEnd.length; laneEnd.push(c1); } else laneEnd[lane] = c1;
    segs.push({ e, c0, c1, lane });
  }
  return segs;
}
// Dagelijkse items (feestdagen, verjaardagen, aftellingen, ophalingen en afspraken) voor één dag.
function calDayItems(d, all) {
  const key = calDayKey(d); const items = [];
  const hol = beHolidays(d.getFullYear()).get(key);
  if (hol) items.push({ k: 'hol', text: hol, allDay: true });
  for (const c of allCountdowns()) {
    const [y, m, dd] = String(c.date).split('-').map(Number);
    if (!y) continue;
    if (c.kind === 'verjaardag' && m === d.getMonth() + 1 && dd === d.getDate()) items.push({ k: 'bday', text: '🎂 ' + String(c.title).split(' ')[0], allDay: true });
    if (c.kind !== 'verjaardag' && String(c.date) === key) items.push({ k: 'cd', text: c.title, allDay: true });
  }
  for (const w of (waste && waste.events) || []) if (w.date === key) items.push({ k: 'waste', text: 'Ophaling ' + (WASTE_LABEL[w.type] || w.type), allDay: true, type: w.type });
  for (const e of all) {
    if (key < e.startKey || key > e.endKey) continue;
    const multi = e.allDay || e.startKey !== e.endKey;
    items.push({ k: 'ev', e, allDay: multi, cal: e.cal || 0, multi, sort: e.s ? e.s.getTime() : 0 });
  }
  return items.sort((a, b) => (a.allDay === b.allDay ? (a.sort || 0) - (b.sort || 0) : a.allDay ? -1 : 1));
}
function calTimeText(e) {
  const p = e.allDay ? null : calParts(e);
  if (!p || p.allDay) return 'Hele dag';
  return p.s.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) + ' – ' + p.en.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
}
function calHHMM(min) { const m = Math.max(0, Math.min(1439, min)); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
// Positie in de tijdlijn als percentage van de zichtbare uren (07:00–22:00).
function calPct(min) { return Math.max(0, Math.min(100, (min - CAL_H0 * 60) * 100 / CAL_SPAN)); }
function calChip(it) {
  const c = el('div', 'cal-chip cal-' + it.k);
  if (it.k === 'ev') {
    c.classList.add('cal-c' + (it.cal % CAL_COLORS.length));
    c.addEventListener('click', (ev) => { ev.stopPropagation(); calDetail = it.e; renderCalendar(); });
    if (it.label) c.appendChild(el('span', 'cal-txt', it.label));
    else {
      const p = it.e.s ? it.e.s.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) : '';
      if (!it.allDay && p) c.appendChild(el('span', 'cal-time', p));
      c.appendChild(el('span', 'cal-txt', it.e.title || '(zonder titel)'));
    }
  } else {
    c.appendChild(el('span', 'cal-txt', it.text));
  }
  return c;
}
function calNav(delta) {
  if (calView === 'month') calAnchor = new Date(calAnchor.getFullYear(), calAnchor.getMonth() + delta, 1);
  else if (calView === 'week') calAnchor = new Date(calAnchor.getFullYear(), calAnchor.getMonth(), calAnchor.getDate() + 7 * delta);
  else calAnchor = new Date(calAnchor.getFullYear(), calAnchor.getMonth(), calAnchor.getDate() + delta);
  calRequest(); renderCalendar();
}
function calTitle() {
  if (calView === 'month') return calAnchor.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' });
  if (calView === 'week') { const s = calStartOfWeek(calAnchor); const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6); return s.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) + ' – ' + e.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' }); }
  return calAnchor.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function renderCalendar() {
  const box = document.getElementById('calpage');
  if (!box) return;
  calSwipeInit(box);
  if (calNew) { renderCalNew(box); return; }
  box.replaceChildren();
  const top = el('div', 'cal-top');
  const t = el('div', 'cal-titlebox'); t.appendChild(el('h2', null, 'Gezinsagenda')); t.appendChild(el('div', 'lp-sub', calTitle())); top.appendChild(t);
  const tabs = el('div', 'cl-tabs');
  for (const [v, lab] of [['day', 'Dag'], ['week', 'Week'], ['month', 'Maand']]) {
    const b = el('button', 'cl-tab' + (calView === v ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { calView = v; calRequest(); renderCalendar(); });
    tabs.appendChild(b);
  }
  top.appendChild(tabs);
  const prev = el('button', 'cal-nav', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', 'Vorige'); prev.addEventListener('click', () => calNav(-1));
  const today = el('button', 'cal-nav wide', 'Vandaag'); today.type = 'button'; today.addEventListener('click', () => { calAnchor = new Date(); calRequest(); renderCalendar(); });
  const next = el('button', 'cal-nav', '›'); next.type = 'button'; next.setAttribute('aria-label', 'Volgende'); next.addEventListener('click', () => calNav(1));
  top.appendChild(prev); top.appendChild(today); top.appendChild(next);
  const add = el('button', 'veh-act cal-add', '+ Afspraak'); add.type = 'button';
  add.addEventListener('click', () => calOpenNew(calAnchor, 9 * 60));
  top.appendChild(add);
  box.appendChild(top);
  if (!agendaCals.length) box.appendChild(el('div', 'card cal-warn', 'Nog geen agenda gekoppeld. Zie het configuratiecentrum.'));
  const r = calRangeFor();
  if (calErr[r.s.toISOString()]) box.appendChild(el('div', 'card cal-warn cal-missing', 'Meetgegevens ontbreken: de agenda kon voor deze periode niet worden geladen.'));
  const all = calAllEvents();
  if (calView === 'month') renderCalMonth(box, all);
  else if (calView === 'week') renderCalWeek(box, all);
  else renderCalDay(box, all);
  if (calDetail) renderCalDetail(box);
}
// Nieuwe afspraak met vooraf ingevulde datum en tijd (tik op een vrij tijdstip).
function calOpenNew(d, startMin) {
  const day = calDayKey(d);
  const s = Math.max(0, Math.min(1380, Math.round(startMin / 15) * 15));
  calNew = { cal: 0, title: '', date: day, endDate: day, allDay: false, start: calHHMM(s), end: calHHMM(s + 60), location: '', notes: '' };
  renderCalendar();
}
// Veeg naar links/rechts: vorige of volgende periode. Verticaal scrollen blijft vrij (touch-action: pan-y).
function calSwipeInit(box) {
  if (box.dataset.swipe) return;
  box.dataset.swipe = '1';
  let id = null, sx = 0, sy = 0, t0 = 0;
  box.addEventListener('pointerdown', (e) => { if (calNew || calDetail) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; t0 = Date.now(); });
  box.addEventListener('pointerup', (e) => {
    if (id === null || e.pointerId !== id) return;
    id = null;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 90 && Math.abs(dx) > 2.2 * Math.abs(dy) && Date.now() - t0 < 900) calNav(dx < 0 ? 1 : -1);
  });
  box.addEventListener('pointercancel', () => { id = null; });
}
// Maandgrid: alle weekrijen even hoog; echte meerdaagse afspraken als balk; de rest in de datumvakken met "+X meer".
function renderCalMonth(box, all) {
  const r = calRangeFor();
  const weeks = r.n / 7;
  const grid = el('div', 'cal-month');
  grid.style.gridTemplateColumns = 'repeat(7, minmax(0, 1fr))';
  grid.style.gridTemplateRows = 'auto repeat(' + weeks + ', minmax(0, 1fr))';
  for (const wd of ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']) grid.appendChild(el('div', 'cal-wd', wd));
  const todayKey = calDayKey(new Date());
  const cells = [];
  for (let w = 0; w < weeks; w++) {
    const dates = []; const days = [];
    for (let i = 0; i < 7; i++) { const d = new Date(r.s.getFullYear(), r.s.getMonth(), r.s.getDate() + w * 7 + i); dates.push(d); days.push(calDayKey(d)); }
    const segs = calSegments(all, days, true);
    const lanes = Math.min(3, segs.reduce((m, s) => Math.max(m, s.lane + 1), 0));
    const wk = el('div', 'cal-wk');
    wk.style.gridColumn = '1 / -1';
    const bars = el('div', 'cal-bars');
    bars.style.gridTemplateRows = 'repeat(' + lanes + ', 24px)';
    const barred = new Set();
    for (const s of segs) {
      if (s.lane >= 3) continue;
      barred.add(s.e.id);
      const b = el('div', 'cal-bar cal-c' + ((s.e.cal || 0) % CAL_COLORS.length), s.e.title || '(zonder titel)');
      b.style.gridColumn = (s.c0 + 1) + ' / ' + (s.c1 + 2);
      b.style.gridRow = String(s.lane + 1);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); calDetail = s.e; renderCalendar(); });
      bars.appendChild(b);
    }
    wk.appendChild(bars);
    const row = el('div', 'cal-cells');
    for (let i = 0; i < 7; i++) {
      const d = dates[i];
      const cell = el('div', 'cal-cell' + (d.getMonth() !== calAnchor.getMonth() ? ' other' : '') + (days[i] === todayKey ? ' today' : ''));
      cell.appendChild(el('div', 'cal-dnum', String(d.getDate())));
      for (const it of calDayItems(d, all).filter((x) => !(x.k === 'ev' && x.multi && barred.has(x.e.id)))) cell.appendChild(calChip(it));
      cell.addEventListener('click', (ev) => { if (ev.target !== cell && !ev.target.classList.contains('cal-dnum')) return; calAnchor = d; calView = 'day'; calRequest(); renderCalendar(); });
      row.appendChild(cell);
      cells.push(cell);
    }
    wk.appendChild(row);
    grid.appendChild(wk);
  }
  box.appendChild(grid);
  for (const c of cells) calFitCell(c);
}
// Houdt alleen zoveel afspraken over als in het vak past; de rest wordt "+X meer".
function calFitCell(cell) {
  const chips = [...cell.querySelectorAll(':scope > .cal-chip')];
  let more = null, hidden = 0;
  while (cell.scrollHeight > cell.clientHeight + 1 && chips.length > 0) {
    const c = chips.pop(); c.remove(); hidden++;
    if (!more) more = el('div', 'cal-more', '');
    cell.appendChild(more);
    more.textContent = '+' + hidden + ' meer';
  }
}
function renderCalWeek(box, all) {
  const s = calStartOfWeek(calAnchor);
  const days = []; const dates = [];
  for (let i = 0; i < 7; i++) { const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i); dates.push(d); days.push(calDayKey(d)); }
  const todayKey = calDayKey(new Date());
  const wrap = el('div', 'cal-week');
  const headRow = el('div', 'cal-whead');
  headRow.appendChild(el('div', 'cal-gut', ''));
  for (let i = 0; i < 7; i++) {
    const h = el('div', 'cal-wh' + (days[i] === todayKey ? ' today' : ''));
    h.appendChild(el('div', 'cal-wday', dates[i].toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'numeric' })));
    for (const it of calDayItems(dates[i], all).filter((x) => x.k !== 'ev')) h.appendChild(calChip(it));
    headRow.appendChild(h);
  }
  wrap.appendChild(headRow);
  const segs = calSegments(all, days, false);
  const lanes = segs.reduce((m, x) => Math.max(m, x.lane + 1), 0);
  if (lanes) {
    const allGrid = el('div', 'cal-allgrid');
    allGrid.style.gridTemplateRows = 'repeat(' + lanes + ', 30px)';
    allGrid.appendChild(el('div', 'cal-gut', 'Hele dag'));
    for (const sg of segs) {
      const b = el('div', 'cal-bar cal-c' + ((sg.e.cal || 0) % CAL_COLORS.length), (sg.e.allDay ? '' : calTimeText(sg.e) + ' ') + (sg.e.title || '(zonder titel)'));
      b.style.gridColumn = (sg.c0 + 2) + ' / ' + (sg.c1 + 3);
      b.style.gridRow = String(sg.lane + 1);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); calDetail = sg.e; renderCalendar(); });
      allGrid.appendChild(b);
    }
    wrap.appendChild(allGrid);
  }
  const tg = el('div', 'cal-tgrid');
  const body = el('div', 'cal-tbody');
  body.appendChild(calHourLabels());
  const cols = el('div', 'cal-cols');
  for (let i = 0; i < 7; i++) {
    const day = dates[i];
    const col = el('div', 'cal-col' + (days[i] === todayKey ? ' today' : ''));
    appendHourLines(col);
    const timed = calTimedFor(all, days[i]);
    for (const c of calColumns(timed.inside)) col.appendChild(calBlock(c.it.e, c.it.from, c.it.to, c.col, c.cols));
    if (days[i] === todayKey) col.appendChild(calNowLine());
    col.addEventListener('click', (ev) => { if (ev.target !== col) return; calOpenNew(day, calYToMin(ev, col)); });
    cols.appendChild(col);
  }
  body.appendChild(cols);
  tg.appendChild(body);
  wrap.appendChild(tg);
  box.appendChild(wrap);
}
// Timed afspraken van één dag: binnen de tijdlijn (geknipt) en buiten de tijdlijn (als lijst).
function calTimedFor(all, key) {
  const inside = []; const outside = [];
  for (const e of all) {
    if (e.allDay || e.startKey !== e.endKey || e.startKey !== key || !e.s) continue;
    const from = e.s.getHours() * 60 + e.s.getMinutes();
    const to = Math.max(e.en.getHours() * 60 + e.en.getMinutes(), from + 15);
    if (to <= CAL_H0 * 60 || from >= CAL_H1 * 60) { outside.push(e); continue; }
    inside.push({ from: Math.max(from, CAL_H0 * 60), to: Math.min(to, CAL_H1 * 60), e });
  }
  return { inside, outside };
}
function calHourLabels() {
  const gut = el('div', 'cal-hours');
  for (let h = CAL_H0; h <= CAL_H1; h++) { const l = el('div', 'cal-hl', String(h).padStart(2, '0') + ':00'); l.style.top = calPct(h * 60) + '%'; gut.appendChild(l); }
  return gut;
}
function appendHourLines(col) {
  for (let h = CAL_H0 + 1; h < CAL_H1; h++) { const l = el('div', 'cal-hline'); l.style.top = calPct(h * 60) + '%'; col.appendChild(l); }
}
function calYToMin(ev, col) {
  const rect = col.getBoundingClientRect();
  const frac = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
  return CAL_H0 * 60 + frac * CAL_SPAN;
}
// Blok voor een timed afspraak op het juiste tijdstip (procentueel binnen 07:00–22:00) en in de juiste kolom.
function calBlock(e, from, to, col, cols) {
  const b = el('div', 'cal-blk cal-c' + ((e.cal || 0) % CAL_COLORS.length));
  const top = calPct(from), bottom = calPct(to);
  b.style.top = top + '%'; b.style.height = Math.max(bottom - top, 3) + '%';
  b.style.left = (col * 100 / cols) + '%'; b.style.width = 'calc(' + (100 / cols) + '% - 4px)';
  b.appendChild(el('div', 'cal-blk-time', calHHMM(from) + ' – ' + calHHMM(to)));
  b.appendChild(el('div', 'cal-blk-txt', e.title || '(zonder titel)'));
  b.addEventListener('click', (ev) => { ev.stopPropagation(); calDetail = e; renderCalendar(); });
  return b;
}
// Actuele tijd: subtiele lijn, alleen op vandaag, zonder automatisch scrollen.
function calNowLine() {
  const n = new Date();
  const m = n.getHours() * 60 + n.getMinutes();
  const d = el('div', 'cal-now');
  d.style.top = calPct(m) + '%';
  return d;
}
function renderCalDay(box, all) {
  const d = calAnchor;
  const key = calDayKey(d);
  const items = calDayItems(d, all);
  const { inside, outside } = calTimedFor(all, key);
  const card = el('section', 'card cal-day');
  const allDay = items.filter((it) => it.k !== 'ev' || it.allDay);
  for (const e of outside) allDay.push({ k: 'ev', e, allDay: true, cal: e.cal || 0, label: calTimeText(e) + ' · ' + (e.title || '(zonder titel)') });
  if (allDay.length) {
    const row = el('div', 'cal-dayall');
    row.appendChild(el('div', 'cal-gut-l', 'Hele dag'));
    const list = el('div', 'cal-dayall-list');
    for (const it of allDay) list.appendChild(calChip(it));
    row.appendChild(list);
    card.appendChild(row);
  }
  const tg = el('div', 'cal-tgrid cal-tgrid-day');
  const body = el('div', 'cal-tbody');
  body.appendChild(calHourLabels());
  const col = el('div', 'cal-col cal-col-day');
  appendHourLines(col);
  for (const c of calColumns(inside)) col.appendChild(calBlock(c.it.e, c.it.from, c.it.to, c.col, c.cols));
  if (key === calDayKey(new Date())) col.appendChild(calNowLine());
  col.addEventListener('click', (ev) => { if (ev.target !== col) return; calOpenNew(d, calYToMin(ev, col)); });
  body.appendChild(col);
  tg.appendChild(body);
  card.appendChild(tg);
  if (!items.length) card.appendChild(el('div', 'note', 'Geen afspraken of gebeurtenissen op deze dag.'));
  box.appendChild(card);
}
// Detailkaart van één afspraak: alleen lezen, want Home Assistant kan agenda-items niet wijzigen of verwijderen.
function renderCalDetail(box) {
  const e = calDetail;
  const ov = el('div', 'cal-ov');
  const card = el('section', 'card cal-detail');
  card.appendChild(el('h3', null, e.title || '(zonder titel)'));
  const p = calParts(e);
  const when = p.allDay
    ? (p.startKey === p.endKey ? new Date(p.startKey + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Van ' + new Date(p.startKey + 'T12:00:00').toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' }) + ' t/m ' + new Date(p.endKey + 'T12:00:00').toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' }) + ' (hele dag)')
    : p.s.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + calTimeText(e) + (p.startKey !== p.endKey ? ' (meerdaags)' : '');
  card.appendChild(el('div', 'cal-dt', when));
  card.appendChild(el('div', 'cal-dr', 'Agenda: ' + calName(agendaCals[e.cal || 0] || '')));
  if (e.location) card.appendChild(el('div', 'cal-dr', 'Locatie: ' + e.location));
  if (e.description) card.appendChild(el('div', 'cal-desc', e.description));
  card.appendChild(el('div', 'cal-note', 'Wijzigen of verwijderen kan vanuit het dashboard niet: Home Assistant biedt die acties voor agenda’s niet aan. Dat doe je in de agenda-app.'));
  const close = el('button', 'veh-act cal-close', 'Sluiten'); close.type = 'button';
  close.addEventListener('click', () => { calDetail = null; renderCalendar(); });
  card.appendChild(close);
  ov.appendChild(card);
  ov.addEventListener('click', (ev) => { if (ev.target === ov) { calDetail = null; renderCalendar(); } });
  box.appendChild(ov);
}
// Controle van het formulier; geeft een Nederlandse melding of null.
function calFormError(f) {
  if (!String(f.title || '').trim()) return 'Vul een titel in.';
  if (!f.date) return 'Kies een startdatum.';
  if (f.allDay) { if (!f.endDate || f.endDate < f.date) return 'De einddatum moet op of na de startdatum liggen.'; return null; }
  if (!f.endDate || f.endDate < f.date) return 'De einddatum moet op of na de startdatum liggen.';
  const s = new Date(f.date + 'T' + f.start), en = new Date(f.endDate + 'T' + f.end);
  if (isNaN(s) || isNaN(en)) return 'Controleer de tijden.';
  if (en <= s) return 'De eindtijd moet na de starttijd liggen.';
  return null;
}
// Verzendt de afspraak in één schrijfactie: UTC-tijdstip met offset, en voor hele dagen de exclusieve einddatum.
function calPayload(f) {
  const data = { summary: f.title.trim() };
  if (f.allDay) { data.start_date = f.date; data.end_date = calNextDay(f.endDate); }
  else {
    data.start_date_time = new Date(f.date + 'T' + f.start).toISOString();
    data.end_date_time = new Date(f.endDate + 'T' + f.end).toISOString();
  }
  if (String(f.location || '').trim()) data.location = f.location.trim();
  if (String(f.notes || '').trim()) data.description = f.notes.trim();
  return data;
}
function renderCalNew(box) {
  box.replaceChildren();
  const f = calNew;
  const card = el('section', 'card cal-form');
  card.appendChild(el('h3', null, 'Nieuwe afspraak'));
  const err = el('div', 'cal-err', '');
  const row = (lab, input) => { const r = el('label', 'cal-row'); r.appendChild(el('span', 'cal-lab', lab)); r.appendChild(input); card.appendChild(r); };
  const rowDiv = (lab, input) => { const r = el('div', 'cal-row'); r.appendChild(el('span', 'cal-lab', lab)); r.appendChild(input); card.appendChild(r); };
  const title = document.createElement('input'); title.type = 'text'; title.maxLength = 120; title.value = f.title; title.placeholder = 'Titel'; title.className = 'cal-in cal-big';
  title.addEventListener('input', () => { f.title = title.value; });
  row('Titel', title);
  if (agendaCals.length > 1) {
    const chips = el('div', 'cal-agchips');
    agendaCals.forEach((c, i) => {
      const b = el('button', 'cal-agchip cal-c' + (i % CAL_COLORS.length) + (f.cal === i ? ' on' : ''), calName(c)); b.type = 'button';
      b.addEventListener('click', () => { f.cal = i; renderCalNew(box); });
      chips.appendChild(b);
    });
    rowDiv('Agenda', chips);
  }
  const sw = el('button', 'cal-switch' + (f.allDay ? ' on' : '')); sw.type = 'button';
  sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(f.allDay));
  sw.appendChild(el('span', 'cal-knob', ''));
  sw.appendChild(el('span', 'cal-swlab', f.allDay ? 'Aan' : 'Uit'));
  sw.addEventListener('click', () => { f.allDay = !f.allDay; renderCalNew(box); });
  rowDiv('Hele dag', sw);
  const sd = document.createElement('input'); sd.type = 'date'; sd.value = f.date; sd.className = 'cal-in';
  sd.addEventListener('change', () => { f.date = sd.value; if (!f.endDate || f.endDate < f.date) f.endDate = f.date; renderCalNew(box); });
  row('Startdatum', sd);
  const ed = document.createElement('input'); ed.type = 'date'; ed.value = f.endDate; ed.className = 'cal-in';
  ed.addEventListener('change', () => { f.endDate = ed.value; });
  row('Einddatum', ed);
  if (!f.allDay) {
    const st0 = document.createElement('input'); st0.type = 'time'; st0.value = f.start; st0.className = 'cal-in';
    st0.addEventListener('change', () => { f.start = st0.value; });
    row('Begin', st0);
    const en = document.createElement('input'); en.type = 'time'; en.value = f.end; en.className = 'cal-in';
    en.addEventListener('change', () => { f.end = en.value; });
    row('Einde', en);
  }
  const loc = document.createElement('input'); loc.type = 'text'; loc.maxLength = 200; loc.value = f.location; loc.placeholder = 'Optioneel'; loc.className = 'cal-in';
  loc.addEventListener('input', () => { f.location = loc.value; });
  row('Locatie', loc);
  const notes = document.createElement('textarea'); notes.maxLength = 1000; notes.value = f.notes; notes.placeholder = 'Optioneel'; notes.className = 'cal-in cal-area';
  notes.addEventListener('input', () => { f.notes = notes.value; });
  row('Opmerkingen', notes);
  card.appendChild(err);
  const btns = el('div', 'veh-cbtns');
  const cancel = el('button', 'veh-act cal-cancel', 'Annuleren'); cancel.type = 'button';
  cancel.addEventListener('click', () => { calNew = null; renderCalendar(); });
  const save = el('button', 'veh-act cal-save', 'Opslaan'); save.type = 'button';
  save.addEventListener('click', () => {
    if (calSaving) return;
    const msg = calFormError(f);
    if (msg) { err.textContent = msg; return; }
    const cal = agendaCals[f.cal] || agendaCals[0];
    const when = f.allDay ? (f.date === f.endDate ? f.date + ' (hele dag)' : f.date + ' t/m ' + f.endDate) : f.date + ' ' + f.start + ' tot ' + (f.endDate !== f.date ? f.endDate + ' ' : '') + f.end;
    askConfirm('Afspraak toevoegen?', '“' + f.title.trim() + '” op ' + when + ' in de agenda ' + calName(cal) + '.', () => {
      if (calSaving) return;
      calSaving = true;
      send({ type: 'call_service', entity_id: cal, service: 'calendar.create_event', data: calPayload(f) });
      calNew = null; calCache = {}; calPending = {};
      setTimeout(() => { calSaving = false; calRequest(); renderCalendar(); }, 2500);
      renderCalendar();
    });
  });
  btns.appendChild(cancel); btns.appendChild(save); card.appendChild(btns);
  box.appendChild(card);
}
function calName(id) { return String(id).split('.')[1].replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()); }
function calNextDay(s) { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + 1); return calDayKey(x); }

// ---------- Klok, datum, navigatie ----------
const NAV = [
  ['layout-grid', 'Overzicht', true], ['cloud-sun', 'Weer'], ['lightbulb', 'Verlichting'], ['thermometer', "Airco's"], ['zap', 'Energie'],
  ['car', 'Voertuigen'], ['music', 'Muziek'], ['tree-pine', 'Tuin'], ['cctv', "Camera's"],
  ['calendar-days', 'Gezinsagenda'], ['shopping-cart', 'Boodschappenlijst'], ['timer', 'Aftellen'], ['sun', 'Lanzarote'], ['settings', 'Instellingen']
];
function buildNav() {
  const nav = document.getElementById('nav');
  for (const [ic, label, on] of orderedNav()) {
    const item = el('div', on ? 'on' : null);
    item.dataset.label = label;
    item.appendChild(icon(ic));
    item.appendChild(document.createTextNode(label));
    item.addEventListener('click', () => {
      if (label === "Camera's") showPage('cams');
      else if (label === 'Verlichting') showPage('lights');
      else if (label === "Airco's") showPage('climate');
      else if (label === 'Weer') showPage('weer');
      else if (label === 'Aftellen') showPage('aftel');
      else if (label === 'Lanzarote') showPage('lanza');
      else if (label === 'Energie') showPage('energy');
      else if (label === 'Voertuigen') showPage('vehicles');
      else if (label === 'Muziek') showPage('music');
      else if (label === 'Tuin') showPage('garden');
      else if (label === 'Gezinsagenda') showPage('calendar');
      else if (label === 'Boodschappenlijst') showPage('shop');
      else if (label === 'Instellingen') showPage('settings');
      else if (label === 'Overzicht') showPage('home');
    });
    nav.appendChild(item);
  }
}
// Pagina's: 'home' = overzicht, 'cams' = camera-raster. Andere menu-items zijn nog niet gebouwd.
const CAM_NAMES = { deurbel: 'Videodeurbel', voorgevel: 'Voorgevel', achtergevel: 'Achtergevel', zijgevel: 'Zijgevel' };
function showPage(page) {
  const main = document.querySelector('.main');
  if (!document.getElementById('overlay').hidden) closeOverlay();
  stopLive();
  currentPage = page;
  if (page !== 'settings') { settingsUnlocked = false; pinMode = null; pinBuf = ''; pinErr = ''; }
  main.classList.toggle('cams-on', page === 'cams');
  main.classList.toggle('lights-on', page === 'lights');
  main.classList.toggle('climate-on', page === 'climate');
  main.classList.toggle('energy-on', page === 'energy');
  main.classList.toggle('car-on', page === 'vehicles');
  main.classList.toggle('music-on', page === 'music');
  main.classList.toggle('garden-on', page === 'garden');
  main.classList.toggle('cal-on', page === 'calendar');
  main.classList.toggle('shop-on', page === 'shop');
  main.classList.toggle('weer-on', page === 'weer');
  main.classList.toggle('aftel-on', page === 'aftel');
  main.classList.toggle('settings-on', page === 'settings');
  main.classList.toggle('lanza-on', page === 'lanza');
  const active = page === 'weer' ? 'Weer' : page === 'aftel' ? 'Aftellen' : page === 'shop' ? 'Boodschappenlijst' : page === 'cams' ? "Camera's" : page === 'lights' ? 'Verlichting' : page === 'climate' ? "Airco's" : page === 'energy' ? 'Energie' : page === 'vehicles' ? 'Voertuigen' : page === 'music' ? 'Muziek' : page === 'garden' ? 'Tuin' : page === 'calendar' ? 'Gezinsagenda' : page === 'lanza' ? 'Lanzarote' : page === 'settings' ? 'Instellingen' : 'Overzicht';
  for (const item of document.getElementById('nav').children) item.classList.toggle('on', item.dataset.label === active);
  for (const k of [...camImgs.keys()]) if (k.startsWith('grid-') && page !== 'cams') camImgs.delete(k);
  if (page === 'cams') renderCams();
  if (page === 'lights') renderLights();
  if (page === 'climate') { renderClimate(); requestClimateHistory(); }
  if (page === 'energy') { requestEnergyHistory(); send({ type: 'kosten_req' }); renderEnergyPage(); }
  if (page === 'vehicles') { requestVehicleHistory(); renderVehicles(); }
  if (page === 'music') renderMusic();
  if (page === 'garden') { requestGardenHistory(); renderGarden(); }
  if (page === 'shop') renderShop();
  if (page === 'weer') { wxRequest(false); renderWeerPage(); }
  if (page === 'aftel') { send({ type: 'countdown_get' }); aftRequestAgenda(false); renderAftelPage(); }
  if (page === 'calendar') { calView = 'month'; calAnchor = new Date(); calNew = null; calDetail = null; calRequest(); renderCalendar(); }
  if (page === 'settings') renderSettings();
  if (page === 'lanza') renderLanza();
}
// ---------- Camera's (detailpagina, fase 7) ----------
const CAM_DET = {
  deurbel: [['persoon', 'binary_sensor.deurbel_persoon_gedetecteerd'], ['beweging', 'binary_sensor.deurbel_beweging'], ['voertuig', 'binary_sensor.deurbel_voertuig_gedetecteerd'], ['pakket', 'binary_sensor.deurbel_pakketdetectie'], ['dier', 'binary_sensor.deurbel_dier_gedetecteerd']],
  voorgevel: [['persoon', 'binary_sensor.camera_voorgevel_persoon_gedetecteerd']],
  achtergevel: [['persoon', 'binary_sensor.camera_achtergevel_persoon_gedetecteerd']],
  zijgevel: [['persoon', 'binary_sensor.camera_zijgevel_persoon_gedetecteerd']],
};
const CAM_BELL = 'event.deurbel_deurbel';
const CAM_LABEL = { persoon: 'Persoon', beweging: 'Beweging', voertuig: 'Voertuig', pakket: 'Pakket', dier: 'Dier', aanbellen: 'Aanbellen' };
let camRequested = false;
// Gebeurtenissen (24 uur) uit de historiek: detectie gaat van uit naar aan; aanbellen is elke nieuwe tijdstempel.
// Alleen de types die op de pagina gevraagd zijn (dier valt weg).
const CAM_SHOWN = ['beweging', 'persoon', 'voertuig', 'pakket', 'dier', 'aanbellen'];
let camFilterCam = 'alle';
let camFilterTyp = 'alle';
function camEvents() {
  const out = [];
  for (const k of Object.keys(CAM_DET)) {
    for (const [typ, ent] of CAM_DET[k]) {
      if (!CAM_SHOWN.includes(typ)) continue;
      const h = HIST[ent + '|' + camRange];
      if (!Array.isArray(h)) continue;
      for (let i = 1; i < h.length; i++) if (h[i][1] === 'on' && h[i - 1][1] !== 'on') out.push({ t: h[i][0], cam: k, typ });
    }
  }
  const bell = HIST[CAM_BELL + '|' + camRange];
  if (Array.isArray(bell)) for (let i = 1; i < bell.length; i++) out.push({ t: bell[i][0], cam: 'deurbel', typ: 'aanbellen' });
  return out.sort((x, y) => y.t - x.t);
}
function camDetectionState(k) {
  return CAM_DET[k].filter(([typ]) => CAM_SHOWN.includes(typ)).map(([typ, ent]) => { const s = st(ent); return { typ, on: !!(s && s.state === 'on'), known: !!(s && !unavailable(s)) }; });
}
function camTime(t) { return new Date(t).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }); }
function camTimeSec(t) { return new Date(t).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
let camRange = 24;                  // uren: 24, 48 of 168 (7 dagen)
const CAM_RANGES = [[24, '24 uur'], [48, '48 uur'], [168, '7 dagen']];
let camRequestedRange = 0;
const camAvail = new Map();          // 'camera|tijdstip' -> true/false, zodra de server heeft geantwoord
const camAvailAsked = new Set();     // reeds gevraagde 'camera|tijdstip'
const CAM_NEW_MS = 120000;           // een persoon- of aanbelgebeurtenis van de laatste 2 minuten krijgt een subtiele puls
function requestCamHistory() {
  if (camRequestedRange === camRange) return;
  camRequestedRange = camRange;
  for (const k of Object.keys(CAM_DET)) for (const [, ent] of CAM_DET[k]) send({ type: 'history', entity: ent, hours: camRange });
  send({ type: 'history', entity: CAM_BELL, hours: camRange });
}
// Vraagt per gebeurtenis of er een opname bestaat. Alleen gevraagde tijdstippen worden opnieuw gevraagd.
function requestCamAvail(events) {
  const byCam = {};
  for (const e of events) {
    const key = e.cam + '|' + e.t;
    if (camAvailAsked.has(key)) continue;
    camAvailAsked.add(key);
    (byCam[e.cam] = byCam[e.cam] || []).push(e.t);
  }
  for (const [cam, ts] of Object.entries(byCam)) send({ type: 'recording_avail', cam, ts: ts.slice(0, 80) });
}
function onRecordingAvail(m) {
  if (!Array.isArray(m.asked)) return;
  for (const t of m.asked) camAvail.set(m.cam + '|' + t, m.ok ? (Array.isArray(m.avail) && m.avail.includes(t)) : 'unknown');
  if (currentPage === 'cams') renderCams();
}
function camTile(k) {
  const linked = !!roles['camera_' + k];
  const tile = el('div', 'camtile cm-tile' + (linked ? ' is-link' : ''));
  tile.addEventListener('click', () => { if (linked) openOverlay(k); });
  const top = el('div', 'cm-ttop');
  top.appendChild(el('div', 'cm-tname', CAM_NAMES[k]));
  const status = el('span', 'cl-chip cm-status', linked ? 'Laden…' : 'Niet gekoppeld');
  top.appendChild(status);
  tile.appendChild(top);
  const frame = el('div', 'frame cm-frame');
  const ph = el('div', 'ph', linked ? '' : 'Camera is nog niet gekoppeld.');
  ph.hidden = linked;
  frame.appendChild(ph);
  const upd = el('span', 'cm-upd', '');
  if (linked) {
    const im = document.createElement('img'); im.className = 'cam'; im.alt = CAM_NAMES[k];
    im.onload = () => { im.dataset.busy = ''; im.hidden = false; ph.hidden = true; status.textContent = 'Actueel'; status.className = 'cl-chip cm-status ok'; upd.textContent = 'Bijgewerkt ' + camTimeSec(Date.now()); };
    im.onerror = () => { im.dataset.busy = ''; im.hidden = true; ph.hidden = false; ph.textContent = 'Geen beeld: camera offline of niet bereikbaar.'; status.textContent = 'Offline'; status.className = 'cl-chip cm-status off'; };
    im.dataset.busy = '1'; im.src = camUrl(k);
    frame.appendChild(im);
    camImgs.set('grid-' + k, im);
  }
  if (linked) {
    const fsb = el('button', 'cm-fs'); fsb.type = 'button'; fsb.setAttribute('aria-label', 'Schermvullend bekijken');
    fsb.appendChild(icon('maximize'));
    fsb.addEventListener('click', (e) => { e.stopPropagation(); openOverlay(k); });
    frame.appendChild(fsb);
  }
  tile.appendChild(frame);
  const chips = el('div', 'cm-chips');
  for (const d of camDetectionState(k)) {
    if (!d.known) continue;
    chips.appendChild(el('span', 'cm-chip' + (d.on ? ' on' : ''), (d.on ? '● ' : '○ ') + CAM_LABEL[d.typ]));
  }
  tile.appendChild(chips);
  const foot = el('div', 'cm-foot');
  const last = camEvents().find((e) => e.cam === k);
  foot.appendChild(el('div', 'cm-last', last ? 'Laatste: ' + CAM_LABEL[last.typ].toLowerCase() + ' · ' + camTime(last.t) : 'Geen gebeurtenissen in ' + (CAM_RANGES.find((r) => r[0] === camRange) || [0, ''])[1]));
  foot.appendChild(upd);
  tile.appendChild(foot);
  return tile;
}
function camFilterRow(lab, cur, opts, onPick) {
  const r = el('div', 'cm-frow');
  r.appendChild(el('span', 'cm-flab', lab));
  const chips = el('div', 'cm-fchips');
  for (const [v, text] of opts) {
    const b = el('button', 'cm-fchip' + (cur === v ? ' on' : ''), text); b.type = 'button';
    b.addEventListener('click', () => onPick(v));
    chips.appendChild(b);
  }
  r.appendChild(chips);
  return r;
}
function renderCams() {
  const box = document.getElementById('cams');
  if (!box) return;
  box.replaceChildren();
  requestCamHistory();
  for (const k of [...camImgs.keys()]) if (k.startsWith('grid-')) camImgs.delete(k);
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, "Camera's")); t.appendChild(el('div', 'lp-sub', 'Beeld per camera en gebeurtenissen')); head.appendChild(t);
  box.appendChild(head);
  const wrap = el('div', 'cm-wrap');
  const grid = el('div', 'cm-grid');
  for (const k of Object.keys(CAM_NAMES)) grid.appendChild(camTile(k));
  wrap.appendChild(grid);
  const side = el('section', 'card cm-events');
  side.appendChild(el('div', 'lbl', 'Gebeurtenissen'));
  const all = camEvents();
  const ev = all.filter((e) => (camFilterCam === 'alle' || e.cam === camFilterCam) && (camFilterTyp === 'alle' || e.typ === camFilterTyp));
  requestCamAvail(ev.slice(0, 80));
  const list = el('div', 'cm-evlist');
  if (!ev.length) list.appendChild(el('div', 'note', all.length ? 'Geen gebeurtenissen voor dit filter.' : 'Nog geen gebeurtenissen in deze periode. Aanbellen en detecties verschijnen hier.'));
  for (const e of ev) {
    const avail = camAvail.get(e.cam + '|' + e.t);
    const isNew = Date.now() - e.t < CAM_NEW_MS && (e.typ === 'persoon' || e.typ === 'aanbellen');
    const row = el('div', 'cm-row' + (e.typ === 'aanbellen' ? ' bell' : '') + (isNew ? ' is-new' : '') + (avail === true ? ' clickable' : ''));
    if (isNew) row.appendChild(el('span', 'cm-dot', ''));
    row.appendChild(el('span', 'cm-evt', camTime(e.t)));
    row.appendChild(el('span', 'cm-evn', CAM_LABEL[e.typ]));
    row.appendChild(el('span', 'cm-evc', CAM_NAMES[e.cam]));
    if (avail === true) {
      row.appendChild(icon('play'));
      row.addEventListener('click', () => openRecording(e.cam, e.t));
    } else {
      if (avail === false || avail === 'unknown') row.appendChild(el('span', 'cm-evx', avail === false ? 'Geen opname' : 'Onbekend'));
    }
    list.appendChild(row);
  }
  side.appendChild(list);
  wrap.appendChild(side);
  box.appendChild(wrap);
}
function tick() {
  const n = new Date();
  const hh = n.getHours().toString().padStart(2, '0');
  const mm = n.getMinutes().toString().padStart(2, '0');
  document.getElementById('clock').textContent = hh + ':' + mm;
  document.getElementById('date').textContent = DAYS[n.getDay()] + ' ' + n.getDate() + ' ' + MONTHS[n.getMonth()];
}
buildNav();
setInterval(tick, 1000);
tick();

// ---------- Schaling naar het scherm (1920×1080, gecentreerd) ----------
function fit() {
  const stage = document.getElementById('stage');
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const x = (window.innerWidth - 1920 * s) / 2;
  const y = (window.innerHeight - 1080 * s) / 2;
  stage.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
}
window.addEventListener('resize', fit);
fit();

// ---------- WebSocket naar de backend (pad via Ingress; token blijft aan de serverkant) ----------
function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const dir = location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1);
  return proto + '//' + location.host + dir + 'ws';
}
function connect() {
  ws = new WebSocket(wsUrl());
  ws.onopen = () => { retry = 0; send({ type: 'kosten_req' }); };
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'snapshot') {
      connected = !!m.connected;
      states.clear();
      for (const s of m.states || []) states.set(s.entity_id, s);
      forecast = Array.isArray(m.forecast) ? m.forecast : forecast;
      agenda = m.agenda || agenda;
      waste = m.waste || waste;
      countdowns = Array.isArray(m.countdowns) ? m.countdowns : countdowns;
      rooms = m.rooms || rooms;
      tariffs = m.tariffs || tariffs;
      vehicles = m.vehicles || vehicles;
      if (typeof m.cameraMelding === 'boolean') cameraMelding = m.cameraMelding;
      speakers = Array.isArray(m.speakers) ? m.speakers : speakers;
      garden = m.garden || garden;
      agendaCals = Array.isArray(m.agendaCals) ? m.agendaCals : agendaCals;
      roles = m.roles || roles;
      if (m.version) appVersion = String(m.version);
      schedule();
    } else if (m.type === 'states') {
      for (const s of m.states) states.set(s.entity_id, s);
      schedule();
    } else if (m.type === 'connection') {
      connected = !!m.connected;
      schedule();
    } else if (m.type === 'forecast') {
      forecast = Array.isArray(m.days) ? m.days : [];
      schedule();
    } else if (m.type === 'waste') {
      waste = { configured: !!m.configured, events: Array.isArray(m.events) ? m.events : [] };
      schedule();
    } else if (m.type === 'tarieven' || m.type === 'tarieven_fout') {
      if (typeof handleTarievenMsg === 'function') handleTarievenMsg(m);
    } else if (m.type === 'energie_uur') {
      energyUur = m; if (currentPage === 'energy' && energyView === 'historiek') renderEnergyPage();
    } else if (m.type === 'kosten') {
      kostenState = m; if (currentPage === 'energy') renderEnergyPage(); renderKostenHome();
    } else if (m.type === 'agenda') {
      agenda = { configured: !!m.configured, events: Array.isArray(m.events) ? m.events : [] };
      schedule();
    } else if (m.type === 'ma_search' || m.type === 'ma_play') {
      onMaMsg(m);
    } else if (m.type === 'browse') {
      onBrowse(m);
    } else if (m.type === 'agenda_range') {
      onAgendaRange(m);
    } else if (m.type === 'history') {
      onHistory(m);
    } else if (m.type === 'stats') {
      onStats(m);
    } else if (m.type === 'countdowns') {
      onCountdownsMsg(m);
    } else if (m.type === 'countdown_result') {
      onCountdownResult(m);
    } else if (m.type === 'countdown_imported') {
      onCountdownImported(m);
    } else if (m.type === 'agenda_year') {
      onAgendaYear(m);
    } else if (m.type === 'weather_detail') {
      onWeatherDetail(m);
    } else if (m.type === 'recording_avail') {
      onRecordingAvail(m);
    } else if (m.type === 'recording') {
      onRecording(m);
    } else if (m.type === 'webrtc_event') {
      onRtcEvent(m);
    } else if (m.type === 'error') {
      const status = document.getElementById('status');
      status.textContent = String(m.message || 'Fout');
      setTimeout(schedule, 3000);
    }
  };
  ws.onclose = () => {
    connected = false;
    schedule();
    retry++;
    setTimeout(connect, Math.min(15000, 1000 * Math.pow(2, Math.min(retry, 4))));
  };
  ws.onerror = () => {};
}
connect();

// ---------- Boodschappenlijst (0.2.98): lokale lijst op dit scherm (browser); geen gegevens naar Home Assistant ----------
const SHOP_KEY = 'pd.boodschappen';
const SHOP_HIST_KEY = 'pd.boodschappen.geschiedenis';
const SHOP_MAX = 200;
let shopItems = loadShopItems();
function loadShopItems() {
  try {
    const a = JSON.parse(localStorage.getItem(SHOP_KEY) || '[]');
    return Array.isArray(a) ? a.filter((x) => x && typeof x.text === 'string' && typeof x.id === 'string').slice(0, SHOP_MAX) : [];
  } catch (e) { return []; }
}
function saveShopItems() { try { localStorage.setItem(SHOP_KEY, JSON.stringify(shopItems)); } catch (e) { /* opslaan niet beschikbaar */ } }
function loadShopHist() { try { const h = JSON.parse(localStorage.getItem(SHOP_HIST_KEY) || '{}'); return h && typeof h === 'object' ? h : {}; } catch (e) { return {}; } }
function saveShopHist(h) { try { localStorage.setItem(SHOP_HIST_KEY, JSON.stringify(h)); } catch (e) { /* opslaan niet beschikbaar */ } }
// Voegt een artikel toe; dubbele open artikelen worden niet opnieuw toegevoegd. Geeft true bij een toevoeging.
function shopAdd(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!t || shopItems.length >= SHOP_MAX) return false;
  if (shopItems.some((i) => !i.done && i.text.toLowerCase() === t.toLowerCase())) return false;
  shopItems.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text: t, done: false });
  const h = loadShopHist(); const key = t.toLowerCase(); h[key] = { text: t, n: ((h[key] && h[key].n) || 0) + 1 }; saveShopHist(h);
  saveShopItems();
  return true;
}
function shopToggle(id) { const i = shopItems.find((x) => x.id === id); if (i) { i.done = !i.done; saveShopItems(); } }
function shopRemove(id) { shopItems = shopItems.filter((x) => x.id !== id); saveShopItems(); }
function shopClearDone() { shopItems = shopItems.filter((x) => !x.done); saveShopItems(); }
function shopClearAll() { shopItems = []; saveShopItems(); }
// Veelgekozen artikelen die nu niet op de lijst staan (snelkeuze).
function shopSuggestions(limit) {
  const open = new Set(shopItems.filter((i) => !i.done).map((i) => i.text.toLowerCase()));
  return Object.values(loadShopHist()).filter((h) => h && h.text && !open.has(String(h.text).toLowerCase()))
    .sort((a, b) => (b.n || 0) - (a.n || 0)).slice(0, limit || 12);
}
function renderShop() {
  const box = document.getElementById('shoplist');
  if (!box) return;
  box.replaceChildren();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title');
  t.appendChild(el('h2', null, 'Boodschappenlijst'));
  const open = shopItems.filter((i) => !i.done).length, done = shopItems.length - open;
  t.appendChild(el('div', 'lp-sub', open + ' open · ' + done + ' afgevinkt · opgeslagen op dit scherm'));
  head.appendChild(t);
  box.appendChild(head);
  const card = el('section', 'card shop-card');
  const addRow = el('div', 'shop-add');
  const input = document.createElement('input');
  input.type = 'text'; input.maxLength = 60; input.placeholder = 'Wat moet erop?'; input.className = 'cal-in shop-in';
  input.setAttribute('aria-label', 'Artikel toevoegen');
  const add = el('button', 'veh-act shop-addbtn', 'Toevoegen'); add.type = 'button';
  const doAdd = () => { if (shopAdd(input.value)) { renderShop(); const n = document.querySelector('#shoplist .shop-in'); if (n) n.focus(); } else { input.value = ''; input.focus(); } };
  add.addEventListener('click', doAdd);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
  addRow.appendChild(input); addRow.appendChild(add);
  card.appendChild(addRow);
  const sugg = shopSuggestions(12);
  if (sugg.length) {
    const sRow = el('div', 'shop-sugg');
    sRow.appendChild(el('span', 'shop-slab', 'Snel toevoegen'));
    for (const s of sugg) {
      const b = el('button', 'shop-chip', s.text); b.type = 'button';
      b.addEventListener('click', () => { shopAdd(s.text); renderShop(); });
      sRow.appendChild(b);
    }
    card.appendChild(sRow);
  }
  const list = el('div', 'shop-list');
  if (!shopItems.length) list.appendChild(el('div', 'note', 'De lijst is leeg. Voeg hierboven een artikel toe.'));
  const ordered = shopItems.slice().sort((a, b) => Number(a.done) - Number(b.done));
  for (const it of ordered) {
    const row = el('div', 'shop-row' + (it.done ? ' done' : ''));
    const cb = el('button', 'shop-check' + (it.done ? ' on' : '')); cb.type = 'button';
    cb.setAttribute('role', 'checkbox'); cb.setAttribute('aria-checked', String(it.done)); cb.setAttribute('aria-label', it.text);
    cb.appendChild(el('span', 'shop-tick', it.done ? '✓' : ''));
    cb.addEventListener('click', () => { shopToggle(it.id); renderShop(); });
    row.appendChild(cb);
    row.appendChild(el('span', 'shop-txt', it.text));
    const del = el('button', 'shop-del', '×'); del.type = 'button'; del.setAttribute('aria-label', 'Verwijderen: ' + it.text);
    del.addEventListener('click', () => { shopRemove(it.id); renderShop(); });
    row.appendChild(del);
    list.appendChild(row);
  }
  card.appendChild(list);
  const foot = el('div', 'shop-foot');
  const clrDone = el('button', 'veh-act shop-clr', 'Afgevinkte wissen'); clrDone.type = 'button';
  clrDone.disabled = !done;
  clrDone.addEventListener('click', () => askConfirm('Afgevinkte artikelen wissen?', done + ' afgevinkte artikel(en) worden van de lijst verwijderd.', () => { shopClearDone(); renderShop(); }));
  const clrAll = el('button', 'veh-act shop-clr sec', 'Alles wissen'); clrAll.type = 'button';
  clrAll.disabled = !shopItems.length;
  clrAll.addEventListener('click', () => askConfirm('Hele lijst wissen?', 'Alle ' + shopItems.length + ' artikel(en) worden van de lijst verwijderd.', () => { shopClearAll(); renderShop(); }));
  foot.appendChild(clrDone); foot.appendChild(clrAll);
  card.appendChild(foot);
  box.appendChild(card);
}

// Persoonlijke begroeting: prioriteit verjaardag > feestdag > afval > aftelling; daarna wisselende berichten; anders het standaardadvies.
const BOODSCHAP_NL = { rainy: 'regenachtig', pouring: 'regenachtig', sunny: 'zonnig', clear: 'helder', 'clear-night': 'helder', cloudy: 'bewolkt', partlycloudy: 'wisselend bewolkt', snowy: 'sneeuwachtig', 'snowy-rainy': 'nat en sneeuwachtig', windy: 'winderig', fog: 'mistig' };
function boodschapFor(d, cond) {
  const key = calDayKey(d);
  const tomKey = calDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  const cds = allCountdowns().map((c) => ({ c, p: String(c.date).split('-').map(Number) })).filter((x) => x.p[1] && x.p[2]);
  // 1. Verjaardag van vandaag
  for (const { c, p } of cds) {
    if (c.kind === 'verjaardag' && p[1] === d.getMonth() + 1 && p[2] === d.getDate()) {
      const names = birthdayNames(d);
      return 'Gefeliciteerd, ' + names.join(' en ') + '!';
    }
  }
  // 2. Feestdag
  const hol = holidayName(d);
  if (hol) return 'Fijne ' + hol.toLowerCase() + '!';
  // 3. Afval vandaag of morgen
  const typesOn = (k) => [...new Set(((waste && waste.events) || []).filter((e) => e.date === k).map((e) => WASTE_LABEL[e.type] || e.type))];
  const wToday = typesOn(key), wTom = typesOn(tomKey);
  if (wToday.length) return 'Vandaag wordt opgehaald: ' + wToday.join(' en ').toLowerCase() + '.';
  if (wTom.length) return 'Vergeet morgen het ' + wTom.join(' en ').toLowerCase() + ' niet.';
  // 4. Aftelling vandaag, morgen of binnen een week
  for (const { c, p } of cds) {
    if (c.kind === 'verjaardag') continue;
    const target = new Date(p[0], p[1] - 1, p[2]);
    const days = Math.round((target - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days === 0) return 'Vandaag: ' + c.title + '!';
    if (days === 1) return 'Morgen: ' + c.title + '!';
  }
  // 5. Wisselende berichten (ververst elke 10 minuten)
  const others = [];
  for (const { c, p } of cds) {
    if (c.kind === 'verjaardag') continue;
    const target = new Date(p[0], p[1] - 1, p[2]);
    const days = Math.round((target - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days > 1 && days <= 7) others.push('Nog ' + days + ' dagen tot ' + c.title + '!');
  }
  const vBat = st(E.volvoBat), vCh = st(E.volvoCharge);
  const vPct = vBat && !unavailable(vBat) ? num(vBat.state) : null;
  if (vPct !== null && vPct >= 80 && vCh && /charg/i.test(String(vCh.state)) && !/nocharg|notcharg/i.test(String(vCh.state))) others.push('De Volvo is bijna opgeladen.');
  const tomF = Array.isArray(forecast) ? forecast[1] : null;
  if (tomF && tomF.condition && BOODSCHAP_NL[tomF.condition]) others.push('Morgen wordt het ' + BOODSCHAP_NL[tomF.condition] + (tomF.temperature !== null ? ', tot ' + fmt0(tomF.temperature) + '°.' : '.'));
  if (others.length) return others[Math.floor(Date.now() / 600000) % others.length];
  // 6. Standaardadvies (incl. avond- en nachtregels)
  return sublineFor(d, cond);
}

// Verjaardagsmodus: op de verjaardag zelf een persoonlijke begroeting, subtiele confetti en feestelijke accenten.
function birthdayNames(d) {
  const m = d.getMonth() + 1, dd = d.getDate();
  return allCountdowns().filter((c) => c.kind === 'verjaardag').filter((c) => { const p = String(c.date).split('-').map(Number); return p[1] === m && p[2] === dd; })
    .map((c) => String(c.title).split(' ')[0]).filter(Boolean);
}
function applyParty(d) {
  const st = document.getElementById('stage');
  if (!st) return;
  const on = birthdayNames(d).length > 0;
  st.classList.toggle('party', on);
  const old = st.querySelector('.confetti');
  if (!on) { if (old) old.remove(); return; }
  if (old) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const cols = ['#ffd98a', '#ff9ad0', '#8fd3ff', '#b9f5c7'];
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span');
    s.style.left = (Math.random() * 100) + '%';
    s.style.animationDelay = (-Math.random() * 14) + 's';
    s.style.animationDuration = (12 + Math.random() * 10) + 's';
    s.style.setProperty('--c', cols[i % cols.length]);
    box.appendChild(s);
  }
  st.insertBefore(box, st.firstChild);
}

// ---------- Weer- en Aftelpagina (0.2.114) ----------
// Weer: de zevendaagse verwachting van weer.thuis (de thuislocatie van Home Assistant).
// ---------- Weerpagina (0.2.119): actueel weer, speelse weekweergave, aanvullend. Geen buienradar en geen uurgrafiek meer. ----------
let wDetail = null;          // laatste weerdetail van de server (of { error })
let wReqAt = 0;
const WX_DIRS = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'];
const WX_BG = { rainy: 'rain', pouring: 'rain', 'lightning-rainy': 'rain', lightning: 'rain', snowy: 'snow', 'snowy-rainy': 'snow', sunny: 'sun', clear: 'sun', 'clear-night': 'night', partlycloudy: 'cloud', cloudy: 'cloud', fog: 'cloud', windy: 'cloud' };
function wxDir(deg) { return deg === null || deg === undefined ? '–' : WX_DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }
function onWeatherDetail(m) { wDetail = m.error ? { error: m.error } : m; if (currentPage === 'weer') renderWeerPage(); }
function wxRequest(force) {
  if (!force && Date.now() - wReqAt < 60000) return;
  wReqAt = Date.now();
  send({ type: 'weather_req' });
}
setInterval(() => { if (currentPage === 'weer') wxRequest(true); }, 10 * 60 * 1000);
function uvLabel(v) { return v === null ? '–' : v < 3 ? 'Laag' : v < 6 ? 'Matig' : v < 8 ? 'Hoog' : v < 11 ? 'Zeer hoog' : 'Extreem'; }
function aqiLabel(v) { return v === null ? '–' : v <= 20 ? 'Goed' : v <= 40 ? 'Redelijk' : v <= 60 ? 'Matig' : v <= 80 ? 'Slecht' : v <= 100 ? 'Zeer slecht' : 'Extreem slecht'; }
const WX_TILE_ICON = { feel: 'thermometer', hum: 'droplets', wind: 'wind', rain: 'cloud-rain', uv: 'sun', aqi: 'cloud', pres: 'zap', sun: 'sun', day: 'sun' };
function wxT(v, unit) {
  if (v === null || v === undefined || isNaN(Number(v))) return '–';
  return (Math.round(Number(v)) + 0).toLocaleString('nl-BE') + (unit === undefined ? '°' : unit);
}
function wxTile(parent, label, value, sub, kind) {
  const t = el('div', 'wx-stat' + (kind ? ' c-' + kind : ''));
  if (kind && WX_TILE_ICON[kind]) {
    const top = el('div', 'wx-slrow');
    const ic = el('span', 'wx-sic'); ic.appendChild(icon(WX_TILE_ICON[kind])); top.appendChild(ic);
    top.appendChild(el('span', 'wx-sl', label));
    t.appendChild(top);
  } else t.appendChild(el('div', 'wx-sl', label));
  t.appendChild(el('div', 'wx-sv', value));
  if (sub) t.appendChild(el('div', 'wx-ss', sub));
  parent.appendChild(t);
  return t;
}
// Actueel weer: groot icoon, temperatuur met één decimaal, en de metingen.
function wxNowCard(det, w, gw) {
  const card = el('section', 'card wx-now');
  const left = el('div', 'wx-nowl');
  const ic = el('div', 'wx-bigicon'); ic.appendChild(wxIcon(w && !unavailable(w) ? (GARDEN_CONDITION_ICON[w.state] || 'cloud') : 'cloud')); left.appendChild(ic);
  const tb = el('div', 'wx-tbox');
  const tempNow = gw.temp !== null ? gw.temp : (det && det.current ? det.current.temp : null);
  tb.appendChild(el('div', 'wx-temp', wxT(tempNow)));
  tb.appendChild(el('div', 'wx-cond', w && !unavailable(w) ? (GARDEN_CONDITION_NL[w.state] || capFirst(String(w.state))) : 'Niet beschikbaar'));
  tb.appendChild(el('div', 'wx-loc', 'Knesselare'));
  left.appendChild(tb);
  card.appendChild(left);
  const grid = el('div', 'wx-statgrid');
  const a = w && w.attrs ? w.attrs : {};
  const cur = det && det.current ? det.current : {};
  const feel = num(a.apparent_temperature) !== null ? num(a.apparent_temperature) : cur.feel;
  const hum = gw.hum !== null ? gw.hum : cur.hum;
  const wind = num(a.wind_speed) !== null ? num(a.wind_speed) : cur.wind;
  const bearing = num(a.wind_bearing) !== null ? num(a.wind_bearing) : cur.bearing;
  const next = det && Array.isArray(det.hourly) && det.hourly.length ? det.hourly[0] : null;
  const precipNext = next && next.precip !== null && next.precip !== undefined ? next.precip : cur.precip;
  const probNext = next && next.prob !== null && next.prob !== undefined ? next.prob : null;
  wxTile(grid, 'Gevoelstemperatuur', wxT(feel), null, 'feel');
  wxTile(grid, 'Luchtvochtigheid', hum !== null && hum !== undefined ? fmt0(hum) + ' %' : '–', null, 'hum');
  wxTile(grid, 'Wind', wind !== null && wind !== undefined ? fmt0(wind) + ' km/u' : '–', bearing !== null && bearing !== undefined ? 'uit ' + wxDir(bearing) : null, 'wind');
  wxTile(grid, 'Neerslag komend uur', precipNext !== null && precipNext !== undefined ? wxT(precipNext, ' mm') : '–', probNext !== null ? 'kans ' + fmt0(probNext) + ' %' : null, 'rain');
  card.appendChild(grid);
  return card;
}
// Speelse zin per dag, afgeleid van de dagverwachting (weersomstandigheid, neerslag, wind en temperatuur).
function wxDayPhrase(f) {
  if (!f) return { text: 'Nog geen verwachting', kind: 'cloud' };
  const c = f.condition || '';
  const mm = f.precipitation !== null && f.precipitation !== undefined ? f.precipitation : 0;
  const prob = f.precipitation_probability !== null && f.precipitation_probability !== undefined ? f.precipitation_probability : 0;
  const wind = f.wind_speed !== null && f.wind_speed !== undefined ? f.wind_speed : 0;
  const tmax = f.temperature, tmin = f.templow;
  if (c === 'snowy' || c === 'snowy-rainy') return { text: 'Sneeuwpret!', kind: 'snow' };
  if (tmin !== null && tmin !== undefined && tmin <= 0) return { text: 'IJskoud: muts op!', kind: 'frost' };
  if (c === 'lightning-rainy' || c === 'lightning') return { text: 'Onweer: blijf liever binnen', kind: 'rain' };
  if (c === 'rainy' || c === 'pouring' || mm >= 2) return { text: 'Paraplu-dag!', kind: 'rain' };
  if (prob >= 50) return { text: 'Misschien een buitje', kind: 'rain' };
  if (c === 'windy' || wind >= 40) return { text: 'Stevig waaien!', kind: 'wind' };
  if (c === 'sunny' || c === 'clear-night') return tmax !== null && tmax !== undefined && tmax >= 12 ? { text: 'Terrasdag!', kind: 'sun' } : { text: 'Zon met een jas', kind: 'sun' };
  if (c === 'partlycloudy') return { text: 'Zon piept er tussenuit', kind: 'cloud' };
  if (c === 'fog') return { text: 'Mistig begin van de dag', kind: 'cloud' };
  return { text: 'Rustige grijze dag', kind: 'cloud' };
}
// Eén zin voor de hele week.
function wxWeekStory(days) {
  const ks = days.filter(Boolean);
  const sun = ks.filter((f) => f.condition === 'sunny' || f.condition === 'clear-night').length;
  const rain = ks.filter((f) => ['rainy', 'pouring', 'lightning-rainy', 'lightning'].includes(f.condition) || (f.precipitation !== null && f.precipitation >= 2)).length;
  const frost = ks.filter((f) => f.templow !== null && f.templow !== undefined && f.templow <= 0).length;
  const parts = [];
  if (sun) parts.push(sun + (sun === 1 ? ' zonnige dag' : ' zonnige dagen'));
  if (rain) parts.push(rain + (rain === 1 ? ' natte dag' : ' natte dagen'));
  if (frost) parts.push(frost + (frost === 1 ? ' vorstdag' : ' vorstdagen'));
  return parts.length ? 'Deze week: ' + parts.join(', ') + '.' : 'Deze week: wisselend weer, geen uitschieters.';
}
// De week in zeven speelse dagen: icoon, zin, temperatuurbalk, druppels, wind.
function wxWeekCard(parent, days) {
  const card = el('section', 'card wx-week');
  const story = el('div', 'wx-story', wxWeekStory(days));
  card.appendChild(story);
  const ks = days.filter(Boolean);
  const lows = ks.map((f) => f.templow).filter((v) => v !== null && v !== undefined);
  const highs = ks.map((f) => f.temperature).filter((v) => v !== null && v !== undefined);
  const wMin = lows.length ? Math.min(...lows) : 0;
  const wMax = highs.length ? Math.max(...highs) : 1;
  const span = Math.max(1, wMax - wMin);
  const row = el('div', 'wx-days');
  const todayKey = calDayKey(new Date());
  for (let i = 0; i < 7; i++) {
    const f = days[i];
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
    const ph = wxDayPhrase(f);
    const col = el('div', 'wx-dayc k-' + ph.kind + (calDayKey(d) === todayKey ? ' today' : ''));
    col.appendChild(el('div', 'wx-dn', i === 0 ? 'Vandaag' : d.toLocaleDateString('nl-BE', { weekday: 'long' })));
    col.appendChild(el('div', 'wx-dd', d.toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' })));
    const ic = el('div', 'wx-dicon'); ic.appendChild(wxIcon(f && f.condition ? (GARDEN_CONDITION_ICON[f.condition] || 'cloud') : 'cloud')); col.appendChild(ic);
    col.appendChild(el('div', 'wx-bubble', ph.text));
    // Temperatuurbalk op de weekschaal
    const lo = f && f.templow !== null && f.templow !== undefined ? f.templow : null;
    const hi = f && f.temperature !== null && f.temperature !== undefined ? f.temperature : null;
    const rng = el('div', 'wx-range');
    if (lo !== null && hi !== null) {
      const bar = el('div', 'wx-rbarfill');
      bar.style.left = Math.max(0, (lo - wMin) / span * 100) + '%';
      bar.style.width = Math.max(8, (hi - lo) / span * 100) + '%';
      rng.appendChild(bar);
    }
    col.appendChild(rng);
    col.appendChild(el('div', 'wx-temps', hi !== null ? wxT(hi) : '–'));
    col.appendChild(el('div', 'wx-low', lo !== null ? 'min ' + wxT(lo) : 'min –'));
    // Druppels naar neerslag
    const mm = f && f.precipitation !== null && f.precipitation !== undefined ? f.precipitation : null;
    const prob = f && f.precipitation_probability !== null && f.precipitation_probability !== undefined ? f.precipitation_probability : null;
    const n = mm === null ? (prob !== null && prob >= 70 ? 2 : 0) : mm >= 8 ? 4 : mm >= 3 ? 3 : mm >= 1 ? 2 : mm > 0 ? 1 : 0;
    const drops = el('div', 'wx-drops');
    for (let k = 0; k < 4; k++) { const dr = el('span', 'wx-drop' + (k < n ? ' on' : '')); dr.appendChild(icon('droplets')); drops.appendChild(dr); }
    col.appendChild(drops);
    col.appendChild(el('div', 'wx-pl', (mm !== null ? fmtKw(mm) + ' mm' : '– mm') + (prob !== null ? ' · ' + fmt0(prob) + ' %' : '')));
    // Wind met pijl
    const wind = f && f.wind_speed !== null && f.wind_speed !== undefined ? f.wind_speed : null;
    const brg = f && f.wind_bearing !== null && f.wind_bearing !== undefined ? f.wind_bearing : null;
    const wr = el('div', 'wx-wind');
    if (brg !== null) {
      const arr = el('span', 'wx-arrow'); arr.appendChild(icon('arrow-right'));
      arr.style.transform = 'rotate(' + ((((brg + 180) % 360) - 90 + 360) % 360) + 'deg)';
      wr.appendChild(arr);
    }
    wr.appendChild(el('span', 'wx-wt', wind !== null ? fmt0(wind) + ' km/u' : '– km/u'));
    col.appendChild(wr);
    row.appendChild(col);
  }
  card.appendChild(row);
  parent.appendChild(card);
}
// Aanvullende gegevens: zon, daglengte, UV, luchtkwaliteit en luchtdruk.
function wxExtra(parent, det, w) {
  const a = w && w.attrs ? w.attrs : {};
  const sunrise = det && det.daily && det.daily.sunrise ? String(det.daily.sunrise[0] || '').slice(11, 16) : null;
  const sunset = det && det.daily && det.daily.sunset ? String(det.daily.sunset[0] || '').slice(11, 16) : null;
  const dl = det && det.daily && det.daily.daylight !== null && det.daily.daylight !== undefined ? det.daily.daylight[0] : null;
  const uv = det && det.daily && det.daily.uvMax ? num(det.daily.uvMax[0]) : null;
  const aqi = det && det.aq ? det.aq.aqi : null;
  const pressure = num(a.pressure) !== null ? num(a.pressure) : (det && det.current ? det.current.pressure : null);
  wxTile(parent, 'Zonsopgang', sunrise || '–', null, 'sun');
  wxTile(parent, 'Zonsondergang', sunset || '–', null, 'day');
  wxTile(parent, 'Daglengte', dl !== null && dl !== undefined ? Math.floor(dl / 3600) + ' u ' + String(Math.round((dl % 3600) / 60)).padStart(2, '0') + ' min' : '–', null, 'sun');
  wxTile(parent, 'UV-index (max vandaag)', uv !== null ? fmt0(uv) : '–', uvLabel(uv), 'uv');
  wxTile(parent, 'Luchtkwaliteit', aqi !== null ? 'EAQI ' + fmt0(aqi) : '–', aqiLabel(aqi), 'aqi');
  wxTile(parent, 'Luchtdruk', pressure !== null && pressure !== undefined ? fmt0(pressure) + ' hPa' : '–', null, 'pres');
}
// Waarschuwingen: indicatief, afgeleid van de verwachting. Officiële KMI-waarschuwingen zijn niet gekoppeld.
function wxWarnings(det) {
  const out = [];
  const days = Array.isArray(forecast) ? forecast.slice(0, 7) : [];
  const frost = days.findIndex((f) => f && f.templow !== null && f.templow <= 0);
  if (frost >= 0) out.push('Vorst verwacht ' + new Date(days[frost].datetime + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'long' }));
  const rain = days.find((f) => f && f.precipitation !== null && f.precipitation >= 15);
  if (rain) out.push('Veel neerslag verwacht (' + fmtKw(rain.precipitation) + ' mm)');
  const uv = det && det.daily && det.daily.uvMax ? num(det.daily.uvMax[0]) : null;
  if (uv !== null && uv >= 6) out.push('Hoge UV-index vandaag (max ' + fmt0(uv) + ')');
  const aqi = det && det.aq ? det.aq.aqi : null;
  if (aqi !== null && aqi > 60) out.push('Slechte luchtkwaliteit (EAQI ' + fmt0(aqi) + ')');
  return out;
}
function renderWeerPage() {
  const box = document.getElementById('weerpage');
  if (!box) return;
  box.replaceChildren();
  const w = st(E.weather);
  const gw = gardenWeather();
  const det = wDetail && !wDetail.error ? wDetail : null;
  const bg = w && WX_BG[w.state] ? WX_BG[w.state] : 'cloud';
  box.className = 'weerpage wx-bg-' + bg;
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Weer')); t.appendChild(el('div', 'lp-sub', 'Knesselare · de week in één oogopslag'));
  head.appendChild(t);
  box.appendChild(head);
  const main = el('div', 'wx-main');
  main.appendChild(wxNowCard(det, w, gw));
  const days = Array.isArray(forecast) ? forecast.slice(0, 7) : [];
  wxWeekCard(main, days);
  const extra = el('section', 'card wx-extra');
  const grid = el('div', 'wx-statgrid wx-extragrid');
  wxExtra(grid, det, w);
  extra.appendChild(grid);
  const warns = wxWarnings(det);
  const wb = el('div', 'wx-warn');
  if (warns.length) for (const s of warns) wb.appendChild(el('span', 'wx-wchip', s));
  else wb.appendChild(el('span', 'wx-wnone', 'Geen waarschuwingen op basis van de verwachting'));
  extra.appendChild(wb);
  main.appendChild(extra);
  box.appendChild(main);
  const errs = det ? det.errors : (wDetail && wDetail.error ? [wDetail.error] : []);
  if (errs && errs.length) box.appendChild(el('div', 'wx-foot', errs.join(' ')));
  box.appendChild(el('div', 'wx-foot', 'Gegevens: Home Assistant · Open-Meteo (CC BY 4.0).'));
}

// ---------- Aftellen (0.2.117): visuele tegels, filters, uitgelicht, detail, formulier, agenda-suggesties ----------
// Eén bron: de server (serveropties + eigen aftellingen). Het Overzicht gebruikt dezelfde lijst.
let aftErrors = [];
let aftDup = 0;
let aftAgendaCount = 0;
let aftAgendaItems = null;   // suggesties uit de agenda (komend jaar); null = nog niet opgehaald
let aftFilter = 'alle';
let aftShowPast = false;
let aftOverlay = null;       // 'detail' | 'form' | 'agenda'
let aftDetailId = null;
let aftForm = null;
let aftPendingImage = null;
let aftMigrated = false;
let aftAgendaReqAt = 0;
const AFT_FILTERS = [['alle', 'Alles'], ['gezin', 'Gezin'], ['verjaardag', 'Verjaardagen'], ['vakantie', 'Vakanties'], ['evenement', 'Evenementen'], ['overige', 'Overige']];
const AFT_ICON_CHOICES = ['cake', 'plane', 'sparkles', 'music', 'sun', 'tree-pine', 'heart', 'gift', 'palmtree', 'ticket', 'star', 'calendar-days'];
const AFT_CAT_LABEL = { gezin: 'Gezin', verjaardag: 'Verjaardag', vakantie: 'Vakantie', evenement: 'Evenement', overige: 'Overige' };
function aftDir() { return location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1); }
// Volgende datum van een aftelling. Verjaardagen en jaarlijkse items tellen automatisch naar het volgende jaar.
function aftNext(c, now) {
  const [y, m, d] = String(c.date).split('-').map(Number);
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let t;
  if (c.kind === 'verjaardag' || c.repeat) { t = new Date(now.getFullYear(), m - 1, d); if (t < t0) t = new Date(now.getFullYear() + 1, m - 1, d); }
  else t = new Date(y, m - 1, d);
  const days = Math.round((t - t0) / 86400000);
  return { t, days, past: days < 0 };
}
// Leeftijd alleen tonen als het geboortejaar echt bekend is (1900 is een placeholder).
function aftAge(c, t) {
  const y = Number(String(c.date).slice(0, 4));
  if (c.kind !== 'verjaardag' || !y || y <= 1900) return null;
  return t.getFullYear() - y;
}
function aftTone(days) { return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : days <= 7 ? 'soon' : days <= 30 ? 'near' : 'far'; }
function aftDaysText(days) { return days === 0 ? 'Vandaag!' : days === 1 ? 'Morgen!' : null; }
function aftSourceLabel(c) { return c.source === 'agenda' ? 'Uit agenda' : c.source === 'opties' ? 'Serveroptie' : 'Handmatig'; }
function aftMatches(c) {
  if (aftFilter === 'alle') return true;
  if (aftFilter === 'verjaardag') return c.kind === 'verjaardag' || c.category === 'verjaardag';
  return c.category === aftFilter;
}
// Alle aftellingen (één bron), met de volgende datum erbij.
function aftAll() {
  const now = new Date();
  return (Array.isArray(countdowns) ? countdowns : []).map((c) => Object.assign({}, c, aftNext(c, now)));
}
function aftTile(c, big) {
  const dir = aftDir();
  const tone = aftTone(c.days);
  const t = el('button', 'aft-t ' + tone + (big ? ' big' : '') + (c.kind === 'verjaardag' ? ' bday' : '') + (c.pinned ? ' pinned' : ''));
  t.type = 'button';
  if (c.image) t.style.backgroundImage = 'url("' + dir + 'aftel-img/' + String(c.image).split('/').pop() + '")';
  t.setAttribute('aria-label', c.title);
  const top = el('div', 'aft-top');
  const ic = el('div', 'aft-ic'); ic.appendChild(icon(c.icon || (c.kind === 'verjaardag' ? 'cake' : 'calendar-days'))); top.appendChild(ic);
  top.appendChild(el('span', 'aft-src', AFT_CAT_LABEL[c.category] || 'Overige'));
  if (c.featured) top.appendChild(el('span', 'aft-star', '★'));
  t.appendChild(top);
  const name = el('div', 'aft-name', String(c.title));
  t.appendChild(name);
  const age = aftAge(c, c.t);
  t.appendChild(el('div', 'aft-date', c.t.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }) + (age !== null && age > 0 ? ' · wordt ' + age : '')));
  const word = aftDaysText(c.days);
  const num = el('div', 'aft-num');
  if (word) num.appendChild(el('span', 'aft-word', word));
  else { num.appendChild(el('span', 'aft-count', String(c.days))); num.appendChild(el('span', 'aft-unit', c.days === 1 ? 'dag' : 'dagen')); }
  t.appendChild(num);
  if (c.kind === 'verjaardag') for (let i = 0; i < 6; i++) t.appendChild(el('span', 'aft-spark s' + i, ''));
  t.addEventListener('click', () => { aftDetailId = c.id; aftOverlay = 'detail'; renderAftelPage(); });
  return t;
}
function renderAftelPage() {
  const box = document.getElementById('aftelpage');
  if (!box) return;
  box.replaceChildren();
  if (!aftMigrated) { /* migratie wordt bij het eerste bericht van de server afgehandeld */ }
  const head = el('div', 'en-top aft-head');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Aftellen')); t.appendChild(el('div', 'lp-sub', 'Naar wat we hebben om naar uit te kijken')); head.appendChild(t);
  box.appendChild(head);
  const bar = el('div', 'aft-bar');
  for (const [v, lab] of AFT_FILTERS) {
    const b = el('button', 'aft-chip' + (aftFilter === v ? ' on' : ''), lab); b.type = 'button';
    b.addEventListener('click', () => { aftFilter = v; renderAftelPage(); });
    bar.appendChild(b);
  }
  const spacer = el('div', 'aft-spacer'); bar.appendChild(spacer);
  const past = el('button', 'aft-chip' + (aftShowPast ? ' on' : ''), 'Toon voorbije'); past.type = 'button';
  past.addEventListener('click', () => { aftShowPast = !aftShowPast; renderAftelPage(); });
  bar.appendChild(past);
  const ag = el('button', 'aft-btn', 'Uit agenda' + (aftAgendaCount ? ' (' + aftAgendaCount + ')' : '')); ag.type = 'button';
  ag.addEventListener('click', () => { aftOverlay = 'agenda'; aftRequestAgenda(false); renderAftelPage(); });
  bar.appendChild(ag);
  const add = el('button', 'aft-btn primary', '+ Aftelling'); add.type = 'button';
  add.addEventListener('click', () => { aftForm = null; aftOpenForm({}); });
  bar.appendChild(add);
  box.appendChild(bar);
  const all = aftAll().filter(aftMatches);
  const upcoming = all.filter((c) => !c.past).sort((a, b) => a.days - b.days || String(a.title).localeCompare(String(b.title)));
  const pastList = all.filter((c) => c.past).sort((a, b) => b.days - a.days);
  const featured = upcoming.filter((c) => c.featured).slice(0, 3);
  const rest = upcoming.filter((c) => !featured.includes(c));
  if (featured.length) {
    box.appendChild(el('div', 'aft-sec', 'Om naar uit te kijken'));
    const fr = el('div', 'aft-featured n' + featured.length);
    for (const c of featured) fr.appendChild(aftTile(c, true));
    box.appendChild(fr);
  }
  const grid = el('div', 'aft-grid');
  if (!upcoming.length && !(aftShowPast && pastList.length)) {
    grid.appendChild(el('div', 'aft-empty', (Array.isArray(countdowns) && countdowns.length) ? 'Geen aftellingen in deze categorie.' : 'Nog geen aftellingen. Voeg er een toe met "+ Aftelling".'));
  }
  for (const c of rest) grid.appendChild(aftTile(c, false));
  if (aftShowPast) for (const c of pastList) { const tt = aftTile(c, false); tt.classList.add('past'); grid.appendChild(tt); }
  box.appendChild(grid);
  if (aftErrors.length) {
    const det = el('details', 'aft-notes');
    det.appendChild(el('summary', null, aftErrors.length + ' regel(s) niet opgenomen of dubbel: bekijk de reden'));
    for (const e of aftErrors) det.appendChild(el('div', 'aft-note-line', (e.tekst ? '“' + e.tekst + '” — ' : '') + e.reden));
    box.appendChild(det);
  }
  box.appendChild(el('div', 'aft-foot', 'Aftellingen uit de serveropties worden in Home Assistant beheerd. Eigen aftellingen worden op de server bewaard.'));
  if (aftOverlay === 'detail' && aftDetailId) renderAftDetail(box);
  if (aftOverlay === 'form' && aftForm) renderAftForm(box);
  if (aftOverlay === 'agenda') renderAftAgenda(box);
}
function aftOverlayBox(box, cls) {
  const ov = el('div', 'aft-ov ' + (cls || ''));
  ov.addEventListener('click', (e) => { if (e.target === ov) aftCloseOverlay(); });
  box.appendChild(ov);
  return ov;
}
function aftCloseOverlay() { aftOverlay = null; aftDetailId = null; aftForm = null; aftPendingImage = null; renderAftelPage(); }
function aftFindById(id) { return aftAll().find((c) => c.id === id) || null; }
function renderAftDetail(box) {
  const c = aftFindById(aftDetailId);
  if (!c) { aftOverlay = null; return; }
  const ov = aftOverlayBox(box, 'detail');
  const card = el('section', 'card aft-detail');
  const hero = el('div', 'aft-dhero ' + aftTone(c.days) + (c.image ? '' : ' noimg'));
  if (c.image) hero.style.backgroundImage = 'url("' + aftDir() + 'aftel-img/' + String(c.image).split('/').pop() + '")';
  const hi = el('div', 'aft-dico'); hi.appendChild(icon(c.icon || 'calendar-days')); hero.appendChild(hi);
  card.appendChild(hero);
  card.appendChild(el('h3', null, c.title));
  const age = aftAge(c, c.t);
  const txt = c.t.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (age !== null && age > 0 ? ' · wordt ' + age : '');
  card.appendChild(el('div', 'aft-ddate', txt));
  card.appendChild(el('div', 'aft-dleft', aftDaysText(c.days) || (c.days + (c.days === 1 ? ' dag' : ' dagen') + ' te gaan')));
  card.appendChild(el('div', 'aft-dmeta', 'Categorie: ' + (AFT_CAT_LABEL[c.category] || 'Overige') + ' · Bron: ' + aftSourceLabel(c) + (c.repeat ? ' · jaarlijks' : '')));
  const row = el('div', 'aft-dbtns');
  const openAg = el('button', 'aft-btn', 'Open in gezinsagenda'); openAg.type = 'button';
  openAg.addEventListener('click', () => { aftOverlay = null; aftDetailId = null; openCountdownDay(c.t); });
  row.appendChild(openAg);
  const pin = el('button', 'aft-btn' + (c.pinned ? ' on' : ''), c.pinned ? 'Niet meer op Overzicht' : 'Vastpinnen op Overzicht'); pin.type = 'button';
  pin.addEventListener('click', () => aftToggle(c, 'pinned'));
  row.appendChild(pin);
  const feat = el('button', 'aft-btn' + (c.featured ? ' on' : ''), c.featured ? 'Niet meer uitlichten' : 'Uitlichten'); feat.type = 'button';
  feat.addEventListener('click', () => aftToggle(c, 'featured'));
  row.appendChild(feat);
  if (c.source !== 'opties') {
    const edit = el('button', 'aft-btn', 'Bewerken'); edit.type = 'button';
    edit.addEventListener('click', () => { aftOpenForm(c); });
    row.appendChild(edit);
    const del = el('button', 'aft-btn danger', 'Verwijderen'); del.type = 'button';
    del.addEventListener('click', () => askConfirm('Aftelling verwijderen?', '“' + c.title + '” wordt van het tabblad Aftellen gehaald.' + (c.source === 'agenda' ? ' De afspraak in de agenda blijft bestaan.' : ''), () => {
      send({ type: 'countdown_delete', id: c.id });
      aftOverlay = null; aftDetailId = null; renderAftelPage();
    }));
    row.appendChild(del);
  }
  card.appendChild(row);
  if (c.source === 'opties') card.appendChild(el('div', 'aft-dnote', 'Deze aftelling staat in de serveropties van Home Assistant. Je kunt hem hier alleen uitlichten of vastpinnen.'));
  if (c.source === 'agenda') card.appendChild(el('div', 'aft-dnote', 'Deze aftelling komt uit de agenda. Verwijderen haalt alleen de aftelling weg, niet de afspraak.'));
  const close = el('button', 'aft-btn sec', 'Sluiten'); close.type = 'button';
  close.addEventListener('click', aftCloseOverlay);
  card.appendChild(close);
  ov.appendChild(card);
}
// Uitlichten en vastpinnen: voor eigen aftellingen en serveropties.
function aftToggle(c, key) {
  const next = !c[key];
  const base = { id: c.id, featured: c.featured, pinned: c.pinned };
  base[key] = next;
  if (c.source === 'opties') { send({ type: 'countdown_save', id: c.id, featured: base.featured, pinned: base.pinned }); return; }
  send({ type: 'countdown_save', id: c.id, item: { title: c.title, date: String(c.date).slice(0, 10), kind: c.kind, category: c.category, icon: c.icon, repeat: c.repeat === true, featured: base.featured, pinned: base.pinned, source: c.source, agenda: c.agenda || null } });
}
// Formulier: nieuw of bewerken. Serveropties: alleen uitlichten en vastpinnen.
function aftOpenForm(pre) {
  const now = new Date();
  const f = Object.assign({ id: '', title: '', date: calDayKey(now), kind: 'event', category: 'overige', icon: 'calendar-days', repeat: false, featured: false, pinned: false, source: 'eigen', agenda: null }, pre || {});
  if (f.date) f.date = String(f.date).slice(0, 10);
  aftForm = f;
  aftOverlay = 'form';
  aftPendingImage = null;
  renderAftelPage();
}
function renderAftForm(box) {
  const f = aftForm;
  const locked = f.source === 'opties';
  const ov = aftOverlayBox(box, 'form');
  const card = el('section', 'card aft-formcard');
  card.appendChild(el('h3', null, f.id ? (locked ? 'Aftelling' : 'Aftelling bewerken') : 'Nieuwe aftelling'));
  const err = el('div', 'aft-err', '');
  const field = (lab, input) => { const r = el('label', 'aft-frow'); r.appendChild(el('span', 'aft-flab', lab)); r.appendChild(input); card.appendChild(r); };
  const title = document.createElement('input'); title.type = 'text'; title.maxLength = 60; title.value = f.title; title.placeholder = 'Bijv. Lara of Lanzarote'; title.className = 'aft-in';
  title.disabled = locked;
  title.addEventListener('input', () => { f.title = title.value; });
  field('Naam', title);
  const date = document.createElement('input'); date.type = 'date'; date.value = f.date; date.className = 'aft-in'; date.disabled = locked;
  date.addEventListener('change', () => { f.date = date.value; });
  field('Datum', date);
  const kindRow = el('div', 'aft-chips');
  for (const [v, lab] of [['verjaardag', 'Verjaardag'], ['event', 'Gebeurtenis']]) {
    const b = el('button', 'aft-chip' + (f.kind === v ? ' on' : ''), lab); b.type = 'button'; b.disabled = locked;
    b.addEventListener('click', () => { f.kind = v; if (v === 'verjaardag') { f.repeat = true; f.category = 'verjaardag'; f.icon = 'cake'; } renderAftelPage(); });
    kindRow.appendChild(b);
  }
  field('Type', kindRow);
  const catRow = el('div', 'aft-chips');
  for (const k of ['gezin', 'verjaardag', 'vakantie', 'evenement', 'overige']) {
    const b = el('button', 'aft-chip' + (f.category === k ? ' on' : ''), AFT_CAT_LABEL[k]); b.type = 'button'; b.disabled = locked;
    b.addEventListener('click', () => { f.category = k; renderAftelPage(); });
    catRow.appendChild(b);
  }
  field('Categorie', catRow);
  const iconRow = el('div', 'aft-chips icons');
  for (const ic of AFT_ICON_CHOICES) {
    const b = el('button', 'aft-icbtn' + (f.icon === ic ? ' on' : '')); b.type = 'button'; b.disabled = locked;
    b.appendChild(icon(ic));
    b.setAttribute('aria-label', ic);
    b.addEventListener('click', () => { f.icon = ic; renderAftelPage(); });
    iconRow.appendChild(b);
  }
  field('Icoon', iconRow);
  const tg = (lab, key, dis) => {
    const b = el('button', 'aft-toggle' + (f[key] ? ' on' : ''), (f[key] ? 'Aan' : 'Uit')); b.type = 'button'; b.disabled = !!dis;
    b.addEventListener('click', () => { f[key] = !f[key]; renderAftelPage(); });
    field(lab, b);
  };
  if (f.kind === 'event') tg('Jaarlijks herhalen', 'repeat', locked);
  tg('Uitlichten', 'featured', false);
  tg('Vastpinnen op Overzicht', 'pinned', false);
  // Afbeelding (optioneel, max. 1,5 MB)
  const imgRow = el('div', 'aft-frow');
  imgRow.appendChild(el('span', 'aft-flab', 'Afbeelding'));
  const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp'; file.className = 'aft-file';
  file.disabled = locked || !f.id && false;
  const prevHint = el('span', 'aft-hint', aftPendingImage ? 'Gekozen' : (f.id && f.image ? 'Huidige afbeelding wordt vervangen als je een nieuwe kiest' : 'Optioneel'));
  file.addEventListener('change', () => {
    const fl = file.files && file.files[0];
    if (!fl) return;
    if (!/^image\/(png|jpeg|webp)$/.test(fl.type) || fl.size > 1500 * 1024) { err.textContent = 'Kies een PNG, JPEG of WebP van maximaal 1,5 MB.'; file.value = ''; return; }
    const r = new FileReader();
    r.onload = () => { aftPendingImage = String(r.result); err.textContent = ''; prevHint.textContent = 'Gekozen: ' + fl.name; };
    r.readAsDataURL(fl);
  });
  imgRow.appendChild(file); imgRow.appendChild(prevHint);
  card.appendChild(imgRow);
  card.appendChild(err);
  const btns = el('div', 'aft-dbtns');
  const cancel = el('button', 'aft-btn sec', 'Annuleren'); cancel.type = 'button';
  cancel.addEventListener('click', aftCloseOverlay);
  const save = el('button', 'aft-btn primary', 'Opslaan'); save.type = 'button';
  save.addEventListener('click', () => {
    if (!locked) {
      if (!String(f.title || '').trim()) { err.textContent = 'Vul een naam in.'; return; }
      if (!f.date || isNaN(new Date(f.date + 'T12:00:00'))) { err.textContent = 'Kies een datum.'; return; }
    }
    const item = locked ? null : { title: String(f.title).trim(), date: f.date, kind: f.kind === 'verjaardag' ? 'verjaardag' : 'event', category: f.category, icon: f.icon, repeat: f.kind === 'verjaardag' ? true : f.repeat === true, featured: f.featured === true, pinned: f.pinned === true, source: f.source || 'eigen', agenda: f.agenda || null };
    if (locked) send({ type: 'countdown_save', id: f.id, featured: f.featured === true, pinned: f.pinned === true });
    else send({ type: 'countdown_save', id: f.id || '', item, source: f.source || 'eigen' });
    aftForm = Object.assign({}, f, { saving: true });
    err.textContent = 'Opslaan…';
  });
  btns.appendChild(cancel); btns.appendChild(save);
  card.appendChild(btns);
  ov.appendChild(card);
}
// Agenda-suggesties: komend jaar; verjaardagen (woord in de titel) staan bovenaan.
function aftRequestAgenda(force) {
  if (!force && aftAgendaItems && Date.now() - aftAgendaReqAt < 10 * 60 * 1000) return;
  aftAgendaReqAt = Date.now();
  send({ type: 'agenda_year' });
}
function renderAftAgenda(box) {
  const ov = aftOverlayBox(box, 'agenda');
  const card = el('section', 'card aft-agcard');
  card.appendChild(el('h3', null, 'Uit de gezinsagenda'));
  card.appendChild(el('div', 'aft-dmeta', 'Kies een afspraak om als aftelling toe te voegen. De agenda-afspraak zelf verandert niet.'));
  const list = el('div', 'aft-aglist');
  if (aftAgendaItems === null) list.appendChild(el('div', 'note', 'Agenda laden…'));
  else if (!aftAgendaItems.length) list.appendChild(el('div', 'note', 'Geen afspraken gevonden in het komende jaar (of de agenda is niet gekoppeld).'));
  const already = new Set((Array.isArray(countdowns) ? countdowns : []).filter((c) => c.source === 'agenda').map((c) => c.agenda ? c.agenda.start : ''));
  const sorted = aftAgendaItems ? aftAgendaItems.slice().sort((a, b) => (b.birthday ? 1 : 0) - (a.birthday ? 1 : 0) || a.date.localeCompare(b.date)) : [];
  for (const a of sorted) {
    const row = el('div', 'aft-agrow' + (a.birthday ? ' bday' : ''));
    const d = new Date(a.date + 'T12:00:00');
    row.appendChild(el('span', 'aft-agd', isNaN(d) ? a.date : d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })));
    row.appendChild(el('span', 'aft-agt', a.title || '(zonder titel)'));
    if (a.birthday) row.appendChild(el('span', 'aft-agb', 'Verjaardag'));
    const isIn = already.has(a.start);
    const use = el('button', 'aft-btn' + (isIn ? ' on' : ''), isIn ? 'Staat al in Aftellen' : 'Toevoegen'); use.type = 'button'; use.disabled = isIn;
    use.addEventListener('click', () => {
      aftOpenForm({ id: '', title: a.title || 'Afspraak', date: a.date, kind: a.birthday ? 'verjaardag' : 'event', category: a.birthday ? 'verjaardag' : 'overige', icon: a.birthday ? 'cake' : 'calendar-days', repeat: a.birthday, source: 'agenda', agenda: { cal: a.cal, start: a.start } });
    });
    row.appendChild(use);
    list.appendChild(row);
  }
  card.appendChild(list);
  const close = el('button', 'aft-btn sec', 'Sluiten'); close.type = 'button';
  close.addEventListener('click', aftCloseOverlay);
  card.appendChild(close);
  ov.appendChild(card);
}
// Berichten van de server.
function onCountdownsMsg(m) {
  countdowns = Array.isArray(m.items) ? m.items : [];
  aftErrors = Array.isArray(m.errors) ? m.errors : [];
  aftDup = m.dup || 0;
  aftAgendaCount = m.agendaCount || 0;
  // Eenmalige overname van eerder browser-aftellingen
  const local = settings().aftellingen;
  if (!aftMigrated && Array.isArray(local) && local.length) {
    aftMigrated = true;
    send({ type: 'countdown_import', items: local.map((x) => ({ title: x.title, date: x.date, kind: x.kind === 'verjaardag' ? 'verjaardag' : 'event' })) });
  }
  if (currentPage === 'aftel' || currentPage === 'home') { renderAftelPage(); renderCountdowns(); }
  if (currentPage !== 'aftel') renderCountdowns();
}
function onCountdownResult(m) {
  if (!m.ok) { if (aftForm) aftForm = Object.assign({}, aftForm, { saving: false }); showToast('Aftellingen', m.error || 'Opslaan mislukt.'); if (aftOverlay === 'form') renderAftelPage(); return; }
  if (aftPendingImage && m.id) {
    send({ type: 'countdown_image', id: m.id, dataUrl: aftPendingImage });
    aftPendingImage = null;
  }
  aftForm = null; aftOverlay = null; aftDetailId = null;
  renderAftelPage();
}
function onCountdownImported(m) {
  const s = settings();
  s.aftellingen = [];
  saveSettings();
  showToast('Aftellingen overgenomen', (m.count || 0) + ' eigen aftelling(en) staan nu op het tabblad Aftellen.');
}
function onAgendaYear(m) {
  aftAgendaItems = Array.isArray(m.items) ? m.items : [];
  if (currentPage === 'aftel' && aftOverlay === 'agenda') renderAftelPage();
}
// Ververs elke minuut (dagwisselingen) zolang de pagina open is.
setInterval(() => { if (currentPage === 'aftel' && !aftOverlay) renderAftelPage(); }, 60000);

// Kerstman (0.2.149): duikt willekeurig op achter de onderrand van een tegel op het Overzicht, zwaait en verdwijnt weer.
function santaSvg() {
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, cls) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]); if (cls) n.setAttribute('class', cls); return n; };
  const svg = mk('svg', { viewBox: '0 0 100 120' });
  const body = mk('g', {}, 'xs-body');
  body.appendChild(mk('ellipse', { cx: 22, cy: 66, rx: 14, ry: 18, fill: '#8c3b25' }));
  body.appendChild(mk('path', { d: 'M12 52 Q22 44 30 52', stroke: '#e0b04a', 'stroke-width': 3, fill: 'none' }));
  body.appendChild(mk('rect', { x: 36, y: 56, width: 34, height: 38, rx: 14, fill: '#d6262e' }));
  body.appendChild(mk('rect', { x: 36, y: 80, width: 34, height: 6, fill: '#1b1b1b' }));
  body.appendChild(mk('rect', { x: 52, y: 79, width: 7, height: 8, rx: 1.5, fill: '#e0b04a' }));
  body.appendChild(mk('circle', { cx: 56, cy: 42, r: 13, fill: '#f6d2b5' }));
  body.appendChild(mk('path', { d: 'M43 40 Q46 18 66 22 Q74 24 72 34 Q62 30 56 34 Q48 36 43 40 Z', fill: '#d6262e' }));
  body.appendChild(mk('circle', { cx: 72, cy: 24, r: 5, fill: '#ffffff' }));
  body.appendChild(mk('rect', { x: 41, y: 38, width: 30, height: 6, rx: 3, fill: '#ffffff' }));
  body.appendChild(mk('path', { d: 'M45 46 Q50 62 56 58 Q62 62 67 46 Q62 52 56 50 Q50 52 45 46 Z', fill: '#ffffff' }));
  for (const ex of [51, 61]) {
    body.appendChild(mk('ellipse', { cx: ex, cy: 42, rx: 2.8, ry: 3.4, fill: '#1b2440' }));
    body.appendChild(mk('circle', { cx: ex + 0.9, cy: 40.6, r: 1, fill: '#ffffff' }));
  }
  body.appendChild(mk('path', { d: 'M52 49 Q56 52.5 60 49', stroke: '#1b2440', 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' }));
  body.appendChild(mk('circle', { cx: 47.5, cy: 47, r: 2.6, fill: '#ff8a8a', opacity: 0.55 }));
  body.appendChild(mk('circle', { cx: 64.5, cy: 47, r: 2.6, fill: '#ff8a8a', opacity: 0.55 }));
  svg.appendChild(body);
  const arm = mk('g', {}, 'xs-arm');
  arm.appendChild(mk('path', { d: 'M66 62 L80 78', stroke: '#c22329', 'stroke-width': 8, 'stroke-linecap': 'round', fill: 'none' }));
  arm.appendChild(mk('circle', { cx: 81, cy: 80, r: 4.5, fill: '#f6d2b5' }));
  svg.appendChild(arm);
  return svg;
}
let santaPeekTimer = null;
function santaPeek() {
  if (currentPage !== 'home' || document.hidden) return santaPlan(20000);
  const UIT = new Set(['waste', 'agenda', 'cars', 'door', 'weather', 'kosten-home', 'mower', 'binnen-temp']);
  const tiles = [...document.querySelectorAll('.central .card, .rightcol .card')].filter((t) => t.offsetParent !== null && t.offsetHeight > 120 && !UIT.has(t.id));
  if (!tiles.length) return santaPlan(20000);
  const tile = tiles[Math.floor(Math.random() * tiles.length)];
  const old = tile.querySelector(':scope > .xs-peek'); if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.className = 'xs-peek';
  wrap.setAttribute('aria-hidden', 'true');
  const left = 12 + Math.random() * 60;
  wrap.style.left = left.toFixed(0) + '%';
  wrap.appendChild(santaSvg());
  const prevOverflow = tile.style.overflow;
  tile.style.overflow = 'hidden';
  if (getComputedStyle(tile).position === 'static') tile.style.position = 'relative';
  tile.appendChild(wrap);
  const klaar = () => { wrap.remove(); tile.style.overflow = prevOverflow; santaPlan(90000 + Math.random() * 150000); };
  wrap.addEventListener('animationend', (e) => { if (e.animationName === 'xsPeek') klaar(); });
  setTimeout(() => { if (wrap.isConnected) klaar(); }, 9000);
}
function santaPlan(ms) { clearTimeout(santaPeekTimer); santaPeekTimer = setTimeout(santaPeek, ms); }
(function santaInit() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  santaPlan(20000 + Math.random() * 40000);
})();

// Drukte-indicator (0.2.146): zachte pulserende rand op een tegel als een gekoppelde sensor verandert
// (camera-gebeurtenis, deurbel, of een deur/achterklep van de auto). Eerste ontvangst telt niet mee.
const PULSE_MS = 12000;
const pulseUntil = {};
const pulseLast = new Map();
function pulseWatchList() {
  const list = [];
  for (const k of Object.keys(CAM_DET)) for (const [, ent] of CAM_DET[k]) list.push([ent, 'door']);
  if (E.bel) list.push([E.bel, 'door']);
  for (const id of states.keys()) if (/^binary_sensor\./.test(id) && /volvo/.test(id) && /deur|achterklep|kofferbak|portier/.test(id)) list.push([id, 'cars']);
  return list;
}
function pulseCheck() {
  const now = Date.now();
  for (const [ent, tile] of pulseWatchList()) {
    const s = st(ent);
    if (!s) continue;
    const cur = String(s.state);
    if (pulseLast.has(ent) && pulseLast.get(ent) !== cur) {
      pulseUntil[tile] = now + PULSE_MS;
      setTimeout(schedule, PULSE_MS + 60);
    }
    pulseLast.set(ent, cur);
  }
  for (const tile of ['door', 'cars']) {
    const node = document.getElementById(tile);
    if (node) node.classList.toggle('pulse', (pulseUntil[tile] || 0) > now);
  }
}


// Energiekosten (0.2.154): tabel onder de tegels, uit de server (HA-statistieken x tarieven).
let kostenState = null;
const EK_PERIODEN = [['vandaag', 'Vandaag'], ['gisteren', 'Gisteren'], ['week', 'Week'], ['maand', 'Maand'], ['jaar', 'Jaar']];
const EK_RANGE_KEY = { 24: 'vandaag', 48: 'gisteren', 168: 'week', 720: 'maand', 8760: 'jaar' };
function ekFmt(v) { if (v === null || v === undefined) return '–'; const x = Math.abs(v) < 0.005 ? 0 : v; return (x < 0 ? '− ' : '') + '€ ' + Math.abs(x).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ekDatum(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return d + '-' + m + '-' + y; }
function kostenCard() {
  const c = el('section', 'card en-kosten');
  c.appendChild(el('div', 'lbl', 'Kosten (€) · geraamd op de ingestelde tarieven'));
  const rijen = kostenState && kostenState.rijen ? kostenState.rijen : null;
  const tbl = el('div', 'ek-tbl');
  const kop = el('div', 'ek-row ek-kop');
  kop.appendChild(el('span', 'ek-lab', ''));
  for (const [, t] of EK_PERIODEN) kop.appendChild(el('span', 'ek-val', t));
  tbl.appendChild(kop);
  const rij = (lab, cls, get) => {
    const r = el('div', 'ek-row' + (cls ? ' ' + cls : ''));
    r.appendChild(el('span', 'ek-lab', lab));
    for (const [p] of EK_PERIODEN) r.appendChild(el('span', 'ek-val', ekFmt(get(p))));
    tbl.appendChild(r);
  };
  const g = (k) => (p) => (rijen && rijen[k] ? rijen[k][p] : null);
  rij('Elektriciteit (afname)', '', g('elec'));
  rij('Injectievergoeding (−)', 'ek-inj', (p) => (rijen && rijen.injectie ? (rijen.injectie[p] === null || rijen.injectie[p] === undefined ? null : -rijen.injectie[p]) : null));
  rij('Gas', '', g('gas'));
  rij('Water', '', g('water'));
  rij('Totaal netto', 'ek-totaal', g('netto'));
  c.appendChild(tbl);
  const voet = rijen && kostenState.vanaf ? 'Historiek beschikbaar vanaf ' + ekDatum(kostenState.vanaf) + '. Maand en jaar tonen enkel de beschikbare dagen.' : 'Historiek nog niet beschikbaar.';
  c.appendChild(el('div', 'ek-voet', voet));
  return c;
}

// Energiekosten op het Overzicht (0.2.161): vandaag tegenover gisteren; totaal, verschil in € en %, groen = lager, rood = hoger.
function renderKostenHome() {
  const box = document.getElementById('kosten-home');
  if (!box) return;
  box.replaceChildren();
  if (!box._bound) {
    box._bound = true;
    box.setAttribute('role', 'button'); box.tabIndex = 0; box.style.cursor = 'pointer';
    box.addEventListener('click', () => showPage('energy'));
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPage('energy'); } });
  }
  box.setAttribute('aria-label', 'Energiekosten vandaag tegenover gisteren. Klik om de energiepagina te openen.');
  box.appendChild(el('div', 'lbl', 'Energiekosten: vandaag tegenover gisteren'));
  const rijen = kostenState && kostenState.rijen ? kostenState.rijen : null;
  const tbl = el('div', 'kh-tbl');
  const kop = el('div', 'kh-row kh-kop');
  for (const t of ['', 'Vandaag', 'Gisteren', 'Verschil']) kop.appendChild(el('span', 'kh-h', t));
  tbl.appendChild(kop);
  const waarde = (key, p) => {
    if (!rijen) return null;
    if (key === 'elec') { const e = rijen.elec ? rijen.elec[p] : null; const i = rijen.injectie ? rijen.injectie[p] : null; return e === null || e === undefined || i === null || i === undefined ? null : e - i; }
    return rijen[key] ? rijen[key][p] : null;
  };
  const verschil = (v, g) => {
    if (v === null || g === null) return { tekst: '–', cls: '' };
    const d = v - g;
    const cls = Math.abs(d) < 0.005 ? 'kh-same' : d < 0 ? 'kh-good' : 'kh-bad';
    const pct = g !== 0 ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + fmtNum(Math.abs(d / g * 100), 1) + ' %)' : '';
    return { tekst: (d > 0 ? '+' : d < 0 ? '−' : '±') + ekFmt(Math.abs(d)).replace('€ ', '€ ') + pct, cls };
  };
  const rij = (lab, key, cls) => {
    const v = waarde(key, 'vandaag'), g = waarde(key, 'gisteren');
    const r = el('div', 'kh-row' + (cls ? ' ' + cls : ''));
    r.appendChild(el('span', 'kh-lab', lab));
    r.appendChild(el('span', 'kh-val', ekFmt(v)));
    r.appendChild(el('span', 'kh-val', ekFmt(g)));
    const vs = verschil(v, g);
    r.appendChild(el('span', 'kh-val kh-diff ' + vs.cls, vs.tekst));
    tbl.appendChild(r);
  };
  rij('Elektriciteit (netto)', 'elec');
  rij('Gas', 'gas');
  rij('Water', 'water');
  rij('Totaal netto', 'netto', 'kh-totaal');
  box.appendChild(tbl);
}
setInterval(() => { send({ type: 'kosten_req' }); }, 15 * 60e3);
