import type { Funding, LatLng } from "../types";
import { fold } from "../lib/format";
import { getJson } from "./http";
import { BOAMP, departmentOf, type Notice } from "./boamp";

const WFS = "https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326";
const M_PER_DEG = 111_320;

type Ring = number[][];
interface Feature {
  properties: Record<string, string | number | boolean | null>;
  geometry: { type: string; coordinates: unknown } | null;
}

export interface Road {
  nature: string;
  ref: string | null;
  name: string | null;
  manager: string | null;
  status: string | null;
  privateRoad: boolean;
  since: number | null;
  distance: number;
}

export interface Place {
  label: string;
  kind: string;
  since: number | null;
  inside?: boolean;
}

export interface Owner {
  who: string;
  how: string;
  addressee: string;
}

export interface PointReport {
  commune: { code: string; nom: string; departement: string } | null;
  address: string | null;
  road: Road | null;
  place: Place | null;
  building: Place | null;
  owner: Owner;
}

const bbox = (p: LatLng, meters: number) => {
  const dLat = meters / M_PER_DEG;
  const dLng = meters / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180));
  return `${p.lat - dLat},${p.lng - dLng},${p.lat + dLat},${p.lng + dLng},urn:ogc:def:crs:EPSG::4326`;
};

const layer = (name: string, p: LatLng, meters: number, count = 200) =>
  getJson<{ features: Feature[] }>(`${WFS}&TYPENAMES=BDTOPO_V3:${name}&COUNT=${count}&BBOX=${bbox(p, meters)}`).then((r) => r.features ?? []);

const yearOf = (v: unknown) => (typeof v === "string" && /^\d{4}/.test(v) ? parseInt(v.slice(0, 4), 10) : null);

function meters(p: LatLng, x: number, y: number) {
  const k = Math.cos((p.lat * Math.PI) / 180);
  return [(x - p.lng) * M_PER_DEG * k, (y - p.lat) * M_PER_DEG];
}

function segmentDistance(p: LatLng, a: number[], b: number[]) {
  const [ax, ay] = meters(p, a[0], a[1]);
  const [bx, by] = meters(p, b[0], b[1]);
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

function lines(g: Feature["geometry"]): Ring[] {
  if (!g) return [];
  if (g.type === "LineString") return [g.coordinates as Ring];
  if (g.type === "MultiLineString") return g.coordinates as Ring[];
  return [];
}

function polygons(g: Feature["geometry"]): Ring[][] {
  if (!g) return [];
  if (g.type === "Polygon") return [g.coordinates as Ring[]];
  if (g.type === "MultiPolygon") return g.coordinates as Ring[][];
  return [];
}

function inRing(p: LatLng, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function edgeDistance(p: LatLng, ring: Ring) {
  let best = Infinity;
  for (let i = 1; i < ring.length; i++) best = Math.min(best, segmentDistance(p, ring[i - 1], ring[i]));
  return best;
}

function polygonDistance(p: LatLng, g: Feature["geometry"]) {
  let best = Infinity;
  for (const poly of polygons(g)) {
    if (poly[0] && inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h))) return 0;
    for (const ring of poly) best = Math.min(best, edgeDistance(p, ring));
  }
  return best;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function nearestRoad(p: LatLng, features: Feature[]): Road | null {
  let best: Road | null = null;
  for (const f of features) {
    let d = Infinity;
    for (const line of lines(f.geometry)) for (let i = 1; i < line.length; i++) d = Math.min(d, segmentDistance(p, line[i - 1], line[i]));
    if (d > 35 || (best && d >= best.distance)) continue;
    const q = f.properties;
    best = {
      nature: str(q.nature) ?? "Route",
      ref: str(q.cpx_numero),
      name: str(q.nom_voie_ban_gauche) ?? str(q.nom_voie_ban_droite) ?? str(q.cpx_toponyme_route_nommee),
      manager: str(q.cpx_gestionnaire),
      status: str(q.cpx_classement_administratif),
      privateRoad: q.prive === true,
      since: yearOf(q.date_d_apparition) ?? yearOf(q.date_creation),
      distance: d,
    };
  }
  return best;
}

function nearestArea(p: LatLng, features: Feature[], label: (q: Feature["properties"]) => Place | null, max: number): Place | null {
  let best: { place: Place; d: number } | null = null;
  for (const f of features) {
    const d = polygonDistance(p, f.geometry);
    if (d > max || (best && d >= best.d)) continue;
    const place = label(f.properties);
    if (place) best = { place: { ...place, inside: d === 0 }, d };
  }
  return best?.place ?? null;
}

function ownerOf(road: Road | null, commune: PointReport["commune"]): Owner {
  const mayor = commune ? `Madame, Monsieur le Maire de ${commune.nom}` : "Madame, Monsieur le Maire";
  const town = commune ? `la commune de ${commune.nom}` : "la commune";
  if (!road) return { who: `${town} ou son intercommunalité`, how: "Les espaces publics hors routes numérotées sont en général payés par la commune ou l'intercommunalité.", addressee: mayor };
  const status = fold(road.status ?? "");
  const manager = road.manager ?? "";
  if (road.privateRoad) return { who: "un propriétaire privé", how: "Cette voie est indiquée comme privée : elle est entretenue par ses propriétaires, pas par l'impôt.", addressee: mayor };
  if (status.includes("autoroute") && !/^dir\b/i.test(manager))
    return { who: manager || "une société d'autoroute", how: "Autoroute concédée : construite et entretenue par une société privée, payée par les péages.", addressee: `Madame, Monsieur le Directeur, ${manager || "société concessionnaire"}` };
  if (status.includes("nationale") || status.includes("autoroute") || /^dir\b/i.test(manager))
    return { who: `l'État (${manager || "Direction interdépartementale des routes"})`, how: "Route nationale : l'État la construit et l'entretient sur son budget. Une commune peut participer aux aménagements de sa traversée.", addressee: `Madame, Monsieur le Directeur, ${manager || "Direction interdépartementale des routes"}` };
  if (status.includes("departementale"))
    return { who: `le Département${manager ? ` (${manager})` : ""}`, how: "Route départementale : le Département la construit et l'entretient. En agglomération, la commune paie souvent les trottoirs, l'éclairage ou les plantations.", addressee: `Madame, Monsieur le Président du Département${manager ? ` (${manager})` : ""}` };
  return { who: `${town} ou son intercommunalité`, how: "Voie communale : payée par la commune, ou par l'intercommunalité si elle a la compétence voirie.", addressee: mayor };
}

const PLACE_OWNERS: [RegExp, (town: string) => Omit<Owner, "addressee">, (town: string) => string][] = [
  [/college/, () => ({ who: "le Département", how: "Les collèges sont construits et entretenus par le Département ; l'État paie les enseignants." }), () => "Madame, Monsieur le Président du Département"],
  [/lycee/, () => ({ who: "la Région", how: "Les lycées sont construits et entretenus par la Région ; l'État paie les enseignants." }), () => "Madame, Monsieur le Président de la Région"],
  [/ecole|maternelle|elementaire|groupe scolaire|creche|mairie|salle|stade|terrain de sport|gymnase|piscine|cimetiere|parc|jardin|square|place|bibliotheque|mediatheque|eglise/, (t) => ({ who: `${t} ou son intercommunalité`, how: "Ce type d'équipement appartient en général à la commune, ou à l'intercommunalité si elle en a la compétence. Les grosses rénovations reçoivent souvent des aides de l'État, du Département ou de la Région." }), (t) => (t ? `Madame, Monsieur le Maire de ${t}` : "Madame, Monsieur le Maire")],
  [/hopital|clinique|centre hospitalier|ehpad/, () => ({ who: "l'établissement de santé", how: "Un hôpital public est un établissement autonome, financé surtout par l'Assurance maladie ; ses gros travaux reçoivent des aides de l'État via l'Agence régionale de santé." }), () => "Madame, Monsieur le Directeur de l'établissement"],
  [/gare/, () => ({ who: "SNCF Gares & Connexions et la Région", how: "Les gares appartiennent au groupe SNCF, entreprise publique ; la Région finance souvent leur rénovation." }), () => "Madame, Monsieur le Président de la Région"],
  [/gendarmerie|commissariat|prefecture|tribunal|caserne/, () => ({ who: "l'État", how: "Ces bâtiments sont payés par l'État, parfois construits par une commune puis loués à l'État." }), () => "Madame, Monsieur le Préfet"],
  [/universite|campus/, () => ({ who: "l'université et l'État", how: "Les universités sont des établissements de l'État ; leurs bâtiments sont souvent cofinancés par la Région dans le contrat de plan État-Région." }), () => "Madame, Monsieur le Président de l'université"],
];

function placeOwner(place: Place | null, commune: PointReport["commune"]): Owner | null {
  if (!place?.inside) return null;
  const text = fold(`${place.kind} ${place.label}`);
  const town = commune ? `la commune de ${commune.nom}` : "la commune";
  for (const [re, make, to] of PLACE_OWNERS) if (re.test(text)) return { ...make(town), addressee: to(commune?.nom ?? "") };
  return null;
}

export async function inspectPoint(p: LatLng): Promise<PointReport> {
  const communeP = getJson<{ code: string; nom: string; codeDepartement: string }[]>(`https://geo.api.gouv.fr/communes?lat=${p.lat}&lon=${p.lng}&fields=code,nom,codeDepartement`)
    .then((l) => (l[0] ? { code: l[0].code, nom: l[0].nom, departement: l[0].codeDepartement } : null))
    .catch(() => null);
  const addressP = getJson<{ features: { properties: { label: string; distance?: number } }[] }>(`https://data.geopf.fr/geocodage/reverse?index=address&limit=1&lon=${p.lng}&lat=${p.lat}`)
    .then((r) => r.features[0]?.properties.label ?? null)
    .catch(() => null);
  const roadsP = layer("troncon_de_route", p, 40).then((f) => nearestRoad(p, f)).catch(() => null);
  const placeP = layer("zone_d_activite_ou_d_interet", p, 60, 50)
    .then((f) =>
      nearestArea(
        p,
        f,
        (q) => {
          const name = str(q.toponyme);
          const kind = str(q.nature_detaillee) ?? str(q.nature) ?? str(q.categorie);
          return kind || name ? { label: name ?? kind ?? "", kind: kind ?? "", since: yearOf(q.date_d_apparition) ?? yearOf(q.date_creation) } : null;
        },
        30,
      ),
    )
    .catch(() => null);
  const buildingP = layer("batiment", p, 15, 50)
    .then((f) =>
      nearestArea(
        p,
        f,
        (q) => {
          const kind = str(q.usage_1) ?? str(q.nature);
          return kind ? { label: kind, kind: str(q.nature) ?? "", since: yearOf(q.date_d_apparition) ?? yearOf(q.date_creation) } : null;
        },
        0,
      ),
    )
    .catch(() => null);
  const [commune, address, road, place, building] = await Promise.all([communeP, addressP, roadsP, placeP, buildingP]);
  return { commune, address, road, place, building, owner: placeOwner(place, commune) ?? ownerOf(road, commune) };
}

export function roadPattern(ref: string): RegExp | null {
  const m = ref.match(/^([A-Z]+)\s*0*(\d+[A-Z]?\d*)$/i);
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const num = m[2].toLowerCase();
  const long = letter === "D" ? "(?:r\\.?\\s?d\\.?|d|route departementale|departementale)" : letter === "N" ? "(?:r\\.?\\s?n\\.?|n|route nationale|nationale)" : letter === "A" ? "(?:a|autoroute)" : letter.toLowerCase();
  return new RegExp(`(^|[^a-z0-9])${long}\\s*(?:n\\s*[°o]?\\s*)?0*${num}([^0-9a-z]|$)`);
}

const STOP = new Set(["de", "du", "des", "la", "le", "les", "et", "en", "a", "au", "aux", "sur", "rue", "route", "chemin", "avenue", "place", "impasse", "allee", "boulevard"]);

export function placeWords(text: string | null): string[] {
  if (!text) return [];
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
}

export interface Match {
  f: Funding;
  why: string;
  distance: number;
}

const ROUNDABOUT = /giratoire|rond[- ]?point|carrefour/;

export function matchFundings(p: LatLng, report: PointReport, items: Funding[]): Match[] {
  const ref = report.road?.ref ? roadPattern(report.road.ref) : null;
  const words = placeWords(report.place?.label ?? null);
  const street = report.road?.name ? fold(report.road.name) : null;
  const roundabout = report.road ? fold(report.road.nature).includes("rond") : false;
  const out: Match[] = [];
  for (const f of items) {
    const [dx, dy] = meters(p, f.position.lng, f.position.lat);
    const distance = Math.hypot(dx, dy);
    const sameCommune = report.commune ? f.communeCode === report.commune.code || fold(f.place) === fold(report.commune.nom) : false;
    const t = fold(`${f.title} ${f.summary ?? ""}`);
    let why = "";
    if (f.precision === "exact" && distance <= 150) why = `placé à ${Math.round(distance)} m`;
    else if (ref && ref.test(t)) why = `cite la ${report.road!.ref}`;
    else if (sameCommune && street && street.length > 6 && t.includes(street)) why = `cite la ${report.road!.name}`;
    else if (sameCommune && words.length > 0 && words.every((w) => t.includes(w))) why = `cite ${report.place!.label}`;
    else if (sameCommune && roundabout && ROUNDABOUT.test(t)) why = "parle d'un rond-point ou d'un carrefour de la commune";
    if (why) out.push({ f, why, distance });
  }
  return out.sort((a, b) => a.distance - b.distance).slice(0, 40);
}

export async function searchNotices(report: PointReport): Promise<Notice[]> {
  if (!report.commune) return [];
  const terms: string[] = [];
  if (report.road?.ref) {
    const m = report.road.ref.match(/^([A-Z]+)\s*0*(\S+)$/i);
    if (m) terms.push(`R${m[1].toUpperCase()}${m[2]}`, `R${m[1].toUpperCase()} ${m[2]}`);
  }
  if (report.place?.label && placeWords(report.place.label).length) terms.push(report.place.label);
  if (terms.length === 0) return [];
  const dep = departmentOf(report.commune.code);
  const byTerm = terms.map((t) => `search(objet,"${t.replace(/"/g, "")}")`).join(" or ");
  const where = `(${byTerm}) and code_departement="${dep}" and (nature="ATTRIBUTION" or nature="APPEL_OFFRE")`;
  const select = "idweb,objet,nomacheteur,dateparution,nature,nature_libelle,url_avis";
  const list = await getJson<Notice[]>(`${BOAMP}/exports/json?select=${select}&where=${encodeURIComponent(where)}&order_by=dateparution%20desc&limit=60`).catch(() => []);
  const ref = report.road?.ref ? roadPattern(report.road.ref) : null;
  const town = fold(report.commune.nom);
  const words = placeWords(report.place?.label ?? null);
  return list
    .filter((n) => {
      const t = fold(n.objet ?? "");
      return (ref !== null && ref.test(t)) || (words.length > 0 && words.every((w) => t.includes(w)));
    })
    .sort((a, b) => Number(fold(b.objet ?? "").includes(town)) - Number(fold(a.objet ?? "").includes(town)))
    .slice(0, 15);
}

export function contactOf(addressee: string): string {
  const a = addressee.replace(/^Madame, Monsieur /, "");
  if (/^le Maire/.test(a)) return a.replace(/^le Maire/, "au maire");
  if (/^le Président du Département/.test(a)) return a.replace(/^le Président/, "au président");
  if (/^le Président de la Région/.test(a)) return "au président de la Région";
  if (/^le Président de l'université/.test(a)) return "à la présidence de l'université";
  if (/^le Préfet/.test(a)) return "au préfet";
  if (/^le Directeur de l'établissement/.test(a)) return "à la direction de l'établissement";
  const m = a.match(/^le Directeur, (.+)$/);
  return m ? `à la direction de ${m[1]}` : "à l'administration concernée";
}

export function requestLetter(report: PointReport, what: string): string {
  const where = [report.address, report.commune ? `${report.commune.nom} (${report.commune.code})` : null].filter(Boolean).join(", ");
  return [
    report.owner.addressee,
    "",
    "Objet : demande de communication de documents administratifs",
    "",
    `En application des articles L. 311-1 et suivants du code des relations entre le public et l'administration, je vous prie de bien vouloir me communiquer les documents relatifs à la réalisation ${what}${where ? `, situé ${where}` : ""}.`,
    "",
    "Je souhaite notamment obtenir :",
    "- la délibération ou la décision ayant approuvé l'opération et son plan de financement ;",
    "- les marchés de travaux et de maîtrise d'œuvre conclus, avec leur montant ;",
    "- le décompte général et définitif ou, à défaut, le montant total payé, et la part prise en charge par chaque financeur.",
    "",
    "Je souhaite recevoir ces documents par courrier électronique, à l'adresse indiquée ci-dessous.",
    "",
    "Je vous prie d'agréer l'expression de mes salutations distinguées.",
    "",
    "[Nom, prénom, adresse électronique]",
  ].join("\n");
}
