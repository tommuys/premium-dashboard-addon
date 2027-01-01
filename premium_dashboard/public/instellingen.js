// Instellingen (fase 9) en slimme meldingen (fase 10). Geen innerHTML; alles blijft lokaal op dit scherm (localStorage).
// Geen schrijfacties naar Home Assistant, geen tokens. Meldingen zijn kleine, wegklikbare berichten zonder geluid.
'use strict';

const SET_KEY = 'pd.instellingen';
const SET_TILES = [
  ['weather', 'Weer'], ['kosten-home', 'Energiekosten'], ['door', 'Videodeurbel'],
  ['cars', "Auto's"], ['binnen-temp', 'Binnentemperatuur'], ['energy', 'Energie'], ['quick', 'Snelacties'], ['agenda', 'Agenda'], ['waste', 'Afvalkalender'], ['mower', 'Tuinrobot']
];
const SET_PROFIELEN = { dag: ['Dag', 0], avond: ['Avond', 0.3], nacht: ['Nacht', 0.55], auto: ['Automatisch', 0] };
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
let aftelKind = 'gebeurtenis'; // keuze soort aftelling, blijft bewaard tussen herteken

let settingsCache = null;
function settings() {
  if (settingsCache) return settingsCache;
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SET_KEY) || '{}') || {}; } catch (e) { s = {}; }
  settingsCache = Object.assign({}, SET_DEFAULT, s, {
    meldingen: Object.assign({}, SET_DEFAULT.meldingen, s.meldingen || {}),
    tegels: Object.assign({}, s.tegels || {})
  });
  // 0.2.173: Boodschappenlijst is vervangen door De Sterrenpot; die neemt de plaats in het menu over (en wordt nooit verborgen overgenomen).
  let gemigreerd = false;
  if (Array.isArray(settingsCache.menuVolgorde) && settingsCache.menuVolgorde.includes('Boodschappenlijst')) {
    settingsCache.menuVolgorde = settingsCache.menuVolgorde.map((n) => (n === 'Boodschappenlijst' ? 'De Sterrenpot' : n));
    gemigreerd = true;
  }
  if (Array.isArray(settingsCache.menuVerborgen) && settingsCache.menuVerborgen.includes('Boodschappenlijst')) {
    settingsCache.menuVerborgen = settingsCache.menuVerborgen.filter((n) => n !== 'Boodschappenlijst');
    gemigreerd = true;
  }
  if (gemigreerd) saveSettings();
  return settingsCache;
}
function saveSettings() {
  try { localStorage.setItem(SET_KEY, JSON.stringify(settingsCache)); } catch (e) { /* opslaan niet beschikbaar: geldt voor deze sessie */ }
}

// ---------- Overzicht: zichtbare tegels en schermprofiel ----------
const RIGHT_TILES = [['agenda', 'Gezinsagenda'], ['waste', 'Afvalkalender'], ['mower', 'Grasrobot']];
function applyTiles() {
  const s = settings();
  // Volgorde van de rechterkolom (stapel): alleen binnen die kolom.
  const ord = Array.isArray(s.rechtsVolgorde) ? s.rechtsVolgorde : RIGHT_TILES.map((t) => t[0]);
  ord.forEach((id, i) => { const n = document.getElementById(id); if (n) n.style.order = String(i); });
  for (const [id] of SET_TILES) {
    const node = document.getElementById(id);
    if (node) node.classList.toggle('tile-off', s.tegels[id] === false);
  }
}
// Automatisch: dag 07–19, avond 19–23, nacht 23–07 (lokale tijd).
function profileOpacity(p) {
  if (p === 'auto') { const h = new Date().getHours(); return h >= 23 || h < 7 ? 0.55 : h >= 19 ? 0.3 : 0; }
  return (SET_PROFIELEN[p] || SET_PROFIELEN.dag)[1];
}
function applyProfile() {
  const d = document.getElementById('dimmer');
  if (!d) return;
  d.style.opacity = String(profileOpacity(settings().profiel));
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
  const hid = settings().menuVerborgen || [];
  const all = fixed ? rest.concat([fixed]) : rest;
  return all.filter((n) => n[1] === SET_FIXED_LAST || !hid.includes(n[1]));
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
  if (pinMode) { renderPinPad(box); return; }
  if (pinInfo() && !settingsUnlocked) { pinMode = 'unlock'; renderPinPad(box); return; }
  box.replaceChildren();
  box.classList.toggle('dg-pagina', settingsCat === 'diagnostiek');   // enkel Diagnostiek: kaarten niet samendrukken, pagina scrolt
  if (!settingsCat) { renderHub(box); return; }
  if (settingsCat === 'diagnostiek') { renderDiag(box); return; }
  if (settingsCat === 'sterren') { renderSterCfg(box); return; }
  const s = settings();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title');
  t.appendChild(el('h2', null, 'Instellingen'));
  t.appendChild(el('div', 'lp-sub', 'Voorkeuren van dit scherm. Opgeslagen op dit apparaat.'));
  head.appendChild(t);
  box.appendChild(head);

  if (settingsCat) { const bk = el('button', 'lp-chip', '← Configuratiecentrum'); bk.type = 'button'; bk.addEventListener('click', () => { settingsCat = null; renderSettings(); }); box.appendChild(bk); }
  if (settingsCat === 'energie') box.appendChild(tariefCard());
  // Rij 1: tegels en menuvolgorde
  const row1 = el('div', 'set-row');
  const c1 = setCard('Tegels op het overzicht', 'Uitgeschakelde tegels verdwijnen; de overige blijven op hun plek.');
  const tg = el('div', 'set-grid');
  for (const [id, label] of SET_TILES) {
    tg.appendChild(toggleBtn(label, s.tegels[id] !== false, (on) => { s.tegels[id] = on; saveSettings(); applyTiles(); renderSettings(); }));
  }
  c1.appendChild(tg);
  // Snelacties: kies maximaal drie lampen uit de lampen die al op de allowlist staan.
  c1.appendChild(el('div', 'set-sub', 'Snelacties (kies maximaal 3 lampen of scènes)'));
  const sg = el('div', 'set-grid');
  const pickedNow = quickPicks().map((p) => p.id);
  for (const id of lightIds().concat(sceneIds())) {
    const on = pickedNow.includes(id);
    sg.appendChild(toggleBtn(nameOf(id), on, (want) => {
      const cur = quickPicks().map((p) => p.id);
      let next = want ? cur.concat([id]) : cur.filter((x) => x !== id);
      if (want && cur.length >= 3) { showToast('Maximaal 3 snelacties', 'Zet eerst een andere snelactie uit.'); return; }
      s.snelLichten = [...new Set(next)];
      saveSettings(); renderQuick(); renderSettings();
    }));
  }
  c1.appendChild(sg);
  // Benamingen van lampen (alleen op dit scherm; leeg = standaardnaam).
  c1.appendChild(el('div', 'set-sub', 'Benamingen lampen (leeg laten = standaardnaam)'));
  const nl = el('div', 'set-list');
  for (const id of lightIds()) {
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-name', nameOf(id)));
    const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 40; inp.className = 'set-input';
    inp.value = (s.namen && s.namen[id]) || ''; inp.placeholder = 'Standaardnaam';
    inp.setAttribute('aria-label', 'Nieuwe naam voor ' + nameOf(id));
    inp.addEventListener('change', () => {
      s.namen = s.namen || {};
      const v = inp.value.trim();
      if (v) s.namen[id] = v; else delete s.namen[id];
      saveSettings(); renderQuick(); renderSettings();
    });
    r.appendChild(inp); nl.appendChild(r);
  }
  c1.appendChild(nl);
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
  c3.appendChild(el('div', 'set-sub', 'Terug naar overzicht na inactiviteit'));
  c3.appendChild(segmented([[0, 'Uit'], [2, '2 min'], [5, '5 min'], [10, '10 min']], s.autoHome || 0, (v) => { s.autoHome = v; saveSettings(); renderSettings(); }, 'Terug naar overzicht'));
  c3.appendChild(el('div', 'set-sub', 'Screensaver met klok na inactiviteit'));
  c3.appendChild(segmented([[0, 'Uit'], [5, '5 min'], [10, '10 min'], [15, '15 min']], s.screensaverMin || 0, (v) => { s.screensaverMin = v; saveSettings(); renderSettings(); }, 'Screensaver'));
  c3.appendChild(el('div', 'set-sub', 'Menu-items tonen'));
  const mg = el('div', 'set-grid');
  for (const n of NAV) {
    const label = n[1];
    if (label === SET_FIXED_LAST) continue;
    mg.appendChild(toggleBtn(label, !(s.menuVerborgen || []).includes(label), (on) => {
      const h = new Set(s.menuVerborgen || []); if (on) h.delete(label); else h.add(label);
      s.menuVerborgen = [...h]; saveSettings();
      document.getElementById('nav').replaceChildren(); buildNav(); showPage(currentPage); renderSettings();
    }));
  }
  c3.appendChild(mg);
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

  // Sfeermodi: per modus de scènes kiezen (uit de scènes die Home Assistant aanbiedt). Leeg = standaard.
  const row3 = el('div', 'set-row');
  const cs = setCard('Sfeermodi (scènes)', 'Kies per modus welke scènes worden geactiveerd. Geen keuze = standaard.');
  for (const m of SFEER_MODI) {
    cs.appendChild(el('div', 'set-sub', m.name));
    const g = el('div', 'set-grid');
    const cur = sfeerScenes(m);
    for (const id of sceneIds()) {
      g.appendChild(toggleBtn(nameOf(id), cur.includes(id), (want) => {
        s.sfeer = s.sfeer || {};
        let list = sfeerScenes(m).filter((x) => x !== id);
        if (want) list = list.concat([id]);
        s.sfeer[m.name] = list;
        saveSettings(); renderSettings();
      }));
    }
    cs.appendChild(g);
  }
  row3.appendChild(cs);
  box.appendChild(row3);
  // Voertuigbediening: per gekoppelde bediening zichtbaar of verborgen (de koppeling zelf gebeurt in de serveropties).
  const rowB = el('div', 'set-row');
  const cb = setCard('Voertuigbediening', 'Toon of verberg de bedieningen die in de serveropties zijn gekoppeld.');
  const bed = [['klimaat', 'Klimaat vooraf starten'], ['slot', 'Vergrendelen']];
  const bedGrid = el('div', 'set-grid');
  for (const [key, label] of bed) {
    bedGrid.appendChild(toggleBtn(label, bedienOn(key), (on) => { s.bediening = s.bediening || {}; s.bediening[key] = on; saveSettings(); renderSettings(); }));
  }
  cb.appendChild(bedGrid);
  rowB.appendChild(cb);
  box.appendChild(rowB);
  // Volgorde rechterkolom: pijltjes verplaatsen een tegel binnen de kolom.
  const cv = setCard('Volgorde rechterkolom', 'Gezinsagenda, afvalkalender en grasrobot staan onder elkaar.');
  const vOrd = Array.isArray(s.rechtsVolgorde) ? s.rechtsVolgorde.slice() : RIGHT_TILES.map((t) => t[0]);
  vOrd.forEach((id, i) => {
    const label = (RIGHT_TILES.find((t) => t[0] === id) || [0, id])[1];
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-name', label));
    const up = el('button', 'set-mv', '↑'); up.type = 'button'; up.disabled = i === 0;
    const dn = el('button', 'set-mv', '↓'); dn.type = 'button'; dn.disabled = i === vOrd.length - 1;
    const move = (d) => { const o = vOrd.slice(); const j = i + d; [o[i], o[j]] = [o[j], o[i]]; s.rechtsVolgorde = o; saveSettings(); applyTiles(); renderSettings(); };
    up.addEventListener('click', () => move(-1)); dn.addEventListener('click', () => move(1));
    r.appendChild(up); r.appendChild(dn); cv.appendChild(r);
  });
  rowB.appendChild(cv);
  // Iconen per kamer (op dit scherm).
  const ci = setCard('Iconen kamers', 'Kies per kamer een icoon voor de verlichtingspagina.');
  for (const rm of roomsList()) {
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-name', rm.room));
    const row = el('div', 'cl-seg');
    for (const ic of ROOM_ICON_CHOICES) {
      const b = el('button', 'cl-segb' + (roomIconFor(rm.room) === ic ? ' on' : ''));
      b.type = 'button'; b.setAttribute('aria-label', 'Icoon ' + ic + ' voor ' + rm.room);
      b.appendChild(icon(ic));
      b.addEventListener('click', () => { s.kamerIconen = s.kamerIconen || {}; s.kamerIconen[rm.room] = ic; saveSettings(); renderSettings(); });
      row.appendChild(b);
    }
    r.appendChild(row); ci.appendChild(r);
  }
  if (!roomsList().length) ci.appendChild(el('div', 'set-hint', 'Nog geen kamers beschikbaar.'));
  rowB.appendChild(ci);
  // Aftelkalenders: eigen aftellingen toevoegen en verwijderen (op dit scherm). Serveropties blijven zichtbaar.
  const rowA = el('div', 'set-row');
  const ca = setCard('Aftelkalenders', 'Aftellingen beheer je op het tabblad Aftellen.');
  ca.appendChild(el('div', 'set-hint', 'Eigen aftellingen, afspraken uit de agenda, uitlichten en vastpinnen staan op het tabblad Aftellen. Serveropties blijven in Home Assistant.'));
  rowA.appendChild(ca);
  box.appendChild(rowA);
  // Ruimte-indeling: per lamp de kamer en verdieping (op dit scherm; leeg = standaard uit de serveropties).
  const row4 = el('div', 'set-row');
  const cr = setCard('Ruimte-indeling', 'Kies per lamp de kamer en de verdieping. Geen keuze = standaard.');
  for (const id of allLightIds()) {
    const r = el('div', 'set-item');
    const cur = (s.kamers && s.kamers[id]) || {};
    const hidden = (s.verborgenLampen || []).includes(id);
    r.appendChild(el('span', 'set-name', nameOf(id) + (hidden ? ' (verborgen)' : '')));
    const vb = el('button', 'lp-chip', hidden ? 'Tonen' : 'Verbergen'); vb.type = 'button';
    vb.addEventListener('click', () => { const h = new Set(s.verborgenLampen || []); if (hidden) h.delete(id); else h.add(id); s.verborgenLampen = [...h]; saveSettings(); renderSettings(); if (currentPage === 'lights') renderLights(); });
    r.appendChild(vb);
    const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 30; inp.className = 'set-input';
    inp.value = cur.room || roomInfo(id).room || ''; inp.placeholder = 'Kamer';
    inp.setAttribute('aria-label', 'Kamer voor ' + nameOf(id));
    inp.addEventListener('change', () => {
      s.kamers = s.kamers || {};
      const v = inp.value.trim();
      s.kamers[id] = { room: v || roomInfo(id).room, floor: (s.kamers[id] && s.kamers[id].floor) || roomInfo(id).floor };
      saveSettings(); renderSettings();
    });
    r.appendChild(inp);
    r.appendChild(segmented([['Beneden', 'Beneden'], ['Boven', 'Boven'], ['Buiten', 'Buiten'], ['Overige', 'Overige']], cur.floor || roomInfo(id).floor, (f) => {
      s.kamers = s.kamers || {};
      s.kamers[id] = { room: (s.kamers[id] && s.kamers[id].room) || roomInfo(id).room, floor: f };
      saveSettings(); renderSettings();
    }, 'Verdieping'));
    cr.appendChild(r);
  }
  row4.appendChild(cr);
  // Volgorde van de ruimtes op de verlichtingspagina (↑ ↓).
  const cvr = setCard('Volgorde ruimtes', 'Zo staan de ruimtes op de verlichtingspagina.');
  const rnames = roomsList().map((r) => r.room);
  rnames.forEach((name, i) => {
    const r = el('div', 'set-item');
    r.appendChild(el('span', 'set-name', name));
    const up = el('button', 'set-mv', '↑'); up.type = 'button'; up.disabled = i === 0;
    const dn = el('button', 'set-mv', '↓'); dn.type = 'button'; dn.disabled = i === rnames.length - 1;
    const move = (d) => { const o = rnames.slice(); const j = i + d; [o[i], o[j]] = [o[j], o[i]]; s.ruimteVolgorde = o; saveSettings(); renderSettings(); if (currentPage === 'lights') renderLights(); };
    up.addEventListener('click', () => move(-1)); dn.addEventListener('click', () => move(1));
    r.appendChild(up); r.appendChild(dn); cvr.appendChild(r);
  });
  if (!rnames.length) cvr.appendChild(el('div', 'set-hint', 'Nog geen ruimtes beschikbaar.'));
  row4.appendChild(cvr);
  box.appendChild(row4);
  // Nieuwe onderdelen per categorie
  const cMu = setCard('Muziek', 'Standaardspeler en bronnen. Favorieten kies je via bladeren op de muziekpagina.');
  cMu.appendChild(el('div', 'set-sub', 'Standaardspeler (opent op de muziekpagina)'));
  cMu.appendChild(segmented(speakerList().map((sp) => [sp.id, sp.room]), s.standaardSpeler || musicSel, (v) => { s.standaardSpeler = v; saveSettings(); musicSel = v; renderSettings(); }, 'Standaardspeler'));
  cMu.appendChild(el('div', 'set-hint', 'Bronnen per speaker: TV, Radio en Spotify, zoals de speaker ze aanbiedt.'));
  box.appendChild(cMu);
  const cAg = setCard('Agenda', 'Centraal: gelden voor alle schermen.');
  cAg.appendChild(el('div', 'set-hint', 'Zichtbare kalenders: ' + (agendaCals.length ? agendaCals.map((c) => calName(c)).join(', ') : 'nog geen (serveropties: agenda_calendars).')));
  cAg.appendChild(el('div', 'set-hint', 'Verjaardagen komen van het tabblad Aftellen.'));
  cAg.appendChild(el('div', 'set-hint', 'Afspraken wijzigen en verwijderen: niet beschikbaar via de agendakoppeling.'));
  box.appendChild(cAg);
  const cVo = setCard('Voertuigen', 'Centraal: gelden voor alle schermen.');
  cVo.appendChild(el('div', 'set-hint', 'Zichtbare gegevens: batterij, actieradius, laadstatus, laadvermogen, kabel, kilometerstand en deuren (waar gekoppeld).'));
  cVo.appendChild(el('div', 'set-hint', 'Laadpaal: status en sessies op de voertuigpagina. Laadvergoedingen volgen met de tarieven.'));
  box.appendChild(cVo);
  const cSc = setCard('Kioskmodus', 'Fully Kiosk Browser: pas als het scherm er is.');
  cSc.appendChild(el('div', 'set-hint', 'Helderheid, wekken bij aanbellen en kioskmodus worden met Fully Kiosk ingesteld, nadat het scherm is geïnstalleerd.'));
  box.appendChild(cSc);
  const cSy = setCard('Systeem', 'Centraal: gelden voor alle schermen.');
  cSy.appendChild(el('div', 'set-hint', 'Versie: ' + (appVersion || '–') + ' · Verbinding met Home Assistant: ' + (connected === true ? 'verbonden' : connected === false ? 'verbroken' : 'verbinden…')));
  const roleKeys = ['bmw_battery', 'bmw_range', 'bmw_charge_status', 'bmw_plug', 'bmw_charge_limit', 'bmw_km'];
  const missing = roleKeys.filter((k) => !roles[k]);
  cSy.appendChild(el('div', 'set-hint', 'Koppelingen: ' + (missing.length ? 'ontbreekt nog ' + missing.join(', ') : 'alle BMW-koppelingen ingesteld') + '.'));
  for (const [lab, ent] of [['Maaitijd (statistiek)', E.mowerTotal], ['Volgende maaibeurt', E.mowerNext], ['Gebruiksduur maaimes', E.mowerUse], ['Storingssensor', E.mowerFault], ['Maaihoogte', E.mowerHeight]]) {
    const s = st(ent);
    cSy.appendChild(el('div', 'set-hint', 'Tuin · ' + lab + ': ' + (s && !unavailable(s) ? 'gekoppeld' : 'niet beschikbaar')));
  }
  cSy.appendChild(el('div', 'set-hint', 'Tuin · Regenmeter (recente neerslag): niet gekoppeld; de maaigeschiktheid gebruikt alleen de verwachting.'));
  cSy.appendChild(el('div', 'set-hint', 'Diagnostiek: ' + states.size + ' entiteiten in het dashboard. CPU- en RAM-gebruik zijn niet beschikbaar in het dashboard; zie Home Assistant.'));
  box.appendChild(cSy);
  // Beheer
  const c6 = setCard('Beheer', null);
  c6.appendChild(el('p', 'set-hint', 'Deze voorkeuren gelden voor dit scherm. Add-on-opties beheer je in Home Assistant; wijzigingen daar vragen een herstart van de add-on.'));
  const reset = el('button', 'lp-chip', 'Standaard herstellen'); reset.type = 'button';
  const info = el('div', 'set-info');
  info.appendChild(el('div', 'set-hint', 'Versie: ' + (appVersion || '–')));
  info.appendChild(el('div', 'set-hint', 'Verbinding met Home Assistant: ' + (connected === true ? 'verbonden' : connected === false ? 'verbroken' : 'verbinden…')));
  info.appendChild(el('div', 'set-hint', 'Voertuigen: bedieningen en extra gegevens staan in de serveropties (voertuig_entiteiten).'));
  info.appendChild(el('div', 'set-hint', 'Gezinsagenda: nieuwe afspraken aanmaken werkt. Wijzigen en verwijderen zijn via de agendakoppeling nog niet beschikbaar (Home Assistant biedt daarvoor geen dienst aan).'));
  c6.appendChild(info);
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
  const pinRow = el('div', 'set-pinrow');
  if (!pinInfo()) {
    const ps = el('button', 'lp-chip on', 'Pincode instellen'); ps.type = 'button'; ps.addEventListener('click', startPinSetup); pinRow.appendChild(ps);
  } else {
    const pc = el('button', 'lp-chip', 'Pincode wijzigen'); pc.type = 'button'; pc.addEventListener('click', () => { pinBuf = ''; pinErr = ''; pinMode = 'verify-change'; renderSettings(); }); pinRow.appendChild(pc);
    const pr = el('button', 'lp-chip', 'Pincode verwijderen'); pr.type = 'button'; pr.addEventListener('click', () => { pinBuf = ''; pinErr = ''; pinMode = 'verify-remove'; renderSettings(); }); pinRow.appendChild(pr);
  }
  c6.appendChild(pinRow);
  c6.appendChild(reset);
  box.appendChild(c6);
  applyCategoryView(box);
}

// Snelacties op het overzicht: gekozen lampen (max. 3); zonder keuze de standaard.
function quickPicks() {
  const s = settings();
  const ids = Array.isArray(s.snelLichten) && s.snelLichten.length ? s.snelLichten : LIGHTS.map((l) => l.id);
  return ids.slice(0, 3).map((id) => ({ id, label: (LIGHTS.find((l) => l.id === id) || {}).label || nameOf(id) }));
}
// Scènes per sfeermodus: eigen keuze, anders de standaard uit de code.
function sfeerScenes(mode) {
  const o = settings().sfeer && settings().sfeer[mode.name];
  return Array.isArray(o) && o.length ? o : mode.scenes;
}
// Alle aftellingen: uit de serveropties plus de eigen aftellingen op dit scherm.
// Eén bron: de server (serveropties + eigen aftellingen). Het tabblad Aftellen beheert de eigen aftellingen.
function allCountdowns() { return Array.isArray(countdowns) ? countdowns : []; }
// Bediening zichtbaar? Standaard aan.
function bedienOn(key) { const b = settings().bediening || {}; return b[key] !== false; }
// Schermprofiel direct toepassen bij het laden (het dimmer-element staat al in de pagina).
applyProfile();

// ---------- Pincode voor instellingen (alleen de eigenaar; aanvullend op de Home Assistant-login) ----------
// Opslag: PIN alleen als hash met zout, lokaal op dit scherm. Dit is een bescherming tegen onbedoelde wijzigingen, geen kluis.
let settingsUnlocked = false;
let pinMode = null;          // null | 'unlock' | 'setup' | 'confirm' | 'verify-change' | 'verify-remove'
let pinBuf = '', pinFirst = '', pinErr = '';
const PIN_KEY = 'pd.pin';
function pinInfo() { try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch (e) { return null; } }
function fnvHash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); }
async function hashPin(pin, salt) {
  if (window.crypto && crypto.subtle) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return { algo: 'sha256', hash: [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('') };
  }
  return { algo: 'fnv', hash: fnvHash(salt + ':' + pin) };
}
async function checkPin(pin) {
  const info = pinInfo(); if (!info) return true;
  if (info.algo === "fnv") return fnvHash(info.salt + ":" + pin) === info.hash;
  if (!(window.crypto && crypto.subtle)) return false; // sha256 vereist een beveiligde verbinding
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(info.salt + ":" + pin));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("") === info.hash;
}
function startPinSetup() { pinBuf = ''; pinFirst = ''; pinErr = ''; pinMode = 'setup'; renderSettings(); }
function renderPinPad(box) {
  box.replaceChildren();
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Instellingen')); t.appendChild(el('div', 'lp-sub', 'Beveiligd met een pincode.'));
  head.appendChild(t); box.appendChild(head);
  const titles = { unlock: 'Instellingen vergrendeld', setup: 'Nieuwe pincode kiezen', confirm: 'Pincode herhalen', 'verify-change': 'Huidige pincode', 'verify-remove': 'Huidige pincode' };
  const hints = { unlock: 'Voer de pincode in om de instellingen te openen.', setup: 'Kies minimaal 4 cijfers.', confirm: 'Voer dezelfde pincode nogmaals in.', 'verify-change': 'Voer eerst de huidige pincode in.', 'verify-remove': 'Voer eerst de huidige pincode in om hem te verwijderen.' };
  const card = setCard(titles[pinMode], hints[pinMode]);
  card.classList.add('pin-card');
  const dots = el('div', 'pin-dots');
  for (let i = 0; i < Math.max(4, pinBuf.length); i++) dots.appendChild(el('span', 'pin-dot' + (i < pinBuf.length ? ' on' : '')));
  card.appendChild(dots);
  card.appendChild(el('div', 'pin-err', pinErr));
  const pad = el('div', 'pin-pad');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']) {
    const b = el('button', 'pin-key' + (k === 'OK' ? ' ok' : ''), k); b.type = 'button';
    b.setAttribute('aria-label', k === '⌫' ? 'Wissen' : k === 'OK' ? 'Bevestigen' : 'Cijfer ' + k);
    b.addEventListener('click', () => pinPress(k));
    pad.appendChild(b);
  }
  card.appendChild(pad);
  const cancel = el('button', 'lp-chip', pinMode === 'unlock' ? 'Terug naar overzicht' : 'Annuleren'); cancel.type = 'button';
  cancel.addEventListener('click', () => { pinBuf = ''; pinErr = ''; pinFirst = ''; if (pinMode === 'unlock') { pinMode = null; showPage('home'); } else { pinMode = null; renderSettings(); } });
  card.appendChild(cancel);
  box.appendChild(card);
}
async function pinPress(k) {
  if (k === '⌫') { pinBuf = pinBuf.slice(0, -1); pinErr = ''; return renderSettings(); }
  if (k !== 'OK') { if (pinBuf.length < 8) pinBuf += k; pinErr = ''; return renderSettings(); }
  if (pinBuf.length < 4) { pinErr = 'Minimaal 4 cijfers.'; return renderSettings(); }
  if (pinMode === 'unlock') {
    if (await checkPin(pinBuf)) { settingsUnlocked = true; pinMode = null; pinBuf = ''; pinErr = ''; return renderSettings(); }
    pinBuf = ''; pinErr = 'Onjuiste pincode.'; return renderSettings();
  }
  if (pinMode === 'verify-change' || pinMode === 'verify-remove') {
    if (!(await checkPin(pinBuf))) { pinBuf = ''; pinErr = 'Onjuiste pincode.'; return renderSettings(); }
    pinBuf = ''; pinErr = '';
    if (pinMode === 'verify-change') { pinMode = 'setup'; return renderSettings(); }
    try { localStorage.removeItem(PIN_KEY); } catch (e) { /* niets te verwijderen */ }
    pinMode = null; settingsUnlocked = true; return renderSettings();
  }
  if (pinMode === 'setup') { pinFirst = pinBuf; pinBuf = ''; pinErr = ''; pinMode = 'confirm'; return renderSettings(); }
  if (pinMode === 'confirm') {
    if (pinBuf !== pinFirst) { pinBuf = ''; pinFirst = ''; pinErr = 'De pincodes komen niet overeen. Probeer opnieuw.'; pinMode = 'setup'; return renderSettings(); }
    const salt = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const h = await hashPin(pinBuf, salt);
    try { localStorage.setItem(PIN_KEY, JSON.stringify({ algo: h.algo, salt, hash: h.hash })); } catch (e) { pinErr = 'Opslaan niet mogelijk op dit apparaat.'; pinMode = null; pinBuf = ''; pinFirst = ''; return renderSettings(); }
    pinMode = null; pinBuf = ''; pinFirst = ''; pinErr = ''; settingsUnlocked = true;
    showToast('Pincode ingesteld', 'Instellingen zijn nu beveiligd.');
    return renderSettings();
  }
}

// Terug naar het overzicht na inactiviteit (instelbaar; 0 = uit). Niet tijdens een dialoog, overlay of pincode.
let lastTouch = Date.now();
['pointerdown', 'keydown', 'input'].forEach((ev) => document.addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true }));
setInterval(() => {
  const mins = settings().autoHome || 0;
  const sv = settings().screensaverMin || 0;
  if (sv && !pinMode && Date.now() - lastTouch > sv * 60000) showSaver();
  if (!mins || currentPage === 'home' || pinMode) return;
  const ov = document.getElementById('overlay'); if (ov && !ov.hidden) return;
  if (document.querySelector('.lp-dlg') || document.querySelector('.sp-ov')) return;
  if (Date.now() - lastTouch > mins * 60000) { showPage('home'); lastTouch = Date.now(); }
}, 10000);
// Screensaver: grote klok na inactiviteit; tik om te sluiten. Werkt zonder Fully Kiosk.
let saverEl = null;
function showSaver() {
  if (saverEl) return;
  saverEl = document.createElement('div');
  saverEl.className = 'saver';
  const t = document.createElement('div'); t.className = 'saver-time';
  const d = document.createElement('div'); d.className = 'saver-date';
  saverEl.appendChild(t); saverEl.appendChild(d);
  const tick = () => { const n = new Date(); t.textContent = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'); d.textContent = DAYS[n.getDay()] + ' ' + n.getDate() + ' ' + MONTHS[n.getMonth()]; };
  tick(); saverEl._t = setInterval(tick, 1000);
  saverEl.addEventListener('pointerdown', () => { hideSaver(); lastTouch = Date.now(); });
  document.getElementById('stage').appendChild(saverEl);
}
function hideSaver() { if (!saverEl) return; clearInterval(saverEl._t); saverEl.remove(); saverEl = null; }
// Automatisch schermprofiel bijwerken (elke minuut).
setInterval(applyProfile, 60000);

// ---------- Configuratiecentrum: hoofdpagina met negen categorieën ----------
let settingsCat = null;
const SET_CATS = [
  ['dashboard', 'Dashboard', 'layout-grid', 'Tegels, menu en snelacties', 'scherm'],
  ['scherm', 'Schermbeheer', 'sun', 'Profielen, helderheid en screensaver', 'scherm'],
  ['verlicht', 'Verlichting', 'lightbulb', 'Ruimten, namen en scènes', 'scherm'],
  ['energie', 'Energietarieven', 'zap', 'Tarieven en kosten', 'centraal'],
  ['voertuig', 'Voertuigen', 'car', 'Bedieningen en gegevens', 'centraal'],
  ['agenda', 'Agenda', 'calendar-days', 'Kalenders en aftellingen', 'centraal'],
  ['muziek', 'Muziek', 'music', 'Speakers, bronnen en standaard', 'scherm'],
  ['meld', 'Meldingen', 'bell', 'Voorkeuren en stille uren', 'scherm'],
  ['systeem', 'Systeem', 'settings', 'Versie, verbinding en beveiliging', 'centraal'],
  ['diagnostiek', 'Diagnostiek', 'activity', 'Controle van de energiegegevens en technische meldingen', 'centraal'],
  ['sterren', 'Sterrenpot', 'star', 'Categorieën, beloningen, saldo en ouderlijke pincode', 'centraal'],
];
const CAT_OF_TITLE = {
  'Energietarieven': 'energie',
  'Tegels op het overzicht': 'dashboard', 'Volgorde van het menu': 'dashboard', 'Volgorde rechterkolom': 'dashboard',
  'Schermprofiel': 'scherm', 'Kioskmodus': 'scherm',
  'Iconen kamers': 'verlicht', 'Ruimte-indeling': 'verlicht', 'Volgorde ruimtes': 'verlicht', 'Sfeermodi (scènes)': 'verlicht',
  'Muziek': 'muziek',
  'Slimme meldingen': 'meld', 'Laatste meldingen': 'meld',
  'Energietarieven': 'energie',
  'Voertuigbediening': 'voertuig', 'Voertuigen': 'voertuig',
  'Aftelkalenders': 'agenda', 'Agenda': 'agenda',
  'Systeem': 'systeem', 'Beheer': 'systeem',
};
function renderHub(box) {
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Configuratiecentrum')); t.appendChild(el('div', 'lp-sub', 'Per scherm: geldt alleen voor dit touchscreen. Centraal: geldt voor alle schermen.'));
  head.appendChild(t); box.appendChild(head);
  const grid = el('div', 'cc-grid');
  for (const [id, title, ico, sub, scope] of SET_CATS) {
    const b = el('button', 'cc-tile'); b.type = 'button';
    b.setAttribute('aria-label', title);
    const top = el('div', 'cc-top'); top.appendChild(icon(ico)); top.appendChild(el('span', 'cc-scope ' + scope, scope === 'centraal' ? 'Centraal' : 'Per scherm')); b.appendChild(top);
    b.appendChild(el('div', 'cc-title', title));
    b.appendChild(el('div', 'cc-sub', sub));
    b.addEventListener('click', () => { settingsCat = id; renderSettings(); });
    grid.appendChild(b);
  }
  box.appendChild(grid);
}
// Toon in een categorie alleen de kaarten die erbij horen; lege rijen verdwijnen.
function applyCategoryView(box) {
  if (!settingsCat) return;
  const titleOf = (card) => { const t = card.querySelector('.set-title'); return t ? t.textContent : ''; };
  const catOf = (card) => CAT_OF_TITLE[titleOf(card)] || 'dashboard';
  for (const child of [...box.children]) {
    if (child.classList.contains('set-row')) {
      for (const card of [...child.children]) if (catOf(card) !== settingsCat) card.remove();
      if (!child.children.length) child.remove();
    } else if (child.classList.contains('card')) {
      if (catOf(child) !== settingsCat) child.remove();
    }
  }
}

// Klimaathistoriek elke 5 minuten verversen terwijl de klimaatpagina open staat (anders blijven metingen uren oud).
setInterval(() => { if (currentPage === 'climate') { climateRequested = ''; requestClimateHistory(); } }, 5 * 60 * 1000);


// ---------- Energietarieven instelbaar in het dashboard (0.2.159) ----------
// Waarden komen van de server (/data/tarieven.json); opslaan gebeurt via de server met validatie.
let tariefState = null;     // { waarden, grenzen, bron }
let tariefStatus = '';      // statusregel onder de knop
let tariefFouten = [];
const TARIEF_VELDEN = [
  ['stroom_piek', 'Elektriciteit dag / piek', 'tarief 1 · OBIS 1.8.1'],
  ['stroom_dal', 'Elektriciteit nacht / dal', 'tarief 2 · OBIS 1.8.2'],
  ['injectie', 'Injectievergoeding', 'OBIS 2.8.1 / 2.8.2'],
  ['gas', 'Gas', 'per m³'],
  ['water', 'Water', 'per m³'],
  ['capaciteit', 'Capaciteitstarief (optioneel)', 'enkel voor de raming in Historiek · 2026: ± 52–61 € per kW per jaar incl. btw, naargelang netgebied'],
];
const TARIEF_OPTIONEEL = { capaciteit: true };   // leeg laten mag: dan toont Historiek geen raming in euro
function tariefEenheid(sleutel) { return sleutel === 'gas' || sleutel === 'water' ? '€ per m³' : sleutel === 'capaciteit' ? '€ per kW per jaar' : '€ per kWh'; }
function handleTarievenMsg(m) {
  if (m.type === 'tarieven') {
    tariefState = { waarden: m.waarden || {}, grenzen: m.grenzen || {}, bron: m.bron || '' };
    tariefFouten = []; tariefStatus = 'Opgeslagen en actief. Kosten worden direct opnieuw berekend.';
    if (typeof currentPage !== 'undefined' && currentPage === 'settings' && settingsCat === 'energie') renderSettings();
  } else if (m.type === 'tarieven_fout') {
    tariefFouten = m.fouten || ['Onbekende fout.']; tariefStatus = 'Niet opgeslagen. Corrigeer de velden hieronder.';
    if (typeof currentPage !== 'undefined' && currentPage === 'settings' && settingsCat === 'energie') renderSettings();
  }
}
function tariefCard() {
  const c = setCard('Energietarieven', 'Gebruikt voor de kostenberekening. Wijzigingen gelden meteen en blijven bewaard, ook na herstart.');
  if (!tariefState) { send({ type: 'tarieven_get' }); c.appendChild(el('div', 'set-sub', 'Tarieven laden…')); return c; }
  const grid = el('div', 'tar-grid');
  const inputs = {};
  for (const [sleutel, label, hint] of TARIEF_VELDEN) {
    const rij = el('div', 'tar-rij');
    const lab = el('div', 'tar-lab'); lab.appendChild(el('div', 'tar-naam', label)); lab.appendChild(el('div', 'tar-hint', hint)); rij.appendChild(lab);
    const veld = el('div', 'tar-veld');
    const inp = document.createElement('input');
    inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'tar-input'; inp.autocomplete = 'off';
    const huidig = tariefState.waarden[sleutel];
    inp.value = huidig === undefined || huidig === null ? '' : Number(huidig).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    inp.setAttribute('aria-label', label + ' (' + tariefEenheid(sleutel) + ')');
    veld.appendChild(inp);
    veld.appendChild(el('span', 'tar-eenh', tariefEenheid(sleutel)));
    rij.appendChild(veld);
    grid.appendChild(rij);
    inputs[sleutel] = inp;
  }
  c.appendChild(grid);
  const knoppen = el('div', 'tar-knoppen');
  const save = el('button', 'lp-chip tar-save', 'Opslaan'); save.type = 'button';
  save.addEventListener('click', () => {
    const waarden = {}; const fouten = [];
    for (const [sleutel, label] of TARIEF_VELDEN) {
      const ruw = inputs[sleutel].value.trim().replace(',', '.');
      if (ruw === '') { if (!TARIEF_OPTIONEEL[sleutel]) fouten.push(label + ': vul een bedrag in'); continue; }
      const getal = Number(ruw);
      const g = (tariefState.grenzen || {})[sleutel] || [0, 10];
      if (!Number.isFinite(getal) || getal < g[0] || getal > g[1]) { fouten.push(label + ': geef een getal tussen ' + g[0] + ' en ' + g[1]); continue; }
      waarden[sleutel] = getal;
    }
    if (fouten.length) { tariefFouten = fouten; tariefStatus = 'Niet opgeslagen. Corrigeer de velden hieronder.'; renderSettings(); return; }
    tariefStatus = 'Opslaan…';
    send({ type: 'tarieven_set', waarden });
  });
  knoppen.appendChild(save);
  knoppen.appendChild(el('span', 'tar-status', tariefStatus));
  c.appendChild(knoppen);
  if (tariefFouten.length) { const ul = el('ul', 'tar-fouten'); for (const f of tariefFouten) ul.appendChild(el('li', null, f)); c.appendChild(ul); }
  c.appendChild(el('div', 'tar-voet', 'Bron: ' + (tariefState.bron === 'dashboard' ? 'instelling in dit dashboard' : 'add-on-configuratie (eerste keer opslaan neemt het over)') + '. Bedragen zijn indicatief; controleer ze met je factuur.'));
  return c;
}


// ---------- Configuratiecentrum → Diagnostiek (0.2.168) ----------
// Technische controle van de energiegegevens: per databron status, laatste melding, uurstatistieken en de reden waarom
// iets (bv. het lopende uur) niet meetelt, plus het logboek van de server. De Energiepagina toont enkel een korte melding.
let diagState = null, diagTimer = null;
const DIAG_LABEL = { ok: 'In orde', let_op: 'Let op', onvolledig: 'Onvolledig', verouderd: 'Verouderd', ontbreekt: 'Ontbreekt', onbeschikbaar: 'Onbeschikbaar', niet_gekoppeld: 'Niet gekoppeld' };
const DIAG_GROEP = { p1: 'Digitale meter (P1)', gas: 'Gas', water: 'Water', laden: 'Laadpaal en auto', airco: "Airco's" };
const DIAG_METER = { dag: 'Afname dag', nacht: 'Afname nacht', injDag: 'Teruglevering dag', injNacht: 'Teruglevering nacht', gas: 'Gas', water: 'Water' };
function onEnergieDiag(m) {
  diagState = m;
  if (typeof currentPage !== 'undefined' && currentPage === 'settings' && settingsCat === 'diagnostiek') renderSettings();
}
function diagRel(ms) {
  if (!ms) return '–';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 90) return s + ' s geleden';
  if (s < 5400) return Math.round(s / 60) + ' min geleden';
  if (s < 172800) return Math.round(s / 3600) + ' u geleden';
  return Math.round(s / 86400) + ' d geleden';
}
function diagUur(ms) {
  if (!ms) return '–';
  const d = new Date(ms);
  return d.toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function renderDiag(box) {
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Diagnostiek'));
  t.appendChild(el('div', 'lp-sub', 'Controle van de energiegegevens per databron. Ververst automatisch elke 30 seconden.'));
  head.appendChild(t); box.appendChild(head);
  const bk = el('button', 'lp-chip', '← Configuratiecentrum'); bk.type = 'button';
  bk.addEventListener('click', () => { settingsCat = null; renderSettings(); }); box.appendChild(bk);
  if (!diagTimer) diagTimer = setInterval(() => {
    if (currentPage === 'settings' && settingsCat === 'diagnostiek') send({ type: 'energie_diag_req' });
    else { clearInterval(diagTimer); diagTimer = null; }
  }, 30e3);
  if (!diagState || Date.now() - (diagState._ontv || 0) > 25e3) { send({ type: 'energie_diag_req' }); if (diagState) diagState._ontv = Date.now(); }
  const d = diagState;
  if (!d) { const c = setCard('Databronnen energie', 'Gegevens laden…'); box.appendChild(c); return; }
  if (!d._ontv) d._ontv = Date.now();
  // Samenvatting
  const tel = {}; for (const b of d.bronnen || []) tel[b.status] = (tel[b.status] || 0) + 1;
  const sam = setCard('Samenvatting', 'Stand op ' + diagUur(d.t));
  const sr = el('div', 'dg-sam');
  for (const st of ['ok', 'let_op', 'onvolledig', 'verouderd', 'ontbreekt', 'onbeschikbaar', 'niet_gekoppeld']) {
    if (!tel[st]) continue;
    const x = el('span', 'dg-pil dg-' + st); x.appendChild(el('b', null, String(tel[st]))); x.appendChild(el('span', null, DIAG_LABEL[st])); sr.appendChild(x);
  }
  sam.appendChild(sr);
  const S = d.statistieken || {};
  const regels = [
    'Uurstatistieken: ' + (S.bezig ? 'worden geladen' : S.geladen ? S.uren + ' uren in het geheugen, laatst opgehaald ' + diagRel(S.geladenOp) : 'nog niet geladen'),
    'Eenheden opgevraagd bij Home Assistant: ' + Object.values(S.eenheden || {}).join(', ') + (S.zonderMeterstanden ? ' · Home Assistant levert geen meterstanden in de statistieken (lopend uur niet mogelijk)' : ''),
    'Actuele toestanden via REST: ' + (d.rest && d.rest.actief ? 'actief, laatst ' + diagRel(d.rest.laatst) + (d.rest.fout ? ' · fout: ' + d.rest.fout : '') : 'niet actief'),
  ];
  if (S.laatsteFout) regels.push('Laatste fout bij ophalen: ' + S.laatsteFout);
  for (const r of regels) sam.appendChild(el('div', 'dg-regel', r));
  box.appendChild(sam);
  // Lopend uur per meter
  const lo = d.lopend;
  const cl = setCard('Lopend uur', lo ? (lo.live ? (lo.volledig ? 'Alle meters tellen het lopende uur mee (actuele meterstanden).' : 'Niet alle meters tellen het lopende uur mee.') : 'Het lopende uur telt voor geen enkele meter mee.') : 'Nog niet berekend.');
  if (lo && lo.meters) {
    const tb = el('div', 'dg-tbl dg-lopend');
    for (const [k, m] of Object.entries(lo.meters)) {
      const r = el('div', 'dg-r');
      const ok = m.live || m.code === 'bij';
      r.appendChild(el('span', 'dg-pil dg-' + (ok ? 'ok' : 'let_op'), ok ? 'Meegeteld' : 'Niet meegeteld'));
      r.appendChild(el('span', 'dg-n', DIAG_METER[k] || k));
      r.appendChild(el('span', 'dg-d', m.live ? 'meterstand ' + diagRel(m.t) + ' gewijzigd, laatst gemeld ' + diagRel(m.gemeld) : m.code === 'bij' ? 'uurstatistiek is bij, geen lopend deel nodig' : m.reden));
      tb.appendChild(r);
    }
    cl.appendChild(tb);
  }
  box.appendChild(cl);
  // Databronnen per groep
  const groepen = {};
  for (const b of d.bronnen || []) (groepen[b.groep] = groepen[b.groep] || []).push(b);
  for (const [g, lijst] of Object.entries(groepen)) {
    const c = setCard(DIAG_GROEP[g] || g, '');
    const tb = el('div', 'dg-tbl');
    const kop = el('div', 'dg-r dg-kop');
    for (const x of ['Status', 'Databron', 'Waarde', 'Laatst gemeld', 'Uurgegevens', 'Melding']) kop.appendChild(el('span', null, x));
    tb.appendChild(kop);
    for (const b of lijst) {
      const r = el('div', 'dg-r');
      r.appendChild(el('span', 'dg-pil dg-' + b.status, DIAG_LABEL[b.status] || b.status));
      const n = el('span', 'dg-n'); n.appendChild(el('b', null, b.naam)); n.appendChild(el('small', null, b.entiteit)); r.appendChild(n);
      r.appendChild(el('span', 'dg-v', b.staat ? b.staat.waarde + (b.staat.eenheid ? ' ' + b.staat.eenheid : '') : '–'));
      r.appendChild(el('span', 'dg-v', b.staat ? diagRel(b.staat.gemeld) : '–'));
      const si = b.stat;
      r.appendChild(el('span', 'dg-v', !si ? 'n.v.t.' : si.laatste === null ? 'geen' : 't/m ' + diagUur(si.laatste + 3600e3) + (si.ontbreekt24 ? ' · ' + si.ontbreekt24 + ' u ontbreekt' : '')));
      r.appendChild(el('span', 'dg-m', b.melding || ''));
      tb.appendChild(r);
      if (b.details && b.details.length) { const dt = el('div', 'dg-det'); dt.textContent = b.details.join(' · '); tb.appendChild(dt); }
    }
    c.appendChild(tb);
    box.appendChild(c);
  }
  // Logboek
  const lg = setCard('Logboek (energie)', 'Meest recente technische meldingen van de server.');
  const ll = el('div', 'dg-log');
  if (!(d.logboek || []).length) ll.appendChild(el('div', 'dg-regel', 'Geen meldingen.'));
  for (const x of d.logboek || []) {
    const r = el('div', 'dg-lr' + (x.niveau === 'fout' ? ' fout' : ''));
    r.appendChild(el('span', 'dg-lt', diagUur(x.t)));
    r.appendChild(el('span', null, x.tekst));
    ll.appendChild(r);
  }
  lg.appendChild(ll);
  box.appendChild(lg);
}
