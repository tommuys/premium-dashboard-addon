// Instellingen (fase 9) en slimme meldingen (fase 10). Geen innerHTML; alles blijft lokaal op dit scherm (localStorage).
// Geen schrijfacties naar Home Assistant, geen tokens. Meldingen zijn kleine, wegklikbare berichten zonder geluid.
'use strict';

const SET_KEY = 'pd.instellingen';
const SET_TILES = [
  ['weather', 'Weer'], ['clim-beneden', 'Klimaat beneden'], ['clim-boven', 'Klimaat boven'], ['door', 'Videodeurbel'],
  ['cars', "Auto's"], ['energy', 'Energie'], ['quick', 'Snelacties'], ['agenda', 'Agenda'], ['waste', 'Afvalkalender'], ['mower', 'Tuinrobot']
];
const SET_PROFIELEN = { dag: ['Dag', 0], avond: ['Avond', 0.3], nacht: ['Nacht', 0.55] };
const SET_MELD = [
  ['pakket', 'Pakket bij de voordeur', 'Gedetecteerd door de videodeurbel.'],
  ['persoon', 'Persoon bij de voordeur', 'Gedetecteerd door de videodeurbel.'],
  ['afval', 'Afvalophaling morgen', 'Herinnering op de avond ervoor.'],
  ['vorst', 'Vorst verwacht morgen', 'Minimumtemperatuur morgen 0 °C of lager (tuin).'],
  ['storing', 'Storing tuinrobot', 'Altijd direct, ook in de stille uren.']
];
const SET_DEFAULT = {
  tegels: {}, menuVolgorde: null, profiel: 'dag', stil: true,
  meldingen: { pakket: true, persoon: true, afval: true, vorst: true, storing: true }
};
const SET_FIXED_LAST = 'Instellingen';

let settingsCache = null;
function settings() {
  if (settingsCache) return settingsCache;
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SET_KEY) || '{}') || {}; } catch (e) { s = {}; }
  settingsCache = Object.assign({}, SET_DEFAULT, s, {
    meldingen: Object.assign({}, SET_DEFAULT.meldingen, s.meldingen || {}),
    tegels: Object.assign({}, s.tegels || {})
  });
  return settingsCache;
}
function saveSettings() {
  try { localStorage.setItem(SET_KEY, JSON.stringify(settingsCache)); } catch (e) { /* opslaan niet beschikbaar: geldt voor deze sessie */ }
}

// ---------- Overzicht: zichtbare tegels en schermprofiel ----------
function applyTiles() {
  const s = settings();
  for (const [id] of SET_TILES) {
    const node = document.getElementById(id);
    if (node) node.classList.toggle('tile-off', s.tegels[id] === false);
  }
}
function applyProfile() {
  const d = document.getElementById('dimmer');
  if (!d) return;
  const p = SET_PROFIELEN[settings().profiel] || SET_PROFIELEN.dag;
  d.style.opacity = String(p[1]);
}

// ---------- Menuvolgorde ----------
function orderedNav() {
  const order = settings().menuVolgorde;
  const fixed = NAV.find((n) => n[1] === SET_FIXED_LAST);
  const rest = NAV.filter((n) => n !== fixed);
  if (Array.isArray(order)) {
    rest.sort((a, b) => {
      const ia = order.indexOf(a[1]), ib = order.indexOf(b[1]);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
  }
  return fixed ? rest.concat([fixed]) : rest;
}
function moveNav(label, dir) {
  const s = settings();
  const names = orderedNav().map((n) => n[1]).filter((n) => n !== SET_FIXED_LAST);
  const i = names.indexOf(label), j = i + dir;
  if (i < 0 || j < 0 || j >= names.length) return;
  [names[i], names[j]] = [names[j], names[i]];
  s.menuVolgorde = names;
  saveSettings();
  document.getElementById('nav').replaceChildren();
  buildNav();
  showPage(currentPage);
  renderSettings();
}

// ---------- Slimme meldingen (fase 10) ----------
let notifyStart = 0;
const notifyPrev = {};
const notifyKeys = new Set();
const notifyLog = [];
let toastTimer = null;

function nowOn(id) { const s = st(id); return !!s && s.state === 'on'; }
function isQuiet(d) { const h = d.getHours(); return h >= 23 || h < 8; }
function dayKeyOffset(n) { const d = new Date(); return calDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }

function fireNotice(kind, title, text, urgent) {
  const s = settings();
  if (!s.meldingen[kind]) return;
  const now = new Date();
  notifyLog.unshift({ t: now, title, text });
  if (notifyLog.length > 20) notifyLog.length = 20;
  if (!urgent && s.stil && isQuiet(now)) { if (currentPage === 'settings') renderSettings(); return; }
  showToast(title, text);
  if (currentPage === 'settings') renderSettings();
}

// Meldt alleen de overgang naar 'waar' (niet elke render): voorkomt herhaling.
function edgeNotice(kind, cond, warm, title, text, urgent) {
  const was = !!notifyPrev[kind];
  notifyPrev[kind] = cond;
  if (cond && !was && !warm) fireNotice(kind, title, text, urgent);
}

function checkNotifications() {
  if (!states.size) return;
  if (!notifyStart) notifyStart = Date.now();
  const warm = Date.now() - notifyStart < 15000; // na het laden niets melden voor bestaande situaties
  edgeNotice('pakket', nowOn('binary_sensor.deurbel_pakketdetectie'), warm, 'Pakket gedetecteerd', 'Bij de voordeur.', false);
  edgeNotice('persoon', nowOn('binary_sensor.deurbel_persoon_gedetecteerd'), warm, 'Persoon bij de voordeur', 'Gedetecteerd door de videodeurbel.', false);
  const fout = garden && garden['tuin.fout'] ? nowOn(garden['tuin.fout']) : false;
  const mow = st(E.mower);
  edgeNotice('storing', fout || (!!mow && mow.state === 'error'), warm, 'Storing tuinrobot', 'Controleer de grasrobot.', true);

  const tomorrow = dayKeyOffset(1);
  if (waste.configured && Array.isArray(waste.events)) {
    const types = [...new Set(waste.events.filter((e) => e.date === tomorrow).map((e) => e.type))];
    const key = 'afval|' + tomorrow;
    if (types.length && !notifyKeys.has(key)) {
      notifyKeys.add(key);
      if (!warm) fireNotice('afval', 'Afvalophaling morgen', types.map((t) => WASTE_LABEL[t] || t).join(', ') + ' aan de straat.', false);
    }
  }
  const wx = gardenWeather();
  if (wx.d1 && wx.d1.templow !== null && wx.d1.templow !== undefined && wx.d1.templow <= 0) {
    const key = 'vorst|' + tomorrow;
    if (!notifyKeys.has(key)) {
      notifyKeys.add(key);
      if (!warm) fireNotice('vorst', 'Vorst verwacht morgen', 'Minimum ' + Math.round(wx.d1.templow) + ' °C. Bescherm tuin en planten.', false);
    }
  }
}

let toastBound = false;
function showToast(title, text) {
  const box = document.getElementById('notify');
  if (!box) return;
  box.replaceChildren();
  box.appendChild(el('div', 'nt-title', title));
  box.appendChild(el('div', 'nt-text', text));
  box.hidden = false;
  if (!toastBound) { box.addEventListener('click', hideToast); toastBound = true; }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 12000);
}
function hideToast() { const box = document.getElementById('notify'); if (box) box.hidden = true; }

// ---------- Instellingenpagina ----------
function setCard(title, sub) {
  const c = el('section', 'card set-card');
  const h = el('div', 'set-h');
  h.appendChild(el('div', 'set-title', title));
  if (sub) h.appendChild(el('div', 'set-sub', sub));
  c.appendChild(h);
  return c;
}
function toggleBtn(label, on, onPick) {
  const b = el('button', 'set-tog' + (on ? ' on' : ''));
  b.type = 'button';
  b.appendChild(el('span', 'set-tog-dot'));
  b.appendChild(el('span', null, label));
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.addEventListener('click', () => onPick(!on));
  return b;
}
function fmtLogTime(d) { return d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }); }

function renderSettings() {
  const box = document.getElementById('settingspage');
  if (!box) return;
  box.replaceChildren();
  const s = settings();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title');
  t.appendChild(el('h2', null, 'Instellingen'));
  t.appendChild(el('div', 'lp-sub', 'Voorkeuren van dit scherm. Opgeslagen op dit apparaat.'));
  head.appendChild(t);
  box.appendChild(head);

  // Rij 1: tegels en menuvolgorde
  const row1 = el('div', 'set-row');
  const c1 = setCard('Tegels op het overzicht', 'Uitgeschakelde tegels verdwijnen; de overige blijven op hun plek.');
  const tg = el('div', 'set-grid');
  for (const [id, label] of SET_TILES) {
    tg.appendChild(toggleBtn(label, s.tegels[id] !== false, (on) => { s.tegels[id] = on; saveSettings(); applyTiles(); renderSettings(); }));
  }
  c1.appendChild(tg);
  row1.appendChild(c1);

  const c2 = setCard('Volgorde van het menu', 'Instellingen blijft onderaan.');
  const list = el('div', 'set-list two');
  const names = orderedNav().map((n) => n[1]).filter((n) => n !== SET_FIXED_LAST);
  names.forEach((name, i) => {
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-name', name));
    const up = el('button', 'set-mv', '↑'); up.type = 'button'; up.setAttribute('aria-label', name + ' omhoog');
    const dn = el('button', 'set-mv', '↓'); dn.type = 'button'; dn.setAttribute('aria-label', name + ' omlaag');
    up.disabled = i === 0; dn.disabled = i === names.length - 1;
    up.addEventListener('click', () => moveNav(name, -1));
    dn.addEventListener('click', () => moveNav(name, 1));
    r.appendChild(up); r.appendChild(dn);
    list.appendChild(r);
  });
  c2.appendChild(list);
  row1.appendChild(c2);
  box.appendChild(row1);

  // Rij 2: profiel, meldingen, logboek
  const row2 = el('div', 'set-row');
  const c3 = setCard('Schermprofiel', 'Dimt het scherm. Nacht is het donkerst.');
  c3.appendChild(segmented(Object.keys(SET_PROFIELEN).map((k) => [k, SET_PROFIELEN[k][0]]), s.profiel, (v) => { s.profiel = v; saveSettings(); applyProfile(); renderSettings(); }, 'Schermprofiel'));
  row2.appendChild(c3);

  const c4 = setCard('Slimme meldingen', 'Kleine berichten rechtsonder. Geen geluid; tik om te sluiten.');
  const ml = el('div', 'set-list');
  for (const [kind, label, hint] of SET_MELD) {
    const r = el('div', 'set-item');
    const tx = el('div', 'set-name');
    tx.appendChild(el('div', null, label));
    tx.appendChild(el('div', 'set-hint', hint));
    r.appendChild(tx);
    r.appendChild(toggleBtn('Aan', s.meldingen[kind] !== false, (on) => { s.meldingen[kind] = on; saveSettings(); renderSettings(); }));
    ml.appendChild(r);
  }
  c4.appendChild(ml);
  c4.appendChild(toggleBtn('Stil tussen 23:00 en 08:00', !!s.stil, (on) => { s.stil = on; saveSettings(); renderSettings(); }));
  row2.appendChild(c4);

  const c5 = setCard('Laatste meldingen', null);
  if (!notifyLog.length) c5.appendChild(el('div', 'set-hint', 'Nog geen meldingen in deze sessie.'));
  for (const n of notifyLog.slice(0, 8)) {
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-time', fmtLogTime(n.t)));
    const tx = el('div', 'set-name');
    tx.appendChild(el('div', null, n.title));
    tx.appendChild(el('div', 'set-hint', n.text));
    r.appendChild(tx);
    c5.appendChild(r);
  }
  row2.appendChild(c5);
  box.appendChild(row2);

  // Beheer
  const c6 = setCard('Beheer', null);
  c6.appendChild(el('p', 'set-hint', 'Deze voorkeuren gelden voor dit scherm. Add-on-opties beheer je in Home Assistant; wijzigingen daar vragen een herstart van de add-on.'));
  const reset = el('button', 'lp-chip', 'Standaard herstellen'); reset.type = 'button';
  reset.addEventListener('click', () => askConfirm('Standaard herstellen?', 'Tegels, menuvolgorde, schermprofiel en meldingen gaan terug naar de standaardwaarden.', () => {
    try { localStorage.removeItem(SET_KEY); } catch (e) { /* niets te verwijderen */ }
    settingsCache = null;
    document.getElementById('nav').replaceChildren();
    buildNav();
    showPage(currentPage);
    applyTiles();
    applyProfile();
    renderSettings();
  }));
  c6.appendChild(reset);
  box.appendChild(c6);
}

// Schermprofiel direct toepassen bij het laden (het dimmer-element staat al in de pagina).
applyProfile();
