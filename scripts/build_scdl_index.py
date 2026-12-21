import json
import os
import sys
import time
import urllib.parse
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://www.data.gouv.fr/api/1/datasets/"
TABULAR = "https://tabular-api.data.gouv.fr/api/resources/"
def cache_path(*parts):
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    base = os.environ.get("DATA_CACHE") or os.path.join(root, "scripts", "cache")
    if not os.path.isabs(base):
        base = os.path.join(root, base)
    return os.path.join(base, *parts)


def fresh(path):
    days = float(os.environ.get("DATA_MAX_AGE_DAYS") or 7)
    return os.path.exists(path) and time.time() - os.path.getmtime(path) < days * 86400


OUT = cache_path("scdl-index.json")
KEYS = {
    "id": ["idAttribuant", "IdAttribuant", "idattribuant", "id_attribuant"],
    "name": ["nomAttribuant", "NomAttribuant", "nomattribuant", "nom_attribuant"],
}


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "financements-map"}), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == 3:
                print("fail", url, e, file=sys.stderr)
                return None
            time.sleep(2 * (attempt + 1))
        except Exception as e:
            if attempt == 3:
                print("fail", url, e, file=sys.stderr)
                return None
            time.sleep(2 * (attempt + 1))


def pick(row, names):
    for n in names:
        if row.get(n) not in (None, ""):
            return str(row[n])
    return None


QUERIES = [{"schema": "scdl/subventions"}, {"q": "subventions"}, {"q": "conventions de subvention"}, {"q": "aides attribuées"}]
AMOUNT = ["montant", "Montant", "MtSubv", "montant_subvention", "montantSubvention"]
BENEFICIARY = ["nomBeneficiaire", "NomBeneficiaire", "nombeneficiaire", "LibOrgaBenef", "nom_beneficiaire", "beneficiaire"]


def datasets():
    seen = set()
    for query in QUERIES:
        page = 1
        while True:
            d = get(API + "?" + urllib.parse.urlencode({**query, "page_size": 100, "page": page}))
            if not d:
                break
            for ds in d["data"]:
                if ds["id"] not in seen:
                    seen.add(ds["id"])
                    yield ds
            if not d.get("next_page"):
                break
            page += 1


def inspect(ds, res):
    schema = (res.get("schema") or {}).get("name")
    if schema and schema != "scdl/subventions":
        return None
    if (res.get("format") or "").lower() not in ("csv", "xlsx", "xls", ""):
        return None
    if not (res.get("extras") or {}).get("analysis:parsing:finished_at"):
        return None
    data = get(TABULAR + res["id"] + "/data/?page_size=5")
    if not data or not data.get("data"):
        return None
    columns = list(data["data"][0].keys())
    row = data["data"][0]
    attribuant = pick(row, KEYS["id"])
    if not attribuant or not pick(row, AMOUNT) and not any(c.lower().startswith("montant") for c in columns):
        return None
    if not pick(row, BENEFICIARY) and not any("benef" in c.lower() for c in columns):
        return None
    return {
        "resource": res["id"],
        "siren": attribuant.replace(" ", "")[:9],
        "name": pick(row, KEYS["name"]) or (ds.get("organization") or {}).get("name"),
        "rows": data["meta"]["total"],
        "title": res.get("title") or ds["title"],
        "updated": (res.get("last_modified") or "")[:10],
        "columns": [c for c in columns if c != "__id"],
        "page": ds.get("page"),
    }


def main():
    if "--force" not in sys.argv and fresh(OUT):
        print("index récent conservé", file=sys.stderr)
        return
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    jobs = [(ds, res) for ds in datasets() for res in ds["resources"]]
    print("resources to check", len(jobs), file=sys.stderr)
    with ThreadPoolExecutor(12) as pool:
        out = [r for r in pool.map(lambda j: inspect(*j), jobs) if r]
    out.sort(key=lambda r: (r["siren"], r["updated"]))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("resources", len(out), "attribuants", len({r["siren"] for r in out}))


if __name__ == "__main__":
    main()
