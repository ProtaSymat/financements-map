import csv
import io
import json
import os
import re
import urllib.request

HERE = os.path.dirname(__file__)
URL = "https://www.data.gouv.fr/fr/datasets/r/2bf12414-a7bd-4f4c-bd17-67e5917bea66"
OUT = os.path.join(HERE, "..", "public", "data", "relance2009.json")


def amount(v):
    s = re.sub(r"[^\d,]", "", v or "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def main():
    raw = urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "financements-map"}), timeout=120).read().decode("cp1252", errors="replace")
    rows = list(csv.reader(io.StringIO(raw), delimiter=";"))
    out = []
    for r in rows[2:]:
        if len(r) < 9:
            continue
        dept = r[5].strip()
        if not dept:
            continue
        dept = dept.zfill(2) if dept.isdigit() and len(dept) < 3 else dept.upper()
        value = amount(r[7]) or amount(r[8]) + amount(r[9] if len(r) > 9 else "")
        if value <= 0 or not r[6].strip():
            continue
        out.append([dept, r[3].strip(), re.sub(r"\s+", " ", r[6]).strip(), round(value)])
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("rows", len(out))


if __name__ == "__main__":
    main()
