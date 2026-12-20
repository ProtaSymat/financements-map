import json
import os
import re
import urllib.request

HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, "..", "public", "data", "monde")
AFD = "https://tabular-api.data.gouv.fr/api/resources/a372175b-db75-4719-87cd-76eed3c92ad1/data/?page_size=200"
AFD_PAGE = "https://www.data.gouv.fr/fr/datasets/les-projets-de-lafd/"
WORLD = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson"


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "financements-map"}), timeout=120) as r:
        return json.load(r)


def text(v):
    return "" if v is None else re.sub(r"\s+", " ", str(v).replace("\u00bf", "'")).strip()


def first_line(v):
    return text(str(v or "").split("\n")[0])


def year_of(r):
    for k in ("Min année de signature", "annees"):
        m = re.search(r"(19|20)\d\d", str(r.get(k) or ""))
        if m:
            return int(m.group(0))
    m = re.search(r"(19|20)\d\d", str(r.get("date d'octroi") or ""))
    return int(m.group(0)) if m else None


def afd():
    rows, url = [], AFD
    while url:
        d = get(url)
        rows += d["data"]
        url = d["links"].get("next")
    out = []
    for r in rows:
        amount = float(r.get("total transaction") or 0)
        if amount <= 0:
            continue
        codes = [c.strip() for c in str(r.get("Code pays") or "XX").split(",") if c.strip()] or ["XX"]
        shares = []
        for v in str(r.get("Pourcentage pays") or "").split("\n"):
            try:
                shares.append(float(v))
            except ValueError:
                pass
        if len(codes) == 1:
            shares = [100.0]
        elif len(shares) < len(codes) or sum(shares[: len(codes)]) <= 0:
            shares = [100.0 / len(codes)] * len(codes)
        shares = shares[: len(codes)]
        total = sum(shares)
        base = {
            "id": r["ID projet"],
            "title": text(r.get("Titre du projet")),
            "text": text(r.get("Description du projet"))[:600],
            "sector": text(r.get("Sous CICID") or r.get("Description") or ""),
            "detail": text(r.get("Description") or ""),
            "kind": first_line(r.get("Groupe de produit")),
            "total": round(amount),
            "year": year_of(r),
            "end": text(r.get("Date d’achèvement opérationnel"))[:10] or None,
            "status": text(r.get("Etat du projet")),
            "beneficiary": text(r.get("Béneficiaire")) or None,
            "with": codes if len(codes) > 1 else None,
        }
        for code, share in zip(codes, shares):
            if share <= 0:
                continue
            out.append({**base, "country": code, "countryName": text(r.get("Pays.1") or r.get("Pays") or "") if len(codes) == 1 else "", "amount": round(amount * share / total)})
    out.sort(key=lambda p: -p["amount"])
    return out


def rnd(rings):
    return [[[round(x, 2), round(y, 2)] for x, y in ring] for ring in rings]


def world():
    geo = get(WORLD)
    out = []
    for f in geo["features"]:
        p = f["properties"]
        code = p.get("ISO_A2_EH") if p.get("ISO_A2_EH") not in (None, "-99") else p.get("ISO_A2")
        if not code or code == "-99":
            continue
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        out.append({"code": code, "name": p.get("NAME_FR") or p.get("NAME"), "polygons": [rnd(poly) for poly in polys]})
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    projects = afd()
    with open(os.path.join(OUT, "afd.json"), "w", encoding="utf-8") as fh:
        json.dump({"source": AFD_PAGE, "projects": projects}, fh, ensure_ascii=False, separators=(",", ":"))
    countries = world()
    with open(os.path.join(OUT, "pays.json"), "w", encoding="utf-8") as fh:
        json.dump(countries, fh, ensure_ascii=False, separators=(",", ":"))
    print("projects", len(projects), "countries", len(countries))


if __name__ == "__main__":
    main()
