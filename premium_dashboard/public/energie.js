'use strict';
// Energiepagina (0.2.165). Alle getallen komen uit het `kosten`-bericht (v2) van energie-server.js:
// één bron (HA-uurstatistieken + het lopende uur uit de actuele meterstanden), één berekening, één tijdstip ("bijgewerkt ...").
// De server stuurt exacte (niet afgeronde) hoeveelheden en bedragen; deze pagina rondt enkel af bij het tonen en rekent
// verschillen op de exacte bedragen. Zo lopen tegels, kostentabel, berekening, stroomschema en Historiek nooit uit elkaar.
// Zonder bron staat er "Niet gekoppeld" of "Geen gegevens".
// Wordt geladen na app.js (gebruikt o.a. el(), icon(), st(), send(), kostenState, lineChart(), sensorKw()).

const EP_MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const EP_MND_LANG = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const EP_DAG = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const EP_NS = 'http://www.w3.org/2000/svg';
const EP_PERIODEN = [['vandaag', 'Vandaag'], ['gisteren', 'Gisteren'], ['week', 'Week'], ['maand', 'Maand'], ['jaar', 'Jaar']];
const EP_LABEL = { vandaag: 'Vandaag', gisteren: 'Gisteren', week: 'Week', maand: 'Maand', jaar: 'Jaar', alles: 'Alles' };
const EP_KLEUR = { goud: '#ffc86b', gas: '#ff9a3c', water: '#7fd8ff', groen: '#7fe0a0', rood: '#ff7a6b', blauw: '#8fb4ff' };
const EP_NC = 'Niet gekoppeld';
const EP_GEEN = 'Geen gegevens';
// Pad naar de tarieven: met harde spaties zodat het nooit midden in de naam afbreekt.
const EP_PAD = 'Instellingen → Energietarieven';

let epView = 'overzicht';      // 'overzicht' | 'historiek'
let epPeriode = 'vandaag';     // gekozen periode op de Energiepagina
let piekenState = null;        // laatste `pieken`-bericht van de server
let epSig = '';
let epLast = 0;
let epTimer = 0;
// Vaste aanwijzers in de grafieken (blijven staan bij het hertekenen): live vermogen = tijdstip, gas/water = uurstart.
const epTik = { 'ep-live-imp': { t: null }, 'ep-live-exp': { t: null }, 'ep-verbr-gas': { t: null }, 'ep-verbr-water': { t: null } };
function epUurSec(ms) { return new Date(ms).toLocaleTimeString('nl-BE', { timeZone: epTz(), hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

// ---------- Hulpfuncties ----------
// 0.2.167: een antwoord zonder rijen (server laadt nog / HA gaf een fout) telt als 'nog geen gegevens' (= laden-weergave);
// de reden staat dan in epLeegReden().
function epK() { return kostenState && kostenState.v === 2 && kostenState.rijen ? kostenState : null; }
function epLeegReden() {
  const m = kostenState && kostenState.v === 2 && !kostenState.rijen ? kostenState : null;
  if (m && m.fout) return 'Gegevens tijdelijk niet beschikbaar · nieuwe poging volgt automatisch';
  return 'Uurgegevens worden opgehaald uit Home Assistant…';
}
function epTz() { return (kostenState && kostenState.tz) || 'Europe/Brussels'; }
const epFmtCache = new Map();
function epParts(ms) {
  const tz = epTz();
  let f = epFmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    epFmtCache.set(tz, f);
  }
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  const y = +o.year, m = +o.month, d = +o.day;
  return { y, m, d, h: +o.hour % 24, mi: +o.minute, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}
const epP2 = (n) => (n < 10 ? '0' : '') + n;
function epUur(ms) { const p = epParts(ms); return epP2(p.h) + ':' + epP2(p.mi); }
function epDatum(ms, jaar) { const p = epParts(ms); return EP_DAG[p.wd] + ' ' + p.d + ' ' + EP_MND[p.m - 1] + (jaar ? ' ' + p.y : ''); }
function epKort(ms, jaar) { const p = epParts(ms); return p.d + ' ' + EP_MND[p.m - 1] + (jaar ? ' ' + p.y : ''); }
// 0.2.168: null/undefined = ontbrekend → '–' (vroeger werd dat via Number(null) stil '0,00').
function epN(v, dec) { if (v === null || v === undefined || !Number.isFinite(Number(v))) return '–'; return Number(v).toLocaleString('nl-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
const EP_ONTBREEKT = 'Geen meetgegevens';
// Volledigheid van een post in periode p: 'ok', 'deels' (niet alle uren / lopend uur ontbreekt / bron in storing) of 'ontbreekt'
// (geen enkel uur gegevens). Gebaseerd op de serverdekking per meter en de bronnencontrole; nooit op een nulwaarde.
const EP_POST_SL = { elec: ['dag', 'nacht'], inj: ['injDag', 'injNacht'], gas: ['gas'], water: ['water'] };
const EP_POST_NAAM = { elec: 'elektriciteit', inj: 'teruglevering', gas: 'gas', water: 'water' };
function epPostKwal(k, p, post) {
  const sl = EP_POST_SL[post].filter((x) => k.gekoppeld && k.gekoppeld[x] && k.heeftData && k.heeftData[x]);
  if (!sl.length) return 'nvt';
  const d = k.dekking && k.dekking[p] && k.dekking[p].perMeter;
  if (d && sl.every((x) => d[x] && d[x].uren === 0)) return 'ontbreekt';
  if (d && sl.some((x) => d[x] && d[x].uren < d[x].verwacht)) return 'deels';
  const b = k.bronnen || {};
  if ((p === 'vandaag' || p === 'week' || p === 'maand' || p === 'jaar' || p === 'alles') && sl.some((x) => ['onbeschikbaar', 'verouderd', 'ontbreekt'].includes(b[x]))) return 'deels';
  return 'ok';
}
function epOnvolledig(k, p) { return Object.keys(EP_POST_SL).filter((x) => { const q = epPostKwal(k, p, x); return q === 'deels' || q === 'ontbreekt'; }); }
function epEuro(v, o) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const x = Math.abs(v) < 0.005 ? 0 : v;
  const teken = x < 0 ? '− ' : (o && o.plus && x > 0 ? '+ ' : '');
  return teken + '€ ' + epN(Math.abs(x), 2);
}
function epTarief(x) { return Number(x).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
function epPct(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const x = Math.abs(v) < 0.05 ? 0 : v;
  return (x < 0 ? '− ' : x > 0 ? '+ ' : '') + epN(Math.abs(x), 1) + ' %';
}
const epCent = (x) => Math.round(x * 100 + (x < 0 ? -1e-7 : 1e-7));
function epMk(tag, attrs, text) {
  const n = document.createElementNS(EP_NS, tag);
  for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]);
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}
// Status van een groep meters: 'nc' = geen enkele gekoppeld, 'geen' = gekoppeld zonder statistieken, 'ok'.
function epStatus(k, sl) {
  if (!k) return 'laden';                      // 0.2.167: nog geen kostgegevens van de server (eerste berekening loopt nog)
  if (!sl.some((x) => k.gekoppeld && k.gekoppeld[x])) return 'nc';
  if (!sl.some((x) => k.heeftData && k.heeftData[x])) return 'geen';
  return 'ok';
}
// Zijn alle vier de posten (afname, injectie, gas, water) gekoppeld en voorzien van statistieken?
function epAllePostenOk(k) {
  return [['dag', 'nacht'], ['injDag', 'injNacht'], ['gas'], ['water']].every((sl) => epStatus(k, sl) === 'ok');
}
// Melding voor een meter die niet gekoppeld is of nog geen statistieken heeft: altijd dezelfde vorm, met uitleg (stippellijn = niet gekoppeld, stippen = geen gegevens).
function epNcPil(cls, status, bron, kort) {
  const b = bron && bron[0];
  const naam = b === 'gas' ? 'gasmeter' : b === 'water' ? 'watermeter' : (b === 'injDag' || b === 'injNacht') ? 'injectiemeter' : 'afnamemeter';
  const s = el('span', cls + (status === 'nc' ? ' nc' : ' geen'));
  s.appendChild(el('b', null, status === 'nc' ? EP_NC : EP_GEEN));
  s.appendChild(el('span', null, status === 'nc' ? 'geen ' + naam + (kort ? '' : ' gevonden in Home Assistant') : (kort ? 'nog geen statistieken' : 'nog geen statistieken in Home Assistant')));
  return s;
}
function epPeriodeTekst(p) {
  const k = epK();
  const pr = k && k.periodes ? k.periodes[p] : null;
  if (!pr) return '';
  if (pr.tot <= pr.van) return 'nog geen volledig uur';
  if (p === 'vandaag') return epDatum(pr.van, true) + ' · 00:00–' + epUur(pr.tot);
  if (p === 'gisteren') return epDatum(pr.van, true);
  if (p === 'alles') return epKort(pr.van, true) + ' – ' + epKort(pr.tot - 1, true);
  const a = epParts(pr.van), b = epParts(pr.tot - 1);
  if (a.y === b.y && a.m === b.m) return a.d + ' – ' + b.d + ' ' + EP_MND[b.m - 1] + ' ' + b.y;
  return epKort(pr.van, a.y !== b.y) + ' – ' + epKort(pr.tot - 1, true);
}
function epVensterTekst(van, tot) {
  if (!(tot > van)) return '';
  const a = epParts(van), b = epParts(tot - 1);
  if (a.y === b.y && a.m === b.m && a.d === b.d) return epUur(van) === '00:00' && epUur(tot) === '00:00' ? epDatum(van, true) : epDatum(van) + ' ' + epUur(van) + '–' + epUur(tot);
  if (a.y === b.y && a.m === b.m) return a.d + ' – ' + b.d + ' ' + EP_MND[b.m - 1] + ' ' + b.y;
  return epKort(van, a.y !== b.y) + ' – ' + epKort(tot - 1, true);
}
// Eén regel onder de titel: periode, venster en het tijdstip van de gegevens (dezelfde voor alle cijfers op de pagina).
function epSubTekst(p) {
  const k = epK();
  if (!k) return epLeegReden();
  const delen = [EP_LABEL[p] + ' · ' + epPeriodeTekst(p)];
  const live = !!(k.actueel && k.actueel.live);
  // Vandaag toont het venster al tot het tijdstip van de gegevens; de andere perioden krijgen het expliciet.
  if (k.gegevensTot && (p !== 'vandaag' || !live)) delen.push((live ? 't/m ' : 'gegevens t/m ') + (epDatum(k.gegevensTot) === epDatum(k.nu) ? '' : epDatum(k.gegevensTot) + ' ') + epUur(k.gegevensTot));
  if (k.gegevensTot) delen.push(live ? 'live meterstanden' : 'afgesloten uren');
  if (k.berekend) delen.push('bijgewerkt ' + epUur(k.berekend));
  if (k.historiekLaden) delen.push('oudere historiek wordt nog geladen');
  return delen.join(' · ');
}
// Korte waarschuwing (gele pil naast de titel); leeg als alles in orde is.
function epWaarschuwing(p) {
  const k = epK();
  if (!k || !k.rijen) return '';
  // 0.2.168: enkel een korte, begrijpelijke melding; de technische oorzaak staat in Configuratiecentrum → Diagnostiek.
  if (k.verouderd) return 'gegevens mogelijk verouderd · zie Diagnostiek';
  const onv = epOnvolledig(k, p);
  const d = k.dekking && k.dekking[p];
  const historiekKort = d && d.fractie !== null && d.fractie < 0.95 && k.vanaf && k.eersteUur && k.periodes && k.periodes[p] && k.eersteUur > k.periodes[p].van;
  if (onv.length && !historiekKort) return 'onvolledig: ' + onv.map((x) => EP_POST_NAAM[x]).join(', ') + ' · zie Diagnostiek';
  if (d && d.fractie !== null && d.fractie < 0.95 && k.vanaf) return 'deels beschikbaar · historiek vanaf ' + ekDatum(k.vanaf);
  return '';
}
function epTitelBlok(titel, p) {
  const t = el('div', 'ep-title');
  const rij = el('div', 'ep-trow');
  rij.appendChild(el('h2', null, titel));
  const w = epWaarschuwing(p);
  if (w) rij.appendChild(el('span', 'ep-warn', w));
  t.appendChild(rij);
  t.appendChild(el('div', 'ep-sub', epSubTekst(p)));
  return t;
}
function epTabs(lijst, actief, bij, cls) {
  const box = el('div', 'ep-tabs' + (cls ? ' ' + cls : ''));
  box.setAttribute('role', 'group');
  for (const [k, lab] of lijst) {
    const b = el('button', 'ep-tab' + (k === actief ? ' on' : ''), lab);
    b.type = 'button';
    b.setAttribute('aria-pressed', k === actief ? 'true' : 'false');
    b.addEventListener('click', () => bij(k));
    box.appendChild(b);
  }
  return box;
}
function epKaartKop(titel, sub, ico) {
  const h = el('div', 'ep-ch');
  if (ico) h.appendChild(icon(ico));
  h.appendChild(el('span', 'ep-ct', titel));
  if (sub) h.appendChild(el('span', 'ep-cs', sub));
  return h;
}

// ---------- Tegels ----------
function epTegel(cls, ico, label, waarde, eenheid, sub1, sub2, o) {
  const t = el('section', 'card ep-card ep-kpi ' + cls);
  const top = el('div', 'ep-kpi-top');
  top.appendChild(icon(ico));
  top.appendChild(el('span', null, label));
  t.appendChild(top);
  // Lange getallen: de hele rij gebruikt dan hetzelfde (iets kleinere) cijferformaat, zodat de onderregels van alle tegels op dezelfde hoogte blijven.
  if (!(o && o.klein) && String(waarde).length + (o && o.voor ? 2 : 0) > 8) t.dataset.lang = '1';
  const v = el('div', 'ep-kpi-val' + (o && o.klein ? ' sm' : ''));
  if (o && o.voor) v.appendChild(el('span', 'ep-kpi-u pre', o.voor));
  v.appendChild(el('span', 'ep-kpi-n', waarde));
  if (eenheid) v.appendChild(el('span', 'ep-kpi-u', eenheid));
  t.appendChild(v);
  t.appendChild(el('div', 'ep-kpi-s1' + (o && o.s1 ? ' ' + o.s1 : ''), sub1 || ''));
  t.appendChild(el('div', 'ep-kpi-s2', sub2 || ''));
  return t;
}
function epTegels(k, p) {
  const row = el('div', 'ep-kpis');
  const v = (k && k.verbruik && k.verbruik[p]) || {};
  const r = (k && k.rijen) || {};
  const T = (k && k.tarief) || {};
  const eurSub = (x) => (x === null || x === undefined ? 'tarief niet ingesteld' : epEuro(x));
  const kw = (post) => epPostKwal(k, p, post);
  const deels = (post, t) => (kw(post) === 'deels' ? t + ' · onvolledig' : t);
  const geen = (cls, ico, lab) => epTegel(cls, ico, lab, EP_ONTBREEKT, '', 'in deze periode', '', { klein: true, s1: 'kl' });
  if (!k || !k.rijen) {
    const tekst = !k ? 'Laden…' : EP_GEEN, uitleg = !k ? '' : 'nog geen statistieken';
    row.appendChild(epTegel('kpi-imp', 'plug', 'Netafname', tekst, '', uitleg, '', { klein: true, s1: 'kl' }));
    row.appendChild(epTegel('kpi-exp', 'inject', 'Teruglevering', tekst, '', uitleg, '', { klein: true, s1: 'kl' }));
    row.appendChild(epTegel('kpi-gas', 'flame', 'Gasverbruik', tekst, '', uitleg, '', { klein: true, s1: 'kl' }));
    row.appendChild(epTegel('kpi-water', 'droplets', 'Waterverbruik', tekst, '', uitleg, '', { klein: true, s1: 'kl' }));
    row.appendChild(epTegel('kpi-kosten', 'zap', 'Netto kosten', tekst, '', uitleg, '', { klein: true, s1: 'kl' }));
    return row;
  }
  // Netafname
  { const s = epStatus(k, ['dag', 'nacht']);
    if (s !== 'ok') row.appendChild(epTegel('kpi-imp', 'plug', 'Netafname', s === 'nc' ? EP_NC : EP_GEEN, '', s === 'nc' ? 'geen afnamemeter gevonden' : 'nog geen statistieken', '', { klein: true, s1: 'kl' }));
    else if (kw('elec') === 'ontbreekt') row.appendChild(geen('kpi-imp', 'plug', 'Netafname'));
    else row.appendChild(epTegel('kpi-imp', 'plug', 'Netafname', epN(v.afname, 2), 'kWh', deels('elec', 'kost ' + eurSub(r.elec ? r.elec[p] : null)), 'dag ' + epN(v.dag, 2) + ' · nacht ' + epN(v.nacht, 2) + ' kWh')); }
  // Teruglevering
  { const s = epStatus(k, ['injDag', 'injNacht']);
    if (s !== 'ok') row.appendChild(epTegel('kpi-exp', 'inject', 'Teruglevering', s === 'nc' ? EP_NC : EP_GEEN, '', s === 'nc' ? 'geen injectiemeter gevonden' : 'nog geen statistieken', '', { klein: true, s1: 'kl' }));
    else if (kw('inj') === 'ontbreekt') row.appendChild(geen('kpi-exp', 'inject', 'Teruglevering'));
    else row.appendChild(epTegel('kpi-exp', 'inject', 'Teruglevering', epN(v.inj, 2), 'kWh', deels('inj', r.injectie && r.injectie[p] !== null && r.injectie[p] !== undefined ? 'vergoeding ' + epEuro(r.injectie[p]) : 'tarief niet ingesteld'), T.injectie != null ? 'à € ' + epTarief(T.injectie) + ' per kWh' : '', { s1: 'groen' })); }
  // Gas
  { const s = epStatus(k, ['gas']);
    if (s !== 'ok') row.appendChild(epTegel('kpi-gas', 'flame', 'Gasverbruik', s === 'nc' ? EP_NC : EP_GEEN, '', s === 'nc' ? 'geen gasmeter gevonden' : 'nog geen statistieken', '', { klein: true, s1: 'kl' }));
    else if (kw('gas') === 'ontbreekt') row.appendChild(geen('kpi-gas', 'flame', 'Gasverbruik'));
    else row.appendChild(epTegel('kpi-gas', 'flame', 'Gasverbruik', epN(v.gas, 2), 'm³', deels('gas', 'kost ' + eurSub(r.gas ? r.gas[p] : null)), T.gas != null ? 'à € ' + epTarief(T.gas) + ' per m³' : '')); }
  // Water
  { const s = epStatus(k, ['water']);
    if (s !== 'ok') row.appendChild(epTegel('kpi-water', 'droplets', 'Waterverbruik', s === 'nc' ? EP_NC : EP_GEEN, '', s === 'nc' ? 'geen watermeter gevonden' : 'nog geen statistieken', '', { klein: true, s1: 'kl' }));
    else if (kw('water') === 'ontbreekt' || v.water === null || v.water === undefined) row.appendChild(geen('kpi-water', 'droplets', 'Waterverbruik'));
    else row.appendChild(epTegel('kpi-water', 'droplets', 'Waterverbruik', Math.round(v.water * 1000).toLocaleString('nl-BE'), 'liter', deels('water', 'kost ' + eurSub(r.water ? r.water[p] : null)), epN(v.water, 3) + ' m³' + (T.water != null ? ' · à € ' + epTarief(T.water) + ' per m³' : ''))); }
  // Netto kosten: uiterst rechts, met gouden accent
  { const n = r.netto ? r.netto[p] : null;
    if (n === null || n === undefined) row.appendChild(epTegel('kpi-kosten', 'zap', 'Netto kosten', k.tarieven ? 'Niet volledig' : 'Niet ingesteld', '', k.tarieven ? 'een tarief ontbreekt' : 'tarieven ontbreken', EP_PAD, { klein: true, s1: 'kl' }));
    else { const onv = epOnvolledig(k, p);
      row.appendChild(epTegel('kpi-kosten', 'zap', 'Netto kosten', epN(Math.abs(n), 2), '', 'na injectievergoeding', onv.length ? 'onvolledig: ' + onv.map((x) => EP_POST_NAAM[x]).join(', ') : epAllePostenOk(k) ? 'alle posten samen' : 'alle gekoppelde posten samen', { voor: n <= -0.005 ? '− €' : '€' })); } }
  if (Array.from(row.children).some((t) => t.dataset.lang === '1')) row.classList.add('lang');
  return row;
}

// ---------- Kostentabel (alle periodes) ----------
function epKostenTabel(k, p) {
  const c = el('section', 'card ep-card ep-kosten');
  c.appendChild(epKaartKop('Kosten (€)', 'geraamd op de ingestelde tarieven', 'zap'));
  const tbl = el('div', 'ep-ktbl');
  const rijen = k && k.rijen ? k.rijen : null;
  const kop = el('div', 'ep-kr ep-kkop');
  kop.appendChild(el('span', 'ep-kl', ''));
  for (const [id, lab] of EP_PERIODEN) {
    const cel = el('button', 'ep-kc ep-kh' + (id === p ? ' sel' : ''));
    cel.type = 'button';
    cel.setAttribute('aria-pressed', id === p ? 'true' : 'false');
    cel.appendChild(el('span', null, lab));
    const d = k && k.dekking ? k.dekking[id] : null;
    cel.appendChild(el('small', null, d && d.fractie !== null && d.fractie < 0.95 ? 'deels' : (id === p ? 'gekozen' : '')));
    cel.addEventListener('click', () => { epPeriode = id; hpSel = null; renderEnergyPage(true); });
    kop.appendChild(cel);
  }
  tbl.appendChild(kop);
  // `bron` = meters waarop de rij steunt: niet gekoppeld → "Niet gekoppeld" (over alle kolommen), gekoppeld maar zonder statistieken → "Geen gegevens".
  const rij = (lab, cls, get, bron) => {
    const r = el('div', 'ep-kr' + (cls ? ' ' + cls : ''));
    r.appendChild(el('span', 'ep-kl', lab));
    const status = rijen && bron ? epStatus(k, bron) : 'ok';
    for (const [id] of EP_PERIODEN) {
      const x = rijen && status === 'ok' ? get(id) : null;
      r.appendChild(el('span', 'ep-kc' + (id === p ? ' sel' : ''), status === 'ok' ? epEuro(x) : ''));
    }
    if (status !== 'ok') r.appendChild(epNcPil('ep-knc', status, bron));
    tbl.appendChild(r);
  };
  const g = (sl) => (id) => (rijen && rijen[sl] ? rijen[sl][id] : null);
  rij('Elektriciteit (afname)', '', g('elec'), ['dag', 'nacht']);
  rij('Injectievergoeding (−)', 'inj', (id) => { const x = rijen && rijen.injectie ? rijen.injectie[id] : null; return x === null || x === undefined ? null : -x; }, ['injDag', 'injNacht']);
  rij('Gas', '', g('gas'), ['gas']);
  rij('Water', '', g('water'), ['water']);
  rij('Totaal netto', 'tot', g('netto'));
  c.appendChild(tbl);
  let voet = k ? 'Historiek nog niet beschikbaar.' : 'Gegevens laden…';
  if (rijen && k.vanaf) {
    voet = 'Historiek vanaf ' + ekDatum(k.vanaf) + ' · “deels” = niet alle uren van de periode beschikbaar';
    if (!epAllePostenOk(k)) voet = 'Historiek vanaf ' + ekDatum(k.vanaf) + ' · “deels” = niet alle uren beschikbaar · totaal = enkel gekoppelde posten';
    if (!k.tarieven) voet = 'Tarieven niet ingesteld: bedragen kunnen pas getoond worden na invullen in ' + EP_PAD + '.';
  }
  c.appendChild(el('div', 'ep-voet', voet));
  return c;
}

// Voetregel van de berekening: exact rekenen + herkomst van het lopende uur (of waarom het ontbreekt).
function epBerekeningVoet(k) {
  const basis = 'Exact berekend, afgerond bij weergave: een som kan 1 cent afwijken.';
  const a = k && k.actueel;
  if (!a || !k.rijen) return basis;
  return basis;
}
// ---------- Berekening van de gekozen periode (hoeveelheid × tarief = bedrag) ----------
function epBerekening(k, p) {
  const c = el('section', 'card ep-card ep-calc');
  c.appendChild(epKaartKop('Berekening · ' + EP_LABEL[p], 'hoeveelheid × tarief = bedrag', 'plug'));
  const tbl = el('div', 'ep-ctbl');
  const kop = el('div', 'ep-cr ep-ckop');
  for (const t of ['Post', 'Hoeveelheid', 'Tarief', 'Bedrag']) kop.appendChild(el('span', 'ep-cc', t));
  const v = (k && k.verbruik && k.verbruik[p]) || null;
  const r = (k && k.rijen) || null;
  if (v && r) tbl.appendChild(kop);   // zonder cijfers geen kolomkoppen boven een lege tabel
  const T = (k && k.tarief) || {};
  const rij = (lab, cls, hoev, eenh, tarief, tariefEenh, bedrag, sl, dec) => {
    const x = el('div', 'ep-cr' + (cls ? ' ' + cls : ''));
    x.appendChild(el('span', 'ep-cc', lab));
    const status = k ? epStatus(k, sl) : 'geen';
    if (status !== 'ok') {
      x.appendChild(epNcPil('ep-cc span3 ep-cnc', status, sl, true));
    } else {
      if (hoev === null || hoev === undefined) { x.appendChild(el('span', 'ep-cc span3 dim', EP_ONTBREEKT + ' in deze periode')); tbl.appendChild(x); return; }
      x.appendChild(el('span', 'ep-cc', epN(hoev, dec) + ' ' + eenh));
      x.appendChild(el('span', 'ep-cc', tarief === null || tarief === undefined ? 'niet ingesteld' : '× € ' + epTarief(tarief)));
      x.appendChild(el('span', 'ep-cc bedrag', epEuro(bedrag)));
    }
    tbl.appendChild(x);
  };
  if (v && r) {
    rij('Afname dag (piek)', '', v.dag, 'kWh', T.stroom_piek, '', v.eurDag, ['dag'], 2);
    rij('Afname nacht (dal)', '', v.nacht, 'kWh', T.stroom_dal, '', v.eurNacht, ['nacht'], 2);
    rij('Teruglevering', 'inj', v.inj, 'kWh', T.injectie, '', r.injectie && r.injectie[p] !== null && r.injectie[p] !== undefined ? -r.injectie[p] : null, ['injDag', 'injNacht'], 2);
    rij('Gas', '', v.gas, 'm³', T.gas, '', r.gas ? r.gas[p] : null, ['gas'], 2);
    rij('Water', '', v.water, 'm³', T.water, '', r.water ? r.water[p] : null, ['water'], 3);
    const tot = el('div', 'ep-cr tot');
    tot.appendChild(el('span', 'ep-cc', 'Totaal netto'));
    tot.appendChild(el('span', 'ep-cc span2 dim', 'som van de exacte posten'));
    tot.appendChild(el('span', 'ep-cc bedrag', epEuro(r.netto ? r.netto[p] : null)));
    tbl.appendChild(tot);
  } else {
    const m = el('div', 'ep-leeg mid');
    if (k) { m.appendChild(el('b', null, EP_GEEN)); m.appendChild(el('span', null, 'Home Assistant heeft nog geen statistieken van de energiemeters opgeslagen.')); }
    else m.appendChild(el('span', null, 'Gegevens laden…'));
    tbl.classList.add('leeg');
    tbl.appendChild(m);
  }
  c.appendChild(tbl);
  c.appendChild(el('div', 'ep-voet', epBerekeningVoet(k)));
  return c;
}

// ---------- Stroomschema (breed en laag) ----------
const EP_FLOW = { imp: '#ffc86b', exp: '#7fe0a0', sun: '#ffe08a', bat: '#8fb4ff', laad: '#ffb35c', air: '#7fd8ff', off: '#3b4a6b' };
function epStroomschema(k, p) {
  const box = el('div', 'ep-flow');
  const W = 1500, H = 200;
  const svg = epMk('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'ep-svg', role: 'img', 'aria-label': 'Energiestromen en onderdelen' });
  const defs = epMk('defs', {});
  for (const kl of Object.keys(EP_FLOW)) {
    const m = epMk('marker', { id: 'eparr-' + kl, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    m.appendChild(epMk('path', { d: 'M0,0 L10,5 L0,10 z', fill: EP_FLOW[kl] }));
    defs.appendChild(m);
  }
  svg.appendChild(defs);
  // Live metingen (kW). 'nc' = niet gekoppeld, 'unk' = gekoppeld maar geen waarde.
  const imp = sensorKw(E.dsmrPower), exp = sensorKw(E.dsmrProd);
  const sol = sensorKw(SOLAR.power), bat = sensorKw(BATT.power);
  const airA = sensorKw(EN.airco[0].w), airB = sensorKw(EN.airco[1].w);
  // 0.2.168: laadvermogen komt uit de cloud van de auto; meldt de bronnencontrole dat het verouderd of tegenstrijdig is
  // (bv. vermogen > 0 terwijl de auto niet laadt), dan tonen we geen (mogelijk verkeerd) vermogen.
  const bronSt = (k && k.bronnen) || {};
  const laadOnzeker = ['verouderd', 'let_op', 'onbeschikbaar'].includes(bronSt.laden);
  const laad0 = sensorKw(E.volvoPower);
  const laad = laadOnzeker && laad0.k === 'ok' ? { k: 'unk' } : laad0;
  const vOf = (x) => (x.k === 'ok' ? x.v : null);
  const laadStatus = st(E.laadpaal) && !unavailable(st(E.laadpaal)) && bronSt.laadpaal !== 'verouderd' ? st(E.laadpaal).state : null;
  const netOn = (vOf(imp) || 0) > 0.02, expOn = (vOf(exp) || 0) > 0.02;
  const acActief = (c) => { const cs = c ? st(c) : null; const act = cs && cs.attrs ? cs.attrs.hvac_action : null; return act === 'heating' || act === 'cooling'; };
  const acOn = (r, id, c) => (r.k === 'ok' && r.v > 0.05 && !isStale(id)) || acActief(c);
  // Periodewaarden uit de server (dezelfde bron als de tegels)
  const v = k && k.verbruik ? k.verbruik[p] : null;
  const ex = k && k.extra ? k.extra[p] : null;
  const afnSt = k ? epStatus(k, ['dag', 'nacht']) : 'geen', injSt = k ? epStatus(k, ['injDag', 'injNacht']) : 'geen';
  const afnTxt = v && afnSt === 'ok' ? epN(v.afname, 2) + ' kWh af' : (!k ? 'afname: laden…' : afnSt === 'nc' ? 'afname ' + EP_NC.toLowerCase() : 'afname: ' + EP_GEEN.toLowerCase());
  const injTxt = v && injSt === 'ok' ? epN(v.inj, 2) + ' kWh terug' : '';
  // Geometrie: links bronnen (3), midden woning, rechts verbruikers (3)
  const NW = 430, NH = 60, GAP = 10, X1 = 0, XC = 570, WC = 360, X3 = W - NW;
  const ys = [0, NH + GAP, 2 * (NH + GAP)];
  const link = (ax, ay, bx, by, kind, on) => {
    const dx = (bx - ax) / 2;
    const d = ay === by ? 'M' + ax + ' ' + ay + ' L' + bx + ' ' + by : 'M' + ax + ' ' + ay + ' C' + (ax + dx) + ' ' + ay + ' ' + (bx - dx) + ' ' + by + ' ' + bx + ' ' + by;
    const a = { d, class: 'ep-fl ' + (on ? 'on' : 'idle'), stroke: on ? EP_FLOW[kind] : EP_FLOW.off };
    if (on) a['marker-end'] = 'url(#eparr-' + kind + ')';
    svg.appendChild(epMk('path', a));
  };
  const cy = H / 2;
  const anker = [cy - 46, cy, cy + 46];
  // Zon, net, batterij -> woning
  if (sol.k !== 'nc') link(X1 + NW, ys[0] + NH / 2, XC, anker[0], 'sun', sol.k === 'ok' && sol.v > 0.02);
  if (imp.k !== 'nc') {
    if (netOn) link(X1 + NW, ys[1] + NH / 2, XC, anker[1], 'imp', true);
    else if (expOn) link(XC, anker[1], X1 + NW, ys[1] + NH / 2, 'exp', true);
    else link(X1 + NW, ys[1] + NH / 2, XC, anker[1], 'imp', false);
  }
  const bv = vOf(bat);
  if (bat.k !== 'nc') {
    if (bv !== null && bv > 0.02) link(X1 + NW, ys[2] + NH / 2, XC, anker[2], 'bat', true);
    else if (bv !== null && bv < -0.02) link(XC, anker[2], X1 + NW, ys[2] + NH / 2, 'bat', true);
    else link(X1 + NW, ys[2] + NH / 2, XC, anker[2], 'bat', false);
  }
  // Woning -> laadpaal, airco's
  if (laad.k !== 'nc') link(XC + WC, anker[0], X3, ys[0] + NH / 2, 'laad', (vOf(laad) || 0) > 0.05);
  if (airA.k !== 'nc') link(XC + WC, anker[1], X3, ys[1] + NH / 2, 'air', acOn(airA, EN.airco[0].w, EN.airco[0].c));
  if (airB.k !== 'nc') link(XC + WC, anker[2], X3, ys[2] + NH / 2, 'air', acOn(airB, EN.airco[1].w, EN.airco[1].c));
  const ico = (naam, x, y, size) => {
    const g = epMk('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + (size / 24) + ')', class: 'ep-nico' });
    for (const [tag, attrs] of (ICONS[naam] || [])) g.appendChild(epMk(tag, attrs));
    return g;
  };
  // Knooppunt: titel + grote waarde + twee regels (links/rechts)
  const node = (x, y, cls, icoNaam, titel, waarde, sub1, sub2, klein, neg) => {
    const g = epMk('g', { class: 'ep-node ' + cls });
    g.appendChild(epMk('rect', { x, y, width: NW, height: NH, rx: 14, class: 'ep-box' }));
    g.appendChild(ico(icoNaam, x + 14, y + 13, 32));
    g.appendChild(epMk('text', { x: x + 58, y: y + 26, class: 'ep-t' }, titel));
    g.appendChild(epMk('text', { x: x + NW - 16, y: y + (klein ? 27 : 30), class: 'ep-v' + (klein ? ' sm' : '') + (neg ? ' neg' : ''), 'text-anchor': 'end' }, waarde));
    if (sub1) g.appendChild(epMk('text', { x: x + 58, y: y + 50, class: 'ep-s' }, sub1));
    // De korte status rechts komt enkel bij als ze naast de linkertekst past (± 9 px per teken bij 17 px): nooit overlappende tekst.
    const breed = (t) => String(t || '').length * 9;
    if (sub2 && 58 + breed(sub1) + 18 + breed(sub2) <= NW - 16) g.appendChild(epMk('text', { x: x + NW - 16, y: y + 50, class: 'ep-s r', 'text-anchor': 'end' }, sub2));
    return g;
  };
  const kw = (r) => (r.k === 'ok' ? { t: epN(r.v, 2) + ' kW', klein: false } : r.k === 'nc' ? { t: EP_NC, klein: true } : { t: '–', klein: false });
  // Links
  { const w = kw(sol); svg.appendChild(node(X1, ys[0], sol.k === 'nc' ? 'off' : sol.k === 'unk' ? 'unk' : 'sun', 'sun', 'Zonnepanelen', w.t,
    sol.k === 'nc' ? 'geen sensor in Home Assistant' : 'productie nu', sol.k === 'ok' ? (sol.v > 0.02 ? 'produceert' : 'geen productie') : '', w.klein)); }
  { // Bij teruglevering toont het net het geïnjecteerde vermogen negatief en groen (zoals de pijl), niet "0,00 kW".
    const terug = imp.k === 'ok' && expOn && !netOn && exp.k === 'ok';
    const w = terug ? { t: '− ' + epN(exp.v, 2) + ' kW', klein: false } : kw(imp);
    svg.appendChild(node(X1, ys[1], imp.k === 'nc' ? 'off' : imp.k === 'unk' ? 'unk' : 'grid', 'zap', 'Elektriciteitsnet', w.t,
      afnTxt + (injTxt ? ' · ' + injTxt : ''), imp.k === 'ok' ? (netOn ? 'afname nu' : expOn ? 'teruglevering nu' : 'neutraal') : '', w.klein, terug)); }
  { const w = kw(bat); svg.appendChild(node(X1, ys[2], bat.k === 'nc' ? 'off' : bat.k === 'unk' ? 'unk' : 'batt', 'battery-full', 'Thuisbatterij', w.t,
    bat.k === 'nc' ? 'geen sensor in Home Assistant' : 'vermogen nu', bat.k === 'ok' ? (bv > 0.02 ? 'ontlaadt' : bv < -0.02 ? 'laadt' : 'inactief') : '', w.klein)); }
  // Woning (midden): enkel een waarde als alle bronnen bekend zijn; anders eerlijk "niet berekend"
  { const pvOk = SOLAR.aanwezig === false || (SOLAR.aanwezig === true && sol.k === 'ok');
    const batOk = BATT.aanwezig === false || (BATT.aanwezig === true && bat.k === 'ok');
    const homeKw = imp.k === 'ok' && exp.k === 'ok' && pvOk && batOk ? imp.v - exp.v + (SOLAR.aanwezig === true ? sol.v : 0) + (BATT.aanwezig === true ? bat.v : 0) : null;
    const g = epMk('g', { class: 'ep-node home' + (homeKw === null ? ' unk' : '') });
    g.appendChild(epMk('rect', { x: XC, y: 0, width: WC, height: H, rx: 18, class: 'ep-box' }));
    g.appendChild(ico('house', XC + 20, 22, 40));
    g.appendChild(epMk('text', { x: XC + 72, y: 52, class: 'ep-t big' }, 'Woning'));
    g.appendChild(epMk('text', { x: XC + WC / 2, y: 106, class: 'ep-v' + (homeKw === null ? ' sm' : ' big'), 'text-anchor': 'middle' }, homeKw === null ? 'Niet berekend' : epN(homeKw, 2) + ' kW'));
    g.appendChild(epMk('text', { x: XC + WC / 2, y: 136, class: 'ep-s c', 'text-anchor': 'middle' }, homeKw === null ? 'zon- en batterijdata ontbreken' : 'verbruik nu, incl. laadpaal en airco'));
    const nettoKwh = v && afnSt === 'ok' ? v.afname - (injSt === 'ok' ? v.inj : 0) : null;
    g.appendChild(epMk('text', { x: XC + WC / 2, y: 168, class: 'ep-s c', 'text-anchor': 'middle' }, nettoKwh !== null ? 'netto uit het net: ' + (nettoKwh <= -0.005 ? '− ' : '') + epN(Math.abs(nettoKwh), 2) + ' kWh' : ''));
    svg.appendChild(g); }
  // Rechts
  { const w = laadOnzeker && laad0.k === 'ok' ? { t: 'niet actueel', klein: true } : kw(laad); const lad = ex && ex.laden ? ex.laden : null;
    svg.appendChild(node(X3, ys[0], laad.k === 'nc' ? 'off' : laad.k === 'unk' ? 'unk' : 'car', 'plug', 'Laadpaal', w.t,
      lad ? epN(lad.kwh, 2) + ' kWh geladen' : !k ? 'energie: laden…' : (k && k.gekoppeld && !k.gekoppeld.laden ? 'energie ' + EP_NC.toLowerCase() : 'energie zonder gegevens'),
      laadStatus ? (STATUS_NL[String(laadStatus).toLowerCase()] || laadStatus) : (bronSt.laadpaal === 'verouderd' ? 'status niet actueel' : 'status onbekend'), w.klein)); }
  const airoNode = (y, a, r, idx) => {
    const cs = a.c ? st(a.c) : null;
    const act = cs && cs.attrs ? cs.attrs.hvac_action : null;
    const status = cs && cs.state === 'off' ? 'uit' : (ACTION_NL[act] || 'status onbekend');
    const stale = isStale(a.w);
    const actief = act === 'heating' || act === 'cooling';
    let w;
    if (r.k === 'nc') w = { t: EP_NC, klein: true };
    else if (r.k !== 'ok' || stale) w = actief ? { t: ACTION_NL[act], klein: true } : { t: '–', klein: false };
    else w = { t: epN(r.v, 2) + ' kW', klein: false };
    const e = ex ? ex['airco' + idx] : null;
    svg.appendChild(node(X3, y, r.k === 'nc' ? 'off' : (r.k !== 'ok' || stale) ? 'unk' : 'air', 'snowflake', 'Airco ' + a.naam.toLowerCase(), w.t,
      e ? epN(e.kwh, 2) + ' kWh' : !k ? 'energie: laden…' : (k && k.gekoppeld && k.gekoppeld['airco' + idx] ? 'energie zonder gegevens' : 'energie ' + EP_NC.toLowerCase()), status, w.klein));
  };
  airoNode(ys[1], EN.airco[0], airA, 0);
  airoNode(ys[2], EN.airco[1], airB, 1);
  box.appendChild(svg);
  return box;
}

// ---------- Live vermogen (24 uur) ----------
function epLiveSerie(ent) {
  const pts = kwPts(ent, HIST[ent + '|24']).slice();
  const live = sensorKw(ent);
  if (live.k === 'ok' && (!pts.length || Date.now() - pts[pts.length - 1][0] > 60e3)) pts.push([Date.now(), live.v]);
  return pts;
}
function epLiveKaart(titel, ent, cls, ico, kleur) {
  const c = el('section', 'card ep-card ep-live ' + cls);
  const kop = epKaartKop(titel, 'laatste 24 uur', ico);
  c.appendChild(kop);
  const pts = epLiveSerie(ent);
  const nu = Date.now();
  const inWin = pts.filter((q) => q[0] >= nu - 24 * 3600e3);
  // Minder dan twee punten = geen verloop om te tekenen: een duidelijke melding i.p.v. een lege grafiek met as en een 'max.' die enkel de huidige waarde is.
  if (inWin.length < 2) {
    const lv = sensorKw(ent);
    const m = el('div', 'ep-live-leeg');
    m.appendChild(el('b', null, lv.k === 'nc' ? EP_NC : 'Nog geen verloop beschikbaar'));
    m.appendChild(el('span', null, lv.k === 'nc' ? 'geen vermogenssensor gevonden in Home Assistant' : lv.k === 'ok' ? 'nu: ' + epN(lv.v, 2) + ' kW · Home Assistant heeft nog geen vermogensgeschiedenis' : 'Home Assistant heeft nog geen vermogensgeschiedenis van deze sensor'));
    c.appendChild(m);
    return c;
  }
  // Maximaal momentaan vermogen = hoogste gemeten waarde (sensor); hoogste kwartierpiek = hoogste gemiddelde over een afgesloten kwartier.
  let mx = inWin[0];
  for (const q of inWin) if (q[1] > mx[1]) mx = q;
  kop.appendChild(el('span', 'ep-piek', 'max. momentaan ' + epN(mx[1], 2) + ' kW'));
  const tik = epTik[cls] || (epTik[cls] = { t: null });
  tik.dec = 3; tik.label = cls === 'ep-live-exp' ? 'teruglevering' : 'afname';
  c.appendChild(lineChart([{ pts, cls: kleur, name: titel }], 24, { step: false, endLabel: true, h: 150, unit: ' kW', pl: 76, tik }));
  const voet = el('div', 'ep-vvoet ep-lvoet');
  const kd = (t) => { if (epDatum(t) === epDatum(Date.now())) return ''; const q = epParts(t); return q.d + '/' + q.m + ' '; };
  let tekst = 'max. momentaan gemeten ' + kd(mx[0]) + epUurSec(mx[0]);
  if (cls === 'ep-live-imp') {
    const g = piekenState && piekenState.geschat ? piekenState.geschat.laatste24 : null;
    if (g && Number.isFinite(g.kw)) tekst += ' · hoogste kwartierpiek (geschat): ' + epN(g.kw, 2) + ' kW · ' + kd(g.t) + epUur(g.t) + '–' + epUur(g.t + 900e3);
    else tekst += ' · hoogste kwartierpiek: ' + (piekenState ? 'nog geen afgesloten kwartier' : 'laden…');
  }
  voet.textContent = tekst;
  c.appendChild(voet);
  return c;
}

// ---------- Gas en water: afname per uur (laatste 24 uur) ----------
// Zelfde bron als de kostentabel: de uurstatistieken van Home Assistant (kosten v2, reeksen gisteren + vandaag), tot het laatste afgesloten uur.
function epVerbrKaart(k, titel, sleutel, cls, ico, kleur, eenheid, factor, dec, meterNaam) {
  const c = el('section', 'card ep-card ep-live ep-verbr ' + cls);
  const kop = epKaartKop(titel, 'laatste 24 uur', ico);
  c.appendChild(kop);
  const leeg = (b, sub) => { const m = el('div', 'ep-live-leeg'); m.appendChild(el('b', null, b)); m.appendChild(el('span', null, sub)); c.appendChild(m); return c; };
  const stat = epStatus(k, [sleutel]);
  if (stat === 'laden') return leeg('Laden…', 'uurgegevens worden opgehaald uit Home Assistant');
  if (stat === 'nc') return leeg(EP_NC, 'geen ' + meterNaam + ' gevonden in Home Assistant');
  if (stat === 'geen') return leeg(EP_GEEN, 'Home Assistant heeft nog geen langetermijnstatistieken van deze meter');
  const act = k.actueel || {};
  const live = !!act.live;
  const eind = k.gegevensTot;
  const uurTot = act.uurTot || eind;
  const kaart = new Map();
  for (const per of ['gisteren', 'vandaag']) {
    const rs = k.reeksen && k.reeksen[per];
    if (!rs || rs.soort !== 'uur') continue;
    for (const pt of rs.punten || []) kaart.set(pt.t, { v: pt.kwh && pt.kwh[sleutel] !== undefined ? pt.kwh[sleutel] * factor : null, eur: pt.eur ? pt.eur[sleutel] : undefined, pt });
  }
  const N = 24;
  // Laatste 24 uurvakken; met live meterstanden is het laatste vak het lopende uur (t/m het tijdstip van de gegevens).
  const laatsteVak = live ? Math.floor(eind / 3600e3) * 3600e3 : uurTot - 3600e3;
  const slots = [];
  for (let i = 0; i < N; i++) {
    const t = laatsteVak - (N - 1 - i) * 3600e3;
    const x = kaart.get(t);
    slots.push({ t, v: x ? x.v : null, eur: x ? x.eur : undefined, lopend: !!(x && x.pt.lopend), e: x && x.pt.lopend ? eind : t + 3600e3 });
  }
  const met = slots.filter((x) => x.v !== null);
  if (!eind || !met.length) return leeg('Nog geen uurgegevens', 'in de laatste 24 uur zijn er geen uurstatistieken beschikbaar');
  const totaal = met.reduce((a, x) => a + x.v, 0), max = Math.max(...met.map((x) => x.v));
  kop.appendChild(el('span', 'ep-piek ep-piek-' + cls, 'totaal ' + epN(totaal, dec) + ' ' + eenheid));
  const W = 750, H = 168, mt = 12, mb = 30;
  const { ticks, step } = hpTicks(0, max > 0 ? max : 1, 3);
  const top = ticks[ticks.length - 1];
  const labs = ticks.map((v) => hpTickTxt(v, step));
  const ml = Math.max(54, Math.max(...labs.map((l) => l.length)) * 10 + 20), mr = 10;
  const pw = W - ml - mr, ph = H - mt - mb, bw = pw / N;
  const svg = epMk('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'cl-svg ep-vsvg cl-tik', role: 'img', 'aria-label': titel + ': ' + epN(totaal, dec) + ' ' + eenheid + ' in de laatste 24 uur' });
  const y = (v) => mt + ph - (v / top) * ph;
  ticks.forEach((v, i) => {
    svg.appendChild(epMk('line', { x1: ml, x2: W - mr, y1: y(v), y2: y(v), class: 'ep-vgrid' + (v === 0 ? ' nul' : '') }));
    svg.appendChild(epMk('text', { x: ml - 8, y: y(v) + 5, 'text-anchor': 'end', class: 'cl-ax' }, labs[i]));
  });
  const sel = epMk('rect', { class: 'ep-vsel', x: 0, y: mt, width: bw, height: ph, visibility: 'hidden' });
  svg.appendChild(sel);
  slots.forEach((x, i) => {
    const bx = ml + i * bw;
    if (x.v === null) { svg.appendChild(epMk('line', { x1: bx + bw * 0.2, x2: bx + bw * 0.8, y1: y(0) - 2, y2: y(0) - 2, class: 'ep-vgat' })); }
    else if (x.v > 0) svg.appendChild(epMk('rect', { x: bx + bw * 0.14, y: y(x.v), width: bw * 0.72, height: Math.max(1, y(0) - y(x.v)), rx: 2, class: 'ep-vbar ' + kleur + (x.lopend ? ' lopend' : '') }));
    if (i % 3 === 0) svg.appendChild(epMk('text', { x: bx + bw / 2, y: H - 8, 'text-anchor': 'middle', class: 'cl-axt' }, epP2(epParts(x.t).h) + ':00'));
  });
  // Aantikken: exacte hoeveelheid, tijdvak en kost van dat uur (blijft staan bij hertekenen; opnieuw tikken = weg).
  const tip = epMk('g', { class: 'cl-tip', visibility: 'hidden' });
  const tbg = epMk('rect', { rx: 8, ry: 8, class: 'cl-tip-bg' }); tip.appendChild(tbg);
  const tt1 = epMk('text', { class: 'cl-tip-t' }); tip.appendChild(tt1);
  const tt2 = epMk('text', { class: 'cl-tip-v' }); tip.appendChild(tt2);
  const exactDec = sleutel === 'water' ? 0 : 3;
  const toon = (i) => {
    if (i === null || i < 0 || i >= N) { sel.setAttribute('visibility', 'hidden'); tip.setAttribute('visibility', 'hidden'); return; }
    const x = slots[i];
    sel.setAttribute('x', ml + i * bw); sel.setAttribute('visibility', 'visible');
    tt1.textContent = epDatum(x.t) + ' · ' + epUur(x.t) + '–' + epUur(x.e) + (x.lopend ? ' (lopend uur)' : '');
    tt2.textContent = x.v === null ? EP_GEEN + ' voor dit uur' : epN(x.v, exactDec) + ' ' + eenheid + (x.eur !== undefined && x.eur !== null ? ' · ' + epEuro(x.eur) : '') + (x.lopend ? ' · meterstand ' + epUur(x.e) : '');
    const tw = Math.max(170, Math.max(tt1.textContent.length, tt2.textContent.length) * 8.2 + 20);
    const cx = ml + i * bw + bw / 2;
    const bx = cx > W / 2 ? cx - tw - 12 : cx + 12;
    tbg.setAttribute('x', bx); tbg.setAttribute('y', mt); tbg.setAttribute('width', tw); tbg.setAttribute('height', 52);
    tt1.setAttribute('x', bx + 10); tt1.setAttribute('y', mt + 19);
    tt2.setAttribute('x', bx + 10); tt2.setAttribute('y', mt + 40);
    tip.setAttribute('visibility', 'visible');
  };
  const tikSt = epTik[cls] || (epTik[cls] = { t: null });
  const vanTik = () => { const i = tikSt.t === null ? -1 : slots.findIndex((x) => x.t === tikSt.t); return i < 0 ? null : i; };
  const overlay = epMk('rect', { x: ml, y: mt, width: pw, height: ph + mb - 4, class: 'hp-hit', fill: 'transparent' });
  const idxUit = (ev) => { const r = svg.getBoundingClientRect(); return Math.floor(((ev.clientX - r.left) * (W / r.width) - ml) / bw); };
  overlay.addEventListener('pointerdown', (ev) => {
    const i = idxUit(ev);
    if (i < 0 || i >= N) return;
    tikSt.t = tikSt.t === slots[i].t ? null : slots[i].t;
    toon(vanTik());
  });
  overlay.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && ev.buttons === 0) { const i = idxUit(ev); if (i >= 0 && i < N) toon(i); } });
  overlay.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') toon(vanTik()); });
  svg.appendChild(overlay);
  svg.appendChild(tip);
  toon(vanTik());
  c.appendChild(svg);
  const ontbr = slots.filter((x) => x.v === null).length;
  c.appendChild(el('div', 'ep-vvoet', 'per uur · hoogste uur ' + epN(max, dec) + ' ' + eenheid + (ontbr ? ' · ' + ontbr + ' uur zonder gegevens' : '') + ' · gegevens t/m ' + epUur(eind) + (live ? ' (lopend uur: meterstand)' : '')));
  return c;
}

// ---------- Pagina ----------
function epKopOverzicht(p) {
  const kop = el('div', 'ep-head');
  kop.appendChild(epTitelBlok('Energie', p));
  const rechts = el('div', 'ep-head-r');
  rechts.appendChild(epTabs(EP_PERIODEN, p, (id) => { epPeriode = id; renderEnergyPage(true); }, 'ep-periodes'));
  const hb = el('button', 'ep-histbtn');
  hb.type = 'button';
  hb.appendChild(icon('clock'));
  hb.appendChild(el('span', 'ep-histbtn-t', 'Historiek & kosten'));
  hb.appendChild(el('span', 'ep-histbtn-p', '›'));
  hb.addEventListener('click', () => { hpPeriode = epPeriode; hpSel = null; epView = 'historiek'; piekenAanvragen(); renderEnergyPage(true); });
  rechts.appendChild(hb);
  kop.appendChild(rechts);
  return kop;
}
function renderEnergieOverzicht(box) {
  const k = epK();
  const p = epPeriode;
  box.appendChild(epKopOverzicht(p));
  box.appendChild(epTegels(k, p));
  const mid = el('div', 'ep-mid');
  mid.appendChild(epKostenTabel(k, p));
  mid.appendChild(epBerekening(k, p));
  box.appendChild(mid);
  const fl = el('section', 'card ep-card ep-flowcard');
  fl.appendChild(epKaartKop('Energiestromen', 'live vermogen in kW · energie: ' + EP_LABEL[p].toLowerCase(), 'zap'));
  fl.appendChild(epStroomschema(k, p));
  box.appendChild(fl);
  const bot = el('div', 'ep-bottom');
  bot.appendChild(epLiveKaart('Netafname (kW)', EN.vermogenNet, 'ep-live-imp', 'plug', 'gold'));
  bot.appendChild(epLiveKaart('Teruglevering (kW)', EN.vermogenInj, 'ep-live-exp', 'inject', 'green'));
  box.appendChild(bot);
  const bot2 = el('div', 'ep-bottom ep-bottom2');
  bot2.appendChild(epVerbrKaart(k, 'Afname gas (m³ per uur)', 'gas', 'ep-verbr-gas', 'flame', 'orange', 'm³', 1, 2, 'gasmeter'));
  bot2.appendChild(epVerbrKaart(k, 'Afname water (liter per uur)', 'water', 'ep-verbr-water', 'droplets', 'blue', 'liter', 1000, 0, 'watermeter'));
  box.appendChild(bot2);
}
function epRond(id, stap) { const s = id ? st(id) : null; const x = s ? parseFloat(s.state) : NaN; if (!Number.isFinite(x)) return s ? s.state : '-'; const w = s && unitOf(s) === 'W' ? 1000 : 1; return Math.round(x / w / stap); }
function epSignatuur() {
  const k = epK(), pk = piekenState;
  const b = [epView, epPeriode, hpPeriode, hpMeter, hpModus, hpSel === null ? '' : hpSel, k ? k.berekend + ':' + (k.verouderd ? 1 : 0) : 'geen', pk ? pk.berekend : 'geen'];
  if (epView === 'overzicht') {
    for (const id of [E.dsmrPower, E.dsmrProd, E.volvoPower]) b.push(epRond(id, 0.05));
    for (const id of [E.laadpaal, EN.airco[0].c, EN.airco[1].c]) { const s = id ? st(id) : null; b.push(s ? s.state + '|' + (s.attrs && s.attrs.hvac_action ? s.attrs.hvac_action : '') : '-'); }
    for (const id of [EN.airco[0].w, EN.airco[1].w]) b.push(epRond(id, 0.05));
    for (const id of [EN.vermogenNet, EN.vermogenInj]) { const h = HIST[id + '|24']; b.push(Array.isArray(h) && h.length ? h.length + ':' + h[h.length - 1][0] : (h && h.error ? 'fout' : '-')); }
    b.push(Math.floor(Date.now() / 60e3));
  }
  return b.join('~');
}
// Hertekenen is goedkoop als er niets veranderd is; live waarden hertekenen hooguit om de 1,5 seconde.
function renderEnergyPage(force) {
  const box = document.getElementById('energypage');
  if (!box) return;
  const sig = epSignatuur();
  if (!force && sig === epSig) return;
  const nu = Date.now();
  if (!force && nu - epLast < 1500) {
    if (!epTimer) epTimer = setTimeout(() => { epTimer = 0; if (currentPage === 'energy') renderEnergyPage(); }, 1600);
    return;
  }
  epSig = sig; epLast = nu;
  box.classList.add('ep-page');
  if (!box._epScroll) { box._epScroll = true; box.addEventListener('scroll', () => { box.classList.toggle('ep-gescrold', box.scrollTop > 2); }, { passive: true }); }
  box.classList.toggle('ep-historiek', epView === 'historiek');
  box.classList.toggle('ep-overzicht', epView !== 'historiek');
  // Scrollpositie bewaren over het hertekenen (anders springt de pagina naar boven bij elke live-update); een andere weergave begint bovenaan.
  const weergave = epView + '|' + (epView === 'historiek' ? '' : 'o');
  const scrollOud = box._epWeergave === weergave ? box.scrollTop : 0;
  box._epWeergave = weergave;
  box.replaceChildren();
  try {
    if (epView === 'historiek') renderHistoriekPage(box);
    else renderEnergieOverzicht(box);
  } catch (e) {
    console.error(e);
    box.appendChild(el('div', 'ep-fout', 'De energiepagina kon niet getekend worden: ' + (e && e.message ? e.message : e)));
  }
  if (box.scrollTop !== scrollOud) box.scrollTop = scrollOud;
  box.classList.toggle('ep-gescrold', box.scrollTop > 2);
}
function piekenAanvragen() { send({ type: 'pieken_req' }); }
function energieAanvragen() {
  for (const ent of [EN.vermogenNet, EN.vermogenInj]) send({ type: 'history', entity: ent, hours: 24 });
  send({ type: 'kosten_req' });
  piekenAanvragen();
}
// Aangeroepen door showPage('energy'): altijd terug naar het overzicht, verse gegevens opvragen.
function energieOpen() {
  epView = 'overzicht';
  hpSel = null;
  energieAanvragen();
  renderEnergyPage(true);
}
function onPieken(m) {
  piekenState = m && m.type === 'pieken' ? m : null;
  if (currentPage === 'energy') renderEnergyPage();
}
