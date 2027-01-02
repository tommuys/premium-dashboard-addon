// De Sterrenpot (0.2.173, 0.2.174): één gezamenlijke sterrenpot voor Lily & Suzan. Geen innerHTML; alle gegevens op de server.
// Beoordelen, inwisselen en beheer vragen de ouderlijke pincode; die wordt enkel op de server gecontroleerd.
// 0.2.174: vallende sterren bij een beoordeling (op elk scherm dat de pagina open heeft), vulling die vloeiend het saldo volgt,
// confetti één keer per nieuw bereikte beloning, instelbaar beoordelingsmoment, altijd zichtbare knop "Onze week beoordelen".
'use strict';

let sterState = null;            // laatste staat van de server (type 'sterren')
let sterKlokVerschil = 0;        // servertijd − schermtijd
let sterTimer = null;
let sterBeo = null;              // open beoordeling: { week, soort, maandag, zondag, scores: {}, sleutel }
let sterDlg = null;              // open pincodevenster: { titel, tekst, knop, doe(pin) → Promise, buf, fout, bezig }
let sterGezien = null;           // Set met historiek-id's die dit scherm al kent (basis: eerste staat na het laden → nooit herhalen)
let sterAnim = null;             // lopende pot-animatie: { van, naar, start, duur, vallers: [{x, land, d}], finale: [...] }
let sterAnimRaf = 0;
let sterFeestTeller = 0;         // aantal keer confetti (voor tests)
let sterValTeller = 0;           // aantal animaties met vallende sterren (voor tests)
let sterBalkVorig = {};          // beloning-id → laatst getoonde balkbreedte (%), voor een vloeiende overgang
let sterMomentTimer = null;      // haalt de staat opnieuw op zodra het beoordelingsmoment begint of eindigt
let sterCfgMoment = null;        // bewerking beoordelingsmoment: { dag, uur }
let sterWacht = {};              // sleutel → resolve
let sterAudio = null;
let sterSessieTot = 0;           // Configuratiecentrum ontgrendeld tot (schermtijd)
let sterCfg = null;              // bewerking in het Configuratiecentrum: { categorieen, beloningen }
let sterCfgMelding = null;       // { ok, tekst }
const STER_MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const STER_DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const STER_ISODAG = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];   // moment.dag: 0 = maandag
const STER_ISODAG_KORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

function sterNu() { return Date.now() + sterKlokVerschil; }
function sterSleutel() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
function sterMinder() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
// Verzoek naar de server met antwoord (sterren_res met dezelfde sleutel).
function sterVraag(msg) {
  if (!msg.sleutel) msg.sleutel = sterSleutel();
  return new Promise((resolve) => {
    const t = setTimeout(() => { delete sterWacht[msg.sleutel]; resolve({ ok: false, fout: 'Geen antwoord van de server. Controleer de verbinding en probeer opnieuw.' }); }, 15000);
    sterWacht[msg.sleutel] = (r) => { clearTimeout(t); resolve(r); };
    send(msg);
  });
}
function onSterren(m) {
  const vorige = sterState;
  const toonVoor = vorige ? sterToon() : 0;    // getoonde waarde vóór deze update (startpunt van een animatie)
  sterState = m;
  if (Number.isFinite(m.t)) sterKlokVerschil = m.t - Date.now();
  sterGebeurtenissen(vorige, m, toonVoor);
  sterPlanMoment(m);
  if (typeof currentPage !== 'undefined' && currentPage === 'sterren' && !sterDlg) renderSterren();
  if (typeof currentPage !== 'undefined' && currentPage === 'settings' && typeof settingsCat !== 'undefined' && settingsCat === 'sterren' && !sterCfgBezigMetTypen()) renderSettings();
}
function onSterrenRes(m) {
  const f = m.sleutel && sterWacht[m.sleutel];
  if (f) { delete sterWacht[m.sleutel]; f(m); }
}
function sterrenOpen() {
  send({ type: 'sterren_get' });
  renderSterren();
  if (!sterTimer) sterTimer = setInterval(() => {
    if (currentPage !== 'sterren') { clearInterval(sterTimer); sterTimer = null; return; }
    send({ type: 'sterren_get' });
  }, 60e3);
}

// ---------- Tijd en tekst ----------
function sterDatum(iso, metJaar) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return d + ' ' + STER_MAAND[m - 1] + (metJaar ? ' ' + y : '');
}
function sterWeekNr(id) { return Number(String(id).split('-W')[1]); }
function sterAftel(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(min / 1440), u = Math.floor((min % 1440) / 60), mi = min % 60;
  const dag = (n) => n + (n === 1 ? ' dag' : ' dagen');
  if (d >= 1) return 'nog ' + dag(d) + (u ? ' en ' + u + ' uur' : '');
  if (u >= 1) return 'nog ' + u + ' uur' + (mi ? ' en ' + mi + (mi === 1 ? ' minuut' : ' minuten') : '');
  return 'nog ' + mi + (mi === 1 ? ' minuut' : ' minuten');
}
function sterTijdstip(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString('nl-BE', { timeZone: 'Europe/Brussels', day: 'numeric', month: 'short' }).replace('.', '');
}
function sterMaxBeloning() { const b = (sterState && sterState.beloningen) || []; return Math.max(1, ...b.map((x) => x.punten)); }
// ---------- Pure rekenhulpen (ook getest in tests/sterren.test.js) ----------
// Vulling van de pot (0–1): saldo t.o.v. de hoogste beloning.
function sterVulling(saldo, beloningen) {
  const max = Math.max(1, ...(beloningen || []).map((x) => x.punten));
  return saldo > 0 ? Math.min(1, saldo / max) : 0;
}
// Breedte van een voortgangsbalk (%). 0 punten = precies 0 (volledig leeg, geen stip).
function sterBalkPct(saldo, punten) { return saldo > 0 && punten > 0 ? Math.min(100, Math.round(saldo / punten * 1000) / 10) : 0; }
// Beloningen waarvan de drempel overschreden werd (van < punten ≤ naar), laagste eerst.
function sterNieuwBereikt(van, naar, beloningen) { return (beloningen || []).filter((b) => van < b.punten && naar >= b.punten).sort((a, b) => a.punten - b.punten); }
// "zondag 18:00"
function sterMomentTekst(m) { const x = m || { dag: 6, uur: 18 }; return STER_ISODAG[x.dag] + ' ' + String(x.uur).padStart(2, '0') + ':00'; }
// Plan voor n vallende sterren: gespreid over ~1,6 s, elk ~0,9 s vallen → samen ~2,5 s. Deterministisch.
function sterVallerPlan(n) {
  const uit = [];
  let seed = 11 + n;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const spreid = n > 1 ? Math.min(1.7, 0.6 + n * 0.045) : 0;
  for (let i = 0; i < n; i++) uit.push({ x: 104 + rnd() * 132, d: 0.15 + (n > 1 ? i / (n - 1) : 0) * spreid, val: 0.85 + rnd() * 0.15, r: 10 + rnd() * 5, rot: Math.round(rnd() * 360) });
  return uit;
}
// Nieuwe gebeurtenissen t.o.v. de vorige staat (historiek-id's die dit scherm nog niet zag).
function sterNieuweItems(gezien, m) { return (m.historiek || []).filter((h) => h && h.id && !gezien.has(h.id)).reverse(); }

// ---------- Gebeurtenissen: vallende sterren, vulling, confetti ----------
// Enkel live (pagina open, gebeurtenis van de laatste 2 minuten); na herladen of bij terugkeer naar de pagina wordt niets herhaald.
function sterGebeurtenissen(vorige, m, toonVoor) {
  if (!sterGezien) { sterGezien = new Set((m.historiek || []).map((h) => h.id)); return; }
  const nieuw = sterNieuweItems(sterGezien, m);
  nieuw.forEach((h) => sterGezien.add(h.id));
  if (!nieuw.length || !vorige) return;
  const live = typeof currentPage !== 'undefined' && currentPage === 'sterren' && !document.hidden;
  const recent = nieuw.filter((h) => !Number.isFinite(m.t) || m.t - h.t < 120e3);
  if (!live || !recent.length) { sterAnim = null; return; }
  const van = toonVoor;
  const naar = m.saldo;
  const omhoog = recent.some((h) => h.type === 'beoordeling' || (h.type === 'correctie' && h.delta > 0));
  const finale = sterAnim ? sterAnim.finale.filter((f) => !f.klaar) : [];
  const bereikt = omhoog ? sterNieuwBereikt(vorige.saldo, naar, m.beloningen) : [];
  const beo = recent.filter((h) => h.type === 'beoordeling');
  const punten = beo.reduce((a, h) => a + h.punten, 0);
  if (bereikt.length) finale.push({ soort: 'feest', beloningen: bereikt });
  else if (beo.length) finale.push({ soort: 'banner', groot: '+' + punten + ' ⭐', tekst: 'Goed gedaan, Lily & Suzan!' });
  const inw = recent.filter((h) => h.type === 'inwisseling').pop();
  if (inw) finale.push({ soort: 'banner', groot: inw.emoji, tekst: 'Veel plezier met: ' + inw.naam + '!' });
  const n = Math.min(40, punten);
  if (sterMinder() || van === naar) { sterAnim = null; sterFinale(finale); return; }
  const max = sterMaxBeloning();
  const plan = sterVallerPlan(n).map((v, i) => {
    const waarde = van + (naar - van) * ((i + 1) / n);
    return Object.assign(v, { land: 398 - Math.min(1, Math.max(0, waarde) / max) * 306 + 8 });
  });
  const vallen = n ? Math.max(...plan.map((v) => v.d + v.val)) : 0;
  sterAnim = { van, naar, start: performance.now() + (sterDlg || sterBeo ? 350 : 60), vallen, duur: n ? vallen + 0.35 : 1.3, vallers: plan, finale };
  if (n) sterValTeller++;
  cancelAnimationFrame(sterAnimRaf);
  sterAnimRaf = requestAnimationFrame(sterAnimStap);
}
// Getoonde waarde (vloeiend tijdens een animatie, anders het echte saldo).
function sterToon() {
  const s = sterState;
  if (!s) return 0;
  const a = sterAnim;
  if (!a) return s.saldo;
  const t = (performance.now() - a.start) / 1000;
  if (t <= 0) return a.van;
  if (a.vallers.length) {
    // de vulling stijgt telkens een ster landt (eerste landing → laatste landing), daarna exact het nieuwe saldo
    const eerste = a.vallers[0].d + a.vallers[0].val * 0.8, laatste = a.vallen;
    const f = laatste > eerste ? Math.min(1, Math.max(0, (t - eerste) / (laatste - eerste))) : t >= eerste ? 1 : 0;
    return a.van + (a.naar - a.van) * f;
  }
  const f = Math.min(1, t / a.duur);
  const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
  return a.van + (a.naar - a.van) * e;
}
function sterAnimStap() {
  const a = sterAnim;
  if (!a) return;
  const t = (performance.now() - a.start) / 1000;
  const svg = document.querySelector('.sp-potsvg');
  const w = sterToon();
  if (svg) sterPotNiveau(svg, w);
  const n = document.querySelector('.sp-getal-n');
  if (n) n.textContent = String(Math.round(w));
  if (t >= a.duur) {
    sterAnim = null;
    if (typeof currentPage !== 'undefined' && currentPage === 'sterren') { if (!sterDlg) renderSterren(); sterFinale(a.finale); }
    return;
  }
  sterAnimRaf = requestAnimationFrame(sterAnimStap);
}
// Na de vallende sterren: eerst confetti bij een nieuwe beloning, anders een korte banner.
function sterFinale(lijst) {
  if (typeof currentPage !== 'undefined' && currentPage !== 'sterren') return;
  for (const f of lijst) {
    if (f.klaar) continue;
    f.klaar = true;
    if (f.soort === 'feest') sterFeest(f.beloningen);
    else if (!document.querySelector('.sp-banner.feest')) sterBanner(f.groot, f.tekst, false);
  }
}
// Haal de staat opnieuw op zodra het beoordelingsmoment begint of het venster sluit (knop en aftelling zonder wachten).
function sterPlanMoment(m) {
  clearTimeout(sterMomentTimer); sterMomentTimer = null;
  const doel = m.beoordeelbaar ? m.beoordeelbaar.tot : m.volgende;
  const over = doel - m.t;
  if (Number.isFinite(over) && over > 0 && over < 6 * 3600e3) sterMomentTimer = setTimeout(() => { sterMomentTimer = null; send({ type: 'sterren_get' }); }, over + 800);
}

// ---------- Sterren-SVG ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, cls) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (cls) n.setAttribute('class', cls);
  return n;
}
function sterPad(cx, cy, r) {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.46 : r;
    p.push((cx + Math.cos(a) * rr).toFixed(1) + ',' + (cy + Math.sin(a) * rr).toFixed(1));
  }
  return 'M' + p.join('L') + 'Z';
}
function sterIcoon(aan, cls) {
  const s = svgEl('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, 'sp-sterico' + (aan ? ' aan' : '') + (cls ? ' ' + cls : ''));
  s.appendChild(svgEl('path', { d: sterPad(24, 25, 21), 'stroke-linejoin': 'round' }));
  return s;
}
// Vaste, "willekeurige" posities van de sterren in de pot (zelfde bij elke weergave).
let sterPosCache = null;
function sterPosities() {
  if (sterPosCache) return sterPosCache;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const uit = [];
  let rij = 0;
  for (let y = 386; y > 92; y -= 21) {
    const off = rij % 2 ? 13 : 0;
    for (let x = 52 + off; x < 280; x += 26) uit.push({ x: x + (rnd() - 0.5) * 8, y: y + (rnd() - 0.5) * 6, r: 11 + rnd() * 4, rot: Math.round(rnd() * 60 - 30), tint: rnd() });
    rij++;
  }
  sterPosCache = uit;
  return uit;
}
// Pot (glas) die vult met gouden sterren naargelang het saldo t.o.v. de hoogste beloning.
// `waarde` = getoonde waarde (kan tijdens een animatie tussen twee saldo's liggen); alle sterplaatsen staan klaar en
// sterPotNiveau() toont enkel die onder het niveau, zodat de vulling vloeiend kan stijgen en zakken.
const POT_BOVEN = 92, POT_ONDER = 398, POT_H = POT_ONDER - POT_BOVEN;
function sterPot(waarde, beloningen) {
  const max = sterMaxBeloning();
  const svg = svgEl('svg', { viewBox: '0 0 420 430', role: 'img', 'aria-label': sterState.saldo + ' sterren in de pot' }, 'sp-potsvg');
  const defs = svgEl('defs', {});
  const gGlas = svgEl('linearGradient', { id: 'spGlas', x1: '0', y1: '0', x2: '1', y2: '0' });
  gGlas.appendChild(svgEl('stop', { offset: '0', 'stop-color': 'currentColor', 'stop-opacity': '.16' }, 'sp-glas-a'));
  gGlas.appendChild(svgEl('stop', { offset: '.5', 'stop-color': 'currentColor', 'stop-opacity': '.05' }, 'sp-glas-b'));
  gGlas.appendChild(svgEl('stop', { offset: '1', 'stop-color': 'currentColor', 'stop-opacity': '.14' }, 'sp-glas-a'));
  defs.appendChild(gGlas);
  const gGoud = svgEl('linearGradient', { id: 'spGoud', x1: '0', y1: '0', x2: '0', y2: '1' });
  gGoud.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#ffe58a' }));
  gGoud.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#f2a93b' }));
  defs.appendChild(gGoud);
  const gGloed = svgEl('linearGradient', { id: 'spGloed', x1: '0', y1: '0', x2: '0', y2: '1' });
  gGloed.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#ffd766', 'stop-opacity': '.10' }));
  gGloed.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#ffb43c', 'stop-opacity': '.42' }));
  defs.appendChild(gGloed);
  const gDeksel = svgEl('linearGradient', { id: 'spDeksel', x1: '0', y1: '0', x2: '0', y2: '1' });
  gDeksel.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#f6d27a' }));
  gDeksel.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#c98f2e' }));
  defs.appendChild(gDeksel);
  const lichaam = 'M92 78 H248 Q262 78 262 92 V100 Q300 118 300 170 V362 Q300 408 254 408 H86 Q40 408 40 362 V170 Q40 118 78 100 V92 Q78 78 92 78 Z';
  const clip = svgEl('clipPath', { id: 'spClip' });
  clip.appendChild(svgEl('path', { d: lichaam }));
  defs.appendChild(clip);
  svg.appendChild(defs);
  // schaduw onder de pot
  svg.appendChild(svgEl('ellipse', { cx: '170', cy: '416', rx: '140', ry: '10' }, 'sp-potschaduw'));
  svg.appendChild(svgEl('path', { d: lichaam, fill: 'url(#spGlas)' }, 'sp-glas'));
  const inhoud = svgEl('g', { 'clip-path': 'url(#spClip)' });
  inhoud.appendChild(svgEl('rect', { x: '30', y: String(POT_ONDER + 12), width: '290', height: '0', fill: 'url(#spGloed)' }, 'sp-potgloed'));
  sterPosities().forEach((p, i) => {
    const g = svgEl('g', { transform: 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ') rotate(' + p.rot + ')' });
    const st = svgEl('path', { d: sterPad(0, 0, p.r), fill: 'url(#spGoud)', 'data-y': (p.y - 4).toFixed(1) }, 'sp-potster' + (p.tint > 0.86 ? ' sp-twinkel' : ''));
    if (p.tint > 0.86) st.style.animationDelay = ((i % 7) * 0.6).toFixed(1) + 's';
    g.appendChild(st);
    inhoud.appendChild(g);
  });
  svg.appendChild(inhoud);
  // glans en rand
  svg.appendChild(svgEl('path', { d: 'M62 176 Q62 132 92 116', fill: 'none', 'stroke-width': '9', 'stroke-linecap': 'round' }, 'sp-glans'));
  svg.appendChild(svgEl('path', { d: 'M60 206 V330', fill: 'none', 'stroke-width': '9', 'stroke-linecap': 'round' }, 'sp-glans zacht'));
  svg.appendChild(svgEl('path', { d: lichaam, fill: 'none', 'stroke-width': '3' }, 'sp-rand'));
  // deksel met strik-ster (gaat open terwijl de sterren vallen)
  const a = sterAnim;
  const verstreken = a ? (performance.now() - a.start) / 1000 : 0;
  const deksel = svgEl('g', {}, 'sp-dekselgroep' + (a && a.vallers.length ? ' open' : ''));
  if (a && a.vallers.length) { deksel.style.animationDuration = a.duur.toFixed(2) + 's'; deksel.style.animationDelay = (-verstreken).toFixed(2) + 's'; }
  deksel.appendChild(svgEl('rect', { x: '70', y: '46', width: '200', height: '38', rx: '12', fill: 'url(#spDeksel)' }, 'sp-deksel'));
  deksel.appendChild(svgEl('rect', { x: '70', y: '58', width: '200', height: '5', fill: '#fff', opacity: '.25' }));
  deksel.appendChild(svgEl('path', { d: sterPad(170, 30, 24), fill: 'url(#spGoud)', 'stroke-linejoin': 'round' }, 'sp-dekselster'));
  svg.appendChild(deksel);
  // vallende sterren (vóór het open deksel, in het midden van de opening)
  if (a && a.vallers.length) {
    const laag = svgEl('g', { 'aria-hidden': 'true' }, 'sp-vallers');
    for (const v of a.vallers) {
      const g = svgEl('g', { transform: 'translate(' + v.x.toFixed(1) + ' 0)' });
      const st = svgEl('path', { d: sterPad(0, 0, v.r), fill: 'url(#spGoud)' }, 'sp-valster');
      st.style.setProperty('--land', v.land.toFixed(1) + 'px');
      st.style.setProperty('--draai', v.rot + 'deg');
      st.style.animationDuration = v.val.toFixed(2) + 's';
      st.style.animationDelay = (v.d - verstreken).toFixed(2) + 's';
      g.appendChild(st);
      laag.appendChild(g);
    }
    svg.appendChild(laag);
  }
  // markeringen van de beloningen
  const merk = svgEl('g', {}, 'sp-merken');
  for (const b of beloningen) {
    const y = POT_ONDER - Math.min(1, b.punten / max) * POT_H;
    const g = svgEl('g', { 'data-p': String(b.punten) }, 'sp-merk');
    g.appendChild(svgEl('line', { x1: '270', y1: y.toFixed(1), x2: '312', y2: y.toFixed(1), 'stroke-width': '3', 'stroke-dasharray': '2 6', 'stroke-linecap': 'round' }));
    g.appendChild(svgEl('circle', { cx: '340', cy: y.toFixed(1), r: '22' }, 'sp-merkbol'));
    const t = svgEl('text', { x: '340', y: (y + 9).toFixed(1), 'text-anchor': 'middle', 'font-size': '24' });
    t.textContent = b.emoji;
    g.appendChild(t);
    const p = svgEl('text', { x: '372', y: (y + 7).toFixed(1), 'font-size': '19', 'font-weight': '700' }, 'sp-merkp');
    p.textContent = String(b.punten);
    g.appendChild(p);
    merk.appendChild(g);
  }
  svg.appendChild(merk);
  sterPotNiveau(svg, waarde);
  return svg;
}
// Niveau van de pot zetten (zonder opnieuw te tekenen): gloed, zichtbare sterren en bereikte markeringen.
function sterPotNiveau(svg, waarde) {
  const vul = sterVulling(waarde, sterState ? sterState.beloningen : []);
  const top = POT_ONDER - vul * POT_H;
  const gl = svg.querySelector('.sp-potgloed');
  if (gl) { gl.setAttribute('y', (vul > 0 ? top : POT_ONDER + 12).toFixed(1)); gl.setAttribute('height', (vul > 0 ? POT_ONDER - top + 12 : 0).toFixed(1)); }
  for (const st of svg.querySelectorAll('.sp-potster')) st.classList.toggle('weg', vul <= 0 || Number(st.getAttribute('data-y')) < top);
  for (const g of svg.querySelectorAll('.sp-merk')) g.classList.toggle('bereikt', waarde >= Number(g.getAttribute('data-p')));
  svg.setAttribute('data-vul', vul.toFixed(3));
  svg.setAttribute('data-waarde', String(Math.round(waarde)));
}

// ---------- Pagina ----------
function renderSterren() {
  const box = document.getElementById('sterrenpage');
  if (!box) return;
  box.replaceChildren();
  const s = sterState;
  // Kop: namen, slogan en actie
  const kop = el('div', 'sp-kop');
  const titel = el('div', 'sp-titel');
  const eyebrow = el('div', 'sp-eyebrow', 'De Sterrenpot ⭐');
  titel.appendChild(eyebrow);
  const namen = el('h2', 'sp-namen');
  namen.appendChild(el('span', 'sp-naam', 'Lily'));
  namen.appendChild(el('span', 'sp-en', '&'));
  namen.appendChild(el('span', 'sp-naam', 'Suzan'));
  titel.appendChild(namen);
  titel.appendChild(el('div', 'sp-slogan', 'Samen verdienen, samen sparen, samen genieten!'));
  kop.appendChild(titel);
  kop.appendChild(sterActieKaart());
  box.appendChild(kop);
  if (!s) { const w = el('div', 'card sp-laden', 'Sterrenpot laden…'); box.appendChild(w); return; }
  const grid = el('div', 'sp-grid');
  // Pot
  const pot = el('section', 'card sp-pot');
  const potWrap = el('div', 'sp-potwrap');
  potWrap.appendChild(sterPot(sterToon(), s.beloningen));
  pot.appendChild(potWrap);
  const saldo = el('div', 'sp-saldo');
  const getal = el('div', 'sp-getal');
  getal.appendChild(sterIcoon(true, 'sp-getalster'));
  getal.appendChild(el('span', 'sp-getal-n', String(Math.round(sterToon()))));
  saldo.appendChild(getal);
  saldo.appendChild(el('div', 'sp-saldo-l', s.saldo === 1 ? 'ster in onze pot' : 'sterren in onze pot'));
  const volgende = s.beloningen.filter((b) => b.punten > s.saldo).sort((a, b) => a.punten - b.punten)[0];
  const klaar = s.beloningen.filter((b) => b.punten <= s.saldo).length;
  const hint = el('div', 'sp-hint');
  if (volgende) { hint.appendChild(el('span', 'sp-hint-e', volgende.emoji)); hint.appendChild(el('span', null, 'Nog ' + (volgende.punten - s.saldo) + ' tot ' + volgende.naam.charAt(0).toLowerCase() + volgende.naam.slice(1))); }
  else hint.appendChild(el('span', null, 'Alle beloningen zijn bereikt! 🎉'));
  saldo.appendChild(hint);
  if (klaar && volgende) saldo.appendChild(el('div', 'sp-klaar', klaar === 1 ? '1 beloning klaar om in te wisselen' : klaar + ' beloningen klaar om in te wisselen'));
  pot.appendChild(saldo);
  grid.appendChild(pot);
  // Beloningen
  const bel = el('section', 'sp-bel' + (s.beloningen.length > 4 ? ' veel' : '') + (s.beloningen.length > 6 ? ' heelveel' : ''));
  const belKop = el('div', 'sp-blokkop');
  belKop.appendChild(el('h3', null, 'Samen sparen voor…'));
  bel.appendChild(belKop);
  const tegels = el('div', 'sp-tegels');
  s.beloningen.forEach((b, i) => tegels.appendChild(sterBeloningTegel(b, s.saldo, i)));
  bel.appendChild(tegels);
  grid.appendChild(bel);
  // Historiek
  grid.appendChild(sterHistoriek(s));
  box.appendChild(grid);
  if (sterBeo) box.appendChild(sterBeoPaneel());
  if (sterDlg) box.appendChild(sterPinPaneel());
  if (sterAnim) { cancelAnimationFrame(sterAnimRaf); sterAnimRaf = requestAnimationFrame(sterAnimStap); }
}
function sterActieKaart() {
  const s = sterState;
  const k = el('div', 'card sp-actie');
  if (!s) return k;
  const nu = sterNu();
  const links = el('div', 'sp-actie-t');
  const ico = el('div', 'sp-actie-ico');
  const rechts = el('div', 'sp-actie-k');
  if (!s.pinIngesteld) {
    k.classList.add('sp-geenpin');
    ico.textContent = '🔒';
    links.appendChild(el('div', 'sp-actie-l', 'Nog geen ouderlijke pincode ingesteld'));
    links.appendChild(el('div', 'sp-actie-s', 'Beoordelen en inwisselen vragen een pincode van een ouder. Stel die eenmalig in via Instellingen → Configuratiecentrum → Sterrenpot.'));
    const b = el('button', 'sp-knop goud', 'Pincode instellen'); b.type = 'button';
    b.addEventListener('click', () => { settingsCat = 'sterren'; showPage('settings'); });
    rechts.appendChild(b);
  } else if (s.beoordeelbaar) {
    // De knop zelf staat altijd onderaan het sterrenboek; hier: wat er nu kan en hoelang nog.
    k.classList.add('sp-nu');
    const bw = s.beoordeelbaar;
    ico.textContent = bw.soort === 'huidig' ? '🌟' : '⏰';
    links.appendChild(el('div', 'sp-actie-l', bw.soort === 'huidig' ? 'Het is sterrendag!' : 'Vorige week is nog niet beoordeeld'));
    links.appendChild(el('div', 'sp-actie-s', 'Week ' + sterWeekNr(bw.id) + ' · ' + sterDatum(bw.maandag) + ' – ' + sterDatum(bw.zondag) + (bw.soort === 'inhaal' ? ' · kan nog tot en met dinsdag' : ' · samen de sterren kiezen')));
    const af = el('div', 'sp-aftel');
    af.appendChild(el('div', 'sp-aftel-n', sterAftel(bw.tot - nu)));
    af.appendChild(el('div', 'sp-aftel-l', bw.soort === 'huidig' ? 'om te beoordelen' : 'om in te halen'));
    rechts.appendChild(af);
  } else {
    ico.textContent = s.week.beoordeeld ? '✅' : '📅';
    const vo = new Date(s.volgende);
    const dagVan = (d) => d.toLocaleDateString('nl-BE', { timeZone: 'Europe/Brussels' });
    const voUur = vo.toLocaleTimeString('nl-BE', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit' });
    const voTxt = dagVan(vo) === dagVan(new Date(nu)) ? 'vandaag om ' + voUur : 'op ' + vo.toLocaleDateString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', day: 'numeric', month: 'long' }) + ' om ' + voUur;
    const elke = 'Elke ' + sterMomentTekst(s.moment).replace(' ', ' vanaf ') + ' kiezen we samen de sterren van de week.';
    links.appendChild(el('div', 'sp-actie-l', s.week.beoordeeld ? 'Deze week is beoordeeld, goed gedaan!' : 'Volgende beoordeling ' + voTxt));
    links.appendChild(el('div', 'sp-actie-s', s.week.beoordeeld ? 'Volgende beoordeling ' + voTxt + '.' : elke));
    const af = el('div', 'sp-aftel');
    af.appendChild(el('div', 'sp-aftel-n', sterAftel(s.volgende - nu)));
    af.appendChild(el('div', 'sp-aftel-l', 'tot de sterrendag'));
    rechts.appendChild(af);
  }
  k.appendChild(ico); k.appendChild(links); k.appendChild(rechts);
  return k;
}
function sterBeloningTegel(b, saldo, i) {
  const t = el('div', 'card sp-tegel k' + (i % 4) + (saldo >= b.punten ? ' klaar' : ''));
  t.setAttribute('data-beloning', b.id);
  const top = el('div', 'sp-tegel-top');
  top.appendChild(el('div', 'sp-tegel-e', b.emoji));
  const pt = el('div', 'sp-tegel-p');
  pt.appendChild(sterIcoon(true, 'sp-mini'));
  pt.appendChild(el('span', null, String(b.punten)));
  if (saldo >= b.punten) {
    const rk = el('div', 'sp-tegel-rk');
    rk.appendChild(pt);
    rk.appendChild(el('span', 'sp-tegel-ok', '✨ Gehaald!'));
    top.appendChild(rk);
  } else top.appendChild(pt);
  t.appendChild(top);
  t.appendChild(el('div', 'sp-tegel-n', b.naam));
  const balk = el('div', 'sp-balk');
  const vul = el('div', 'sp-balk-v');
  const pct = sterBalkPct(saldo, b.punten);
  const vorig = sterBalkVorig[b.id];
  if (pct === 0) vul.classList.add('nul');
  if (vorig !== undefined && vorig !== pct && !sterMinder()) {
    // vloeiend van de vorige naar de nieuwe breedte (ook bij inwisselen: de balk zakt)
    vul.style.width = vorig + '%';
    requestAnimationFrame(() => requestAnimationFrame(() => { vul.style.width = pct + '%'; }));
  } else vul.style.width = pct + '%';
  sterBalkVorig[b.id] = pct;
  balk.appendChild(vul);
  t.appendChild(balk);
  const voet = el('div', 'sp-tegel-voet');
  if (saldo >= b.punten) {
    const k = el('button', 'sp-knop goud sp-inwissel', 'Inwisselen'); k.type = 'button';
    k.prepend(sterIcoon(true, 'sp-knopster'));
    k.setAttribute('aria-label', b.naam + ' inwisselen');
    k.addEventListener('click', () => sterStartInwissel(b));
    voet.appendChild(k);
  } else {
    const nog = b.punten - saldo;
    voet.appendChild(el('span', 'sp-tegel-nog', 'nog ' + nog + (nog === 1 ? ' ster' : ' sterren')));
    voet.appendChild(el('span', 'sp-tegel-pct', Math.floor(sterBalkPct(saldo, b.punten)) + '%'));
  }
  t.appendChild(voet);
  return t;
}
function sterHistoriek(s) {
  const c = el('section', 'card sp-hist');
  const kop = el('div', 'sp-blokkop');
  kop.appendChild(el('h3', null, 'Ons sterrenboek'));
  c.appendChild(kop);
  const lijst = el('div', 'sp-hlijst');
  if (!s.historiek.length) {
    const leeg = el('div', 'sp-hleeg');
    leeg.appendChild(el('div', 'sp-hleeg-e', '📖'));
    leeg.appendChild(el('div', null, 'Nog leeg. Na de eerste zondag komen hier de sterren van elke week.'));
    lijst.appendChild(leeg);
  }
  for (const h of s.historiek) {
    const r = el('div', 'sp-h sp-h-' + h.type);
    if (h.type === 'beoordeling') {
      const a = el('div', 'sp-h-top');
      a.appendChild(el('span', 'sp-h-t', 'Week ' + sterWeekNr(h.week)));
      a.appendChild(el('span', 'sp-h-d', sterDatum(h.maandag) + ' – ' + sterDatum(h.zondag) + (h.soort === 'inhaal' ? ' · ingehaald' : '')));
      a.appendChild(el('span', 'sp-h-p plus', '+' + h.punten));
      r.appendChild(a);
      const cats = el('div', 'sp-h-cats');
      for (const x of h.per || []) {
        const ch = el('span', 'sp-h-cat'); ch.title = x.naam;
        ch.appendChild(el('span', 'sp-h-ce', x.emoji));
        ch.appendChild(el('b', null, String(x.sterren)));
        cats.appendChild(ch);
      }
      cats.appendChild(el('span', 'sp-h-max', h.punten + '/' + h.max));
      r.appendChild(cats);
    } else if (h.type === 'inwisseling') {
      const a = el('div', 'sp-h-top');
      a.appendChild(el('span', 'sp-h-t', h.emoji + ' ' + h.naam));
      a.appendChild(el('span', 'sp-h-p min', '−' + h.punten));
      r.appendChild(a);
      r.appendChild(el('div', 'sp-h-d', 'Ingewisseld op ' + sterTijdstip(h.t)));
    } else if (h.type === 'correctie') {
      const a = el('div', 'sp-h-top');
      a.appendChild(el('span', 'sp-h-t', '✏️ ' + h.reden));
      a.appendChild(el('span', 'sp-h-p ' + (h.delta > 0 ? 'plus' : 'min'), (h.delta > 0 ? '+' : '−') + Math.abs(h.delta)));
      r.appendChild(a);
      r.appendChild(el('div', 'sp-h-d', 'Correctie door een ouder · ' + sterTijdstip(h.t)));
    }
    lijst.appendChild(r);
  }
  c.appendChild(lijst);
  c.appendChild(sterBeoKnop(s));
  return c;
}
// Altijd zichtbare knop "Onze week beoordelen". Buiten het beoordelingsmoment: zichtbaar maar uitgeschakeld, met uitleg
// ("Vanaf zondag 18:00"); een tik geeft dan een korte uitleg in plaats van niets te doen.
function sterBeoKnop(s) {
  const voet = el('div', 'sp-hist-voet');
  const bw = s.beoordeelbaar;
  const kan = !!(bw && s.pinIngesteld);
  const b = el('button', 'sp-knop goud groot sp-beoknop' + (kan ? ' nu' : ' uit')); b.type = 'button';
  b.appendChild(sterIcoon(kan, 'sp-knopster'));
  const tk = el('span', 'sp-beoknop-t');
  tk.appendChild(el('span', 'sp-beoknop-l', 'Onze week beoordelen'));
  let uitleg;
  if (!s.pinIngesteld) uitleg = 'Eerst een ouderlijke pincode instellen';
  else if (bw) uitleg = bw.soort === 'inhaal' ? 'Week ' + sterWeekNr(bw.id) + ' inhalen · nog tot dinsdag' : 'Week ' + sterWeekNr(bw.id) + ' · nu open';
  else uitleg = s.week.beoordeeld ? '✓ Beoordeeld · weer ' + sterMomentTekst(s.moment) : 'Vanaf ' + sterMomentTekst(s.moment);
  tk.appendChild(el('span', 'sp-beoknop-s', uitleg));
  b.appendChild(tk);
  if (!kan) b.setAttribute('aria-disabled', 'true');
  b.addEventListener('click', () => {
    if (kan) return sterStartBeo();
    if (!s.pinIngesteld) { settingsCat = 'sterren'; showPage('settings'); return; }
    sterBanner('⏰', s.week.beoordeeld ? 'Deze week is al beoordeeld. Volgende keer: ' + sterMomentTekst(s.moment) + '.' : 'Beoordelen kan vanaf ' + sterMomentTekst(s.moment) + '.', false);
  });
  voet.appendChild(b);
  return voet;
}

// ---------- Beoordelen ----------
function sterStartBeo() {
  const s = sterState;
  if (!s || !s.beoordeelbaar) return;
  const scores = {};
  for (const c of s.categorieen.filter((x) => x.aan)) scores[c.id] = 0;
  sterBeo = { week: s.beoordeelbaar.id, soort: s.beoordeelbaar.soort, maandag: s.beoordeelbaar.maandag, zondag: s.beoordeelbaar.zondag, scores, sleutel: sterSleutel() };
  renderSterren();
}
function sterBeoTotaal() { return Object.values(sterBeo.scores).reduce((a, b) => a + b, 0); }
function sterBeoPaneel() {
  const ov = el('div', 'sp-ov');
  const p = el('div', 'sp-paneel sp-beo');
  const kop = el('div', 'sp-pkop');
  const kt = el('div');
  kt.appendChild(el('h3', null, (sterBeo.soort === 'inhaal' ? 'Vorige week beoordelen' : 'Sterren van de week') + ' ⭐'));
  kt.appendChild(el('div', 'sp-psub', 'Week ' + sterWeekNr(sterBeo.week) + ' · ' + sterDatum(sterBeo.maandag) + ' – ' + sterDatum(sterBeo.zondag, true) + ' · tik op de sterren'));
  kop.appendChild(kt);
  const tot = el('div', 'sp-beo-tot');
  tot.appendChild(el('span', 'sp-beo-totn', String(sterBeoTotaal())));
  const cats = sterState.categorieen.filter((x) => x.aan);
  tot.appendChild(el('span', 'sp-beo-totm', '/ ' + cats.length * 5));
  kop.appendChild(tot);
  p.appendChild(kop);
  const rijen = el('div', 'sp-beo-rijen' + (cats.length > 6 ? ' veel' : ''));
  for (const c of cats) {
    const r = el('div', 'sp-beo-rij');
    r.appendChild(el('span', 'sp-beo-e', c.emoji));
    r.appendChild(el('span', 'sp-beo-n', c.naam));
    const st = el('div', 'sp-beo-st');
    const n = sterBeo.scores[c.id] || 0;
    for (let i = 1; i <= 5; i++) {
      const b = el('button', 'sp-sterknop' + (i <= n ? ' aan' : '')); b.type = 'button';
      b.setAttribute('aria-label', c.naam + ': ' + i + (i === 1 ? ' ster' : ' sterren'));
      b.setAttribute('aria-pressed', i <= n ? 'true' : 'false');
      b.appendChild(sterIcoon(i <= n));
      b.addEventListener('click', () => {
        sterBeo.scores[c.id] = sterBeo.scores[c.id] === i ? i - 1 : i;
        renderSterren();
        const nb = document.querySelector('.sp-beo [aria-label="' + c.naam.replace(/"/g, '') + ': ' + i + (i === 1 ? ' ster' : ' sterren') + '"]');
        if (nb && !sterMinder()) nb.classList.add('pop');
      });
      st.appendChild(b);
    }
    r.appendChild(st);
    r.appendChild(el('span', 'sp-beo-c', n + '/5'));
    rijen.appendChild(r);
  }
  p.appendChild(rijen);
  const voet = el('div', 'sp-pvoet');
  voet.appendChild(el('div', 'sp-pnoot', 'Na bevestiging met de ouderlijke pincode gaan de sterren in de pot.'));
  const an = el('button', 'sp-knop', 'Annuleren'); an.type = 'button';
  an.addEventListener('click', () => { sterBeo = null; renderSterren(); });
  const ok = el('button', 'sp-knop goud groot', 'Bevestigen'); ok.type = 'button';
  ok.addEventListener('click', () => {
    const totaal = sterBeoTotaal();
    const beo = sterBeo;
    sterOpenPin({
      titel: 'Ouderlijke pincode',
      tekst: totaal + (totaal === 1 ? ' ster' : ' sterren') + ' voor week ' + sterWeekNr(beo.week) + ' in de pot doen.',
      doe: (pin) => sterVraag({ type: 'sterren_beoordeel', pin, week: beo.week, scores: beo.scores, sleutel: beo.sleutel }),
      // Sterren, vulling, confetti en banner volgen uit de uitgezonden staat (op elk open scherm hetzelfde).
      klaar: () => { sterBeo = null; renderSterren(); },
    });
  });
  voet.appendChild(an); voet.appendChild(ok);
  p.appendChild(voet);
  ov.appendChild(p);
  return ov;
}

// ---------- Inwisselen ----------
function sterStartInwissel(b) {
  const s = sterState;
  const sleutel = sterSleutel();
  sterOpenPin({
    titel: b.emoji + ' ' + b.naam,
    tekst: 'Inwisselen: ' + b.punten + ' sterren gaan uit de pot (' + s.saldo + ' → ' + (s.saldo - b.punten) + ').',
    doe: (pin) => sterVraag({ type: 'sterren_inwissel', pin, beloning: b.id, sleutel }),
    klaar: () => { renderSterren(); },
  });
}

// ---------- Pincodevenster ----------
function sterOpenPin(o) { sterDlg = Object.assign({ buf: '', fout: '', bezig: false }, o); renderSterren(); }
function sterSluitPin() { sterDlg = null; renderSterren(); }
function sterPinPaneel() {
  const d = sterDlg;
  const ov = el('div', 'sp-ov sp-ov-pin');
  const p = el('div', 'sp-paneel sp-pin');
  p.appendChild(el('div', 'sp-pin-slot', '🔒'));
  p.appendChild(el('h3', null, d.titel));
  p.appendChild(el('div', 'sp-psub', d.tekst));
  const dots = el('div', 'sp-pin-dots');
  for (let i = 0; i < Math.max(4, Math.min(6, d.buf.length + (d.buf.length < 6 ? 1 : 0))); i++) dots.appendChild(el('span', 'sp-pin-dot' + (i < d.buf.length ? ' aan' : '')));
  p.appendChild(dots);
  const blok = sterState && sterState.geblokkeerdTot > sterNu();
  p.appendChild(el('div', 'sp-pin-fout' + (d.bezig ? ' bezig' : ''), d.bezig ? 'Even controleren…' : d.fout || (blok ? 'Te veel foute pogingen. Probeer later opnieuw.' : 'Voer de pincode van een ouder in.')));
  const pad = el('div', 'sp-pad');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'wis', '0', 'ok']) {
    const b = el('button', 'sp-padknop' + (k === 'ok' ? ' ok' : k === 'wis' ? ' wis' : ''), k === 'wis' ? '⌫' : k === 'ok' ? 'OK' : k); b.type = 'button';
    b.setAttribute('aria-label', k === 'wis' ? 'Wissen' : k === 'ok' ? 'Bevestigen' : 'Cijfer ' + k);
    if (k === 'ok') b.disabled = d.buf.length < 4 || d.bezig;
    b.addEventListener('click', () => sterPinToets(k));
    pad.appendChild(b);
  }
  p.appendChild(pad);
  const an = el('button', 'sp-knop sp-pin-an', 'Annuleren'); an.type = 'button';
  an.addEventListener('click', sterSluitPin);
  p.appendChild(an);
  ov.appendChild(p);
  return ov;
}
async function sterPinToets(k) {
  const d = sterDlg;
  if (!d || d.bezig) return;
  sterGeluidKlaarzetten();
  if (k === 'wis') { d.buf = d.buf.slice(0, -1); d.fout = ''; return renderSterren(); }
  if (k !== 'ok') { if (d.buf.length < 6) d.buf += k; d.fout = ''; return renderSterren(); }
  if (d.buf.length < 4) return;
  d.bezig = true; renderSterren();
  const r = await d.doe(d.buf);
  if (sterDlg !== d) return;
  d.bezig = false;
  if (r.ok) { sterDlg = null; d.klaar(r); return; }
  d.buf = ''; d.fout = r.fout || 'Dat lukte niet.';
  if (r.code === 'al_beoordeeld' || r.code === 'niet_nu') { sterDlg = null; sterBeo = null; send({ type: 'sterren_get' }); renderSterren(); sterBanner('ℹ️', d.fout, false); return; }
  renderSterren();
}

// ---------- Feest: banner, confetti en geluid ----------
function sterBanner(groot, tekst, feest) {
  document.querySelectorAll('.sp-banner').forEach((n) => n.remove());
  const main = document.querySelector('.main');
  const b = el('div', 'sp-banner' + (feest ? ' feest' : ''));
  b.appendChild(el('div', 'sp-banner-g', groot));
  b.appendChild(el('div', 'sp-banner-t', tekst));
  b.addEventListener('click', () => b.remove());
  main.appendChild(b);
  setTimeout(() => b.remove(), feest ? 6500 : 3200);
}
function sterFeest(beloningen) {
  const b = beloningen[beloningen.length - 1];
  sterBanner(b.emoji, 'Hoera! ' + b.naam + ' bereikt! 🎉', true);
  sterFeestTeller++;
  sterConfetti();
  sterGeluid();
}
function sterConfetti() {
  document.querySelectorAll('.sp-confetti').forEach((n) => n.remove());
  const main = document.querySelector('.main');
  const laag = el('div', 'sp-confetti' + (sterMinder() ? ' stil' : ''));
  const kleuren = ['#ffd24a', '#ff8fb0', '#7fd6ff', '#9be58a', '#c59bff', '#ffb45c'];
  const n = sterMinder() ? 24 : 140;
  for (let i = 0; i < n; i++) {
    const c = el('span', i % 5 === 0 ? 'ster' : null);
    if (i % 5 === 0) c.textContent = '★';
    c.style.left = (Math.random() * 100).toFixed(1) + '%';
    c.style.setProperty('--c', kleuren[i % kleuren.length]);
    c.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 240) + 'px');
    c.style.setProperty('--rot', Math.round(360 + Math.random() * 720) + 'deg');
    c.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's';
    c.style.animationDuration = (2.6 + Math.random() * 1.8).toFixed(2) + 's';
    if (sterMinder()) c.style.top = (10 + Math.random() * 70).toFixed(1) + '%';
    laag.appendChild(c);
  }
  main.appendChild(laag);
  setTimeout(() => laag.remove(), 6000);
}
// WebAudio wordt klaargezet tijdens een aanraking (autoplay-beleid); het geluid speelt later.
function sterGeluidKlaarzetten() {
  try {
    if (!sterAudio) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; sterAudio = new AC(); }
    if (sterAudio.state === 'suspended') sterAudio.resume();
  } catch (e) { sterAudio = null; }
}
function sterGeluid() {
  const a = sterAudio;
  if (!a || a.state !== 'running') return;
  try {
    const t0 = a.currentTime + 0.02;
    const hoofd = a.createGain(); hoofd.gain.value = 0.09; hoofd.connect(a.destination);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      const o = a.createOscillator(); const g = a.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 4 ? 0.55 : 0.22));
      o.connect(g); g.connect(hoofd);
      o.start(t); o.stop(t + 0.6);
    });
  } catch (e) { /* geen geluid mogelijk */ }
}

// ---------- Configuratiecentrum → Sterrenpot ----------
function sterCfgBezigMetTypen() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('.spc') && (a.tagName === 'INPUT'));
}
function sterCfgKopie() {
  const s = sterState;
  return { categorieen: s.categorieen.map((c) => Object.assign({}, c)), beloningen: s.beloningen.map((b) => Object.assign({}, b)) };
}
function sterCfgMeld(ok, tekst) { sterCfgMelding = { ok, tekst, t: Date.now() }; renderSettings(); }
function sterVeld(type, waarde, attrs) {
  const i = document.createElement('input');
  i.type = type; i.value = waarde == null ? '' : String(waarde); i.className = 'spc-in';
  for (const k in attrs || {}) i.setAttribute(k, attrs[k]);
  return i;
}
function sterPinVeld(label) {
  const i = sterVeld('password', '', { inputmode: 'numeric', autocomplete: 'off', maxlength: '6', pattern: '[0-9]*', 'aria-label': label, placeholder: label });
  i.classList.add('spc-pinin');
  i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); });
  return i;
}
function renderSterCfg(box) {
  const head = el('div', 'en-top');
  const t = el('div', 'cl-title'); t.appendChild(el('h2', null, 'Sterrenpot ⭐'));
  t.appendChild(el('div', 'lp-sub', 'Beoordeling, beloningen en ouderlijke pincode. Centraal: geldt voor alle schermen.'));
  head.appendChild(t); box.appendChild(head);
  const bk = el('button', 'lp-chip', '← Configuratiecentrum'); bk.type = 'button';
  bk.addEventListener('click', () => { settingsCat = null; sterCfg = null; sterCfgMoment = null; renderSettings(); }); box.appendChild(bk);
  const s = sterState;
  if (!s) { send({ type: 'sterren_get' }); box.appendChild(setCard('Sterrenpot', 'Gegevens laden…')); return; }
  const wrap = el('div', 'spc');
  box.appendChild(wrap);
  if (sterCfgMelding && Date.now() - sterCfgMelding.t < 8000) wrap.appendChild(el('div', 'spc-melding ' + (sterCfgMelding.ok ? 'ok' : 'fout'), sterCfgMelding.tekst));
  // 1. Nog geen pincode: eerst instellen.
  if (!s.pinIngesteld) {
    const c = setCard('Ouderlijke pincode instellen', 'Kies 4 tot 6 cijfers. De pincode wordt versleuteld op de server bewaard en is nodig om te beoordelen, in te wisselen en deze instellingen te wijzigen.');
    c.classList.add('spc-kaart', 'spc-pinkaart');
    const a = sterPinVeld('Nieuwe pincode'), b = sterPinVeld('Herhaal');
    const rij = el('div', 'spc-rij'); rij.appendChild(a); rij.appendChild(b);
    const k = el('button', 'sp-knop goud spc-knop', 'Pincode instellen'); k.type = 'button';
    k.addEventListener('click', async () => {
      if (!/^\d{4,6}$/.test(a.value)) return sterCfgMeld(false, 'De pincode moet 4 tot 6 cijfers hebben.');
      if (a.value !== b.value) return sterCfgMeld(false, 'De twee pincodes zijn niet gelijk.');
      k.disabled = true;
      const r = await sterVraag({ type: 'sterren_pin', nieuw: a.value });
      if (r.ok) { const o = await sterVraag({ type: 'sterren_ontgrendel', pin: a.value }); if (o.ok) sterSessieTot = Date.now() + 9.5 * 60e3; }
      sterCfgMeld(r.ok, r.ok ? 'Pincode ingesteld. De Sterrenpot is klaar voor gebruik.' : r.fout);
    });
    rij.appendChild(k);
    c.appendChild(rij);
    c.appendChild(el('div', 'set-hint', 'Er is geen standaardpincode. Kies een code die de kinderen niet kennen.'));
    wrap.appendChild(c);
    return;
  }
  // 2. Vergrendeld: ontgrendel met de pincode (10 minuten, enkel op dit scherm).
  if (sterSessieTot < Date.now()) {
    sterCfg = null; sterCfgMoment = null;
    const c = setCard('Ontgrendelen', 'Voer de ouderlijke pincode in om de Sterrenpot te beheren. Het beheer blijft 10 minuten open.');
    c.classList.add('spc-kaart', 'spc-pinkaart');
    const a = sterPinVeld('Pincode');
    const rij = el('div', 'spc-rij'); rij.appendChild(a);
    const k = el('button', 'sp-knop goud spc-knop', 'Ontgrendelen'); k.type = 'button';
    const doe = async () => {
      k.disabled = true;
      const r = await sterVraag({ type: 'sterren_ontgrendel', pin: a.value });
      if (r.ok) { sterSessieTot = Date.now() + 9.5 * 60e3; sterCfgMelding = null; renderSettings(); } else sterCfgMeld(false, r.fout);
    };
    k.addEventListener('click', doe);
    a.addEventListener('keydown', (e) => { if (e.key === 'Enter') doe(); });
    rij.appendChild(k);
    c.appendChild(rij);
    if (s.geblokkeerdTot > sterNu()) c.appendChild(el('div', 'spc-melding fout', 'Te veel foute pogingen. Probeer opnieuw na ' + new Date(s.geblokkeerdTot).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) + '.'));
    wrap.appendChild(c);
    return;
  }
  // 3. Ontgrendeld: bewerken.
  if (!sterCfg) sterCfg = sterCfgKopie();
  const rij = el('div', 'spc-grid');
  // Categorieën
  const cc = setCard('Categorieën', 'Elke categorie krijgt 0 tot 5 sterren per week.');
  cc.classList.add('spc-kaart');
  sterCfg.categorieen.forEach((c, i) => {
    const r = el('div', 'spc-item' + (c.aan ? '' : ' uit'));
    const e = sterVeld('text', c.emoji, { maxlength: '8', 'aria-label': 'Emoji categorie ' + (i + 1) }); e.classList.add('spc-emoji');
    e.addEventListener('input', () => { c.emoji = e.value; });
    const n = sterVeld('text', c.naam, { maxlength: '40', 'aria-label': 'Naam categorie ' + (i + 1) }); n.classList.add('spc-naam');
    n.addEventListener('input', () => { c.naam = n.value; });
    const tg = toggleBtn(c.aan ? 'Aan' : 'Uit', c.aan, (on) => { c.aan = on; renderSettings(); });
    const del = el('button', 'set-mv spc-del', '✕'); del.type = 'button'; del.setAttribute('aria-label', 'Categorie verwijderen: ' + c.naam);
    del.disabled = sterCfg.categorieen.length <= 1;
    del.addEventListener('click', () => { sterCfg.categorieen.splice(i, 1); renderSettings(); });
    r.appendChild(e); r.appendChild(n); r.appendChild(tg); r.appendChild(del);
    cc.appendChild(r);
  });
  if (sterCfg.categorieen.length < 8) {
    const add = el('button', 'sp-knop spc-add', '+ Categorie toevoegen'); add.type = 'button';
    add.addEventListener('click', () => { sterCfg.categorieen.push({ id: '', emoji: '⭐', naam: 'Nieuwe categorie', aan: true }); renderSettings(); });
    cc.appendChild(add);
  }
  const aantal = sterCfg.categorieen.filter((c) => c.aan).length;
  cc.appendChild(el('div', 'set-hint', 'Maximum per week: ' + aantal * 5 + ' sterren (' + aantal + ' × 5).'));
  rij.appendChild(cc);
  // Beloningen
  const cb = setCard('Beloningen', 'Volgorde = volgorde op de pagina. De hoogste beloning bepaalt wanneer de pot vol is.');
  cb.classList.add('spc-kaart');
  sterCfg.beloningen.forEach((b, i) => {
    const r = el('div', 'spc-item');
    const e = sterVeld('text', b.emoji, { maxlength: '8', 'aria-label': 'Emoji beloning ' + (i + 1) }); e.classList.add('spc-emoji');
    e.addEventListener('input', () => { b.emoji = e.value; });
    const n = sterVeld('text', b.naam, { maxlength: '60', 'aria-label': 'Naam beloning ' + (i + 1) }); n.classList.add('spc-naam');
    n.addEventListener('input', () => { b.naam = n.value; });
    const p = sterVeld('text', b.punten, { inputmode: 'numeric', maxlength: '4', 'aria-label': 'Punten beloning ' + (i + 1) }); p.classList.add('spc-punten');
    p.addEventListener('input', () => { p.value = p.value.replace(/\D/g, '').slice(0, 4); b.punten = Number(p.value); });
    const up = el('button', 'set-mv', '↑'); up.type = 'button'; up.disabled = i === 0; up.setAttribute('aria-label', b.naam + ' omhoog');
    const dn = el('button', 'set-mv', '↓'); dn.type = 'button'; dn.disabled = i === sterCfg.beloningen.length - 1; dn.setAttribute('aria-label', b.naam + ' omlaag');
    const mv = (d) => { const a = sterCfg.beloningen; [a[i], a[i + d]] = [a[i + d], a[i]]; renderSettings(); };
    up.addEventListener('click', () => mv(-1)); dn.addEventListener('click', () => mv(1));
    const del = el('button', 'set-mv spc-del', '✕'); del.type = 'button'; del.setAttribute('aria-label', 'Beloning verwijderen: ' + b.naam);
    del.disabled = sterCfg.beloningen.length <= 1;
    del.addEventListener('click', () => { sterCfg.beloningen.splice(i, 1); renderSettings(); });
    r.appendChild(e); r.appendChild(n); r.appendChild(p); r.appendChild(up); r.appendChild(dn); r.appendChild(del);
    cb.appendChild(r);
  });
  if (sterCfg.beloningen.length < 8) {
    const add = el('button', 'sp-knop spc-add', '+ Beloning toevoegen'); add.type = 'button';
    add.addEventListener('click', () => { sterCfg.beloningen.push({ id: '', emoji: '🎈', naam: 'Nieuwe beloning', punten: 100 }); renderSettings(); });
    cb.appendChild(add);
  }
  const bewaar = el('div', 'spc-bewaar');
  const sv = el('button', 'sp-knop goud spc-knop', 'Categorieën en beloningen opslaan'); sv.type = 'button';
  sv.addEventListener('click', async () => {
    sv.disabled = true;
    const r = await sterVraag({ type: 'sterren_config', sessie: true, categorieen: sterCfg.categorieen, beloningen: sterCfg.beloningen });
    if (r.ok) sterCfg = null;
    if (!r.ok && r.code === 'sessie') sterSessieTot = 0;
    sterCfgMeld(r.ok, r.ok ? 'Opgeslagen. De Sterrenpot toont meteen de nieuwe instellingen.' : r.fout);
  });
  const hz = el('button', 'sp-knop spc-knop', 'Ongedaan maken'); hz.type = 'button';
  hz.addEventListener('click', () => { sterCfg = null; renderSettings(); });
  bewaar.appendChild(sv); bewaar.appendChild(hz);
  cb.appendChild(bewaar);
  const kol2 = el('div', 'spc-kol');
  kol2.appendChild(cb);
  kol2.appendChild(sterMomentKaart(s));
  rij.appendChild(kol2);
  // Saldo en pincode
  const kol = el('div', 'spc-kol');
  const cs = setCard('Saldo corrigeren', 'Nu ' + s.saldo + ' sterren in de pot. De correctie komt met de reden in het sterrenboek.');
  cs.classList.add('spc-kaart');
  const d = sterVeld('text', '', { inputmode: 'numeric', maxlength: '5', 'aria-label': 'Aantal sterren (+ of −)', placeholder: 'bv. 5 of -5' }); d.classList.add('spc-punten', 'spc-delta');
  d.addEventListener('input', () => { d.value = d.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '').slice(0, 5); });
  const rd = sterVeld('text', '', { maxlength: '80', 'aria-label': 'Reden', placeholder: 'Reden (verplicht)' }); rd.classList.add('spc-naam');
  const cr = el('div', 'spc-rij'); cr.appendChild(d); cr.appendChild(rd);
  cs.appendChild(cr);
  const ck = el('button', 'sp-knop goud spc-knop', 'Correctie toepassen'); ck.type = 'button';
  ck.addEventListener('click', async () => {
    const delta = Number(d.value);
    if (!Number.isInteger(delta) || delta === 0) return sterCfgMeld(false, 'Geef een geheel aantal sterren, bv. 5 of -5.');
    if (!rd.value.trim()) return sterCfgMeld(false, 'Vul een reden in.');
    ck.disabled = true;
    const r = await sterVraag({ type: 'sterren_correctie', sessie: true, delta, reden: rd.value.trim() });
    if (!r.ok && r.code === 'sessie') sterSessieTot = 0;
    sterCfgMeld(r.ok, r.ok ? 'Correctie toegepast: ' + (delta > 0 ? '+' : '') + delta + ' (nu ' + r.saldo + ').' : r.fout);
  });
  cs.appendChild(ck);
  cs.appendChild(el('div', 'set-hint', 'Punten verdwijnen nooit vanzelf; alleen door inwisselen of een correctie hier.'));
  kol.appendChild(cs);
  const cp = setCard('Pincode wijzigen', '4 tot 6 cijfers. Vraagt de huidige pincode.');
  cp.classList.add('spc-kaart');
  const o = sterPinVeld('Huidige'), n1 = sterPinVeld('Nieuw'), n2 = sterPinVeld('Herhaal');
  const pr = el('div', 'spc-rij drie'); pr.appendChild(o); pr.appendChild(n1); pr.appendChild(n2);
  cp.appendChild(pr);
  const pk = el('button', 'sp-knop spc-knop', 'Pincode wijzigen'); pk.type = 'button';
  pk.addEventListener('click', async () => {
    if (!/^\d{4,6}$/.test(n1.value)) return sterCfgMeld(false, 'De nieuwe pincode moet 4 tot 6 cijfers hebben.');
    if (n1.value !== n2.value) return sterCfgMeld(false, 'De twee nieuwe pincodes zijn niet gelijk.');
    pk.disabled = true;
    const r = await sterVraag({ type: 'sterren_pin', oud: o.value, nieuw: n1.value });
    sterCfgMeld(r.ok, r.ok ? 'Pincode gewijzigd.' : r.fout);
  });
  cp.appendChild(pk);
  const sl = el('button', 'sp-knop spc-knop', 'Vergrendelen'); sl.type = 'button';
  sl.addEventListener('click', () => { sterSessieTot = 0; sterCfg = null; sterCfgMoment = null; sterCfgMelding = null; renderSettings(); });
  cp.appendChild(sl);
  kol.appendChild(cp);
  rij.appendChild(kol);
  wrap.appendChild(rij);
}
// Configuratiecentrum: wekelijks beoordelingsmoment (dag + uur). Opslaan gebeurt op de server en vraagt de pincode
// (via de ontgrendelde beheersessie); de server dwingt het moment ook af bij het beoordelen.
function sterMomentKaart(s) {
  const huidig = s.moment || { dag: 6, uur: 18 };
  if (!sterCfgMoment) sterCfgMoment = { dag: huidig.dag, uur: huidig.uur };
  const m = sterCfgMoment;
  const c = setCard('Beoordelingsmoment', 'Vanaf dan tot zondag 23:59 kan de week beoordeeld worden.');
  c.classList.add('spc-kaart', 'spc-moment');
  const boven = el('div', 'spc-rij spc-momentrij');
  const dagen = el('div', 'spc-dagen');
  dagen.setAttribute('role', 'radiogroup'); dagen.setAttribute('aria-label', 'Dag');
  STER_ISODAG_KORT.forEach((k, i) => {
    const b = el('button', 'spc-dag' + (m.dag === i ? ' aan' : ''), k); b.type = 'button';
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', m.dag === i ? 'true' : 'false'); b.setAttribute('aria-label', STER_ISODAG[i]);
    b.addEventListener('click', () => { m.dag = i; renderSettings(); });
    dagen.appendChild(b);
  });
  boven.appendChild(dagen);
  const rij = el('div', 'spc-uurrij');
  const min = el('button', 'set-mv spc-uurknop', '−'); min.type = 'button'; min.setAttribute('aria-label', 'Uur vroeger');
  const uur = el('div', 'spc-uur', String(m.uur).padStart(2, '0') + ':00'); uur.setAttribute('aria-live', 'polite');
  const plus = el('button', 'set-mv spc-uurknop', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Uur later');
  min.addEventListener('click', () => { m.uur = (m.uur + 23) % 24; renderSettings(); });
  plus.addEventListener('click', () => { m.uur = (m.uur + 1) % 24; renderSettings(); });
  rij.appendChild(min); rij.appendChild(uur); rij.appendChild(plus);
  boven.appendChild(rij);
  c.appendChild(boven);
  const onder = el('div', 'spc-rij spc-momentonder');
  const gewijzigd = m.dag !== huidig.dag || m.uur !== huidig.uur;
  const sv = el('button', 'sp-knop goud spc-knop', 'Moment opslaan'); sv.type = 'button';
  sv.disabled = !gewijzigd;
  sv.addEventListener('click', async () => {
    sv.disabled = true;
    const r = await sterVraag({ type: 'sterren_moment', sessie: true, dag: m.dag, uur: m.uur });
    if (!r.ok && r.code === 'sessie') sterSessieTot = 0;
    if (r.ok) sterCfgMoment = null;
    sterCfgMeld(r.ok, r.ok ? 'Beoordelingsmoment: elke ' + sterMomentTekst(r.moment) + '. De knop en de aftelling passen zich meteen aan.' : r.fout);
  });
  onder.appendChild(sv);
  onder.appendChild(el('div', 'set-hint spc-momenthint', (gewijzigd ? 'Nu: ' + sterMomentTekst(huidig) + ' → nieuw: ' + sterMomentTekst(m) + ' (nog niet opgeslagen).' : 'Nu: elke ' + sterMomentTekst(huidig) + '.') + ' Vergeten? Op maandag en dinsdag kan de vorige week nog.'));
  c.appendChild(onder);
  return c;
}
