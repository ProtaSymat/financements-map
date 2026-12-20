import type { Commune, LatLng } from "../types";
import { distanceKm } from "../lib/geo";
import { circlePolygon, containsFn, destination, type AreaGeometry } from "../lib/geometry";
import { chunks, getJson, mapLimit } from "./http";

export type ZoneMode = "commune" | "radius";

export interface Buyer {
  siren: string;
  name: string;
  kind: "commune" | "epci" | "departement" | "region" | "local" | "wide";
  position: LatLng;
  seatInside: boolean;
  population?: number;
  communeCode?: string;
  place: string;
}

export interface Territory {
  key: string;
  label: string;
  anchor: LatLng;
  mode: ZoneMode;
  radiusKm: number;
  shape: AreaGeometry;
  communes: Commune[];
  center: string;
  buyers: Buyer[];
}

interface RawCommune {
  nom: string;
  code: string;
  siren?: string;
  codeEpci?: string;
  population?: number;
  centre?: { coordinates: [number, number] };
  mairie?: { coordinates: [number, number] } | null;
  codeDepartement?: string;
  codeRegion?: string;
  codesPostaux?: string[];
  contour?: AreaGeometry;
}

const GEO = "https://geo.api.gouv.fr";
const FIELDS = "nom,code,siren,codeEpci,population,centre,mairie,codeDepartement,codeRegion,codesPostaux";

function toCommune(c: RawCommune): Commune | null {
  const coords = c.mairie?.coordinates ?? c.centre?.coordinates;
  if (!coords) return null;
  return {
    code: c.code,
    nom: c.nom,
    siren: c.siren,
    epci: c.codeEpci,
    region: c.codeRegion,
    population: c.population,
    postcodes: c.codesPostaux,
    position: { lat: coords[1], lng: coords[0] },
  };
}

async function communeAt(p: LatLng, extra = ""): Promise<RawCommune | null> {
  const list = await getJson<RawCommune[]>(`${GEO}/communes?lat=${p.lat.toFixed(5)}&lon=${p.lng.toFixed(5)}&fields=${FIELDS}${extra}`);
  return list[0] ?? null;
}

interface Seat {
  siren: string;
  name: string;
  position: LatLng | null;
  place: string;
}

interface SearchResult {
  siren: string;
  nom_complet: string;
  nature_juridique?: string;
  siege?: { latitude?: string; longitude?: string; libelle_commune?: string; commune?: string };
}

const SEARCH = "https://recherche-entreprises.api.gouv.fr/search";

function toSeat(r: SearchResult | undefined): Seat | null {
  if (!r) return null;
  const lat = parseFloat(r.siege?.latitude ?? "");
  const lng = parseFloat(r.siege?.longitude ?? "");
  return {
    siren: r.siren,
    name: r.nom_complet,
    position: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
    place: r.siege?.libelle_commune ?? "",
  };
}

const search = (query: string) =>
  getJson<{ results: SearchResult[] }>(`${SEARCH}?${query}`)
    .then((res) => res.results)
    .catch(() => [] as SearchResult[]);

const LOCAL_BODIES = ["4140", "4150", "7345", "7353", "7364", "7371", "7373", "7378", "7379"];
const WIDE_BODIES = ["7354", "7355", "7357", "7372"];
const MAX_PAGES = 100;

async function publicBodies(codes: string[]): Promise<SearchResult[]> {
  const inside = new Set(codes);
  const groups = chunks(codes, 60);
  const found = await mapLimit(groups, 2, async (group) => {
    const out: SearchResult[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const query = `code_commune=${group.join(",")}&nature_juridique=${[...LOCAL_BODIES, ...WIDE_BODIES].join(",")}&etat_administratif=A&per_page=25&page=${page}`;
      const res = await getJson<{ results: SearchResult[]; total_pages?: number }>(`${SEARCH}?${query}`).catch(() => null);
      if (!res) break;
      out.push(...res.results);
      if (page >= (res.total_pages ?? 1)) break;
    }
    return out;
  });
  const seen = new Set<string>();
  return found.flat().filter((r) => {
    if (seen.has(r.siren) || !inside.has(r.siege?.commune ?? "")) return false;
    seen.add(r.siren);
    return true;
  });
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

const departmentOf = (code: string) => (code.startsWith("97") ? code.slice(0, 3) : code.slice(0, 2));

async function buyersFor(communes: Commune[], contains: (p: LatLng) => boolean): Promise<Buyer[]> {
  const departments = Array.from(new Set(communes.map((c) => departmentOf(c.code))));
  const buyers: Buyer[] = communes
    .filter((c) => c.siren)
    .map((c) => ({ siren: c.siren!, name: `Commune de ${c.nom}`, kind: "commune", position: c.position, seatInside: true, population: c.population, communeCode: c.code, place: c.nom }));
  const epcis = Array.from(new Set(communes.map((c) => c.epci).filter((e): e is string => !!e)));
  const regions = Array.from(new Set(communes.map((c) => c.region).filter((r): r is string => !!r)));
  const [epciSeats, deptSeats, regionSeats, bodies] = await Promise.all([
    mapLimit(epcis, 3, async (code) => toSeat((await search(`q=${code}&per_page=1`))[0])),
    mapLimit(departments, 2, async (code) => toSeat((await search(`nature_juridique=7220&departement=${code}&per_page=1`))[0])),
    mapLimit(regions, 2, async (code) => toSeat((await search(`nature_juridique=7230&region=${code}&per_page=1`))[0])),
    publicBodies(communes.map((c) => c.code)),
  ]);
  const known = new Set(buyers.map((b) => b.siren));
  const add = (seat: Seat | null, kind: Buyer["kind"]) => {
    if (!seat?.position || known.has(seat.siren)) return;
    known.add(seat.siren);
    buyers.push({
      siren: seat.siren,
      name: titleCase(seat.name),
      kind,
      position: seat.position,
      seatInside: contains(seat.position),
      place: seat.place ? titleCase(seat.place) : "",
    });
  };
  epciSeats.forEach((seat) => add(seat, "epci"));
  deptSeats.forEach((seat) => add(seat, "departement"));
  regionSeats.forEach((seat) => add(seat, "region"));
  bodies.forEach((r) => add(toSeat(r), WIDE_BODIES.includes(r.nature_juridique ?? "") ? "wide" : "local"));
  return buyers;
}

export async function loadTerritory(anchor: LatLng, label: string, mode: ZoneMode, radiusKm: number): Promise<Territory> {
  const key = `${anchor.lat.toFixed(5)},${anchor.lng.toFixed(5)},${mode},${radiusKm}`;
  if (mode === "commune") {
    const raw = await communeAt(anchor, ",contour");
    if (!raw?.contour) throw new Error("Aucune commune à cet endroit.");
    const commune = toCommune(raw)!;
    const shape = raw.contour;
    const buyers = await buyersFor([commune], containsFn(shape));
    return { key, label: raw.nom, anchor, mode, radiusKm, shape, communes: [commune], center: commune.code, buyers };
  }

  const probes = [anchor, ...[0, 45, 90, 135, 180, 225, 270, 315].map((b) => destination(anchor, radiusKm, b))];
  const found = await mapLimit(probes, 4, (p) => communeAt(p).catch(() => null));
  const center = found[0];
  if (!center) throw new Error("Aucune commune à cet endroit.");
  const departments = Array.from(new Set(found.map((c) => c?.codeDepartement).filter((d): d is string => !!d)));
  const lists = await mapLimit(departments, 3, (d) => getJson<RawCommune[]>(`${GEO}/departements/${d}/communes?fields=${FIELDS}`));
  const communes: Commune[] = [];
  for (const raw of lists.flat()) {
    const c = toCommune(raw);
    if (c && (c.code === center.code || distanceKm(c.position, anchor) <= radiusKm)) communes.push(c);
  }
  const buyers = await buyersFor(communes, (p) => distanceKm(p, anchor) <= radiusKm);
  return { key, label, anchor, mode, radiusKm, shape: circlePolygon(anchor, radiusKm), communes, center: center.code, buyers };
}
