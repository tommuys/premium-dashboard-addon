// Lanzarote-pagina (0.2.143): aftelklok, vluchten (Transavia), Casa Corfe (schermvullend), weer Playa Blanca, verwachting 7/14 dagen, weetje (100) en uitstap van de dag.
const LZ_VERTREK = Date.UTC(2027, 2, 27);
const LZ_CASA = { lat: 28.8735, lon: -13.8757 }; // Casa Corfe (indicatief, vanaf de kaart op de villapagina)
const LZ_IMG = 'img/lanzarote/';
const LZ_FOTOS = ['casa-corfe-1.jpg', 'casa-corfe-2.jpg', 'casa-corfe-3.jpg', 'casa-corfe-4.jpg', 'casa-corfe-5.jpg'];
const LZ_VLUCHTEN = [
  { richting: 'Heen', kleur: 'heen', nr: 'HV 5681', datum: 'Za 27 maart 2027', van: '14:10', vanPlaats: 'Amsterdam (AMS)', naar: '17:35', naarPlaats: 'Arrecife (ACE)', duur: '4 u 25 min' },
  { richting: 'Terug', kleur: 'terug', nr: 'HV 5686', datum: 'Di 6 april 2027', van: '10:35', vanPlaats: 'Arrecife (ACE)', naar: '15:50', naarPlaats: 'Amsterdam (AMS)', duur: '4 u 15 min' },
];
// Uitstappen: gezinsvriendelijk, met categorie, foto, omschrijving en website (geen prijzen).
const LZ_UITSTAPPEN = [
  { naam: 'La Geria', cat: 'Natuur & wijn', foto: 'la-geria.jpg', lat: 28.9899, lon: -13.6972, site: 'https://www.cabildodelanzarote.com/',
    tekst: 'Wijngaarden in vulkanische as: elke wijnstok staat in een kuiltje met lava-as. Een rit en wandeling door een bijzonder landschap.' },
  { naam: 'Playa de Famara', cat: 'Strand', foto: 'famara.jpg', lat: 29.0950, lon: -13.5330, site: 'https://www.cabildodelanzarote.com/',
    tekst: 'Een lang zandstrand onder de Famara-klif. Let op de sterke stromingen; zwemmen is er niet altijd veilig.' },
  { naam: 'Castillo de San José', cat: 'Cultuur & geschiedenis', foto: 'castillo-san-jose.jpg', lat: 28.9710, lon: -13.5332, site: 'https://www.castillodesanjose.org/',
    tekst: 'Kasteel uit de 18e eeuw aan de haven van Arrecife, nu een museum voor moderne kunst en een van de plekken van César Manrique.' },
  { naam: 'Jameos del Agua', cat: 'Natuur & cultuur', foto: 'jameos-del-agua.jpg', lat: 29.1395, lon: -13.4441, site: 'https://www.jameosdelagua.com/',
    tekst: 'Een lavatunnel met een zoutwatermeer en een kleine, witte, blinde kreeft die alleen hier voorkomt. Zeer geschikt voor kinderen.' },
  { naam: 'Mirador del Río', cat: 'Uitzicht', foto: 'mirador-del-rio.jpg', lat: 29.1950, lon: -13.4870, site: 'https://www.miradordelrio.com/',
    tekst: 'Uitkijkpunt hoog boven de zee, met zicht op La Graciosa. Ontworpen door César Manrique.' },
  { naam: 'Jardín de Cactus', cat: 'Tuin & natuur', foto: 'jardin-de-cactus.jpg', lat: 29.0126, lon: -13.5147, site: 'https://www.cactlanzarote.com/',
    tekst: 'Een terrassentuin vol cactussen in een oude steengroeve, ontworpen door César Manrique. Fijn voor een rustige wandeling.' },
];
const LZ_WX = {
  0: ['sun', 'Helder', 'wx-sun'], 1: ['cloud-sun', 'Overwegend helder', 'wx-sun'], 2: ['cloud-sun', 'Half bewolkt', 'wx-sun'], 3: ['cloud', 'Bewolkt', 'wx-cloud'],
  45: ['cloud-fog', 'Mist', 'wx-cloud'], 48: ['cloud-fog', 'Rijp en mist', 'wx-cloud'],
  51: ['cloud-rain', 'Lichte motregen', 'wx-rain'], 53: ['cloud-rain', 'Motregen', 'wx-rain'], 55: ['cloud-rain', 'Zware motregen', 'wx-rain'],
  61: ['cloud-rain', 'Lichte regen', 'wx-rain'], 63: ['cloud-rain', 'Regen', 'wx-rain'], 65: ['cloud-rain', 'Zware regen', 'wx-rain'],
  71: ['cloud-snow', 'Lichte sneeuw', 'wx-snow'], 73: ['cloud-snow', 'Sneeuw', 'wx-snow'], 75: ['cloud-snow', 'Zware sneeuw', 'wx-snow'],
  80: ['cloud-rain', 'Lichte buien', 'wx-rain'], 81: ['cloud-rain', 'Buien', 'wx-rain'], 82: ['cloud-rain', 'Zware buien', 'wx-rain'],
  95: ['cloud-lightning', 'Onweer', 'wx-bolt'], 96: ['cloud-lightning', 'Onweer met hagel', 'wx-bolt'], 99: ['cloud-lightning', 'Zwaar onweer', 'wx-bolt'],
};
var LZ_WEETJES = [];
fetch(typeof aftDir === 'function' ? aftDir() + LZ_IMG + 'weetjes.json' : LZ_IMG + 'weetjes.json', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : []))
  .then((j) => { LZ_WEETJES = Array.isArray(j) ? j : []; if (typeof currentPage !== 'undefined' && currentPage === 'lanza') renderLanza(); })
  .catch(() => {});
let lzPhoto = 0, lzPhotoTimer = null, lzTimer = null, lzMode = 7, lzLast = null;
let lzOffU = 0, lzOffW = 0, lzDay = null;

function lzDagNr() { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86400000); }
function lzCheckDag() { const d = lzDagNr(); if (lzDay !== d) { lzDay = d; lzOffU = 0; lzOffW = 0; } }
function lzWx(code) { return LZ_WX[code] || ['cloud', 'Onbekend', 'wx-cloud']; }
function lzKm(a, b) {
  const R = 6371, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function lzVal(v, suf) { return v === undefined || v === null ? '–' : Math.round(v) + (suf || ''); }
function lzTijd(iso) { return iso ? iso.slice(11, 16) : '–'; }
function lzIcoEl(code, cls) {
  const w = lzWx(code);
  if (code === 1 || code === 2) {
    const wrap = el('span', 'lz-combo' + (cls ? ' ' + cls : ''));
    const zon = icon('sun'); zon.classList.add('wx-sun', 'lz-zon');
    const wolk = icon('cloud'); wolk.classList.add('wx-cloud', 'lz-wolk');
    wrap.appendChild(zon); wrap.appendChild(wolk);
    return wrap;
  }
  const i = icon(w[0]); i.classList.add(w[2]); if (cls) i.classList.add(cls); return i;
}

function renderLanza() {
  const box = document.getElementById('lanzapage');
  if (!box) return;
  box.replaceChildren();
  lzCheckDag();
  if (lzPhotoTimer) { clearInterval(lzPhotoTimer); lzPhotoTimer = null; }

  // Aftelklok
  const d = Math.round((LZ_VERTREK - Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000);
  const aft = el('section', 'card lz-card lz-aft');
  aft.appendChild(lzPalmen());
  aft.appendChild(el('div', 'lbl lz-titel', 'Vakantie Lanzarote'));
  aft.appendChild(el('div', 'lz-big', d > 0 ? String(d) : d === 0 ? 'Vandaag!' : 'Welkom!'));
  aft.appendChild(el('div', 'lz-sub', d > 0 ? (d === 1 ? 'dag tot vertrek' : 'dagen tot vertrek') : ''));
  const rij = el('div', 'lz-aftrij');
  const cel = (lab, val) => { const c = el('div', 'lz-aftcel'); c.appendChild(el('div', 'lz-aftlab', lab)); c.appendChild(el('div', 'lz-aftval', val)); return c; };
  rij.appendChild(cel('Vertrek', 'za 27 mrt 2027'));
  rij.appendChild(cel('Terugkeer', 'di 6 apr 2027'));
  rij.appendChild(cel('Verblijf', '10 nachten'));
  aft.appendChild(rij);

  // Vluchten
  const vlucht = el('section', 'card lz-card lz-vlucht');
  const vh = el('div', 'lz-vhead');
  vh.appendChild(el('div', 'lbl lz-titel', 'Vluchtgegevens'));
  const logo = document.createElement('img');
  logo.className = 'lz-logo'; logo.alt = 'Transavia'; logo.src = aftDir() + LZ_IMG + 'transavia.svg';
  vh.appendChild(logo);
  vlucht.appendChild(vh);
  for (const v of LZ_VLUCHTEN) {
    const r = el('div', 'lz-vrij ' + v.kleur);
    const top = el('div', 'lz-vtop');
    top.appendChild(el('span', 'lz-vrichting', v.richting));
    top.appendChild(el('span', 'lz-vnr', v.nr + ' · ' + v.datum));
    r.appendChild(top);
    const route = el('div', 'lz-vroute');
    const a = el('div', 'lz-vpunt'); a.appendChild(el('div', 'lz-vtijd', v.van)); a.appendChild(el('div', 'lz-vplaats', v.vanPlaats));
    const m = el('div', 'lz-vmid'); m.appendChild(icon('plane'));
    const b = el('div', 'lz-vpunt lz-rechts'); b.appendChild(el('div', 'lz-vtijd', v.naar)); b.appendChild(el('div', 'lz-vplaats', v.naarPlaats));
    route.appendChild(a); route.appendChild(m); route.appendChild(b);
    r.appendChild(route);
    r.appendChild(el('div', 'lz-vduur', 'Vliegduur ' + v.duur + ' · Canarische tijd 1 uur achter Amsterdam'));
    vlucht.appendChild(r);
  }

  // Casa Corfe: carrousel met pijltjes en schermvullende weergave
  const huis = el('section', 'card lz-card lz-huis');
  const hk = el('div', 'lz-hkop');
  hk.appendChild(el('div', 'lbl lz-titel', 'Casa Corfe · Optima Villas'));
  hk.appendChild(el('div', 'lz-sub', 'Playa Blanca, Lanzarote'));
  huis.appendChild(hk);
  const fotoBox = el('div', 'lz-foto');
  const img = document.createElement('img'); img.alt = 'Casa Corfe'; img.src = aftDir() + LZ_IMG + LZ_FOTOS[0];
  const prev = el('button', 'lz-nav lz-prev', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', 'Vorige foto');
  const next = el('button', 'lz-nav lz-next', '›'); next.type = 'button'; next.setAttribute('aria-label', 'Volgende foto');
  prev.addEventListener('click', (e) => { e.stopPropagation(); lzStap(box, -1); });
  next.addEventListener('click', (e) => { e.stopPropagation(); lzStap(box, 1); });
  fotoBox.addEventListener('click', () => lzOpenLightbox());
  fotoBox.appendChild(img); fotoBox.appendChild(prev); fotoBox.appendChild(next);
  huis.appendChild(fotoBox);
  const dots = el('div', 'lz-dots');
  LZ_FOTOS.forEach((_, i) => dots.appendChild(el('span', i === 0 ? 'on' : null)));
  huis.appendChild(dots);
  lzPhoto = 0;
  lzPhotoTimer = setInterval(() => { if (currentPage === 'lanza' && !lzLbOpen()) lzStap(box, 1); }, 7000);

  // Weer Playa Blanca
  const nu = el('section', 'card lz-card lz-nu');
  nu.appendChild(el('div', 'lbl lz-titel', 'Nu in Playa Blanca'));
  const nuBody = el('div', 'lz-nubody');
  nu.appendChild(nuBody);

  // Verwachting 7/14 dagen
  const wk = el('section', 'card lz-card lz-week');
  const wkHead = el('div', 'lz-wkhead');
  wkHead.appendChild(el('div', 'lbl lz-titel', 'Verwachting'));
  const tog = el('div', 'lz-tog');
  const b7 = el('button', 'lz-tbtn' + (lzMode === 7 ? ' on' : ''), '7 dagen');
  const b14 = el('button', 'lz-tbtn' + (lzMode === 14 ? ' on' : ''), '14 dagen');
  b7.type = 'button'; b14.type = 'button';
  b7.addEventListener('click', () => { lzMode = 7; b7.classList.add('on'); b14.classList.remove('on'); lzToonVerwachting(); });
  b14.addEventListener('click', () => { lzMode = 14; b14.classList.add('on'); b7.classList.remove('on'); lzToonVerwachting(); });
  tog.appendChild(b7); tog.appendChild(b14);
  wkHead.appendChild(tog);
  wk.appendChild(wkHead);
  wk.appendChild(el('div', 'lz-days'));

  // Weetje
  const feit = el('section', 'card lz-card lz-feit');
  const fhead = el('div', 'lz-khead');
  fhead.appendChild(el('div', 'lbl lz-titel', 'Weetje van de dag'));
  const fnext = el('button', 'lz-knop', 'Ander weetje'); fnext.type = 'button';
  fnext.addEventListener('click', () => { lzOffW++; lzRenderWeetje(feit); });
  fhead.appendChild(fnext);
  feit.appendChild(fhead);
  lzRenderWeetje(feit);

  // Uitstap van de dag
  const uit = el('section', 'card lz-card lz-uit');
  const uhead = el('div', 'lz-khead');
  uhead.appendChild(el('div', 'lbl lz-titel', 'Uitstap van de dag'));
  const unext = el('button', 'lz-knop', 'Andere uitstap'); unext.type = 'button';
  unext.addEventListener('click', () => { lzOffU++; lzRenderUitstap(uit); });
  uhead.appendChild(unext);
  uit.appendChild(uhead);
  lzRenderUitstap(uit);

  box.appendChild(aft);
  box.appendChild(vlucht);
  box.appendChild(huis);
  box.appendChild(nu);
  box.appendChild(uit);
  box.appendChild(feit);
  box.appendChild(wk);

  lzLaadWeer(nuBody);
  if (lzTimer) clearInterval(lzTimer);
  lzTimer = setInterval(() => { if (currentPage === 'lanza') lzLaadWeer(nuBody); }, 30 * 60e3);
}

function lzRenderWeetje(card) {
  const lijst = (typeof LZ_WEETJES !== 'undefined') ? LZ_WEETJES : [];
  if (!lijst.length) return;
  const i = (lzDagNr() + lzOffW) % lijst.length;
  const w = lijst[i];
  card.querySelectorAll('.lz-weetbody').forEach((n) => n.remove());
  const body = el('div', 'lz-weetbody');
  if (w.foto) { const im = document.createElement('img'); im.className = 'lz-feitfoto'; im.alt = ''; im.src = aftDir() + LZ_IMG + 'uitstap/' + w.foto; body.appendChild(im); }
  body.appendChild(el('div', 'lz-feittekst', w.t));
  body.appendChild(el('div', 'lz-bron', 'Bron: lanzarotegids.nl · ' + (i + 1) + '/' + lijst.length));
  card.appendChild(body);
}

function lzRenderUitstap(card) {
  const i = (lzDagNr() + lzOffU) % LZ_UITSTAPPEN.length;
  const u = LZ_UITSTAPPEN[i];
  card.querySelectorAll('.lz-uitbody').forEach((n) => n.remove());
  const body = el('div', 'lz-uitbody');
  body.appendChild(el('div', 'lz-chip', u.cat));
  const uf = document.createElement('img'); uf.className = 'lz-uitfoto'; uf.alt = u.naam; uf.src = aftDir() + LZ_IMG + 'uitstap/' + u.foto;
  body.appendChild(uf);
  body.appendChild(el('div', 'lz-uitnaam', u.naam));
  body.appendChild(el('div', 'lz-uittekst', u.tekst));
  const km = lzKm(LZ_CASA, u);
  body.appendChild(el('div', 'lz-uitinfo', 'Vanaf Casa Corfe: ca. ' + km.toFixed(0) + ' km · geschatte reistijd ca. ' + Math.round(km * 1.3) + ' min (indicatief)'));
  card.appendChild(body);
}

function lzPalmen() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 160'); svg.setAttribute('class', 'lz-palm');
  const blad = (rot, c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M0 0 Q40 -30 90 -6 Q40 -14 0 0 Z'); p.setAttribute('fill', c); p.setAttribute('transform', rot); return p; };
  const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', 'translate(160 130)');
  for (const r of ['rotate(-170)', 'rotate(-130)', 'rotate(-80)', 'rotate(-30)', 'rotate(20)']) g.appendChild(blad(r, 'rgba(94,220,200,.22)'));
  svg.appendChild(g);
  return svg;
}

// Schermvullende weergave van de Casa Corfe-foto's
let lzLb = null, lzLbIdx = 0;
function lzLbOpen() { return !!lzLb && !lzLb.hidden; }
function lzOpenLightbox() {
  const stage = document.getElementById('stage');
  if (!stage) return;
  if (!lzLb) {
    lzLb = el('div', 'lz-lb'); lzLb.hidden = true;
    const im = document.createElement('img'); im.alt = 'Casa Corfe'; lzLb.appendChild(im);
    const p = el('button', 'lz-lbnav lz-lbprev', '‹'); p.type = 'button'; p.setAttribute('aria-label', 'Vorige foto');
    const n = el('button', 'lz-lbnav lz-lbnext', '›'); n.type = 'button'; n.setAttribute('aria-label', 'Volgende foto');
    const x = el('button', 'lz-lbclose', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Sluiten');
    const teller = el('div', 'lz-lbteller');
    p.addEventListener('click', (e) => { e.stopPropagation(); lzLbStap(-1); });
    n.addEventListener('click', (e) => { e.stopPropagation(); lzLbStap(1); });
    x.addEventListener('click', (e) => { e.stopPropagation(); lzCloseLightbox(); });
    lzLb.addEventListener('click', () => lzCloseLightbox());
    lzLb.appendChild(p); lzLb.appendChild(n); lzLb.appendChild(x); lzLb.appendChild(teller);
    stage.appendChild(lzLb);
    document.addEventListener('keydown', (e) => { if (!lzLbOpen()) return; if (e.key === 'Escape') lzCloseLightbox(); if (e.key === 'ArrowRight') lzLbStap(1); if (e.key === 'ArrowLeft') lzLbStap(-1); });
  }
  lzLbIdx = lzPhoto;
  lzLbShow();
  lzLb.hidden = false;
}
function lzCloseLightbox() { if (lzLb) lzLb.hidden = true; }
function lzLbStap(dir) { lzLbIdx = (lzLbIdx + dir + LZ_FOTOS.length) % LZ_FOTOS.length; lzLbShow(); }
function lzLbShow() {
  lzLb.querySelector('img').src = aftDir() + LZ_IMG + LZ_FOTOS[lzLbIdx];
  lzLb.querySelector('.lz-lbteller').textContent = (lzLbIdx + 1) + ' / ' + LZ_FOTOS.length;
}

function lzStap(box, dir) {
  const imgEl = box.querySelector('.lz-foto img');
  const dotsEl = box.querySelectorAll('.lz-dots span');
  if (!imgEl) { if (lzPhotoTimer) clearInterval(lzPhotoTimer); lzPhotoTimer = null; return; }
  lzPhoto = (lzPhoto + dir + LZ_FOTOS.length) % LZ_FOTOS.length;
  imgEl.src = aftDir() + LZ_IMG + LZ_FOTOS[lzPhoto];
  dotsEl.forEach((s, i) => s.classList.toggle('on', i === lzPhoto));
}

async function lzLaadWeer(nuBody) {
  try {
    const r = await fetch(aftDir() + 'lanzarote/weer.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    lzLast = j;
    const c = j.current || {};
    const wx = lzWx(c.weather_code);
    nuBody.replaceChildren();
    const top = el('div', 'lz-nutop');
    top.appendChild(lzIcoEl(c.weather_code, 'lz-bigico'));
    const tt = el('div', 'lz-nutemp');
    tt.appendChild(el('div', 'lz-nut', lzVal(c.temperature_2m, '°')));
    tt.appendChild(el('div', 'lz-nulabel', wx[1]));
    top.appendChild(tt);
    nuBody.appendChild(top);
    const now = new Date();
    const lokaal = now.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Atlantic/Canary' });
    const thuisSt = st(E.weather);
    const thuisT = thuisSt && thuisSt.attrs ? num(thuisSt.attrs.temperature) : null;
    const pT = c.temperature_2m;
    let verschil = '–';
    if (thuisT !== null && pT !== undefined && pT !== null) { const dv = Math.round(pT) - Math.round(thuisT); verschil = (dv > 0 ? '+' : '') + dv + '°'; }
    nuBody.appendChild(el('div', 'lz-nulokaal', 'Lokale tijd ' + lokaal + ' · thuis ' + (thuisT !== null ? Math.round(thuisT) + '°' : '–') + ' (verschil ' + verschil + ')'));
    const grid = el('div', 'lz-stats');
    const stat = (lab, val) => { const s = el('div', 'lz-stat'); s.appendChild(el('div', 'lz-sl', lab)); s.appendChild(el('div', 'lz-sv', val)); return s; };
    const dg = j.daily || {};
    grid.appendChild(stat('Gevoelstemperatuur', lzVal(c.apparent_temperature, '°')));
    grid.appendChild(stat('Zeetemperatuur', lzVal(c.sea_surface_temperature, '°')));
    grid.appendChild(stat('Windsnelheid', lzVal(c.wind_speed_10m, ' km/u')));
    grid.appendChild(stat('Zon op / onder', lzTijd((dg.sunrise || [])[0]) + ' / ' + lzTijd((dg.sunset || [])[0])));
    nuBody.appendChild(grid);
    lzToonVerwachting();
  } catch (e) {
    nuBody.replaceChildren(el('div', 'lz-sub', 'Weergegevens niet beschikbaar. Probeer later opnieuw.'));
  }
}
function lzToonVerwachting() {
  const j = lzLast; if (!j) return;
  const wkRow = document.querySelector('#lanzapage .lz-days');
  if (!wkRow) return;
  const dg = j.daily || {}; const tijden = dg.time || [];
  wkRow.replaceChildren();
  const n = lzMode;
  wkRow.className = 'lz-days' + (n === 14 ? ' d14' : '');
  tijden.slice(0, n).forEach((t, i) => {
    const dt = new Date(t + 'T12:00:00');
    const code = (dg.weather_code || [])[i];
    const wx = lzWx(code);
    const mx = (dg.temperature_2m_max || [])[i], mn = (dg.temperature_2m_min || [])[i];
    const pp = (dg.precipitation_probability_max || [])[i];
    const cel = el('div', 'lz-day' + (n === 14 ? ' sm' : ''));
    cel.appendChild(el('div', 'lz-dn', dt.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'short' })));
    cel.appendChild(lzIcoEl(code, 'lz-dico'));
    const mm = el('div', 'lz-mm');
    mm.appendChild(el('div', 'lz-max', 'Max ' + lzVal(mx, '°')));
    mm.appendChild(el('div', 'lz-min', 'Min ' + lzVal(mn, '°')));
    cel.appendChild(mm);
    if (n === 7) { cel.appendChild(el('div', 'lz-sub', wx[1])); cel.appendChild(el('div', 'lz-sub', 'Neerslagkans ' + lzVal(pp, '%'))); }
    wkRow.appendChild(cel);
  });
}
