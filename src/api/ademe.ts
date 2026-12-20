import type { Funding, LatLng } from "../types";
import { ademeCategory } from "../lib/classify";
import { tidyTitle } from "../lib/format";
import { bboxOf, containsFn, type AreaGeometry } from "../lib/geometry";
import { getJson } from "./http";

const API = "https://data.ademe.fr/data-fair/api/v1/datasets/les-aides-financieres-de-l'ademe/lines";
const SELECT = "_id,objet,montant,nomBeneficiaire,idBeneficiaire,dateConvention,dispositifAide,_geopoint";

interface Row {
  _id: string;
  objet?: string;
  montant?: number;
  nomBeneficiaire?: string;
  idBeneficiaire?: string;
  dateConvention?: string;
  dispositifAide?: string;
  _geopoint?: string;
}

export async function loadAdeme(shape: AreaGeometry): Promise<Funding[]> {
  const b = bboxOf(shape);
  const inside = containsFn(shape);
  let next: string | null = `${API}?size=1000&select=${SELECT}&bbox=${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}`;
  const out: Funding[] = [];
  while (next) {
    const page: { results: Row[]; next?: string } = await getJson(next);
    for (const r of page.results) {
      const [lat, lng] = (r._geopoint ?? "").split(",").map(Number);
      const amount = r.montant ?? 0;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || amount <= 0) continue;
      const position: LatLng = { lat, lng };
      if (!inside(position)) continue;
      const title = tidyTitle(r.objet ?? "") || "Aide de l'ADEME";
      const date = r.dateConvention;
      out.push({
        id: `ademe:${r._id}`,
        source: "ademe",
        category: ademeCategory(title),
        title,
        amount,
        year: date ? parseInt(date.slice(0, 4), 10) : null,
        date,
        beneficiary: tidyTitle(r.nomBeneficiaire ?? "") || "Bénéficiaire non précisé",
        scheme: r.dispositifAide || undefined,
        place: "",
        position,
        precision: "exact",
        url: r.idBeneficiaire ? `https://annuaire-entreprises.data.gouv.fr/etablissement/${r.idBeneficiaire}` : undefined,
      });
    }
    next = page.results.length > 0 ? page.next ?? null : null;
  }
  return out;
}
