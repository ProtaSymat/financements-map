import type { Commune, Funding } from "../types";
import { fondsVertCategory } from "../lib/classify";
import { tidyTitle } from "../lib/format";
import { chunks, getJson, mapLimit } from "./http";
import { mirrorIndex, mirrorRows } from "./mirror";

const DATASET = "https://www.data.gouv.fr/api/1/datasets/fonds-vert-liste-des-projets-subventionnes/";
const TABULAR = "https://tabular-api.data.gouv.fr/api/resources";

interface Resource {
  id: string;
  title: string;
  format: string;
}

interface Page {
  data: Record<string, string | number | null>[];
  links: { next: string | null };
}

async function resources(): Promise<{ id: string; year: number }[]> {
  const mirrored = (await mirrorIndex())?.fondsvert;
  if (mirrored?.length) return mirrored;
  const d = await getJson<{ resources: Resource[] }>(DATASET);
  const files = d.resources
    .filter((r) => r.format === "csv" && /^fonds-vert/i.test(r.title))
    .map((r) => ({ id: r.id, year: parseInt(r.title.match(/20\d\d/)?.[0] ?? "0", 10) }))
    .filter((r) => r.year > 0);
  const usable = await Promise.all(
    files.map((f) =>
      getJson<{ profile: { header: string[] } }>(`${TABULAR}/${f.id}/profile/`)
        .then((p) => p.profile.header.includes("code_commune"))
        .catch(() => false),
    ),
  );
  return files.filter((_, i) => usable[i]);
}

async function allPages(url: string): Promise<Page["data"]> {
  const rows: Page["data"] = [];
  let next: string | null = url;
  while (next) {
    const page: Page = await getJson<Page>(next);
    rows.push(...page.data);
    next = page.links.next;
  }
  return rows;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

export async function loadFondsVert(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const files = await resources();
  const jobs = files.flatMap((file) => chunks([...byCode.keys()], 60).map((codes) => ({ file, codes })));
  let failures = 0;
  const results = await mapLimit(jobs, 4, async ({ file, codes }) => {
    const local = await mirrorRows(file.id, "code_commune", codes).catch(() => null);
    const rows =
      local ??
      (await allPages(`${TABULAR}/${file.id}/data/?code_commune__in=${codes.join(",")}&page_size=50`).catch(() => {
        failures++;
        return [];
      }));
    return rows.map((row, i): Funding | null => {
      const commune = byCode.get(str(row.code_commune));
      const amount = Number(row.montant_engage);
      if (!commune || !Number.isFinite(amount) || amount <= 0) return null;
      const scheme = str(row.demarche) || str(row.nom_demarche_ds);
      const title = tidyTitle(str(row.nom_du_projet)) || scheme || "Projet Fonds vert";
      const summary = str(row.resume_du_projet);
      return {
        id: `fondsvert:${file.id}:${str(row.numero_dossier_ds) || row.__id || i}`,
        source: "fondsvert",
        category: fondsVertCategory(scheme, `${title} ${summary}`),
        title,
        summary: summary || undefined,
        amount,
        year: file.year,
        beneficiary: str(row.raison_sociale_beneficiaire) || str(row.nom_beneficiaire_principal) || commune.nom,
        scheme: scheme || undefined,
        communeCode: commune.code,
        place: commune.nom,
        position: commune.position,
        precision: "commune",
        url: "https://www.data.gouv.fr/fr/datasets/fonds-vert-liste-des-projets-subventionnes/",
      };
    });
  });
  if (jobs.length > 0 && failures === jobs.length) throw new Error("Fonds vert indisponible");
  return results.flat().filter((f): f is Funding => f !== null);
}
