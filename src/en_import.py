#!/usr/bin/env python3
"""Expertise News -> RYXX-tracker: herhaalbare import.

Leest alle batchbestanden in src/en/*.json (één per nummer/nieuwsbrief), voegt ze samen in
src/en_store.json zonder dubbels en schrijft de signalen als <script id="ensig"> in een HTML.

  python3 src/en_import.py index.html [ander.html ...]

- Artikels: sleutel = artikel-id (bv. RF471-03). Opnieuw importeren overschrijft hetzelfde id.
- Signalen: sleutel = retailer | gemeente | genormaliseerd adres | soort (winkel / zoekt / transactie / ...).
  Een latere bron met een hogere status (aangekondigd -> vergund -> bevestigd -> geopend) werkt het
  bestaande signaal bij; elke bron blijft in de tijdlijn (hist).
"""
import json, re, sys, os, glob, unicodedata, math, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
STORE = os.path.join(HERE, 'en_store.json')

RANK = {'info': 0, 'voorontwerp': 1, 'aangekondigd': 1, 'vergunning-aangevraagd': 1, 'vergund-beroep': 2,
        'vergund': 2, 'voorwaardelijk': 2, 'bevestigd': 3, 'verkocht': 3, 'geopend': 4, 'gesloten': 4}
GROUP = {'opening': 'winkel', 'huur': 'winkel', 'verhuis': 'winkel', 'vervanging': 'winkel', 'bestaand': 'winkel',
         'hernieuwing': 'winkel'}
ALIAS = {'kruidvat': 'aswatson', 'icipariSxl': 'aswatson', 'asadventure': 'asadventure', 'produo': 'produo',
         'medimarket': 'medimarket', 'burgerking': 'burgerking', 'takkofashion': 'takko', 'sportsdirect': 'sportsdirect'}
NEWPROF = {  # sector voor nieuwe retailers waarvan een bron het expansieprofiel bevestigt
    "Lyz Home": ("Non-food discount", "#8e5b9a", ["centrum"]),
    "Huggy's Bar": ("Horeca (burgers)", "#c2410c", ["centrum", "baan"]),
}


def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '', s)


def hav(a, b, c, d):
    p = math.pi / 180
    x = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


def street_keys(adr):
    """'Mechelsesteenweg 91-93' -> [('mechelsesteenweg', 91), ('mechelsesteenweg', 93)]"""
    out = []
    for part in (adr or '').split(','):
        m = re.search(r'([A-Za-zÀ-ÿ\'\.\- ]+?)\s+(\d+)(?:\s*[-/]\s*(\d+))?', part)
        if m:
            out.append((norm(m.group(1)), int(m.group(2))))
            if m.group(3):
                out.append((norm(m.group(1)), int(m.group(3))))
    return out


def street_key(adr):
    k = street_keys(adr)
    return k[0] if k else None


def load_data(html):
    s = open(html, encoding='utf-8').read()
    m = re.search(r'<script id="data"[^>]*>(.*?)</script>', s, re.S)
    return s, json.loads(m.group(1))


def build(D, batches):
    G = {g[0]: g for g in D['gemeenten']}
    Gn = {norm(g[0]): g for g in D['gemeenten']}
    PL = D.get('plaatsen', {})
    rets = D['retailers']
    byname = {}
    for r in rets:
        byname.setdefault(norm(r['naam'].split(' (')[0]), r['id'])
        byname.setdefault(norm(r['id']), r['id'])
    byname.update(ALIAS)
    # straat-index over alle gekende vestigingen (voor adresniveau)
    sidx = {}
    for rid, L in (D.get('vest') or {}).items():
        for i, v in enumerate(L):
            k = street_key(v[2])
            if k:
                pc = re.sub(r'^\d{4}\s*', '', v[3] or '')
                sidx.setdefault(k, []).append((rid, i, v[0], v[1], pc))

    store = json.load(open(STORE)) if os.path.exists(STORE) else {'art': {}, 'ev': {}, 'bronnen': {}}
    review = []
    for B in batches:
        src = B['bron']
        bid = src['pub'] + ' ' + src['nr']
        store['bronnen'][bid] = {**src, 'artikels': len(B['artikels']), 'signalen': len(B['signalen'])}
        for a in B['artikels']:
            store['art'][a['id']] = {**a, 'bron': bid}
        for e in B['signalen']:
            a = next((x for x in B['artikels'] if x['id'] == e['art']), {})
            # retailer koppelen
            rid = e.get('rid')
            how = 'expliciet' if rid else None
            if not rid:
                rid = byname.get(norm(e['naam']))
                how = 'naam' if rid else None
            # locatie
            gem = e.get('gem') or ''
            g = G.get(gem) or Gn.get(norm(gem))
            lat = lon = None
            prec = 'onbekend'
            prov = None
            if g:
                gem, prov, lat, lon, prec = g[0], g[1], g[2], g[3], 'gemeente'
            if e.get('plaats') and e['plaats'] in PL:
                lat, lon = PL[e['plaats']][0], PL[e['plaats']][1]
                prec = 'deelgemeente'
            vref = None
            cand = []
            for k in street_keys(e.get('adres')):
                cand += [c for c in sidx.get(k, []) if g and hav(g[2], g[3], c[2], c[3]) < 6]
            if True:
                if cand:
                    own = [c for c in cand if c[0] == rid]
                    c = (own or cand)[0]
                    lat, lon, prec = c[2], c[3], 'adres'
                    if own:
                        vref = c[1]
            grp = GROUP.get(e['type'], e['type'])
            who = rid or ('n:' + norm(e['naam']))
            akey = norm(e.get('adres') or '')
            m = re.match(r'([a-z]+?)(\d+)', akey)
            akey = (m.group(1) + m.group(2)) if m else akey
            key = '|'.join([who, norm(gem), akey, grp])
            if e['type'] == 'sluiting':
                key += '|x'
            hid = e['art']
            datum = e.get('datum') or a.get('datum') or src['datum']
            h = {'art': hid, 'datum': datum, 'pub': src['datum'], 'status': e['status'], 'type': e['type'],
                 'm2': e.get('m2'), 'noot': e.get('noot') or ''}
            cur = store['ev'].get(key)
            if not cur:
                cur = store['ev'][key] = {'k': key, 'id': hashlib.sha1(key.encode()).hexdigest()[:10], 'hist': []}
            if not any(x['art'] == hid and x['type'] == e['type'] for x in cur['hist']):
                cur['hist'].append(h)
            cur['hist'].sort(key=lambda x: (x['pub'], x['datum'] or ''))
            # actuele toestand = hoogste status; bij gelijke status de recentste bron
            best = max(cur['hist'], key=lambda x: (RANK.get(x['status'], 0), x['pub']))
            last = cur['hist'][-1]
            cur.update({
                'naam': e['naam'], 'rid': rid, 'koppeling': how, 'type': best['type'], 'status': best['status'],
                'gem': gem, 'prov': prov, 'adres': e.get('adres') or '', 'lat': lat, 'lon': lon, 'prec': prec,
                'vref': vref, 'm2': next((x['m2'] for x in reversed(cur['hist']) if x['m2']), None),
                'timing': e.get('timing') or cur.get('timing', ''), 'noot': last['noot'] or best['noot'],
                'ligging': e.get('ligging') or cur.get('ligging') or ('perifeer' if re.search(r'steenweg|baan|chauss|route|retail|shopping|park', (e.get('adres') or ''), re.I) else None),
                'partijen': e.get('partijen') or cur.get('partijen', ''), 'datum': best['datum'],
                'zeker': bool(e.get('zeker', True)) and cur.get('zeker', True),
                'sector': NEWPROF.get(e['naam'], (None,))[0],
            })
            flags = []
            if not cur['zeker']:
                flags.append('onzekere afleiding uit de bron')
            if e.get('gem') and not g:
                flags.append('gemeente niet herkend: ' + e['gem'])
            if how == 'naam' and norm(e['naam']) not in ALIAS and norm(e['naam']) != norm(next(r['naam'] for r in rets if r['id'] == rid).split(' (')[0]):
                flags.append('retailer op naam gekoppeld')
            cur['review'] = flags
            if flags:
                review.append((key, flags))
    # expansieprofielen: bevestigde zoekopdrachten van ketens die nog niet in de tracker zitten
    prof = {}
    for ev in store['ev'].values():
        if ev['type'] == 'zoekt' and RANK.get(ev['status'], 0) >= 3:
            rid = ev['rid'] or 'en_' + norm(ev['naam'])
            p = prof.setdefault(rid, {'id': rid, 'naam': ev['naam'], 'bestaand': bool(ev['rid']), 'locs': [], 'criteria': [], 'bron': set()})
            if ev['lat']:
                p['locs'].append({'plaats': ev['gem'], 'notitie': ev['noot'], 'prio': 'Expertise News', 'lat': ev['lat'], 'lon': ev['lon'], 'gem': ev['gem']})
            else:
                p['criteria'].append(ev['noot'])
            for x in ev['hist']:
                p['bron'].add(x['art'])
    for p in prof.values():
        sec = NEWPROF.get(p['naam'])
        p['sector'], p['kleur'], p['ligging'] = (sec or ('—', '#7a7a7a', None))
        p['bron'] = sorted(p['bron'])
        p['criteria'] = ' · '.join(dict.fromkeys(p['criteria'])) or 'Zoekgemeenten volgens Expertise News'
    store['profielen'] = prof
    return store, review


def payload(store):
    arts = {k: {'t': a['titel'], 'd': a['datum'] or a['bron'].split(' ')[-1], 'b': a['bron'], 'p': a['pagina'],
                'c': a['cat'], 's': a['samenvatting'], 'r': a.get('ryxx', ''), 'st': a.get('status', '')}
            for k, a in store['art'].items()}
    ev = [{k: v for k, v in e.items() if k not in ('k',)} for e in store['ev'].values()]
    bron = {k: {kk: v[kk] for kk in ('pub', 'nr', 'datum', 'kanaal', 'artikels', 'signalen')} for k, v in store['bronnen'].items()}
    return {'v': 1, 'bronnen': bron, 'art': arts, 'ev': ev, 'prof': list(store['profielen'].values())}


def inject(html, P):
    s = open(html, encoding='utf-8').read()
    blob = '<script id="ensig" type="application/json">' + json.dumps(P, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>'
    if '<script id="ensig"' in s:
        s = re.sub(r'<script id="ensig" type="application/json">.*?</script>', lambda m: blob, s, flags=re.S)
    else:
        i = s.index('<script id="data"')
        s = s[:i] + blob + '\n' + s[i:]
    open(html, 'w', encoding='utf-8').write(s)


if __name__ == '__main__':
    htmls = sys.argv[1:] or ['index.html']
    _, D = load_data(htmls[0])
    batches = [json.load(open(f)) for f in glob.glob(os.path.join(HERE, 'en', '*.json'))]
    batches.sort(key=lambda b: b['bron']['datum'])
    store, review = build(D, batches)
    json.dump(store, open(STORE, 'w'), ensure_ascii=False, indent=1, default=list)
    P = payload(store)
    for h in htmls:
        inject(h, P)
    print(f"{len(store['art'])} artikels, {len(store['ev'])} signalen, {len(store['profielen'])} expansieprofielen, {len(review)} na te kijken")
    for k, f in review:
        print('  review:', k, '->', '; '.join(f))
