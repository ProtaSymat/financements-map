import { useEffect, useMemo, useRef, useState } from "react";
import type { Monde } from "../api/monde";
import { MULTI, isLoan, kindLabel } from "../api/monde";
import { euros, eurosFull, fold, plural } from "../lib/format";
import { Glossed } from "./Glossed";

const STEP = 30;

export default function WorldPanel({ data, error, country, onCountry, onClose }: { data: Monde | null; error: string | null; country: string | null; onCountry: (code: string | null) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(STEP);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.closest(".pane")?.scrollTo({ top: 0 });
    setShown(STEP);
    setQuery("");
  }, [country]);

  const ranking = useMemo(() => (data ? [...data.totals.entries()].sort((a, b) => b[1].amount - a[1].amount) : []), [data]);
  const sums = useMemo(() => {
    if (!data) return null;
    let grants = 0;
    let loans = 0;
    for (const p of data.projects) {
      if (isLoan(p)) loans += p.amount;
      else grants += p.amount;
    }
    return { grants, loans, total: grants + loans };
  }, [data]);
  const projects = useMemo(() => {
    if (!data || !country) return [];
    const q = fold(query.trim());
    return data.projects.filter((p) => p.country === country && (!q || fold(`${p.title} ${p.sector} ${p.text}`).includes(q)));
  }, [data, country, query]);

  if (error) return <p className="note">Données indisponibles pour le moment : {error}</p>;
  if (!data || !sums) return <p className="note">Chargement des projets dans le monde…</p>;

  if (country) {
    const t = data.totals.get(country);
    const name = data.names.get(country) ?? country;
    return (
      <div className="world" ref={root}>
        <button type="button" className="grp-back" onClick={() => onCountry(null)}>
          <span aria-hidden="true">‹</span> Tous les pays
        </button>
        <div className="bud-hero">
          <span>{name}</span>
          <b>{euros(t?.amount ?? 0)}</b>
          <span>{plural(t?.count ?? 0, "projet financé", "projets financés")} par l'AFD</span>
        </div>
        {country === "FR" && <p className="note">Ces projets ont lieu en France : ce sont des actions d'éducation à la solidarité internationale, menées par des associations françaises.</p>}
        {country === MULTI && <p className="note">Ces projets couvrent plusieurs pays à la fois, souvent une région entière (Sahel, océan Indien…).</p>}
        {(t?.count ?? 0) > 8 && <input type="search" className="world-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher : eau, école, santé…" aria-label="Chercher un projet" />}
        <ul className="world-projects">
          {projects.slice(0, shown).map((p) => (
            <li key={p.id}>
              <details>
                <summary>
                  <span className="world-title">{p.title}</span>
                  <span className="world-amount">{euros(p.amount)}</span>
                  <span className="world-sub">
                    <span className={"world-kind" + (isLoan(p) ? " loan" : "")}>{kindLabel(p)}</span>
                    {[p.sector, p.year].filter(Boolean).join(", ")}
                  </span>
                </summary>
                <div className="world-body">
                  {p.text && p.text !== p.title && <p>{p.text}</p>}
                  {p.with && (
                    <p>
                      Projet commun à {p.with.length} pays ({p.with.map((c) => data.names.get(c) ?? c).join(", ")}) : {euros(p.amount)} sur un total de {euros(p.total)} sont comptés pour {name}.
                    </p>
                  )}
                  <p>
                    {/europ/i.test(p.kind) && !isLoan(p)
                      ? `L'Union européenne confie ${eurosFull(p.amount)} à l'AFD pour ce projet : c'est de l'argent européen, auquel la France contribue par son budget.`
                      : isLoan(p)
                      ? `La France prête ${eurosFull(p.amount)} : cet argent doit être remboursé, avec des intérêts faibles.`
                      : `La France donne ${eurosFull(p.amount)} : c'est un don, il n'est pas remboursé.`}
                  </p>
                  <dl>
                    <dt>État</dt>
                    <dd>{p.status === "Clôturé" ? "Terminé" : p.status === "Exécution" ? "En cours" : p.status}</dd>
                    {p.end && (
                      <>
                        <dt>Fin prévue</dt>
                        <dd>{new Date(p.end).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</dd>
                      </>
                    )}
                    {p.beneficiary && (
                      <>
                        <dt>Bénéficiaire</dt>
                        <dd>{p.beneficiary}</dd>
                      </>
                    )}
                    <dt>Référence</dt>
                    <dd>{p.id}</dd>
                  </dl>
                </div>
              </details>
            </li>
          ))}
          {projects.length === 0 && <li className="note">Aucun projet ne correspond à cette recherche.</li>}
        </ul>
        {projects.length > shown && (
          <button type="button" className="grp-more" onClick={() => setShown((n) => n + STEP)}>
            Afficher les suivants ({projects.length - shown} restants)
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="world" ref={root}>
      <div className="world-head">
        <h2>La France dans le monde</h2>
        <button type="button" className="world-close" onClick={onClose}>
          Revenir à ma zone
        </button>
      </div>
      <div className="bud-hero">
        <span>Argent public français engagé dans le monde</span>
        <b>{euros(sums.total)}</b>
        <span>
          {plural(new Set(data.projects.map((p) => p.id)).size, "projet", "projets")} dans {plural(ranking.filter(([c]) => c !== MULTI && c !== "FR").length, "pays", "pays")}
        </span>
      </div>
      <p className="note">
        <Glossed text="Projets financés par l'AFD, l'agence publique de l'aide au développement de la France." /> Dons : {euros(sums.grants)}. Prêts, remboursés par les pays : {euros(sums.loans)}. Les pays en gris n'ont aucun projet publié.
      </p>
      <section className="sec">
        <h4>Par pays</h4>
        <ul className="world-countries">
          {ranking.map(([code, t]) => (
            <li key={code}>
              <button type="button" onClick={() => onCountry(code)}>
                <span className="world-name">{data.names.get(code) ?? code}</span>
                <span className="world-count">{plural(t.count, "projet", "projets")}</span>
                <b>{euros(t.amount)}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <p className="note">
        Pas encore en données ouvertes projet par projet : les contributions de la France aux banques de développement, à l'ONU et au budget d'aide de l'Union européenne, l'aide d'urgence du ministère des Affaires étrangères, et les prêts de Proparco aux entreprises.{" "}
        <a href={data.source} target="_blank" rel="noreferrer">
          Source des données
        </a>
      </p>
    </div>
  );
}
