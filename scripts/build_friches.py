import json
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from xml.etree import ElementTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "friches.json")
WXS = "https://ogc.geo-ide.developpement-durable.gouv.fr/wxs"
UA = "Mozilla/5.0 (compatible; financements-map; carte citoyenne des financements publics)"

LAYERS = [
    {
        "map": "/opt/data/stack/mapfiles/1.4/org_3954051/1bfccf26-0406-449b-b85d-71a75ff11ea6.internet.map",
        "layer": "ms:L_LAUREAT_FOND_FRICHE_S_R11",
        "label": "Île-de-France",
        "page": "https://www.data.gouv.fr/datasets/projets-laureats-pour-le-recyclage-foncier-des-friches-en-ile-de-france-1",
    },
    {
        "map": "/opt/data/stack/mapfiles/1.4/org_37966/69928942-832d-4fc2-a4de-d3cc1d46b18d.internet.map",
        "layer": "ms:L_LAUREAT_FOND_FRICHE_P_013",
        "label": "Bouches-du-Rhône",
        "page": "https://www.data.gouv.fr/datasets/laureats-pour-le-recyclage-foncier-des-friches-dans-les-bouches-du-rhone",
    },
]

GML = "http://www.opengis.net/gml"


def fold(s):
    return unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def money(v):
    s = re.sub(r"[^\d,.\-]", "", str(v or "")).replace(",", ".")
    if s.count(".") > 1:
        s = s.replace(".", "", s.count(".") - 1)
    try:
        return float(s)
    except ValueError:
        return 0.0


def pick(attrs, *patterns, exclude=None):
    for pattern in patterns:
        for key, value in attrs.items():
            k = fold(key)
            if re.search(pattern, k) and not (exclude and re.search(exclude, k)) and str(value).strip():
                return str(value).strip()
    return ""


def features(xml):
    root = ElementTree.fromstring(xml)
    for member in root.iter():
        if not (member.tag.endswith("featureMember") or member.tag.endswith("featureMembers")):
            continue
        for feature in list(member):
            attrs = {}
            coords = []
            for child in feature:
                name = child.tag.split("}")[-1]
                positions = [e.text for e in child.iter() if e.tag in (f"{{{GML}}}pos", f"{{{GML}}}posList", f"{{{GML}}}coordinates") and e.text]
                if positions:
                    for text in positions:
                        numbers = [float(n) for n in re.split(r"[\s,]+", text.strip()) if n]
                        coords.extend(zip(numbers[0::2], numbers[1::2]))
                elif len(child) == 0:
                    attrs[name] = (child.text or "").strip()
            yield attrs, coords


def layer_rows(spec):
    query = urllib.parse.urlencode({
        "map": spec["map"],
        "SERVICE": "WFS",
        "VERSION": "1.1.0",
        "REQUEST": "GetFeature",
        "TYPENAME": spec["layer"],
        "SRSNAME": "EPSG:4326",
    })
    xml = get(f"{WXS}?{query}")
    if not xml.strip():
        raise RuntimeError("réponse vide")
    rows = []
    for attrs, coords in features(xml):
        if not coords:
            continue
        a = [c[0] for c in coords]
        b = [c[1] for c in coords]
        lat, lng = sum(a) / len(a), sum(b) / len(b)
        if abs(lat) > 90 or (40 < lng < 52 and -6 < lat < 10):
            lat, lng = lng, lat
        insee = re.sub(r"\D", "", pick(attrs, r"insee", r"code.?com", r"cog"))[:5]
        title = pick(attrs, r"nom.?projet", r"intitule", r"libelle", r"projet", r"nom.?site", r"^nom")
        who = pick(attrs, r"porteur", r"maitre.?ouvrage", r"beneficiaire", r"laureat", r"structure", exclude=r"date")
        amount = money(pick(attrs, r"montant.*(subv|aide|fonds|friche|etat)", r"subvention", r"aide", r"montant", exclude=r"cout|total|operation"))
        cost = money(pick(attrs, r"cout", r"montant.*(total|operation|projet)"))
        year = re.search(r"20[12]\d", pick(attrs, r"annee", r"edition", r"aap", r"date", r"millesime") or "")
        commune = pick(attrs, r"^commune", r"nom.?com")
        rows.append([
            round(lat, 6),
            round(lng, 6),
            insee if len(insee) == 5 else "",
            title or (f"Recyclage d'une friche à {commune}" if commune else "Recyclage d'une friche"),
            who,
            round(amount, 2) if amount > 0 else None,
            round(cost, 2) if cost > amount else None,
            int(year.group(0)) if year else None,
            spec["label"],
            spec["page"],
        ])
    return rows


def main():
    rows = []
    failed = []
    for spec in LAYERS:
        try:
            found = layer_rows(spec)
            print(f"  {spec['label']}: {len(found)} lauréats", flush=True)
            rows.extend(found)
        except Exception as e:
            failed.append(spec["label"])
            print(f"  {spec['label']}: indisponible ({e})", flush=True)
    if failed and os.path.exists(OUT):
        previous = json.load(open(OUT, encoding="utf-8"))
        rows.extend(r for r in previous if r[8] in failed)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(rows)} lauréats du Fonds friches")
    if failed and not rows:
        sys.exit(1)


if __name__ == "__main__":
    main()
