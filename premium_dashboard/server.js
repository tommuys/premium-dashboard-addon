// Premium Dashboard v0.1.1: backend van de add-on.
// - Verbindt met de Home Assistant WebSocket API via de Supervisor (token blijft hier).
// - Stuurt alleen allowlist-entiteiten en -attributen naar de browser.
// - Bedieningsopdrachten: alleen expliciet toegestane entiteit + actie + waarden.
// - Alleen bereikbaar via Ingress (de Supervisor-gateway met X-Ingress-Path).
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const APP_VERSION = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version || '?'; } catch { return '?'; } })();
const WebSocket = require('ws');
const waste = require('./waste.js');

// Een onverwachte fout in één verzoek mag de add-on niet laten herstarten; de fout wordt wel gelogd.
process.on('unhandledRejection', (e) => console.error('Onverwerkte fout (add-on blijft draaien): ' + (e && e.stack ? e.stack : e)));
const PORT = 8099;
const TOKEN = process.env.SUPERVISOR_TOKEN;
// Standaard de Supervisor-route. HA_WS_URL en INGRESS_GATEWAY zijn alleen voor lokale tests.
const HA_WS = process.env.HA_WS_URL || 'ws://supervisor/core/websocket';
const INGRESS_GATEWAY = process.env.INGRESS_GATEWAY || '172.30.32.2';
const CMD_TIMEOUT_MS = 30000;
const FLUSH_MS = 250;              // batch-interval voor statusupdates (beperkt re-render)
const RATE_PER_SEC = 5;            // max bedieningsopdrachten per browser per seconde

if (!TOKEN) {
  console.error('SUPERVISOR_TOKEN ontbreekt. Draai dit alleen als add-on.');
  process.exit(1);
}

// ---------- Allowlist (expliciet, versioned) ----------
const ALLOW = JSON.parse(fs.readFileSync(path.join(__dirname, 'allowlist.json'), 'utf8'));
// ALLOW.entities: { entity_id: { actions: ["domein.dienst", ...], attributes: [...] } }
// Persoonlijke entiteiten (BMW) komen uit de add-on-opties in Home Assistant, niet uit Git.
const ROLE_KEYS = ['bmw_battery', 'bmw_range', 'bmw_charge_status', 'bmw_plug', 'bmw_charge_limit', 'bmw_km'];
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
// Voertuigkoppelingen (optioneel, in de add-on-opties): "volvo.deuren=binary_sensor.x;volvo.klimaat=button.y;volvo.laden=switch.z;volvo.slot=lock.w".
// Alleen lezen voor sensoren; lock: alleen vergrendelen (nooit ontgrendelen); button: indrukken; switch: aan/uit.
const VEH_EXTRA = {};
// Automatische cameramelding bij aanbellen (standaard aan; zet camera_melding_bij_aanbellen op "nee" om uit te schakelen).
const CAMERA_MELDING = (() => { try { return JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).camera_melding_bij_aanbellen !== 'nee'; } catch { return true; } })();
try {
  const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).voertuig_entiteiten;
  if (typeof raw === 'string') {
    for (const part of raw.split(';')) {
      const m = /^\s*((?:volvo|bmw)\.[a-z_]{2,30})\s*=\s*((?:sensor|binary_sensor|lock|button|switch)\.[a-z0-9_]{1,160})\s*$/.exec(part);
      if (!m) continue;
      const ent = m[2], dom = ent.split('.')[0];
      VEH_EXTRA[m[1]] = ent;
      const meta = dom === 'lock' ? { actions: ['lock.lock'], attributes: ['friendly_name'] }
        : dom === 'button' ? { actions: ['button.press'], attributes: ['friendly_name'] }
        : dom === 'switch' ? { actions: ['switch.turn_on', 'switch.turn_off'], attributes: ['friendly_name'] }
        : { actions: [], attributes: ['unit_of_measurement', 'friendly_name', 'device_class'] };
      ALLOW.entities[ent] = meta;
    }
  }
} catch { /* geen opties */ }
const MEDIA_ATTRS = ['volume_level', 'is_volume_muted', 'media_title', 'media_artist', 'media_content_type', 'media_album_name', 'media_duration', 'media_position', 'source', 'source_list', 'group_members', 'shuffle', 'repeat', 'friendly_name'];
// Mediaspelers (Sonos-kamers) uit de add-on-opties: "media_player.x=Badkamer;media_player.y=Gang". Bediening: afspelen, volume, groeperen.
const SPEAKERS = [];
try {
  const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).muziek_speakers;
  if (typeof raw === 'string') {
    for (const part of raw.split(';')) {
      const m = /^\s*(media_player\.[a-z0-9_]{1,160})\s*=\s*([^|;]{1,40})\s*$/.exec(part);
      if (m) { SPEAKERS.push({ id: m[1], room: m[2].trim() }); ALLOW.entities[m[1]] = { actions: ['media_player.select_source', 'media_player.play_media', 'media_player.media_play', 'media_player.media_pause', 'media_player.media_next_track', 'media_player.media_previous_track', 'media_player.volume_set', 'media_player.join', 'media_player.unjoin', 'media_player.shuffle_set', 'media_player.repeat_set'], attributes: MEDIA_ATTRS }; }
    }
  }
} catch { /* geen opties */ }
// Tuinkoppelingen (optioneel, add-on-opties): "tuin.volgende=sensor.x;tuin.fout=binary_sensor.y;tuin.onderhoud=sensor.z". Alleen lezen.
const GARDEN_EXTRA = {};
try {
  const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).tuin_entiteiten;
  if (typeof raw === 'string') {
    for (const part of raw.split(';')) {
      const m = /^\s*(tuin\.[a-z_]{2,30})\s*=\s*((?:sensor|binary_sensor)\.[a-z0-9_]{1,160})\s*$/.exec(part);
      if (!m) continue;
      GARDEN_EXTRA[m[1]] = m[2];
      ALLOW.entities[m[2]] = { actions: [], attributes: ['unit_of_measurement', 'friendly_name', 'device_class'] };
    }
  }
} catch { /* geen opties */ }
const ENTITY_IDS = new Set(Object.keys(ALLOW.entities));
const DOMAINS = new Set([...ENTITY_IDS].map((e) => e.split('.')[0]));

// Per dienst: toegestane datavelden en hun grenzen. Geen andere velden worden doorgegeven.
const SERVICE_SCHEMA = {
  'light.turn_on':          { brightness_pct: { min: 1, max: 100 }, color_temp_kelvin: { min: 1000, max: 10000 }, rgb_color: { rgb: true }, transition: { min: 0, max: 10 } },
  'light.turn_off':         {},
  'light.toggle':           {},
  'climate.set_temperature':{ temperature: { min: 5, max: 30 } },
  'number.set_value': { value: { min: -100000, max: 100000 } },
  'climate.set_hvac_mode':  { hvac_mode: { enum: ['off', 'heat', 'cool', 'auto', 'heat_cool', 'dry', 'fan_only'] } },
  'climate.set_fan_mode':   { fan_mode: { fromAttr: 'fan_modes' } },
  'climate.set_swing_mode': { swing_mode: { fromAttr: 'swing_modes' } },
  'switch.turn_on':         {},
  'switch.turn_off':        {},
  'lock.lock':              {},
  'calendar.create_event':  { summary: { text: 120 }, location: { text: 200 }, description: { text: 1000 }, start_date_time: { iso: true }, end_date_time: { iso: true }, start_date: { date: true }, end_date: { date: true } },
  'media_player.media_play':        {},
  'media_player.media_pause':       {},
  'media_player.media_next_track':  {},
  'media_player.media_previous_track': {},
  'media_player.join':              { group_members: { list: 'media_player' } },
  'media_player.unjoin':            {},
  'button.press':           {},
  'media_player.media_play_pause': {},
  'media_player.volume_set':{ volume_level: { min: 0, max: 1 } },
  'media_player.shuffle_set': { shuffle: { bool: true } },
  'media_player.repeat_set': { repeat: { enum: ['off', 'all', 'one'] } },
  'media_player.select_source': { source: { fromAttr: 'source_list' } },
  'media_player.play_media': { media_content_id: { text: 300 }, media_content_type: { text: 60 } },
  'lawn_mower.start_mowing':{},
  'lawn_mower.dock':        {},
  'lawn_mower.pause':       {},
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

function request(obj, tmo) {
  const id = ++msgId;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ success: false, error: { message: 'Time-out: Home Assistant reageerde niet binnen ' + Math.round((tmo || CMD_TIMEOUT_MS) / 1000) + ' seconden.' } });
    }, tmo || CMD_TIMEOUT_MS);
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
// ---------- Verlichting: kamerindeling (afgeleid uit de entiteitsnamen; aanpasbaar via de add-on-optie verlichting_indeling) ----------
// Formaat optie: "light.woonkamer_woonkamer=Woonkamer|Beneden|Woonkamer;light.bureau_tom_bureau_tom=Bureau Tom|Boven" (derde deel = zichtbare naam, optioneel)
const ROOM_RULES = [
  [/kerst|xmas/, 'Kerstverlichting', 'Decoratie'],
  [/^woonkamer/, 'Woonkamer', 'Beneden'],
  [/^gang_beneden/, 'Gang', 'Beneden'],
  [/^bureau_tom/, 'Bureau Tom', 'Boven'],
  [/^dressing/, 'Dressing', 'Boven'],
  [/^oprit/, 'Oprit', 'Buiten'],
];
const ROOM_OVERRIDES = (() => {
  const out = {};
  try {
    const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).verlichting_indeling;
    if (typeof raw !== 'string') return out;
    for (const part of raw.split(';')) {
      const m = /^\s*((?:light|scene)\.[a-z0-9_]{1,160})\s*=\s*([^|]{1,40})\|\s*([^|]{1,30})(?:\|\s*([^|]{1,40}))?\s*$/.exec(part);
      if (m) out[m[1]] = { room: m[2].trim(), floor: m[3].trim(), name: m[4] ? m[4].trim() : null };
    }
  } catch { /* geen opties */ }
  return out;
})();
// Zichtbare naam uit de entiteitsnaam: ruimte-voorvoegsels, Hue-woorden en herhalingen verwijderen.
const NAME_STRIP = ['gang beneden', 'bureau tom', 'woonkamer', 'dressing', 'oprit', 'kerstboom', 'kerstverlichting', 'xmas', 'kerst', 'buiten', 'beneden', 'hue', 'color'];
function cleanName(obj, room) {
  let words = obj.replace(/_/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
  const prefixes = [room.toLowerCase(), ...NAME_STRIP].sort((x, y) => y.split(' ').length - x.split(' ').length);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of prefixes) {
      const pw = p.split(' ');
      if (words.length > pw.length && pw.every((w, i) => words[i] === w)) { words = words.slice(pw.length); changed = true; break; }
    }
  }
  // Scènes met herhaalde ruimtenaam (gang beneden gang beneden gedimd): de herhaling eraf.
  for (let k = Math.floor(words.length / 2); k >= 1; k--) {
    if (words.slice(0, k).join(' ') === words.slice(k, 2 * k).join(' ')) { words = words.slice(k); break; }
  }
  words = words.filter((w) => w !== 'hue' && w !== 'color');
  if (!words.length) return room;
  if (words.every((w) => /^\d+$/.test(w))) return 'Lamp ' + words.join(' ');
  const txt = words.join(' ');
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}
// Energietarieven (EUR per kWh / m³). Bron: /data/tarieven.json (instelbaar in het dashboard), anders de add-on-optie energie_tarieven.
const TARIEF_BESTAND = '/data/tarieven.json';
const TARIEF_GRENZEN = { stroom_piek: [0, 2], stroom_dal: [0, 2], injectie: [0, 2], gas: [0, 10], water: [0, 50] };
function valideerTarieven(obj) {
  const waarden = {}; const fouten = [];
  for (const [sleutel, [min, max]] of Object.entries(TARIEF_GRENZEN)) {
    const ruw = obj ? obj[sleutel] : undefined;
    if (ruw === undefined || ruw === null || ruw === '') continue;
    const getal = typeof ruw === 'number' ? ruw : Number(String(ruw).trim().replace(',', '.'));
    if (!Number.isFinite(getal) || getal < min || getal > max) { fouten.push(sleutel + ': ongeldige waarde (toegestaan ' + min + ' tot ' + max + ')'); continue; }
    waarden[sleutel] = Math.round(getal * 10000) / 10000;
  }
  return { waarden, fouten };
}
function laadTarieven() {
  try {
    const ruw = JSON.parse(fs.readFileSync(TARIEF_BESTAND, 'utf8'));
    const { waarden } = valideerTarieven(ruw);
    return { waarden, bron: 'dashboard' };
  } catch { /* geen dashboardbestand */ }
  const out = {};
  try {
    const raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).energie_tarieven;
    if (typeof raw === 'string') for (const part of raw.split(';')) {
      const m = /^\s*(stroom_dal|stroom_piek|injectie|gas|water)\s*=\s*([0-9]{1,2}(?:[.,][0-9]{1,4})?)\s*$/.exec(part);
      if (m) out[m[1]] = parseFloat(m[2].replace(',', '.'));
    }
  } catch { /* geen opties */ }
  return { waarden: out, bron: 'add-on' };
}
let TARIFFS = laadTarieven().waarden;
function handleTarievenGet(client) {
  client.send(JSON.stringify({ type: 'tarieven', waarden: TARIFFS, grenzen: TARIEF_GRENZEN, bron: laadTarieven().bron }));
}
function handleTarievenSet(client, msg) {
  const { waarden, fouten } = valideerTarieven(msg.waarden || {});
  if (fouten.length) { client.send(JSON.stringify({ type: 'tarieven_fout', fouten })); return; }
  // Atomisch opslaan: eerst tijdelijk bestand, dan hernoemen.
  const tmp = TARIEF_BESTAND + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(waarden, null, 2));
    fs.renameSync(tmp, TARIEF_BESTAND);
  } catch (e) {
    console.error('Tarieven opslaan mislukt: ' + (e && e.message ? e.message : e));
    client.send(JSON.stringify({ type: 'tarieven_fout', fouten: ['Opslaan mislukt, probeer opnieuw.'] }));
    return;
  }
  TARIFFS = waarden;
  kostenCache = null;
  console.log('Tarieven bijgewerkt via dashboard: ' + JSON.stringify(waarden));
  broadcast({ type: 'tarieven', waarden: TARIFFS, grenzen: TARIEF_GRENZEN, bron: 'dashboard' });
  handleKosten(client);
}
const ROOM_INFO = {};
for (const id of Object.keys(ALLOW.entities)) {
  if (!/^(light|scene)\./.test(id)) continue;
  const obj = id.split('.')[1];
  const rule = ROOM_RULES.find(([re]) => re.test(obj));
  const base = rule ? { room: rule[1], floor: rule[2] } : { room: 'Overige', floor: 'Overige' };
  const ov = ROOM_OVERRIDES[id] || {};
  const room = ov.room || base.room, floor = ov.floor || base.floor;
  ROOM_INFO[id] = { room, floor, name: ov.name || cleanName(obj, room) };
}

// Aftellingen: zie het blok "Aftellingen (0.2.117)" hieronder.
const COUNTDOWNS = [];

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
    if (/^calendar\.[a-z0-9_]{1,160}$/.test(v) && !AGENDA_CALS.includes(v) && AGENDA_CALS.length < 4) {
      AGENDA_CALS.push(v);
      ALLOW.entities[v] = { actions: ['calendar.create_event'], attributes: [] };
      ENTITY_IDS.add(v);
    }
  }
} catch { /* geen opties */ }
// Agenda-cache (0.2.133): laatste resultaat bewaren, zodat het na een herstart direct zichtbaar is.
const AGENDA_CACHE = '/data/agenda-cache.json';
let agendaEvents = [];
let agendaLoaded = false;
try {
  const c = JSON.parse(fs.readFileSync(AGENDA_CACHE, 'utf8'));
  if (Array.isArray(c.events)) { agendaEvents = c.events.slice(0, 40); agendaLoaded = true; }
} catch { /* nog geen cache */ }
function agendaState() { return { configured: AGENDA_CALS.length > 0, events: agendaEvents, loaded: agendaLoaded }; }
// Afspraken voor een datumbereik (dag/week/maand). Alleen de agenda's uit de opties; max. 62 dagen.
// Bladeren door de mediabron van een speaker of Spotify (alleen-lezen; afspelen gaat via play_media).
// Niet-muziekbronnen uit de bladerboom (camera's, afbeeldingen, AI-beelden) worden niet getoond.
const BROWSE_NON_MUSIC = /camera|image|afbeelding|ai[ _-]?generated|ai_generated|media-source:\/\/(camera|image|ai)/i;
const BROWSE_NL = { Favorites: 'Favorieten', Favourites: 'Favorieten', Playlists: 'Afspeellijsten', Radio: 'Radio', 'Radio stations': 'Radiozenders', Albums: 'Albums', Artists: 'Artiesten', Tracks: 'Nummers', Podcasts: 'Podcasts', Audiobooks: 'Luisterboeken', 'Recently played': 'Recent gespeeld', 'Recently Played': 'Recent gespeeld', Genres: 'Genres', Library: 'Bibliotheek', Search: 'Zoeken' };
function browseNl(t) { return BROWSE_NL[t] || t; }
async function handleBrowse(client, msg) {
  const ent = typeof msg.entity === 'string' ? msg.entity : '';
  const meta = ALLOW.entities[ent];
  const reply = (o) => client.send(JSON.stringify(Object.assign({ type: 'browse', entity: ent, id: msg.id || '' }, o)));
  if (!meta || !ent.startsWith('media_player.') || !(meta.actions || []).includes('media_player.play_media')) { reply({ error: 'niet toegestaan' }); return; }
  const payload = { type: 'media_player/browse_media', entity_id: ent };
  if (msg.id) { payload.media_content_id = String(msg.id).slice(0, 300); payload.media_content_type = String(msg.ctype || '').slice(0, 60); }
  const res = await request(payload);
  if (!res || !res.success || !res.result) { reply({ error: 'geen bladerinformatie' }); return; }
  const children = (res.result.children || []).filter((c) => !BROWSE_NON_MUSIC.test(String(c.title || '')) && !BROWSE_NON_MUSIC.test(String(c.media_content_id || ''))).slice(0, 40).map((c) => ({
    title: browseNl(String(c.title || '')).slice(0, 120), id: String(c.media_content_id || '').slice(0, 300),
    ctype: String(c.media_content_type || '').slice(0, 60), expand: !!c.can_expand, play: !!c.can_play, img: maImageOk(c.thumbnail),
  }));
  reply({ title: String(res.result.title || ''), items: children });
}
async function handleAgendaRange(client, msg) {
  const from = Date.parse(msg.start), to = Date.parse(msg.end);
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(Object.assign({ type: 'agenda_range', start: msg.start }, o))); };
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 62 * 86400000) { reply({ error: 'ongeldig bereik', events: [] }); return; }
  const out = [];
  for (const ent of AGENDA_CALS) {
    const res = await request({ type: 'call_service', domain: 'calendar', service: 'get_events',
      service_data: { start_date_time: new Date(from).toISOString(), end_date_time: new Date(to).toISOString() }, target: { entity_id: ent }, return_response: true });
    if (!res.success) continue;
    const list = (res.result && res.result.response && res.result.response[ent] && res.result.response[ent].events) || [];
    AGENDA_CALS.forEach((c, i) => { if (c === ent) out.push(...list.slice(0, 200).filter((e) => typeof e.start === 'string' && typeof e.end === 'string').map((e) => ({ cal: i, start: e.start.slice(0, 30), end: e.end.slice(0, 30), allDay: e.start.length === 10, title: String(e.summary || '').slice(0, 120), location: typeof e.location === 'string' ? e.location.slice(0, 200) : undefined, description: typeof e.description === 'string' ? e.description.slice(0, 1000) : undefined }))); });
  }
  reply({ events: out });
}
async function fetchAgenda() {
  if (!haReady || AGENDA_CALS.length === 0) return;
  const t0 = Date.now();
  const start = new Date();
  const end = new Date(start.getTime() + 8 * 24 * 3600 * 1000);
  // Alle agenda's tegelijk opvragen (eerder één voor één).
  const parts = await Promise.all(AGENDA_CALS.map(async (ent) => {
    const res = await request({ type: 'call_service', domain: 'calendar', service: 'get_events',
      service_data: { start_date_time: start.toISOString(), end_date_time: end.toISOString() },
      target: { entity_id: ent }, return_response: true }).catch(() => ({ success: false }));
    if (!res || !res.success) return [];
    const list = (res.result && res.result.response && res.result.response[ent] && res.result.response[ent].events) || [];
    const got = [];
    for (const e of list.slice(0, 60)) {
      if (typeof e.start !== 'string' || typeof e.end !== 'string') continue;
      got.push({ start: e.start.slice(0, 30), end: e.end.slice(0, 30), allDay: e.start.length === 10, title: String(e.summary || '').slice(0, 120) });
    }
    return got;
  }));
  const out = [].concat(...parts);
  out.sort((a, b) => a.start.localeCompare(b.start));
  agendaEvents = out.slice(0, 40);
  agendaLoaded = true;
  console.log('Agenda opgehaald: ' + agendaEvents.length + ' afspraken in ' + (Date.now() - t0) + ' ms');
  fs.writeFile(AGENDA_CACHE, JSON.stringify({ events: agendaEvents }), () => {});
  broadcast({ type: 'agenda', ...agendaState() });
}

// ---------- Weerdetail (0.2.116): uur- en dagverwachting (Home Assistant), zon/UV/luchtkwaliteit (Open-Meteo), buienradar (RainViewer) ----------
// Alles gecachet (10 minuten); de browser krijgt alleen de radarindex, nooit een externe URL.
const WD_TTL_MS = 10 * 60 * 1000;
let wdCache = null;           // { at, data }
let wdPending = null;
let radarHost = 'https://tilecache.rainviewer.com';
let radarPaths = [];          // paden van de laatste radarbundel; de browser kent alleen de index
const radarTileCache = new Map();  // 'k/x/y' -> { at, buf }
const RADAR_Z = 7;
function homeLoc() {
  const z = states.get('zone.home');
  const a = z && z.attributes ? z.attributes : null;
  const lat = a && typeof a.latitude === 'number' ? a.latitude : null;
  const lon = a && typeof a.longitude === 'number' ? a.longitude : null;
  return lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
async function jget(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'PremiumDashboard' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function buildWeatherDetail() {
  const errors = [];
  const loc = homeLoc();
  const out = { loc, at: Date.now(), hourly: null, daily: null, uv: null, aq: null, radar: null, errors };
  // 1. Uurverwachting via Home Assistant (dezelfde weerentiteit als de dagverwachting)
  if (haReady) {
    try {
      const res = await request({ type: 'call_service', domain: 'weather', service: 'get_forecasts', service_data: { type: 'hourly' }, target: { entity_id: FORECAST_ENTITY }, return_response: true });
      const list = res.success && res.result && res.result.response && res.result.response[FORECAST_ENTITY] ? res.result.response[FORECAST_ENTITY].forecast : null;
      if (Array.isArray(list)) {
        out.hourly = list.slice(0, 72).map((f) => ({ t: String(f.datetime || '').slice(0, 30), temp: num(f.temperature), precip: num(f.precipitation), prob: num(f.precipitation_probability), wind: num(f.wind_speed), bearing: num(f.wind_bearing), cond: typeof f.condition === 'string' ? f.condition.slice(0, 30) : '' })).filter((x) => x.t);
      } else errors.push('Uurverwachting is niet beschikbaar in Home Assistant.');
    } catch (e) { errors.push('Uurverwachting: ophalen mislukt.'); }
  } else errors.push('Geen verbinding met Home Assistant.');
  if (!loc) {
    errors.push('Thuislocatie (zone.home) niet beschikbaar: geen coördinaten voor zon, UV, luchtkwaliteit en radar.');
  } else {
    try {
      const j = await jget(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=apparent_temperature,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m,precipitation&hourly=uv_index,temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset,daylight_duration,uv_index_max&timezone=Europe%2FBrussels&forecast_days=7`);
      out.daily = { sunrise: j.daily.sunrise, sunset: j.daily.sunset, daylight: j.daily.daylight_duration, uvMax: j.daily.uv_index_max };
      out.uv = { hourly: j.hourly.time.map((t, i) => ({ t, uv: num(j.hourly.uv_index[i]) })) };
      const c = j.current || {};
      out.current = { feel: num(c.apparent_temperature), hum: num(c.relative_humidity_2m), pressure: num(c.pressure_msl), wind: num(c.wind_speed_10m), bearing: num(c.wind_direction_10m), precip: num(c.precipitation), temp: num(c.temperature_2m) };
      const h = j.hourly;
      out.openMeteoHourly = h.time.map((t, i) => ({ t, temp: num(h.temperature_2m[i]), feel: num(h.apparent_temperature[i]), precip: num(h.precipitation[i]), prob: num(h.precipitation_probability[i]), wind: num(h.wind_speed_10m[i]), bearing: num(h.wind_direction_10m[i]), uv: num(h.uv_index[i]), cond: '' })).slice(0, 72);
    } catch (e) { errors.push('Zon- en UV-gegevens (Open-Meteo) zijn niet beschikbaar.'); }
    try {
      const j = await jget(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=european_aqi,pm2_5,pm10`);
      out.aq = { aqi: num(j.current.european_aqi), pm25: num(j.current.pm2_5), pm10: num(j.current.pm10) };
    } catch (e) { errors.push('Luchtkwaliteit (Open-Meteo) is niet beschikbaar.'); }
  }
  if (!out.hourly && out.openMeteoHourly) { out.hourly = out.openMeteoHourly; out.hourlySource = 'open-meteo'; }
  if (!out.current) out.current = null;
  // 2. Buienradar (RainViewer): historische frames en nowcast
  try {
    const j = await jget('https://api.rainviewer.com/public/weather-maps.json');
    const all = [...((j.radar && j.radar.past) || []), ...((j.radar && j.radar.nowcast) || [])]
      .filter((f) => f && typeof f.path === 'string' && /^\/v2\/radar\/[a-z0-9]{6,40}$/.test(f.path) && Number.isFinite(f.time))
      .slice(-16);
    if (typeof j.host === 'string' && /^https:\/\/[a-z0-9.-]+$/.test(j.host)) radarHost = j.host;
    radarPaths = all.map((f) => f.path);
    out.radar = { frames: all.map((f, k) => ({ time: f.time, idx: k })) };
  } catch (e) { errors.push('Buienradar (RainViewer) is niet beschikbaar.'); }
  return out;
}
async function sendWeatherDetail(client) {
  const reply = (d) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'weather_detail', ...d })); };
  if (wdCache && Date.now() - wdCache.at < WD_TTL_MS) return reply(wdCache.data);
  if (!wdPending) wdPending = buildWeatherDetail().then((data) => { wdCache = { at: Date.now(), data }; return data; }).finally(() => { wdPending = null; });
  try { reply(await wdPending); } catch (e) { reply({ error: 'Weerdetail is niet beschikbaar.' }); }
}
// Radartegel: /radar/<frame>/<x>/<y>.png (zoom vast op 7). Alleen frames uit de laatste bundel.
async function serveRadarTile(k, x, y, res) {
  const idx = Number(k), tx = Number(x), ty = Number(y), n = 2 ** RADAR_Z;
  if (!Number.isInteger(idx) || idx < 0 || idx >= radarPaths.length || !Number.isInteger(tx) || !Number.isInteger(ty) || tx < 0 || ty < 0 || tx >= n || ty >= n) { res.writeHead(404); return res.end(); }
  const key = idx + '/' + tx + '/' + ty;
  const hit = radarTileCache.get(key);
  const send = (buf) => { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=300', 'X-Content-Type-Options': 'nosniff' }); res.end(buf); };
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return send(hit.buf);
  try {
    const r = await fetch(`${radarHost}${radarPaths[idx]}/256/${RADAR_Z}/${tx}/${ty}/2/1_1.png`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (radarTileCache.size > 400) radarTileCache.delete(radarTileCache.keys().next().value);
    radarTileCache.set(key, { at: Date.now(), buf });
    send(buf);
  } catch (e) { res.writeHead(502); res.end(); }
}

// ---------- Aftellingen (0.2.117): één centrale bron: serveropties (alleen lezen) + eigen aftellingen in /data + agenda-suggesties ----------
const AFT_FILE = '/data/aftellingen-eigen.json';
const AFT_IMG_DIR = '/data/aftel-img';
const AFT_CATS = ['gezin', 'verjaardag', 'vakantie', 'evenement', 'overige'];
const AFT_ICONS = ['cake', 'plane', 'sparkles', 'music', 'sun', 'tree-pine', 'heart', 'gift', 'palmtree', 'ticket', 'star', 'calendar-days'];
const AFT_MAX_CUSTOM = 200;
const AFT_IMG_MAX = 1500 * 1024;
function aftKeyOf(title, date, kind) {
  const [, m, d] = String(date).split('-');
  return String(title).trim().toLowerCase() + '|' + m + '-' + d + '|' + kind;
}
// Serveropties: zelfde formaat als voorheen (Titel|dd/mm/jjjj|verjaardag of event). Geen limiet meer van 12.
// Regels die niet kloppen worden NIET stil genegeerd: ze komen in de lijst "niet opgenomen" met de reden.
const AFT_OPT = (() => {
  const out = { items: [], skipped: [] };
  let raw = '';
  try { raw = JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).aftellingen; } catch { return out; }
  if (typeof raw !== 'string' || !raw.trim()) return out;
  const crypto = require('crypto');
  const seen = new Set();
  for (const part of raw.split(';')) {
    if (!part.trim()) continue;
    const m = /^\s*([^|]{1,60})\|\s*(\d{2})\/(\d{2})\/(\d{4})\s*\|\s*(verjaardag|event)\s*$/i.exec(part);
    if (!m) { out.skipped.push({ tekst: part.trim().slice(0, 80), reden: 'Formaat klopt niet: Titel|dd/mm/jjjj|verjaardag of event' }); continue; }
    const date = m[4] + '-' + m[3] + '-' + m[2];
    const dt = new Date(date + 'T12:00:00Z');
    if (isNaN(dt) || dt.getUTCDate() !== Number(m[2]) || dt.getUTCMonth() + 1 !== Number(m[3])) { out.skipped.push({ tekst: part.trim().slice(0, 80), reden: 'Ongeldige datum' }); continue; }
    const kind = m[5].toLowerCase();
    const title = m[1].trim();
    const key = aftKeyOf(title, date, kind);
    if (seen.has(key)) { out.skipped.push({ tekst: part.trim().slice(0, 80), reden: 'Dubbel in de serveropties' }); continue; }
    seen.add(key);
    out.items.push({ id: 'opt-' + crypto.createHash('sha1').update(key).digest('hex').slice(0, 10), title, date, kind, category: kind === 'verjaardag' ? 'verjaardag' : 'evenement', icon: kind === 'verjaardag' ? 'cake' : 'calendar-days', repeat: kind === 'verjaardag', featured: false, pinned: false, image: null, source: 'opties' });
  }
  return out;
})();
// Eigen aftellingen (browser-onafhankelijk): items + overschrijvingen (uitlichten/vastpinnen) ook voor serveropties.
let AFT_CUSTOM = { items: [], overrides: {} };
try {
  const j = JSON.parse(fs.readFileSync(AFT_FILE, 'utf8'));
  if (j && Array.isArray(j.items)) AFT_CUSTOM.items = j.items.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.date === 'string');
  if (j && j.overrides && typeof j.overrides === 'object') AFT_CUSTOM.overrides = j.overrides;
} catch { /* nog geen eigen aftellingen */ }
function aftSave() {
  try {
    fs.mkdirSync('/data', { recursive: true });
    const tmp = AFT_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(AFT_CUSTOM));
    fs.renameSync(tmp, AFT_FILE);
    return true;
  } catch (e) { console.error('Aftellingen opslaan mislukt: ' + (e && e.message ? e.message : e)); return false; }
}
// Centrale lijst: serveropties + eigen aftellingen. Een eigen aftelling die dezelfde is als een serveroptie telt niet dubbel.
function aftList() {
  const items = [], errors = [...AFT_OPT.skipped.map((s) => ({ tekst: s.tekst, reden: s.reden }))];
  const optKeys = new Set();
  for (const o of AFT_OPT.items) {
    const ov = AFT_CUSTOM.overrides[o.id] || {};
    optKeys.add(aftKeyOf(o.title, o.date, o.kind));
    items.push({ ...o, featured: ov.featured === true, pinned: ov.pinned === true });
  }
  let dup = 0;
  for (const c of AFT_CUSTOM.items) {
    if (c.source !== 'agenda' && optKeys.has(aftKeyOf(c.title, c.date, c.kind))) { dup++; errors.push({ tekst: c.title, reden: 'Dubbel met een serveroptie; de serveroptie wordt getoond.' }); continue; }
    items.push({ ...c, image: c.image ? '/aftel-img/' + c.image : null });
  }
  return { items, errors, dup };
}
// Energiekosten (0.2.154): verbruik uit de HA-statistieken per dag (licht) x tarieven uit de opties.
// OBIS-koppeling (Belgische digitale meter): 1.8.1 = dag/piek, 1.8.2 = nacht/dal, 2.8.1/2.8.2 = injectie dag/nacht.
const KOSTEN_IDS = {
  dag: 'sensor.electricity_meter_energieverbruik_tarief_1',        // 1.8.1 dag/piek
  nacht: 'sensor.electricity_meter_energieverbruik_tarief_2',      // 1.8.2 nacht/dal
  injDag: 'sensor.electricity_meter_energieproductie_tarief_1',    // 2.8.1 injectie dag
  injNacht: 'sensor.electricity_meter_energieproductie_tarief_2',  // 2.8.2 injectie nacht
  gas: 'sensor.gas_meter_gasverbruik', water: 'sensor.water_meter_waterverbruik',
};
const KOSTEN_BRUSSEL = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' });
// Los van de taalinstelling van de server: onderdelen ophalen en zelf samenstellen als JJJJ-MM-DD.
function dagSleutel(ms) { const d = {}; for (const x of KOSTEN_BRUSSEL.formatToParts(new Date(ms))) d[x.type] = x.value; return d.year + '-' + d.month + '-' + d.day; }
const KOSTEN_BRUSSEL_UUR = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Brussels', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
let kostenCache = null, kostenAt = 0;
async function kostenBereken() {
  if (kostenCache && Date.now() - kostenAt < 15 * 60e3) return kostenCache;
  const nu = Date.now();
  console.log('Kosten: berekening gestart, vraag naar Home Assistant');
  const jaarStart = Date.UTC(Number(dagSleutel(nu).slice(0, 4)) - 1, 11, 31);
  const r = await request({ type: 'recorder/statistics_during_period', start_time: new Date(jaarStart).toISOString(), end_time: new Date(nu).toISOString(), statistic_ids: Object.values(KOSTEN_IDS), period: 'day', types: ['change'] });
  if (!r.success || !r.result) { console.error('Kosten: statistieken ophalen mislukt: ' + (r.error && r.error.message ? r.error.message : 'onbekende fout')); return null; }
  const aantal = Object.fromEntries(Object.keys(KOSTEN_IDS).map((k) => [k, (r.result[KOSTEN_IDS[k]] || []).length]));
  console.log('Kosten: statistieken ontvangen per meter (aantal dagen): ' + JSON.stringify(aantal));
  const perDag = (id) => {
    const m = {};
    for (const pt of (r.result[id] || [])) {
      const ms = typeof pt.start === 'number' ? pt.start : Date.parse(pt.start);
      if (!Number.isFinite(ms)) continue;
      const k = dagSleutel(ms); m[k] = (m[k] || 0) + (Number(pt.change) || 0);
    }
    return m;
  };
  const M = {}; for (const k of Object.keys(KOSTEN_IDS)) M[k] = perDag(KOSTEN_IDS[k]);
  // Vanaf welke dag is er historiek voor de meters (eerste dag met data over alle meters).
  const alleDagen = new Set(); for (const k of Object.keys(M)) for (const d of Object.keys(M[k])) alleDagen.add(d);
  const vanaf = alleDagen.size ? [...alleDagen].sort()[0] : null;
  const vandaag = dagSleutel(nu), gisteren = dagSleutel(nu - 864e5), weekStart = dagSleutel(nu - 6 * 864e5);
  const periodes = {
    vandaag: (d) => d === vandaag, gisteren: (d) => d === gisteren,
    week: (d) => d >= weekStart && d <= vandaag,
    maand: (d) => d.slice(0, 7) === vandaag.slice(0, 7) && d <= vandaag,
    jaar: (d) => d.slice(0, 4) === vandaag.slice(0, 4) && d <= vandaag,
  };
  const som = (m, f) => Object.keys(m).reduce((a, d) => (f(d) ? a + m[d] : a), 0);
  const T = TARIFFS;
  const ronde = (v) => Math.round(v * 100) / 100;
  const rijen = { elec: {}, injectie: {}, gas: {}, water: {}, netto: {} };
  for (const p of Object.keys(periodes)) {
    const f = periodes[p];
    const dag = som(M.dag, f), nacht = som(M.nacht, f), injD = som(M.injDag, f), injN = som(M.injNacht, f);
    const elec = (T.stroom_piek != null && T.stroom_dal != null) ? dag * T.stroom_piek + nacht * T.stroom_dal : null;
    const inj = T.injectie != null ? (injD + injN) * T.injectie : null;
    const gas = T.gas != null ? som(M.gas, f) * T.gas : null;
    const water = T.water != null ? som(M.water, f) * T.water : null;
    rijen.elec[p] = elec === null ? null : elec;   // exacte bedragen; afronding gebeurt pas bij de weergave
    rijen.injectie[p] = inj === null ? null : inj + 0;   // opbrengst, wordt afgetrokken (+0 vermijdt -0)
    rijen.gas[p] = gas === null ? null : gas;
    rijen.water[p] = water === null ? null : water;
    // Totaal op de ongeronde bedragen, daarna pas afronden (voorkomt afrondingsverschillen).
    rijen.netto[p] = (elec === null || inj === null || gas === null || water === null) ? null : elec - inj + gas + water;
  }
  // Dagreeks (0.2.160): per dag verbruik (kWh) en kosten (EUR) uit dezelfde statistieken, voor grafieken en vergelijkingen.
  const dagen = [...alleDagen].sort().map((d) => {
    const g = (k) => M[k][d] || 0;
    const elec = (T.stroom_piek != null && T.stroom_dal != null) ? g('dag') * T.stroom_piek + g('nacht') * T.stroom_dal : null;
    const inj = T.injectie != null ? (g('injDag') + g('injNacht')) * T.injectie : null;
    const gas = T.gas != null ? g('gas') * T.gas : null;
    const water = T.water != null ? g('water') * T.water : null;
    const netto = (elec === null || inj === null || gas === null || water === null) ? null : elec - inj + gas + water;
    return { d, kwh: { dag: g('dag'), nacht: g('nacht'), inj: g('injDag') + g('injNacht'), gas: g('gas'), water: g('water') },
      eur: { elec, inj, gas, water, netto } };
  });
  kostenCache = { type: 'kosten', rijen, vanaf, dagen, tarief: { ...T }, tarieven: Object.keys(T).length > 0 };
  kostenAt = Date.now();
  return kostenCache;
}
// Uurstatistieken voor Vandaag en Gisteren (0.2.160): zelfde bronnen, uurlijkse periode.
let uurCache = null, uurAt = 0;
async function energieUurBereken() {
  if (uurCache && Date.now() - uurAt < 10 * 60e3) return uurCache;
  const nu = Date.now();
  // Middernacht van gisteren in Brussel, correct voor zomer- en wintertijd.
  const gisterenKey = dagSleutel(nu - 864e5);
  const gisterenStart = (() => {
    const guess = Date.parse(gisterenKey + 'T00:00:00Z');
    const d = {}; for (const x of KOSTEN_BRUSSEL_UUR.formatToParts(new Date(guess))) d[x.type] = x.value;
    const lokaal = Date.UTC(+d.year, +d.month - 1, +d.day, +d.hour % 24, +d.minute);
    return guess - (lokaal - guess);
  })();
  const r = await request({ type: 'recorder/statistics_during_period', start_time: new Date(gisterenStart).toISOString(), end_time: new Date(nu).toISOString(), statistic_ids: Object.values(KOSTEN_IDS), period: 'hour', types: ['change'] });
  if (!r.success || !r.result) throw new Error(r.error && r.error.message ? r.error.message : 'onbekende fout');
  const uren = new Map();
  for (const k of Object.keys(KOSTEN_IDS)) {
    for (const pt of (r.result[KOSTEN_IDS[k]] || [])) {
      const ms = typeof pt.start === 'number' ? pt.start : Date.parse(pt.start);
      if (!Number.isFinite(ms)) continue;
      if (!uren.has(ms)) uren.set(ms, { t: ms, kwh: {}, });
      uren.get(ms).kwh[k] = (uren.get(ms).kwh[k] || 0) + (Number(pt.change) || 0);
    }
  }
  const T = TARIFFS;
  const lijst = [...uren.values()].sort((a, b) => a.t - b.t).map((u) => {
    const g = (k) => u.kwh[k] || 0;
    const elec = (T.stroom_piek != null && T.stroom_dal != null) ? g('dag') * T.stroom_piek + g('nacht') * T.stroom_dal : null;
    const inj = T.injectie != null ? (g('injDag') + g('injNacht')) * T.injectie : null;
    const gas = T.gas != null ? g('gas') * T.gas : null;
    const water = T.water != null ? g('water') * T.water : null;
    return { t: u.t, kwh: { dag: g('dag'), nacht: g('nacht'), inj: g('injDag') + g('injNacht'), gas: g('gas'), water: g('water') },
      eur: { elec, inj, gas, water, netto: (elec === null || inj === null || gas === null || water === null) ? null : elec - inj + gas + water } };
  });
  uurCache = { type: 'energie_uur', uren: lijst };
  uurAt = Date.now();
  return uurCache;
}
async function handleEnergieUur(client) {
  try { const u = await energieUurBereken(); if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(u)); }
  catch (e) { console.error('Uurstatistieken mislukt: ' + (e && e.message ? e.message : e)); }
}
async function handleKosten(client) {
  console.log('Kosten: aanvraag van scherm ontvangen' + (kostenCache && Date.now() - kostenAt < 15 * 60e3 ? ' (uit cache)' : ''));
  const k = await kostenBereken().catch((e) => { console.log('Kosten: fout bij berekenen: ' + (e && e.message ? e.message : e)); return null; });
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(k || { type: 'kosten', rijen: null }));
}
function aftPublic() {
  const l = aftList();
  const agendaCount = AFT_CUSTOM.items.filter((c) => c.source === 'agenda').length;
  return { type: 'countdowns', items: l.items, errors: l.errors, dup: l.dup, agendaCount };
}
function aftSendAll() { broadcast(aftPublic()); }
function aftSanitize(x, prev) {
  if (!x || typeof x !== 'object') return { error: 'Ongeldige gegevens.' };
  const title = typeof x.title === 'string' ? x.title.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) : '';
  if (!title) return { error: 'Vul een naam in.' };
  if (typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return { error: 'Kies een geldige datum.' };
  const dt = new Date(x.date + 'T12:00:00Z');
  if (isNaN(dt) || dt.toISOString().slice(0, 10) !== x.date) return { error: 'Kies een geldige datum.' };
  const kind = x.kind === 'verjaardag' ? 'verjaardag' : 'event';
  const category = AFT_CATS.includes(x.category) ? x.category : (kind === 'verjaardag' ? 'verjaardag' : 'overige');
  const icon = AFT_ICONS.includes(x.icon) ? x.icon : (kind === 'verjaardag' ? 'cake' : 'calendar-days');
  const repeat = kind === 'verjaardag' ? true : x.repeat === true;
  const item = { id: prev && prev.id ? prev.id : require('crypto').randomBytes(8).toString('hex'), title, date: x.date, kind, category, icon, repeat, featured: x.featured === true, pinned: x.pinned === true, image: prev && prev.image ? prev.image : null, source: prev && prev.source ? prev.source : 'eigen' };
  if (prev && prev.agenda) item.agenda = prev.agenda;
  return { item };
}
function aftFindCustom(id) { return AFT_CUSTOM.items.find((c) => c.id === id) || null; }
async function handleCountdownMsg(client, msg) {
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'countdown_result', ...o })); };
  const id = typeof msg.id === 'string' ? msg.id.slice(0, 40) : '';
  if (msg.type === 'countdown_save') {
    const isNew = !id;
    if (id && id.startsWith('opt-')) {
      // Serveropties: alleen uitlichten en vastpinnen; titel en datum blijven in Home Assistant.
      const ov = AFT_CUSTOM.overrides[id] || {};
      if (typeof msg.featured === 'boolean') ov.featured = msg.featured;
      if (typeof msg.pinned === 'boolean') ov.pinned = msg.pinned;
      AFT_CUSTOM.overrides[id] = ov;
      if (!aftSave()) return reply({ ok: false, error: 'Opslaan is niet gelukt (geen schrijfrechten op /data).' });
      aftSendAll();
      return reply({ ok: true, id });
    }
    let prev = null;
    if (!isNew) { prev = aftFindCustom(id); if (!prev) return reply({ ok: false, error: 'Aftelling niet gevonden.' }); }
    if (isNew && AFT_CUSTOM.items.length >= AFT_MAX_CUSTOM) return reply({ ok: false, error: 'Maximum aantal eigen aftellingen bereikt.' });
    const s = aftSanitize(msg.item, prev);
    if (s.error) return reply({ ok: false, error: s.error });
    if (msg.item && msg.item.agenda && typeof msg.item.agenda === 'object' && isNew) {
      const a = msg.item.agenda;
      if (Number.isInteger(a.cal) && a.cal >= 0 && a.cal < 4 && typeof a.start === 'string' && a.start.length <= 40) { s.item.agenda = { cal: a.cal, start: a.start }; s.item.source = 'agenda'; }
    }
    if (isNew) AFT_CUSTOM.items.push(s.item); else AFT_CUSTOM.items = AFT_CUSTOM.items.map((c) => (c.id === id ? { ...c, ...s.item } : c));
    if (!aftSave()) return reply({ ok: false, error: 'Opslaan is niet gelukt (geen schrijfrechten op /data).' });
    aftSendAll();
    return reply({ ok: true, id: s.item.id });
  }
  if (msg.type === 'countdown_delete') {
    if (id.startsWith('opt-')) return reply({ ok: false, error: 'Serveropties kun je hier niet verwijderen; dat doe je in Home Assistant.' });
    const c = aftFindCustom(id);
    if (!c) return reply({ ok: false, error: 'Aftelling niet gevonden.' });
    AFT_CUSTOM.items = AFT_CUSTOM.items.filter((x) => x.id !== id);
    if (c.image) { try { fs.unlinkSync(AFT_IMG_DIR + '/' + c.image); } catch { /* al weg */ } }
    if (!aftSave()) return reply({ ok: false, error: 'Verwijderen is niet gelukt (geen schrijfrechten op /data).' });
    aftSendAll();
    // Let op: een agenda-afspraak wordt nooit verwijderd; alleen de aftelling.
    return reply({ ok: true, id });
  }
  if (msg.type === 'countdown_image') {
    const c = aftFindCustom(id);
    if (!c) return reply({ ok: false, error: 'Kies eerst de aftelling en sla die op.' });
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(msg.dataUrl || ''));
    if (!m) return reply({ ok: false, error: 'Alleen PNG, JPEG of WebP.' });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > AFT_IMG_MAX) return reply({ ok: false, error: 'De afbeelding is te groot (max. 1,5 MB).' });
    const magicOk = (m[1] === 'png' && buf.readUInt32BE(0) === 0x89504e47) || (m[1] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (m[1] === 'webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
    if (!magicOk) return reply({ ok: false, error: 'Het bestand is geen geldige afbeelding.' });
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const fname = require('crypto').randomBytes(10).toString('hex') + '.' + ext;
    try {
      fs.mkdirSync(AFT_IMG_DIR, { recursive: true });
      fs.writeFileSync(AFT_IMG_DIR + '/' + fname, buf);
      if (c.image) { try { fs.unlinkSync(AFT_IMG_DIR + '/' + c.image); } catch { /* weg */ } }
    } catch (e) { return reply({ ok: false, error: 'Afbeelding opslaan mislukt.' }); }
    c.image = fname;
    if (!aftSave()) return reply({ ok: false, error: 'Opslaan is niet gelukt.' });
    aftSendAll();
    return reply({ ok: true, id });
  }
  if (msg.type === 'countdown_import') {
    // Eenmalige overname van aftellingen die eerder alleen in de browser stonden.
    const list = Array.isArray(msg.items) ? msg.items.slice(0, 100) : [];
    let added = 0;
    for (const x of list) {
      const s = aftSanitize(x, null);
      if (s.error) continue;
      const k = aftKeyOf(s.item.title, s.item.date, s.item.kind);
      if (AFT_CUSTOM.items.some((c) => aftKeyOf(c.title, c.date, c.kind) === k) || AFT_OPT.items.some((o) => aftKeyOf(o.title, o.date, o.kind) === k)) continue;
      if (AFT_CUSTOM.items.length >= AFT_MAX_CUSTOM) break;
      AFT_CUSTOM.items.push(s.item); added++;
    }
    if (!aftSave()) return reply({ ok: false, error: 'Overnemen is niet gelukt.' });
    aftSendAll();
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'countdown_imported', count: added, total: list.length }));
    return;
  }
}
// Agenda-suggesties voor het komende jaar (alleen lezen); verjaardagen worden herkend op het woord in de titel.
let aftAgendaCache = null;
async function aftAgendaYear() {
  if (aftAgendaCache && Date.now() - aftAgendaCache.at < 60 * 60 * 1000) return aftAgendaCache.items;
  if (!haReady || AGENDA_CALS.length === 0) return [];
  const start = new Date(), end = new Date(start.getTime() + 366 * 86400000);
  const out = [];
  for (let i = 0; i < AGENDA_CALS.length; i++) {
    const ent = AGENDA_CALS[i];
    const res = await request({ type: 'call_service', domain: 'calendar', service: 'get_events', service_data: { start_date_time: start.toISOString(), end_date_time: end.toISOString() }, target: { entity_id: ent }, return_response: true });
    if (!res.success) continue;
    const list = (res.result && res.result.response && res.result.response[ent] && res.result.response[ent].events) || [];
    for (const e of list.slice(0, 1000)) {
      if (typeof e.start !== 'string') continue;
      const title = String(e.summary || '').slice(0, 120);
      out.push({ title, date: e.start.slice(0, 10), start: e.start.slice(0, 30), cal: i, allDay: e.start.length === 10, birthday: /verjaardag|jarig|birthday/i.test(title) });
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  aftAgendaCache = { at: Date.now(), items: out.slice(0, 800) };
  return aftAgendaCache.items;
}
async function sendAgendaYear(client) {
  const items = await aftAgendaYear();
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'agenda_year', items }));
}
// Aftellingsafbeelding: /aftel-img/<bestand>
function serveAftelImg(name, res) {
  if (!/^[a-f0-9]{20}\.(png|jpg|webp)$/.test(name)) { res.writeHead(404); return res.end(); }
  fs.readFile(AFT_IMG_DIR + '/' + name, (err, buf) => {
    if (err) { res.writeHead(404); return res.end(); }
    const type = name.endsWith('.png') ? 'image/png' : name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}

async function fetchForecast() {
  if (!haReady) return;
  const res = await request({ type: 'call_service', domain: 'weather', service: 'get_forecasts',
    service_data: { type: 'daily' }, target: { entity_id: FORECAST_ENTITY }, return_response: true });
  if (!res.success) return;
  const resp = res.result && res.result.response;
  const entry = resp && resp[FORECAST_ENTITY];
  const list = entry && Array.isArray(entry.forecast) ? entry.forecast.slice(0, 7) : [];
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
// Historiek (alleen voor geopende pagina's): sensoren en klimaat op de allowlist; max. 7 dagen.
// Uitdunnen naar maximaal 240 punten, maar per tijdsvak de LAATSTE meting bewaren.
// Zo blijft een meterstand (teller) correct: het verbruik van een periode is eindstand − beginstand.
function downsampleKeepLast(pts, startMs, endMs, maxPts = 240) {
  if (pts.length <= maxPts) return pts;
  const bucket = Math.max(1, (endMs - startMs) / maxPts);
  const out = [];
  let cur = null, curB = -1;
  for (const p of pts) {
    const b = Math.floor((p[0] - startMs) / bucket);
    if (b !== curB) { if (cur) out.push(cur); curB = b; }
    cur = p;
  }
  if (cur) out.push(cur);
  // Het eerste punt altijd bewaren: dat is de beginstand van het venster.
  if (out[0] !== pts[0]) out.unshift(pts[0]);
  return out;
}
// Langetermijnstatistieken van de recorder (alleen lezen): uurtotalen, daguitgaven of maandtotalen per meter.
async function handleStats(client, msg) {
  const ent = typeof msg.entity === "string" ? msg.entity : "";
  const period = ["hour", "day", "month"].includes(msg.period) ? msg.period : "hour";
  const hours = [24, 48, 168, 720, 2160, 8760].includes(msg.hours) ? msg.hours : 48;
  if (!ENTITY_IDS.has(ent) || !/^sensor\./.test(ent)) { client.send(JSON.stringify({ type: "stats", entity: ent, period, hours, error: "niet toegestaan" })); return; }
  const end = new Date(), start = new Date(end.getTime() - hours * 3600e3 - 36 * 3600e3);
  const res = await request({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(), statistic_ids: [ent], period, types: ["change"] });
  if (!res.success) { client.send(JSON.stringify({ type: "stats", entity: ent, period, hours, error: "geen statistiek" })); return; }
  const list = (res.result && res.result[ent]) || [];
  const pts = [];
  for (const r of list) {
    if (r.change === null || r.change === undefined) continue;
    const t = typeof r.start === "number" ? r.start : Date.parse(r.start);
    const c = Number(r.change);
    if (Number.isFinite(t) && Number.isFinite(c)) pts.push([Math.round(t), Math.round(c * 10000) / 10000]);
  }
  client.send(JSON.stringify({ type: "stats", entity: ent, period, hours, points: pts }));
}
// ---------- Music Assistant: zoeken en afspelen via de Home Assistant-integratie (alleen lezen + afspeelopdracht) ----------
const MA_PLAYERS = ['media_player.woonkamer', 'media_player.keuken', 'media_player.gang', 'media_player.badkamer'];
let MA_ENTRY = null;
async function maEntry() {
  if (MA_ENTRY) return MA_ENTRY;
  const res = await request({ type: 'config_entries/get', domain: 'music_assistant' });
  const list = res && res.success && Array.isArray(res.result) ? res.result : [];
  const e = list.find((x) => x && typeof x.entry_id === 'string' && x.state === 'loaded') || list.find((x) => x && typeof x.entry_id === 'string');
  if (e) MA_ENTRY = e.entry_id;
  return MA_ENTRY;
}
const MA_KINDS = { artist: 'artists', track: 'tracks', album: 'albums', playlist: 'playlists', radio: 'radio' };
const MA_URI_RE = /^[A-Za-z0-9_-]{1,40}:\/\/[A-Za-z0-9_:\/.-]{1,200}$/;
async function handleMaSearch(client, msg) {
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(Object.assign({ type: 'ma_search' }, o))); };
  const q = typeof msg.query === 'string' ? msg.query.trim().slice(0, 80) : '';
  if (q.length < 2) return reply({ error: 'Zoek op minimaal 2 tekens.' });
  const entry = await maEntry();
  if (!entry) return reply({ error: 'Music Assistant niet gevonden.' });
  // Music Assistant-zoekdienst is hoofdlettergevoelig: probeer met hoofdletters per woord, daarna de tekst zoals getypt.
  const cap = q.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const kind = MA_KINDS[msg.kind] ? msg.kind : 'artist';
  const t0 = Date.now();
  // Eerst de eigen bibliotheek (snel); pas daarna het hele aanbod (traag, externe diensten).
  const tryQ = async (term, bibliotheek) => {
    const r = await request({ type: 'call_service', domain: 'music_assistant', service: 'search', service_data: { config_entry_id: entry, name: term, media_type: [kind], limit: 10, library_only: bibliotheek === true }, return_response: true }, 15000);
    if (!r.success) { console.error('Music Assistant zoeken mislukt (' + term + '): ' + (r.error && r.error.message ? r.error.message : 'onbekende fout')); return null; }
    const key = MA_KINDS[kind];
    return r.result && r.result.response && Array.isArray(r.result.response[key]) ? r.result.response[key] : [];
  };
  let arts = await tryQ(cap, true);
  if (arts === null) arts = [];
  if (!arts.length) { const breed = await tryQ(cap, false); if (breed === null) return reply({ error: 'Zoeken mislukt. Zie het logboek van de add-on.' }); arts = breed; }
  if (!arts.length && cap !== q) { const alt = await tryQ(q, false); if (alt) arts = alt; }
  const results = arts.slice(0, 10).map((a) => ({ name: String(a.name || '').slice(0, 80), uri: String(a.uri || ''), image: maImageOk(a.image) })).filter((a) => MA_URI_RE.test(a.uri));
  console.log('Music Assistant zoeken "' + q + '" (' + kind + '): ' + arts.length + ' gevonden, ' + results.length + ' bruikbaar, ' + (Date.now() - t0) + ' ms');
  if (arts.length && !results.length) return reply({ error: 'Resultaten gevonden, maar niet bruikbaar. Zie het logboek van de add-on.' });
  reply({ query: q, kind, results });
}
function maImageOk(u) {
  try { const x = new URL(String(u || '')); return x.protocol === 'https:' && MA_IMG_HOSTS.includes(x.hostname) ? x.href : null; } catch { return null; }
}
async function handleMaPlay(client, msg) {
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(Object.assign({ type: 'ma_play' }, o))); };
  if (!MA_PLAYERS.includes(msg.player)) return reply({ error: 'Onbekende ruimte.' });
  if (typeof msg.uri !== 'string' || !MA_URI_RE.test(msg.uri)) return reply({ error: 'Ongeldig item.' });
  const entry = await maEntry();
  if (!entry) return reply({ error: 'Music Assistant niet gevonden.' });
  const res = await request({ type: 'call_service', domain: 'music_assistant', service: 'play_media', service_data: { media_id: msg.uri, media_type: MA_KINDS[msg.kind] ? msg.kind : 'artist', enqueue: 'replace', radio_mode: (msg.kind || 'artist') === 'artist' }, target: { entity_id: msg.player } }, 75000);
  reply(res.success ? { ok: true, player: msg.player } : { error: 'Afspelen mislukt.' });
}
async function handleHistory(client, msg) {
  const ent = typeof msg.entity === 'string' ? msg.entity : '';
  const hours = [24, 48, 168, 720, 2160, 8760].includes(msg.hours) ? msg.hours : 24; // 1 dag, 7 dagen, 30 dagen, 90 dagen (seizoen)
  if (!ENTITY_IDS.has(ent) || !/^(sensor|climate|lawn_mower|binary_sensor|event)\./.test(ent)) { client.send(JSON.stringify({ type: 'history', entity: ent, hours, error: 'niet toegestaan' })); return; }
  const end = new Date(), start = new Date(end.getTime() - hours * 3600e3);
  const res = await request({ type: 'history/history_during_period', start_time: start.toISOString(), end_time: end.toISOString(), entity_ids: [ent], minimal_response: true, no_attributes: true });
  if (!res.success) { client.send(JSON.stringify({ type: 'history', entity: ent, hours, error: 'geen historiek' })); return; }
  const list = (res.result && res.result[ent]) || [];
  const pts = [];
  for (const it of list) {
    const rawV = it.s !== undefined ? it.s : it.state;
    const t = it.lu !== undefined ? it.lu * 1000 : Date.parse(it.last_changed || it.last_updated || '');
    if (!Number.isFinite(t)) continue;
    if (/^(lawn_mower|binary_sensor|event)\./.test(ent)) { pts.push([Math.round(t), String(rawV).slice(0, 40)]); continue; }
    const v = parseFloat(rawV);
    if (!Number.isFinite(v)) continue;
    pts.push([Math.round(t), Math.round(v * 10000) / 10000]); // 4 decimalen: watermeter (m³, 3 decimalen) blijft nauwkeurig
  }
  client.send(JSON.stringify({ type: 'history', entity: ent, hours, points: downsampleKeepLast(pts, start.getTime(), end.getTime(), hours >= 8760 ? 2000 : hours >= 720 ? 1000 : 240) }));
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
    if (Array.isArray(v) && v.length >= 2 && v.length <= 4 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) { out[k] = v; continue; }
    if (v !== null && typeof v === 'object') continue;        // geen geneste objecten
    if (typeof v === 'string' && /token=|bearer |https?:\/\//i.test(v)) continue;
    out[k] = v;
  }
  return out;
}
// Eenheid (unit_of_measurement) is nodig om vermogen goed om te rekenen; altijd meesturen.
function clientAttrs(attrs, allowed) {
  const out = pickAttrs(attrs, allowed);
  if (attrs && attrs.unit_of_measurement !== undefined) out.unit_of_measurement = String(attrs.unit_of_measurement).slice(0, 12);
  return out;
}
function clean(s) {
  const meta = ALLOW.entities[s.entity_id] || {};
  return {
    entity_id: s.entity_id,
    state: String(s.state),
    attrs: clientAttrs(s.attributes, meta.attributes || []),
    last_updated: s.last_updated || null,
  };
}
function broadcastSnapshot() {
  broadcast({ type: 'snapshot', connected: haReady, states: [...states.values()].map(clean), forecast: forecastCache, agenda: agendaState(), waste: wasteState(), countdowns: aftList().items, rooms: ROOM_INFO, tariffs: TARIFFS, agendaCals: AGENDA_CALS, vehicles: VEH_EXTRA, cameraMelding: CAMERA_MELDING, speakers: SPEAKERS, garden: GARDEN_EXTRA, roles: ROLES, version: APP_VERSION });
}

// ---------- Bediening ----------
function commandTargets(msg) {
  const { entity_id, entity_ids } = msg || {};
  return Array.isArray(entity_ids) ? entity_ids : [entity_id];
}
function validateCommand(msg) {
  const { service, data } = msg || {};
  const ids = commandTargets(msg);
  if (!ids.length || ids.length > 30) return 'Ongeldige entiteiten.';
  if (typeof service !== 'string') return 'Ongeldige dienst.';
  const domain = service.split('.')[0];
  for (const id of ids) {
    if (typeof id !== 'string' || !ENTITY_IDS.has(id)) return 'Entiteit niet toegestaan.';
    const meta = ALLOW.entities[id];
    if (!(meta.actions || []).includes(service)) return 'Actie niet toegestaan voor deze entiteit.';
    if (id.split('.')[0] !== domain) return 'Entiteit past niet bij de dienst.';
  }
  const schema = SERVICE_SCHEMA[service];
  if (!schema) return 'Onbekende dienst.';
  if (service === 'number.set_value') {
    const raw = states.get(ids[0]);
    const a = raw && raw.attributes ? raw.attributes : {};
    const v = data && typeof data.value === 'number' ? data.value : NaN;
    if (!Number.isFinite(v) || typeof a.min !== 'number' || typeof a.max !== 'number' || v < a.min || v > a.max) return 'Waarde voor maaihoogte buiten bereik.';
  }
  const input = data && typeof data === 'object' ? data : {};
  for (const k of Object.keys(input)) {
    if (!(k in schema)) return `Veld "${k}" niet toegestaan.`;
    const rule = schema[k];
    const v = input[k];
    if (rule.bool) { if (typeof v !== 'boolean') return `Waarde voor "${k}" niet toegestaan.`; continue; }
    if (rule.text) {
      if (typeof v !== 'string' || v.trim().length < 1 || v.length > rule.text) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.iso) {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.test(v)) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.date) {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.list) {
      if (!Array.isArray(v) || v.length < 1 || v.length > 12) return `Waarde voor "${k}" niet toegestaan.`;
      if (v.some((x) => typeof x !== 'string' || !ENTITY_IDS.has(x) || !x.startsWith(rule.list + '.'))) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.fromAttr) {
      const raw = states.get(ids[0]);
      const list = raw && raw.attributes ? raw.attributes[rule.fromAttr] : null;
      if (!Array.isArray(list) || !list.includes(v)) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.rgb) {
      if (!Array.isArray(v) || v.length !== 3 || v.some((x) => typeof x !== 'number' || x < 0 || x > 255)) return `Waarde voor "${k}" niet toegestaan.`;
      continue;
    }
    if (rule.enum && !rule.enum.includes(v)) return `Waarde voor "${k}" niet toegestaan.`;
    if (rule.min !== undefined && (typeof v !== 'number' || v < rule.min || v > rule.max)) return `Waarde voor "${k}" buiten bereik.`;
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
  const ids = commandTargets(msg);
  return { entity_id: ids.length === 1 ? ids[0] : ids, data };
}

// ---------- Browser-kant ----------
const publicDir = path.resolve(__dirname, 'public');
// Albumhoes van een mediaspeler: het HA-pad wordt op de server opgehaald met het token; de browser krijgt alleen het beeld.
const artCache = new Map();
// Cover van een zoekresultaat (Spotify-beeldserver); alleen vaste hosts, nooit een willekeurige URL.
const MA_IMG_HOSTS = ['i.scdn.co', 'mosaic.scdn.co'];
function serveMaImage(req, res) {
  const u = new URL(req.url || '/', 'http://x').searchParams.get('u') || '';
  let target = null;
  try { target = new URL(u); } catch { target = null; }
  if (!target || target.protocol !== 'https:' || !MA_IMG_HOSTS.includes(target.hostname)) { res.writeHead(404); return res.end(); }
  const up = require('https').get(target, { timeout: 8000 }, (r) => {
    if (r.statusCode !== 200) { r.resume(); res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': r.headers['content-type'] || 'image/jpeg', 'Cache-Control': 'max-age=86400' });
    r.pipe(res);
  });
  up.on('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); });
  up.on('timeout', () => { up.destroy(); });
}
async function serveMediaArt(req, res) {
  const q = new URL(req.url || '/', 'http://x').searchParams.get('e') || '';
  if (!ENTITY_IDS.has(q) || !q.startsWith('media_player.')) { res.writeHead(404); return res.end(); }
  const raw = states.get(q);
  const pic = raw && raw.attributes && raw.attributes.entity_picture;
  if (typeof pic !== 'string' || !pic.startsWith('/')) { res.writeHead(404); return res.end(); }
  const path = pic.split('?')[0];
  if (!/^\/api\/media_player_proxy\//.test(path)) { res.writeHead(404); return res.end(); }
  const c = artCache.get(q);
  if (c && c.pic === pic && Date.now() - c.at < 60000) return sendImg(res, c);
  try {
    const r = await fetch('http://supervisor/core' + path + (pic.includes('?') ? '?' + pic.split('?')[1].split('&').filter((p) => !/^token=/.test(p)).join('&') : ''), { headers: { Authorization: 'Bearer ' + TOKEN }, signal: AbortSignal.timeout(8000) });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) { res.writeHead(404); return res.end(); }
    const img = { at: Date.now(), buf: Buffer.from(await r.arrayBuffer()), type, pic };
    artCache.set(q, img);
    return sendImg(res, img);
  } catch { res.writeHead(404); return res.end(); }
}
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

// ---------- UniFi Protect-opnames (media-source) — alleen de gekoppelde camera's ----------
// De browser kiest nooit een media-ID: hij vraagt alleen een camera en een tijdstip. De server zoekt de clip,
// haalt de afspeel-URL op en levert die via een eigen route met een kortlevend, willekeurig id.
const REC_ROOT = 'media-source://unifiprotect';
const REC_MAX_NODES = 400;
const REC_MAX_DEPTH = 5;
const REC_WINDOW_MS = 3 * 60 * 1000;      // een clip telt als 'bij het tijdstip' binnen 3 minuten
const REC_TTL_MS = 10 * 60 * 1000;
const recMap = new Map();                 // id -> { url, exp }
const recClipCache = new Map();           // camera -> { at, clips, ok }
function recNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); }
function recSlug(ent) { return recNorm(String(ent).replace(/^camera\./, '').split('_')[0]); }
// Kiest de clip die het dichtst bij het tijdstip t ligt. Titels met datum (JJJJ-MM-DD) worden exact gebruikt;
// zonder datum wordt de dag van t, de dag ervoor en erna geprobeerd. Geen clip binnen het venster = null.
function pickClip(clips, t) {
  let best = null;
  for (const c of clips) {
    const tm = /(\d{1,2})[:.](\d{2})/.exec(c.title || '');
    if (!tm) continue;
    const hh = Number(tm[1]), mi = Number(tm[2]);
    if (hh > 23 || mi > 59) continue;
    const dm = /(\d{4})-(\d{2})-(\d{2})/.exec(c.title || '');
    const bases = dm ? [new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]))] : [-1, 0, 1].map((o) => { const d = new Date(t); d.setDate(d.getDate() + o); return d; });
    for (const b of bases) {
      const cand = new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mi, 0, 0).getTime();
      const diff = Math.abs(cand - t);
      if (diff <= REC_WINDOW_MS && (!best || diff < best.diff)) best = { clip: c, diff };
    }
  }
  return best ? best.clip : null;
}
// Loopt de media-boom af en verzamelt afspeelbare clips van de gevraagde camera (begrensd op diepte en aantal knooppunten).
const REC_CACHE_MS = 5 * 60 * 1000;      // de clipboom wordt 5 minuten onthouden
const REC_CONCURRENCY = 4;               // parallelle browse-aanvragen naar Home Assistant
const recInflight = new Map();           // camera -> lopende zoektocht (voorkomt dubbel zoeken)
// Globale wachtrij: maximaal REC_CONCURRENCY browse-aanvragen tegelijk naar Home Assistant.
let recActive = 0;
const recQueue = [];
function recNext() { if (recActive >= REC_CONCURRENCY || !recQueue.length) return; recActive++; const job = recQueue.shift(); job().finally(() => { recActive--; recNext(); }); }
function recLimit(fn) { return new Promise((resolve, reject) => { recQueue.push(() => fn().then(resolve, reject)); recNext(); }); }
// Eén zoektocht per camera tegelijk; daarna het resultaat uit de cache.
function recFindClips(ent) {
  const cached = recClipCache.get(ent);
  if (cached && Date.now() - cached.at < REC_CACHE_MS) return Promise.resolve(cached);
  if (recInflight.has(ent)) return recInflight.get(ent);
  const p = recWalk(ent).finally(() => recInflight.delete(ent));
  recInflight.set(ent, p);
  return p;
}
async function recWalk(ent) {
  const t0 = Date.now();
  console.log('Opnames zoeken gestart voor ' + ent + ' (kan enkele minuten duren).');
  const slug = recSlug(ent);
  const clips = [];
  let nodes = 0;
  let rootOk = false;
  const expand = async (id, depth, underCam) => {
    if (nodes >= REC_MAX_NODES || depth > REC_MAX_DEPTH) return;
    nodes++;
    const res = await recLimit(() => request({ type: 'media_source/browse_media', media_content_id: id }, 10000));
    if (!res.success || !res.result || !Array.isArray(res.result.children)) return;
    if (depth === 0) rootOk = true;
    const next = [];
    for (const c of res.result.children) {
      if (!c || typeof c.media_content_id !== 'string' || !c.media_content_id.startsWith(REC_ROOT)) continue;
      const match = underCam || recNorm(c.title).includes(slug);
      if (c.can_play && match) clips.push({ id: c.media_content_id, title: String(c.title || '').slice(0, 120) });
      else if (c.can_expand) next.push([c.media_content_id, depth + 1, match]);
    }
    await Promise.all(next.map(([cid, d, m]) => expand(cid, d, m)));
  };
  await expand(REC_ROOT, 0, false);
  const out = { at: Date.now(), clips, ok: rootOk };
  recClipCache.set(ent, out);
  console.log(`Opnames ${ent}: ${nodes} mappen doorzocht, ${clips.length} clips, ${Date.now() - t0} ms, bereikbaar: ${rootOk}`);
  return out;
}
// Welke gevraagde tijdstippen een opname hebben (alleen zoeken; er wordt niets opgehaald of afgespeeld).
async function handleRecordingAvail(client, msg) {
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'recording_avail', cam: msg.cam, ...o })); };
  const ent = Object.prototype.hasOwnProperty.call(CAMERAS, msg.cam) ? CAMERAS[msg.cam] : null;
  if (!ent || !Array.isArray(msg.ts)) return reply({ ok: false, asked: [], avail: [] });
  const asked = msg.ts.filter((t) => typeof t === 'number' && Number.isFinite(t) && Math.abs(Date.now() - t) <= 8 * 24 * 3600e3).slice(0, 80);
  const found = await recFindClips(ent);
  if (!found.ok) return reply({ ok: false, asked, avail: [] });
  reply({ ok: true, asked, avail: asked.filter((t) => pickClip(found.clips, t) !== null) });
}
async function handleRecording(client, msg) {
  const reply = (o) => { if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'recording', cam: msg.cam, t: msg.t, ...o })); };
  const ent = Object.prototype.hasOwnProperty.call(CAMERAS, msg.cam) ? CAMERAS[msg.cam] : null;
  if (!ent) return reply({ error: 'Camera is niet gekoppeld.' });
  const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : NaN;
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 8 * 24 * 3600e3) return reply({ error: 'Ongeldig tijdstip.' });
  const found = await recFindClips(ent);
  if (!found.ok) return reply({ error: 'UniFi-opnames zijn via Home Assistant niet bereikbaar.' });
  const clip = pickClip(found.clips, t);
  if (!clip) return reply({ error: 'Geen opname gevonden voor dit tijdstip.' });
  const r = await request({ type: 'media_source/resolve_media', media_content_id: clip.id }, 15000);
  const url = r.success && r.result && typeof r.result.url === 'string' ? r.result.url : '';
  if (!url.startsWith('/') || url.startsWith('//')) return reply({ error: 'Opname kan niet worden opgehaald.' });
  const id = require('crypto').randomBytes(16).toString('hex');
  const now = Date.now();
  for (const [k, v] of recMap) if (v.exp < now) recMap.delete(k);
  recMap.set(id, { url, exp: now + REC_TTL_MS });
  reply({ id });
}
async function serveRecording(id, req, res) {
  const r = recMap.get(id);
  if (!r || r.exp < Date.now()) { res.writeHead(404); return res.end(); }
  const headers = { Authorization: 'Bearer ' + TOKEN };
  if (typeof req.headers.range === 'string' && req.headers.range.length < 100) headers.Range = req.headers.range;
  try {
    const up = await fetch('http://supervisor/core' + r.url, { headers, signal: AbortSignal.timeout(30000) });
    if (!up.ok && up.status !== 206) { res.writeHead(502); return res.end(); }
    const out = { 'Content-Type': up.headers.get('content-type') || 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    for (const k of ['content-length', 'content-range']) { const v = up.headers.get(k); if (v) out[k] = v; }
    res.writeHead(up.status, out);
    if (!up.body) return res.end();
    require('stream').Readable.fromWeb(up.body).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  }
}

// Lanzarote-weer (0.2.142): Open-Meteo voor Playa Blanca (nabij Casa Corfe): actueel, 14 dagen, UV, zon op/onder, zeetemperatuur. Geen sleutel nodig. 30 minuten gecachet.
const LANZ = { lat: 28.8631, lon: -13.8509 };
let lanzCache = null, lanzAt = 0;
async function fetchLanzWeer() {
  if (lanzCache && Date.now() - lanzAt < 30 * 60e3) return lanzCache;
  const base = 'latitude=' + LANZ.lat + '&longitude=' + LANZ.lon + '&timezone=Atlantic%2FCanary';
  const fu = 'https://api.open-meteo.com/v1/forecast?' + base +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,uv_index' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset&forecast_days=14';
  const mu = 'https://marine-api.open-meteo.com/v1/marine?' + base + '&current=sea_surface_temperature';
  const [fr, mr] = await Promise.all([
    fetch(fu, { signal: AbortSignal.timeout(15000) }),
    fetch(mu, { signal: AbortSignal.timeout(15000) }).catch(() => null),
  ]);
  if (!fr.ok) throw new Error('Open-Meteo ' + fr.status);
  const j = await fr.json();
  let sea = null;
  if (mr && mr.ok) { const mj = await mr.json(); sea = (mj.current || {}).sea_surface_temperature ?? null; }
  lanzCache = { current: Object.assign({}, j.current || {}, { sea_surface_temperature: sea }), daily: j.daily || {}, plaats: 'Playa Blanca' };
  lanzAt = Date.now();
  return lanzCache;
}
const ALLOWED_EXT = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' , '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8' };

function isIngress(req) {
  const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
  return ip === INGRESS_GATEWAY && typeof req.headers['x-ingress-path'] === 'string';
}

// Lokale toegang (scherm zonder Home Assistant-frame). Alleen actief als optie scherm_code is ingevuld.
// Met de code krijgt de browser een cookie met een HMAC van de code; de code zelf staat nergens in de cookie.
const SCHERM_CODE = (() => { try { return String(JSON.parse(fs.readFileSync('/data/options.json', 'utf8')).scherm_code || '').trim(); } catch { return ''; } })();
const SCHERM_HMAC_KEY = 'premium-dashboard-scherm';
const SCHERM_VAL = SCHERM_CODE ? crypto.createHmac('sha256', SCHERM_HMAC_KEY).update(SCHERM_CODE).digest('hex') : '';
const scherm_fails = []; // tijdstippen van mislukte codepogingen
function schermCodeOk(code) {
  if (!SCHERM_CODE || typeof code !== 'string' || code.length > 256) return false;
  const a = crypto.createHmac('sha256', SCHERM_HMAC_KEY).update(code).digest();
  return crypto.timingSafeEqual(a, Buffer.from(SCHERM_VAL, 'hex'));
}
function schermCookieOk(req) {
  if (!SCHERM_VAL) return false;
  const m = /(?:^|;\s*)pd_scherm=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
  if (!m) return false;
  return crypto.timingSafeEqual(Buffer.from(m[1], 'hex'), Buffer.from(SCHERM_VAL, 'hex'));
}
function access(req) {
  if (isIngress(req)) return 'ingress';
  if (schermCookieOk(req)) return 'lan';
  return null;
}
function schermLogin(code, res) {
  if (!SCHERM_CODE) { res.writeHead(403); return res.end('Lokale toegang staat uit: vul optie scherm_code in.'); }
  const now = Date.now();
  while (scherm_fails.length && now - scherm_fails[0] > 10 * 60 * 1000) scherm_fails.shift();
  if (scherm_fails.length >= 10) { res.writeHead(429); return res.end('Te veel pogingen. Probeer het over tien minuten opnieuw.'); }
  if (!schermCodeOk(code)) { scherm_fails.push(now); res.writeHead(403); return res.end('Ongeldige schermcode.'); }
  res.writeHead(302, {
    Location: '/',
    'Set-Cookie': 'pd_scherm=' + SCHERM_VAL + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000',
    'Cache-Control': 'no-store',
  });
  res.end();
}

const server = http.createServer((req, res) => {
  if (!isIngress(req) && (req.url || '').split('?')[0] === '/' && req.method === 'GET') {
    let code = null;
    try { code = new URL(req.url, 'http://localhost').searchParams.get('code'); } catch { code = null; }
    if (code !== null) return schermLogin(code, res);
  }
  if (!access(req)) { res.writeHead(403); return res.end(SCHERM_CODE ? 'Toegang geweigerd. Open de link met de schermcode.' : 'Alleen via Home Assistant (Ingress).'); }
  if ((req.url || '').split('?')[0] === '/media/art') { serveMediaArt(req, res); return; }
  if ((req.url || '').split('?')[0] === '/ma/img') { serveMaImage(req, res); return; }
  const aftPath = /^\/aftel-img\/([^/]+)$/.exec((req.url || '').split('?')[0]);
  if (aftPath) { serveAftelImg(aftPath[1], res); return; }
  const radarPath = /^\/radar\/(\d{1,2})\/(\d{1,3})\/(\d{1,3})\.png$/.exec((req.url || '').split('?')[0]);
  if (radarPath) { serveRadarTile(radarPath[1], radarPath[2], radarPath[3], res); return; }
  const recPath = /^\/recording\/([a-f0-9]{32})\.mp4$/.exec((req.url || '').split('?')[0]);
  if (recPath) { serveRecording(recPath[1], req, res); return; }
  const camMatch = /^\/camera\/([a-z]+)\.jpg$/.exec((req.url || '').split('?')[0]);
  if (camMatch) { serveCamera(camMatch[1], res); return; }
  let urlPath;
  try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (urlPath.includes('\0')) { res.writeHead(400); return res.end(); }
  if (urlPath === '/lanzarote/weer.json') {
    fetchLanzWeer().then((d) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(d)); })
      .catch(() => { res.writeHead(502); res.end(); });
    return;
  }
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
  if (!access(req) || (req.url || '').split('?')[0] !== '/ws') {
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
  console.log('Scherm verbonden (' + browsers.size + ' actief)');
  let tokens = RATE_PER_SEC;
  const refill = setInterval(() => { tokens = RATE_PER_SEC; }, 1000);
  client.send(JSON.stringify({ type: 'snapshot', connected: haReady, states: [...states.values()].map(clean), forecast: forecastCache, agenda: agendaState(), waste: wasteState(), countdowns: aftList().items, rooms: ROOM_INFO, tariffs: TARIFFS, agendaCals: AGENDA_CALS, vehicles: VEH_EXTRA, cameraMelding: CAMERA_MELDING, speakers: SPEAKERS, garden: GARDEN_EXTRA, roles: ROLES, version: APP_VERSION }));
  client.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'history') { handleHistory(client, msg); return; }
    if (msg.type === 'stats') { handleStats(client, msg); return; }
    if (msg.type === 'agenda_range') { handleAgendaRange(client, msg); return; }
    if (msg.type === 'browse') { handleBrowse(client, msg); return; }
    if (msg.type === 'ma_search') { handleMaSearch(client, msg); return; }
    if (msg.type === 'ma_play') { handleMaPlay(client, msg); return; }
  if (msg.type === 'countdown_get') { client.send(JSON.stringify(aftPublic())); return; }
  if (msg.type === 'kosten_req') { handleKosten(client); return; }
  if (msg.type === 'tarieven_get') { handleTarievenGet(client); return; }
  if (msg.type === 'energie_uur') { handleEnergieUur(client); return; }
  if (msg.type === 'tarieven_set') { handleTarievenSet(client, msg); return; }
  if (msg.type && msg.type.startsWith('countdown_')) { handleCountdownMsg(client, msg).catch((e) => console.error('Aftelling mislukt: ' + (e && e.message ? e.message : e))); return; }
  if (msg.type === 'agenda_year') { sendAgendaYear(client).catch((e) => console.error('Agenda-jaar mislukt: ' + (e && e.message ? e.message : e))); return; }
  if (msg.type === 'weather_req') { sendWeatherDetail(client).catch((e) => console.error('Weerdetail mislukt: ' + (e && e.message ? e.message : e))); return; }
  if (msg.type === 'recording_avail') { handleRecordingAvail(client, msg).catch((e) => console.error('Opnamecontrole mislukt: ' + (e && e.message ? e.message : e))); return; }
  if (msg.type === 'recording') { handleRecording(client, msg).catch((e) => console.error('Opname ophalen mislukt: ' + (e && e.message ? e.message : e))); return; }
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
