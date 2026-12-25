// Lanzarote-pagina (0.2.142): aftelklok, vluchten (Transavia), huisje, weer Playa Blanca (nu + 7/14 dagen), weetje en uitstap van de dag.
const LZ_VERTREK = Date.UTC(2027, 2, 27);
const LZ_CASA = { lat: 28.8735, lon: -13.8757 }; // Casa Corfe (vanaf de kaart op de villapagina, indicatief)
const LZ_IMG = 'img/lanzarote/';
const LZ_FOTOS = ['casa-corfe-1.jpg', 'casa-corfe-2.jpg', 'casa-corfe-3.jpg', 'casa-corfe-4.jpg', 'casa-corfe-5.jpg'];
const LZ_VLUCHTEN = [
  { richting: 'Heen', kleur: 'heen', datum: 'Za 27 maart 2027', nr: 'HV 5681', van: '14:10', vanPlaats: 'Amsterdam (AMS)', naar: '17:35', naarPlaats: 'Arrecife (ACE)' },
  { richting: 'Terug', kleur: 'terug', datum: 'Di 6 april 2027', nr: 'HV 5686', van: '10:35', vanPlaats: 'Arrecife (ACE)', naar: '15:50', naarPlaats: 'Amsterdam (AMS)' },
];
const LZ_UITSTAPPEN = [
  { naam: 'La Geria', foto: 'la-geria.jpg', lat: 28.9899, lon: -13.6972, site: 'https://www.cabildodelanzarote.com/',
    tekst: 'Wijngaarden in vulkanische as: elke wijnstok staat in een kuiltje met lava-as, het picón. Zo vangt de plant het weinige vocht op.' },
  { naam: 'Playa de Famara', foto: 'famara.jpg', lat: 29.0950, lon: -13.5330, site: 'https://www.cabildodelanzarote.com/',
    tekst: 'Een lang zandstrand onder de Famara-klif. Populair bij surfers en families, met wind en golven.' },
  { naam: 'Castillo de San José', foto: 'castillo-san-jose.jpg', lat: 28.9710, lon: -13.5332, site: 'https://www.castillodesanjose.org/',
    tekst: 'Kasteel uit de 18e eeuw aan de haven van Arrecife, nu een museum voor moderne kunst en een van de vaste plekken van César Manrique.' },
  { naam: 'Jameos del Agua', foto: 'jameos-del-agua.jpg', lat: 29.1395, lon: -13.4441, site: 'https://www.jameosdelagua.com/',
    tekst: 'Een lavatunnel met een zoutwatermeer en een kleine, witte, blinde kreeft (krab) die alleen hier voorkomt.' },
  { naam: 'Mirador del Río', foto: 'mirador-del-rio.jpg', lat: 29.1950, lon: -13.4870, site: 'https://www.miradordelrio.com/',
    tekst: 'Uitkijkpunt hoog boven de Río-zee, met zicht op La Graciosa. Ontworpen door César Manrique.' },
  { naam: 'Jardín de Cactus', foto: 'jardin-de-cactus.jpg', lat: 29.0126, lon: -13.5147, site: 'https://www.cactlanzarote.com/',
    tekst: 'Een terrassentuin vol cactussen, in een oude steengroeve, ook ontworpen door César Manrique.' },
];
const LZ_FEITEN = [
  { t: 'In de vulkanische as van La Geria groeien wijnstokken in kuiltjes. Zo vangen ze het weinige vocht op.', f: 'la-geria.jpg' },
  { t: 'Het Castillo de San José in Arrecife dateert uit de 18e eeuw en is nu een museum voor moderne kunst.', f: 'castillo-san-jose.jpg' },
  { t: 'In Jameos del Agua leeft een kleine witte, blinde kreeft die alleen op dit eiland voorkomt.', f: 'jameos-del-agua.jpg' },
  { t: 'Het Mirador del Río ligt hoog boven de zee en kijkt uit op het eilandje La Graciosa.', f: 'mirador-del-rio.jpg' },
  { t: 'Het strand van Famara is lang en wind-gevoelig; het is een favoriete plek voor surfers.', f: 'famara.jpg' },
  { t: 'Jardín de Cactus is een terrassentuin in een oude steengroeve, ontworpen door César Manrique.', f: 'jardin-de-cactus.jpg' },
  { t: 'Het eiland is vulkanisch: de Timanfaya-vulkanen braken tussen 1730 en 1736 steeds opnieuw uit.', f: 'la-geria.jpg' },
  { t: 'Lanzarote is sinds 1993 een UNESCO-biosfeerreservaat.', f: 'mirador-del-rio.jpg' },
  { t: 'Het eiland is zo\'n 60 kilometer lang, het noordelijkste van de grotere Canarische Eilanden.', f: 'famara.jpg' },
  { t: 'Het kunstwerk van César Manrique is overal op het eiland terug te vinden, bijvoorbeeld in Jameos del Agua.', f: 'jameos-del-agua.jpg' },
  { t: 'De lavastromen van de uitbarstingen liggen er nog, zoals een zwart landschap van Timanfaya.', f: 'la-geria.jpg' },
  { t: 'Het passaatwindje houdt de temperatuur op Lanzarote mild, ook in de winter.', f: 'famara.jpg' },
];
const LZ_WX = {
  0: ['sun', 'Helder'], 1: ['cloud-sun', 'Overwegend helder'], 2: ['cloud-sun', 'Half bewolkt'], 3: ['cloud', 'Bewolkt'],
  45: ['cloud-fog', 'Mist'], 48: ['cloud-fog', 'Rijp en mist'],
  51: ['cloud-rain', 'Lichte motregen'], 53: ['cloud-rain', 'Motregen'], 55: ['cloud-rain', 'Zware motregen'],
  61: ['cloud-rain', 'Lichte regen'], 63: ['cloud-rain', 'Regen'], 65: ['cloud-rain', 'Zware regen'],
  71: ['cloud-snow', 'Lichte sneeuw'], 73: ['cloud-snow', 'Sneeuw'], 75: ['cloud-snow', 'Zware sneeuw'],
  80: ['cloud-rain', 'Buien'], 81: ['cloud-rain', 'Buien'], 82: ['cloud-rain', 'Zware buien'],
  95: ['cloud-lightning', 'Onweer'], 96: ['cloud-lightning', 'Onweer met hagel'], 99: ['cloud-lightning', 'Zwaar onweer'],
};
let lzPhoto = 0, lzPhotoTimer = null, lzTimer = null, lzMode = 7;

function lzDagIdx(n) { return Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000) % n; }
function lzIcon(code) { const w = LZ_WX[code] || ['cloud', 'Onbekend']; return { ico: w[0], label: w[1] }; }
function lzKm(a, b) {
  const R = 6371, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function lzVal(v, suf) { return v === undefined || v === null ? '–' : Math.round(v) + (suf || ''); }
function lzTijd(iso) { return iso ? iso.slice(11, 16) : '–'; }

function renderLanza() {
  const box = document.getElementById('lanzapage');
  if (!box) return;
  box.replaceChildren();
  if (lzPhotoTimer) { clearInterval(lzPhotoTimer); lzPhotoTimer = null; }

  // Aftelklok met tropische achtergrond
  const d = Math.round((LZ_VERTREK - Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000);
  const aft = el('section', 'card lz-card lz-aft');
  aft.appendChild(lzPalmen());
  aft.appendChild(el('div', 'lbl', 'Vakantie Lanzarote'));
  const big = el('div', 'lz-big', d > 0 ? String(d) : d === 0 ? 'Vandaag!' : 'Welkom!');
  aft.appendChild(big);
  aft.appendChild(el('div', 'lz-sub', d > 0 ? (d === 1 ? 'dag tot vertrek' : 'dagen tot vertrek') : ''));
  aft.appendChild(el('div', 'lz-datum', 'Zaterdag 27 maart 2027'));

  // Vluchten
  const vlucht = el('section', 'card lz-card lz-vlucht');
  vlucht.appendChild(el('div', 'lbl', 'Vluchtgegevens · Transavia'));
  const logo = document.createElement('img');
  logo.className = 'lz-logo'; logo.alt = 'Transavia'; logo.src = aftDir() + LZ_IMG + 'transavia.svg';
  vlucht.appendChild(logo);
  for (const v of LZ_VLUCHTEN) {
    const rij = el('div', 'lz-vrij ' + v.kleur);
    rij.appendChild(el('div', 'lz-vrichting', v.richting + ' · ' + v.nr));
    rij.appendChild(el('div', 'lz-vdatum', v.datum));
    const route = el('div', 'lz-vroute');
    const a = el('div', 'lz-vpunt'); a.appendChild(el('div', 'lz-vtijd', v.van)); a.appendChild(el('div', 'lz-vplaats', v.vanPlaats));
    const m = el('div', 'lz-vmid'); m.appendChild(icon('plane'));
    const b = el('div', 'lz-vpunt'); b.appendChild(el('div', 'lz-vtijd', v.naar)); b.appendChild(el('div', 'lz-vplaats', v.naarPlaats));
    route.appendChild(a); route.appendChild(m); route.appendChild(b);
    rij.appendChild(route);
    vlucht.appendChild(rij);
  }

  // Casa Corfe: carrousel met pijltjes en automatische wissel
  const huis = el('section', 'card lz-card lz-huis');
  const hk = el('div', 'lz-hkop');
  hk.appendChild(el('div', 'lbl', 'Casa Corfe · Optima Villas'));
  hk.appendChild(el('div', 'lz-sub', 'Playa Blanca, Lanzarote'));
  huis.appendChild(hk);
  const fotoBox = el('div', 'lz-foto');
  const img = document.createElement('img'); img.alt = 'Casa Corfe'; img.src = aftDir() + LZ_IMG + LZ_FOTOS[0];
  const prev = el('button', 'lz-nav lz-prev', '‹'); prev.type = 'button';
  const next = el('button', 'lz-nav lz-next', '›'); next.type = 'button';
  prev.addEventListener('click', (e) => { e.stopPropagation(); lzStap(box, -1); });
  next.addEventListener('click', (e) => { e.stopPropagation(); lzStap(box, 1); });
  fotoBox.appendChild(img); fotoBox.appendChild(prev); fotoBox.appendChild(next);
  huis.appendChild(fotoBox);
  const dots = el('div', 'lz-dots');
  LZ_FOTOS.forEach((_, i) => dots.appendChild(el('span', i === 0 ? 'on' : null)));
  huis.appendChild(dots);
  lzPhoto = 0;
  lzPhotoTimer = setInterval(() => { if (currentPage === 'lanza') lzStap(box, 1); }, 7000);

  // Weer Playa Blanca
  const nu = el('section', 'card lz-card lz-nu');
  nu.appendChild(el('div', 'lbl', 'Nu in Playa Blanca'));
  const nuBody = el('div', 'lz-nubody');
  nu.appendChild(nuBody);

  const wk = el('section', 'card lz-card lz-week');
  const wkHead = el('div', 'lz-wkhead');
  wkHead.appendChild(el('div', 'lbl', 'Verwachting'));
  const tog = el('div', 'lz-tog');
  const b7 = el('button', 'lz-tbtn on', '7 dagen'); const b14 = el('button', 'lz-tbtn', '14 dagen');
  b7.type = 'button'; b14.type = 'button';
  b7.addEventListener('click', () => { lzMode = 7; b7.classList.add('on'); b14.classList.remove('on'); lzToonVerwachting(); });
  b14.addEventListener('click', () => { lzMode = 14; b14.classList.add('on'); b7.classList.remove('on'); lzToonVerwachting(); });
  tog.appendChild(b7); tog.appendChild(b14);
  wkHead.appendChild(tog);
  wk.appendChild(wkHead);
  const wkRow = el('div', 'lz-days');
  wk.appendChild(wkRow);

  // Weetje
  const feit = el('section', 'card lz-card lz-feit');
  const fw = LZ_FEITEN[lzDagIdx(LZ_FEITEN.length)];
  const ff = document.createElement('img'); ff.className = 'lz-feitfoto'; ff.alt = ''; ff.src = aftDir() + LZ_IMG + 'uitstap/' + fw.f.replace('.jpg', '.jpg');
  feit.appendChild(el('div', 'lbl', 'Weetje van de dag'));
  feit.appendChild(ff);
  feit.appendChild(el('div', 'lz-feittekst', fw.t));

  // Uitstap van de dag
  const uit = el('section', 'card lz-card lz-uit');
  const u = LZ_UITSTAPPEN[lzDagIdx(LZ_UITSTAPPEN.length)];
  uit.appendChild(el('div', 'lbl', 'Uitstap van de dag'));
  const uf = document.createElement('img'); uf.className = 'lz-uitfoto'; uf.alt = u.naam; uf.src = aftDir() + LZ_IMG + 'uitstap/' + u.foto;
  uit.appendChild(uf);
  uit.appendChild(el('div', 'lz-uitnaam', u.naam));
  uit.appendChild(el('div', 'lz-uittekst', u.tekst));
  const km = lzKm(LZ_CASA, u);
  const road = km * 1.3;
  uit.appendChild(el('div', 'lz-uitinfo', 'Ca. ' + km.toFixed(0) + ' km in vogelvlucht · geschatte reistijd ca. ' + Math.round(road) + ' min (indicatief)'));
  const link = el('a', 'lz-uitlink', 'Meer info op de website'); link.href = u.site; link.target = '_blank'; link.rel = 'noopener';
  uit.appendChild(link);

  box.appendChild(aft);
  box.appendChild(vlucht);
  box.appendChild(huis);
  box.appendChild(nu);
  box.appendChild(wk);
  box.appendChild(feit);
  box.appendChild(uit);

  lzLaadWeer(nuBody, wkRow);
  if (lzTimer) clearInterval(lzTimer);
  lzTimer = setInterval(() => { if (currentPage === 'lanza') lzLaadWeer(nuBody, wkRow); }, 30 * 60e3);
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

function lzStap(box, dir) {
  const imgEl = box.querySelector('.lz-foto img');
  const dotsEl = box.querySelectorAll('.lz-dots span');
  if (!imgEl) { if (lzPhotoTimer) clearInterval(lzPhotoTimer); lzPhotoTimer = null; return; }
  lzPhoto = (lzPhoto + dir + LZ_FOTOS.length) % LZ_FOTOS.length;
  imgEl.src = aftDir() + LZ_IMG + LZ_FOTOS[lzPhoto];
  dotsEl.forEach((s, i) => s.classList.toggle('on', i === lzPhoto));
}

let lzLast = null;
async function lzLaadWeer(nuBody, wkRow) {
  try {
    const r = await fetch(aftDir() + 'lanzarote/weer.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    lzLast = j;
    const c = j.current || {};
    nuBody.replaceChildren();
    const nw = lzIcon(c.weather_code);
    nuBody.appendChild(icon(nw.ico));
    const info = el('div', 'lz-nuinfo');
    info.appendChild(el('div', 'lz-nut', lzVal(c.temperature_2m, '°')));
    info.appendChild(el('div', 'lz-sub', nw.label));
    const grid = el('div', 'lz-stats');
    const stat = (lab, val) => { const s = el('div', 'lz-stat'); s.appendChild(el('div', 'lz-sl', lab)); s.appendChild(el('div', 'lz-sv', val)); return s; };
    const dg = j.daily || {};
    grid.appendChild(stat('Gevoelstemp.', lzVal(c.apparent_temperature, '°')));
    grid.appendChild(stat('UV-index', lzVal(c.uv_index)));
    grid.appendChild(stat('Zeetemperatuur', lzVal(c.sea_surface_temperature, '°')));
    grid.appendChild(stat('Luchtvochtigheid', lzVal(c.relative_humidity_2m, '%')));
    grid.appendChild(stat('Wind', lzVal(c.wind_speed_10m, ' km/u')));
    grid.appendChild(stat('Zon op / onder', lzTijd((dg.sunrise || [])[0]) + ' / ' + lzTijd((dg.sunset || [])[0])));
    info.appendChild(grid);
    nuBody.appendChild(info);
    lzToonVerwachting();
  } catch (e) {
    nuBody.replaceChildren(el('div', 'lz-sub', 'Weergegevens niet beschikbaar. Probeer later opnieuw.'));
  }
  void wkRow;
}
function lzToonVerwachting() {
  const j = lzLast; if (!j) return;
  const wkRow = document.querySelector('#lanzapage .lz-days');
  if (!wkRow) return;
  const dg = j.daily || {}; const tijden = dg.time || [];
  wkRow.replaceChildren();
  const n = lzMode;
  tijden.slice(0, n).forEach((t, i) => {
    const dt = new Date(t + 'T12:00:00');
    const w = lzIcon((dg.weather_code || [])[i]);
    const mx = (dg.temperature_2m_max || [])[i], mn = (dg.temperature_2m_min || [])[i];
    const pp = (dg.precipitation_probability_max || [])[i];
    const cel = el('div', 'lz-day' + (n === 14 ? ' sm' : ''));
    cel.appendChild(el('div', 'lz-dn', dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })));
    cel.appendChild(icon(w.ico));
    cel.appendChild(el('div', 'lz-dt', lzVal(mx, '°') + ' / ' + lzVal(mn, '°')));
    if (n === 7) cel.appendChild(el('div', 'lz-sub', w.label + ' · neerslag ' + lzVal(pp, '%')));
    wkRow.appendChild(cel);
  });
}
