#!/usr/bin/env python3
"""Maakt de drie Expertise News-bestanden uit src/en_store.json:
ExpertiseNews_Bronnenregister.csv, ExpertiseNews_Kennisbank_RYXX.md, ExpertiseNews_Voortgang.md"""
import json, csv, os, sys, re
from collections import defaultdict
H = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'kennisbank')
os.makedirs(OUT, exist_ok=True)
S = json.load(open(os.path.join(H, 'en_store.json')))
A, E, B = S['art'], list(S['ev'].values()), S['bronnen']
dNL = lambda s: (lambda m: (m[3] + '/' if m and m[3] else '') + m[2] + '/' + m[1] if m else (s or ''))(re.match(r'^(\d{4})-(\d{2})(?:-(\d{2}))?', s or ''))
STL = {'aangekondigd': 'aangekondigd', 'vergunning-aangevraagd': 'vergunning aangevraagd', 'vergund-beroep': 'vergund, in beroep', 'vergund': 'vergund',
       'voorwaardelijk': 'voorwaardelijk akkoord', 'bevestigd': 'bevestigd', 'verkocht': 'verkocht', 'geopend': 'geopend', 'gesloten': 'gesloten', 'voorontwerp': 'voorontwerp'}
TYL = {'opening': 'nieuwe winkel', 'huur': 'verhuring', 'verhuis': 'verhuizing', 'vervanging': 'vervangende winkel', 'bestaand': 'bestaande winkel',
       'hernieuwing': 'hernieuwing', 'sluiting': 'sluiting', 'zoekt': 'zoekt locaties', 'project': 'project', 'transactie': 'transactie'}
nev = defaultdict(int)
for e in E:
    for h in e['hist']:
        nev[h['art']] += 1
ref = lambda aid: f"[{aid}]"

# ---------- 1. bronnenregister ----------
with open(os.path.join(OUT, 'ExpertiseNews_Bronnenregister.csv'), 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f, delimiter=';')
    w.writerow(['artikel_id', 'publicatie', 'nummer', 'publicatiedatum', 'artikeldatum', 'rubriek', 'type/categorie', 'titel', 'pagina', 'samenvatting',
                'feiten', 'partijen', 'locatie', 'oppervlakte', 'waarde', 'huur', 'rendement', 'timing', 'status', 'RYXX-duiding (eigen conclusie)',
                'toegang', 'url', 'aantal_signalen'])
    for k in sorted(A, key=lambda k: (B[A[k]['bron']]['datum'], k)):
        a = A[k]; b = B[a['bron']]
        w.writerow([k, b['pub'], b['nr'], b['datum'], a['datum'], a['rubriek'], a['cat'], a['titel'], a['pagina'], a['samenvatting'], a['feiten'],
                    a['partijen'], a['locatie'], a['m2'], a['waarde'], a['huur'], a['rendement'], a['timing'], a['status'], a.get('ryxx', ''),
                    b['kanaal'], 'geen publieke URL (abonnee-inhoud, expertisenews.be/nl achter login)', nev[k]])

# ---------- 2. kennisbank ----------
L = []
P = L.append
P('# Expertise News – kennisbank RYXX\n')
P(f"_Opgebouwd op 30/11/2026 uit {len(B)} bron(nen), {len(A)} artikels en {len(E)} signalen. Bronnen: " + '; '.join(f"{b['pub']} {b['nr']} ({dNL(b['datum'])})" for b in sorted(B.values(), key=lambda b: b['datum'])) + '._\n')
P('**Leeswijzer.** Alles onder “Feiten” komt uit de bron en verwijst naar een artikel-id tussen vierkante haken (zie het bronnenregister). '
  'Blokken met **RYXX-duiding** zijn mijn eigen conclusies. Historische informatie draagt altijd de datum van het artikel. '
  'De inhoud is auteursrechtelijk beschermd (© Expertise BV) en enkel voor intern gebruik bestemd; deel deze kennisbank niet buiten RYXX.\n')
P('> **Dekking:** dit is géén volledig archief. De website expertisenews.be/nl is afgeschermd (abonnee-login, noindex) en vanuit deze werkomgeving niet bereikbaar. '
  'Verwerkt is wat via mail binnenkwam: Retail Focus 471 volledig, Retail Weekly 6/10/2026 enkel de titels. Zie ExpertiseNews_Voortgang.md.\n')

P('## RYXX-duiding (eigen conclusies)\n')
for t in [
    '**Lidl huurt in plaats van te kopen.** Volgens [RF471-03] wilde Lidl het nieuwe gebouw in Dendermonde (2.426 m², 99 parkings, opening 16/12/2026) eerst zelf kopen, maar de keten bouwt haar eigen vastgoed af; Immogra plaatste het bij een privébelegger voor 9 MEUR (± 3.700 EUR/m²). Voor RYXX bevestigt dit het model ontwikkelen – verhuren aan Lidl – doorverkopen (Belle Province 47, Kortenberg-achtige dossiers). De Lidl ligt op ± 500 m van het RYXX-laadplein Mechelsesteenweg 67 in Dendermonde: extra bestemmingsverkeer op dezelfde as.',
    '**Delhaize tekent bij ontwikkelaars.** Immogra (AD Delhaize Diepenbeek, 2.713 m², opening 2028) [RF471-03], Retail Capital (Kessel, 1.100 m², aan 5% aangeboden) [RF471-16] en opnieuw Retail Capital in Ham (Aldi-site, enkel titel) [RW20261006-05]. Diepenbeek ligt op ± 6 km van Genkersteenweg 280 Hasselt, waar Delhaize als kandidaat genoteerd staat: dat is concurrentie binnen hetzelfde verzorgingsgebied om te bewaken.',
    '**Rendementsreferenties voor exits.** Buurtsupermarkt Delhaize 1.100 m² aan 5% [RF471-16]; retailpark De Mael 5,60% netto [RF471-01]; CBRE-prime: 5,75% retailparken, 5% stadswinkels [RF471-18]. Private families kopen ook grotere parken via consortia (Dupro, Relion, Roca Invest volgens de redactie) – mogelijke kopers voor RYXX-projecten.',
    '**Huurreferenties periferie (CBRE, sept. 2026)** [RF471-18]: Tielt-Winge 175, Mechelen 170, Gent 175, Schoten/Drogenbos 185 EUR/m²/jaar als tophuur. Bruikbaar als bovengrens bij Kortenberg (N2-as) en Asse.',
    '**N2-as Zaventem–Kortenberg is in beweging:** IXINA huurt 890 m² op Leuvensesteenweg 352 Zaventem (± 4 km van STACA Kortenberg) en A.S.Adventure 1.425 m² op Leuvensesteenweg 347 Boortmeerbeek [RF471-27].',
    '**Kruidvat neemt units van 330–360 m²** (Lummen, Nimy, Cora Rocourt) [RF471-27] – kleiner dan de 505 m² in Belle Province 47; bruikbaar als argument bij de unitindeling in Kortenberg.',
    '**Nieuwe expansieprofielen:** Lyz Home zoekt ± 500 m² in of nabij drukke stadscentra [RF471-11] (past niet bij baanlocaties); Huggy’s Bar wil naar ± 20 restaurants met Aarlen, Bergen, Gembloers en Marche-en-Famenne gepland [RF471-14]; HalfPrice komt naar Cora-sites van Mitiska REIM (enkel titel) [RW20261006-08].',
]:
    P('- ' + t)
P('')

P('## Projecten en transacties (met tijdlijn)\n')
for e in sorted([e for e in E if e['type'] in ('transactie', 'project', 'vervanging') or (e['rid'] in ('lidl', 'delhaize') and e['type'] != 'bestaand')], key=lambda e: e['naam']):
    P(f"### {e['naam']} – {e['adres'] + ', ' if e['adres'] else ''}{e['gem']}")
    P(f"- Status: **{STL.get(e['status'], e['status'])}** · {TYL.get(e['type'], e['type'])}" + (f" · {e['m2']:,} m²".replace(',', '.') if e['m2'] else '') + (f" · timing: {e['timing']}" if e['timing'] else ''))
    if e['noot']:
        P(f"- Feiten: {e['noot']}")
    if e.get('partijen'):
        P(f"- Partijen: {e['partijen']}")
    for h in e['hist']:
        P(f"- {dNL(h['pub'])}: {STL.get(h['status'], h['status'])} – {A[h['art']]['titel']} {ref(h['art'])}")
    P('')

P('## Per retailer: openingen, verhuizingen, sluitingen en criteria\n')
P('_Locatie “gemeenteniveau” betekent dat de bron geen exact adres gaf of dat het adres nog niet in de tracker staat._\n')
by = defaultdict(list)
for e in E:
    if e['type'] in ('transactie', 'project'):
        continue
    by[e['naam']].append(e)
for n in sorted(by, key=str.lower):
    Lr = sorted(by[n], key=lambda e: e['datum'] or '')
    pn = {p['naam'] for p in S.get('profielen', {}).values()}
    P(f"### {n}" + ('' if Lr[0]['rid'] else (' _(nieuw expansieprofiel, als retailer toegevoegd in de tracker)_' if n in pn else ' _(nog niet in de tracker)_')))
    for e in Lr:
        P(f"- {dNL(e['datum']) or '—'} · **{TYL.get(e['type'], e['type'])}** ({STL.get(e['status'], e['status'])})"
          + (f" · {e['m2']:,} m²".replace(',', '.') if e['m2'] else '') + f" · {e['adres'] + ', ' if e['adres'] else ''}{e['gem'] or 'locatie niet vermeld'}"
          + (f" · {e['timing']}" if e['timing'] and e['timing'] != 'sept. 2026' else '') + (f" — {e['noot']}" if e['noot'] and not e['noot'].startswith('Verhuring – makelaar') else '')
          + (f" (makelaar: {e['partijen']})" if any(h['art'] == 'RF471-27' for h in e['hist']) and e.get('partijen') else '')
          + ' ' + ' '.join(ref(h['art']) for h in e['hist']) + (' ⚠ na te kijken: ' + '; '.join(e['review']) if e.get('review') else ''))
    P('')

P('## Marktdata\n')
for k in ('RF471-18', 'RF471-01', 'RF471-16', 'RF471-17', 'RF471-19', 'RF471-26', 'RF471-10'):
    if k in A:
        P(f"- **{A[k]['titel']}** ({dNL(A[k]['datum'])}) {ref(k)}: {A[k]['feiten']}")
P('')
P('## Artikelregister\n')
P('| id | datum | rubriek | titel | kern |')
P('|---|---|---|---|---|')
for k in sorted(A):
    a = A[k]
    P(f"| {k} | {dNL(a['datum']) or dNL(B[a['bron']]['datum'])} | {a['rubriek']} | {a['titel'].replace('|', '/')} | {a['samenvatting'].replace('|', '/')} |")
open(os.path.join(OUT, 'ExpertiseNews_Kennisbank_RYXX.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')

# ---------- 3. voortgang ----------
cal = [('15-01', 457), ('29-01', 458), ('12-02', 459), ('05-03', 460), ('19-03', 461), ('02-04', 462), ('30-04', 463), ('14-05', 464), ('28-05', 465), ('11-06', 466),
       ('25-06', 467), ('09-07', 468), ('20-08', 469), ('10-09', 470), ('24-09', 471), ('15-10', 472), ('29-10', 473), ('19-11', 474), ('03-12', 475), ('17-12', 476)]
have = {b['nr'] for b in B.values() if b['pub'] == 'Retail Focus'}
V = ['# Expertise News – voortgang\n', '_Laatst bijgewerkt: 30/11/2026_\n',
     '## Toegang\n',
     '| Bron | Resultaat |', '|---|---|',
     '| https://expertisenews.be/nl/ (startpagina) | Bereikbaar via de webtool; abonnementspagina zonder artikels, `noindex,nofollow`. |',
     '| robots.txt, sitemap.xml, sitemap_index.xml, wp-sitemap.xml, nl/sitemap.xml | **Geblokkeerd** – de werkomgeving weigert verbindingen naar expertisenews.be (HTTP 403 connect_rejected). |',
     '| https://expertisenews.be/nl/news/ en artikelpagina\'s | **Niet bereikbaar** – niet toegelaten in deze sessie; daarnaast achter abonnee-login (myexpertise). Ik log niet in met een wachtwoord. |',
     '| Zoekmachine (site:expertisenews.be/nl) | Geen geïndexeerde artikels gevonden. |',
     '| Mailbox olivier@ryxx.be | 2 bronnen gevonden (doorgestuurd door Kati Van Tuyckom vanuit De Vlier). |',
     '', '**Dekking is dus niet volledig.** Een vergelijking met sitemaps, archieven en categoriepagina’s was niet mogelijk omdat die niet bereikbaar zijn. '
     'Wel kan ik de nummers vergelijken met de publicatiekalender 2026 uit Retail Focus 471 (p.18).\n',
     '## Verwerkte batches\n', '| Batch | Bron | Artikels | Signalen | Status |', '|---|---|---|---|---|']
for b in sorted(B.values(), key=lambda b: b['datum']):
    V.append(f"| {b['pub']} {b['nr']} | {b['kanaal']} | {b['artikels']} | {b['signalen']} | {'volledig gelezen (24 p.)' if b['pub']=='Retail Focus' else 'enkel titels'} |")
V += ['', '## Retail Focus 2026 – kalender en dekking\n', '| Datum | Nummer | Status |', '|---|---|---|']
for d, n in cal:
    st = 'verwerkt' if str(n) == '471' else ('nog te verschijnen' if (d[3:], d[:2]) > ('11', '30') else 'niet beschikbaar – pdf nodig')
    V.append(f"| {d}-2026 | RF {n} | {st} |")
V += ['', 'Expertise News (E709–E728) en Square Info (S419–S438) verschijnen op dezelfde data; daarvan is niets beschikbaar.\n',
      '## Hervattingspunten\n',
      '1. **Volgende batch:** Retail Focus 472, 473 en 474 (15/10, 29/10, 19/11) – vragen aan De Vlier of als pdf in de map Downloads zetten. Daarna 457–470 (archief 2026).',
      '2. **Retail Weekly 6/10:** de 10 artikels zijn enkel als titel opgenomen; zodra de pdf van RF 472 binnen is, worden ze daarmee aangevuld (dezelfde sleutel, geen dubbels).',
      '3. **Werkwijze per batch:** pdf lezen → `src/en/<nummer>.json` (artikels + signalen) → `python3 src/en_import.py index.html` → `python3 src/inject_en.py index.html` → `python3 src/en_report.py`. Herhaalbaar: bestaande signalen worden bijgewerkt, niet verdubbeld.',
      '4. **Na te kijken in de tracker:** signalen met de markering “na te kijken” (o.a. vertrek Aldi in Ham – afgeleid uit een titel).',
      '5. **Volledige dekking** kan pas gemeld worden als (a) expertisenews.be toegelaten is in de instellingen en het archief per categorie/jaar doorlopen is, of (b) alle pdf’s van de jaargangen aangeleverd zijn.',
      '', '## Auteursrecht\n', 'De nieuwsbrieven vermelden dat kopiëren of delen buiten de vestiging of het bedrijf van de abonnee niet is toegelaten (© Expertise BV). '
      'De bronnen kwamen via De Vlier binnen; de kennisbank parafraseert feiten voor intern RYXX-gebruik en neemt geen volledige teksten over.\n']
open(os.path.join(OUT, 'ExpertiseNews_Voortgang.md'), 'w', encoding='utf-8').write('\n'.join(V) + '\n')
print('ok', OUT)
