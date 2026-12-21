import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, "..", "public", "data", "subventions")
TABULAR = "https://tabular-api.data.gouv.fr/api/resources/"
ENTREPRISES = "https://recherche-entreprises.api.gouv.fr/search"
GEO = "https://geo.api.gouv.fr"
LIVE = {"233500016", "200053403", "234500023", "180020026"}
NATIONAL = {"180092561", "120036017", "130025265", "130030190"}
EPCI = {"7343", "7344", "7345", "7346", "7347", "7348", "7353", "7354", "7355", "7356"}
MAX_AMOUNT = 200_000_000

COLUMNS = {
    "title": ["objet", "objetsubvention", "libelleobjet", "intitule", "libelleprojet", "objetdelasubvention"],
    "beneficiary": ["nombeneficiaire", "liborgabenef", "beneficiaire", "raisonsociale", "nomdubeneficiaire"],
    "amount": ["montant", "mtsubv", "montantsubvention", "montantattribue", "montantvote", "montantaccorde"],
    "date": ["dateconvention", "datedecision", "datedeliberation", "datevote"],
    "year": ["annee", "exercice", "anneebudgetaire"],
}


def get(url, tries=4):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "financements-map"}), timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(3 * (attempt + 1))
                continue
            print("fail", e.code, url, file=sys.stderr)
            return None
        except Exception as e:
            if attempt == tries - 1:
                print("fail", e, url, file=sys.stderr)
                return None
            time.sleep(3 * (attempt + 1))
    return None


def key(s):
    s = unicodedata.normalize("NFD", s)
    return re.sub(r"[^a-z]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())


def column(columns, role):
    by = {key(c): c for c in columns}
    for name in COLUMNS[role]:
        if name in by:
            return by[name]
    if role == "amount":
        return next((c for c in columns if key(c).startswith("montant")), None)
    if role == "beneficiary":
        return next((c for c in columns if "benef" in key(c) and not key(c).startswith("id")), None)
    return None


def text(v):
    return "" if v is None else re.sub(r"\s+", " ", str(v)).strip()


def amount_of(v):
    if isinstance(v, (int, float)):
        return float(v)
    s = text(v).replace("\u202f", "").replace(" ", "").replace("€", "")
    if re.match(r"^-?\d{1,3}(\.\d{3})+(,\d+)?$", s):
        s = s.replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def date_of(v):
    d = raw_date(v)
    return d if d and 1995 <= int(d[:4]) <= 2035 else ""


def raw_date(v):
    s = text(v)
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return s[:10]
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    m = re.match(r"^(\d{4})$", s)
    return s if m else ""


def cache_path(*parts):
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    base = os.environ.get("DATA_CACHE") or os.path.join(root, "scripts", "cache")
    if not os.path.isabs(base):
        base = os.path.join(root, base)
    return os.path.join(base, *parts)


def fresh(path):
    days = float(os.environ.get("DATA_MAX_AGE_DAYS") or 7)
    return os.path.exists(path) and time.time() - os.path.getmtime(path) < days * 86400


INDEX = cache_path("scdl-index.json")
CACHE = cache_path("rows")


def rows_of(resource, columns):
    amount = column(columns, "amount")
    if not amount:
        return []
    cached = os.path.join(CACHE, resource + ".json")
    if fresh(cached):
        return json.load(open(cached))
    out = []
    url = TABULAR + resource + "/data/?" + urllib.parse.urlencode({"page_size": 200, amount + "__isnotnull": ""})
    while url:
        page = get(url)
        if not page:
            break
        out.extend(page.get("data") or [])
        url = (page.get("links") or {}).get("next")
    else:
        os.makedirs(CACHE, exist_ok=True)
        with open(cached, "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False)
    return out


FIXES = {"departementdilleetvlaine": "223500018", "communederoscoff": "212902399", "villedechelles": "217701085", "syndicatdestransportsdiledefrance": "287500078", "villedesaintave": "215602061"}


def lookup(q):
    d = get(ENTREPRISES + "?" + urllib.parse.urlencode({"q": q, "page_size": 1}))
    time.sleep(0.3)
    return (d or {}).get("results") or []


def funder_identity(siren, name):
    siren = FIXES.get(key(name), siren)
    found = lookup(siren) if re.fullmatch(r"\d{9}", siren) else []
    if not found and name:
        found = lookup(name)
    if not found:
        return None
    r = found[0]
    siege = r.get("siege") or {}
    ct = (r.get("complements") or {}).get("collectivite_territoriale") or {}
    nature = str(r.get("nature_juridique") or "")
    out = {"siren": r["siren"], "official": r.get("nom_complet"), "nature": nature, "commune": siege.get("commune"), "departement": siege.get("departement"), "region": siege.get("region")}
    if r["siren"] in NATIONAL:
        out["level"] = "national"
    elif nature == "7210":
        out["level"], out["code"] = "commune", ct.get("code_insee") or siege.get("commune")
    elif nature == "7220":
        out["level"], out["code"] = "departement", ct.get("code_insee") or siege.get("departement")
    elif nature in ("7229", "7225") and str(ct.get("code") or "").endswith("M"):
        members = get(f"{GEO}/epcis/{r['siren']}/communes?fields=code") or []
        out["level"], out["members"] = "epci", [m["code"] for m in members] or [siege.get("commune")]
    elif nature in ("7229", "7225") and str(ct.get("code") or "").endswith("D"):
        out["level"], out["code"] = "departement", ct.get("code_insee") or siege.get("departement")
    elif nature in ("7230", "7229", "7225"):
        out["level"], out["code"] = "region", siege.get("region")
    elif nature in EPCI:
        members = get(f"{GEO}/epcis/{r['siren']}/communes?fields=code") or []
        out["level"], out["members"] = "epci", [m["code"] for m in members] or [siege.get("commune")]
    else:
        out["level"], out["code"] = "region", siege.get("region")
    return out


def main():
    index = json.load(open(INDEX))
    funders = {}
    for res in index:
        k = res["siren"] if re.fullmatch(r"\d{9}", res["siren"]) else "name:" + key(res["name"] or "")
        funders.setdefault(k, {"siren": res["siren"], "name": res["name"], "resources": []})["resources"].append(res)

    with ThreadPoolExecutor(4) as pool:
        ids = list(pool.map(lambda f: funder_identity(f["siren"], f["name"] or ""), funders.values()))

    merged = {}
    for f, ident in zip(funders.values(), ids):
        if not ident:
            print("unresolved", f["name"], file=sys.stderr)
            continue
        if ident["siren"] in LIVE:
            continue
        m = merged.setdefault(ident["siren"], {**ident, "resources": []})
        m["resources"].extend(f["resources"])

    os.makedirs(OUT, exist_ok=True)
    manifest = []

    def build(f):
        seen = set()
        rows = []
        pages = set()
        for res in sorted(f["resources"], key=lambda r: r["updated"], reverse=True):
            cols = res["columns"]
            t, b, a, d, y = (column(cols, r) for r in ("title", "beneficiary", "amount", "date", "year"))
            named = re.search(r"(?<!\d)(20[0-3]\d)(?!\d)", res.get("title") or "")
            for row in rows_of(res["resource"], cols):
                amount = amount_of(row.get(a))
                if not (0 < amount <= MAX_AMOUNT):
                    continue
                title = text(row.get(t)) if t else ""
                benef = text(row.get(b)) if b else ""
                if not title and not benef:
                    continue
                date = date_of(row.get(d)) if d else ""
                if not date and y:
                    date = date_of(text(row.get(y))[:4])
                if not date and named:
                    date = named.group(1)
                k = (key(title), key(benef), round(amount), date[:4])
                if k in seen:
                    continue
                seen.add(k)
                rows.append([title, benef, round(amount, 2), date])
            if res.get("page"):
                pages.add(res["page"])
        if not rows:
            return None
        rows.sort(key=lambda r: r[3], reverse=True)
        with open(os.path.join(OUT, f["siren"] + ".json"), "w", encoding="utf-8") as fh:
            json.dump(rows, fh, ensure_ascii=False, separators=(",", ":"))
        years = sorted({r[3][:4] for r in rows if r[3]})
        entry = {"siren": f["siren"], "name": f["official"] or f["name"], "level": f["level"], "rows": len(rows), "from": years[0] if years else None, "to": years[-1] if years else None, "page": sorted(pages)[0] if pages else None}
        if f["level"] == "epci":
            entry["members"] = f["members"]
        elif f["level"] != "national":
            entry["code"] = f.get("code")
        print(len(rows), entry["name"], entry["level"], entry.get("code"), file=sys.stderr)
        return entry

    with ThreadPoolExecutor(6) as pool:
        manifest = [e for e in pool.map(build, merged.values()) if e]
    manifest.sort(key=lambda e: e["name"])
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, separators=(",", ":"))
    print("funders", len(manifest), "rows", sum(e["rows"] for e in manifest))


if __name__ == "__main__":
    main()
