#!/usr/bin/env python3
"""Genereert public/icons.js uit lokale lucide-static-SVG's (ISC-licentie).
Gebruik: python3 tools/build-icons.py <pad-naar-lucide-static/icons>
Alleen de hier opgesomde iconen worden ingesloten; geen externe CDN in de add-on."""
import json, re, sys, pathlib
src = pathlib.Path(sys.argv[1])
names = ['layout-grid','lightbulb','lightbulb-off','thermometer','zap','car','music','tree-pine','cctv','calendar-days','settings','cloud-rain','cloud-sun','cloud','sun','moon','cloud-moon','cloud-snow','cloud-lightning','cloud-fog','wind','plus','minus','house','plug','battery-charging','battery-full','camera','bell','sprout','speaker','arrow-right','power','snowflake','flame','fan','droplets','map-pin','play','pause','wifi-off','circle-off','sparkles','x','clock','refresh-cw','sun-snow','navigation']
out = {}
for n in names:
    body = re.search(r'<svg[^>]*>(.*)</svg>', (src / f'{n}.svg').read_text(), re.S).group(1)
    els = []
    for m in re.finditer(r'<(path|circle|line|rect|polyline|polygon|ellipse)\s([^>]*?)/?>', body, re.S):
        els.append([m.group(1), dict(re.findall(r'([a-zA-Z\-:]+)="([^"]*)"', m.group(2)))])
    out[n] = els
js = ("// Lucide Icons (ISC-licentie, lucide-static v1.94.0). Lokaal ingesloten; geen CDN.\n"
      "// Gegenereerd met tools/build-icons.py; niet met de hand bewerken.\n'use strict';\nconst ICONS = "
      + json.dumps(out, ensure_ascii=False, indent=0) + ";\n")
pathlib.Path(__file__).resolve().parent.parent.joinpath('public/icons.js').write_text(js)
print('icons:', len(out))
