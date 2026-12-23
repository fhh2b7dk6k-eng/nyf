"""Zet de CBS-kaart van Nederland om naar omtrek.svg: een klein bestand met weinig punten.

Draaien (gewoon Python 3, geen pakketten), vanuit code/teken-nederland/:
    python3 tools/maak-omtrek.py --test
    python3 tools/maak-omtrek.py tools/landsdeel.json omtrek.svg index.html

Het laatste bestand is optioneel: daarin worden de paden tussen de twee omtrek-regels vervangen.
Zo staat de omtrek ook in de pagina zelf, en dat werkt zonder JavaScript.

Bron: CBS-gebiedsindelingen 2025 via PDOK, laag landsdeel_gegeneraliseerd (CC BY 4.0).
Coördinaten: Rijksdriehoekstelsel, dus gewoon meters. Een kaartprojectie is niet nodig.

Wat er gebeurt:
1. De kaart heeft vier landsdelen. Een lijntje dat in twee landsdelen voorkomt, is een binnengrens.
   Die laten we weg; wat overblijft rijgen we aan elkaar tot gesloten ringen.
2. Per ring: land of water? Ligt hij binnen een oneven aantal andere ringen, dan is het water.
3. Douglas-Peucker haalt punten weg die je toch niet ziet.
4. Meters worden SVG-eenheden, met de y-as omgedraaid.
"""

import json
import math
import sys
from collections import Counter, defaultdict

TOLERANTIE = 300        # meter: zoveel mag de lijn hooguit afwijken (aanname, speel hiermee)
EENHEID = 100           # 1 SVG-eenheid = 100 meter
MARGE = 50              # SVG-eenheden rondom, zodat de rand niet tegen de zijkant plakt
HOOFDLAND = 500e6       # m²: alles hierboven telt mee (grootste ring + Zeeuws-Vlaanderen)
WADDEN_VANAF = 550_000  # noordelijker dan deze y (meter) ligt het los land bij de Wadden
MIN_WADDEN = 1e6        # m²: kleinere zandplaten laten we weg
MIN_WATER = 5e6         # m²: kleiner water laten we weg


# ---------- Douglas-Peucker ----------

def afstand(p, a, b):
    """Hoe ver ligt punt p van de rechte lijn door a en b? Elk punt is (x, y)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    # Boven de streep: de oppervlakte van het parallellogram met zijden a-b en a-p.
    # Oppervlakte = basis x hoogte, dus delen door de basis geeft de hoogte: de afstand.
    return abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / math.hypot(dx, dy)


def vereenvoudig(punten, tolerantie):
    """Douglas-Peucker: geef een kortere lijst terug, met hetzelfde begin- en eindpunt."""
    if len(punten) < 3:
        return punten  # niets tussen begin en eind

    begin, eind = punten[0], punten[-1]
    afstanden = [afstand(p, begin, eind) for p in punten[1:-1]]
    verste = max(afstanden)
    if verste <= tolerantie:
        return [begin, eind]

    knip = afstanden.index(verste) + 1  # + 1: de lijst met afstanden slaat het beginpunt over
    links = vereenvoudig(punten[:knip + 1], tolerantie)
    rechts = vereenvoudig(punten[knip:], tolerantie)
    return links[:-1] + rechts  # het knippunt zit in allebei, dus één keer weglaten


# ---------- Van kaart naar ringen ----------

def vereenvoudig_ring(ring, tolerantie):
    """Een ring heeft geen begin en eind, en Douglas-Peucker heeft die wel nodig.
    Daarom knippen we hem in twee lijnen: van het eerste punt naar het verste punt, en terug."""
    ver = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    heen = vereenvoudig(ring[:ver + 1], tolerantie)
    terug = vereenvoudig(ring[ver:] + ring[:1], tolerantie)
    return heen[:-1] + terug[:-1]  # de knippunten staan anders dubbel


def lees_ringen(pad):
    """Alle ringen uit de GeoJSON. In GeoJSON is het laatste punt gelijk aan het eerste."""
    kaart = json.load(open(pad, encoding='utf-8'))
    for gebied in kaart['features']:
        vorm = gebied['geometry']
        vlakken = vorm['coordinates'] if vorm['type'] == 'MultiPolygon' else [vorm['coordinates']]
        for vlak in vlakken:
            for ring in vlak:
                yield [(p[0], p[1]) for p in ring]


def buitenranden(ringen):
    """Laat elk lijntje weg dat twee keer voorkomt en rijg de rest aan elkaar."""
    lijntjes = [(a, b) for ring in ringen for a, b in zip(ring, ring[1:]) if a != b]
    # frozenset: het buurlandsdeel loopt dezelfde grens de andere kant op, dus richting telt niet
    aantal = Counter(frozenset(lijntje) for lijntje in lijntjes)
    volgende = defaultdict(list)
    for a, b in lijntjes:
        if aantal[frozenset((a, b))] == 1:
            volgende[a].append(b)

    randen = []
    while volgende:
        start = punt = next(iter(volgende))
        rand = []
        while True:
            rand.append(punt)
            verder = volgende[punt].pop()
            if not volgende[punt]:
                del volgende[punt]
            punt = verder
            if punt == start:
                break
        randen.append(rand)
    return randen


def lijnstukken(ring):
    return zip(ring, ring[1:] + ring[:1])


def oppervlakte(ring):
    """Schoenveterformule, zoals area() in flag-builder/tools/make-map.py."""
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in lijnstukken(ring))) / 2


def ligt_in(punt, ring):
    """Trek een lijn vanaf het punt naar rechts. Kruist die de ring een oneven aantal keer,
    dan ligt het punt erbinnen."""
    x, y = punt
    binnen = False
    for (x1, y1), (x2, y2) in lijnstukken(ring):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            binnen = not binnen
    return binnen


def sorteer(randen):
    """Verdeel de ringen over land, wadden en water. Kleine stukjes vallen weg."""
    groepen = {'land': [], 'wadden': [], 'water': []}
    for rand in randen:
        (x1, y1), (x2, y2) = rand[:2]
        proef = ((x1 + x2) / 2, (y1 + y2) / 2)  # midden van een lijntje: ligt nooit op een hoekpunt
        diepte = sum(ligt_in(proef, ander) for ander in randen if ander is not rand)
        groot = oppervlakte(rand)
        if diepte % 2 == 1:
            if groot >= MIN_WATER:
                groepen['water'].append(rand)
        elif diepte == 0 and groot >= HOOFDLAND:
            groepen['land'].append(rand)
        elif diepte == 0 and groot >= MIN_WADDEN and min(y for _, y in rand) > WADDEN_VANAF:
            groepen['wadden'].append(rand)
    return groepen


def maak_svg(groepen):
    alles = [p for ringen in groepen.values() for ring in ringen for p in ring]
    links, boven = min(x for x, _ in alles), max(y for _, y in alles)
    breed = round((max(x for x, _ in alles) - links) / EENHEID) + 2 * MARGE
    hoog = round((boven - min(y for _, y in alles)) / EENHEID) + 2 * MARGE

    def pad(ringen):
        d = ''
        for ring in ringen:
            # y omdraaien: op de kaart is omhoog meer, in een SVG is omhoog minder
            punten = [(round((x - links) / EENHEID) + MARGE, round((boven - y) / EENHEID) + MARGE)
                      for x, y in ring]
            d += 'M' + 'L'.join(f'{x} {y}' for x, y in punten) + 'Z'
        return d

    # Kleuren: --achtergrond en --inkt uit speelbord.css
    paden = '\n'.join(f'  <path id="{naam}" d="{pad(ringen)}"/>' for naam, ringen in groepen.items())
    return paden, f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {breed} {hoog}" fill="#fff6e0" stroke="#1a1a1a" stroke-width="8" stroke-linejoin="round">
  <title>Omtrek van Nederland</title>
  <desc>Bron: CBS-gebiedsindelingen 2025 via PDOK, CC BY 4.0. Vereenvoudigd; zonder Caribisch Nederland.</desc>
{paden}
</svg>
'''


def test():
    """Kleine gevallen waarvan je het antwoord zelf kunt narekenen."""
    gevallen = [
        ('afstand tot een liggende lijn', afstand((5, 3), (0, 0), (10, 0)), 3),
        ('afstand, punt aan de andere kant', afstand((5, -3), (0, 0), (10, 0)), 3),
        ('afstand tot een schuine lijn', round(afstand((0, 10), (0, 0), (10, 10)), 3), 7.071),
        ('twee punten blijven staan', vereenvoudig([(0, 0), (10, 0)], 1), [(0, 0), (10, 0)]),
        ('punten op een rechte lijn verdwijnen',
         vereenvoudig([(0, 0), (3, 0), (7, 0), (10, 0)], 1), [(0, 0), (10, 0)]),
        ('een kleine hobbel verdwijnt',
         vereenvoudig([(0, 0), (5, 0.5), (10, 0)], 1), [(0, 0), (10, 0)]),
        ('een grote hobbel blijft',
         vereenvoudig([(0, 0), (5, 4), (10, 0)], 1), [(0, 0), (5, 4), (10, 0)]),
        ('beide kanten van de knip worden bekeken',
         vereenvoudig([(0, 0), (2, 3), (5, 9), (8, 0), (10, 0)], 1),
         [(0, 0), (5, 9), (8, 0), (10, 0)]),
    ]
    fout = 0
    for naam, kreeg, verwacht in gevallen:
        goed = kreeg == verwacht
        fout += not goed
        print('goed' if goed else 'FOUT', '-', naam, '' if goed else f'(kreeg {kreeg}, verwacht {verwacht})')
    print(f'\n{len(gevallen) - fout} van de {len(gevallen)} goed')
    return 1 if fout else 0


def zet_in_pagina(pagina, paden):
    begin, eind = '<!-- omtrek: gemaakt door tools/maak-omtrek.py -->', '<!-- einde omtrek -->'
    html = open(pagina, encoding='utf-8').read()
    voor, rest = html.split(begin)
    _, na = rest.split(eind)
    with open(pagina, 'w', encoding='utf-8') as bestand:
        bestand.write(f'{voor}{begin}\n{paden}\n{eind}{na}')


def main(bron, doel, pagina=None):
    groepen = sorteer(buitenranden(lees_ringen(bron)))
    klein = {naam: [vereenvoudig_ring(r, TOLERANTIE) for r in ringen] for naam, ringen in groepen.items()}
    for naam in groepen:
        voor, na = (sum(len(r) for r in g[naam]) for g in (groepen, klein))
        km2 = [sum(oppervlakte(r) for r in g[naam]) / 1e6 for g in (groepen, klein)]
        print(f'{naam:7} {len(groepen[naam]):3} ringen  {voor:5} -> {na:5} punten  '
              f'{km2[0]:8.0f} -> {km2[1]:8.0f} km²')
    paden, svg = maak_svg(klein)
    with open(doel, 'w', encoding='utf-8') as bestand:
        bestand.write(svg)
    print(f'{doel}: {len(svg.encode()) / 1000:.1f} kB')
    if pagina:
        zet_in_pagina(pagina, paden)
        print(f'{pagina}: paden bijgewerkt')


if __name__ == '__main__':
    if sys.argv[1:] == ['--test']:
        sys.exit(test())
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    main(*sys.argv[1:])
