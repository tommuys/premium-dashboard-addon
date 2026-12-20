// Afvalkalender uit een ICS-agenda-link (optie 1). Puur: geen netwerk, geen state.
'use strict';

const TYPES = [
  { key: 'rest', re: /rest/i },
  { key: 'karton', re: /karton|papier/i },
  { key: 'pmd', re: /pmd|plastic|drankkarton|metaal/i },
  { key: 'gft', re: /gft|groen|tuinafval/i },
];

// ICS-regels samenvoegen (regels die met een spatie of tab beginnen horen bij de vorige).
function unfold(text) {
  return text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

function unescapeIcs(s) {
  return s.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

const MONTHS_NL = { januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6, juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12 };
// Afkortingen uit de feed naar de vier afvalsoorten van het dashboard.
const CAT_KEY = { hv: 'rest', rest: 'rest', pk: 'karton', papier: 'karton', pmd: 'pmd', gft: 'gft' };

// Geeft per VEVENT { date, summary, categories }. De echte ophaaldag staat in de beschrijving
// ("Ophaling op maandag 5 januari: ..."); DTSTART is vaak de dag ervoor (herinnering).
function parseEvents(text) {
  const out = [];
  let cur = null;
  let inAlarm = false;   // DESCRIPTION binnen VALARM (herinnering) is niet de beschrijving van het evenement
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') { cur = {}; inAlarm = false; continue; }
    if (line === 'END:VEVENT') { if (cur && cur.start) out.push(finish(cur)); cur = null; inAlarm = false; continue; }
    if (!cur) continue;
    if (line === 'BEGIN:VALARM') { inAlarm = true; continue; }
    if (line === 'END:VALARM') { inAlarm = false; continue; }
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const head = line.slice(0, idx);
    const val = line.slice(idx + 1);
    const name = head.split(';')[0].toUpperCase();
    if (name === 'DTSTART') {
      const m = /^(\d{4})(\d{2})(\d{2})/.exec(val);
      if (m) cur.start = { y: +m[1], m: +m[2], d: +m[3] };
    } else if (name === 'SUMMARY') {
      cur.summary = unescapeIcs(val).trim().slice(0, 120);
    } else if (name === 'DESCRIPTION' && !inAlarm) {
      cur.description = unescapeIcs(val);
    } else if (name === 'CATEGORIES') {
      cur.categories = unescapeIcs(val).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    }
  }
  return out;
}

// Ophaaldatum bepalen: eerst uit de beschrijving, anders uit DTSTART.
function finish(e) {
  let y = e.start.y, m = e.start.m, d = e.start.d;
  const re = /Ophaling op \w+ (\d{1,2}) (\w+)/i.exec(e.description || '');
  if (re && MONTHS_NL[re[2].toLowerCase()]) {
    const pm = MONTHS_NL[re[2].toLowerCase()];
    d = +re[1]; m = pm;
    if (pm < e.start.m - 6) y += 1;      // januari in een beschrijving die in december start
    else if (pm > e.start.m + 6) y -= 1; // december in een beschrijving die in januari start
  }
  const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { date, summary: e.summary || '', categories: e.categories || [] };
}

// Herkent de afvalsoorten: eerst CATEGORIES (hv, pk, pmd, gft), daarna de titel.
function classifyAll(e) {
  const keys = new Set();
  for (const c of e.categories || []) if (CAT_KEY[c]) keys.add(CAT_KEY[c]);
  if (!keys.size) for (const t of TYPES) if (t.re.test(e.summary || '')) keys.add(t.key);
  return [...keys];
}

// Herkent de afvalsoort uit een titel (behouden voor eenvoudige gevallen).
function classify(summary) {
  const s = String(summary || '');
  for (const t of TYPES) if (t.re.test(s)) return t.key;
  return null;
}

// Komende ophaaldagen (vanaf 'today', YYYY-MM-DD), gesorteerd, max 60 dagen vooruit.
function upcoming(events, today) {
  const limit = addDays(today, 60);
  const out = [];
  for (const e of events) {
    if (!e.date || e.date < today || e.date > limit) continue;
    for (const type of classifyAll(e)) out.push({ date: e.date, type });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out.slice(0, 60);
}

function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

module.exports = { parseEvents, classify, classifyAll, upcoming, addDays, unfold };
