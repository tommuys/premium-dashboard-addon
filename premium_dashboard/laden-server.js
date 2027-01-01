// Laden thuis per maand (0.2.172): laadbeurten van de eigen laadpaal (Plugchoice-cloud van de Volt Time One),
// per maand opgeteld en per auto toegewezen op basis van de laadstatus van de auto's in de Home Assistant-historiek.
// - Het Plugchoice-token blijft op de server: het wordt nooit gelogd, nooit bewaard in /data en nooit naar de browser gestuurd.
// - Cache van de transacties in /data/laden-cache.json (laatste goede gegevens blijven bewaard bij een fout).
// - Toewijzingen per transactie in /data/laden-toewijzing.json (blijven bewaard nadat de HA-historiek verdwenen is).
'use strict';
const fs = require('fs');
const path = require('path');

const TZ = 'Europe/Brussels';
const INTERVAL = 15 * 60e3;
const MIN = 60e3, DAG = 86400e3;
// HA bewaart standaard ±10 dagen historiek; ouder dan dit wordt niet meer opgevraagd maar meteen "geen historiek".
const HIST_MAX_OUD = 35 * DAG;
// Een afgelopen laadbeurt wordt pas definitief toegewezen als ze minstens zo lang gedaan is (cloudstatussen lopen achter).
const DEFINITIEF_NA = 30 * MIN;
const NA_MARGE = 5 * MIN;   // venster na het einde van de laadbeurt (vertraagde statusupdate van de auto)

const maandFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' });
// Jaar en maand (1-12) in Europe/Brussels.
function lokaleMaand(ms) {
  const p = {}; for (const x of maandFmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, m: +p.month };
}

// Laadstatus van een auto als tekst → laadt die effectief? (zelfde geest als vCharging in app.js)
function statusLaadt(s) {
  const n = String(s == null ? '' : s).toLowerCase().replace(/[^a-z]/g, '');
  if (!n || n === 'unknown' || n === 'unavailable') return false;
  if (/nocharg|notcharg|fullycharg|discharg|waiting|wachten|charged|niet|error|fault|complete|finished|done/.test(n)) return false;
  return /charg|laadt|opladen|^laden/.test(n);
}

// Prijs uit de optie: komma of punt; ongeldig → standaard 0,3616.
function leesPrijs(v) {
  const x = parseFloat(String(v == null ? '' : v).trim().replace(',', '.'));
  return Number.isFinite(x) && x >= 0 && x < 10 ? x : 0.3616;
}
function leesToken(v) {
  const t = String(v == null ? '' : v).trim().replace(/^bearer\s+/i, '').trim();
  return /^[\x21-\x7e]{8,4096}$/.test(t) ? t : '';
}
const SITE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Historiek (HA minimal_response of volledig formaat) → [[ms, waarde], ...] gesorteerd.
function punten(lijst) {
  const out = [];
  for (const it of lijst || []) {
    const v = it.s !== undefined ? it.s : it.state;
    const t = it.lu !== undefined ? it.lu * 1000 : (it.lc !== undefined ? it.lc * 1000 : Date.parse(it.last_changed || it.last_updated || ''));
    if (Number.isFinite(t)) out.push([t, v]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
// Hoe lang (ms) was `pred(waarde)` waar binnen [van, tot]? De eerste stand geldt vanaf het begin van het venster.
function duurWaar(pts, van, tot, pred) {
  let som = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = Math.max(van, i === 0 ? van : pts[i][0]);
    const b = Math.min(tot, i + 1 < pts.length ? pts[i + 1][0] : tot);
    if (b > a && pred(pts[i][1])) som += b - a;
  }
  return som;
}

// Kern van de toewijzing (los testbaar). hist: { volvoStatus, volvoPower, bmwStatus } = ruwe punten (of undefined als niet gekoppeld).
// Geeft { auto: 'volvo'|'bmw'|null, reden }.
function bepaalAuto(tx, hist, opt) {
  opt = opt || {};
  const van = tx.start, tot = (tx.stop || opt.nu || Date.now()) + NA_MARGE;
  const lengte = Math.max(1, tot - van);
  const drempel = Math.min(10 * MIN, 0.3 * lengte);
  const pw = opt.powerDrempel != null ? opt.powerDrempel : 100;   // W (of kW via opt.powerDrempel)
  const heeft = (p) => Array.isArray(p) && p.length > 0;
  const bron = [hist.volvoStatus, hist.volvoPower, hist.bmwStatus].filter(heeft);
  if (!bron.length) return { auto: null, reden: 'geen_historiek' };
  const vDuur = Math.max(
    heeft(hist.volvoStatus) ? duurWaar(hist.volvoStatus, van, tot, statusLaadt) : 0,
    heeft(hist.volvoPower) ? duurWaar(hist.volvoPower, van, tot, (x) => { const n = parseFloat(x); return Number.isFinite(n) && n > pw; }) : 0);
  const bDuur = heeft(hist.bmwStatus) ? duurWaar(hist.bmwStatus, van, tot, statusLaadt) : 0;
  const v = vDuur >= drempel, b = bDuur >= drempel;
  if (v && b) return { auto: null, reden: 'beide' };
  if (v) return { auto: 'volvo', reden: 'volvo' };
  if (b) return { auto: 'bmw', reden: 'bmw' };
  if (!opt.bmwGekoppeld) return { auto: null, reden: 'bmw_niet_gekoppeld' };
  return { auto: null, reden: 'geen' };
}

// Maandtotalen per jaar (maanden in Europe/Brussels volgens het begin van de laadbeurt).
function maandTotalen(transacties, toewijzing, voorlopig) {
  const jaren = {};
  for (const tx of transacties) {
    if (tx.valid === false || !Number.isFinite(tx.kwh) || tx.kwh <= 0) continue;
    const { y, m } = lokaleMaand(tx.start);
    if (!jaren[y]) jaren[y] = Array.from({ length: 12 }, () => ({ volvo: 0, bmw: 0, onbekend: 0, n: 0 }));
    const rij = jaren[y][m - 1];
    const tw = (toewijzing && toewijzing[tx.id]) || (voorlopig && voorlopig[tx.id]) || null;
    const k = tw && (tw.auto === 'volvo' || tw.auto === 'bmw') ? tw.auto : 'onbekend';
    rij[k] += tx.kwh; rij.n++;
  }
  return jaren;
}

function normaliseer(d) {
  if (!d || d.id == null) return null;
  const start = Date.parse(d.started_at || '');
  if (!Number.isFinite(start)) return null;
  const stop = d.stopped_at ? Date.parse(d.stopped_at) : null;
  const kwh = typeof d.total_kwh === 'number' ? d.total_kwh : parseFloat(d.total_kwh);
  return { id: String(d.id).slice(0, 64), kwh: Number.isFinite(kwh) ? kwh : 0, start, stop: Number.isFinite(stop) ? stop : null,
    valid: d.is_valid !== false, geschat: d.meter_stop_estimated === true };
}

function maak(deps) {
  const opties = deps.opties || {};
  const TOKEN = leesToken(opties.plugchoice_token);
  const SITE_OPT = SITE_RE.test(String(opties.plugchoice_site || '').trim()) ? String(opties.plugchoice_site).trim() : '';
  const PRIJS = leesPrijs(opties.laadprijs_kwh);
  const BASIS = String(deps.basisUrl || 'https://api.plugchoice.com').replace(/\/+$/, '');
  const DATA = deps.dataDir || '/data';
  const CACHE = path.join(DATA, 'laden-cache.json');
  const TW = path.join(DATA, 'laden-toewijzing.json');
  const ENT = deps.entiteiten || {};   // { volvoStatus, volvoPower, bmwStatus }
  const request = deps.request;
  const broadcast = deps.broadcast || (() => {});
  const nu = deps.nu || (() => Date.now());
  const doFetch = deps.fetch || ((u, o) => fetch(u, o));
  const log = deps.log || ((t) => console.log(t));
  const fout = deps.fout || ((t) => console.error(t));

  let cache = { site: '', transacties: {}, bijgewerkt: 0 };
  try { const c = JSON.parse(fs.readFileSync(CACHE, 'utf8')); if (c && typeof c.transacties === 'object') cache = Object.assign(cache, c); } catch { /* nog geen cache */ }
  let toewijzing = {};
  try { const t = JSON.parse(fs.readFileSync(TW, 'utf8')); if (t && typeof t === 'object') toewijzing = t; } catch { /* nog geen toewijzingen */ }
  let voorlopig = {};       // actieve / te recente laadbeurten: niet definitief
  let status = TOKEN ? (Object.keys(cache.transacties).length ? 'ok' : 'bezig') : 'niet_gekoppeld';
  let foutTekst = null, foutOp = 0, bezig = false, timer = null, volgende = 0;

  function bewaar(bestand, obj) {
    try {
      fs.mkdirSync(path.dirname(bestand), { recursive: true });
      const tmp = bestand + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(obj));
      fs.renameSync(tmp, bestand);
    } catch (e) { fout('Laden: opslaan in ' + path.basename(bestand) + ' mislukt: ' + (e && e.message ? e.message : e)); }
  }

  async function api(pad) {
    const r = await doFetch(BASIS + pad, { headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
    if (r.status === 429) {
      const ra = r.headers.get('retry-after');
      let wacht = parseInt(ra, 10) * 1000;
      if (!Number.isFinite(wacht)) { const d = Date.parse(ra || ''); wacht = Number.isFinite(d) ? d - Date.now() : 0; }
      const e = new Error('Plugchoice vraagt om even te wachten (te veel aanvragen, HTTP 429).'); e.wacht = Math.max(60e3, Math.min(6 * 3600e3, wacht || 0)); throw e;
    }
    if (r.status === 401 || r.status === 403) throw new Error('Plugchoice weigert het token (HTTP ' + r.status + '). Controleer plugchoice_token in de add-on-instellingen.');
    if (r.status === 404) throw new Error('Plugchoice kent deze site niet (HTTP 404). Controleer plugchoice_site in de add-on-instellingen.');
    if (!r.ok) throw new Error('Plugchoice antwoordde met HTTP ' + r.status + '.');
    return r.json();
  }

  async function zoekSite() {
    if (SITE_OPT) return SITE_OPT;
    if (cache.site && SITE_RE.test(cache.site)) return cache.site;
    const j = await api('/v3/chargers?per_page=100');
    const lijst = Array.isArray(j && j.data) ? j.data : [];
    for (const c of lijst) {
      const s = c && (c.site && (c.site.uuid || c.site.id) || c.site_uuid || c.site_id);
      if (typeof s === 'string' && SITE_RE.test(s)) return s;
    }
    throw new Error('Geen laadpaal-site gevonden bij Plugchoice. Vul plugchoice_site in bij de add-on-instellingen.');
  }

  async function haalTransacties(site) {
    const vanJaar = lokaleMaand(nu()).y - 1;
    let pad = '/v3/sites/' + encodeURIComponent(site) + '/transactions?limit=10000&filter[started_from]=' + vanJaar + '-01-01&sort=started_at';
    const alle = [];
    for (let pagina = 0; pagina < 20 && pad; pagina++) {
      const j = await api(pad);
      if (!j || !Array.isArray(j.data)) throw new Error('Onverwacht antwoord van Plugchoice (geen lijst met transacties).');
      alle.push(...j.data);
      const vlg = j.links && typeof j.links.next === 'string' ? j.links.next : null;
      pad = vlg && vlg.startsWith(BASIS + '/') ? vlg.slice(BASIS.length) : null;
    }
    return alle;
  }

  // Historiek van de laadstatus van beide auto's tijdens de laadbeurt → toewijzing.
  async function wijsToe(tx) {
    const ids = [ENT.volvoStatus, ENT.volvoPower, ENT.bmwStatus].filter(Boolean);
    const einde = Math.min(nu(), (tx.stop || nu()) + NA_MARGE);
    const res = await request({ type: 'history/history_during_period', start_time: new Date(tx.start).toISOString(), end_time: new Date(einde).toISOString(),
      entity_ids: ids, minimal_response: true, no_attributes: true, include_start_time_state: true }, 30000);
    if (!res || !res.success) return null;   // HA niet bereikbaar: later opnieuw
    const r = res.result || {};
    const unit = deps.eenheid ? deps.eenheid(ENT.volvoPower) : null;
    return bepaalAuto(tx, {
      volvoStatus: ENT.volvoStatus ? punten(r[ENT.volvoStatus]) : undefined,
      volvoPower: ENT.volvoPower ? punten(r[ENT.volvoPower]) : undefined,
      bmwStatus: ENT.bmwStatus ? punten(r[ENT.bmwStatus]) : undefined,
    }, { nu: nu(), bmwGekoppeld: !!ENT.bmwStatus, powerDrempel: /^kw$/i.test(unit || '') ? 0.1 : 100 });
  }

  async function toewijzen() {
    const t = nu();
    let gewijzigd = false;
    const nieuwVoorlopig = {};
    for (const tx of Object.values(cache.transacties)) {
      if (toewijzing[tx.id]) continue;
      if (tx.valid === false) continue;
      const einde = tx.stop || t;
      if (t - einde > HIST_MAX_OUD) { toewijzing[tx.id] = { auto: null, reden: 'geen_historiek', t }; gewijzigd = true; continue; }
      let r;
      try { r = await wijsToe(tx); } catch (e) { r = null; }
      if (!r) continue;
      const definitief = tx.stop && t - tx.stop >= DEFINITIEF_NA && !(r.reden === 'geen_historiek' && t - tx.stop < 2 * DAG);
      if (definitief) { toewijzing[tx.id] = { auto: r.auto, reden: r.reden, t }; gewijzigd = true; }
      else nieuwVoorlopig[tx.id] = { auto: r.auto, reden: r.reden, voorlopig: true };
    }
    voorlopig = nieuwVoorlopig;
    if (gewijzigd) bewaar(TW, toewijzing);
  }

  async function ververs() {
    if (!TOKEN || bezig) return;
    bezig = true;
    let wacht = INTERVAL;
    try {
      const site = await zoekSite();
      const ruw = await haalTransacties(site);
      const vanJaar = lokaleMaand(nu()).y - 1;
      const grens = Date.parse(vanJaar + '-01-01T00:00:00Z') - 2 * DAG;
      // Oudere transacties (buiten het opgevraagde venster) uit de cache behouden; de rest vervangen door het verse antwoord.
      const nieuw = {};
      for (const tx of Object.values(cache.transacties)) if (tx.start < grens) nieuw[tx.id] = tx;
      for (const d of ruw) { const tx = normaliseer(d); if (tx) nieuw[tx.id] = tx; }
      cache = { site, transacties: nieuw, bijgewerkt: nu() };
      bewaar(CACHE, cache);
      if (foutTekst) log('Laden: Plugchoice opnieuw bereikbaar (' + ruw.length + ' laadbeurten).');
      status = 'ok'; foutTekst = null;
      await toewijzen();
    } catch (e) {
      const m = String(e && e.name === 'TimeoutError' ? 'Plugchoice reageerde niet binnen 25 seconden.' : (e && e.message ? e.message : e)).slice(0, 300);
      if (m !== foutTekst) fout('Laden: ophalen bij Plugchoice mislukt: ' + m);
      status = 'fout'; foutTekst = m; foutOp = nu();
      if (e && e.wacht) wacht = Math.max(INTERVAL, e.wacht);
      // Met oude gegevens toch toewijzen (HA-historiek kan intussen beschikbaar zijn).
      try { if (Object.keys(cache.transacties).length) await toewijzen(); } catch { /* volgende keer */ }
    } finally {
      bezig = false;
      plan(wacht);
      broadcast(payload());
    }
  }
  function plan(ms) { clearTimeout(timer); volgende = Date.now() + ms; timer = setTimeout(ververs, ms); if (timer.unref) timer.unref(); }

  function payload() {
    const lijst = Object.values(cache.transacties);
    const jaren = maandTotalen(lijst, toewijzing, voorlopig);
    const huidig = lokaleMaand(nu());
    if (status !== 'niet_gekoppeld' && !jaren[huidig.y]) jaren[huidig.y] = Array.from({ length: 12 }, () => ({ volvo: 0, bmw: 0, onbekend: 0, n: 0 }));
    const redenen = {};
    for (const tx of lijst) {
      const tw = toewijzing[tx.id] || voorlopig[tx.id];
      const k = tw ? tw.reden : 'nog_niet';
      redenen[k] = (redenen[k] || 0) + 1;
    }
    return {
      type: 'laden', v: 1, status, fout: foutTekst, foutOp: foutOp || null, bijgewerkt: cache.bijgewerkt || null, prijs: PRIJS,
      jaar: huidig.y, maand: huidig.m, jaren: status === 'niet_gekoppeld' ? {} : jaren, aantal: lijst.length,
      actief: lijst.some((x) => !x.stop), redenen,
    };
  }
  function handleReq(client) { if (client.readyState === 1) client.send(JSON.stringify(payload())); }
  function start() {
    if (!TOKEN) { log('Laden per maand: niet gekoppeld (plugchoice_token is leeg).'); return; }
    log('Laden per maand: Plugchoice-koppeling actief' + (SITE_OPT ? '' : ' (site wordt automatisch gezocht)') + ', prijs ' + PRIJS + ' EUR/kWh.');
    plan(3000);
  }
  function stop() { clearTimeout(timer); }
  return { start, stop, ververs, handleReq, payload, _test: { toewijzen, get cache() { return cache; }, get toewijzing() { return toewijzing; }, get voorlopig() { return voorlopig; } } };
}

module.exports = { maak, bepaalAuto, maandTotalen, statusLaadt, lokaleMaand, leesPrijs, leesToken, punten, duurWaar, normaliseer };
