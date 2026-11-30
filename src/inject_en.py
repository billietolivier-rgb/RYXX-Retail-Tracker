#!/usr/bin/env python3
"""Injecteert de Expertise News-module (src/en.*) idempotent in een gebouwde tracker-HTML.
Draai eerst src/en_import.py (data), dan dit script (UI). Vereist dat inject_ws2.py al gedraaid heeft."""
import sys, os, re
H = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(H, f), encoding='utf-8').read()
for path in sys.argv[1:]:
    s = open(path, encoding='utf-8').read()
    css, html, js = rd('en.css'), rd('en.html'), rd('en.js')
    # CSS
    s = re.sub(r'/\*ENCSS\*/.*?/\*ENCSS\*/', '', s, flags=re.S)
    i = s.index('</style>'); s = s[:i] + '/*ENCSS*/' + css + '/*ENCSS*/' + s[i:]
    # HTML in tab Retailers, vóór de zoekprofielen
    s = re.sub(r'<!--EN-->.*?<!--EN-->\n?', '', s, flags=re.S)
    anchor = '<h2>Zoekprofielen</h2>'
    assert anchor in s, 'anker Zoekprofielen niet gevonden'
    s = s.replace(anchor, '<!--EN-->\n' + html + '<!--EN-->\n    ' + anchor, 1)
    # kaart: stippellijn-ondersteuning
    old = "'stroke-width':o.weight??1});"
    if "'stroke-dasharray'" not in s:
        assert old in s; s = s.replace(old, "'stroke-width':o.weight??1,...(o.dashArray?{'stroke-dasharray':o.dashArray}:{})});", 1)
    # script na de whitespot-module
    s = re.sub(r'<script id="enjs">.*?</script>\n?', '', s, flags=re.S)
    i = s.index('<script id="ws2js">'); j = s.index('</script>', i) + len('</script>')
    s = s[:j] + '\n<script id="enjs">' + js.replace('</script', '<\\/script') + '</script>\n' + s[j:]
    open(path, 'w', encoding='utf-8').write(s)
    print('ok', path)
