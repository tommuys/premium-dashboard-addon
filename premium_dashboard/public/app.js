// Frontend v0.2.0 (fase 3: hoofdscherm). Geen innerHTML: tekst via textContent, iconen via createElementNS.
// Geen tokens, geen stream-URL's. Alleen gegevens uit de allowlist van de backend.
'use strict';

const NL = {
  on: 'Aan', off: 'Uit', unavailable: 'Niet beschikbaar', unknown: 'Onbekend',
  playing: 'Speelt', paused: 'Gepauzeerd', idle: 'Inactief', standby: 'Stand-by',
  docked: 'Gedockt', mowing: 'Maait', returning: 'Keert terug', error: 'Storing',
  Available: 'Klaar', Charging: 'Laadt', Preparing: 'Bereidt voor', Finishing: 'Afronden', Faulted: 'Storing',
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
let roles = {};
let connected = null;   // null = verbinden, true = verbonden, false = verbroken
let dirty = false;
let ws = null;
let retry = 0;

// ---------- DOM-hulpen (veilig: geen innerHTML) ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function icon(name, cls) {
  const wrap = el('span', 'ico' + (cls ? ' ' + cls : ''));
  const data = typeof ICONS !== 'undefined' ? ICONS[name] : null;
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
  const now = new Date();
  // Weer nu (zijbalk)
  const w = st(E.weather);
  const wNow = document.getElementById('nowwx');
  wNow.replaceChildren();
  const wIcon = WEATHER_ICON[w && w.state] || 'cloud';
  wNow.appendChild(icon(wIcon));
  const wt = el('div');
  wt.appendChild(el('div', 'deg', w && num(w.attrs && w.attrs.temperature) !== null ? fmt0(num(w.attrs.temperature)) + '°' : '–°'));
  wt.appendChild(el('div', 'co', w ? nl(w.state) : 'Weer laden…'));
  wNow.appendChild(wt);
  // Begroeting
  document.getElementById('greet').textContent = greetingFor(now) + '!';
  document.getElementById('subline').textContent = sublineFor(now, w && w.state);
  renderWeather();
  renderClimate('clim-beneden', E.climBeneden, 'Beneden');
  renderClimate('clim-boven', E.climBoven, 'Boven');
  renderDoor();
  
  renderCars();
  renderEnergy();
  renderAgenda();
  renderQuick();
  renderMower();
  renderWaste();
  renderCountdowns();
  const status = document.getElementById('status');
  status.textContent = connected === false ? 'Verbinding met Home Assistant verbroken. Opnieuw verbinden…'
    : connected === null ? 'Verbinden…' : '';
}

function renderWeather() {
  const box = document.getElementById('weather');
  box.replaceChildren();
  const head = el('div', 'lbl');
  head.appendChild(icon('cloud-sun'));
  head.appendChild(document.createTextNode('Weer'));
  box.appendChild(head);
  const days = el('div', 'days');
  const labels = ['Vandaag', 'Morgen'];
  for (let i = 0; i < 2; i++) {
    const f = forecast[i];
    const d = el('div', 'day');
    d.appendChild(el('div', 'dn', labels[i]));
    const row = el('div', 'dayrow');
    row.appendChild(icon(f ? (WEATHER_ICON[f.condition] || 'cloud') : 'cloud'));
    row.appendChild(el('div', 't', f && f.temperature !== null ? fmt0(f.temperature) + '°' : '–°'));
    d.appendChild(row);
    d.appendChild(el('div', 'mm', f && f.templow !== null ? 'min ' + fmt0(f.templow) + '° · max ' + fmt0(f.temperature) + '°' : 'min – · max –'));
    const meta = el('div', 'meta');
    const p = el('span'); p.appendChild(icon('cloud-rain')); p.appendChild(document.createTextNode(f && f.precipitation_probability !== null ? fmt0(f.precipitation_probability) + ' %' : '– %'));
    const precip = f && f.precipitation_probability !== null ? fmt0(f.precipitation_probability) + ' %' : (f && f.precipitation !== null ? fmt1(f.precipitation) + ' mm' : '– %');
    p.lastChild.textContent = precip;
    const wd = el('span'); wd.appendChild(icon('wind')); wd.appendChild(document.createTextNode(f && f.wind_speed !== null ? fmt0(f.wind_speed) + ' km/u' : '– km/u'));
    meta.appendChild(p); meta.appendChild(wd);
    d.appendChild(meta);
    days.appendChild(d);
  }
  box.appendChild(days);
}

function renderClimate(boxId, entityId, title) {
  const box = document.getElementById(boxId);
  box.replaceChildren();
  const s = st(entityId);
  const head = el('div', 'lbl'); head.appendChild(icon('thermometer')); head.appendChild(document.createTextNode(title));
  box.appendChild(head);
  if (!s || unavailable(s)) {
    box.appendChild(el('div', 'empty', s ? 'Niet beschikbaar' : 'Gegevens laden…'));
    return;
  }
  const a = s.attrs || {};
  const cur = num(a.current_temperature), tgt = num(a.temperature);
  const mode = s.state;
  const action = a.hvac_action || '';
  const color = action === 'heating' ? '#ffb86b' : action === 'cooling' ? '#7fb6ff' : '#50607f';
  const frac = cur !== null ? Math.max(0, Math.min(1, (cur - 5) / 25)) : 0;
  const C = 2 * Math.PI * 74;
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
  const tline = 'doel ' + (tgt !== null ? fmt1(tgt) + '°' : '–');
  val.appendChild(el('div', 'tgt', tline));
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
  ctrl.appendChild(pill); ctrl.appendChild(ctrlRow);
  box.appendChild(ctrl);
}

// Aanbel-signaal: de tegel licht 10 seconden op als event.deurbel_deurbel net is veranderd.
let lastBelSeen = null;
let ringUntil = 0;
function renderDoor() {
  const box = document.getElementById('door');
  const belNow = st(E.bel);
  const belVal = belNow && !unavailable(belNow) ? belNow.state : null;
  if (belVal !== null && belVal !== lastBelSeen) {
    if (lastBelSeen !== null) {
      const t = new Date(belVal).getTime();
      if (!isNaN(t) && Date.now() - t < 30000) { ringUntil = Date.now() + 10000; setTimeout(schedule, 10100); if (roles.camera_deurbel) openOverlay('deurbel', 60); }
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
    im.onload = () => { im.hidden = false; ph.hidden = true; };
    im.onerror = () => { im.hidden = true; ph.hidden = false; ph.textContent = 'Beeld tijdelijk niet beschikbaar'; };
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
  const right = el('span');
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
  const cells = [];
  if (imp !== null) cells.push(['Netafname', kwFmt(imp, 2) + ' kW']);
  if (exp !== null) cells.push(['Teruglevering', kwFmt(exp, 2) + ' kW']);
  if (!cells.length) cells.push(['Status', 'Niet gekoppeld']);
  const bar = el('div', 'ebar');
  for (const [k, val] of cells) {
    const c = el('div', 'ecell');
    c.appendChild(el('div', 'ek', k));
    c.appendChild(el('div', 'ev2', val));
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
    on: 'Aan', off: 'Uit', available: 'Klaar', unavailable: 'Niet beschikbaar', unknown: 'Onbekend'
  };
  return map[k] || String(s);
}
function batClass(p) {
  if (p === null) return '';
  if (p >= 40) return 'ok';
  if (p >= 20) return 'warn';
  return 'crit';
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
  info.appendChild(row);
  const bat = el('div', 'bat ' + batClass(pct)); const fill = document.createElement('i');
  fill.style.width = (pct !== null ? Math.max(0, Math.min(100, pct)) : 0) + '%'; bat.appendChild(fill); info.appendChild(bat);
  let line = statusText || 'Geen gegevens';
  if (powerKw !== null && powerKw > 0) line += ' · ' + fmt1(powerKw) + ' kW';
  info.appendChild(el('div', 'row2', line));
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
  const bmwStatus = bCh && !unavailable(bCh) ? statusNl(bCh.state) : (bOk ? 'Status onbekend' : 'Niet gekoppeld');
  box.appendChild(vehicleBlock('BMW iX M70', 'vehicles/bmw_ix_m70.png', bmwPct, bmwKm, bmwStatus, null));
  const vPct = vOk ? num(vBat.state) : null;
  const vKm = vRange && !unavailable(vRange) ? num(vRange.state) : null;
  const vStatus = vCh && !unavailable(vCh) ? statusNl(vCh.state) : (vOk ? 'Status onbekend' : 'Niet gekoppeld');
  const vKw = vPow && !unavailable(vPow) && num(vPow.state) !== null ? num(vPow.state) / 1000 : null;
  box.appendChild(vehicleBlock('Volvo EX40', 'vehicles/volvo_ex40.png', vPct, vKm, vStatus, vKw));
  const lp = st(E.laadpaal);
  // Laadpaalstatus volgt de werkelijke laadstatus van de voertuigen.
  const vCharging = !!(vCh && !unavailable(vCh) && /charg/i.test(String(vCh.state)) && !/nocharg|notcharg/i.test(String(vCh.state)));
  box.appendChild(el('div', 'row2 dim', 'Laadpaal: ' + (vCharging ? 'laden (Volvo EX40)' : (lp && !unavailable(lp) ? statusNl(lp.state) : 'geen gegevens'))));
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
  if (!agenda.configured) {
    list.appendChild(el('div', 'empty', 'Nog geen agenda gekoppeld. Zodra een gezinsagenda beschikbaar is, verschijnen hier de afspraken.'));
  } else {
    let lastKey = null, count = 0, group = null;
    for (const e of agenda.events) {
      const d = e.allDay ? new Date(e.start + 'T00:00:00') : new Date(e.start);
      const endD = e.allDay ? new Date(e.end + 'T00:00:00') : new Date(e.end);
      if (isNaN(d.getTime()) || isNaN(endD.getTime()) || endD < now) continue;   // afgelopen afspraken weglaten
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
  markOrphanHeaders(list); // direct na opbouw: forceert de layout en verbergt losse dagtitels
  const b = el('div', 'abtn'); b.appendChild(document.createTextNode('Volledige agenda ')); b.appendChild(icon('arrow-right'));
  box.appendChild(b);
}

function renderQuick() {
  const box = document.getElementById('quick');
  box.replaceChildren();
  for (const l of LIGHTS) {
    const s = st(l.id);
    const na = !s || unavailable(s);
    const on = s && s.state === 'on';
    const pct = on && num(s.attrs && s.attrs.brightness) !== null ? Math.round(s.attrs.brightness / 2.55) + ' %' : null;
    box.appendChild(tile(on ? 'qb on' : (na ? 'qb na' : 'qb off'), on ? 'lightbulb' : 'lightbulb-off', l.label,
      na ? 'Niet beschikbaar' : (on ? 'Aan' + (pct ? ' · ' + pct : '') : 'Uit'),
      na ? null : () => send({ type: 'call_service', entity_id: l.id, service: 'light.toggle' })));
  }
  const sn = st(E.sonos), sp = st(E.spotify);
  const playing = (sn && sn.state === 'playing') || (sp && sp.state === 'playing');
  box.appendChild(tile(playing ? 'qb play' : 'qb off', 'speaker', 'Sonos', playing ? 'Speelt' : 'Stil', null));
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
function renderCountdowns() {
  const box = document.getElementById('countdowns');
  if (!box) return;
  box.replaceChildren();
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const items = [];
  for (const c of countdowns) {
    const [y, m, d] = String(c.date).split('-').map(Number);
    if (!y || !m || !d) continue;
    let target = new Date(y, m - 1, d);
    if (c.kind === 'verjaardag') {
      target = new Date(now.getFullYear(), m - 1, d);
      if (target < t0) target = new Date(now.getFullYear() + 1, m - 1, d);
    }
    if (c.kind !== 'verjaardag' && target < t0) continue;   // afgelopen gebeurtenis weglaten
    const days = Math.round((target - t0) / 86400000);
    items.push({ title: c.kind === 'verjaardag' ? String(c.title).split(' ')[0] : c.title, days, kind: c.kind, icon: iconFor(c) });
  }
  items.sort((a, b) => a.days - b.days);
  for (const it of items.slice(0, 4)) {
    const chip = el('div', 'cdchip' + (it.days === 0 ? ' today' : it.days <= 7 ? ' soon' : ''));
    const cdt = el('div', 'cdtitle'); cdt.appendChild(icon(it.icon)); cdt.appendChild(document.createTextNode(' ' + it.title)); chip.appendChild(cdt);
    const num = el('div', 'cdnum', it.days === 0 ? 'Vandaag' : String(it.days));
    if (it.days !== 0) num.appendChild(el('small', null, 'dagen'));
    chip.appendChild(num);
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
  document.getElementById('ov-frame').replaceChildren();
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
    f.appendChild(el('div', null, 'Koppel de camera in de add-on-opties (Configuratie) om het beeld te tonen.'));
  } else if (!startWebrtc(name, f)) {
    startSnapshot(name, f);
  }
  document.getElementById('overlay').hidden = false;
  if (seconds && key) liveStop = setTimeout(closeOverlay, seconds * 1000);
}
document.getElementById('ov-close').addEventListener('click', closeOverlay);

// ---------- Batching ----------
function schedule() { if (dirty) return; dirty = true; requestAnimationFrame(render); }

// ---------- Klok, datum, navigatie ----------
const NAV = [
  ['layout-grid', 'Overzicht', true], ['lightbulb', 'Verlichting'], ['thermometer', 'Klimaat'], ['zap', 'Energie'],
  ['car', 'Voertuigen en laden'], ['music', 'Muziek'], ['tree-pine', 'Tuin'], ['cctv', "Camera's"],
  ['calendar-days', 'Gezinsagenda'], ['settings', 'Instellingen']
];
function buildNav() {
  const nav = document.getElementById('nav');
  for (const [ic, label, on] of NAV) {
    const item = el('div', on ? 'on' : null);
    item.dataset.label = label;
    item.appendChild(icon(ic));
    item.appendChild(document.createTextNode(label));
    item.addEventListener('click', () => {
      if (label === "Camera's") showPage('cams');
      else if (label === 'Overzicht') showPage('home');
    });
    nav.appendChild(item);
  }
}
// Pagina's: 'home' = overzicht, 'cams' = camera-raster. Andere menu-items zijn nog niet gebouwd.
const CAM_NAMES = { deurbel: 'Videodeurbel', voorgevel: 'Voorgevel', achtergevel: 'Achtergevel', zijgevel: 'Zijgevel' };
function showPage(page) {
  const main = document.querySelector('.main');
  main.classList.toggle('cams-on', page === 'cams');
  const active = page === 'cams' ? "Camera's" : 'Overzicht';
  for (const item of document.getElementById('nav').children) item.classList.toggle('on', item.dataset.label === active);
  for (const k of [...camImgs.keys()]) if (k.startsWith('grid-') && page !== 'cams') camImgs.delete(k);
  if (page === 'cams') renderCams();
}
function renderCams() {
  const box = document.getElementById('cams');
  box.replaceChildren();
  for (const k of Object.keys(CAM_NAMES)) {
    const configured = !!roles['camera_' + k];
    const tile = el('section', 'card camtile');
    const head = el('div', 'lbl'); head.appendChild(icon('cctv')); head.appendChild(document.createTextNode(CAM_NAMES[k]));
    tile.appendChild(head);
    const frame = el('div', 'frame');
    const ph = el('div', 'ph', configured ? 'Beeld laden…' : 'Niet gekoppeld: vul de camera in de add-on-opties in.');
    frame.appendChild(ph);
    if (configured) {
      const im = document.createElement('img'); im.className = 'cam'; im.alt = CAM_NAMES[k];
      im.onload = () => { im.dataset.busy = ''; im.hidden = false; ph.hidden = true; };
      im.onerror = () => { im.dataset.busy = ''; im.hidden = true; ph.hidden = false; ph.textContent = 'Beeld tijdelijk niet beschikbaar'; };
      im.dataset.busy = '1';
      im.src = camUrl(k);
      frame.appendChild(im);
      camImgs.set('grid-' + k, im);
      tile.addEventListener('click', () => openOverlay(k));
    }
    tile.appendChild(frame);
    box.appendChild(tile);
  }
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
  ws.onopen = () => { retry = 0; };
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
      roles = m.roles || roles;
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
    } else if (m.type === 'agenda') {
      agenda = { configured: !!m.configured, events: Array.isArray(m.events) ? m.events : [] };
      schedule();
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
