import type { Commune, Funding } from "../types";
import { contractCategory } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { chunks, getJson, mapLimit } from "./http";
import type { Buyer } from "./territory";

const ODS = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets";
const DATASETS = ["decp-v3-marches-valides", "decp-2022-marches-valides"];
const MAX_AMOUNT = 300_000_000;
const ceiling = (b: Buyer) => (b.kind === "commune" ? Math.max(20_000_000, (b.population ?? 0) * 3000) : MAX_AMOUNT);
const WHOLE_DEPARTMENT = /departement d|du departement|departementale? (de|du)|ensemble du territoire|de la region|ensemble des (lycees|colleges)/;

interface Row {
  id?: string;
  objet?: string;
  montant?: number;
  datenotification?: string;
  codecpv?: string;
  acheteur_id?: string | number;
  titulaire_id_1?: string | number;
  lieuexecution_code?: string | number;
}

function query(dataset: string, sirens: string[]): string {
  const where = sirens.map((s) => `startswith(acheteur_id,"${s}")`).join(" or ");
  const select = "id,objet,montant,datenotification,codecpv,acheteur_id,titulaire_id_1,lieuexecution_code";
  return `${ODS}/${dataset}/exports/json?select=${select}&where=${encodeURIComponent(where)}`;
}

export async function loadMarches(buyers: Buyer[], communes: Commune[]): Promise<Funding[]> {
  const finder = communeFinder(communes);
  const bySiren = new Map(buyers.map((b) => [b.siren, b]));
  const jobs = DATASETS.flatMap((dataset) => chunks([...bySiren.keys()], 25).map((sirens) => ({ dataset, sirens })));
  const pages = await mapLimit(jobs, 3, ({ dataset, sirens }) => getJson<Row[]>(query(dataset, sirens)));
  const seen = new Set<string>();
  const out: Funding[] = [];
  for (const row of pages.flat()) {
    const buyerId = String(row.acheteur_id ?? "");
    const buyer = bySiren.get(buyerId.slice(0, 9));
    const amount = row.montant ?? 0;
    if (!buyer || !(amount > 0) || amount > ceiling(buyer)) continue;
    const title = tidyTitle(row.objet ?? "");
    const key = `${buyerId.slice(0, 9)}:${Math.round(amount)}:${row.datenotification ?? fold(title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const local = buyer.kind === "commune" ? null : finder.find(title, String(row.lieuexecution_code ?? ""));
    const wide = buyer.kind === "departement" || buyer.kind === "region" || buyer.kind === "wide";
    if (wide && (!local || WHOLE_DEPARTMENT.test(fold(title)))) continue;
    if ((buyer.kind === "epci" || buyer.kind === "local") && !local && !buyer.seatInside) continue;
    const cpv = row.codecpv ?? "";
    const date = row.datenotification;
    const contractor = row.titulaire_id_1 ? String(row.titulaire_id_1) : "";
    out.push({
      id: `marches:${key}`,
      source: "marches",
      category: contractCategory(title, cpv),
      title: title || "Marché sans objet renseigné",
      amount,
      year: date ? parseInt(date.slice(0, 4), 10) : null,
      date,
      beneficiary: buyer.name,
      contractor: /^\d{9,14}$/.test(contractor) ? contractor : undefined,
      scheme: cpv ? `CPV ${cpv}` : undefined,
      communeCode: local?.code ?? buyer.communeCode,
      place: local?.nom ?? buyer.place,
      position: local?.position ?? buyer.position,
      precision: local ? "cited" : "buyer",
      url: /^\d{9,14}$/.test(contractor) ? `https://annuaire-entreprises.data.gouv.fr/etablissement/${contractor.padStart(14, "0")}` : undefined,
    });
  }
  return out;
}
