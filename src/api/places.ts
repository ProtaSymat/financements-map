import type { LatLng } from "../types";
import { getJson } from "./http";

export interface Place {
  id: string;
  kind: "commune" | "address";
  name: string;
  context: string;
  position: LatLng;
}

interface RawCommune {
  nom: string;
  code: string;
  codesPostaux?: string[];
  departement?: { code: string; nom: string };
  centre?: { coordinates: [number, number] };
  mairie?: { coordinates: [number, number] } | null;
  population?: number;
}

interface RawFeature {
  geometry: { coordinates: [number, number] };
  properties: { id?: string; label?: string; context?: string };
}

const nf = new Intl.NumberFormat("fr-FR");

export async function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim();
  const isPostcode = /^\d{5}$/.test(q);
  const looksLikeAddress = (/\d/.test(q) && !isPostcode) || q.split(/\s+/).length >= 3;
  const communesUrl =
    `https://geo.api.gouv.fr/communes?${isPostcode ? "codePostal" : "nom"}=${encodeURIComponent(q)}` +
    `&fields=nom,code,codesPostaux,departement,centre,mairie,population&boost=population&limit=7`;
  const addressesUrl = `https://data.geopf.fr/geocodage/search?index=address&limit=5&q=${encodeURIComponent(q)}`;
  const [communes, features] = await Promise.all([
    getJson<RawCommune[]>(communesUrl),
    looksLikeAddress ? getJson<{ features?: RawFeature[] }>(addressesUrl).then((j) => j.features ?? []).catch(() => []) : Promise.resolve([]),
  ]);
  const places: Place[] = [];
  for (const c of communes) {
    const coords = c.mairie?.coordinates ?? c.centre?.coordinates;
    if (!coords) continue;
    places.push({
      id: `commune:${c.code}`,
      kind: "commune",
      name: c.departement ? `${c.nom} (${c.departement.code})` : c.nom,
      context: [c.departement?.nom, c.codesPostaux?.[0], c.population ? `${nf.format(c.population)} hab.` : ""].filter(Boolean).join(", "),
      position: { lat: coords[1], lng: coords[0] },
    });
  }
  for (const f of features) {
    const label = f.properties.label ?? "Adresse";
    places.push({
      id: `address:${f.properties.id ?? label}`,
      kind: "address",
      name: label,
      context: (f.properties.context ?? "").replace(/,\s*/g, ", "),
      position: { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] },
    });
  }
  return places;
}
