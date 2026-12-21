import { useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { Funding, LatLng } from "../types";
import type { Notice } from "../api/boamp";
import { contactOf, inspectPoint, matchFundings, requestLetter, searchNotices, type PointReport } from "../api/inspect";
import { SOURCES } from "../lib/categories";
import { amountText, fold } from "../lib/format";
import { CategoryBadge } from "./CategoryBadge";
import { Glossed } from "./Glossed";
import { coarsePointer } from "../lib/device";

interface Props {
  items: Funding[];
  onPick: (f: Funding) => void;
  onClose: () => void;
}

const OPEN_DATA_START = 2015;

function describe(r: PointReport): { title: string; what: string } {
  const road = r.road;
  const ref = road?.ref ? ` ${road.ref}` : "";
  if (r.place && r.place.label) return { title: r.place.label, what: `l'aménagement « ${r.place.label} »` };
  if (road && fold(road.nature).includes("rond")) return { title: `Rond-point${ref ? ` sur la${ref}` : ""}`, what: `du rond-point${ref ? ` de la${ref}` : ""}` };
  if (road?.name) return { title: road.name, what: `de l'aménagement de la voie « ${road.name} »` };
  if (road?.ref) return { title: `Route${ref}`, what: `de l'aménagement de la route${ref}` };
  if (r.building) return { title: `Bâtiment ${fold(r.building.label) === "indifferenciee" ? "" : r.building.label.toLowerCase()}`.trim(), what: "de ce bâtiment" };
  return { title: r.address ?? "Ce point", what: "de cet aménagement" };
}

function reasons(r: PointReport): string[] {
  const out: string[] = [];
  const since = Math.min(r.road?.since ?? Infinity, r.place?.since ?? Infinity, r.building?.since ?? Infinity);
  if (since < OPEN_DATA_START)
    out.push(`Il figure dans la base de l'IGN depuis ${since} : il a donc été réalisé au plus tard cette année-là. Les annonces de marchés ne sont en données ouvertes que depuis 2015, et les contrats depuis 2019.`);
  else out.push("S'il a été réalisé avant 2015, aucune donnée ouverte ne le couvre : les annonces de marchés ne sont publiées en données ouvertes que depuis 2015, et les contrats depuis 2019.");
  out.push("Il a pu être payé dans un marché plus large, comme l'entretien de toutes les routes d'un Département ou un accord-cadre de voirie, sans que ce lieu soit cité.");
  out.push("Les marchés de moins de 40 000 € HT n'ont pas à être publiés.");
  if (r.road && fold(r.road.nature).includes("rond"))
    out.push("Un rond-point d'accès à une zone commerciale ou à un lotissement est souvent payé en partie par l'aménageur privé, en échange du permis de construire.");
  return out;
}

export function InspectLayer({ items, onPick, onClose }: Props) {
  const [point, setPoint] = useState<LatLng | null>(null);
  const [report, setReport] = useState<PointReport | null>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useMapEvents({
    click: (e) => setPoint({ lat: e.latlng.lat, lng: e.latlng.lng }),
  });

  useEffect(() => {
    if (!cardRef.current) return;
    L.DomEvent.disableClickPropagation(cardRef.current);
    L.DomEvent.disableScrollPropagation(cardRef.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!point) return;
    let alive = true;
    setReport(null);
    setNotices(null);
    setError(false);
    setCopied(false);
    inspectPoint(point)
      .then((r) => {
        if (!alive) return;
        setReport(r);
        return searchNotices(r).then((n) => alive && setNotices(n));
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [point]);

  const matches = useMemo(() => (point && report ? matchFundings(point, report, items) : []), [point, report, items]);
  const known = useMemo(() => new Set(matches.map((m) => m.f.url).filter(Boolean)), [matches]);
  const extra = (notices ?? []).filter((n) => !known.has(n.url_avis));
  const info = report ? describe(report) : null;
  const nothing = report && notices !== null && matches.length === 0 && extra.length === 0;

  const copy = async () => {
    if (!report || !info) return;
    try {
      await navigator.clipboard.writeText(requestLetter(report, info.what));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      {point && <CircleMarker center={[point.lat, point.lng]} radius={8} interactive={false} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0f172a", fillOpacity: 1 }} />}
      <div className="inspect-card" ref={cardRef} role="dialog" aria-label="Qu'est-ce qui est ici ?">
        <div className="inspect-head">
          <span className="measure-kind">Qu'est-ce qui est ici ?</span>
          <button type="button" className="drawer-x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        {!point && <p className="inspect-hint">{coarsePointer() ? "Touche" : "Clique sur"} un endroit précis de la carte : un rond-point, une école, une place, une route. On cherche ce qui est construit là, qui le paie et toutes les dépenses publiées qui le concernent.</p>}
        {point && !report && !error && <p className="inspect-hint">Recherche dans les données de l'IGN et des marchés publics…</p>}
        {error && <p className="inspect-hint">Les données de l'IGN ne répondent pas pour l'instant. Réessaie dans un instant.</p>}

        {report && info && (
          <>
            <div className="inspect-title">
              <h3>{info.title}</h3>
              <span>{report.address ?? report.commune?.nom ?? ""}</span>
            </div>

            <section className="inspect-sec">
              <h4>Qui le paie</h4>
              <p>
                <b>{report.owner.who[0].toUpperCase() + report.owner.who.slice(1)}</b>
              </p>
              <p className="inspect-note">
                <Glossed text={report.owner.how} />
              </p>
            </section>

            <section className="inspect-sec">
              <h4>Dépenses publiées sur la carte</h4>
              {matches.length === 0 && <p className="inspect-note">Aucune dans les données chargées pour cette zone.</p>}
              {matches.length > 0 && (
                <ul className="inspect-list">
                  {matches.map(({ f, why }) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => onPick(f)}>
                        <CategoryBadge category={f.category} size={20} />
                        <span className="inspect-txt">
                          <b>{f.title}</b>
                          <em>{[SOURCES[f.source].label, f.year, why].filter(Boolean).join(", ")}</em>
                        </span>
                        <span className="inspect-amount">{amountText(f)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="inspect-sec">
              <h4>
                <Glossed text="Annonces officielles (BOAMP)" />
              </h4>
              {notices === null && <p className="inspect-note">Recherche…</p>}
              {notices !== null && extra.length === 0 && <p className="inspect-note">Aucune autre annonce ne cite {report.road?.ref ? `la ${report.road.ref}` : "ce lieu"}.</p>}
              {extra.length > 0 && (
                <ul className="inspect-list">
                  {extra.map((n) => (
                    <li key={n.idweb}>
                      <a href={n.url_avis} target="_blank" rel="noreferrer">
                        <span className="inspect-txt">
                          <b>{n.objet}</b>
                          <em>{[n.dateparution?.slice(0, 4), n.nature_libelle, n.nomacheteur].filter(Boolean).join(", ")}</em>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {nothing && (
              <section className="inspect-sec">
                <h4>Pourquoi aucun montant</h4>
                <ul className="inspect-why">
                  {reasons(report).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>
            )}

            <details className="inspect-ask" open={!!nothing}>
              <summary>Obtenir le coût exact</summary>
              <p className="inspect-note">
                <Glossed text={`Chacun a le droit de demander les contrats et factures d'une administration. Écris ${contactOf(report.owner.addressee)} avec la lettre ci-dessous. Sans réponse sous un mois, la CADA peut être saisie gratuitement.`} />
              </p>
              <div className="inspect-actions">
                <button type="button" className="primary" onClick={copy}>{copied ? "Lettre copiée" : "Copier la lettre de demande"}</button>
                <a href="https://www.cada.fr" target="_blank" rel="noreferrer">Site de la CADA</a>
              </div>
              <p className="inspect-soon">
                <b>Bientôt</b> Tu pourras déposer ici le document obtenu, comme une facture ou une délibération. Après vérification, le coût sera affiché sur la carte pour tout le monde.
              </p>
            </details>
          </>
        )}
      </div>
    </>
  );
}
