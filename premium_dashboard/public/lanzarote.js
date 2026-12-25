// Lanzarote-pagina (0.2.141): aftelklok, vluchtgegevens (wachten op bijlage), huisje, weer nu/7 dagen/14 dagen, dagelijks weetje.
const LZ_VERTREK = Date.UTC(2027, 2, 27); // 27 maart 2027
const LZ_FEITEN = [
  'Lanzarote is het noordoostelijkste eiland van de Canarische Eilanden.',
  'In de Timanfaya-vulkanen brak het van 1730 tot 1736 steeds opnieuw uit. Zo ontstonden de Montañas del Fuego.',
  'Lanzarote is sinds 1993 een UNESCO-biosfeerreservaat.',
  'César Manrique, kunstenaar en architect van het eiland, vormde veel bekende plekken zoals Jameos del Agua en het Mirador del Río.',
  'In La Geria groeien wijnstokken in putjes in vulkanische as, het picón. Zo vangen ze het weinige vocht op.',
  'Het eiland krijgt zelden regen; het passaatwindje zorgt wel voor een aangename temperatuur.',
  'Jameos del Agua is een lavatunnel met een meer en een witte, blinde krab die alleen daar voorkomt.',
  'De Cueva de los Verdes is een lavagrot die ontstond toen een lavastroom zich leegliep.',
  'Het Mirador del Río ligt ongeveer 475 meter hoog en kijkt uit op het eilandje La Graciosa.',
  'La Graciosa is het achtste bewoonde eiland van de Canarische Eilanden.',
  'De Peñas del Chache is met ongeveer 670 meter de hoogste top van Lanzarote.',
  'Het Charco de los Clicos is een groen meer aan de westkust, met een kleur die door algen komt.',
  'Los Hervideros zijn zeeholten in de lava waar de golven luid breken.',
  'Lanzarote is ongeveer 60 kilometer lang en telt bijna 850 vierkante kilometer.',
  'Traditioneel eten op het eiland is gebaseerd op aardappelen met mojo-saus en gofio.',
  'Wijnbouw op Lanzarote gebeurt in vulkanische grond; de Malvasía is een bekende droge witte wijn.',
  'De luchthaven heet César Manrique-Lanzarote, naar de kunstenaar die het eiland vormgaf.',
  'Arrecife is de hoofdstad van het eiland.',
  'De gebouwen zijn meestal laag en wit gekalkt; dat is een bewuste keuze van de eilandbesturen.',
  'De Papagayo-stranden in het zuiden hebben witte zandstranden en helder water.',
  'Op het eiland zijn bijna geen bossen; de vegetatie past zich aan de droogte aan.',
  'Tijdens de vulkaanuitbarstingen werden kerkdorpjes en akkers van de kaart geveegd.',
  'In het Timanfaya-park wordt de bodemwarmte gebruikt voor een demonstratie van hete grond.',
  'Lanzarote hoort bij de Canarische Eilanden, die officieel bij Spanje horen maar geografisch bij Afrika.',
  'De Canarische Eilanden liggen in de Atlantische Oceaan, op een afstand van Marokko.',
  'De groene kleur van het Charco de los Clicos komt van microscopisch kleine organismen in het zoute water.',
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
let lzTimer = null, lzPhoto = 0, lzPhotoTimer = null, lzCount = 0;
const LZ_FOTOS = ['casa-corfe-1.jpg', 'casa-corfe-2.jpg', 'casa-corfe-3.jpg', 'casa-corfe-4.jpg', 'casa-corfe-5.jpg'];

function lzDagen() {
  const n = new Date();
  const vandaag = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((LZ_VERTREK - vandaag) / 86400000);
}
function lzDagIdx() {
  const n = new Date();
  return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86400000) % LZ_FEITEN.length;
}
function lzCard(cls, title) {
  const c = el('section', 'card lz-card ' + cls);
  if (title) c.appendChild(el('div', 'lbl', title));
  return c;
}
function lzIcon(code) { const w = LZ_WX[code] || ['cloud', 'Onbekend']; return { ico: w[0], label: w[1] }; }

function renderLanza() {
  const box = document.getElementById('lanzapage');
  if (!box) return;
  box.replaceChildren();
  if (lzPhotoTimer) { clearInterval(lzPhotoTimer); lzPhotoTimer = null; }

  // Aftelklok
  const d = lzDagen();
  const aft = lzCard('lz-aft');
  aft.appendChild(el('div', 'lbl', 'Vakantie Lanzarote'));
  aft.appendChild(el('div', 'lz-big', d > 0 ? String(d) : d === 0 ? 'Vandaag!' : 'Welkom op Lanzarote'));
  if (d > 0) aft.appendChild(el('div', 'lz-sub', d === 1 ? 'dag tot vertrek' : 'dagen tot vertrek'));
  aft.appendChild(el('div', 'lz-sub', '27 maart 2027'));

  // Vluchtgegevens (nog te ontvangen)
  const vlucht = lzCard('lz-vlucht', 'Vluchtgegevens');
  const LZ_VLUCHTEN = [
    ['Heen · 27 mrt 2027 · HV 5681', '14:10 Amsterdam (AMS)', '17:35 Arrecife (ACE)'],
    ['Terug · 6 apr 2027 · HV 5686', '10:35 Arrecife (ACE)', '15:50 Amsterdam (AMS)'],
  ];
  const vl = el('div', 'lz-vluchten');
  for (const [kop, van, naar] of LZ_VLUCHTEN) {
    const rij = el('div', 'lz-vlucht-rij');
    rij.appendChild(el('div', 'lz-vlucht-kop', kop));
    rij.appendChild(el('div', 'lz-vlucht-reis', van + '  →  ' + naar));
    vl.appendChild(rij);
  }
  vlucht.appendChild(vl);

  // Weetje van de dag
  const feit = lzCard('lz-feit', 'Weetje van de dag');
  feit.appendChild(el('div', 'lz-feittekst', LZ_FEITEN[lzDagIdx()]));

  // Huisje
  const huis = lzCard('lz-huis');
  huis.appendChild(el('div', 'lbl', 'Casa Corfe'));
  huis.appendChild(el('div', 'lz-sub', 'Optima Villas · Lanzarote'));
  const fotoBox = el('div', 'lz-foto');
  const img = document.createElement('img');
  img.alt = 'Casa Corfe';
  const dir = aftDir();
  img.src = dir + 'img/lanzarote/' + LZ_FOTOS[0];
  fotoBox.appendChild(img);
  huis.appendChild(fotoBox);
  const dots = el('div', 'lz-dots');
  LZ_FOTOS.forEach((_, i) => dots.appendChild(el('span', i === 0 ? 'on' : null)));
  huis.appendChild(dots);
  fotoBox.addEventListener('click', () => lzVolgendeFoto(box));
  lzPhoto = 0;
  lzPhotoTimer = setInterval(() => lzVolgendeFoto(box), 7000);

  // Weer nu
  const nu = lzCard('lz-nu', 'Nu in Arrecife');
  const nuBody = el('div', 'lz-nubody');
  nu.appendChild(nuBody);

  // Weer 7 en 14 dagen
  const wk = lzCard('lz-week', 'Komende 7 dagen');
  const wkRow = el('div', 'lz-days');
  wk.appendChild(wkRow);
  const twee = lzCard('lz-twee', 'Komende 14 dagen');
  const tweeRow = el('div', 'lz-days14');
  twee.appendChild(tweeRow);

  box.appendChild(aft);
  box.appendChild(vlucht);
  box.appendChild(feit);
  box.appendChild(huis);
  box.appendChild(nu);
  box.appendChild(wk);
  box.appendChild(twee);

  lzLaadWeer(nuBody, wkRow, tweeRow);
  if (lzTimer) clearInterval(lzTimer);
  lzTimer = setInterval(() => { if (currentPage === 'lanza') lzLaadWeer(nuBody, wkRow, tweeRow); }, 30 * 60e3);
}

function lzVolgendeFoto(box) {
  const imgEl = box.querySelector('.lz-foto img');
  const dotsEl = box.querySelectorAll('.lz-dots span');
  if (!imgEl) { if (lzPhotoTimer) clearInterval(lzPhotoTimer); lzPhotoTimer = null; return; }
  lzPhoto = (lzPhoto + 1) % LZ_FOTOS.length;
  imgEl.src = aftDir() + 'img/lanzarote/' + LZ_FOTOS[lzPhoto];
  dotsEl.forEach((s, i) => s.classList.toggle('on', i === lzPhoto));
}

async function lzLaadWeer(nuBody, wkRow, tweeRow) {
  try {
    const r = await fetch(aftDir() + 'lanzarote/weer.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const c = j.current || {}, dg = j.daily || {};
    nuBody.replaceChildren();
    const nw = lzIcon(c.weather_code);
    nuBody.appendChild(icon(nw.ico));
    const info = el('div', 'lz-nuinfo');
    info.appendChild(el('div', 'lz-nut', (c.temperature_2m !== undefined ? Math.round(c.temperature_2m) : '–') + '°'));
    info.appendChild(el('div', 'lz-sub', nw.label));
    info.appendChild(el('div', 'lz-sub', 'Gevoelt als ' + (c.apparent_temperature !== undefined ? Math.round(c.apparent_temperature) : '–') + '° · wind ' + (c.wind_speed_10m !== undefined ? Math.round(c.wind_speed_10m) : '–') + ' km/u · vochtigheid ' + (c.relative_humidity_2m !== undefined ? Math.round(c.relative_humidity_2m) : '–') + '%'));
    nuBody.appendChild(info);

    const tijden = dg.time || [];
    wkRow.replaceChildren();
    tweeRow.replaceChildren();
    tijden.forEach((t, i) => {
      const dt = new Date(t + 'T12:00:00');
      const w = lzIcon((dg.weather_code || [])[i]);
      const mx = (dg.temperature_2m_max || [])[i], mn = (dg.temperature_2m_min || [])[i];
      const pp = (dg.precipitation_probability_max || [])[i];
      if (i < 7) {
        const cel = el('div', 'lz-day');
        cel.appendChild(el('div', 'lz-dn', dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })));
        cel.appendChild(icon(w.ico));
        cel.appendChild(el('div', 'lz-dt', (mx !== undefined ? Math.round(mx) : '–') + '° / ' + (mn !== undefined ? Math.round(mn) : '–') + '°'));
        cel.appendChild(el('div', 'lz-sub', w.label));
        cel.appendChild(el('div', 'lz-sub', 'Neerslag ' + (pp !== undefined && pp !== null ? pp : '–') + '%'));
        wkRow.appendChild(cel);
      }
      const c14 = el('div', 'lz-d14');
      c14.appendChild(el('div', 'lz-dn', dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric' })));
      c14.appendChild(icon(w.ico));
      c14.appendChild(el('div', 'lz-dt', (mx !== undefined ? Math.round(mx) : '–') + '°'));
      tweeRow.appendChild(c14);
    });
  } catch (e) {
    nuBody.replaceChildren(el('div', 'lz-sub', 'Weergegevens niet beschikbaar. Probeer later opnieuw.'));
  }
}
