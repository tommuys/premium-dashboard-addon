// Premium Dashboard v0.1.1: backend van de add-on.
// - Verbindt met de Home Assistant WebSocket API via de Supervisor (token blijft hier).
// - Stuurt alleen allowlist-entiteiten en -attributen naar de browser.
// - Bedieningsopdrachten: alleen expliciet toegestane entiteit + actie + waarden.
// - Alleen bereikbaar via Ingress (de Supervisor-gateway met X-Ingress-Path).
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const waste = require('./waste.js');

const PORT = 8099;
const TOKEN = process.env.SUPERVISOR_TOKEN;
// Standaard de Supervisor-route. HA_WS_URL en INGRESS_GATEWAY zijn alleen voor lokale tests.
const HA_WS = process.env.HA_WS_URL || 'ws://supervisor/core/websocket';
const INGRESS_GATEWAY = process.env.INGRESS_GATEWAY || '172.30.32.2';
const CMD_TIMEOUT_MS = 30000;
const FLUSH_MS = 250;              // batch-interval voor statusupdates (beperkt re-render)
const RATE_PER_SEC = 5;            // max bedieningsopdrachten per browser per seconde

// Diagnose: alleen aanwezigheid en NAMEN van omgevingsvariabelen loggen, nooit waarden.
console.log('Diagnose: SUPERVISOR_TOKEN aanwezig: ' + (TOKEN ? 'ja' : 'nee'));
console.log('Diagnose: omgevingsvariabelen (namen): ' + Object.keys(process.env).sort().join(', '));
if (!TOKEN) {
  console.error('SUPERVISOR_TOKEN ontbreekt. Draai dit alleen als add-on.');
  process.exit(1);
}

// ---------- Allowlist (expliciet, versioned) ----------
const ALLOW = JSON.parse(fs.readFileSync(path.join(__dirname, 'allowlist.json'), 'utf8'));
// ALLOW.entities: { entity_id: { actions: ["domein.dienst", ...], attributes: [...] } }
// Persoonlijke entiteiten (BMW) komen uit de add-on-opties in Home Assistant, niet uit Git.
const ROLE_KEYS = ['bmw_battery', 'bmw_range', 'bmw_charge_status', 'bmw_plug', 'bmw_charge_limit'];
const ENTITY_RE = /^(sensor|binary_sensor)\.[a-z0-9_]{1,160}$/;
const ROLES = {};
try {
  const opts = JSON.parse(fs.readFileSync('/data/options.json', 'utf8'));
  for (const k of ROLE_KEYS) {
    const v = opts[k];
    if (typeof v === 'string' && ENTITY_RE.test(v)) { ROLES[k] = v; ALLOW.entities[v] = { actions: [], attributes: [] }; }
  }
} catch { /* geen opties (lokaal of test): geen extra entiteiten */ }
// Camera's (UniFi Protect): alleen als snapshot via de server; nooit op de allowlist of in de browser-snapshot als entiteit.
const CAMERA_KEYS = { deurbel: 'camera_deurbel', voorgevel: 'camera_voorgevel', achtergevel: 'camera_achtergevel', zijgevel: 'camera_zijgevel' };
const CAMERA_RE = /^camera\.[a-z0-9_]{1,160}$/;
const CAMERAS = {};
try {
  const opts = JSON.parse(fs.readFileSync('/data/options.json', 'utf8'));
  for (const [name, key] of Object.entries(CAMERA_KEYS)) {
    const v = opts[key];
    if (typeof v === 'string' && CAMERA_RE.test(v)) { CAMERAS[name] = v; ROLES[key] = v; }
  }
} catch { /* geen opties */ }
const ENTITY_IDS = new Set(Object.keys(ALLOW.entities));
const DOMAINS = new Set([...ENTITY_IDS].map((e) => e.split('.')[0]));

// Per dienst: toegestane datavelden en hun grenzen. Geen andere velden worden doorgegeven.
const SERVICE_SCHEMA = {
  'light.turn_on':          { brightness_pct: { min: 1, max: 100 } },
  'light.turn_off':         {},
  'light.toggle':           {},
  'climate.set_temperature':{ temperature: { min: 5, max: 30 } },
  'climate.set_hvac_mode':  { hvac_mode: { enum: ['off', 'heat', 'cool', 'auto', 'heat_cool', 'dry', 'fan_only'] } },
  'media_player.media_play_pause': {},
  'media_player.volume_set':{ volume_level: { min: 0, max: 1 } },
  'lawn_mower.start_mowing':{},
  'lawn_mower.dock':        {},
  'scene.turn_on':          {},
};

// Attributen die nooit naar de browser gaan, ook niet genest.
const SENSITIVE_KEY = /token|secret|password|passwd|pincode|api_?key|credential|latitude|longitude|gps|mac|ip_address|ipv4|ipv6|serial|email|phone|address|ssid|bssid|entity_picture|stream|url/i;

// ---------- Verbinding met Home Assistant ----------
let ha = null;
let haReady = false;
let msgId = 0;
const pending = new Map();   // id -> { resolve, timer }
const states = new Map();    // entity_id -> ruwe state (alleen allowlist)
const changed = new Map();   // entity_id -> state wachtend op doorsturen
const browsers = new Set();
const streamRoutes = new Map();  // HA-command-id -> { client, rid } voor WebRTC-camerastreams

function sendHa(obj) {
  if (ha && ha.readyState === WebSocket.OPEN) { ha.send(JSON.stringify(obj)); return true; }
  return false;
}

function request(obj) {
  const id = ++msgId;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ success: false, error: { message: 'Time-out: Home Assistant reageerde niet binnen 30 seconden.' } });
    }, CMD_TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    if (!sendHa({ ...obj, id })) {
      clearTimeout(timer);
      pending.delete(id);
      resolve({ success: false, error: { message: 'Geen verbinding met Home Assistant.' } });
    }
  });
}

// ---------- Weer-forecast (alleen-lezen, enkel weather.thuis; niet bedienbaar vanuit de browser) ----------
const FORECAST_ENTITY = 'weather.thuis';
let forecastCache = [];
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// ---------- Aftellingen (verjaardagen en gebeurtenissen; alleen in de add-on-opties, niet in Git) ----------
// Formaat per item, gescheiden door ';': Titel|dd/mm/jjjj|verjaardag  of  Titel|dd/mm/jjjj|event
const COUNTDOWNS = (() => {
  try {
    const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).aftellingen;
    if (typeof raw !== 'string') return [];
    const out = [];
    for (const part of raw.split(';')) {
      const m = /^\s*([^|]{1,60})\|\s*(\d{2})\/(\d{2})\/(\d{4})\s*\|\s*(verjaardag|event)\s*$/.exec(part);
      if (m && out.length < 12) out.push({ title: m[1].trim(), date: `${m[4]}-${m[3]}-${m[2]}`, kind: m[5] });
    }
    return out;
  } catch { return []; }
})();

// ---------- Afvalkalender (ICS-link uit de add-on-opties; alleen https) ----------
const WASTE_URL = (() => {
  try {
    const v = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).afval_ics_url;
    return typeof v === 'string' && /^https:\/\/[^\s]{8,800}$/.test(v) ? v : '';
  } catch { return ''; }
})();
let wasteCache = [];
function wasteState() { return { configured: !!WASTE_URL, events: wasteCache }; }
let wasteRetryTimer = null;
async function fetchWaste() {
  if (!WASTE_URL) return;
  let ok = false;
  try {
    const r = await fetch(WASTE_URL, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'PremiumDashboard' } });
    if (!r.ok) {
      console.error('Afvalkalender: ophalen mislukt (HTTP ' + r.status + ').');
    } else {
      const text = (await r.text()).slice(0, 600000);
      // Lokale datum van de server (geen tijdzone-naam: die kan in de add-on-runtime ontbreken en een RangeError geven).
      const nowD = new Date();
      const today = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
      wasteCache = waste.upcoming(waste.parseEvents(text), today);
      ok = true;
      if (wasteCache.length === 0) console.error('Afvalkalender: geen ophaaldagen gevonden in de komende 60 dagen (controleer de link).');
      else console.log('Afvalkalender: ' + wasteCache.length + ' ophaaldagen geladen.');
    }
  } catch (e) {
    console.error('Afvalkalender: ophalen mislukt (' + (e && e.name ? e.name : 'fout') + '). Nieuwe poging over 10 minuten.');
  }
  // Bij een fout sneller opnieuw proberen dan elke 6 uur.
  if (!ok) { clearTimeout(wasteRetryTimer); wasteRetryTimer = setTimeout(fetchWaste, 10 * 60 * 1000); }
  broadcast({ type: 'waste', ...wasteState() });
}

// ---------- Gezinsagenda (CalDAV/iCloud via Home Assistant, alleen-lezen) ----------
const AGENDA_CALS = [];
try {
  const opts = JSON.parse(fs.readFileSync('/data/options.json', 'utf8'));
  const raw = typeof opts.agenda_calendars === 'string' ? opts.agenda_calendars : '';
  for (const part of raw.split(',')) {
    const v = part.trim();
    if (/^calendar\.[a-z0-9_]{1,160}$/.test(v) && AGENDA_CALS.length < 4) AGENDA_CALS.push(v);
  }
} catch { /* geen opties */ }
let agendaEvents = [];
function agendaState() { return { configured: AGENDA_CALS.length > 0, events: agendaEvents }; }
async function fetchAgenda() {
  if (!haReady || AGENDA_CALS.length === 0) return;
  const start = new Date();
  const end = new Date(start.getTime() + 8 * 24 * 3600 * 1000);
  const out = [];
  for (const ent of AGENDA_CALS) {
    const res = await request({ type: 'call_service', domain: 'calendar', service: 'get_events',
      service_data: { start_date_time: start.toISOString(), end_date_time: end.toISOString() },
      target: { entity_id: ent }, return_response: true });
    if (!res.success) continue;
    const list = (res.result && res.result.response && res.result.response[ent] && res.result.response[ent].events) || [];
    for (const e of list.slice(0, 60)) {
      if (typeof e.start !== 'string' || typeof e.end !== 'string') continue;
      out.push({ start: e.start.slice(0, 30), end: e.end.slice(0, 30), allDay: e.start.length === 10, title: String(e.summary || '').slice(0, 120) });
    }
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  agendaEvents = out.slice(0, 40);
  broadcast({ type: 'agenda', ...agendaState() });
}

async function fetchForecast() {
  if (!haReady) return;
  const res = await request({ type: 'call_service', domain: 'weather', service: 'get_forecasts',
    service_data: { type: 'daily' }, target: { entity_id: FORECAST_ENTITY }, return_response: true });
  if (!res.success) return;
  const resp = res.result && res.result.response;
  const entry = resp && resp[FORECAST_ENTITY];
  const list = entry && Array.isArray(entry.forecast) ? entry.forecast.slice(0, 2) : [];
  forecastCache = list.map((f) => ({
    datetime: typeof f.datetime === 'string' ? f.datetime.slice(0, 10) : '',
    condition: typeof f.condition === 'string' && f.condition.length <= 30 ? f.condition : '',
    temperature: num(f.temperature),
    templow: num(f.templow),
    precipitation_probability: num(f.precipitation_probability),
    precipitation: num(f.precipitation),
    wind_speed: num(f.wind_speed),
  }));
  broadcast({ type: 'forecast', days: forecastCache });
}

function setConnected(v) {
  haReady = v;
  broadcast({ type: 'connection', connected: v });
}

// ---------- WebRTC-camerastream (relay: browser <-> server <-> Home Assistant) ----------
function routeStream(msg) {
  const r = streamRoutes.get(msg.id);
  if (!r) return;
  const out = (o) => { if (r.client.readyState === WebSocket.OPEN) r.client.send(JSON.stringify({ type: 'webrtc_event', rid: r.rid, ...o })); };
  if (msg.type === 'result') {
    if (msg.success) return; // bevestiging van de abonnering; daarna volgen de events
    streamRoutes.delete(msg.id);
    out({ error: (msg.error && msg.error.message) || 'stream mislukt' });
    return;
  }
  out({ event: msg.event });
}
function handleStream(client, msg) {
  if (typeof msg.rid !== 'string' || msg.rid.length > 40) return;
  if (!client.streams) client.streams = new Map();
  if (msg.type === 'webrtc_stop') {
    const hid = client.streams.get(msg.rid);
    if (hid) { sendHa({ id: ++msgId, type: 'unsubscribe_events', subscription: hid }); streamRoutes.delete(hid); client.streams.delete(msg.rid); }
    return;
  }
  const ent = Object.prototype.hasOwnProperty.call(CAMERAS, msg.cam) ? CAMERAS[msg.cam] : null;
  if (!ent) return;
  if (msg.type === 'webrtc_offer') {
    if (typeof msg.offer !== 'string' || msg.offer.length > 20000) return;
    if (client.streams.size >= 2) return; // max. 2 gelijktijdige streams per scherm
    const hid = ++msgId;
    streamRoutes.set(hid, { client, rid: msg.rid });
    client.streams.set(msg.rid, hid);
    if (!sendHa({ id: hid, type: 'camera/webrtc/offer', entity_id: ent, offer: msg.offer })) {
      streamRoutes.delete(hid); client.streams.delete(msg.rid);
      client.send(JSON.stringify({ type: 'webrtc_event', rid: msg.rid, error: 'Geen verbinding met Home Assistant.' }));
    }
    return;
  }
  if (msg.type === 'webrtc_candidate') {
    const c = msg.candidate;
    if (!c || typeof c.candidate !== 'string' || c.candidate.length > 500 || typeof msg.session_id !== 'string' || msg.session_id.length > 200) return;
    sendHa({ id: ++msgId, type: 'camera/webrtc/candidate', entity_id: ent, session_id: msg.session_id,
      candidate: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex } });
  }
}

function connectHa(attempt = 0) {
  ha = new WebSocket(HA_WS);
  ha.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if ((msg.type === 'event' || msg.type === 'result') && streamRoutes.has(msg.id)) { routeStream(msg); return; }
    if (msg.type === 'auth_required') {
      sendHa({ type: 'auth', access_token: TOKEN });
    } else if (msg.type === 'auth_ok') {
      // Verouderde statussen wissen bij elke nieuwe verbinding.
      states.clear();
      changed.clear();
      sendHa({ id: ++msgId, type: 'get_states' });
      sendHa({ id: ++msgId, type: 'subscribe_events', event_type: 'state_changed' });
      setConnected(true);
      fetchForecast();
      fetchAgenda();
      fetchWaste();
      console.log('Verbonden met Home Assistant.');
    } else if (msg.type === 'auth_invalid') {
      console.error('Authenticatie mislukt (token ongeldig).');
    } else if (msg.type === 'result' && msg.id) {
      const p = pending.get(msg.id);
      if (p) { clearTimeout(p.timer); pending.delete(msg.id); p.resolve(msg); }
      if (msg.success && Array.isArray(msg.result) && msg.result.length && msg.result[0].entity_id) {
        states.clear();
        for (const s of msg.result) if (ENTITY_IDS.has(s.entity_id)) states.set(s.entity_id, s);
        broadcastSnapshot();
      }
    } else if (msg.type === 'event' && msg.event && msg.event.event_type === 'state_changed') {
      const s = msg.event.data && msg.event.data.new_state;
      if (s && ENTITY_IDS.has(s.entity_id)) { states.set(s.entity_id, s); changed.set(s.entity_id, s); }
    }
  });
  ha.on('close', () => {
    setConnected(false);
    const wait = Math.min(30000, 1000 * 2 ** attempt);
    setTimeout(() => connectHa(attempt + 1), wait); // automatisch herstel
  });
  ha.on('error', () => {});
}

// ---------- Opschonen en filteren ----------
function pickAttrs(attrs, allowed) {
  const out = {};
  if (!attrs) return out;
  for (const k of allowed) {
    if (!(k in attrs)) continue;
    const v = attrs[k];
    if (SENSITIVE_KEY.test(k)) continue;
    if (Array.isArray(v) && v.length <= 12 && v.every((x) => typeof x === 'string' && x.length <= 30 && !/[:\/]/.test(x))) { out[k] = v; continue; }
    if (v !== null && typeof v === 'object') continue;        // geen geneste objecten
    if (typeof v === 'string' && /token=|bearer |https?:\/\//i.test(v)) continue;
    out[k] = v;
  }
  return out;
}
function clean(s) {
  const meta = ALLOW.entities[s.entity_id] || {};
  return {
    entity_id: s.entity_id,
    state: String(s.state),
    attrs: pickAttrs(s.attributes, meta.attributes || []),
  };
}
function broadcastSnapshot() {
  broadcast({ type: 'snapshot', connected: haReady, states: [...states.values()].map(clean), forecast: forecastCache, agenda: agendaState(), waste: wasteState(), countdowns: COUNTDOWNS, roles: ROLES });
}

// ---------- Bediening ----------
function validateCommand(msg) {
  const { entity_id, service, data } = msg || {};
  if (typeof entity_id !== 'string' || !ENTITY_IDS.has(entity_id)) return 'Entiteit niet toegestaan.';
  if (typeof service !== 'string') return 'Ongeldige dienst.';
  const meta = ALLOW.entities[entity_id];
  if (!(meta.actions || []).includes(service)) return 'Actie niet toegestaan voor deze entiteit.';
  const schema = SERVICE_SCHEMA[service];
  if (!schema) return 'Onbekende dienst.';
  const payload = { entity_id };
  const input = data && typeof data === 'object' ? data : {};
  for (const k of Object.keys(input)) {
    if (!(k in schema)) return `Veld "${k}" niet toegestaan.`;
    const rule = schema[k];
    const v = input[k];
    if (rule.enum && !rule.enum.includes(v)) return `Waarde voor "${k}" niet toegestaan.`;
    if (rule.min !== undefined && (typeof v !== 'number' || v < rule.min || v > rule.max)) return `Waarde voor "${k}" buiten bereik.`;
    payload[k] = v;
  }
  return null;
}

async function callService(msg) {
  const err = validateCommand(msg);
  if (err) return { ok: false, message: err };
  const [domain, service] = msg.service.split('.');
  const payload = validateCommandPayload(msg);
  const res = await request({ type: 'call_service', domain, service, service_data: payload.data, target: { entity_id: payload.entity_id } });
  if (!res.success) return { ok: false, message: (res.error && res.error.message) || 'Onbekende fout van Home Assistant.' };
  return { ok: true };
}
function validateCommandPayload(msg) {
  const data = {};
  for (const k of Object.keys(msg.data || {})) data[k] = msg.data[k];
  return { entity_id: msg.entity_id, data };
}

// ---------- Browser-kant ----------
const publicDir = path.resolve(__dirname, 'public');
// Snapshot van een camera via de Home Assistant-API (token blijft op de server). Cache: 1 s.
const camCache = new Map();
function sendImg(res, img) {
  res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(img.buf);
}
async function serveCamera(name, res) {
  const ent = Object.prototype.hasOwnProperty.call(CAMERAS, name) ? CAMERAS[name] : null;
  if (!ent) { res.writeHead(404); return res.end(); }
  const c = camCache.get(name);
  if (c && Date.now() - c.at < 1000) return sendImg(res, c);
  try {
    const r = await fetch('http://supervisor/core/api/camera_proxy/' + ent, { headers: { Authorization: 'Bearer ' + TOKEN }, signal: AbortSignal.timeout(8000) });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) { if (c) return sendImg(res, c); res.writeHead(503); return res.end(); }
    const img = { at: Date.now(), buf: Buffer.from(await r.arrayBuffer()), type };
    camCache.set(name, img);
    return sendImg(res, img);
  } catch {
    if (c) return sendImg(res, c); // tijdelijke fout: laatst bekende beeld tonen
    res.writeHead(503); return res.end();
  }
}

const ALLOWED_EXT = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' , '.png': 'image/png' };

function isIngress(req) {
  const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
  return ip === INGRESS_GATEWAY && typeof req.headers['x-ingress-path'] === 'string';
}

const server = http.createServer((req, res) => {
  if (!isIngress(req)) { res.writeHead(403); return res.end('Alleen via Home Assistant (Ingress).'); }
  const camMatch = /^\/camera\/([a-z]+)\.jpg$/.exec((req.url || '').split('?')[0]);
  if (camMatch) { serveCamera(camMatch[1], res); return; }
  let urlPath;
  try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (urlPath.includes('\0')) { res.writeHead(400); return res.end(); }
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';
  const full = path.resolve(publicDir, '.' + urlPath);
  if (!full.startsWith(publicDir + path.sep)) { res.writeHead(403); return res.end(); }
  const type = ALLOWED_EXT[path.extname(full)];
  if (!type) { res.writeHead(404); return res.end(); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:",
      'Referrer-Policy': 'no-referrer',
    });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  if (!isIngress(req) || (req.url || '').split('?')[0] !== '/ws') {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

function broadcast(obj) {
  const json = JSON.stringify(obj);
  for (const b of browsers) if (b.readyState === WebSocket.OPEN) b.send(json);
}

setInterval(() => { fetchForecast(); }, 30 * 60 * 1000); // forecast elke 30 minuten vernieuwen
setInterval(() => { fetchAgenda(); }, 5 * 60 * 1000);     // agenda elke 5 minuten vernieuwen
setInterval(() => { fetchWaste(); }, 6 * 60 * 60 * 1000); // afvalkalender elke 6 uur vernieuwen

// Samenvoegen van statusupdates: hoogstens één bericht per FLUSH_MS.
setInterval(() => {
  if (changed.size === 0) return;
  const list = [...changed.values()].map(clean);
  changed.clear();
  broadcast({ type: 'states', states: list });
}, FLUSH_MS);

wss.on('connection', (client) => {
  browsers.add(client);
  let tokens = RATE_PER_SEC;
  const refill = setInterval(() => { tokens = RATE_PER_SEC; }, 1000);
  client.send(JSON.stringify({ type: 'snapshot', connected: haReady, states: [...states.values()].map(clean), forecast: forecastCache, agenda: agendaState(), waste: wasteState(), countdowns: COUNTDOWNS, roles: ROLES }));
  client.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (typeof msg.type === 'string' && msg.type.startsWith('webrtc_')) { handleStream(client, msg); return; }
    if (msg.type !== 'call_service') return;
    if (tokens <= 0) { client.send(JSON.stringify({ type: 'error', message: 'Te veel opdrachten, probeer het zo opnieuw.' })); return; }
    tokens--;
    const res = await callService(msg);
    if (!res.ok) client.send(JSON.stringify({ type: 'error', message: res.message }));
  });
  client.on('close', () => {
    browsers.delete(client); clearInterval(refill);
    for (const hid of (client.streams ? client.streams.values() : [])) { sendHa({ id: ++msgId, type: 'unsubscribe_events', subscription: hid }); streamRoutes.delete(hid); }
  });
  client.on('error', () => {});
});

server.listen(PORT, () => console.log(`Dashboard luistert op poort ${PORT}`));
connectHa();
