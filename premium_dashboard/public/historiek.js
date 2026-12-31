'use strict';
// Historiek & kosten (0.2.163). Leest hetzelfde `kosten`-bericht (v2) als de Energiepagina en het `pieken`-bericht.
// Grafiek: volledige breedte met verticale as, rasterlijnen, datumlabels en exacte waarden; goud = elektriciteit,
// oranje = gas, lichtblauw = water; groen = injectie/lagere kosten, rood = hogere kosten.
// Gebruikt hulpfuncties uit energie.js (epN, epEuro, epParts, ...) en app.js (el, icon, send).

const HP_PERIODEN = [['vandaag', 'Vandaag'], ['gisteren', 'Gisteren'], ['week', 'Week'], ['maand', 'Maand'], ['jaar', 'Jaar'], ['alles', 'Alles']];
const HP_METERS = [['elec', 'Elektriciteit', EP_KLEUR.goud, 'zap'], ['gas', 'Gas', EP_KLEUR.gas, 'flame'], ['water', 'Water', EP_KLEUR.water, 'droplets']];
let hpPeriode = 'week';
let hpMeter = 'elec';
let hpModus = 'verbruik';   // 'verbruik' | 'kosten'
let hpSel = null;           // index van de aangetikte staaf of null

const hpGetal = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
function hpCfg(meter, modus) {
  const g = (f) => (pt) => hpGetal(f(pt));
  if (meter === 'elec') {
    return modus === 'verbruik'
      ? { naam: 'Afname', naam2: 'Teruglevering', eenh: 'kWh', dec: 2, kleur: EP_KLEUR.goud, kleur2: EP_KLEUR.groen, up: g((p) => p.kwh && p.kwh.afname), down: g((p) => p.kwh && p.kwh.inj) }
      : { naam: 'Afname', naam2: 'Injectievergoeding', eenh: '€', dec: 2, kleur: EP_KLEUR.goud, kleur2: EP_KLEUR.groen, up: g((p) => p.eur && p.eur.elec), down: g((p) => p.eur && p.eur.inj), euro: true };
  }
  if (meter === 'gas') {
    return modus === 'verbruik'
      ? { naam: 'Gasverbruik', eenh: 'm³', dec: 2, kleur: EP_KLEUR.gas, up: g((p) => p.kwh && p.kwh.gas) }
      : { naam: 'Gaskosten', eenh: '€', dec: 2, kleur: EP_KLEUR.gas, up: g((p) => p.eur && p.eur.gas), euro: true };
  }
  return modus === 'verbruik'
    ? { naam: 'Waterverbruik', eenh: 'liter', dec: 0, kleur: EP_KLEUR.water, up: g((p) => (p.kwh && typeof p.kwh.water === 'number' ? p.kwh.water * 1000 : null)) }
    : { naam: 'Waterkosten', eenh: '€', dec: 2, kleur: EP_KLEUR.water, up: g((p) => p.eur && p.eur.water), euro: true };
}
function hpMeterSleutels(meter) { return meter === 'elec' ? ['dag', 'nacht'] : [meter]; }
// 0.2.168: dekking van de GEKOZEN meter (niet van alle meters samen). Elektriciteit = afname + injectie.
function hpDekSleutels(k, meter) {
  const sl = meter === 'elec' ? ['dag', 'nacht', 'injDag', 'injNacht'] : [meter];
  return sl.filter((x) => k && k.gekoppeld && k.gekoppeld[x] && k.heeftData && k.heeftData[x]);
}
function hpPuntUren(pt, sl) {   // uren met gegevens in deze staaf voor de gekozen meter
  if (!pt || !pt.um || !sl || !sl.length) return pt ? pt.u : 0;
  let m = Infinity;
  for (const x of sl) if (typeof pt.um[x] === 'number') m = Math.min(m, pt.um[x]);
  return m === Infinity ? pt.u : m;
}
function hpFractie(k, p, meter) {   // fractie beschikbare uren van de periode voor de gekozen meter
  const d = k && k.dekking && k.dekking[p];
  if (!d) return null;
  const pm = d.perMeter, sl = hpDekSleutels(k, meter);
  if (!pm || !sl.length) return d.fractie;
  let m = Infinity;
  for (const x of sl) if (pm[x] && pm[x].verwacht) m = Math.min(m, pm[x].uren / pm[x].verwacht);
  return m === Infinity ? d.fractie : m;
}

// ---------- Assen ----------
function hpTicks(lo, hi, maxN) {
  const span = hi - lo || 1;
  const raw = span / (maxN || 5);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
  const out = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(Math.round(v / step) * step);
  return { ticks: out, step };
}
function hpTickTxt(v, step) {
  const dec = step >= 1 && Number.isInteger(step) ? 0 : (Math.round(step * 10) / 10 === step ? 1 : 2);
  return epN(v, dec).replace('-', '−');
}
function hpXLabels(ser, N) {
  const out = [];
  if (ser.soort === 'uur') {
    for (let i = 0; i < N; i++) out.push({ a: epP2(epParts(ser.dagStart + i * 3600e3).h), b: '', c: '' });
    return out;
  }
  ser.punten.forEach((pt, i) => {
    const pr = epParts(pt.t);
    if (ser.soort === 'dag') {
      const nieuweMaand = pr.d === 1 || i === 0;
      out.push({ a: EP_DAG[pr.wd], b: String(pr.d), c: nieuweMaand ? EP_MND[pr.m - 1] + (i === 0 || pr.m === 1 ? ' ' + pr.y : '') : '' });
    } else {
      out.push({ a: EP_MND[pr.m - 1], b: i === 0 || pr.m === 1 ? String(pr.y) : '', c: '' });
    }
  });
  return out;
}
function hpBucketTekst(ser, pt) {
  if (!pt) return '';
  if (ser.soort === 'uur') return epDatum(pt.t, true) + ' · ' + epUur(pt.t) + '–' + epUur(pt.e);
  if (ser.soort === 'dag') return epDatum(pt.t, true);
  const pr = epParts(pt.t);
  return EP_MND_LANG[pr.m - 1] + ' ' + pr.y;
}

// ---------- Grafiek ----------
function hpMelding(host, tekst, sub) {
  host.replaceChildren();
  const m = el('div', 'hp-leeg');
  m.appendChild(el('div', 'hp-leeg-t', tekst));
  if (sub) m.appendChild(el('div', 'hp-leeg-s', sub));
  host.appendChild(m);
}
// Geeft { tekenSelectie() } terug of null. `readout` is het HTML-element met de waarden van de gekozen staaf.
function hpGrafiek(host, k, p, readout) {
  host.replaceChildren();
  const cfg = hpCfg(hpMeter, hpModus);
  const st0 = epStatus(k, hpMeterSleutels(hpMeter));
  if (st0 === 'nc') { hpMelding(host, EP_NC, 'Deze meter is niet gekoppeld in Home Assistant.'); return null; }
  if (st0 === 'geen') { hpMelding(host, EP_GEEN, 'Home Assistant heeft nog geen langetermijnstatistieken voor deze meter.'); return null; }
  const ser = k.reeksen && k.reeksen[p];
  if (!ser || !ser.punten || !ser.punten.length) { hpMelding(host, 'Nog geen volledig uur in deze periode', 'Zodra het eerste uur is afgesloten verschijnt hier de grafiek.'); return null; }
  const W = Math.round(host.clientWidth) || 1500, H = Math.round(host.clientHeight) || 360;
  const N = ser.soort === 'uur' ? (ser.dagUren || 24) : ser.punten.length;
  const idx = (pt, i) => (ser.soort === 'uur' && ser.dagStart !== undefined ? Math.round((pt.t - ser.dagStart) / 3600e3) : i);
  const cur = Array.from({ length: N }, () => ({ up: null, down: null, pt: null }));
  ser.punten.forEach((pt, i) => { const ix = idx(pt, i); if (ix >= 0 && ix < N) cur[ix] = { up: cfg.up(pt), down: cfg.down ? cfg.down(pt) : null, pt }; });
  const vgl = k.vergelijking && k.vergelijking[p];
  const vorig = vgl && vgl.geldig && vgl.vorig && Array.isArray(vgl.vorig.reeks) ? vgl.vorig : null;
  let prev = null;
  if (vorig) {
    prev = Array.from({ length: N }, () => ({ up: null, down: null, pt: null }));
    vorig.reeks.forEach((pt, i) => { const ix = ser.soort === 'uur' ? Math.round((pt.t - vorig.van) / 3600e3) : i; if (ix >= 0 && ix < N) prev[ix] = { up: cfg.up(pt), down: cfg.down ? cfg.down(pt) : null, pt }; });
  }
  const heeftWaarde = cur.some((x) => x.up !== null || x.down !== null);
  if (!heeftWaarde) {
    hpMelding(host, hpModus === 'kosten' ? 'Geen bedragen beschikbaar' : EP_GEEN, hpModus === 'kosten' ? 'Tarieven zijn niet (volledig) ingesteld: vul ze in via ' + EP_PAD + '.' : 'Er zijn geen uurgegevens in deze periode.');
    return null;
  }
  let hi = 0, lo = 0;
  for (const x of cur.concat(prev || [])) {
    if (x.up !== null) hi = Math.max(hi, x.up);
    if (x.down !== null) lo = Math.min(lo, -x.down);
  }
  if (hi === 0 && lo === 0) hi = 1;
  let { ticks, step } = hpTicks(lo, hi, 5);
  // Enkel een klein negatief deel (bv. wat injectie naast veel afname): geen negatieve as, wel een band onder de nul voor staaf en waarde.
  // Voorwaarde: de langste negatieve staaf (met de grootst mogelijke grafiekhoogte geschat) is hoogstens 16 px, zodat staaf + waarde in de band passen.
  let band = 0;
  if (lo < 0 && hi > 0) {
    const bov = ticks.filter((v) => v >= -step / 1000);
    const tTopF = bov[bov.length - 1];
    if (tTopF > 0 && -lo * (H - 38 - 36 - 38) / tTopF <= 16) { ticks = bov; band = 38; }
  }
  const tTop = ticks[ticks.length - 1], tBot = ticks[0];
  const labels = ticks.map((v) => hpTickTxt(v, step));
  const ml = Math.max(70, Math.max(...labels.map((l) => l.length)) * 10.4 + 24), mr = 14, mt = 38;
  const pw = W - ml - mr;
  const bw = pw / N;
  // X-labels (uitgedund zodat ze nooit overlappen); de marge onder de grafiek volgt het aantal regels dat echt getekend wordt (uur: 1, maand/jaar: 2, dag: 3).
  const xl = hpXLabels(ser, N);
  const labW = Math.max(...xl.map((l) => Math.max(l.a.length, l.b.length))) * 9.4 + 10;
  const elke = Math.max(1, Math.ceil(labW / bw));
  let regels = 1;
  xl.forEach((l, i) => { if (i % elke === 0) { if (l.b) regels = Math.max(regels, 2); if (l.c) regels = 3; } });
  const mb = regels === 3 ? 76 : regels === 2 ? 56 : 36;
  const ph = H - mt - mb;
  const pxPer = (ph - band) / ((tTop - tBot) || 1);
  const y = (v) => mt + (tTop - v) * pxPer;
  const hasPrev = !!prev;
  const barW = Math.max(3, Math.min(hasPrev ? bw * 0.4 : bw * 0.66, hasPrev ? 46 : 64));
  const svg = epMk('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'hp-svg', role: 'img', 'aria-label': cfg.naam + ' per ' + (ser.soort === 'uur' ? 'uur' : ser.soort === 'dag' ? 'dag' : 'maand') });
  const defs = epMk('defs', {});
  const pat = (id, kleur) => {
    const pt = epMk('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    pt.appendChild(epMk('rect', { width: 8, height: 8, fill: kleur, 'fill-opacity': 0.28 }));
    pt.appendChild(epMk('rect', { width: 3.5, height: 8, fill: kleur }));
    defs.appendChild(pt);
  };
  pat('hp-ha-1', cfg.kleur);
  if (cfg.kleur2) pat('hp-ha-2', cfg.kleur2);
  svg.appendChild(defs);
  // Rasterlijnen en verticale as
  for (let i = 0; i < ticks.length; i++) {
    const v = ticks[i], yy = y(v);
    svg.appendChild(epMk('line', { x1: ml, x2: W - mr, y1: yy, y2: yy, class: 'hp-grid' + (Math.abs(v) < step / 1000 ? ' nul' : '') }));
    svg.appendChild(epMk('text', { x: ml - 10, y: yy + 6, class: 'hp-ax', 'text-anchor': 'end' }, labels[i]));
  }
  svg.appendChild(epMk('line', { x1: ml, x2: ml, y1: mt, y2: mt + ph, class: 'hp-as' }));
  svg.appendChild(epMk('text', { x: 2, y: 20, class: 'hp-unit' }, cfg.eenh));
  // Selectie-achtergrond
  const selRect = epMk('rect', { class: 'hp-sel', x: 0, y: mt, width: bw, height: ph, visibility: 'hidden' });
  svg.appendChild(selRect);
  const yPlot = mt + ph;
  xl.forEach((l, i) => {
    if (i % elke !== 0) return;
    const cx = ml + i * bw + bw / 2;
    svg.appendChild(epMk('text', { x: cx, y: yPlot + 24, class: 'hp-xa', 'text-anchor': 'middle' }, l.a));
    if (l.b) svg.appendChild(epMk('text', { x: cx, y: yPlot + 45, class: 'hp-xb', 'text-anchor': 'middle' }, l.b));
    if (l.c) svg.appendChild(epMk('text', { x: cx, y: yPlot + 65, class: 'hp-xc', 'text-anchor': 'middle' }, l.c));
  });
  // Staven
  const y0 = y(0);
  const dec = cfg.dec;
  const gT = k.gegevensTot || 0;
  let gaten = 0;
  const staaf = (x, w, v, kleurNr, kleur, opts) => {
    const top = v >= 0 ? y(v) : y0, h = Math.max(1.5, Math.abs(y(v) - y0));
    const r = epMk('rect', { x, y: top, width: w, height: h, rx: Math.min(4, w / 2), class: 'hp-bar' + (opts.prev ? ' prev' : '') + (opts.deels ? ' deels' : ''), fill: opts.deels ? 'url(#hp-ha-' + kleurNr + ')' : kleur });
    if (opts.prev) { r.setAttribute('fill-opacity', '0.38'); r.setAttribute('stroke', kleur); r.setAttribute('stroke-width', '1.5'); r.setAttribute('stroke-opacity', '0.85'); }
    if (opts.deels) { r.setAttribute('stroke', kleur); r.setAttribute('stroke-width', '1.5'); }
    svg.appendChild(r);
    return { top, h };
  };
  const waardeLabel = (cx, v, opt) => {
    if (opt.prev) return;
    // Geen ruis: een waarde die op de weergegeven decimalen nul is krijgt enkel een label bij brede staven (hoofdreeks).
    const nul = Math.abs(v) < 0.5 * Math.pow(10, -dec);
    if (nul && (opt.neg || bw < 30)) return;
    const txt = (v < 0 && cfg.euro ? '−' : '') + epN(Math.abs(v), dec);
    const pos = !opt.neg && v >= 0;
    // Breedte-inschatting: positieve labels houden extra ruimte tot hun buren; labels onder de nul (kleine injectie) worden per teken geschat, zodat '−0,01' in een slot van ±52 px gewoon past.
    let tw = txt.length * 8.8 + 6;
    if (!pos) { tw = 4; for (const ch of txt) tw += ch === ',' || ch === '.' ? 4.8 : ch === '−' ? 9.8 : 9.2; }
    const topY = pos ? y(v) : y0;
    const botY = pos ? y0 : y(v);
    if (tw <= bw - 3) {
      svg.appendChild(epMk('text', { x: cx, y: pos ? topY - 7 : botY + 19, class: 'hp-val', 'text-anchor': 'middle' }, txt));
    } else if (bw >= 21) {
      const need = tw + 4;
      if (pos) {
        if (topY - need >= 2) svg.appendChild(epMk('text', { x: cx, y: topY - 5, class: 'hp-val rot', 'text-anchor': 'start', transform: 'rotate(-90 ' + cx + ' ' + (topY - 5) + ')', dy: 5 }, txt));
        else if (topY !== botY && botY - topY >= need) svg.appendChild(epMk('text', { x: cx, y: topY + need - 2, class: 'hp-val rot in', 'text-anchor': 'start', transform: 'rotate(-90 ' + cx + ' ' + (topY + need - 2) + ')', dy: 5 }, txt));
      } else if (botY + need <= yPlot + 2) svg.appendChild(epMk('text', { x: cx, y: botY + 5, class: 'hp-val rot', 'text-anchor': 'start', transform: 'rotate(90 ' + cx + ' ' + (botY + 5) + ')', dy: 5 }, txt));
      else if (botY - topY >= need) svg.appendChild(epMk('text', { x: cx, y: botY - need + 2, class: 'hp-val rot in', 'text-anchor': 'start', transform: 'rotate(90 ' + cx + ' ' + (botY - need + 2) + ')', dy: 5 }, txt));
    }
  };
  for (let i = 0; i < N; i++) {
    const cx = ml + i * bw + bw / 2;
    const c = cur[i];
    const deels = c.pt ? hpPuntUren(c.pt, hpDekSleutels(k, hpMeter)) < c.pt.n : false;
    const cxCur = hasPrev ? cx + 2 + barW / 2 : cx;
    const prevOk = !(c.pt && c.pt.lopend && ser.soort === 'uur');
    if (hasPrev && prevOk && prev[i] && prev[i].up !== null) staaf(cx - 2 - barW, barW, prev[i].up, 1, cfg.kleur, { prev: true });
    if (hasPrev && prevOk && prev[i] && prev[i].down !== null && Math.abs(prev[i].down) >= 0.5 * Math.pow(10, -dec)) staaf(cx - 2 - barW, barW, -prev[i].down, 2, cfg.kleur2, { prev: true });
    if (c.up !== null) { staaf(cxCur - barW / 2, barW, c.up, 1, cfg.kleur, { deels }); waardeLabel(cxCur, c.up, {}); }
    if (c.down !== null && Math.abs(c.down) >= 0.5 * Math.pow(10, -dec)) { staaf(cxCur - barW / 2, barW, -c.down, 2, cfg.kleur2, { deels }); waardeLabel(cxCur, -c.down, { neg: true }); }
    // Gat: afgesloten uur/dag zonder gegevens → streepje op de nulas
    if (c.pt === null && ser.soort !== 'uur') { /* geen punt = buiten bereik */ }
    if (c.pt && c.up === null && c.down === null && c.pt.e <= gT) { // afgesloten tijdvak zonder enige waarde
      gaten++;
      const t = epMk('line', { x1: cx - barW / 2, x2: cx + barW / 2, y1: y0 - 2, y2: y0 - 2, class: 'hp-gat' });
      t.appendChild(epMk('title', {}, 'Geen gegevens'));
      svg.appendChild(t);
    }
  }
  // Interactie: aantikken geeft de exacte waarden van die staaf
  const overlay = epMk('rect', { x: ml, y: mt, width: pw, height: ph + 6, class: 'hp-hit', fill: 'transparent' });
  svg.appendChild(overlay);
  const toon = (i) => {
    hpSel = i;
    if (i === null || i < 0 || i >= N) { selRect.setAttribute('visibility', 'hidden'); hpReadout(readout, k, p, ser, cfg, cur, prev, null); return; }
    selRect.setAttribute('x', ml + i * bw); selRect.setAttribute('width', bw); selRect.setAttribute('visibility', 'visible');
    hpReadout(readout, k, p, ser, cfg, cur, prev, i);
  };
  const aantikken = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (W / r.width);
    const i = Math.floor((px - ml) / bw);
    if (i < 0 || i >= N) return;
    toon(hpSel === i && ev.type === 'pointerdown' ? null : i);
  };
  overlay.addEventListener('pointerdown', aantikken);
  overlay.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && ev.buttons === 0) { const r = svg.getBoundingClientRect(); const i = Math.floor(((ev.clientX - r.left) * (W / r.width) - ml) / bw); if (i >= 0 && i < N && i !== hpSel) toon(i); } });
  host.appendChild(svg);
  toon(hpSel !== null && hpSel < N ? hpSel : null);
  return { N, hasPrev, gaten };
}
// Waarden van de gekozen staaf (of de periodetotalen) in de toolbar.
function hpReadout(box, k, p, ser, cfg, cur, prev, i) {
  box.replaceChildren();
  const fmt = (v) => (v === null || v === undefined ? '–' : cfg.euro ? epEuro(v) : epN(v, cfg.dec) + ' ' + cfg.eenh);
  const hoev = (x, dec, eenh) => (typeof x === 'number' && Number.isFinite(x) ? epN(x, dec) + ' ' + eenh : EP_ONTBREEKT.toLowerCase());
  if (i === null) {
    const v = (k.verbruik && k.verbruik[p]) || {};
    const r = k.rijen || {};
    box.appendChild(el('div', 'hp-ro-t', 'Totaal ' + EP_LABEL[p].toLowerCase() + ' · ' + epPeriodeTekst(p)));
    const l = el('div', 'hp-ro-v');
    if (hpMeter === 'elec') {
      l.appendChild(el('span', 'goud', 'Afname ' + hoev(v.afname, 2, 'kWh') + (r.elec && r.elec[p] !== null && r.elec[p] !== undefined ? ' · ' + epEuro(r.elec[p]) : '')));
      if (k.gekoppeld && (k.gekoppeld.injDag || k.gekoppeld.injNacht)) l.appendChild(el('span', 'groen', 'Teruglevering ' + hoev(v.inj, 2, 'kWh') + (r.injectie && r.injectie[p] !== null && r.injectie[p] !== undefined ? ' · ' + epEuro(-r.injectie[p]) : '')));
    } else if (hpMeter === 'gas') {
      l.appendChild(el('span', 'gas', 'Gas ' + hoev(v.gas, 2, 'm³') + (r.gas && r.gas[p] !== null && r.gas[p] !== undefined ? ' · ' + epEuro(r.gas[p]) : '')));
    } else {
      l.appendChild(el('span', 'water', 'Water ' + (typeof v.water === 'number' && Number.isFinite(v.water) ? Math.round(v.water * 1000).toLocaleString('nl-BE') + ' liter' : EP_ONTBREEKT.toLowerCase()) + (r.water && r.water[p] !== null && r.water[p] !== undefined ? ' · ' + epEuro(r.water[p]) : '')));
    }
    box.appendChild(l);
    return;
  }
  const c = cur[i];
  const lbl = c.pt ? hpBucketTekst(ser, c.pt) : (ser.soort === 'uur' ? epP2(epParts(ser.dagStart + i * 3600e3).h) + ':00' : '');
  const kop = el('div', 'hp-ro-t', lbl);
  if (c.pt && c.pt.lopend) kop.appendChild(el('span', 'hp-ro-w', ' · lopend, t/m ' + epUur(c.pt.tot) + ' (meterstand)'));
  else if (c.pt && hpPuntUren(c.pt, hpDekSleutels(k, hpMeter)) < c.pt.n) kop.appendChild(el('span', 'hp-ro-w', ' · niet alle uren beschikbaar (' + hpPuntUren(c.pt, hpDekSleutels(k, hpMeter)) + ' van ' + c.pt.n + ')'));
  box.appendChild(kop);
  const l = el('div', 'hp-ro-v');
  if (c.up === null && c.down === null) l.appendChild(el('span', 'dim', c.pt ? EP_GEEN + ' voor dit tijdvak' : 'Nog niet beschikbaar'));
  else {
    if (c.up !== null) l.appendChild(el('span', hpMeter === 'elec' ? 'goud' : hpMeter, cfg.naam + ' ' + fmt(c.up)));
    if (c.down !== null) l.appendChild(el('span', 'groen', cfg.naam2 + ' ' + (cfg.euro ? epEuro(-c.down) : fmt(c.down))));
  }
  if (prev && prev[i] && (prev[i].up !== null || prev[i].down !== null) && !(c.pt && c.pt.lopend && ser.soort === 'uur')) {
    const pv = prev[i];
    const s = [];
    if (pv.up !== null) s.push(fmt(pv.up));
    if (pv.down !== null) s.push((cfg.euro ? epEuro(-pv.down) : fmt(pv.down)) + ' terug');
    l.appendChild(el('span', 'prev', 'vorige periode: ' + s.join(' · ')));
  }
  box.appendChild(l);
}

// ---------- Vergelijkingstabel ----------
function hpVergelijking(k, p) {
  const c = el('section', 'card ep-card hp-vgl');
  c.appendChild(epKaartKop('Vergelijking met vorige periode', EP_LABEL[p], 'zap'));
  const vgl = k.vergelijking && k.vergelijking[p];
  const vo = vgl && vgl.vorig ? vgl.vorig : null;
  const geldig = !!(vgl && vgl.geldig && vo);
  // "Nu" = dezelfde soort venster als "Vorige" (afgesloten uren): met live meterstanden bestaat er geen gelijkwaardig deel-uur in de vorige periode.
  const hw = vgl && vgl.huidigWaarden ? vgl.huidigWaarden : null;
  const v = hw ? hw.q || {} : (k.verbruik && k.verbruik[p]) || {};
  const r = {};
  if (hw) for (const sl of ['elec', 'gas', 'water', 'netto']) r[sl] = { [p]: hw.eur ? hw.eur[sl] : null };
  if (hw) r.injectie = { [p]: hw.eur ? hw.eur.inj : null };
  if (!hw) Object.assign(r, k.rijen || {});
  const vp = vo ? vo.q || {} : {};
  const veur = vo ? vo.eur || {} : {};
  const per = el('div', 'hp-vper');
  per.appendChild(el('span', null, 'Deze periode: ' + (epVensterTekst(vgl && vgl.huidig ? vgl.huidig.van : 0, vgl && vgl.huidig ? vgl.huidig.tot : 0) || epPeriodeTekst(p))));
  per.appendChild(el('span', geldig ? '' : 'dim', 'Vorige: ' + (vo && geldig ? epVensterTekst(vo.van, vo.tot) : '–')));
  c.appendChild(per);
  const tbl = el('div', 'hp-vtbl');
  const kop = el('div', 'hp-vr hp-vkop');
  for (const t of ['Post', 'Nu', 'Vorige', 'Verschil €', 'Verschil %']) kop.appendChild(el('span', 'hp-vc', t));
  tbl.appendChild(kop);
  const rij = (lab, cls, cur, vor, qNu, qVor, sl) => {
    const x = el('div', 'hp-vr' + (cls ? ' ' + cls : ''));
    x.appendChild(el('span', 'hp-vc hp-vl', lab));
    const status = sl ? epStatus(k, sl) : 'ok';
    if (status !== 'ok') { x.appendChild(epNcPil('hp-vc span4 hp-vnc', status, sl, true)); tbl.appendChild(x); return; }
    const cel = (waarde, q, extra) => { const s = el('span', 'hp-vc ' + (extra || '')); s.appendChild(el('b', null, epEuro(waarde))); if (q) s.appendChild(el('small', null, q)); return s; };
    x.appendChild(cel(cur, qNu));
    if (!geldig) {
      x.appendChild(el('span', 'hp-vc dim', '–'));
      x.appendChild(el('span', 'hp-vc dim', '–'));
      x.appendChild(el('span', 'hp-vc dim', '–'));
    } else if (cur === null || cur === undefined || vor === null || vor === undefined) {
      x.appendChild(cel(vor, qVor));
      x.appendChild(el('span', 'hp-vc dim', '–'));
      x.appendChild(el('span', 'hp-vc dim', '–'));
    } else {
      x.appendChild(cel(vor, qVor));
      // Verschil op de exacte bedragen; afronden enkel bij weergave (een verschil onder een halve cent toont als gelijk).
      const d = cur - vor;
      const kl = d <= -0.005 ? 'goed' : d >= 0.005 ? 'slecht' : 'gelijk';
      // Een percentage op een basis kleiner dan € 0,10 zegt niets (bv. + 100 % op één cent): dan een streepje.
      const pct = Math.abs(vor) >= 0.095 ? d / Math.abs(vor) * 100 : null;
      x.appendChild(el('span', 'hp-vc d ' + kl, epEuro(d, { plus: true })));
      x.appendChild(el('span', 'hp-vc d ' + (pct === null ? 'gelijk' : kl), pct === null ? '–' : epPct(pct)));
    }
    tbl.appendChild(x);
  };
  const inj = (x) => (x === null || x === undefined ? null : -x);
  rij('Elektriciteit (afname)', '', r.elec ? r.elec[p] : null, veur.elec, epN(v.afname, 2) + ' kWh', vo ? epN(vp.afname, 2) + ' kWh' : '', ['dag', 'nacht']);
  rij('Injectievergoeding (−)', 'inj', inj(r.injectie ? r.injectie[p] : null), inj(veur.inj), epN(v.inj, 2) + ' kWh', vo ? epN(vp.inj, 2) + ' kWh' : '', ['injDag', 'injNacht']);
  rij('Gas', '', r.gas ? r.gas[p] : null, veur.gas, epN(v.gas, 2) + ' m³', vo ? epN(vp.gas, 2) + ' m³' : '', ['gas']);
  rij('Water', '', r.water ? r.water[p] : null, veur.water, epN(v.water, 3) + ' m³', vo ? epN(vp.water, 3) + ' m³' : '', ['water']);
  rij('Totaal netto', 'tot', r.netto ? r.netto[p] : null, veur.netto, '', '', null);
  c.appendChild(tbl);
  if (geldig) c.appendChild(el('div', 'ep-voet', 'Gelijkwaardige periodes (zelfde lengte en uren) met minstens 95 % uurdekking' + (hw && hw.live && vgl.huidig ? ', op afgesloten uren t/m ' + epUur(vgl.huidig.tot) : '') + '. Groen = lagere kosten, rood = hogere kosten.'));
  else {
    const m = el('div', 'hp-geenvgl');
    if (p === 'alles') m.appendChild(document.createTextNode('“Alles” heeft geen vorige periode om mee te vergelijken.'));
    else {
      m.appendChild(el('b', null, 'Geen vergelijking mogelijk. '));
      m.appendChild(document.createTextNode((vgl && vgl.reden) || 'Nog geen gegevens.'));
    }
    c.appendChild(m);
  }
  return c;
}

// ---------- Kwartierpieken ----------
function hpPiekTijd(t, nauw) {
  if (!t) return '';
  if (nauw === 'uur') return epDatum(t, true) + ' · tussen ' + epUur(t) + ' en ' + epUur(t + 3600e3);
  return epDatum(t, true) + ' · ' + epUur(t) + '–' + epUur(t + 900e3);
}
function hpPiekDelen(t, nauw) {
  if (!t) return { dag: '', tijd: '' };
  if (nauw === 'uur') return { dag: epDatum(t, true), tijd: 'tussen ' + epUur(t) + ' en ' + epUur(t + 3600e3) };
  return { dag: epDatum(t, true), tijd: epUur(t) + '–' + epUur(t + 900e3) };
}
function hpMaandChart(pk, W, H) {
  const lijst = (pk.maanden || []).slice(-13);
  H = Math.max(H, 100);
  const ml = 60, mt = 18;
  const svg = epMk('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'hp-mchart', role: 'img', 'aria-label': 'Evolutie van de maandpieken' });
  const maxKw = Math.max(5, ...lijst.map((x) => x.kw)) * 1.08;
  const pw = W - ml - 4, bw = pw / Math.max(lijst.length, 6);
  // Labels uitdunnen vanaf de laatste maand zodat ze nooit over elkaar lopen; onder de eerste maand en onder elke januari staat het jaartal.
  const elkeV = Math.max(1, Math.ceil(34 / bw)), elkeM = Math.max(1, Math.ceil(28 / bw));
  const toonM = (i) => (lijst.length - 1 - i) % elkeM === 0;
  const metJaar = (x, i) => i === 0 || x.m.slice(5) === '01';
  // De lopende maand (laatste staaf, nog niet afgesloten) krijgt het woordje 'lopend' op de jaarregel, tenzij daar al een jaartal in de buurt staat.
  const lopendLabel = (i) => lijst[i].lopend && i === lijst.length - 1 && !metJaar(lijst[i], i) && !(i > 0 && toonM(i - 1) && metJaar(lijst[i - 1], i - 1));
  const jaarRegel = lijst.some((x, i) => (toonM(i) && metJaar(x, i)) || lopendLabel(i));
  const mb = jaarRegel ? 38 : 22;
  const y = (v) => mt + (1 - v / maxKw) * (H - mt - mb);
  const defs = epMk('defs', {});
  const pat = epMk('pattern', { id: 'hp-ha-m', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  pat.appendChild(epMk('rect', { width: 6, height: 6, fill: EP_KLEUR.blauw, 'fill-opacity': 0.25 }));
  pat.appendChild(epMk('rect', { width: 2.5, height: 6, fill: EP_KLEUR.blauw }));
  defs.appendChild(pat);
  svg.appendChild(defs);
  svg.appendChild(epMk('line', { x1: ml, x2: W - 2, y1: y(0), y2: y(0), class: 'hp-grid nul' }));
  const yMin = y(2.5);
  svg.appendChild(epMk('line', { x1: ml, x2: W - 2, y1: yMin, y2: yMin, class: 'hp-min' }));
  svg.appendChild(epMk('text', { x: ml - 6, y: yMin + 5, class: 'hp-mt', 'text-anchor': 'end' }, 'min. 2,5'));
  svg.appendChild(epMk('text', { x: ml - 6, y: y(0) + 5, class: 'hp-mt', 'text-anchor': 'end' }, '0'));
  lijst.forEach((x, i) => {
    const cx = ml + i * bw + bw / 2, w = Math.min(24, bw * 0.7);
    const off = x.bron === 'officieel';
    const h = Math.max(1.5, y(0) - y(x.kw));
    const r = epMk('rect', { x: cx - w / 2, y: y(0) - h, width: w, height: h, rx: 3, class: 'hp-mbar ' + (off ? 'off' : 'est') + (!off && !x.volledig ? ' deels' : ''), fill: off ? EP_KLEUR.goud : (x.volledig ? EP_KLEUR.blauw : 'url(#hp-ha-m)') });
    if (!off && !x.volledig) { r.setAttribute('stroke', EP_KLEUR.blauw); r.setAttribute('stroke-width', '1.5'); }
    // De lopende maand is nog niet afgesloten en telt niet mee in het capaciteitstarief: gestreepte omtrek.
    if (x.lopend) {
      r.setAttribute('stroke-dasharray', '3 2.5');
      if (!r.getAttribute('stroke')) { r.setAttribute('stroke', '#ffffff'); r.setAttribute('stroke-width', '1.5'); r.setAttribute('stroke-opacity', '0.8'); }   // een onvolledige geschatte maand behoudt zijn blauwe rand (nu gestreept)
    }
    r.appendChild(epMk('title', {}, EP_MND_LANG[+x.m.slice(5) - 1] + ' ' + x.m.slice(0, 4) + ': ' + epN(x.kw, 2) + ' kW (' + (off ? 'officieel' : 'geschat') + (x.lopend ? ', lopende maand' : '') + ')'));
    svg.appendChild(r);
    if ((lijst.length - 1 - i) % elkeV === 0) svg.appendChild(epMk('text', { x: cx, y: y(0) - h - 4, class: 'hp-mv', 'text-anchor': 'middle' }, epN(x.kw, 1)));
    if (toonM(i)) {
      svg.appendChild(epMk('text', { x: cx, y: H - (jaarRegel ? 22 : 6), class: 'hp-mx', 'text-anchor': 'middle' }, EP_MND[+x.m.slice(5) - 1]));
      if (metJaar(x, i)) svg.appendChild(epMk('text', { x: cx, y: H - 6, class: 'hp-my', 'text-anchor': 'middle' }, x.m.slice(0, 4)));
      else if (lopendLabel(i)) svg.appendChild(epMk('text', { x: W - 2, y: H - 6, class: 'hp-my', 'text-anchor': 'end' }, 'lopend'));
    }
  });
  return svg;
}
function hpPieken(k, p) {
  const c = el('section', 'card ep-card hp-pieken');
  const kop = epKaartKop('Kwartierpieken (afname)', EP_LABEL[p], 'plug');
  c.appendChild(kop);
  const pk = piekenState;
  if (!pk || !pk.geschat) { c.appendChild(el('div', 'ep-leeg', pk ? 'Geen kwartiergegevens beschikbaar.' : 'Gegevens laden…')); return c; }
  const off = pk.officieel || {};
  const ges = pk.geschat || {};
  const oP = off.perioden ? off.perioden[p] : null;
  const gP = ges.perioden ? ges.perioden[p] : null;
  const hoofd = oP && oP.kw !== null && oP.kw !== undefined ? { bron: 'officieel', kw: oP.kw, t: oP.t, nauw: oP.nauwkeurig }
    : gP && gP.kw !== null && gP.kw !== undefined ? { bron: 'geschat', kw: gP.kw, t: gP.t, nauw: 'kwartier' } : null;
  const top = el('div', 'hp-ptop');
  if (hoofd) {
    const l = el('div', 'hp-pl');
    l.appendChild(el('div', 'hp-pkw', epN(hoofd.kw, 2) + ' kW'));
    const rechts = el('div', 'hp-pr');
    rechts.appendChild(el('span', 'hp-badge ' + (hoofd.bron === 'officieel' ? 'off' : 'est'), hoofd.bron === 'officieel' ? 'Officieel (meter)' : 'Geschat'));
    const dl = hpPiekDelen(hoofd.t, hoofd.nauw);
    const pt = el('div', 'hp-ptijd');
    pt.appendChild(el('span', 'hp-pt-l', 'hoogste kwartierpiek'));
    pt.appendChild(el('span', 'hp-pt-d', dl.dag));
    pt.appendChild(el('span', 'hp-pt-t', dl.tijd));
    rechts.appendChild(pt);
    l.appendChild(rechts);
    top.appendChild(l);
  } else {
    top.appendChild(el('div', 'hp-pgeen', 'Geen kwartierpiek beschikbaar in deze periode'));
  }
  c.appendChild(top);
  const regels = el('div', 'hp-pregels');
  // Geschat: altijd tonen als er gegevens zijn (ook naast een officiële waarde)
  if (gP && gP.kw !== null && gP.kw !== undefined) {
    const deel = gP.dagenMet < gP.dagenVerwacht ? ' · op basis van ' + gP.dagenMet + ' van ' + gP.dagenVerwacht + ' dagen' : '';
    const dek = deel.replace(/^ · /, '');
    // Naast een officiële meterwaarde: zeg erbij of de schatting daarmee overeenkomt (anders lijken twee bronnen met dezelfde waarde overbodig of tegenstrijdig).
    let vergelijk = '';
    if (hoofd && hoofd.bron === 'officieel') {
      const dv = gP.kw - hoofd.kw;
      vergelijk = Math.abs(dv) < 0.005 ? 'gelijk aan de meter' : epN(Math.abs(dv), 2) + ' kW ' + (dv < 0 ? 'onder' : 'boven') + ' de meter';
    }
    if (!hoofd || hoofd.bron === 'officieel') regels.appendChild(hpRegel('Geschat uit afnametellers', epN(gP.kw, 2) + ' kW · ' + hpPiekTijd(gP.t, 'kwartier'), 'est stack', [vergelijk, dek].filter(Boolean).join(' · ')));
    else if (dek) regels.appendChild(hpRegel('Dekking', dek, ''));
  }
  // Officieel
  if (!off.gekoppeld) {
    regels.appendChild(hpRegel('Officiële kwartierpiek', EP_NC, 'nc', 'Sensor “Maximale vraag huidige maand” niet gevonden.'));
  } else if (!oP || oP.kw === null || oP.kw === undefined) {
    regels.appendChild(hpRegel('Officiële kwartierpiek', p === 'vandaag' || p === 'gisteren' || p === 'week' ? 'enkel per maand beschikbaar (zie evolutie)' : EP_GEEN, 'dim'));
  }
  c.appendChild(regels);
  // Evolutie van de maandpieken
  const ev = el('div', 'hp-ev');
  const evk = el('div', 'hp-ev-t');
  evk.appendChild(el('span', null, 'Evolutie maandpieken (kW)'));
  const lg = el('span', 'hp-ev-lg');
  lg.appendChild(el('i', 'off')); lg.appendChild(document.createTextNode('officieel'));
  lg.appendChild(el('i', 'est')); lg.appendChild(document.createTextNode('geschat'));
  evk.appendChild(lg);
  ev.appendChild(evk);
  const evh = el('div', 'hp-evhost');
  if ((pk.maanden || []).length) evh._teken = () => { evh.replaceChildren(hpMaandChart(pk, Math.round(evh.clientWidth) || 372, Math.round(evh.clientHeight) || 118)); };
  else evh.appendChild(el('div', 'ep-leeg klein', 'Nog geen maandpieken beschikbaar.'));
  ev.appendChild(evh);
  c.appendChild(ev);
  // Capaciteitstarief (raming)
  const cap = pk.capaciteit;
  const cp = el('div', 'hp-cap');
  if (cap && cap.basisKw !== null && cap.basisKw !== undefined) {
    const bronTxt = cap.bron === 'officieel' ? 'officiële pieken' : cap.bron === 'gemengd' ? 'officiële en geschatte pieken' : 'geschatte pieken';
    const maandTxt = cap.voorlopig ? 'lopende maand' : cap.maandenInBasis + ' afgesloten maand' + (cap.maandenInBasis === 1 ? '' : 'en');
    if (cap.raming !== null && cap.raming !== undefined) {
      cp.appendChild(el('div', 'hp-cap-v', 'Geraamd capaciteitstarief: ' + epEuro(cap.raming) + ' per jaar'));
      cp.appendChild(el('div', 'hp-cap-s', epN(cap.basisKw, 2) + ' kW gem. maandpiek × € ' + epN(cap.tarief, 2) + ' per kW/jaar'));
      cp.appendChild(el('div', 'hp-cap-s', maandTxt + ' · min. 2,5 kW per maand'));
      cp.appendChild(el('div', 'hp-cap-s', bronTxt + ' · raming, geen factuur'));
    } else {
      cp.appendChild(el('div', 'hp-cap-v', 'Gem. maandpiek: ' + epN(cap.basisKw, 2) + ' kW' + (cap.voorlopig ? ' (voorlopig)' : '')));
      cp.appendChild(el('div', 'hp-cap-s', maandTxt + ' · ' + bronTxt));
      cp.appendChild(el('div', 'hp-cap-s', 'Vul je capaciteitstarief (€/kW/jaar) in bij ' + EP_PAD + ' voor een raming.'));
    }
  } else cp.appendChild(el('div', 'hp-cap-s', 'Capaciteitstarief: nog geen maandpieken om een raming te maken.'));
  c.appendChild(cp);
  return c;
}
function hpRegel(lab, waarde, cls, hint) {
  const r = el('div', 'hp-pregel ' + (cls || ''));
  r.appendChild(el('span', 'hp-pk', lab));
  r.appendChild(el('span', 'hp-pv', waarde));
  if (hint) r.appendChild(el('div', 'hp-ph', hint));
  return r;
}

// ---------- Aanvullende statistieken (gekoppeld aan de gekozen periode) ----------
function hpExtra(k, p) {
  const c = el('section', 'card ep-card hp-extra');
  const ex = (k.extra && k.extra[p]) || {};
  const live = !!(k.actueel && k.actueel.live);
  // Laden en airco hebben geen betrouwbaar lopend deel: die blijven op afgesloten uren (en dat staat erbij).
  c.appendChild(epKaartKop('Aanvullende statistieken', EP_LABEL[p], 'zap'));
  const tm = live && ex.tot ? ' · t/m ' + epUur(ex.tot) : '';
  const v = (k.verbruik && k.verbruik[p]) || null;
  const d = (k.dekking && k.dekking[p]) || null;
  const lijst = el('div', 'hp-xl');
  const rij = (lab, waarde, sub, cls) => {
    const r = el('div', 'hp-xr ' + (cls || ''));
    r.appendChild(el('span', 'hp-xk', lab));
    r.appendChild(el('span', 'hp-xv', waarde));
    if (sub) r.appendChild(el('small', 'hp-xs', sub));
    lijst.appendChild(r);
  };
  const afSt = epStatus(k, ['dag', 'nacht']);
  if (v && afSt === 'ok') {
    const tot = v.dag + v.nacht;
    const r = el('div', 'hp-xr split');
    r.appendChild(el('span', 'hp-xk', 'Afname dag / nacht'));
    r.appendChild(el('span', 'hp-xv', epN(v.dag, 2) + ' / ' + epN(v.nacht, 2) + ' kWh'));
    if (tot > 0) r.appendChild(el('small', 'hp-xs', Math.round(v.dag / tot * 100) + ' % dag · ' + (100 - Math.round(v.dag / tot * 100)) + ' % nacht'));
    lijst.appendChild(r);
    if (tot > 0) {
      const bar = el('div', 'hp-split');
      const a = el('i', 'dag'); a.style.width = (v.dag / tot * 100) + '%';
      bar.appendChild(a); bar.appendChild(el('i', 'nacht'));
      lijst.appendChild(bar);
    }
    const pr = k.periodes && k.periodes[p];
    const dagen = d && d.uren ? (live && pr && d.uren === d.verwacht ? (pr.tot - pr.van) / 864e5 : d.uren / 24) : 0;
    const nettoD = k.rijen && k.rijen.netto ? k.rijen.netto[p] : null;
    // Met een lopend deel-uur: het werkelijk verstreken aantal uren (bv. 14,1), niet het aantal uurvakken.
    const urenEff = live && pr && d && d.uren === d.verwacht && pr.tot > pr.van ? (pr.tot - pr.van) / 3600e3 : (d ? d.uren : 0);
    if ((p === 'vandaag' || p === 'gisteren') && d && urenEff >= 1) {
      // Een gemiddelde "per dag" zegt weinig over een (deel van een) dag: daar telt het gemiddelde per uur.
      rij('Gemiddeld per uur', epN(v.afname / urenEff, 2) + ' kWh afname', (nettoD !== null && nettoD !== undefined ? epEuro(nettoD / urenEff) + ' netto · ' : '') + 'op ' + epN(urenEff, Number.isInteger(urenEff) ? 0 : 1) + ' uur met gegevens');
    } else if (dagen >= 0.5) {
      rij('Gemiddeld per dag', epN(v.afname / dagen, 2) + ' kWh afname', (nettoD !== null && nettoD !== undefined ? epEuro(nettoD / dagen) + ' netto · ' : '') + 'op ' + epN(Math.round(dagen * 10) / 10, 1) + ' dag' + (dagen === 1 ? '' : 'en') + ' met gegevens');
    }
  } else rij('Netafname', afSt === 'nc' ? EP_NC : EP_GEEN, '', 'dim');
  // Laden
  if (ex.laden) rij('Laden voertuig (geraamd)', epN(ex.laden.kwh, 2) + ' kWh', ex.laden.eur !== null && ex.laden.eur !== undefined ? epEuro(ex.laden.eur) + ' · deel dat uit het net komt' + tm : 'tarief niet ingesteld');
  else rij('Laden voertuig (geraamd)', k.gekoppeld && k.gekoppeld.laden ? EP_GEEN : EP_NC, '', 'dim');
  if (ex.afnameExLaden !== null && ex.afnameExLaden !== undefined) rij('Netafname zonder laden', epN(ex.afnameExLaden, 2) + ' kWh', 'afname min geraamd laden' + tm);
  // Airco's
  for (const i of [0, 1]) {
    const a = ex['airco' + i];
    const naam = 'Airco ' + EN.airco[i].naam.toLowerCase() + ' (geraamd)';
    if (a) rij(naam, epN(a.kwh, 2) + ' kWh', a.eur !== null && a.eur !== undefined ? epEuro(a.eur) + tm : 'tarief niet ingesteld');
    else rij(naam, k.gekoppeld && k.gekoppeld['airco' + i] ? EP_GEEN : EP_NC, '', 'dim');
  }
  c.appendChild(lijst);
  const nc = el('div', 'hp-nc');
  nc.appendChild(el('b', null, EP_NC + ': '));
  nc.appendChild(document.createTextNode('zonnepanelen, thuisbatterij en zelfverbruik.'));
  c.appendChild(nc);
  return c;
}

// ---------- Pagina ----------
function hpKop() {
  const kop = el('div', 'ep-head hp-head');
  const terug = el('button', 'hp-terug');
  terug.type = 'button';
  terug.appendChild(el('span', 'hp-terug-p', '‹'));
  terug.appendChild(el('span', null, 'Energie'));
  terug.setAttribute('aria-label', 'Terug naar Energie');
  terug.addEventListener('click', () => { epView = 'overzicht'; hpSel = null; renderEnergyPage(true); });
  kop.appendChild(terug);
  kop.appendChild(epTitelBlok('Historiek & kosten', hpPeriode));
  const rechts = el('div', 'ep-head-r');
  rechts.appendChild(epTabs(HP_PERIODEN, hpPeriode, (id) => { hpPeriode = id; hpSel = null; renderEnergyPage(true); }, 'ep-periodes'));
  kop.appendChild(rechts);
  return kop;
}
function hpLegende(cfg, hasPrev, deels, gaten) {
  const lg = el('div', 'hp-lg');
  const item = (kleur, tekst, cls) => { const s = el('span', 'hp-li' + (cls ? ' ' + cls : '')); const i = el('i'); i.style.background = kleur; s.appendChild(i); s.appendChild(document.createTextNode(tekst)); lg.appendChild(s); };
  item(cfg.kleur, cfg.naam);
  if (cfg.naam2) item(cfg.kleur2, cfg.naam2);
  if (hasPrev) { const s = el('span', 'hp-li'); const i = el('i', 'prev'); s.appendChild(i); s.appendChild(document.createTextNode('vorige periode')); lg.appendChild(s); }
  if (deels) { const s = el('span', 'hp-li'); s.appendChild(el('i', 'deels')); s.appendChild(document.createTextNode('niet alle uren beschikbaar')); lg.appendChild(s); }
  if (gaten) { const s = el('span', 'hp-li'); s.appendChild(el('i', 'gat')); s.appendChild(document.createTextNode('geen gegevens')); lg.appendChild(s); }
  return lg;
}
function renderHistoriekPage(box) {
  const k = epK();
  const p = hpPeriode;
  box.appendChild(hpKop());
  if (!k || !k.rijen) {
    const kaart = el('section', 'card ep-card hp-leegkaart');
    const msg = el('div', 'hp-leeg-b');
    msg.appendChild(el('div', 'hp-leeg-t', !k && typeof epLeegReden === 'function' ? epLeegReden() : 'Nog geen statistieken beschikbaar in Home Assistant'));
    if (k && !k.rijen) msg.appendChild(el('div', 'hp-leeg-s', 'De historiek verschijnt vanzelf zodra Home Assistant de eerste uurwaarden van de energiemeters heeft opgeslagen.'));
    kaart.appendChild(msg);
    box.appendChild(kaart);
    return;
  }
  // Grafiekkaart
  const gk = el('section', 'card ep-card hp-chartcard');
  const tb = el('div', 'hp-toolbar');
  const meters = el('div', 'ep-tabs hp-meters');
  for (const [id, lab, kleur, ico] of HP_METERS) {
    const b = el('button', 'ep-tab hp-mtab ' + id + (id === hpMeter ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', id === hpMeter ? 'true' : 'false');
    b.appendChild(icon(ico));
    b.appendChild(el('span', null, lab));
    b.addEventListener('click', () => { hpMeter = id; hpSel = null; renderEnergyPage(true); });
    meters.appendChild(b);
  }
  tb.appendChild(meters);
  tb.appendChild(epTabs([['verbruik', 'Verbruik'], ['kosten', 'Kosten']], hpModus, (id) => { hpModus = id; hpSel = null; renderEnergyPage(true); }, 'hp-modus'));
  const readout = el('div', 'hp-readout');
  tb.appendChild(readout);
  gk.appendChild(tb);
  const host = el('div', 'hp-host');
  gk.appendChild(host);
  const lgHost = el('div', 'hp-lgrow');
  gk.appendChild(lgHost);
  box.appendChild(gk);
  // Onderste rij
  const bot = el('div', 'hp-bottom');
  bot.appendChild(hpVergelijking(k, p));
  bot.appendChild(hpPieken(k, p));
  bot.appendChild(hpExtra(k, p));
  box.appendChild(bot);
  bot.querySelectorAll('.hp-evhost').forEach((h) => { if (h._teken) h._teken(); });
  // Grafiek tekenen nadat alles in de DOM staat (breedte/hoogte meten)
  const res = hpGrafiek(host, k, p, readout);
  const ser = k.reeksen && k.reeksen[p];
  const hpSl = hpDekSleutels(k, hpMeter);
  const deels = !!(ser && ser.punten && ser.punten.some((x) => hpPuntUren(x, hpSl) < x.n && (hpCfg(hpMeter, hpModus).up(x) !== null)));
  if (res) lgHost.appendChild(hpLegende(hpCfg(hpMeter, hpModus), !!res.hasPrev, deels, res.gaten));
  const d = k.dekking && k.dekking[p];
  if (res) {
    const t = ser && ser.van && k.vanaf && ser.van > (k.periodes[p] ? k.periodes[p].van : 0) ? 'Gegevens beschikbaar vanaf ' + ekDatum(k.vanaf) + '. ' : '';
    const fr = hpFractie(k, p, hpMeter);
    const dk = fr !== null && fr < 0.95 ? 'Deze periode is slechts voor ' + Math.round(fr * 100) + ' % beschikbaar. ' : '';
    if (t || dk) lgHost.appendChild(el('span', 'hp-note', t + dk));
  }
}
