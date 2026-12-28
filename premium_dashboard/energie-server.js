'use strict';
// Energieberekeningen op de server (0.2.163).
// Principe: ÉÉN bron (Home Assistant-uurstatistieken), ÉÉN berekening (hier), ÉÉN tijdstip ("gegevens t/m ...").
// Tegels, kostentabel, berekening, stroomschema en Historiek lezen allemaal hetzelfde `kosten`-bericht,
// waardoor verbruik (kWh/m³) en kosten (EUR) nooit uit elkaar kunnen lopen.
//
// Afronding (zoals op een factuur): hoeveelheden worden afgerond (kWh en gas op 2, water op 3 decimalen),
// kosten per post worden afgerond op centen uit de afgeronde hoeveelheid, totalen zijn de som van de afgeronde posten.
// Alles wat het scherm toont is dus exact narekenbaar met een rekenmachine.
//
// Kwartierpieken: geschat uit de 5-minutenstatistieken van de afnametellers (HA bewaart die maar ±10 dagen);
// de dagpieken worden bewaard in /data/pieken.json zodat de maandpieken kunnen groeien. Officiële pieken worden alleen
// getoond als de meter ze zelf als sensor aanlevert (automatisch herkend); anders "Niet gekoppeld".

const fs = require('fs');
const path = require('path');

const TZ = 'Europe/Brussels';
const UUR = 3600e3, DAG = 864e5, KWARTIER = 900e3, VIJF_MIN = 300e3;

const IDS = {
  dag: 'sensor.electricity_meter_energieverbruik_tarief_1',        // OBIS 1.8.1 afname dag/piek
  nacht: 'sensor.electricity_meter_energieverbruik_tarief_2',      // OBIS 1.8.2 afname nacht/dal
  injDag: 'sensor.electricity_meter_energieproductie_tarief_1',    // OBIS 2.8.1 injectie dag
  injNacht: 'sensor.electricity_meter_energieproductie_tarief_2',  // OBIS 2.8.2 injectie nacht
  gas: 'sensor.gas_meter_gasverbruik',
  water: 'sensor.water_meter_waterverbruik',
  laden: 'sensor.volvo_ex40_oplaadvermogen',                       // vermogen (mean per uur) -> kWh
  airco0: 'sensor.gang_daikin_boven_energieverbruik_vandaag',      // dagteller kWh (reset om middernacht)
  airco1: 'sensor.keuken_daikin_beneden_energieverbruik_vandaag',
};
const KOSTEN_SLEUTELS = ['dag', 'nacht', 'injDag', 'injNacht', 'gas', 'water'];
const ALLE_SLEUTELS = Object.keys(IDS);
const PERIODEN = ['vandaag', 'gisteren', 'week', 'maand', 'jaar', 'alles'];

// ---------- Tijd in Europe/Brussels (zomer-/wintertijd correct) ----------
const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function delen(ms) {
  const o = {};
  for (const p of FMT.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}
const pad = (n) => (n < 10 ? '0' : '') + n;
function dagSleutel(ms) { const p = delen(ms); return p.y + '-' + pad(p.m) + '-' + pad(p.d); }
function maandSleutel(ms) { const p = delen(ms); return p.y + '-' + pad(p.m); }
function offsetMs(ms) { const p = delen(ms); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; }
// Lokale wandtijd (jaar, maand 1-12, dag, uur) naar ms; maand/dag/uur mogen overlopen (Date.UTC normaliseert).
function lokaalNaarMs(y, m, d, h) {
  const gok = Date.UTC(y, m - 1, d, h || 0, 0, 0);
  let t = gok - offsetMs(gok);
  t = gok - offsetMs(t);
  return t;
}
const middernacht = (y, m, d) => lokaalNaarMs(y, m, d, 0);
const dagenInMaand = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const r2 = (x) => Math.round(x * 100 + (x < 0 ? -1e-9 : 1e-9)) / 100;
const r3 = (x) => Math.round(x * 1000 + (x < 0 ? -1e-9 : 1e-9)) / 1000;
const r4 = (x) => Math.round(x * 10000) / 10000;
const nul = (x) => (x === 0 ? 0 : x);   // vermijdt -0

function ondergrens(arr, t) {   // eerste index met arr[i].t >= t (arr gesorteerd op t)
  let lo = 0, hi = arr.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].t < t) lo = mid + 1; else hi = mid; }
  return lo;
}

// ---------- Perioden ----------
// T = einde van het laatste afgesloten uur met gegevens; Tc = max(T, begin van vandaag).
function maakVensters(nu, Tc, eersteUur) {
  const p = delen(nu);
  const dag = (n) => middernacht(p.y, p.m, p.d + n);
  const D0 = dag(0);
  return {
    vandaag: [D0, Math.max(Tc, D0)],
    gisteren: [dag(-1), D0],
    week: [dag(-6), Math.max(Tc, D0)],
    maand: [middernacht(p.y, p.m, 1), Math.max(Tc, D0)],
    jaar: [middernacht(p.y, 1, 1), Math.max(Tc, D0)],
    alles: [eersteUur === null ? D0 : Math.min(eersteUur, D0), Math.max(Tc, D0)],
  };
}
// Gelijkwaardig vorig venster: zelfde lengte en dezelfde lokale uren. Geeft { van, tot } of { reden }.
function vorigVenster(periode, v, nu) {
  const p = delen(nu);
  const dag = (n) => middernacht(p.y, p.m, p.d + n);
  const D0 = dag(0);
  const [van, tot] = v[periode];
  const verstreken = tot - D0;   // ms sinds middernacht vandaag (voor vandaag/week)
  if (periode === 'alles') return { reden: 'Geen vergelijking voor "Alles".' };
  if (tot <= van) return { reden: 'Nog geen volledig uur in deze periode.' };
  if (periode === 'vandaag') return { van: dag(-1), tot: dag(-1) + verstreken };
  if (periode === 'gisteren') return { van: dag(-2), tot: dag(-1) };
  if (periode === 'week') return { van: dag(-13), tot: dag(-7) + verstreken };
  const pt = delen(tot);   // lokale einddatum van het huidige venster
  if (periode === 'maand') {
    const py = pt.m === 1 ? pt.y - 1 : pt.y, pm = pt.m === 1 ? 12 : pt.m - 1;
    if (pt.d > dagenInMaand(py, pm)) return { reden: 'De vorige maand is korter dan de verstreken tijd van deze maand.' };
    return { van: middernacht(py, pm, 1), tot: lokaalNaarMs(py, pm, pt.d, pt.h) };
  }
  if (periode === 'jaar') return { van: middernacht(pt.y - 1, 1, 1), tot: lokaalNaarMs(pt.y - 1, pt.m, pt.d, pt.h) };
  return { reden: 'Onbekende periode.' };
}
// Emmers (grafiekstaven) in een venster: 'uur' | 'dag' | 'maand'.
function maakEmmers(van, tot, soort) {
  const out = [];
  if (tot <= van) return out;
  if (soort === 'uur') { for (let a = van; a < tot; a += UUR) out.push([a, Math.min(a + UUR, tot)]); return out; }
  if (soort === 'dag') {
    const p = delen(van);
    for (let i = 0; i < 400; i++) {
      const a = Math.max(middernacht(p.y, p.m, p.d + i), van), b = Math.min(middernacht(p.y, p.m, p.d + i + 1), tot);
      if (a >= tot) break;
      if (b > a) out.push([a, b]);
    }
    return out;
  }
  const p = delen(van);
  for (let i = 0; i < 400; i++) {
    const a = Math.max(middernacht(p.y, p.m + i, 1), van), b = Math.min(middernacht(p.y, p.m + i + 1, 1), tot);
    if (a >= tot) break;
    if (b > a) out.push([a, b]);
  }
  return out;
}

// ---------- Module ----------
function maak(deps) {
  const request = deps.request;
  const getTarieven = deps.tarieven;
  const broadcast = deps.broadcast || (() => {});
  const log = deps.log || console.log;
  const fout = deps.fout || console.error;
  const PIEK_BESTAND = deps.piekBestand || '/data/pieken.json';

  const tabel = new Map();          // uurstart(ms) -> { t, dag, nacht, ... }
  const ents = new Map();           // entity_id -> { unit, naam } voor bekende entiteiten uit get_states
  let entsBekend = false;
  // Officiële piek-sensoren van de digitale meter (HA-integratie dsmr, Belgische meter 5B), automatisch herkend:
  //  maand = 1-0:1.6.0 "Maximale vraag huidige maand" (hoogste afgesloten kwartier van de lopende maand)
  //  hist  = 0-0:98.1.0 "Historische maandelijkse piekvraag" (attribuut monthly_peaks met tijdstip; vanaf HA 2026.12)
  // De sensor "Huidige gemiddelde vraag" (1.4.0) is een lopend gemiddelde van een nog niet afgesloten kwartier en wordt bewust NIET gebruikt.
  const off = { maand: null, hist: null };
  let geladen = false, geladenOp = 0, bezig = null;
  let cache = null, cacheSleutel = '';
  let laatstVerzonden = null;
  let timer = null, gestart = false;

  // ----- Herkenning entiteiten (alleen server-intern; niets hiervan gaat naar de browser) -----
  // Exacte (vertaalde) sensornamen; nooit op losse woorden als "piek", "max" of "vermogen" matchen
  // (valse positieven: spanningspieken, maximaal vermogen per fase, verbruikt vermogen, ...).
  const RE_ID = {
    maand: /^sensor\.(?:[a-z0-9_]*_)?(?:maximale_vraag_huidige_maand|maximum_demand_current_month)(?:_\d+)?$/,
    hist: /^sensor\.(?:[a-z0-9_]*_)?(?:historische_maandelijkse_piekvraag|historical_monthly_maximum_demand)(?:_\d+)?$/,
  };
  const RE_NAAM = {
    maand: /\b(?:maximale\s+vraag\s+huidige\s+maand|maximum\s+demand\s+current\s+month)\b/i,
    hist: /\b(?:historische\s+maandelijkse\s+piekvraag|historical\s+monthly\s+maximum\s+demand)\b/i,
  };
  function herkenPiekSensor(s) {
    if (!s || typeof s.entity_id !== 'string' || !/^sensor\./.test(s.entity_id)) return null;
    const a = s.attributes || {};
    const unit = a.unit_of_measurement;
    if (unit !== 'kW' && unit !== 'W') return null;
    if (a.device_class && a.device_class !== 'power') return null;
    const id = s.entity_id.toLowerCase(), naam = String(a.friendly_name || '');
    for (const soort of ['maand', 'hist']) if (RE_ID[soort].test(id) || RE_NAAM[soort].test(naam)) return { soort, id: s.entity_id, unit };
    return null;
  }
  // monthly_peaks: [{ month: 'YYYY-MM', peak: kW, occurred: ISO-tijdstip van het kwartier }]
  function leesMaandpieken(a, unit) {
    const f = unit === 'W' ? 0.001 : 1;
    const lijst = a && Array.isArray(a.monthly_peaks) ? a.monthly_peaks : [];
    const out = [];
    for (const x of lijst) {
      if (!x || typeof x !== 'object') continue;
      const kw = Number(x.peak) * f;
      if (!(typeof x.month === 'string' && /^\d{4}-\d{2}$/.test(x.month)) || !Number.isFinite(kw) || kw < 0 || kw >= 200) continue;
      const t = Date.parse(x.occurred);
      out.push({ m: x.month, kw: r3(kw), t: Number.isFinite(t) ? kwartierStart(t) : null, nauwkeurig: Number.isFinite(t) ? 'kwartier' : null, bron: 'meter' });
    }
    return out;
  }
  // Het meterregister geeft het tijdstip aan het EINDE van het kwartier; wij tonen het begin van dat kwartier.
  const kwartierStart = (eind) => Math.round(eind / KWARTIER) * KWARTIER - KWARTIER;
  function neemStates(lijst) {
    if (!Array.isArray(lijst)) return;
    ents.clear();
    const bekend = new Set(Object.values(IDS));
    let maand = null, hist = null;
    for (const s of lijst) {
      if (!s || typeof s.entity_id !== 'string') continue;
      const a = s.attributes || {};
      if (bekend.has(s.entity_id)) ents.set(s.entity_id, { unit: a.unit_of_measurement || '', naam: a.friendly_name || '' });
      const h = herkenPiekSensor(s);
      if (!h) continue;
      if (h.soort === 'maand' && !maand) maand = { id: h.id, unit: h.unit };
      if (h.soort === 'hist' && !hist) hist = { id: h.id, unit: h.unit, peaks: leesMaandpieken(a, h.unit) };
    }
    entsBekend = true;
    off.maand = maand; off.hist = hist;
    if (maand || hist) log('Energie: officiële piek-sensoren herkend: ' + JSON.stringify({ maand: maand && maand.id, historiek: hist && hist.id, maandenInHistoriek: hist ? hist.peaks.length : 0 }));
    else log('Energie: geen officiële piek-sensoren gevonden; kwartierpieken worden geschat uit de afnametellers.');
  }
  // Staatwijziging (state_changed): alleen de historiek-sensor volgen (verandert hooguit eens per maand).
  function neemState(s) {
    if (!off.hist || !s || s.entity_id !== off.hist.id) return;
    const peaks = leesMaandpieken(s.attributes || {}, off.hist.unit);
    if (JSON.stringify(peaks) === JSON.stringify(off.hist.peaks)) return;
    off.hist.peaks = peaks;
    broadcast(piekPayload());
  }
  const gekoppeld = () => {
    const g = {};
    for (const k of ALLE_SLEUTELS) g[k] = entsBekend ? ents.has(IDS[k]) : heeftData(k);
    return g;
  };
  function heeftData(k) { for (const r of tabel.values()) if (r[k] !== undefined) return true; return false; }

  // ----- Uurtabel laden -----
  function ladenFactor() {   // laadvermogen -> kW
    const e = ents.get(IDS.laden);
    if (e && e.unit === 'W') return 1 / 1000;
    if (e && e.unit === 'kW') return 1;
    return null;
  }
  async function laadBlok(van, tot) {
    const r = await request({ type: 'recorder/statistics_during_period', start_time: new Date(van).toISOString(), end_time: new Date(tot).toISOString(), statistic_ids: Object.values(IDS), period: 'hour', types: ['change', 'mean'] }, 90000);
    if (!r.success || !r.result) throw new Error(r.error && r.error.message ? r.error.message : 'onbekende fout');
    let aantal = 0;
    const factor = ladenFactor();
    const ladenRijen = [];
    for (const k of ALLE_SLEUTELS) {
      for (const pt of (r.result[IDS[k]] || [])) {
        const ms = typeof pt.start === 'number' ? pt.start : Date.parse(pt.start);
        if (!Number.isFinite(ms)) continue;
        const t = Math.floor(ms / UUR) * UUR;
        let rij = tabel.get(t);
        if (!rij) { rij = { t }; tabel.set(t, rij); }
        if (k === 'laden') {
          const m = Number(pt.mean);
          if (Number.isFinite(m)) ladenRijen.push([rij, m]);
        } else {
          const c = Number(pt.change);
          if (Number.isFinite(c)) { rij[k] = c < 0 ? 0 : c; aantal++; }
        }
      }
    }
    // Eenheid van het laadvermogen: uit de staat, anders schatten op grootteorde (W-waarden zijn groot).
    if (ladenRijen.length) {
      let f = factor;
      if (f === null) f = Math.max(...ladenRijen.map((x) => Math.abs(x[1]))) > 50 ? 1 / 1000 : 1;
      for (const [rij, m] of ladenRijen) rij.laden = m * f < 0 ? 0 : m * f;   // kW x 1 u = kWh
      aantal += ladenRijen.length;
    }
    return aantal;
  }
  async function laadAlles() {
    const nu = Date.now(), p = delen(nu);
    const start = middernacht(p.y - 2, 1, 1);
    let totaal = 0;
    for (let a = start; a < nu; a += 92 * DAG) totaal += await laadBlok(a, Math.min(a + 92 * DAG, nu));
    log('Energie: uurstatistieken geladen (' + totaal + ' waarden, ' + tabel.size + ' uren).');
  }
  async function laadRecent() {
    const nu = Date.now(), p = delen(nu);
    await laadBlok(middernacht(p.y, p.m, p.d - 3), nu);
  }
  // Eén aanvraag tegelijk; verse gegevens (maxLeeftijd) worden niet opnieuw opgehaald.
  function zorgVoorData(maxLeeftijd) {
    if (bezig) return bezig;
    const leeftijd = Date.now() - geladenOp;
    if (geladen && leeftijd < (maxLeeftijd === undefined ? 5 * 60e3 : maxLeeftijd)) return Promise.resolve();
    bezig = (async () => {
      try {
        if (!geladen) { await laadAlles(); geladen = true; } else await laadRecent();
        geladenOp = Date.now();
      } finally { bezig = null; }
    })();
    return bezig;
  }

  // ----- Berekening -----
  function sorteerUren() { return [...tabel.values()].sort((a, b) => a.t - b.t); }
  function somVenster(rijen, van, tot, ctx) {
    const lo = ondergrens(rijen, van), hi = ondergrens(rijen, tot);
    const s = {}, u = {};
    for (const k of ALLE_SLEUTELS) { s[k] = 0; u[k] = 0; }
    let alle = 0, ladenNet = 0, ladenEur = 0, ladenEurOk = true;
    const aircoNet = [0, 0], aircoEur = [0, 0];
    const T = ctx.T;
    const tariefOk = T.stroom_piek != null && T.stroom_dal != null;
    for (let i = lo; i < hi; i++) {
      const r = rijen[i];
      for (const k of ALLE_SLEUTELS) if (r[k] !== undefined) { s[k] += r[k]; u[k]++; }
      let vol = true;
      for (const k of ctx.kostenSleutels) if (r[k] === undefined) { vol = false; break; }
      if (vol) alle++;
      const afn = (r.dag || 0) + (r.nacht || 0);
      const prijs = afn > 0 && tariefOk ? ((r.dag || 0) * T.stroom_piek + (r.nacht || 0) * T.stroom_dal) / afn : (tariefOk ? 0 : null);
      if (r.laden !== undefined) {
        const net = Math.min(r.laden, afn);
        ladenNet += net;
        if (prijs === null) ladenEurOk = false; else ladenEur += net * prijs;
      }
      for (let j = 0; j < 2; j++) {
        const x = r['airco' + j];
        if (x === undefined) continue;
        const net = Math.min(x, afn);
        aircoNet[j] += net;
        if (prijs !== null) aircoEur[j] += net * prijs;
      }
    }
    return { s, u, alle, verwacht: Math.max(0, Math.round((tot - van) / UUR)), ladenNet, ladenEur: ladenEurOk ? ladenEur : null, aircoNet, aircoEur, tariefOk };
  }
  // Afgeronde hoeveelheden + kosten in centen (factuurlogica).
  function samenvatting(som, gek, T) {
    const s = som.s;
    const q = {
      dag: r2(s.dag), nacht: r2(s.nacht), inj: r2(s.injDag + s.injNacht), gas: r2(s.gas), water: r3(s.water),
      laden: r2(s.laden), airco0: r2(s.airco0), airco1: r2(s.airco1),
    };
    q.afname = r2(q.dag + q.nacht);
    const cent = (hoev, tarief) => (tarief === null || tarief === undefined ? null : Math.round(hoev * tarief * 100 + 1e-7));
    const dagC = cent(q.dag, T.stroom_piek), nachtC = cent(q.nacht, T.stroom_dal);
    const gekElec = gek.dag || gek.nacht;
    let elecC = null;
    if (gekElec) {
      const delen2 = [];
      if (gek.dag) delen2.push(dagC);
      if (gek.nacht) delen2.push(nachtC);
      elecC = delen2.some((x) => x === null) ? null : delen2.reduce((a, b) => a + b, 0);
    }
    const gekInj = gek.injDag || gek.injNacht;
    const injC = gekInj ? cent(q.inj, T.injectie) : null;
    const gasC = gek.gas ? cent(q.gas, T.gas) : null;
    const waterC = gek.water ? cent(q.water, T.water) : null;
    const posten = [];
    if (gekElec) posten.push(elecC);
    if (gekInj) posten.push(injC === null ? null : -injC);
    if (gek.gas) posten.push(gasC);
    if (gek.water) posten.push(waterC);
    const nettoC = posten.length && posten.every((x) => x !== null) ? posten.reduce((a, b) => a + b, 0) : null;
    const eur = (c) => (c === null ? null : nul(c / 100));
    return {
      q,
      eur: { dag: eur(dagC), nacht: eur(nachtC), elec: eur(elecC), inj: eur(injC), gas: eur(gasC), water: eur(waterC), netto: eur(nettoC) },
      extra: {
        laden: som.u.laden ? { kwh: r2(som.ladenNet), eur: som.ladenEur === null ? null : r2(som.ladenEur) } : null,
        afnameExLaden: som.u.laden ? r2(Math.max(0, q.afname - r2(som.ladenNet))) : null,
        airco0: som.u.airco0 ? { kwh: r2(som.aircoNet[0]), eur: som.tariefOk ? r2(som.aircoEur[0]) : null } : null,
        airco1: som.u.airco1 ? { kwh: r2(som.aircoNet[1]), eur: som.tariefOk ? r2(som.aircoEur[1]) : null } : null,
      },
    };
  }
  // Staaf (emmer) met ongeronde waarden voor grafieken.
  function maakPunt(rijen, a, b, ctx) {
    const som = somVenster(rijen, a, b, ctx);
    const s = som.s, T = ctx.T, gek = ctx.gek;
    const heeft = (k) => som.u[k] > 0;
    const kwh = {
      dag: heeft('dag') ? r4(s.dag) : null, nacht: heeft('nacht') ? r4(s.nacht) : null,
      afname: heeft('dag') || heeft('nacht') ? r4(s.dag + s.nacht) : null,
      inj: heeft('injDag') || heeft('injNacht') ? r4(s.injDag + s.injNacht) : null,
      gas: heeft('gas') ? r4(s.gas) : null, water: heeft('water') ? r4(s.water) : null,
      laden: heeft('laden') ? r4(som.ladenNet) : null, airco0: heeft('airco0') ? r4(som.aircoNet[0]) : null, airco1: heeft('airco1') ? r4(som.aircoNet[1]) : null,
    };
    const eurOf = (hoev, tarief) => (hoev === null || tarief === null || tarief === undefined ? null : r4(hoev * tarief));
    const zonderNull = (o) => { const r = {}; for (const [k, x] of Object.entries(o)) if (x !== null) r[k] = x; return r; };
    const elec = (T.stroom_piek != null && T.stroom_dal != null && kwh.afname !== null) ? r4((kwh.dag || 0) * T.stroom_piek + (kwh.nacht || 0) * T.stroom_dal) : null;
    const inj = eurOf(kwh.inj, T.injectie), gasE = eurOf(kwh.gas, T.gas), waterE = eurOf(kwh.water, T.water);
    const delenNetto = [];
    if (gek.dag || gek.nacht) delenNetto.push(elec);
    if (gek.injDag || gek.injNacht) delenNetto.push(inj === null ? null : -inj);
    if (gek.gas) delenNetto.push(gasE);
    if (gek.water) delenNetto.push(waterE);
    const netto = delenNetto.length && delenNetto.every((x) => x !== null) ? r4(delenNetto.reduce((x, y) => x + y, 0)) : null;
    const alle = som.alle;
    return { t: a, e: b, n: som.verwacht, u: alle, kwh: zonderNull(kwh), eur: zonderNull({ elec, inj, gas: gasE, water: waterE, netto }) };
  }
  function bereken() {
    const nu = Date.now();
    const rijen = sorteerUren();
    const T = Object.assign({}, getTarieven() || {});
    const gek = gekoppeld();
    const data = {};
    for (const k of ALLE_SLEUTELS) data[k] = false;
    for (const r of rijen) for (const k of ALLE_SLEUTELS) if (r[k] !== undefined) data[k] = true;
    const kostenSleutels = KOSTEN_SLEUTELS.filter((k) => gek[k] && data[k]);
    const ctx = { T, gek, kostenSleutels };
    // Einde van het laatste uur waarvoor minstens één kostenmeter gegevens heeft (max. tot het huidige uur).
    const huidigUur = Math.floor(nu / UUR) * UUR;
    let laatste = null, eerste = null;
    for (const r of rijen) {
      if (!KOSTEN_SLEUTELS.some((k) => r[k] !== undefined)) continue;
      if (eerste === null) eerste = r.t;
      laatste = r.t;
    }
    const T_ = laatste === null ? huidigUur : Math.min(laatste + UUR, huidigUur);
    const v = maakVensters(nu, T_, eerste);
    const heeftTarieven = ['stroom_piek', 'stroom_dal', 'injectie', 'gas', 'water'].some((k) => T[k] != null);

    const out = {
      type: 'kosten', v: 2, berekend: nu, nu, gegevensTot: laatste === null ? null : T_, tz: TZ,
      tarief: {}, tarieven: heeftTarieven, vanaf: eerste === null ? null : dagSleutel(eerste), eersteUur: eerste,
      gekoppeld: gek, heeftData: data,
      periodes: {}, rijen: { elec: {}, injectie: {}, gas: {}, water: {}, netto: {} }, verbruik: {}, dekking: {}, extra: {}, reeksen: {}, vergelijking: {},
    };
    for (const k of ['stroom_piek', 'stroom_dal', 'injectie', 'gas', 'water', 'capaciteit']) if (T[k] != null) out.tarief[k] = T[k];
    if (laatste === null) { out.rijen = null; return out; }

    for (const p of PERIODEN) {
      const [van, tot] = v[p];
      const som = somVenster(rijen, van, tot, ctx);
      const sm = samenvatting(som, gek, T);
      out.periodes[p] = { van, tot, uren: som.verwacht };
      out.rijen.elec[p] = sm.eur.elec; out.rijen.injectie[p] = sm.eur.inj; out.rijen.gas[p] = sm.eur.gas; out.rijen.water[p] = sm.eur.water; out.rijen.netto[p] = sm.eur.netto;
      out.verbruik[p] = Object.assign({}, sm.q, { eurDag: sm.eur.dag, eurNacht: sm.eur.nacht });
      out.extra[p] = sm.extra;
      const perMeter = {};
      for (const k of ALLE_SLEUTELS) perMeter[k] = { uren: som.u[k], verwacht: som.verwacht };
      out.dekking[p] = { uren: som.alle, verwacht: som.verwacht, fractie: som.verwacht ? r4(som.alle / som.verwacht) : null, perMeter };
      // Emmersoort: uur (vandaag/gisteren), dag (week/maand), maand of dag (jaar/alles, naargelang de spanwijdte van de gegevens)
      const begin = eerste === null ? van : Math.max(van, eerste);
      const soort = p === 'vandaag' || p === 'gisteren' ? 'uur' : (p === 'jaar' || p === 'alles') ? ((tot - begin) > 92 * DAG ? 'maand' : 'dag') : 'dag';
      // Vergelijking met een gelijkwaardige vorige periode (alleen bij voldoende gegevens in beide vensters)
      const vw = vorigVenster(p, v, nu);
      const vgl = { geldig: false, reden: vw.reden || null, huidig: { van, tot }, vorig: null };
      if (!vw.reden) {
        const somV = somVenster(rijen, vw.van, vw.tot, ctx);
        const smV = samenvatting(somV, gek, T);
        const eisUren = ctx.kostenSleutels.length ? ctx.kostenSleutels : KOSTEN_SLEUTELS.filter((k) => gek[k]);
        const dek = (sv) => Math.min(...eisUren.map((k) => (sv.verwacht ? sv.u[k] / sv.verwacht : 0)));
        const dekH = Math.min(...eisUren.map((k) => (som.verwacht ? som.u[k] / som.verwacht : 0)));
        const dekV = eisUren.length ? dek(somV) : 0;
        vgl.vorig = { van: vw.van, tot: vw.tot, uren: somV.verwacht, dekking: r4(dekV), q: Object.assign({}, smV.q, { eurDag: smV.eur.dag, eurNacht: smV.eur.nacht }), eur: smV.eur, extra: smV.extra };
        vgl.huidigDekking = r4(dekH);
        if (!eisUren.length) vgl.reden = 'Geen gekoppelde meters met gegevens.';
        else if (dekV < 0.95) {
          const dagenV = Math.round(somV.verwacht / 24 * 10) / 10;
          const aanwezig = Math.round(Math.max(...eisUren.map((k) => somV.u[k])) / 24 * 10) / 10;
          vgl.reden = 'Vorige periode heeft onvoldoende gegevens (' + aanwezig.toLocaleString('nl-BE') + ' van ' + dagenV.toLocaleString('nl-BE') + ' dagen' + (eerste !== null ? '; historiek vanaf ' + dagSleutel(eerste).split('-').reverse().join('-') : '') + ').';
        } else if (dekH < 0.95) vgl.reden = 'Deze periode heeft onvoldoende gegevens om te vergelijken.';
        else vgl.geldig = true;
        if (vgl.geldig) {
          const emV = maakEmmers(vw.van, vw.tot, soort);
          vgl.vorig.reeks = emV.map(([a, b]) => maakPunt(rijen, a, b, ctx));
        }
      }
      // Grafiekreeks: zonder geldige vergelijking beginnen we bij de eerste emmer met gegevens (geen lege staven vooraan)
      let reeksVan = van;
      if (!vgl.geldig && eerste !== null && eerste > van && soort !== 'uur') {
        const pe = delen(eerste);
        reeksVan = Math.max(van, soort === 'maand' ? middernacht(pe.y, pe.m, 1) : middernacht(pe.y, pe.m, pe.d));
      }
      const emmers = maakEmmers(reeksVan, tot, soort);
      out.reeksen[p] = { soort, van: reeksVan, punten: emmers.map(([a, b]) => maakPunt(rijen, a, b, ctx)) };
      if (p === 'vandaag' || p === 'gisteren') {
        const dagStart = van, volgende = p === 'vandaag' ? middernacht(delen(van).y, delen(van).m, delen(van).d + 1) : tot;
        out.reeksen[p].dagUren = Math.round((volgende - dagStart) / UUR);
        out.reeksen[p].dagStart = dagStart;
      }
      out.vergelijking[p] = vgl;
    }
    return out;
  }
  function tariefSleutel() { return JSON.stringify(getTarieven() || {}); }
  async function kosten() {
    let fout1 = null;
    try { await zorgVoorData(); } catch (e) { fout1 = e; fout('Energie: statistieken ophalen mislukt: ' + (e && e.message ? e.message : e)); }
    if (!tabel.size && !geladen) return null;
    const sleutel = tariefSleutel() + '|' + geladenOp + '|' + (entsBekend ? 1 : 0) + '|' + Math.floor(Date.now() / UUR);
    if (!cache || cacheSleutel !== sleutel) { cache = bereken(); cacheSleutel = sleutel; }
    return fout1 && cache ? Object.assign({}, cache, { verouderd: true }) : cache;
  }
  async function handleKosten(client) {
    log('Kosten: aanvraag van scherm ontvangen');
    const k = await kosten().catch((e) => { fout('Kosten: fout bij berekenen: ' + (e && e.stack ? e.stack : e)); return null; });
    if (client.readyState === 1) client.send(JSON.stringify(k || { type: 'kosten', v: 2, rijen: null }));
  }

  // ---------- Kwartierpieken ----------
  let pieken = { versie: 1, dagen: {}, bijgewerkt: 0 };
  try {
    const j = JSON.parse(fs.readFileSync(PIEK_BESTAND, 'utf8'));
    if (j && typeof j === 'object' && j.dagen && typeof j.dagen === 'object') {
      for (const [d, x] of Object.entries(j.dagen)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && x && Number.isFinite(x.kw) && Number.isFinite(x.t) && x.kw >= 0 && x.kw < 200) pieken.dagen[d] = { kw: x.kw, t: x.t, n: Number.isFinite(x.n) ? x.n : 0 };
      }
      pieken.bijgewerkt = Number(j.bijgewerkt) || 0;
    }
  } catch { /* nog geen pieken bewaard */ }
  function piekenOpslaan() {
    try {
      fs.mkdirSync(path.dirname(PIEK_BESTAND), { recursive: true });
      const tmp = PIEK_BESTAND + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(pieken));
      fs.renameSync(tmp, PIEK_BESTAND);
    } catch (e) { fout('Energie: pieken opslaan mislukt: ' + (e && e.message ? e.message : e)); }
  }
  let kwartierTot = null;   // einde van het laatste volledige kwartier (ms)
  let officieel = { maanden: [], bijgewerkt: 0 };   // maandpieken uit de statistieken van sensor 1.6.0 (de historiek-sensor wordt live gelezen)
  async function piekVerversen() {
    const nu = Date.now();
    const r = await request({ type: 'recorder/statistics_during_period', start_time: new Date(nu - 11 * DAG).toISOString(), end_time: new Date(nu).toISOString(), statistic_ids: [IDS.dag, IDS.nacht], period: '5minute', types: ['change'] }, 90000);
    if (!r.success || !r.result) throw new Error(r.error && r.error.message ? r.error.message : 'onbekende fout');
    const slots = new Map();   // slotstart -> { dag, nacht }
    const aanwezig = { dag: false, nacht: false };
    for (const k of ['dag', 'nacht']) {
      for (const pt of (r.result[IDS[k]] || [])) {
        const ms = typeof pt.start === 'number' ? pt.start : Date.parse(pt.start);
        const c = Number(pt.change);
        if (!Number.isFinite(ms) || !Number.isFinite(c)) continue;
        const t = Math.floor(ms / VIJF_MIN) * VIJF_MIN;
        let s = slots.get(t); if (!s) { s = {}; slots.set(t, s); }
        s[k] = c < 0 ? 0 : c; aanwezig[k] = true;
      }
    }
    const vereist = ['dag', 'nacht'].filter((k) => aanwezig[k]);
    if (!vereist.length) { kwartierTot = null; return false; }
    const kwartieren = new Map();   // kwartierstart -> kWh
    const kwStarts = new Set();
    for (const t of slots.keys()) kwStarts.add(Math.floor(t / KWARTIER) * KWARTIER);
    let laatsteVolledig = null;
    for (const q of kwStarts) {
      let ok = true, kwh = 0;
      for (let i = 0; i < 3; i++) {
        const s = slots.get(q + i * VIJF_MIN);
        if (!s || vereist.some((k) => s[k] === undefined)) { ok = false; break; }
        for (const k of vereist) kwh += s[k];
      }
      if (!ok) continue;
      kwartieren.set(q, kwh);
      if (laatsteVolledig === null || q > laatsteVolledig) laatsteVolledig = q;
    }
    kwartierTot = laatsteVolledig === null ? null : laatsteVolledig + KWARTIER;
    let gewijzigd = false;
    const perDag = {};
    for (const [q, kwh] of [...kwartieren].sort((a, b) => a[0] - b[0])) {   // chronologisch + op 4 decimalen afgerond: bij gelijke waarden telt het eerste kwartier (geen toeval door kommafouten)
      const kw = r4(kwh * 4);
      if (!(kw >= 0 && kw < 200)) continue;   // onzinwaarden (meterfout) negeren
      const d = dagSleutel(q);
      const x = perDag[d] || (perDag[d] = { kw: -1, t: 0, n: 0 });
      x.n++;
      if (kw > x.kw) { x.kw = kw; x.t = q; }
    }
    for (const [d, x] of Object.entries(perDag)) {
      const oud = pieken.dagen[d];
      const nieuw = oud ? { kw: oud.kw >= x.kw ? oud.kw : x.kw, t: oud.kw >= x.kw ? oud.t : x.t, n: Math.max(oud.n, x.n) } : { kw: x.kw, t: x.t, n: x.n };
      nieuw.kw = r4(nieuw.kw);
      if (!oud || oud.kw !== nieuw.kw || oud.t !== nieuw.t || oud.n !== nieuw.n) { pieken.dagen[d] = nieuw; gewijzigd = true; }
    }
    // Beperk tot de laatste 800 dagen.
    const sleutels = Object.keys(pieken.dagen).sort();
    if (sleutels.length > 800) { for (const d of sleutels.slice(0, sleutels.length - 800)) delete pieken.dagen[d]; gewijzigd = true; }
    pieken.bijgewerkt = nu;
    if (gewijzigd) piekenOpslaan();
    return gewijzigd;
  }
  // Maandpieken uit de uurstatistieken (max) van sensor 1.6.0 "Maximale vraag huidige maand".
  // Die sensor is een lopend maandmaximum dat nooit daalt binnen de maand en op de 1e terugvalt. Het eerste uur van elke
  // maand wordt overgeslagen: de reset gebeurt soms pas enkele seconden na middernacht (HA-issue #189835) en dat uur zou
  // anders de piek van de vorige maand kunnen meenemen. Een echte piek in dat uur blijft zichtbaar in de volgende uren.
  async function officieelVerversen() {
    const nu = Date.now(), p = delen(nu);
    if (!off.maand) { officieel = { maanden: [], bijgewerkt: nu }; return; }
    const f = off.maand.unit === 'W' ? 0.001 : 1;
    const r = await request({ type: 'recorder/statistics_during_period', start_time: new Date(middernacht(p.y, p.m - 12, 1)).toISOString(), end_time: new Date(nu).toISOString(), statistic_ids: [off.maand.id], period: 'hour', types: ['max'] }, 90000);
    if (!r.success || !r.result) throw new Error(r.error && r.error.message ? r.error.message : 'onbekende fout');
    const perMaand = new Map();
    for (const pt of (r.result[off.maand.id] || [])) {
      const ms = typeof pt.start === 'number' ? pt.start : Date.parse(pt.start);
      const mx = Number(pt.max) * f;
      if (!Number.isFinite(ms) || !Number.isFinite(mx) || mx < 0 || mx >= 200) continue;
      const d = delen(ms);
      if (d.d === 1 && d.h === 0) continue;
      const m = maandSleutel(ms);
      let lijst = perMaand.get(m); if (!lijst) { lijst = []; perMaand.set(m, lijst); }
      lijst.push([ms, mx]);
    }
    const maanden = [];
    for (const [m, rijen] of perMaand) {
      let best = -1;
      for (const [, mx] of rijen) if (mx > best) best = mx;
      const eerste = rijen.find(([, mx]) => mx >= best - 0.0005);
      if (best >= 0 && eerste) maanden.push({ m, kw: r3(best), t: eerste[0], nauwkeurig: 'uur', bron: 'meter' });
    }
    maanden.sort((a, b) => (a.m < b.m ? -1 : 1));
    // Verfijn het tijdstip van de lopende maand tot het kwartier (5-minutenstatistieken bestaan maar ±10 dagen).
    const cur = maanden.find((x) => x.m === maandSleutel(nu));
    if (cur && nu - cur.t < 9 * DAG) {
      try {
        const r5 = await request({ type: 'recorder/statistics_during_period', start_time: new Date(cur.t).toISOString(), end_time: new Date(cur.t + UUR).toISOString(), statistic_ids: [off.maand.id], period: '5minute', types: ['max'] }, 30000);
        const rij = r5.success && r5.result ? (r5.result[off.maand.id] || []).find((pt) => Number(pt.max) * f >= cur.kw - 0.0005) : null;
        if (rij) {
          const slot = typeof rij.start === 'number' ? rij.start : Date.parse(rij.start);
          if (Number.isFinite(slot)) { cur.t = Math.floor(slot / KWARTIER) * KWARTIER - KWARTIER; cur.nauwkeurig = 'kwartier'; }
        }
      } catch { /* uurnauwkeurigheid blijft */ }
    }
    officieel = { maanden, bijgewerkt: nu };
  }
  // Officiële maandpieken: historiek-sensor (met tijdstip) gaat vóór op de statistieken van de maandpiek-sensor.
  function officieleMaanden() {
    const map = new Map();
    for (const x of officieel.maanden || []) map.set(x.m, x);
    if (off.hist) for (const x of off.hist.peaks) map.set(x.m, x);
    return [...map.values()].sort((a, b) => (a.m < b.m ? -1 : 1));
  }
  function piekPayload() {
    const nu = Date.now(), T = getTarieven() || {};
    const p = delen(nu);
    const D0 = middernacht(p.y, p.m, p.d);
    const dagKeys = Object.keys(pieken.dagen).sort();
    const vensterDagen = {   // [eerste dag, laatste dag] als sleutel, plus verwacht aantal dagen
      vandaag: [dagSleutel(nu), dagSleutel(nu)],
      gisteren: [dagSleutel(D0 - 1), dagSleutel(D0 - 1)],
      week: [dagSleutel(middernacht(p.y, p.m, p.d - 6)), dagSleutel(nu)],
      maand: [p.y + '-' + pad(p.m) + '-01', dagSleutel(nu)],
      jaar: [p.y + '-01-01', dagSleutel(nu)],
      alles: [dagKeys.length ? dagKeys[0] : dagSleutel(nu), dagSleutel(nu)],
    };
    const dagVerschil = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAG) + 1;
    const perioden = {};
    for (const per of PERIODEN) {
      const [a, b] = vensterDagen[per];
      let best = null, met = 0, nKw = 0;
      for (const d of dagKeys) {
        if (d < a || d > b) continue;
        met++; nKw += pieken.dagen[d].n;
        if (!best || pieken.dagen[d].kw > best.kw) best = { kw: pieken.dagen[d].kw, t: pieken.dagen[d].t, d };
      }
      const verwacht = dagVerschil(a, b);
      perioden[per] = best ? { kw: best.kw, t: best.t, dagenMet: met, dagenVerwacht: verwacht, kwartieren: nKw } : { kw: null, t: null, dagenMet: 0, dagenVerwacht: verwacht, kwartieren: 0 };
    }
    // Maandpieken (geschat) uit de bewaarde dagpieken
    const huidigM = p.y + '-' + pad(p.m);
    const mp = {};
    for (const d of dagKeys) {
      const m = d.slice(0, 7);
      const x = mp[m] || (mp[m] = { m, kw: -1, t: 0, dagen: 0 });
      x.dagen++;
      if (pieken.dagen[d].kw > x.kw) { x.kw = pieken.dagen[d].kw; x.t = pieken.dagen[d].t; }
    }
    const geschatMaanden = Object.values(mp).sort((x, y) => (x.m < y.m ? -1 : 1)).map((x) => {
      const [yy, mm] = x.m.split('-').map(Number);
      const verwacht = x.m === huidigM ? p.d : dagenInMaand(yy, mm);
      return { m: x.m, kw: r3(x.kw), t: x.t, nauwkeurig: 'kwartier', bron: 'geschat', dagen: x.dagen, verwacht, volledig: x.dagen >= verwacht, lopend: x.m === huidigM };
    });
    // Samengevoegd: officiële maandpiek (meter) gaat voor op de schatting van dezelfde maand.
    const offLijst = officieleMaanden();
    const samen = new Map();
    for (const x of geschatMaanden) samen.set(x.m, x);
    for (const x of offLijst) {
      const g = samen.get(x.m);
      samen.set(x.m, { m: x.m, kw: x.kw, t: x.t, nauwkeurig: x.nauwkeurig, bron: 'officieel', volledig: true, lopend: x.m === huidigM, geschatKw: g ? g.kw : null, dagen: g ? g.dagen : null, verwacht: g ? g.verwacht : null });
    }
    const maanden = [...samen.values()].sort((x, y) => (x.m < y.m ? -1 : 1)).slice(-13);
    // Officiële pieken per periode (de meter kent alleen maandpieken)
    const offHuidig = offLijst.find((x) => x.m === huidigM) || null;
    const offPerioden = { maand: offHuidig ? { kw: offHuidig.kw, t: offHuidig.t, nauwkeurig: offHuidig.nauwkeurig } : null, jaar: null, alles: null };
    const besteVan = (lijst) => (lijst.length ? lijst.reduce((x, y) => (y.kw > x.kw ? y : x)) : null);
    const bJaar = besteVan(offLijst.filter((x) => x.m.startsWith(String(p.y))));
    if (bJaar) offPerioden.jaar = { kw: bJaar.kw, t: bJaar.t, m: bJaar.m, nauwkeurig: bJaar.nauwkeurig };
    const bAlles = besteVan(offLijst);
    if (bAlles) offPerioden.alles = { kw: bAlles.kw, t: bAlles.t, m: bAlles.m, nauwkeurig: bAlles.nauwkeurig };
    // Capaciteitstarief (Vlaanderen): gemiddelde maandpiek = gemiddelde van de laatste 12 AFGESLOTEN maandpieken, elke maand minstens 2,5 kW;
    // bij minder dan 12 maanden het gemiddelde van de beschikbare maanden. Zonder afgesloten maand: voorlopige raming met de lopende maand.
    let basis = maanden.filter((x) => !x.lopend).slice(-12), voorlopig = false;
    if (!basis.length) { basis = maanden.filter((x) => x.lopend); voorlopig = basis.length > 0; }
    // Gemiddelde op 2 decimalen (zoals getoond), zodat 'gem. maandpiek × tarief' op het scherm exact het getoonde bedrag geeft.
    const basisKw = basis.length ? r2(basis.reduce((a, x) => a + Math.max(2.5, x.kw), 0) / basis.length) : null;
    const aantalOff = basis.filter((x) => x.bron === 'officieel').length;
    const capBron = !basis.length ? null : aantalOff === basis.length ? 'officieel' : aantalOff === 0 ? 'geschat' : 'gemengd';
    const tarief = T.capaciteit != null ? T.capaciteit : null;
    return {
      type: 'pieken', v: 1, berekend: nu, nu, tz: TZ,
      geschat: { beschikbaar: dagKeys.length > 0, vanaf: dagKeys.length ? dagKeys[0] : null, gegevensTot: kwartierTot, perioden, dagen: dagKeys.slice(-400).map((d) => ({ d, kw: pieken.dagen[d].kw, t: pieken.dagen[d].t, n: pieken.dagen[d].n })) },
      officieel: { gekoppeld: !!(off.maand || off.hist), sensor: { maand: !!off.maand, historiek: !!off.hist }, perioden: offPerioden, bijgewerkt: officieel.bijgewerkt },
      maanden,
      capaciteit: {
        tarief, basisKw, maandenInBasis: basis.length, bron: capBron, voorlopig, minimumKw: 2.5,
        raming: tarief !== null && basisKw !== null ? r2(basisKw * tarief) : null,
        volledig: basis.length >= 12 && basis.every((x) => x.volledig),
        maanden: basis.map((x) => ({ m: x.m, kw: x.kw, bron: x.bron })),
      },
    };
  }
  async function pieken_(maxLeeftijd) {
    const leeftijd = Date.now() - pieken.bijgewerkt;
    if (leeftijd > (maxLeeftijd === undefined ? 10 * 60e3 : maxLeeftijd) || kwartierTot === null) {
      try { await piekVerversen(); } catch (e) { fout('Energie: kwartierpieken berekenen mislukt: ' + (e && e.message ? e.message : e)); }
    }
    if (off.maand && Date.now() - officieel.bijgewerkt > 30 * 60e3) {
      try { await officieelVerversen(); } catch (e) { fout('Energie: officiële maandpieken ophalen mislukt: ' + (e && e.message ? e.message : e)); }
    }
    return piekPayload();
  }
  async function handlePieken(client) {
    const m = await pieken_().catch((e) => { fout('Pieken: fout bij berekenen: ' + (e && e.stack ? e.stack : e)); return null; });
    if (client.readyState === 1) client.send(JSON.stringify(m || { type: 'pieken', v: 1, geschat: { beschikbaar: false }, officieel: { gekoppeld: false } }));
  }

  // ---------- Vernieuwen op de achtergrond ----------
  async function vernieuw() {
    try {
      await zorgVoorData(4 * 60e3);
      const k = await kosten();
      if (k && k.gegevensTot !== (laatstVerzonden && laatstVerzonden.gegevensTot)) { laatstVerzonden = k; broadcast(k); }
    } catch (e) { fout('Energie: vernieuwen mislukt: ' + (e && e.message ? e.message : e)); }
    try {
      const wijz = await piekVerversen();
      if (off.maand) await officieelVerversen();
      if (wijz) broadcast(piekPayload());
    } catch (e) { fout('Energie: kwartierpieken vernieuwen mislukt: ' + (e && e.message ? e.message : e)); }
  }
  function start() {
    // Aan te roepen bij elke (her)verbinding met Home Assistant.
    geladen = geladen && tabel.size > 0;
    setTimeout(() => { vernieuw(); }, 1500);
    if (!gestart) { gestart = true; timer = setInterval(vernieuw, 5 * 60e3); if (timer.unref) timer.unref(); }
  }
  function tariefGewijzigd() {
    cache = null; cacheSleutel = '';
    kosten().then((k) => { if (k) { laatstVerzonden = k; broadcast(k); } broadcast(piekPayload()); }).catch(() => {});
  }

  return { start, neemStates, neemState, handleKosten, handlePieken, tariefGewijzigd, kosten, pieken: pieken_,
    _test: { tabel, sorteerUren, bereken, piekVerversen, piekPayload, zorgVoorData, off, ents } };
}

module.exports = { maak, IDS, TZ, delen, dagSleutel, lokaalNaarMs, middernacht, maakVensters, vorigVenster, maakEmmers, dagenInMaand };
