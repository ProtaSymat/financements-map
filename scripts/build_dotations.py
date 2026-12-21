import csv
import hashlib
import html
import io
import json
import os
import re
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from xml.etree import ElementTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "dotations")
GEO = "https://geo.api.gouv.fr"
UA = "Mozilla/5.0 (compatible; financements-map; carte citoyenne des financements publics)"
FILE_MAX_AGE = 60 * 86400
PAUSE = 1.2
WORKERS = 2
MAX_PAGES = 40
MAX_AMOUNT = 30_000_000

NATIONAL = [
    {
        "url": "https://static.data.gouv.fr/resources/subventions-equipements-sportifs-allouees-en-2015-dans-le-cadre-de-la-dotation-dequipement-des-territoires-ruraux-detr/20160911-180646/2015_DETR_ES.xlsx",
        "page": "https://www.data.gouv.fr/datasets/subventions-equipements-sportifs-allouees-en-2015-dans-le-cadre-de-la-dotat",
        "label": "DETR 2015 équipements sportifs",
    },
]

HOSTS = {"la-reunion": "www.reunion.gouv.fr"}
SKIP_DEPARTMENTS = {"75"}

KEYWORDS = re.compile(r"detr|dsil|dsid|dotation|operations?[-_ ]?(subvention|financ|retenu|beneficiair)|programmation|liste[-_ ]des[-_ ]operations|fnadt|fonds[-_ ]d[-_ ]?investissement", re.I)
NOT_LIST = re.compile(r"guide|formulaire|circulaire|dossier[-_ ]type|notice|cerfa|reglement|modele|calendrier|pieces|demande|imprime|vademecum|faq|note[-_ ]de[-_ ]cadrage|appel[-_ ]a[-_ ]projets?[-_ ]20\d\d\.pdf|charte|presentation|diaporama|courrier|lettre", re.I)
EXTENSIONS = ("ods", "xlsx", "xls", "csv", "pdf")

DEADLINE = time.time() + float(os.environ.get("DOTATIONS_MINUTES") or 40) * 60
lock = threading.Lock()
last_call = [0.0]
cache_root = os.environ.get("DATA_CACHE") or os.path.join(ROOT, "scripts", "cache")
if not os.path.isabs(cache_root):
    cache_root = os.path.join(ROOT, cache_root)
CACHE = os.path.join(cache_root, "dotations")


def fold(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", s).strip()


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", fold(name).replace("'", "")).strip("-")


def polite():
    with lock:
        wait = last_call[0] + PAUSE - time.time()
        if wait > 0:
            time.sleep(wait)
        last_call[0] = time.time()


def fetch(url, binary=False, attempts=2):
    if time.time() > DEADLINE:
        return None
    for attempt in range(attempts):
        polite()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=20) as res:
                data = res.read()
                return data if binary else data.decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 410):
                return None
            time.sleep(5 * (attempt + 1))
        except Exception:
            time.sleep(3)
    return None


def cached_file(url):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest())
    if os.path.exists(path) and time.time() - os.path.getmtime(path) < FILE_MAX_AGE:
        with open(path, "rb") as f:
            return f.read()
    data = fetch(url, binary=True)
    if data:
        with open(path, "wb") as f:
            f.write(data)
    return data


def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_xlsx(data):
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    z = zipfile.ZipFile(io.BytesIO(data))
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ElementTree.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
    tables = []
    for name in sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)):
        rows = []
        for row in ElementTree.fromstring(z.read(name)).iter("{%s}row" % ns["m"]):
            cells = {}
            for c in row.findall("m:c", ns):
                kind = c.get("t")
                v = c.find("m:v", ns)
                if kind == "s" and v is not None:
                    value = shared[int(v.text)]
                elif kind == "inlineStr":
                    value = "".join(t.text or "" for t in c.iter("{%s}t" % ns["m"]))
                else:
                    value = v.text if v is not None else ""
                cells[col_index(c.get("r"))] = value or ""
            if cells:
                rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
        tables.append(rows)
    return tables


def read_ods(data):
    t = "urn:oasis:names:tc:opendocument:xmlns:table:1.0"
    o = "urn:oasis:names:tc:opendocument:xmlns:office:1.0"
    root = ElementTree.fromstring(zipfile.ZipFile(io.BytesIO(data)).read("content.xml"))
    tables = []
    for table in root.iter("{%s}table" % t):
        rows = []
        for row in table.iter("{%s}table-row" % t):
            cells = []
            for cell in row:
                if not cell.tag.endswith("table-cell") and not cell.tag.endswith("covered-table-cell"):
                    continue
                repeat = min(int(cell.get("{%s}number-columns-repeated" % t, "1")), 50)
                value = cell.get("{%s}value" % o)
                if value is None:
                    value = " ".join("".join(p.itertext()) for p in cell)
                cells.extend([value.strip()] * repeat)
            while cells and not cells[-1]:
                cells.pop()
            if cells:
                repeat = min(int(row.get("{%s}number-rows-repeated" % t, "1")), 5)
                rows.extend([cells] * repeat)
        tables.append(rows)
    return tables


def read_csv(data):
    for enc in ("utf-8-sig", "cp1252"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    delimiter = ";" if text[:2000].count(";") >= text[:2000].count(",") else ","
    return [list(csv.reader(io.StringIO(text), delimiter=delimiter))]


def read_xls(data):
    try:
        import xlrd
    except ImportError:
        return []
    book = xlrd.open_workbook(file_contents=data)
    return [[[str(sheet.cell_value(r, c)) for c in range(sheet.ncols)] for r in range(sheet.nrows)] for sheet in book.sheets()]


def read_pdf(data):
    try:
        import pdfplumber
    except ImportError:
        return []
    tables = []
    current = None
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for page in pdf.pages[:200]:
            for table in page.extract_tables():
                rows = [[(c or "").replace("\n", " ").strip() for c in row] for row in table if row]
                if not rows:
                    continue
                if current and len(rows[0]) == len(current[0]):
                    current.extend(rows)
                else:
                    current = rows
                    tables.append(current)
    return tables


READERS = {"xlsx": read_xlsx, "ods": read_ods, "csv": read_csv, "xls": read_xls, "pdf": read_pdf}

WHO = re.compile(r"maitre d.?ouvrage|beneficiaire|porteur|demandeur|collectivite|commune|epci|structure|nom de la|organisme|attributaire|mo\b")
COMMUNE = re.compile(r"^commune|nom de la commune|commune d.?implantation|lieu|localisation|^ville")
WHAT = re.compile(r"objet|operation|projet|intitule|libelle|nature|designation|travaux|description|action")
REQUESTED = re.compile(r"sollicit|demande|\bsol\b|sollic")
DEP = re.compile(r"^(dep|dept|departement|code dep(artement)?|n dep)$")
AMOUNT = re.compile(r"^subv.*\b(att|accord|notif|alloue|octroy)|(montant|subvention|dotation|aide).*(detr|dsil|dsid|fnadt|accord|attribu|allou|retenu|notifi|octroy|propos|etat)|^(detr|dsil|dsid)\b|^subvention|montant de la subvention|subvention accordee|montant attribue|montant (de l.?)?aide")
COST = re.compile(r"cout|depense|assiette|base subventionnable|montant op\b|montant (ht|total|eligible|subventionnable|des travaux|du projet|de l.?operation|retenu ht)|plan de financement")
INSEE = re.compile(r"insee|code commune|code geographique")
DOTATION = re.compile(r"\b(detr|dsil|dsid|fnadt|dpv|fsil)\b")


def money(v):
    if v is None:
        return 0.0
    s = str(v).strip()
    if not s:
        return 0.0
    s = s.replace("\u20ac", "").replace("\u00a0", "").replace("\u202f", "").replace(" ", "").replace("EUR", "")
    if re.fullmatch(r"-?\d+(\.\d+)?(e\d+)?", s, re.I):
        try:
            return float(s)
        except ValueError:
            return 0.0
    s = s.replace(".", "").replace(",", ".") if "," in s else s.replace(".", "") if re.fullmatch(r"\d{1,3}(\.\d{3})+", s) else s
    try:
        return float(re.sub(r"[^\d.\-]", "", s) or 0)
    except ValueError:
        return 0.0


def header_of(table):
    best = None
    for i, row in enumerate(table[:25]):
        cells = [re.sub(r"[_\s]+", " ", fold(c)).strip() for c in row]
        cols = {}
        for j, c in enumerate(cells):
            if not c or len(c) > 120:
                continue
            if "dep" not in cols and DEP.match(c):
                cols["dep"] = j
            elif "amount" not in cols and AMOUNT.search(c) and not COST.search(c) and not REQUESTED.search(c):
                cols["amount"] = j
            elif "cost" not in cols and COST.search(c):
                cols["cost"] = j
            elif "insee" not in cols and INSEE.search(c):
                cols["insee"] = j
            elif "commune" not in cols and COMMUNE.search(c):
                cols["commune"] = j
            elif "who" not in cols and WHO.search(c):
                cols["who"] = j
            elif "what" not in cols and WHAT.search(c):
                cols["what"] = j
            elif "dotation" not in cols and re.fullmatch(r"(dotation|type|fonds|programme)( de l.?aide)?", c):
                cols["dotation"] = j
        if "amount" in cols and ("who" in cols or "commune" in cols or "insee" in cols):
            score = len(cols)
            if not best or score > best[1]:
                best = (i, score, cols)
    return best


class Places:
    def __init__(self):
        self.by_dep = {}
        self.epcis = None

    def communes(self, dep):
        if dep not in self.by_dep:
            data = json.loads(fetch(f"{GEO}/departements/{dep}/communes?fields=nom,code,codeEpci") or "[]")
            index = {}
            for c in data:
                index.setdefault(self.key(c["nom"]), c)
            by_code = {c["code"]: c for c in data}
            old = json.loads(fetch(f"{GEO}/communes_associees_deleguees?codeDepartement={dep}&fields=nom,code,chefLieu") or "[]")
            for c in old:
                parent = by_code.get(c.get("chefLieu") or "")
                if parent:
                    index.setdefault(self.key(c["nom"]), parent)
                    by_code.setdefault(c["code"], parent)
            self.by_dep[dep] = (index, by_code)
        return self.by_dep[dep]

    def epci_index(self):
        if self.epcis is None:
            data = json.loads(fetch(f"{GEO}/epcis?fields=nom,code") or "[]")
            self.epcis = {self.epci_key(e["nom"]): e["code"] for e in data}
        return self.epcis

    @staticmethod
    def epci_key(name):
        s = fold(name).replace("\u2019", "'")
        s = re.sub(r"\b(communaute (de communes|d'agglomeration|urbaine)|metropole|cdc|cc|ca|cu|com com|comcom|c\.c\.)\b", " ", s)
        s = re.sub(r"\b(du|de la|de l'|des|de|d'|la|le|les|l')\b", " ", s)
        return re.sub(r"[^a-z0-9]+", "", s)

    @staticmethod
    def key(name):
        s = fold(name).replace("\u2019", "'")
        s = re.sub(r"^(.*?)\s*\((le|la|les|l')\)\s*$", lambda m: f"{m.group(2)} {m.group(1)}", s)
        s = re.sub(r"\(.*?\)", " ", s)
        s = re.sub(r"\b(st)\b", "saint", s)
        s = re.sub(r"\b(ste)\b", "sainte", s)
        s = re.sub(r"^(la |le |les |l')?(commune|mairie|ville|municipalite)( nouvelle)? (de |d'|du |des )?", "", s)
        return re.sub(r"[^a-z0-9]+", "", s)

    def locate(self, dep, who, commune, insee):
        index, by_code = self.communes(dep)
        code = re.sub(r"\D", "", str(insee or ""))
        if len(code) == 4:
            code = "0" + code
        if code in by_code:
            return by_code[code]["code"], ""
        for name in (commune, who):
            if not name:
                continue
            hit = index.get(self.key(name))
            if hit:
                return hit["code"], ""
        for name in (who, commune):
            if name and re.search(r"\b(communaute|cc|ca|cu|cdc|metropole|agglo)", fold(name)):
                code = self.epci_index().get(self.epci_key(name))
                if code:
                    return "", code
        for name in (commune, who):
            words = re.findall(r"[a-z0-9']+", fold(name or "").replace("-", " "))
            for size in range(min(6, len(words)), 0, -1):
                for i in range(len(words) - size + 1):
                    hit = index.get(self.key(" ".join(words[i:i + size])))
                    if hit and len(self.key(hit["nom"])) >= 4:
                        return hit["code"], ""
        return "", ""


def year_of(*texts):
    for t in texts:
        years = [int(y) for y in re.findall(r"(?<!\d)(20[12]\d)(?!\d)", t or "")]
        years = [y for y in years if 2010 <= y <= date.today().year + 1]
        if years:
            return max(years)
    return None


def dotation_of(*texts):
    for t in texts:
        m = DOTATION.search(fold(t or ""))
        if m:
            return m.group(1).upper()
    return "DETR ou DSIL"


def records(tables, dep, places, meta):
    out = []
    for table in tables:
        head = header_of(table)
        if not head:
            continue
        start, _, cols = head
        for row in table[start + 1:]:
            cell = lambda k: row[cols[k]].strip() if k in cols and cols[k] < len(row) and row[cols[k]] is not None else ""
            who = cell("who") or cell("commune")
            what = cell("what")
            amount = money(cell("amount"))
            if not who or not (0 < amount < MAX_AMOUNT) or re.search(r"\btotal\b|sous-total", fold(who + " " + what)):
                continue
            dep_here = dep or cell("dep").upper().zfill(2)
            if dep_here and not re.fullmatch(r"\d{2,3}|2A|2B", dep_here):
                dep_here = ""
            insee = cell("insee")
            if not dep_here:
                code = re.sub(r"\D", "", insee)
                dep_here = (insee[:3] if insee.startswith("97") else insee[:2]) if len(code) >= 4 else ""
                if len(code) == 4:
                    dep_here = "0" + code[0]
            if not dep_here:
                continue
            commune, epci = places.locate(dep_here, who, cell("commune"), insee)
            if not commune and not epci:
                continue
            cost = money(cell("cost"))
            out.append({
                "dep": dep_here,
                "row": [
                    commune,
                    epci,
                    re.sub(r"\s+", " ", who)[:160],
                    re.sub(r"\s+", " ", what)[:300],
                    round(amount, 2),
                    round(cost, 2) if cost > amount else None,
                    meta["year"],
                    dotation_of(cell("dotation"), meta["label"]),
                    meta["url"],
                ],
            })
    return out


def links(page_html, base):
    for m in re.finditer(r'<a\s[^>]*href="([^"#]+)"[^>]*>(.*?)</a>', page_html, re.S | re.I):
        href = html.unescape(m.group(1))
        text = re.sub(r"<[^>]+>", " ", m.group(2))
        yield urllib.parse.urljoin(base, href), html.unescape(re.sub(r"\s+", " ", text)).strip()


def extension(url):
    path = urllib.parse.unquote(urllib.parse.urlparse(url).path).lower()
    m = re.search(r"\.(ods|xlsx|xls|csv|pdf)$", path)
    return m.group(1) if m else None


def discover(host):
    base = f"https://{host}"
    queue = []
    for path in ("/content/search?SearchText={q}", "/contenu/recherche?search_api_fulltext={q}"):
        for q in ("DETR", "DSIL"):
            page = fetch(base + path.format(q=q))
            if not page:
                continue
            for url, text in links(page, base):
                if urllib.parse.urlparse(url).netloc == host and KEYWORDS.search(fold(url + " " + text)) and not extension(url):
                    queue.append(url)
        if queue:
            break
    seen = set()
    files = {}
    while queue and len(seen) < MAX_PAGES:
        url = queue.pop(0)
        if url in seen:
            continue
        seen.add(url)
        page = fetch(url)
        if not page:
            continue
        title = re.search(r"<title>(.*?)</title>", page, re.S)
        title = html.unescape(re.sub(r"\s+", " ", title.group(1))).strip() if title else ""
        for link, text in links(page, url):
            if urllib.parse.urlparse(link).netloc != host:
                continue
            ext = extension(link)
            label = fold(urllib.parse.unquote(link) + " " + text)
            if ext:
                if KEYWORDS.search(label) and not NOT_LIST.search(label):
                    files.setdefault(link, {"url": link, "ext": ext, "label": f"{title} {text} {urllib.parse.unquote(link.rsplit('/', 1)[-1])}", "page": url})
            elif KEYWORDS.search(label) and link not in seen and len(seen) + len(queue) < MAX_PAGES * 2:
                queue.append(link)
    by_stem = {}
    for f in files.values():
        stem = re.sub(r"\.(ods|xlsx|xls|csv|pdf)$", "", fold(urllib.parse.unquote(f["url"].rsplit("/", 1)[-1])))
        stem = re.sub(r"[^a-z0-9]+", "", stem)
        prev = by_stem.get(stem)
        if not prev or EXTENSIONS.index(f["ext"]) < EXTENSIONS.index(prev["ext"]):
            by_stem[stem] = f
    return list(by_stem.values())


def harvest(dep, host, places):
    found = discover(host)
    out = []
    for f in found:
        year = year_of(f["label"], f["url"])
        if not year or year < 2015:
            continue
        data = cached_file(f["url"])
        if not data:
            continue
        try:
            tables = READERS[f["ext"]](data)
        except Exception as e:
            print(f"  {dep}: illisible {f['url'][-60:]} ({e.__class__.__name__})", flush=True)
            continue
        meta = {"year": year, "label": f["label"], "url": f["page"]}
        out.extend(records(tables, dep, places, meta))
    print(f"  {dep} {host}: {len(found)} fichiers, {len(out)} lignes", flush=True)
    return out


def main():
    only = [a for a in sys.argv[1:] if not a.startswith("-")]
    places = Places()
    departments = json.loads(fetch(f"{GEO}/departements") or "[]")
    jobs = [(d["code"], HOSTS.get(slug(d["nom"]), f"www.{slug(d['nom'])}.gouv.fr")) for d in departments if d["code"] not in SKIP_DEPARTMENTS]
    if only:
        jobs = [j for j in jobs if j[0] in only]
    rows = []
    for item in NATIONAL:
        data = cached_file(item["url"])
        if data:
            meta = {"year": year_of(item["label"]), "label": item["label"], "url": item["page"]}
            rows.extend(records(read_xlsx(data), "", places, meta))
    print(f"  national: {len(rows)} lignes", flush=True)
    with ThreadPoolExecutor(WORKERS) as pool:
        for found in pool.map(lambda j: harvest(j[0], j[1], places), jobs):
            rows.extend(found)
    if not rows and os.path.exists(os.path.join(OUT, "index.json")):
        print("aucune ligne relevée : données précédentes conservées")
        return
    by_dep = {}
    seen = set()
    for r in rows:
        key = (r["row"][0], r["row"][1], fold(r["row"][2]), r["row"][4], r["row"][6])
        if key in seen:
            continue
        seen.add(key)
        by_dep.setdefault(r["dep"], []).append(r["row"])
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        os.remove(os.path.join(OUT, name))
    for dep, items in by_dep.items():
        with open(os.path.join(OUT, f"{dep}.json"), "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"built": date.today().isoformat(), "deps": sorted(by_dep)}, f, separators=(",", ":"))
    print(f"{sum(len(v) for v in by_dep.values())} dotations dans {len(by_dep)} départements")


if __name__ == "__main__":
    main()
