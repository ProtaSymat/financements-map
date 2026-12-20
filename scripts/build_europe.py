import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

API = "https://kohesio.ec.europa.eu/api/projects"
FRANCE = "https://linkedopendata.eu/entity/Q20"
PAGE = 1000
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "data", "europe")


def fetch(offset):
    query = urllib.parse.urlencode({"language": "fr", "country": FRANCE, "limit": PAGE, "offset": offset})
    req = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": "financements-map-build"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                return json.load(res)
        except Exception as error:
            print(f"offset {offset}: {error}, nouvel essai", file=sys.stderr)
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"échec à l'offset {offset}")


def amount(values):
    for v in values or []:
        try:
            return round(float(str(v).replace(" ", "").replace(",", ".")))
        except ValueError:
            continue
    return 0


def year(values):
    for v in values or []:
        if v and v[:4].isdigit():
            return int(v[:4])
    return None


def point(values):
    for v in values or []:
        try:
            lng, lat = (float(x) for x in v.split(","))
        except ValueError:
            continue
        if -90 <= lat <= 90 and -180 <= lng <= 180:
            return lat, lng
    return None


def main():
    tiles = {}
    seen = set()
    offset = 0
    total = None
    while total is None or offset < total:
        page = fetch(offset)
        total = page.get("numberResults", 0)
        items = page.get("list", [])
        if not items:
            break
        for p in items:
            item = p.get("item")
            where = point(p.get("coordinates"))
            if not item or item in seen or not where:
                continue
            seen.add(item)
            lat, lng = where
            label = (p.get("labels") or p.get("originalLabels") or [""])[0].strip()
            row = [
                item,
                label[:240],
                amount(p.get("euBudgets")),
                amount(p.get("totalBudgets")),
                year(p.get("startTimes")),
                year(p.get("endTimes")),
                round(lat, 5),
                round(lng, 5),
                ",".join(p.get("objectiveIds") or []),
            ]
            key = f"{math.floor(lat)}_{math.floor(lng)}"
            tiles.setdefault(key, []).append(row)
        offset += PAGE
        print(f"{min(offset, total)}/{total}", file=sys.stderr)
        time.sleep(0.4)

    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if name.endswith(".json"):
            os.remove(os.path.join(OUT, name))
    for key, rows in tiles.items():
        with open(os.path.join(OUT, f"{key}.json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    index = {"generated": time.strftime("%Y-%m-%d"), "count": len(seen), "tiles": sorted(tiles)}
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(seen)} projets, {len(tiles)} tuiles", file=sys.stderr)


if __name__ == "__main__":
    main()
