// De Sterrenpot (0.2.173, 0.2.174): één gezamenlijke sterrenpot voor Lily & Suzan.
// - Eén beoordeling per ISO-week (maandag–zondag, Europe/Brussels), vanaf het wekelijkse beoordelingsmoment (standaard
//   zondag 18:00, instelbaar) tot het einde van de week; op maandag/dinsdag mag een vergeten vorige week nog.
// - Beloningen inwisselen en handmatige correcties; punten nemen nooit automatisch af.
// - Ouderlijke pincode: gehasht met scrypt + zout, enkel op de server; na 5 fouten 5 minuten geblokkeerd.
// - Opslag in /data/sterrenpot.json: atomisch (tmp + rename) met reservekopie (.bak); corrupt bestand → reservekopie.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TZ = 'Europe/Brussels';
const DAG = 86400e3;
const MAX_STER = 5;
const MAX_FOUTEN = 5;
const BLOK_MS = 5 * 60e3;
const SESSIE_MS = 10 * 60e3;       // ontgrendeling van het Configuratiecentrum (per verbinding)
const HIST_MAX = 500;
const SCRYPT = { N: 16384, r: 8, p: 1 };
const DATA_VERSIE = 2;
// Wekelijks beoordelingsmoment: dag 0 = maandag … 6 = zondag (zoals weekdag), uur 0–23 (lokale tijd Brussel).
const STANDAARD_MOMENT = { dag: 6, uur: 18 };
const DAGNAMEN = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
function geldigMoment(m) { return !!m && Number.isInteger(m.dag) && m.dag >= 0 && m.dag <= 6 && Number.isInteger(m.uur) && m.uur >= 0 && m.uur <= 23; }
function momentVan(m) { return geldigMoment(m) ? { dag: m.dag, uur: m.uur } : { ...STANDAARD_MOMENT }; }

const STANDAARD_CATS = [
  ['tanden', '🪥', 'Tanden poetsen'], ['kamer', '🧸', 'Kamer proper houden'], ['tafel', '🍽️', 'Tafel afruimen'],
  ['douche', '🚿', 'Zelf douchen'], ['lief', '💕', 'Lief zijn voor elkaar'], ['extra', '🌈', 'Extraatje'],
].map(([id, emoji, naam]) => ({ id, emoji, naam, aan: true }));
const STANDAARD_BEL = [
  ['film', '🍿', 'Filmavond met popcorn', 60], ['bowling', '🎳', 'Samen gaan bowlen', 120],
  ['cadeau', '🎁', 'Cadeautje van €30 op bol.com', 150], ['logeren', '🛏️', 'Een vriend of vriendin laten slapen', 200],
].map(([id, emoji, naam, punten]) => ({ id, emoji, naam, punten }));

// ---------- Tijd en weken (Europe/Brussels) ----------
const delenFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function lokaal(ms) {
  const p = {}; for (const x of delenFmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
// Lokale kalenderdatum + uur → ms (UTC). Werkt over zomertijdwissels heen.
function lokaalNaarMs(y, m, d, h = 0, mi = 0) {
  const doel = Date.UTC(y, m - 1, d, h, mi);
  let g = doel;
  for (let i = 0; i < 3; i++) {
    const l = lokaal(g);
    const alsUtc = Date.UTC(l.y, l.m - 1, l.d, l.h, l.mi, l.s);
    g += doel - alsUtc;
  }
  return g;
}
// ISO-week van een kalenderdatum (y, m, d). Geeft { jaar, week, id: 'YYYY-Www', maandag: 'YYYY-MM-DD', zondag: 'YYYY-MM-DD' }.
function isoWeekVanDatum(y, m, d) {
  const t = Date.UTC(y, m - 1, d);
  const wd = (new Date(t).getUTCDay() + 6) % 7;        // 0 = maandag
  const don = t + (3 - wd) * DAG;                       // donderdag van die week bepaalt het jaar
  const jaar = new Date(don).getUTCFullYear();
  const week = 1 + Math.floor((don - Date.UTC(jaar, 0, 1)) / (7 * DAG));
  const iso = (x) => new Date(x).toISOString().slice(0, 10);
  return { jaar, week, id: jaar + '-W' + String(week).padStart(2, '0'), maandag: iso(t - wd * DAG), zondag: iso(t + (6 - wd) * DAG), weekdag: wd };
}
function weekVan(ms) { const l = lokaal(ms); return isoWeekVanDatum(l.y, l.m, l.d); }
function plusDagen(isoDatum, n) { const [y, m, d] = isoDatum.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d) + n * DAG).toISOString().slice(0, 10); }
function msVanDatum(isoDatum) { const [y, m, d] = isoDatum.split('-').map(Number); return lokaalNaarMs(y, m, d, 0, 0); }

// Begin van het beoordelingsmoment in de week die op `maandag` (YYYY-MM-DD) start (ms, lokale tijd Brussel).
function momentInWeek(maandag, moment) {
  const mo = momentVan(moment);
  const [y, m, d] = plusDagen(maandag, mo.dag).split('-').map(Number);
  const ms = lokaalNaarMs(y, m, d, mo.uur, 0);
  // Bestaat dat uur niet (zomertijdwissel, 02:00 → 03:00), dan begint het moment bij de wissel zelf.
  return lokaal(ms).h < mo.uur && lokaal(ms + 3600e3).h > mo.uur ? ms + 3600e3 - lokaal(ms).mi * 60e3 : ms;
}
// Welke week mag nu beoordeeld worden?
// - vanaf het beoordelingsmoment (standaard zondag 18:00) tot het einde van de ISO-week (zondag 23:59): de lopende week;
// - maandag en dinsdag: de vorige week, als die vergeten werd (inhaalbeurt; gaat voor, want die kans sluit eerst);
// - anders: geen. Geeft { id, soort: 'huidig'|'inhaal', maandag, zondag, vanaf, tot } of null (vanaf/tot in ms).
function beoordeelbareWeek(ms, beoordeeld, moment) {
  const w = weekVan(ms);
  if (w.weekdag <= 1) {
    const [y, m, d] = plusDagen(w.maandag, -7).split('-').map(Number);
    const v = isoWeekVanDatum(y, m, d);
    if (!beoordeeld(v.id)) return { id: v.id, soort: 'inhaal', maandag: v.maandag, zondag: v.zondag, vanaf: msVanDatum(w.maandag), tot: msVanDatum(plusDagen(w.maandag, 2)) };
  }
  const vanaf = momentInWeek(w.maandag, moment);
  if (ms >= vanaf && !beoordeeld(w.id)) return { id: w.id, soort: 'huidig', maandag: w.maandag, zondag: w.zondag, vanaf, tot: msVanDatum(plusDagen(w.maandag, 7)) };
  return null;
}
// Begin van het volgende beoordelingsmoment (ms). Kan er nu al beoordeeld worden → nu.
function volgendeBeoordeling(ms, beoordeeld, moment) {
  if (beoordeelbareWeek(ms, beoordeeld, moment)) return ms;
  const w = weekVan(ms);
  const dit = momentInWeek(w.maandag, moment);
  return ms < dit && !beoordeeld(w.id) ? dit : momentInWeek(plusDagen(w.maandag, 7), moment);
}

// ---------- Pincode ----------
function geldigePin(p) { return typeof p === 'string' && /^\d{4,6}$/.test(p); }
function scryptAsync(pin, zout) {
  return new Promise((res, rej) => crypto.scrypt(pin, zout, 32, SCRYPT, (e, k) => (e ? rej(e) : res(k))));
}
async function maakPinHash(pin) {
  const zout = crypto.randomBytes(16);
  const k = await scryptAsync(pin, zout);
  return { algo: 'scrypt', N: SCRYPT.N, zout: zout.toString('hex'), hash: k.toString('hex') };
}
async function pinKlopt(pin, rec) {
  if (!rec || !geldigePin(pin)) return false;
  const k = await scryptAsync(pin, Buffer.from(rec.zout, 'hex'));
  const h = Buffer.from(rec.hash, 'hex');
  return h.length === k.length && crypto.timingSafeEqual(h, k);
}

// ---------- Validatie configuratie ----------
const schoon = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
function geldigeEmoji(s) { const t = schoon(s, 16); return t && [...t].length <= 8 ? t : ''; }
function valideerCats(lijst, oud) {
  if (!Array.isArray(lijst) || lijst.length < 1 || lijst.length > 8) return { fout: 'Kies tussen 1 en 8 categorieën.' };
  const uit = []; const ids = new Set();
  for (const c of lijst) {
    const naam = schoon(c && c.naam, 40); const emoji = geldigeEmoji(c && c.emoji);
    if (!naam) return { fout: 'Elke categorie heeft een naam nodig.' };
    if (!emoji) return { fout: 'Elke categorie heeft een emoji nodig (' + naam + ').' };
    let id = schoon(c.id, 24).replace(/[^a-z0-9_-]/gi, '');
    if (!id || ids.has(id)) id = 'c' + crypto.randomBytes(4).toString('hex');
    ids.add(id);
    uit.push({ id, emoji, naam, aan: c.aan !== false });
  }
  if (!uit.some((c) => c.aan)) return { fout: 'Zet minstens één categorie aan.' };
  return { ok: uit };
}
function valideerBel(lijst) {
  if (!Array.isArray(lijst) || lijst.length < 1 || lijst.length > 8) return { fout: 'Kies tussen 1 en 8 beloningen.' };
  const uit = []; const ids = new Set();
  for (const b of lijst) {
    const naam = schoon(b && b.naam, 60); const emoji = geldigeEmoji(b && b.emoji);
    const punten = Number(b && b.punten);
    if (!naam) return { fout: 'Elke beloning heeft een naam nodig.' };
    if (!emoji) return { fout: 'Elke beloning heeft een emoji nodig (' + naam + ').' };
    if (!Number.isInteger(punten) || punten < 1 || punten > 9999) return { fout: 'Punten voor "' + naam + '": een geheel getal tussen 1 en 9999.' };
    let id = schoon(b.id, 24).replace(/[^a-z0-9_-]/gi, '');
    if (!id || ids.has(id)) id = 'b' + crypto.randomBytes(4).toString('hex');
    ids.add(id);
    uit.push({ id, emoji, naam, punten });
  }
  return { ok: uit };
}

function standaardData() {
  return { versie: DATA_VERSIE, categorieen: STANDAARD_CATS.map((c) => ({ ...c })), beloningen: STANDAARD_BEL.map((b) => ({ ...b })), moment: { ...STANDAARD_MOMENT }, pin: null, blokkade: { fouten: 0, tot: 0 }, historiek: [] };
}
function saldoVan(hist) {
  let s = 0;
  for (const h of hist) s += h.type === 'beoordeling' ? h.punten : h.type === 'inwisseling' ? -h.punten : h.type === 'correctie' ? h.delta : 0;
  return s;
}

function maak(deps) {
  const bestand = deps.bestand;
  const bak = bestand + '.bak';
  const nu = deps.nu || (() => Date.now());
  const log = deps.log || (() => {});
  const fout = deps.fout || (() => {});
  const broadcast = deps.broadcast || (() => {});
  let data = laad();
  migreerOpSchijf();
  let pinBezig = Promise.resolve();      // pincontroles na elkaar (geen parallelle scrypt-pogingen om de rem te omzeilen)

  function geldigeData(x) {
    return x && typeof x === 'object' && Array.isArray(x.categorieen) && Array.isArray(x.beloningen) && Array.isArray(x.historiek);
  }
  function lees(f) { const x = JSON.parse(fs.readFileSync(f, 'utf8')); if (!geldigeData(x)) throw new Error('onvolledige inhoud'); return x; }
  function laad() {
    let hoofdFout = null;
    try { return normaliseer(lees(bestand)); } catch (e) { hoofdFout = e; }
    const ontbreekt = hoofdFout && hoofdFout.code === 'ENOENT';
    try {
      const x = normaliseer(lees(bak));
      if (!ontbreekt) { try { fs.copyFileSync(bestand, bestand + '.corrupt-' + nu()); } catch { /* niets te bewaren */ } }
      fout('Sterrenpot: ' + (ontbreekt ? 'bestand ontbreekt' : 'bestand onleesbaar (' + hoofdFout.message + ')') + ', reservekopie gebruikt.');
      return x;
    } catch { /* geen bruikbare reservekopie */ }
    if (!ontbreekt) {
      try { fs.copyFileSync(bestand, bestand + '.corrupt-' + nu()); } catch { /* niets */ }
      fout('Sterrenpot: bestand onleesbaar en geen reservekopie; opnieuw begonnen met standaardwaarden (kopie bewaard).');
    }
    return standaardData();
  }
  function normaliseer(x) {
    const d = standaardData();
    d.categorieen = x.categorieen; d.beloningen = x.beloningen; d.historiek = x.historiek;
    d.moment = momentVan(x.moment);          // 0.2.174: oude bestanden (versie 1) krijgen zondag 18:00
    d._oudeVersie = (x.versie | 0) < DATA_VERSIE || !geldigMoment(x.moment);
    d.pin = x.pin && x.pin.hash && x.pin.zout ? x.pin : null;
    d.blokkade = x.blokkade && Number.isFinite(x.blokkade.tot) ? { fouten: x.blokkade.fouten | 0, tot: x.blokkade.tot } : { fouten: 0, tot: 0 };
    return d;
  }
  // Oud formaat meteen in het nieuwe formaat bewaren (de vorige versie blijft als .bak bewaard).
  function migreerOpSchijf() {
    if (!data._oudeVersie) return;
    delete data._oudeVersie;
    try { lees(bestand); } catch { return; }   // enkel als het hoofdbestand zelf in orde is (nooit een corrupt bestand als .bak bewaren)
    try { bewaar(); log('Sterrenpot: gegevens bijgewerkt naar versie ' + DATA_VERSIE + ' (beoordelingsmoment ' + DAGNAMEN[data.moment.dag] + ' ' + data.moment.uur + ':00).'); } catch (e) { fout('Sterrenpot: bijwerken gegevensbestand mislukt: ' + e.message); }
  }
  function bewaar() {
    fs.mkdirSync(path.dirname(bestand), { recursive: true });
    const tmp = bestand + '.tmp-' + process.pid;
    delete data._oudeVersie;
    fs.writeFileSync(tmp, JSON.stringify(data));
    try { if (fs.existsSync(bestand)) fs.copyFileSync(bestand, bak); } catch (e) { fout('Sterrenpot: reservekopie maken mislukt: ' + e.message); }
    fs.renameSync(tmp, bestand);
  }
  // Wijziging toepassen met terugdraaien bij een schrijffout (geheugen en schijf blijven gelijk).
  function wijzig(fn) {
    const voor = JSON.stringify(data);
    try { const r = fn(); bewaar(); return r; } catch (e) { data = JSON.parse(voor); throw e; }
  }

  const beoordeeld = (id) => data.historiek.some((h) => h.type === 'beoordeling' && h.week === id);
  const saldo = () => saldoVan(data.historiek);
  const actieveCats = () => data.categorieen.filter((c) => c.aan);

  function publiek() {
    const t = nu(); const w = weekVan(t);
    const bw = beoordeelbareWeek(t, beoordeeld, data.moment);
    return {
      type: 'sterren', t, saldo: saldo(),
      categorieen: data.categorieen, beloningen: data.beloningen, maxPerCat: MAX_STER, moment: { ...data.moment },
      pinIngesteld: !!data.pin, geblokkeerdTot: data.blokkade.tot > t ? data.blokkade.tot : 0,
      week: { id: w.id, nr: w.week, maandag: w.maandag, zondag: w.zondag, beoordeeld: beoordeeld(w.id) },
      beoordeelbaar: bw, volgende: volgendeBeoordeling(t, beoordeeld, data.moment),
      historiek: data.historiek.slice(-60).reverse(),
    };
  }
  function stuur(c, o) { if (c && c.readyState === 1) c.send(JSON.stringify(o)); }
  function zendAlles() { broadcast(publiek()); }

  // Pincontrole met rem. Geeft { ok } of { ok:false, fout, code }.
  function controleerPin(pin) {
    const stap = pinBezig.then(async () => {
      const t = nu();
      if (!data.pin) return { ok: false, code: 'geen_pin', fout: 'Er is nog geen ouderlijke pincode ingesteld. Stel die eerst in via het Configuratiecentrum → Sterrenpot.' };
      if (data.blokkade.tot > t) return { ok: false, code: 'geblokkeerd', tot: data.blokkade.tot, fout: 'Te veel foute pogingen. Probeer opnieuw over ' + Math.ceil((data.blokkade.tot - t) / 60e3) + ' min.' };
      const goed = await pinKlopt(pin, data.pin);
      if (goed) { if (data.blokkade.fouten) wijzig(() => { data.blokkade = { fouten: 0, tot: 0 }; }); return { ok: true }; }
      let blok = false;
      wijzig(() => {
        data.blokkade.fouten += 1;
        if (data.blokkade.fouten >= MAX_FOUTEN) { data.blokkade = { fouten: 0, tot: nu() + BLOK_MS }; blok = true; }
      });
      if (blok) { log('Sterrenpot: 5 foute pincodes, 5 minuten geblokkeerd.'); return { ok: false, code: 'geblokkeerd', tot: data.blokkade.tot, fout: 'Te veel foute pogingen. De pincode is 5 minuten geblokkeerd.' }; }
      return { ok: false, code: 'fout_pin', fout: 'Onjuiste pincode. Nog ' + (MAX_FOUTEN - data.blokkade.fouten) + ' poging(en).' };
    });
    pinBezig = stap.catch(() => {});
    return stap;
  }
  function sessieOk(client) { return !!(client && client._sterSessie && client._sterSessie > nu()); }
  async function machtig(client, msg) {
    if (msg.sessie === true) return sessieOk(client) ? { ok: true } : { ok: false, code: 'sessie', fout: 'Het beheer is vergrendeld. Ontgrendel opnieuw met de pincode.' };
    return controleerPin(msg.pin);
  }

  // ---------- Acties (los testbaar; client mag null zijn) ----------
  async function beoordeel(msg, client) {
    const p = await machtig(client, msg);
    if (!p.ok) return p;
    // Vanaf hier synchroon: controle + registratie zijn ondeelbaar (geen dubbele registraties bij gelijktijdige verzoeken).
    const t = nu();
    const bw = beoordeelbareWeek(t, (id) => id === msg.week ? false : beoordeeld(id), data.moment);
    const bestaand = data.historiek.find((h) => h.type === 'beoordeling' && h.week === msg.week);
    if (bestaand) {
      if (msg.sleutel && bestaand.sleutel === msg.sleutel) return { ok: true, herhaald: true, punten: bestaand.punten, bereikt: [] };
      return { ok: false, code: 'al_beoordeeld', fout: 'Deze week is al beoordeeld.' };
    }
    if (!bw || bw.id !== msg.week) {
      // Past de gevraagde week niet, kijk dan of er een andere week open staat (voor een duidelijke melding).
      const open = beoordeelbareWeek(t, beoordeeld, data.moment);
      return { ok: false, code: 'niet_nu', fout: open ? 'Nu kan enkel week ' + open.id + ' beoordeeld worden.' : 'Beoordelen kan vanaf ' + DAGNAMEN[data.moment.dag] + ' ' + data.moment.uur + ':00 tot het einde van de week (of op maandag/dinsdag voor een vergeten week).' };
    }
    const scores = msg.scores && typeof msg.scores === 'object' ? msg.scores : {};
    const per = [];
    for (const c of actieveCats()) {
      const n = scores[c.id];
      if (!Number.isInteger(n) || n < 0 || n > MAX_STER) return { ok: false, code: 'ongeldig', fout: 'Geef elke categorie 0 tot 5 sterren (' + c.naam + ').' };
      per.push({ id: c.id, emoji: c.emoji, naam: c.naam, sterren: n });
    }
    const punten = per.reduce((s, x) => s + x.sterren, 0);
    const voor = saldo();
    const rec = { type: 'beoordeling', id: crypto.randomBytes(6).toString('hex'), sleutel: typeof msg.sleutel === 'string' ? msg.sleutel.slice(0, 40) : null, t, week: bw.id, maandag: bw.maandag, zondag: bw.zondag, soort: bw.soort, punten, max: per.length * MAX_STER, per };
    wijzig(() => { data.historiek.push(rec); if (data.historiek.length > HIST_MAX) data.historiek.splice(0, data.historiek.length - HIST_MAX); });
    const na = saldo();
    const bereikt = data.beloningen.filter((b) => voor < b.punten && na >= b.punten).map((b) => b.id);
    log('Sterrenpot: week ' + bw.id + ' beoordeeld (' + punten + ' punten).');
    zendAlles();
    return { ok: true, punten, saldo: na, bereikt };
  }
  async function inwissel(msg, client) {
    const p = await machtig(client, msg);
    if (!p.ok) return p;
    if (msg.sleutel) { const h = data.historiek.find((x) => x.type === 'inwisseling' && x.sleutel === msg.sleutel); if (h) return { ok: true, herhaald: true, saldo: saldo() }; }
    const b = data.beloningen.find((x) => x.id === msg.beloning);
    if (!b) return { ok: false, code: 'onbekend', fout: 'Deze beloning bestaat niet (meer).' };
    const s = saldo();
    if (s < b.punten) return { ok: false, code: 'te_weinig', fout: 'Nog niet genoeg sterren: nog ' + (b.punten - s) + ' nodig.' };
    const rec = { type: 'inwisseling', id: crypto.randomBytes(6).toString('hex'), sleutel: typeof msg.sleutel === 'string' ? msg.sleutel.slice(0, 40) : null, t: nu(), beloning: b.id, emoji: b.emoji, naam: b.naam, punten: b.punten };
    wijzig(() => { data.historiek.push(rec); });
    log('Sterrenpot: beloning "' + b.naam + '" ingewisseld (' + b.punten + ' punten).');
    zendAlles();
    return { ok: true, saldo: saldo() };
  }
  async function correctie(msg, client) {
    const p = await machtig(client, msg);
    if (!p.ok) return p;
    if (msg.sleutel) { const h = data.historiek.find((x) => x.type === 'correctie' && x.sleutel === msg.sleutel); if (h) return { ok: true, herhaald: true, saldo: saldo() }; }
    const delta = Number(msg.delta);
    const reden = schoon(msg.reden, 80);
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) return { ok: false, code: 'ongeldig', fout: 'Geef een geheel getal tussen −1000 en 1000 (niet 0).' };
    if (!reden) return { ok: false, code: 'ongeldig', fout: 'Vul een reden in.' };
    if (saldo() + delta < 0) return { ok: false, code: 'negatief', fout: 'Het saldo kan niet onder 0 gaan (nu ' + saldo() + ').' };
    wijzig(() => { data.historiek.push({ type: 'correctie', id: crypto.randomBytes(6).toString('hex'), sleutel: typeof msg.sleutel === 'string' ? msg.sleutel.slice(0, 40) : null, t: nu(), delta, reden }); });
    log('Sterrenpot: correctie ' + (delta > 0 ? '+' : '') + delta + ' (' + reden + ').');
    zendAlles();
    return { ok: true, saldo: saldo() };
  }
  async function config(msg, client) {
    const p = await machtig(client, msg);
    if (!p.ok) return p;
    const c = valideerCats(msg.categorieen); if (c.fout) return { ok: false, code: 'ongeldig', fout: c.fout };
    const b = valideerBel(msg.beloningen); if (b.fout) return { ok: false, code: 'ongeldig', fout: b.fout };
    wijzig(() => { data.categorieen = c.ok; data.beloningen = b.ok; });
    log('Sterrenpot: instellingen gewijzigd.');
    zendAlles();
    return { ok: true };
  }
  // 0.2.174: wekelijks beoordelingsmoment (dag + uur). Vraagt de pincode (of een ontgrendelde beheersessie).
  async function zetMoment(msg, client) {
    const p = await machtig(client, msg);
    if (!p.ok) return p;
    const m = { dag: Number(msg.dag), uur: Number(msg.uur) };
    if (!geldigMoment(m)) return { ok: false, code: 'ongeldig', fout: 'Kies een dag (maandag–zondag) en een uur tussen 0 en 23.' };
    wijzig(() => { data.moment = m; });
    log('Sterrenpot: beoordelingsmoment ' + DAGNAMEN[m.dag] + ' ' + m.uur + ':00.');
    zendAlles();
    return { ok: true, moment: { ...m } };
  }
  async function zetPin(msg) {
    if (!geldigePin(msg.nieuw)) return { ok: false, code: 'ongeldig', fout: 'De pincode moet 4 tot 6 cijfers hebben.' };
    if (data.pin) {
      const p = await controleerPin(msg.oud);
      if (!p.ok) return p;
    }
    const heeftAl = !!data.pin;
    const rec = await maakPinHash(msg.nieuw);
    if (!heeftAl && data.pin) return { ok: false, code: 'al_ingesteld', fout: 'Er werd intussen al een pincode ingesteld. Gebruik "Pincode wijzigen".' };
    wijzig(() => { data.pin = rec; data.blokkade = { fouten: 0, tot: 0 }; });
    log('Sterrenpot: ouderlijke pincode ' + (heeftAl ? 'gewijzigd' : 'ingesteld') + '.');
    zendAlles();
    return { ok: true };
  }
  async function ontgrendel(msg, client) {
    const p = await controleerPin(msg.pin);
    if (p.ok && client) client._sterSessie = nu() + SESSIE_MS;
    return p;
  }

  // WebSocket-berichten. schrijfOk: false als de verbinding niet van dezelfde oorsprong komt (CSRF-bescherming).
  async function handle(client, msg, schrijfOk) {
    const antwoord = (r) => stuur(client, Object.assign({ type: 'sterren_res', actie: msg.type, sleutel: typeof msg.sleutel === 'string' ? msg.sleutel : null }, r));
    if (msg.type === 'sterren_get') { stuur(client, publiek()); return; }
    if (!schrijfOk) { antwoord({ ok: false, code: 'oorsprong', fout: 'Wijzigen is enkel mogelijk vanuit het dashboard zelf.' }); return; }
    const acties = { sterren_beoordeel: beoordeel, sterren_inwissel: inwissel, sterren_correctie: correctie, sterren_config: config, sterren_moment: zetMoment, sterren_pin: zetPin, sterren_ontgrendel: ontgrendel };
    const f = acties[msg.type];
    if (!f) return;
    try { antwoord(await f(msg, client)); } catch (e) {
      fout('Sterrenpot: ' + msg.type + ' mislukt: ' + (e && e.message ? e.message : e));
      antwoord({ ok: false, code: 'intern', fout: 'Opslaan mislukt. Probeer opnieuw.' });
    }
    if (msg.type === 'sterren_pin' || msg.type === 'sterren_ontgrendel') stuur(client, publiek());
  }

  return { handle, publiek, beoordeel, inwissel, correctie, config, zetMoment, zetPin, ontgrendel, controleerPin, _test: { get data() { return data; }, herlaad: () => { data = laad(); } } };
}

module.exports = { maak, weekVan, isoWeekVanDatum, beoordeelbareWeek, volgendeBeoordeling, momentInWeek, geldigMoment, STANDAARD_MOMENT, lokaalNaarMs, lokaal, saldoVan, valideerCats, valideerBel, geldigePin, STANDAARD_CATS, STANDAARD_BEL };
