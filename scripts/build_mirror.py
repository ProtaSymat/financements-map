import csv
import os
import time
import json
import re
import shutil
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path(os.environ.get("DATA_CACHE") or ROOT / "scripts" / "cache")
CACHE = (CACHE if CACHE.is_absolute() else ROOT / CACHE) / "mirror"
MAX_AGE = float(os.environ.get("DATA_MAX_AGE_DAYS") or 7) * 86400
OUT = ROOT / "public" / "data" / "tab"
TABULAR = "https://tabular-api.data.gouv.fr/api/resources"
FONDS_VERT = "https://www.data.gouv.fr/api/1/datasets/fonds-vert-liste-des-projets-subventionnes/"

STATIC = [
    ("bd069434-e9da-4667-8152-f63a64d0945d", ["unite_patrimoniale_concernee_code_commune", "beneficiaire_code_commune"], "commune"),
    ("4b798b56-c1d4-4ad4-8395-cf7709d817bf", ["code_insee"], "commune"),
    ("74e3474f-c954-43c8-814d-d1efa49f08fd", ["CODE_DEPARTEMENT"], "dep"),
    ("c8c69ede-3ecf-42f8-81c6-b72759be00fa", ["Code Officiel Commune"], "commune"),
    ("127e8bb8-ffa8-477e-ad5b-6e3459d672f8", ["com_code"], "commune"),
    ("5495bf49-8682-4341-9103-3ddee93e7c41", ["Dep"], "dep"),
]

KEEP = {
    "bd069434-e9da-4667-8152-f63a64d0945d": [
        "__id", "activite_libelle_long", "annee", "beneficiaire_code_commune", "beneficiaire_nom", "montant_engage",
        "programme_libelle", "type_fonctionnement_investissement", "unite_patrimoniale_concernee_appellation",
        "unite_patrimoniale_concernee_code_commune",
    ],
}
POSITIVE = {"bd069434-e9da-4667-8152-f63a64d0945d": "montant_engage"}

csv.field_size_limit(sys.maxsize)


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "financements-map-build"})
    with urllib.request.urlopen(req, timeout=600) as res:
        return res.read()


def get_json(url: str):
    return json.loads(get(url))


def department(value: str, kind: str) -> str | None:
    v = value.strip()
    if not v or v.lower() in ("nan", "none", "null"):
        return None
    if re.fullmatch(r"\d+\.0", v):
        v = v[:-2]
    if kind == "dep":
        v = v.upper()
        if re.fullmatch(r"\d", v):
            v = "0" + v
        return v if re.fullmatch(r"\d{2,3}|2A|2B", v) else None
    v = v.upper()
    if re.fullmatch(r"\d{4}", v):
        v = "0" + v
    if not re.fullmatch(r"(\d{2}|2A|2B)\d{3}", v):
        return None
    return v[:3] if v.startswith("97") else v[:2]


def convert(value: str, kind: str | None):
    if value == "":
        return None
    if kind == "int":
        try:
            return int(float(value))
        except ValueError:
            return value
    if kind == "float":
        try:
            return float(value)
        except ValueError:
            return value
    return value


def mirror(resource: str, by: list[str], kind: str) -> dict | None:
    CACHE.mkdir(parents=True, exist_ok=True)
    try:
        profile = get_json(f"{TABULAR}/{resource}/profile/")["profile"]
    except Exception as e:
        print(f"  {resource}: profil indisponible ({e})")
        return None
    header = profile.get("header") or []
    missing = [c for c in by if c not in header]
    if missing:
        print(f"  {resource}: colonnes absentes {missing}")
        return None
    types = {c: (profile.get("columns", {}).get(c) or {}).get("python_type") for c in header}
    types["__id"] = "int"
    file = CACHE / f"{resource}.csv"
    raw = CACHE / f"{resource}.raw"
    for old in (file, raw):
        if old.exists() and time.time() - old.stat().st_mtime > MAX_AGE:
            old.unlink()
    if not file.exists() and not raw.exists():
        try:
            file.write_bytes(get(f"{TABULAR}/{resource}/data/csv/"))
        except urllib.error.HTTPError:
            raw.write_bytes(get(f"https://www.data.gouv.fr/api/1/datasets/r/{resource}"))
    shards: dict[str, list] = {}
    count = 0
    if file.exists():
        source = file.open(encoding="utf-8", newline="")
        reader = csv.reader(source)
        next(reader)
        cols = ["__id", *header]
        numbered = False
    else:
        source = raw.open(encoding=profile.get("encoding") or "utf-8", errors="replace", newline="")
        reader = csv.reader(source, delimiter=profile.get("separator") or ",")
        for _ in range(int(profile.get("header_row_idx") or 0) + 1):
            next(reader)
        cols = ["__id", *header]
        numbered = True
    index = {c: i for i, c in enumerate(cols)}
    kept = KEEP.get(resource, cols)
    with source:
        for line, row in enumerate(reader, start=1):
            if numbered:
                row = [str(line), *row]
            if len(row) != len(cols):
                continue
            deps = {department(row[index[c]], kind) for c in by}
            deps.discard(None)
            if not deps:
                continue
            positive = POSITIVE.get(resource)
            if positive:
                amount = convert(row[index[positive]], "float")
                if not isinstance(amount, float) or amount <= 0:
                    continue
            values = [convert(row[index[c]], types.get(c)) for c in kept]
            for d in deps:
                shards.setdefault(d, []).append(values)
            count += 1
    target = OUT / resource
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    for d, rows in shards.items():
        (target / f"{d}.json").write_text(json.dumps({"cols": kept, "rows": rows}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = sum(p.stat().st_size for p in target.iterdir())
    print(f"  {resource}: {count} lignes, {len(shards)} départements, {size / 1e6:.1f} Mo")
    return {"by": by, "kind": kind, "deps": sorted(shards)}


def fonds_vert() -> list[dict]:
    d = get_json(FONDS_VERT)
    out = []
    for r in d["resources"]:
        if r.get("format") != "csv" or not re.match(r"^fonds-vert", r.get("title", ""), re.I):
            continue
        year = re.search(r"20\d\d", r["title"])
        if not year:
            continue
        out.append({"id": r["id"], "year": int(year.group(0))})
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    resources: dict[str, dict] = {}
    jobs = list(STATIC)
    files = fonds_vert()
    jobs += [(f["id"], ["code_commune"], "commune") for f in files]
    with ThreadPoolExecutor(max_workers=4) as pool:
        def safe(job):
            try:
                return mirror(*job)
            except Exception as e:
                print(f"  {job[0]}: échec ({e})")
                return None

        for (resource, _, _), result in zip(jobs, pool.map(safe, jobs)):
            if result:
                resources[resource] = result
    usable = [f for f in files if f["id"] in resources]
    for old in OUT.iterdir():
        if old.is_dir() and old.name not in resources:
            shutil.rmtree(old)
    index = {"built": date.today().isoformat(), "resources": resources, "fondsvert": usable}
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(resources)} ressources préchargées")


if __name__ == "__main__":
    main()
